import 'dotenv/config';
import { connectDB } from '../config/db.js';
import CnoSample from '../models/CnoSample.js';
import Trial from '../models/Trial.js';
import Perfume from '../models/Perfume.js';
import {
  buildFormulationId,
  computeParentBatchStatuses,
} from '../controllers/cnoController.js';

const DRY_RUN = process.argv.includes('--dry-run');

function normalizeToken(val) {
  return String(val || '')
    .toLowerCase()
    .replace(/[-_/\\,.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreProfileOverlap(evalProfile = {}, item = {}) {
  const evalTokens = new Set(
    [
      ...(evalProfile.topNotes || []),
      ...(evalProfile.heartNotes || []),
      ...(evalProfile.baseNotes || []),
      ...(evalProfile.accords || []),
    ]
      .flatMap((x) => normalizeToken(x).split(' '))
      .filter(Boolean)
  );
  if (evalTokens.size === 0) return -1;

  const itemTokens = new Set(
    [
      ...(item.topNotes || []),
      ...(item.heartNotes || []),
      ...(item.baseNotes || []),
      ...(item.accords || []),
    ]
      .flatMap((x) => normalizeToken(x).split(' '))
      .filter(Boolean)
  );

  let overlap = 0;
  for (const t of evalTokens) {
    if (itemTokens.has(t)) overlap++;
  }
  return overlap;
}

function statusFromEvalResult(evalResult, currentStatus = 'AWAITING_TRIAL') {
  if (evalResult === 'PASSED_FOR_PRODUCTION') return 'APPROVED';
  if (evalResult === 'RETEST_AFTER_MACERATION') return 'RETEST_REQUIRED';
  if (evalResult === 'REJECTED_OFF_NOTE') return 'REJECTED';
  if (evalResult === 'PENDING') return 'UNDER_EVALUATION';
  return currentStatus;
}

export async function runRepair({ dryRun = false } = {}) {
  await connectDB();

  const perfumeCountBefore = await Perfume.countDocuments({});
  console.log(`\n[SAFETY CHECK] Perfume count before migration: ${perfumeCountBefore}`);
  console.log(`[MODE] ${dryRun ? 'DRY RUN (no DB writes)' : 'LIVE REPAIR'}\n`);

  const allSamples = await CnoSample.find({}).sort({ createdAt: 1 }).lean();
  console.log(`[SCAN] Loaded ${allSamples.length} parent CnoSample documents.\n`);

  // Reserve existing canonical parent serials in chronological order
  const usedParentSerials = new Set();
  let maxSeqByYear = {};

  for (const s of allSamples) {
    const m = String(s.serialNo || '').trim().match(/^CNO-(\d{4})-(\d{4,6})$/);
    if (m) {
      const y = m[1];
      const n = parseInt(m[2], 10);
      maxSeqByYear[y] = Math.max(maxSeqByYear[y] || 0, n);
    }
  }

  const allocateNextParentSerial = (yearStr) => {
    const y = String(yearStr || new Date().getFullYear());
    let next = (maxSeqByYear[y] || 0) + 1;
    while (usedParentSerials.has(`CNO-${y}-${String(next).padStart(4, '0')}`)) {
      next++;
    }
    maxSeqByYear[y] = next;
    const candidate = `CNO-${y}-${String(next).padStart(4, '0')}`;
    usedParentSerials.add(candidate);
    return candidate;
  };

  // First pass: register valid non-colliding parent serials
  // Preserve real-world anchors (e.g. CNO-2026-0013, 0016, 0019, 0020)
  const parentSerialPlan = new Map(); // sample._id -> { oldSerial, newSerial, changed }

  for (const s of allSamples) {
    const raw = String(s.serialNo || '').trim();
    const validMatch = raw.match(/^CNO-(\d{4})-(\d{4,6})$/);
    if (validMatch && !usedParentSerials.has(raw)) {
      usedParentSerials.add(raw);
      parentSerialPlan.set(s._id.toString(), { oldSerial: raw, newSerial: raw, changed: false });
    } else if (/^\d+$/.test(raw)) {
      // Malformed numeric-only serial such as "34" -> try CNO-2026-0034 if available
      const year = s.createdAt ? new Date(s.createdAt).getFullYear() : new Date().getFullYear();
      const padded = `CNO-${year}-${raw.padStart(4, '0')}`;
      if (!usedParentSerials.has(padded) && !allSamples.some((other) => String(other.serialNo).trim() === padded)) {
        usedParentSerials.add(padded);
        maxSeqByYear[String(year)] = Math.max(maxSeqByYear[String(year)] || 0, parseInt(raw, 10));
        parentSerialPlan.set(s._id.toString(), { oldSerial: raw, newSerial: padded, changed: true });
      } else {
        const allocated = allocateNextParentSerial(year);
        parentSerialPlan.set(s._id.toString(), { oldSerial: raw, newSerial: allocated, changed: true });
      }
    } else {
      // Duplicate or non-standard parent serial
      const year = validMatch ? validMatch[1] : String(new Date().getFullYear());
      const allocated = allocateNextParentSerial(year);
      parentSerialPlan.set(s._id.toString(), { oldSerial: raw, newSerial: allocated, changed: true });
    }
  }

  console.log('=== OLD -> NEW MAPPING PLAN ===');
  const mappingReport = [];
  let docsUpdatedCount = 0;

  for (const rawSample of allSamples) {
    const doc = await CnoSample.findById(rawSample._id);
    if (!doc) continue;

    const pPlan = parentSerialPlan.get(doc._id.toString());
    const oldParentSerial = pPlan.oldSerial;
    const newParentSerial = pPlan.newSerial;
    let docDirty = false;

    if (pPlan.changed) {
      console.log(`  [PARENT SERIAL] _id=${doc._id} (${doc.supplierName}): ${oldParentSerial} -> ${newParentSerial}`);
      mappingReport.push({
        type: 'PARENT_SERIAL',
        id: doc._id.toString(),
        supplier: doc.supplierName,
        old: oldParentSerial,
        new: newParentSerial,
      });
      doc.serialNo = newParentSerial;
      docDirty = true;
    }

    const items = Array.isArray(doc.items) ? doc.items : [];

    // Step 2: Normalize every child item's formulation identity
    if (items.length > 0) {
      items.forEach((item, idx) => {
        const canonicalId = buildFormulationId(newParentSerial, idx);
        const oldSubSerial = item.serialNo || '';
        const oldFormId = item.formulationId || '';

        if (
          oldFormId !== canonicalId ||
          oldSubSerial !== canonicalId ||
          item.parentCnoId !== newParentSerial ||
          item.formulationNumber !== idx + 1
        ) {
          console.log(
            `  [FORMULATION ID] Batch ${newParentSerial} #${idx + 1} (Code ${item.code || '—'}, ${item.supplierName || doc.supplierName}): serial="${oldSubSerial}" / formId="${oldFormId || '(none)'}" -> ${canonicalId}`
          );
          mappingReport.push({
            type: 'FORMULATION',
            parentBatch: newParentSerial,
            code: item.code || '',
            supplier: item.supplierName || doc.supplierName,
            old: oldFormId || oldSubSerial || `${oldParentSerial}-${idx + 1}`,
            new: canonicalId,
          });
          item.formulationId = canonicalId;
          item.formulationNumber = idx + 1;
          item.parentCnoId = newParentSerial;
          item.serialNo = canonicalId;
          if (!item.stageId) {
            item.stageId = canonicalId;
          }
          if (!item.lifecycleStatus) {
            item.lifecycleStatus = 'AWAITING_TRIAL';
          }
          if (!Array.isArray(item.evaluations)) {
            item.evaluations = [];
          }
          docDirty = true;
        }
      });

      // Step 3: Migrate root evaluations to exact formulation
      const rootEvals = Array.isArray(doc.evaluations) ? doc.evaluations : [];
      if (items.length > 1 && rootEvals.length > 0) {
        for (const rawEv of rootEvals) {
          const ev = typeof rawEv.toObject === 'function' ? rawEv.toObject() : { ...rawEv };
          let targetIdx = -1;

          if (ev.formulationId) {
            targetIdx = items.findIndex((it) => it.formulationId === ev.formulationId);
          }
          if (targetIdx === -1) {
            let bestScore = -1;
            let bestIdx = 0;
            items.forEach((it, i) => {
              const score = scoreProfileOverlap(ev.fragranceProfile, it);
              if (score > bestScore) {
                bestScore = score;
                bestIdx = i;
              }
            });
            targetIdx = bestIdx;
          }

          const targetItem = items[targetIdx];
          if (!Array.isArray(targetItem.evaluations)) targetItem.evaluations = [];
          const alreadyMigrated = targetItem.evaluations.some(
            (existing) => existing.trialId && existing.trialId === ev.trialId
          );
          if (!alreadyMigrated) {
            const migratedEval = {
              ...ev,
              trialNumber: targetItem.evaluations.length + 1,
              formulationId: targetItem.formulationId,
              formulationCode: targetItem.code || '',
              parentCnoId: newParentSerial,
            };
            targetItem.evaluations.push(migratedEval);
            targetItem.lifecycleStatus = statusFromEvalResult(
              migratedEval.evaluationResult,
              targetItem.lifecycleStatus
            );
            console.log(
              `  [EVAL MIGRATION] Root eval ${ev.trialId} in batch ${newParentSerial} -> ${targetItem.formulationId} (Code ${targetItem.code})`
            );
          }
        }

        // Clear root evaluations on multi-item batches after migrating them to exact formulations
        doc.evaluations = [];
        docDirty = true;
      } else if (items.length === 1 && rootEvals.length > 0) {
        const onlyItem = items[0];
        if (!Array.isArray(onlyItem.evaluations)) onlyItem.evaluations = [];
        for (const rawEv of rootEvals) {
          const ev = typeof rawEv.toObject === 'function' ? rawEv.toObject() : { ...rawEv };
          const exists = onlyItem.evaluations.some((e) => e.trialId && e.trialId === ev.trialId);
          if (!exists) {
            onlyItem.evaluations.push({
              ...ev,
              formulationId: onlyItem.formulationId,
              formulationCode: onlyItem.code || '',
              parentCnoId: newParentSerial,
            });
            docDirty = true;
          }
          if (!ev.formulationId) {
            rawEv.formulationId = onlyItem.formulationId;
            rawEv.formulationCode = onlyItem.code || '';
            rawEv.parentCnoId = newParentSerial;
            docDirty = true;
          }
        }
        if (onlyItem.evaluations.length > 0) {
          const lastEv = onlyItem.evaluations[onlyItem.evaluations.length - 1];
          const syncedStatus = statusFromEvalResult(lastEv.evaluationResult, onlyItem.lifecycleStatus);
          if (onlyItem.lifecycleStatus !== syncedStatus) {
            onlyItem.lifecycleStatus = syncedStatus;
            docDirty = true;
          }
        }
      }

      // Clear leaked item[0] root notes on multi-item batches
      if (
        items.length > 1 &&
        ((doc.topNotes && doc.topNotes.length > 0) ||
          (doc.heartNotes && doc.heartNotes.length > 0) ||
          (doc.baseNotes && doc.baseNotes.length > 0) ||
          (doc.accords && doc.accords.length > 0))
      ) {
        doc.topNotes = [];
        doc.heartNotes = [];
        doc.baseNotes = [];
        doc.accords = [];
        docDirty = true;
        console.log(`  [ROOT CLEANUP] Cleared item[0] root notes leak on multi-item batch ${newParentSerial}`);
      }

      doc.markModified('items');
    }

    // Ensure consistent parent lifecycleStatus & batchLifecycleStatus
    const computedStatuses = computeParentBatchStatuses(doc);
    if (!doc.lifecycleStatus) {
      doc.lifecycleStatus = computedStatuses.lifecycleStatus;
      docDirty = true;
    } else if (items.length > 1 && doc.lifecycleStatus !== computedStatuses.lifecycleStatus) {
      doc.lifecycleStatus = computedStatuses.lifecycleStatus;
      docDirty = true;
    }
    if (doc.batchLifecycleStatus !== computedStatuses.batchLifecycleStatus) {
      doc.batchLifecycleStatus = computedStatuses.batchLifecycleStatus;
      docDirty = true;
    }

    if (docDirty) {
      docsUpdatedCount++;
      if (!dryRun) {
        await doc.save();
      }
    }
  }

  // Step 4: Sync existing Trial snapshots referencing repaired CNO formulations
  const updatedSampleMap = new Map();
  const refreshedSamples = await CnoSample.find({}).lean();
  refreshedSamples.forEach((s) => updatedSampleMap.set(s._id.toString(), s));

  const allTrials = await Trial.find({});
  let trialsUpdatedCount = 0;

  for (const trial of allTrials) {
    let trialDirty = false;
    for (const app of trial.applications || []) {
      const refSample = updatedSampleMap.get(String(app.cnoSampleId));
      if (!refSample) continue;

      const snap = app.sampleSnapshot || {};
      const items = Array.isArray(refSample.items) ? refSample.items : [];
      let matchedItem = null;

      if (items.length > 0) {
        if (snap.formulationId) {
          matchedItem = items.find((it) => it.formulationId === snap.formulationId);
        }
        if (!matchedItem && snap.stageId) {
          matchedItem = items.find((it) => it.stageId === snap.stageId);
        }
        if (!matchedItem && snap.code) {
          const codeStr = String(snap.code).trim();
          const byCode = items.filter((it) => String(it.code || '').trim() === codeStr);
          if (byCode.length === 1) matchedItem = byCode[0];
        }
      }

      if (snap.parentBatchSerial !== refSample.serialNo) {
        snap.parentBatchSerial = refSample.serialNo;
        trialDirty = true;
      }

      if (matchedItem) {
        if (snap.formulationId !== matchedItem.formulationId) {
          snap.formulationId = matchedItem.formulationId;
          trialDirty = true;
        }
        if (snap.cnoSerial !== matchedItem.formulationId) {
          snap.cnoSerial = matchedItem.formulationId;
          trialDirty = true;
        }
      } else if (items.length <= 1 && snap.cnoSerial !== refSample.serialNo) {
        snap.cnoSerial = refSample.serialNo;
        snap.formulationId = items[0]?.formulationId || buildFormulationId(refSample.serialNo, 0);
        trialDirty = true;
      }
    }

    if (trialDirty) {
      trialsUpdatedCount++;
      trial.markModified('applications');
      if (!dryRun) {
        await trial.save();
      }
    }
  }

  // Verify uniqueness across ALL active formulations
  const postSamples = dryRun ? allSamples : await CnoSample.find({}).lean();
  const seenParentSerials = new Set();
  const dupParents = [];
  const seenFormIds = new Set();
  const dupForms = [];

  for (const s of postSamples) {
    if (seenParentSerials.has(s.serialNo)) dupParents.push(s.serialNo);
    seenParentSerials.add(s.serialNo);
    for (const it of s.items || []) {
      const fId = it.formulationId || it.serialNo;
      if (fId && seenFormIds.has(fId)) dupForms.push(fId);
      if (fId) seenFormIds.add(fId);
    }
  }

  const perfumeCountAfter = await Perfume.countDocuments({});

  console.log('\n=== REPAIR SUMMARY ===');
  console.log(`Parent serial / formulation updates queued/applied: ${docsUpdatedCount}`);
  console.log(`Mapping entries logged: ${mappingReport.length}`);
  console.log(`Trials synced: ${trialsUpdatedCount}`);
  if (!dryRun) {
    console.log(`Duplicate parent serials remaining: ${dupParents.length}`);
    console.log(`Duplicate formulation IDs remaining: ${dupForms.length}`);
  }
  console.log(`[SAFETY CHECK] Perfume count after migration: ${perfumeCountAfter} (must equal ${perfumeCountBefore})\n`);

  if (!dryRun && (dupParents.length > 0 || dupForms.length > 0)) {
    throw new Error(`Duplicate identifiers still detected! Parents: ${dupParents}, Forms: ${dupForms}`);
  }
  if (perfumeCountAfter !== perfumeCountBefore) {
    throw new Error('Perfume collection count changed unexpectedly!');
  }

  return { docsUpdatedCount, trialsUpdatedCount, mappingReport };
}

runRepair({ dryRun: DRY_RUN })
  .then(() => {
    console.log('✅ CNO formulation identity repair completed cleanly.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ CNO formulation identity repair failed:', err);
    process.exit(1);
  });
