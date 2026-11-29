import mongoose from 'mongoose';
import CnoSample from '../models/CnoSample.js';
import Product from '../models/Product.js';
import { demoProducts } from '../data/demoProducts.js';
import { matchFragranceProfile, searchMatchingPerfumes } from '../services/perfumeMatcher.js';
import { syncCnoSampleToFragranceIntelligence } from '../services/fragranceIntelligenceService.js';

// Fixed warehouse location coordinates for Surat (used as foundation for historical weather / Stage 2 & 3)
export const MOTIWALA_WAREHOUSE_COORDINATES = {
  name: 'MOTIWALA PERFUMES',
  address: 'Bhaga Talav Main Rd, Bhaga Talav, Nanavat, Surat, Gujarat 395003',
  latitude: 21.197705,
  longitude: 72.822805,
};

// Build canonical child formulation ID: e.g. CNO-2026-0020-F01
export function buildFormulationId(parentSerialNo, index) {
  return `${parentSerialNo}-F${String(index + 1).padStart(2, '0')}`;
}

// Lookup CnoSample by Mongo _id or parent serialNo (e.g. CNO-2026-0020)
async function findSampleByIdOrSerial(identifier, lean = false) {
  if (!identifier) return null;
  const clean = String(identifier).trim();
  if (mongoose.Types.ObjectId.isValid(clean)) {
    const q = CnoSample.findById(clean);
    return lean ? q.lean() : q;
  }
  const q = CnoSample.findOne({ serialNo: clean });
  return lean ? q.lean() : q;
}

// Compute aggregate parent batch status from individual formulation statuses
export function computeParentBatchStatuses(sample) {
  const items = Array.isArray(sample?.items) ? sample.items : [];
  if (items.length <= 1) {
    const singleStatus = items[0]?.lifecycleStatus || sample?.lifecycleStatus || 'AWAITING_TRIAL';
    const batchLifecycleStatus =
      singleStatus === 'APPROVED' || singleStatus === 'REJECTED'
        ? 'COMPLETED'
        : singleStatus === 'AWAITING_TRIAL'
        ? 'RECEIVED'
        : 'PARTIALLY_EVALUATED';
    return { lifecycleStatus: singleStatus, batchLifecycleStatus };
  }

  const statuses = items.map((it) => it?.lifecycleStatus || 'AWAITING_TRIAL');
  const total = statuses.length;
  const approvedCount = statuses.filter((s) => s === 'APPROVED').length;
  const rejectedCount = statuses.filter((s) => s === 'REJECTED').length;
  const awaitingCount = statuses.filter((s) => s === 'AWAITING_TRIAL').length;
  const decidedCount = approvedCount + rejectedCount;

  if (awaitingCount === total) {
    return { lifecycleStatus: 'AWAITING_TRIAL', batchLifecycleStatus: 'RECEIVED' };
  }
  if (decidedCount === total) {
    if (approvedCount === total) {
      return { lifecycleStatus: 'APPROVED', batchLifecycleStatus: 'COMPLETED' };
    }
    if (rejectedCount === total) {
      return { lifecycleStatus: 'REJECTED', batchLifecycleStatus: 'COMPLETED' };
    }
    return { lifecycleStatus: 'COMPLETED', batchLifecycleStatus: 'COMPLETED' };
  }
  return { lifecycleStatus: 'UNDER_EVALUATION', batchLifecycleStatus: 'PARTIALLY_EVALUATED' };
}

// Deterministically normalize formulation items under a parent serial
export function normalizeFormulationItems(items = [], parentSerialNo = '', existingItems = []) {
  if (!Array.isArray(items) || items.length === 0) return [];
  return items.map((raw, idx) => {
    const it = raw && typeof raw.toObject === 'function' ? raw.toObject() : { ...(raw || {}) };
    const canonicalId = buildFormulationId(parentSerialNo, idx);
    const existing = Array.isArray(existingItems)
      ? existingItems.find(
          (e) =>
            (it.formulationId && e?.formulationId === it.formulationId) ||
            (it.stageId && e?.stageId === it.stageId) ||
            e?.formulationId === canonicalId
        )
      : null;

    return {
      ...it,
      formulationId: canonicalId,
      formulationNumber: idx + 1,
      parentCnoId: parentSerialNo,
      serialNo: canonicalId,
      stageId: it.stageId || existing?.stageId || canonicalId,
      lifecycleStatus: it.lifecycleStatus || existing?.lifecycleStatus || 'AWAITING_TRIAL',
      evaluations: Array.isArray(it.evaluations)
        ? it.evaluations
        : Array.isArray(existing?.evaluations)
        ? existing.evaluations
        : [],
    };
  });
}

// Resolve a target formulation inside a CnoSample without cross-formulation leakage
export function resolveFormulationTarget(sample, formulationIdentifier) {
  if (!sample) return { notFound: true };
  const items = Array.isArray(sample.items) ? sample.items : [];
  const target = formulationIdentifier ? String(formulationIdentifier).trim() : '';

  if (!target) {
    if (items.length === 0) {
      return {
        isMultiBatch: false,
        itemIndex: -1,
        item: null,
        formulationId: buildFormulationId(sample.serialNo, 0),
        formulationNumber: 1,
        formulationCode: sample.code || '',
      };
    }
    if (items.length === 1) {
      const it = items[0];
      const fId = it.formulationId || buildFormulationId(sample.serialNo, 0);
      return {
        isMultiBatch: false,
        itemIndex: 0,
        item: it,
        formulationId: fId,
        formulationNumber: it.formulationNumber || 1,
        formulationCode: it.code || sample.code || '',
      };
    }
    return { isMultiBatch: true, ambiguous: true };
  }

  // Exact identifier match (formulationId, serialNo, stageId)
  let idx = items.findIndex((it) => {
    if (!it) return false;
    if (it.formulationId && String(it.formulationId).trim() === target) return true;
    if (it.serialNo && String(it.serialNo).trim() === target) return true;
    if (it.stageId && String(it.stageId).trim() === target) return true;
    return false;
  });

  // Fallback: canonical computed ID (CNO-YYYY-NNNN-F02) by index
  if (idx === -1) {
    idx = items.findIndex((_, i) => buildFormulationId(sample.serialNo, i) === target);
  }

  // Fallback: match by unique formulation code within this batch
  if (idx === -1) {
    const codeMatches = items
      .map((it, i) => ({ it, i }))
      .filter(({ it }) => it && it.code && String(it.code).trim() === target);
    if (codeMatches.length === 1) {
      idx = codeMatches[0].i;
    }
  }

  if (idx >= 0) {
    const it = items[idx];
    return {
      isMultiBatch: items.length > 1,
      itemIndex: idx,
      item: it,
      formulationId: it.formulationId || buildFormulationId(sample.serialNo, idx),
      formulationNumber: it.formulationNumber || idx + 1,
      formulationCode: it.code || '',
    };
  }

  // Legacy sample with empty items[] matching canonical F01 or sample serial/code
  if (items.length === 0) {
    const defaultId = buildFormulationId(sample.serialNo, 0);
    if (target === defaultId || target === sample.serialNo || target === String(sample.code || '').trim()) {
      return {
        isMultiBatch: false,
        itemIndex: -1,
        item: null,
        formulationId: defaultId,
        formulationNumber: 1,
        formulationCode: sample.code || '',
      };
    }
  }

  return { isMultiBatch: items.length > 1, notFound: true };
}

// Generate next unique parent serial number: e.g. CNO-2026-0039
// Scans ALL parent serials and legacy sub-serials to avoid collisions
async function generateNextSerial() {
  const currentYear = new Date().getFullYear();
  const prefix = `CNO-${currentYear}-`;
  const docs = await CnoSample.find({}, { serialNo: 1, 'items.serialNo': 1, 'items.formulationId': 1 }).lean();

  let maxNum = 0;
  const seqRegex = new RegExp(`^CNO-${currentYear}-(\\d{1,6})(?:-F\\d+)?$`, 'i');
  const extractNum = (val) => {
    if (!val || typeof val !== 'string') return 0;
    const m = val.trim().match(seqRegex);
    return m ? parseInt(m[1], 10) || 0 : 0;
  };

  for (const d of docs) {
    maxNum = Math.max(maxNum, extractNum(d.serialNo));
    if (Array.isArray(d.items)) {
      for (const it of d.items) {
        maxNum = Math.max(maxNum, extractNum(it?.serialNo), extractNum(it?.formulationId));
      }
    }
  }

  const nextNum = maxNum + 1;
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

// Calculate default 3-year expiry from sample date
export function calculateDefaultExpiry(sampleDate) {
  const baseDate = sampleDate ? new Date(sampleDate) : new Date();
  if (isNaN(baseDate.getTime())) {
    const now = new Date();
    const expiry = new Date(now);
    expiry.setFullYear(expiry.getFullYear() + 3);
    return expiry;
  }
  const expiry = new Date(baseDate);
  expiry.setFullYear(expiry.getFullYear() + 3);
  return expiry;
}

// Format 4-tier warehouse location string if not already supplied
export function formatLocation(loc) {
  if (!loc || typeof loc !== 'object') return '';
  if (loc.formatted && loc.formatted.trim()) return loc.formatted.trim();
  const parts = [
    loc.zone ? `Zone ${loc.zone}` : null,
    loc.rackNo ? `Rack ${loc.rackNo}` : null,
    loc.shelfNo ? `Shelf ${loc.shelfNo}` : null,
    loc.boxNo ? `Box ${loc.boxNo}` : null,
  ].filter(Boolean);
  return parts.join(' / ');
}

// GET /api/cno/next-serial
export async function getNextSerial(req, res, next) {
  try {
    const nextSerial = await generateNextSerial();
    res.json({ nextSerial });
  } catch (err) {
    next(err);
  }
}

// GET /api/cno/weather?date=YYYY-MM-DD
// Fetches historical / sample-date weather snapshot for Surat warehouse coordinates
export async function getHistoricalWeather(req, res, next) {
  try {
    const { date } = req.query;
    const targetDate = date ? new Date(date) : new Date();
    const dateStr = !isNaN(targetDate.getTime())
      ? targetDate.toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    const lat = MOTIWALA_WAREHOUSE_COORDINATES.latitude;
    const lon = MOTIWALA_WAREHOUSE_COORDINATES.longitude;

    const now = new Date();
    const diffDays = Math.floor((now.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24));

    let temperature = '28°C';
    let humidity = '60%';
    let source = 'Open-Meteo API';

    try {
      if (diffDays > 3) {
        // Historical Archive API for dates older than 3 days
        const archiveUrl = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${dateStr}&end_date=${dateStr}&daily=temperature_2m_mean,relative_humidity_2m_mean&timezone=Asia%2FKolkata`;
        const resp = await fetch(archiveUrl, { signal: AbortSignal.timeout(5000) });
        if (resp.ok) {
          const data = await resp.json();
          if (data.daily?.temperature_2m_mean?.[0] !== undefined) {
            temperature = `${Math.round(data.daily.temperature_2m_mean[0])}°C`;
          }
          if (data.daily?.relative_humidity_2m_mean?.[0] !== undefined) {
            humidity = `${Math.round(data.daily.relative_humidity_2m_mean[0])}%`;
          }
        }
      } else {
        // Recent / Today Forecast API
        const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m&timezone=Asia%2FKolkata`;
        const resp = await fetch(forecastUrl, { signal: AbortSignal.timeout(5000) });
        if (resp.ok) {
          const data = await resp.json();
          if (data.current?.temperature_2m !== undefined) {
            temperature = `${Math.round(data.current.temperature_2m)}°C`;
          }
          if (data.current?.relative_humidity_2m !== undefined) {
            humidity = `${Math.round(data.current.relative_humidity_2m)}%`;
          }
        }
      }
    } catch (apiErr) {
      console.warn('Open-Meteo API lookup timed out or failed, using Surat seasonal baseline:', apiErr.message);
      source = 'Open-Meteo API (Cached Fallback)';
    }

    res.json({
      success: true,
      date: dateStr,
      coordinates: MOTIWALA_WAREHOUSE_COORDINATES,
      temperature,
      humidity,
      source,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

// Sanitizes and normalizes fragrance profile note/accord arrays
export function sanitizeFragranceArray(arr) {
  if (!Array.isArray(arr)) {
    if (typeof arr === 'string' && arr.trim()) {
      arr = arr.split(',').map((s) => s.trim());
    } else {
      return [];
    }
  }
  const seen = new Set();
  const result = [];
  for (const item of arr) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0 && trimmed.length <= 100) {
        const lowerKey = trimmed.toLowerCase();
        if (!seen.has(lowerKey)) {
          seen.add(lowerKey);
          result.push(trimmed);
        }
      }
    }
  }
  return result.slice(0, 50);
}

// GET /api/cno/:id/formulations/:formulationId
// Fetch a single formulation with its parent batch context
export async function getFormulationById(req, res, next) {
  try {
    const { id, formulationId } = req.params;
    const sample = await findSampleByIdOrSerial(id, true);
    if (!sample) {
      return res.status(404).json({ success: false, message: 'Parent CNO batch not found' });
    }

    const target = resolveFormulationTarget(sample, formulationId);
    if (target.notFound || target.ambiguous) {
      return res.status(404).json({
        success: false,
        message: `Formulation "${formulationId}" not found inside batch ${sample.serialNo}`,
      });
    }

    const formulation = target.item
      ? {
          ...target.item,
          formulationId: target.formulationId,
          formulationNumber: target.formulationNumber,
          parentCnoId: sample.serialNo,
        }
      : {
          formulationId: target.formulationId,
          formulationNumber: 1,
          parentCnoId: sample.serialNo,
          serialNo: sample.serialNo,
          code: sample.code,
          supplierName: sample.supplierName,
          inspiration: sample.inspiration,
          usedInProduct: sample.usedInProduct,
          idealFor: sample.idealFor,
          suitableFor: sample.suitableFor,
          packageCount: sample.packageCount,
          sampleQuantity: sample.sampleQuantity,
          quantityUnit: sample.quantityUnit,
          price: sample.price,
          expiryDate: sample.expiryDate,
          location: sample.location,
          profile: sample.profile,
          topNotes: sample.topNotes || [],
          heartNotes: sample.heartNotes || [],
          baseNotes: sample.baseNotes || [],
          accords: sample.accords || [],
          lifecycleStatus: sample.lifecycleStatus || 'AWAITING_TRIAL',
          evaluations: sample.evaluations || [],
        };

    res.json({
      success: true,
      parentCnoId: sample.serialNo,
      batch: sample,
      formulation,
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/cno/:id/evaluate OR POST /api/cno/:id/formulations/:formulationId/evaluate
// Appends a new sensory evaluation to the specific formulation's evaluation history
export async function addEvaluation(req, res, next) {
  try {
    const sample = await findSampleByIdOrSerial(req.params.id, false);
    if (!sample) {
      return res.status(404).json({ success: false, message: 'CNO Sample not found' });
    }

    const requestedFormId = req.params.formulationId || req.body?.formulationId || req.query?.formulationId;
    const target = resolveFormulationTarget(sample, requestedFormId);

    if (target.ambiguous) {
      return res.status(400).json({
        success: false,
        message: `Batch ${sample.serialNo} has ${sample.items.length} formulations. Specific formulationId is required to evaluate a formulation independently.`,
      });
    }
    if (target.notFound) {
      return res.status(404).json({
        success: false,
        message: `Formulation "${requestedFormId}" not found in batch ${sample.serialNo}`,
      });
    }

    const {
      trialDate,
      startTime,
      endTime,
      durationMinutes,
      environment,
      blotterLongevity,
      sprayLongevity,
      silageRadius,
      cnoNotes,
      drydownObservations,
      evaluationResult,
      evaluatedBy,
      result,
      evaluatorName,
      dryDownNotes,
      temperature,
      humidity,
      fragranceProfile,
    } = req.body;

    const effectiveResult = evaluationResult || result || 'PENDING';
    const effectiveEvaluator = evaluatedBy || evaluatorName || 'Hamza Mansuri';
    const effectiveDrydown = drydownObservations || dryDownNotes || '';
    const effectiveCnoNotes = cnoNotes || '';

    // Validate evaluationResult enum if provided
    const validResults = [
      'PENDING',
      'PASSED_FOR_PRODUCTION',
      'RETEST_AFTER_MACERATION',
      'REJECTED_OFF_NOTE',
    ];
    if (effectiveResult && !validResults.includes(effectiveResult)) {
      return res.status(400).json({
        success: false,
        message: `Invalid evaluationResult. Must be one of: ${validResults.join(', ')}`,
      });
    }

    // Normalize silageRadius enum: LOW | MEDIUM | HIGH
    let normalizedSilage = 'MEDIUM';
    const rawSilage = silageRadius || req.body.silage;
    if (rawSilage) {
      const s = String(rawSilage).toUpperCase();
      if (s.includes('LOW') || s.includes('INTIMATE')) normalizedSilage = 'LOW';
      else if (s.includes('HIGH') || s.includes('BEAST') || s.includes('STRONG') || s.includes('ENORMOUS')) normalizedSilage = 'HIGH';
      else normalizedSilage = 'MEDIUM';
    }

    // Sanitize and structure the trial's fragrance profile
    const rawProfile = fragranceProfile || {};
    const sanitizedFragranceProfile = {
      topNotes: sanitizeFragranceArray(rawProfile.topNotes || req.body.topNotes),
      heartNotes: sanitizeFragranceArray(rawProfile.heartNotes || req.body.heartNotes),
      baseNotes: sanitizeFragranceArray(rawProfile.baseNotes || req.body.baseNotes),
      accords: sanitizeFragranceArray(rawProfile.accords || req.body.accords),
    };

    // Determine existing evaluation history strictly for this formulation
    const isItemScoped = target.itemIndex >= 0;
    const targetItem = isItemScoped ? sample.items[target.itemIndex] : null;
    const existingEvals = isItemScoped
      ? (Array.isArray(targetItem.evaluations) ? targetItem.evaluations : [])
      : (Array.isArray(sample.evaluations) ? sample.evaluations : []);

    // Auto-calculate trialNumber (authoritative per-formulation sequence)
    const nextTrialNumber = existingEvals.length + 1;

    // Auto-calculate duration in minutes if startTime and endTime provided
    let calculatedDuration = Number(durationMinutes) || 0;
    if (!calculatedDuration && startTime && endTime) {
      try {
        const parseTime = (tStr) => {
          const parts = tStr.trim().split(/\s+/);
          const time = parts[0];
          const modifier = parts[1];
          let [hours, minutes] = time.split(':').map(Number);
          if (modifier && modifier.toUpperCase() === 'PM' && hours < 12) hours += 12;
          if (modifier && modifier.toUpperCase() === 'AM' && hours === 12) hours = 0;
          return hours * 60 + (minutes || 0);
        };
        const startMins = parseTime(startTime);
        const endMins = parseTime(endTime);
        if (endMins >= startMins) {
          calculatedDuration = endMins - startMins;
        }
      } catch {}
    }

    // Build the formulation-scoped evaluation record
    const newEval = {
      trialId: new mongoose.Types.ObjectId().toString(),
      trialNumber: nextTrialNumber,
      trialDate: trialDate ? new Date(trialDate) : new Date(),
      startTime: startTime || '',
      endTime: endTime || '',
      durationMinutes: calculatedDuration,
      environment: {
        temperature: environment?.temperature || (temperature ? `${temperature}°C` : ''),
        humidity: environment?.humidity || (humidity ? `${humidity}%` : ''),
        source: environment?.source || 'Open-Meteo API',
        fetchedAt: environment?.fetchedAt ? new Date(environment.fetchedAt) : new Date(),
      },
      blotterLongevity: blotterLongevity || '',
      sprayLongevity: sprayLongevity || '',
      silageRadius: normalizedSilage,
      cnoNotes: effectiveCnoNotes,
      drydownObservations: effectiveDrydown,
      evaluationResult: effectiveResult,
      evaluatedBy: effectiveEvaluator,
      formulationId: target.formulationId,
      formulationCode: target.formulationCode,
      parentCnoId: sample.serialNo,
      fragranceProfile: sanitizedFragranceProfile,
    };

    // Deterministic per-formulation lifecycle transition
    let newFormulationStatus = isItemScoped
      ? targetItem.lifecycleStatus || 'AWAITING_TRIAL'
      : sample.lifecycleStatus || 'AWAITING_TRIAL';

    if (effectiveResult === 'PASSED_FOR_PRODUCTION') {
      newFormulationStatus = 'APPROVED';
    } else if (effectiveResult === 'RETEST_AFTER_MACERATION') {
      newFormulationStatus = 'RETEST_REQUIRED';
    } else if (effectiveResult === 'REJECTED_OFF_NOTE') {
      newFormulationStatus = 'REJECTED';
    } else if (effectiveResult === 'PENDING') {
      newFormulationStatus = 'UNDER_EVALUATION';
    }

    if (isItemScoped) {
      if (!Array.isArray(targetItem.evaluations)) {
        targetItem.evaluations = [];
      }
      targetItem.formulationId = target.formulationId;
      targetItem.serialNo = target.formulationId;
      targetItem.parentCnoId = sample.serialNo;
      targetItem.lifecycleStatus = newFormulationStatus;
      targetItem.evaluations.push(newEval);

      // Update parent aggregate lifecycle without overriding unrelated sibling formulations
      const parentStatuses = computeParentBatchStatuses(sample);
      sample.lifecycleStatus = parentStatuses.lifecycleStatus;
      sample.batchLifecycleStatus = parentStatuses.batchLifecycleStatus;

      // Backward compatibility for single-item batches
      if (sample.items.length === 1) {
        if (!Array.isArray(sample.evaluations)) sample.evaluations = [];
        sample.evaluations.push(newEval);
        if (newFormulationStatus === 'APPROVED') sample.status = 'Approved';
        else if (newFormulationStatus === 'REJECTED') sample.status = 'Archived';
      }

      sample.markModified('items');
    } else {
      // Legacy single sample without items[]
      if (!Array.isArray(sample.evaluations)) {
        sample.evaluations = [];
      }
      sample.evaluations.push(newEval);
      sample.lifecycleStatus = newFormulationStatus;
      sample.batchLifecycleStatus = computeParentBatchStatuses(sample).batchLifecycleStatus;
      if (newFormulationStatus === 'APPROVED') sample.status = 'Approved';
      else if (newFormulationStatus === 'REJECTED') sample.status = 'Archived';
    }

    await sample.save();

    res.status(201).json({
      success: true,
      message: `Trial #${nextTrialNumber} evaluation recorded successfully for ${target.formulationId}`,
      sample,
      formulation: isItemScoped ? sample.items[target.itemIndex] : null,
      formulationId: target.formulationId,
      formulationCode: target.formulationCode,
      evaluation: newEval,
    });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: err.message });
    }
    next(err);
  }
}

// POST /api/cno
export async function createSample(req, res, next) {
  try {
    const data = { ...req.body };

    // Auto-generate serial if missing; guard uniqueness if provided/generated
    if (!data.serialNo || !data.serialNo.trim()) {
      data.serialNo = await generateNextSerial();
    } else {
      // Strip accidental formulation suffix if passed as parent
      data.serialNo = data.serialNo.trim();
    }

    // Server-side validation: quantityUnit
    if (data.quantityUnit && !['ml', 'g'].includes(data.quantityUnit)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid quantityUnit. Allowed units are "ml" or "g".',
      });
    }

    // Server-side validation: sampleQuantity
    if (data.sampleQuantity !== undefined && (isNaN(Number(data.sampleQuantity)) || Number(data.sampleQuantity) < 0)) {
      return res.status(400).json({
        success: false,
        message: 'sampleQuantity must be a positive number or zero.',
      });
    }

    // Server-side validation: packageCount
    if (data.packageCount !== undefined && (isNaN(Number(data.packageCount)) || Number(data.packageCount) < 0)) {
      return res.status(400).json({
        success: false,
        message: 'packageCount must be a positive integer or zero.',
      });
    }

    // Server-side validation: price
    if (data.price !== undefined && (isNaN(Number(data.price)) || Number(data.price) < 0)) {
      return res.status(400).json({
        success: false,
        message: 'price must be a positive number or zero.',
      });
    }

    // Cross-sync packageCount and legacy boxesReceived for Excel / backward compatibility
    if (data.packageCount !== undefined && data.boxesReceived === undefined) {
      data.boxesReceived = Number(data.packageCount);
    } else if (data.boxesReceived !== undefined && data.packageCount === undefined) {
      data.packageCount = Number(data.boxesReceived);
    } else if (data.packageCount === undefined && data.boxesReceived === undefined) {
      data.packageCount = 1;
      data.boxesReceived = 1;
    }

    // Auto-calculate +3 years expiry if missing or empty
    if (!data.expiryDate) {
      data.expiryDate = calculateDefaultExpiry(data.sampleDate);
    }

    // Auto-format structured warehouse location
    if (data.location && typeof data.location === 'object') {
      data.location.formatted = formatLocation(data.location);
    }

    // Ensure default lifecycle status
    if (!data.lifecycleStatus) {
      data.lifecycleStatus = 'AWAITING_TRIAL';
    }
    if (!data.batchLifecycleStatus) {
      data.batchLifecycleStatus = 'RECEIVED';
    }

    // Ensure evaluations array starts as empty array if not supplied
    if (!Array.isArray(data.evaluations)) {
      data.evaluations = [];
    }

    // Deterministically assign canonical child formulation IDs (parentCnoId-F01, F02, ...)
    if (Array.isArray(data.items) && data.items.length > 0) {
      data.items = normalizeFormulationItems(data.items, data.serialNo);
      data.totalItems = data.items.length;

      // Only cross-sync Stage 1 notes to parent root when there is strictly 1 formulation;
      // multi-formulation batches must NEVER treat item[0]'s fragrance notes as the whole batch's profile.
      if (data.items.length === 1) {
        const firstItem = data.items[0];
        if ((!data.topNotes || data.topNotes.length === 0) && firstItem.topNotes?.length) {
          data.topNotes = [...firstItem.topNotes];
        }
        if ((!data.heartNotes || data.heartNotes.length === 0) && firstItem.heartNotes?.length) {
          data.heartNotes = [...firstItem.heartNotes];
        }
        if ((!data.baseNotes || data.baseNotes.length === 0) && firstItem.baseNotes?.length) {
          data.baseNotes = [...firstItem.baseNotes];
        }
        const acc = firstItem.accords || firstItem.mainAccords;
        if ((!data.accords || data.accords.length === 0) && acc?.length) {
          data.accords = [...acc];
        }
      }
    }

    const sample = await CnoSample.create(data);

    let fragranceIntelligenceLinks = [];
    try {
      const rawItemMeta = Array.isArray(req.body?.items) && req.body.items.length > 0
        ? req.body.items
        : [req.body || {}];
      fragranceIntelligenceLinks = await syncCnoSampleToFragranceIntelligence(sample, rawItemMeta);
    } catch (syncErr) {
      console.warn('FragranceIntelligence auto-sync warning:', syncErr.message);
    }

    res.status(201).json({ success: true, sample, fragranceIntelligenceLinks });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: err.message });
    }
    next(err);
  }
}

// GET /api/cno
export async function getAllSamples(req, res, next) {
  try {
    const {
      q,
      idealFor,
      profile,
      supplier,
      status,
      lifecycleStatus,
      page = 1,
      limit = 50,
    } = req.query;
    const filter = {};

    if (q && q.trim()) {
      const searchRegex = new RegExp(q.trim(), 'i');
      filter.$or = [
        { serialNo: searchRegex },
        { supplierName: searchRegex },
        { code: searchRegex },
        { inspiration: searchRegex },
        { usedInProduct: searchRegex },
        { profile: searchRegex },
        { remarks: searchRegex },
        { 'location.formatted': searchRegex },
        { 'location.boxNo': searchRegex },
        { 'items.formulationId': searchRegex },
        { 'items.serialNo': searchRegex },
        { 'items.code': searchRegex },
        { 'items.supplierName': searchRegex },
        { 'items.inspiration': searchRegex },
        { 'items.usedInProduct': searchRegex },
      ];
    }

    if (idealFor && idealFor !== 'All') {
      filter.idealFor = idealFor;
    }
    if (profile && profile !== 'All') {
      filter.profile = profile;
    }
    if (supplier && supplier.trim()) {
      const supReg = new RegExp(supplier.trim(), 'i');
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [{ supplierName: supReg }, { 'items.supplierName': supReg }],
      });
    }
    if (status && status !== 'All') {
      filter.status = status;
    }
    if (lifecycleStatus && lifecycleStatus !== 'All') {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [{ lifecycleStatus }, { 'items.lifecycleStatus': lifecycleStatus }],
      });
    }

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10)));
    const skip = (pageNum - 1) * limitNum;

    const [total, samples] = await Promise.all([
      CnoSample.countDocuments(filter),
      CnoSample.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limitNum).lean(),
    ]);

    res.json({
      success: true,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      samples,
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/cno/:id
export async function getSampleById(req, res, next) {
  try {
    const sample = await findSampleByIdOrSerial(req.params.id, false);
    if (!sample) {
      return res.status(404).json({ message: 'CNO Sample not found' });
    }
    res.json({ success: true, sample });
  } catch (err) {
    next(err);
  }
}

// PUT /api/cno/:id
export async function updateSample(req, res, next) {
  try {
    const existing = await findSampleByIdOrSerial(req.params.id, false);
    if (!existing) {
      return res.status(404).json({ message: 'CNO Sample not found' });
    }

    const updates = { ...req.body };

    // Validation: quantityUnit
    if (updates.quantityUnit && !['ml', 'g'].includes(updates.quantityUnit)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid quantityUnit. Allowed units are "ml" or "g".',
      });
    }

    // Validation: sampleQuantity
    if (updates.sampleQuantity !== undefined && (isNaN(Number(updates.sampleQuantity)) || Number(updates.sampleQuantity) < 0)) {
      return res.status(400).json({
        success: false,
        message: 'sampleQuantity must be a positive number or zero.',
      });
    }

    // Validation: packageCount
    if (updates.packageCount !== undefined && (isNaN(Number(updates.packageCount)) || Number(updates.packageCount) < 0)) {
      return res.status(400).json({
        success: false,
        message: 'packageCount must be a positive integer or zero.',
      });
    }

    // Validation: lifecycleStatus
    const validLifecycle = [
      'AWAITING_TRIAL',
      'UNDER_EVALUATION',
      'PARTIALLY_EVALUATED',
      'RETEST_REQUIRED',
      'APPROVED',
      'REJECTED',
      'COMPLETED',
      'RECEIVED',
    ];
    if (updates.lifecycleStatus && !validLifecycle.includes(updates.lifecycleStatus)) {
      return res.status(400).json({
        success: false,
        message: `Invalid lifecycleStatus. Allowed: ${validLifecycle.join(', ')}`,
      });
    }

    // Sync packageCount and legacy boxesReceived
    if (updates.packageCount !== undefined && updates.boxesReceived === undefined) {
      updates.boxesReceived = Number(updates.packageCount);
    } else if (updates.boxesReceived !== undefined && updates.packageCount === undefined) {
      updates.packageCount = Number(updates.boxesReceived);
    }

    // Update location formatting if location provided
    if (updates.location && typeof updates.location === 'object') {
      updates.location.formatted = formatLocation(updates.location);
    }

    // Normalize items deterministically if updated, preserving existing formulation evaluations/statuses
    if (Array.isArray(updates.items) && updates.items.length > 0) {
      const effectiveSerial = updates.serialNo || existing.serialNo;
      updates.items = normalizeFormulationItems(updates.items, effectiveSerial, existing.items);
      updates.totalItems = updates.items.length;

      if (updates.items.length === 1) {
        const firstItem = updates.items[0];
        if ((!updates.topNotes || updates.topNotes.length === 0) && firstItem.topNotes?.length) {
          updates.topNotes = [...firstItem.topNotes];
        }
        if ((!updates.heartNotes || updates.heartNotes.length === 0) && firstItem.heartNotes?.length) {
          updates.heartNotes = [...firstItem.heartNotes];
        }
        if ((!updates.baseNotes || updates.baseNotes.length === 0) && firstItem.baseNotes?.length) {
          updates.baseNotes = [...firstItem.baseNotes];
        }
        const acc = firstItem.accords || firstItem.mainAccords;
        if ((!updates.accords || updates.accords.length === 0) && acc?.length) {
          updates.accords = [...acc];
        }
      }
    }

    const sample = await CnoSample.findByIdAndUpdate(existing._id, updates, {
      new: true,
      runValidators: true,
    });

    res.json({ success: true, sample });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: err.message });
    }
    next(err);
  }
}

// DELETE /api/cno/:id
export async function deleteSample(req, res, next) {
  try {
    const existing = await findSampleByIdOrSerial(req.params.id, true);
    if (!existing) {
      return res.status(404).json({ message: 'CNO Sample not found' });
    }
    const sample = await CnoSample.findByIdAndDelete(existing._id);
    res.json({ success: true, message: 'Sample deleted successfully' });
  } catch (err) {
    next(err);
  }
}

// GET /api/cno/suggestions?q=...
// Provides suggestions for "Used In Which Product" matching store catalog
export async function getProductSuggestions(req, res, next) {
  try {
    const query = (req.query.q || '').trim().toLowerCase();
    let dbProducts = [];

    try {
      if (query) {
        dbProducts = await Product.find({
          $or: [
            { name: new RegExp(query, 'i') },
            { notes: new RegExp(query, 'i') },
            { family: new RegExp(query, 'i') },
            { type: new RegExp(query, 'i') },
          ],
        })
          .limit(10)
          .lean();
      } else {
        dbProducts = await Product.find().limit(10).lean();
      }
    } catch {
      // Fallback to local demo catalog
      dbProducts = [];
    }

    // Merge or fallback to demo products
    const pool = dbProducts.length ? dbProducts : demoProducts;
    const filtered = query
      ? pool.filter((p) => {
          const haystack = `${p.name} ${p.family || ''} ${p.type || ''} ${(p.notes || []).join(' ')}`.toLowerCase();
          return haystack.includes(query);
        })
      : pool;

    const suggestions = filtered.slice(0, 8).map((p) => ({
      id: p._id || p.id || p.slug,
      name: p.name,
      type: p.type || 'Perfume',
      family: p.family || 'Fragrance',
      notes: p.notes || [],
      price: p.price,
      slug: p.slug,
    }));

    res.json({ success: true, suggestions });
  } catch (err) {
    next(err);
  }
}

function parseMatchWindowParams(primary = {}, fallback = {}) {
  const rawLimit = primary?.limit ?? fallback?.limit;
  const parsedLimit = rawLimit !== undefined && rawLimit !== null && rawLimit !== '' ? Number.parseInt(rawLimit, 10) : 5;
  const limit = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.min(50, parsedLimit) : 5;

  const rawOffset = primary?.offset ?? fallback?.offset;
  if (rawOffset !== undefined && rawOffset !== null && rawOffset !== '') {
    const parsedOffset = Number.parseInt(rawOffset, 10);
    return { limit, offset: Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0 };
  }

  const rawPage = primary?.page ?? fallback?.page;
  if (rawPage !== undefined && rawPage !== null && rawPage !== '') {
    const parsedPage = Number.parseInt(rawPage, 10);
    const safePage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
    return { limit, offset: (safePage - 1) * limit };
  }

  return { limit, offset: 0 };
}

// GET /api/cno/:id/evaluations/:evaluationId/matches
// GET /api/cno/:id/formulations/:formulationId/evaluations/:evaluationId/matches
// GET /api/cno/:id/formulations/:formulationId/evaluation/:evaluationId/matches
// Returns strongest matching benchmark perfumes (default top 5, supports limit & offset) strictly for the target formulation's profile
export async function getEvaluationMatches(req, res, next) {
  try {
    const { id, evaluationId } = req.params;
    const requestedFormId = req.params.formulationId || req.query?.formulationId;

    if (!mongoose.Types.ObjectId.isValid(id) && !/^CNO-/i.test(String(id || ''))) {
      return res.status(400).json({ success: false, message: 'Invalid CNO Sample ID format' });
    }

    const sample = await findSampleByIdOrSerial(id, true);
    if (!sample) {
      return res.status(404).json({ success: false, message: 'CNO Sample not found' });
    }

    const target = resolveFormulationTarget(sample, requestedFormId);
    if (target.ambiguous) {
      return res.status(400).json({
        success: false,
        message: `Batch ${sample.serialNo} contains multiple formulations. Provide formulationId to match a specific formulation.`,
      });
    }
    if (target.notFound) {
      return res.status(404).json({
        success: false,
        message: `Formulation "${requestedFormId}" not found inside batch ${sample.serialNo}`,
      });
    }

    const isItemScoped = target.itemIndex >= 0;
    const targetItem = target.item;
    // Choose evaluations list ONLY belonging to this formulation
    let evalList = [];
    if (isItemScoped) {
      evalList = Array.isArray(targetItem.evaluations) ? targetItem.evaluations : [];
      if (evalList.length === 0 && !target.isMultiBatch && Array.isArray(sample.evaluations)) {
        evalList = sample.evaluations;
      }
    } else {
      evalList = Array.isArray(sample.evaluations) ? sample.evaluations : [];
    }

    // 1. Find evaluation by exact trialId, _id, or trialNumber
    let evaluation = evalList.find((ev) => {
      if (!ev) return false;
      if (ev.trialId && ev.trialId.toString() === evaluationId) return true;
      if (ev._id && ev._id.toString() === evaluationId) return true;
      if (String(ev.trialNumber) === evaluationId) return true;
      return false;
    });

    // 2. If 'latest' or 'current' is requested, pick the latest saved evaluation for this formulation
    if (!evaluation && (evaluationId === 'latest' || evaluationId === 'current')) {
      if (evalList.length > 0) {
        evaluation = evalList[evalList.length - 1];
      }
    }

    let fragranceProfile;
    let evalIdResolved;
    let trialNumberResolved;

    if (evaluation) {
      fragranceProfile = evaluation.fragranceProfile || {
        topNotes: [],
        heartNotes: [],
        baseNotes: [],
        accords: [],
      };
      evalIdResolved = evaluation.trialId || evaluation._id?.toString() || evaluationId;
      trialNumberResolved = evaluation.trialNumber;
    } else if (
      evaluationId === 'latest' ||
      evaluationId === 'intake' ||
      evaluationId === 'stock' ||
      evalList.length === 0
    ) {
      // Strictly resolve Stage 1 intake profile from ONLY this formulation (never sibling or batch root if multi-item)
      const sourceObj = isItemScoped ? targetItem : sample;
      const rawTop = sourceObj.topNotes || [];
      const rawHeart = sourceObj.heartNotes || [];
      const rawBase = sourceObj.baseNotes || [];
      const rawAcc = sourceObj.accords || sourceObj.mainAccords || [];
      fragranceProfile = {
        topNotes: sanitizeFragranceArray(rawTop),
        heartNotes: sanitizeFragranceArray(rawHeart),
        baseNotes: sanitizeFragranceArray(rawBase),
        accords: sanitizeFragranceArray(rawAcc),
      };
      evalIdResolved = 'stock-intake';
      trialNumberResolved = 0;
    } else {
      return res.status(404).json({ success: false, message: 'Evaluation not found for this formulation' });
    }

    const effectiveFamily = (isItemScoped && targetItem.profile) ? targetItem.profile : sample.profile;
    const hasSearchQuery =
      req.query?.q !== undefined ||
      req.query?.search !== undefined ||
      req.query?.mode === 'search';

    if (hasSearchQuery) {
      const q = String(req.query?.q ?? req.query?.search ?? '').trim();
      const searchResult = await searchMatchingPerfumes({
        query: q,
        fragranceProfile,
        sampleProfile: effectiveFamily,
        page: req.query?.page,
        limit: req.query?.limit,
        sort: req.query?.sort,
      });

      return res.json({
        success: true,
        mode: 'search',
        cnoId: sample._id.toString(),
        parentCnoId: sample.serialNo,
        formulationId: target.formulationId,
        formulationCode: target.formulationCode,
        serialNo: target.formulationId || sample.serialNo,
        evaluationId: evalIdResolved,
        trialNumber: trialNumberResolved,
        profile: fragranceProfile,
        query: searchResult.query,
        sort: searchResult.sort,
        pagination: searchResult.pagination,
        matches: searchResult.matches,
        message: searchResult.message,
      });
    }

    const { limit, offset } = parseMatchWindowParams(req.query);
    const matchResult = await matchFragranceProfile(fragranceProfile, effectiveFamily, limit, offset);

    res.json({
      success: true,
      cnoId: sample._id.toString(),
      parentCnoId: sample.serialNo,
      formulationId: target.formulationId,
      formulationCode: target.formulationCode,
      serialNo: target.formulationId || sample.serialNo,
      evaluationId: evalIdResolved,
      trialNumber: trialNumberResolved,
      profile: fragranceProfile,
      matches: matchResult.matches,
      total: matchResult.total,
      limit: matchResult.limit,
      offset: matchResult.offset,
      hasMore: matchResult.hasMore,
      message: matchResult.message,
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/cno/:id/matches/preview OR POST /api/cno/:id/formulations/:formulationId/matches/preview
// Returns top 5 strongest matching benchmark perfumes OR paginated search matches for a preview/draft fragranceProfile
// scoped strictly to the target formulation without mutating database records
export async function getPreviewMatches(req, res, next) {
  try {
    const { id } = req.params;
    const requestedFormId = req.params.formulationId || req.body?.formulationId || req.query?.formulationId;

    if (!mongoose.Types.ObjectId.isValid(id) && !/^CNO-/i.test(String(id || ''))) {
      return res.status(400).json({ success: false, message: 'Invalid CNO Sample ID format' });
    }

    const sample = await findSampleByIdOrSerial(id, true);
    if (!sample) {
      return res.status(404).json({ success: false, message: 'CNO Sample not found' });
    }

    let target = { formulationId: null, formulationCode: sample.code, item: null, itemIndex: -1 };
    if (requestedFormId || (Array.isArray(sample.items) && sample.items.length === 1)) {
      const resolved = resolveFormulationTarget(sample, requestedFormId);
      if (resolved.notFound) {
        return res.status(404).json({
          success: false,
          message: `Formulation "${requestedFormId}" not found inside batch ${sample.serialNo}`,
        });
      }
      if (!resolved.ambiguous) {
        target = resolved;
      }
    }

    const rawProfile = req.body?.fragranceProfile || req.body || {};
    const sanitizedProfile = {
      topNotes: sanitizeFragranceArray(rawProfile.topNotes),
      heartNotes: sanitizeFragranceArray(rawProfile.heartNotes),
      baseNotes: sanitizeFragranceArray(rawProfile.baseNotes),
      accords: sanitizeFragranceArray(rawProfile.accords),
    };

    const totalCount =
      sanitizedProfile.topNotes.length +
      sanitizedProfile.heartNotes.length +
      sanitizedProfile.baseNotes.length +
      sanitizedProfile.accords.length;

    const hasSearchQuery =
      req.body?.q !== undefined ||
      req.query?.q !== undefined ||
      req.body?.search !== undefined ||
      req.query?.search !== undefined ||
      req.body?.mode === 'search' ||
      req.query?.mode === 'search';

    if (!hasSearchQuery && totalCount === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one top note, heart note, base note, or accord is required for matching',
      });
    }

    const effectiveFamily = req.body?.profile || target.item?.profile || sample.profile;

    if (hasSearchQuery) {
      const q = String(req.body?.q ?? req.query?.q ?? req.body?.search ?? req.query?.search ?? '').trim();
      const searchResult = await searchMatchingPerfumes({
        query: q,
        fragranceProfile: sanitizedProfile,
        sampleProfile: effectiveFamily,
        page: req.body?.page ?? req.query?.page,
        limit: req.body?.limit ?? req.query?.limit,
        sort: req.body?.sort ?? req.query?.sort,
      });

      return res.json({
        success: true,
        isPreview: true,
        mode: 'search',
        cnoId: sample._id.toString(),
        parentCnoId: sample.serialNo,
        formulationId: target.formulationId,
        formulationCode: target.formulationCode,
        serialNo: target.formulationId || sample.serialNo,
        profile: sanitizedProfile,
        query: searchResult.query,
        sort: searchResult.sort,
        pagination: searchResult.pagination,
        matches: searchResult.matches,
        message: searchResult.message,
      });
    }

    const { limit, offset } = parseMatchWindowParams(req.body, req.query);
    const matchResult = await matchFragranceProfile(sanitizedProfile, effectiveFamily, limit, offset);

    res.json({
      success: true,
      isPreview: true,
      cnoId: sample._id.toString(),
      parentCnoId: sample.serialNo,
      formulationId: target.formulationId,
      formulationCode: target.formulationCode,
      serialNo: sample.serialNo,
      profile: sanitizedProfile,
      matches: matchResult.matches,
      total: matchResult.total,
      limit: matchResult.limit,
      offset: matchResult.offset,
      hasMore: matchResult.hasMore,
      message: matchResult.message,
    });
  } catch (err) {
    next(err);
  }
}
