import 'dotenv/config';
import mongoose from 'mongoose';
import Perfume from '../models/Perfume.js';

const FRAGRANTICA_HOST_RE = /(^|\.)(fimgs\.net|fragrantica\.com)$/i;

/**
 * Extract lowercase hostname from a URL string safely (never performs network calls).
 */
export function extractHostname(urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return '';
  const trimmed = urlStr.trim();
  if (!trimmed) return '';
  try {
    return new URL(trimmed).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Pure classification logic for perfume image governance backfill.
 * Never overwrites explicitly VERIFIED records or curated non-legacy sources.
 */
export function classifyPerfumeImageFields(doc) {
  const existingSource = doc?.imageSource || null;
  const existingLicense = doc?.imageLicense || null;
  const existingStatus = doc?.imageStatus || null;
  const primaryUrl = typeof doc?.images?.primary === 'string' ? doc.images.primary.trim() : '';

  // Never overwrite explicitly verified or curated non-dataset/non-none assets
  if (
    existingStatus === 'VERIFIED' ||
    (existingSource && !['EXISTING_DATASET', 'NONE'].includes(existingSource))
  ) {
    return {
      skip: true,
      reason: 'already_verified',
      category: 'alreadyVerified',
    };
  }

  // Preserve BROKEN or REJECTED governance state across idempotent re-runs
  if (existingStatus === 'BROKEN' || existingStatus === 'REJECTED') {
    return {
      skip: true,
      reason: `preserved_${existingStatus.toLowerCase()}`,
      category: existingStatus === 'BROKEN' ? 'broken' : 'rejected',
    };
  }

  let target;
  let category;

  if (primaryUrl) {
    const host = extractHostname(primaryUrl);
    if (FRAGRANTICA_HOST_RE.test(host)) {
      target = {
        imageSource: 'EXISTING_DATASET',
        imageLicense: 'UNVERIFIED_EXTERNAL',
        imageStatus: 'UNVERIFIED_LEGACY',
      };
      category = 'legacyFimgs';
    } else {
      target = {
        imageSource: 'EXISTING_DATASET',
        imageLicense: 'UNVERIFIED_EXTERNAL',
        imageStatus: 'UNVERIFIED_LEGACY',
      };
      category = 'legacyOther';
    }
  } else {
    target = {
      imageSource: 'NONE',
      imageLicense: 'NONE',
      imageStatus: 'PLACEHOLDER',
    };
    category = 'placeholder';
  }

  const unchanged =
    existingSource === target.imageSource &&
    existingLicense === target.imageLicense &&
    existingStatus === target.imageStatus;

  return {
    skip: unchanged,
    reason: unchanged ? 'already_classified' : 'classify',
    category,
    target,
  };
}

/**
 * Runs a dry-run or live metadata backfill without touching core fragrance fields or network APIs.
 */
export async function runClassification({ execute = false } = {}) {
  if (!process.env.MONGODB_URI) {
    throw new Error('Database connection environment variable is missing.');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  const coll = db.collection('perfumes');

  try {
    const baselineCounts = {
      perfumes: await coll.countDocuments(),
      cnosamples: await db.collection('cnosamples').countDocuments(),
      products: await db.collection('products').countDocuments(),
      users: await db.collection('users').countDocuments(),
      raw_imports: await db.collection('raw_imports').countDocuments(),
      withPrimaryUrl: await coll.countDocuments({ 'images.primary': { $type: 'string', $ne: '' } }),
      withFragranticaUrl: await coll.countDocuments({ 'urls.fragrantica': { $type: 'string', $ne: '' } }),
      withFragranticaId: await coll.countDocuments({ fragranticaId: { $type: 'string', $ne: '' } }),
    };

    const report = {
      mode: execute ? 'EXECUTE' : 'DRY_RUN',
      totalPerfumes: baselineCounts.perfumes,
      existingExternalImages: 0,
      missingImages: 0,
      alreadyVerifiedImages: 0,
      alreadyTerminalImages: 0,
      legacyImages: 0,
      placeholderRecords: 0,
      updatesPlanned: 0,
      updatesApplied: 0,
      skippedAlreadyClassified: 0,
    };

    const batchSize = 1000;
    let ops = [];

    const cursor = coll.find(
      {},
      {
        projection: {
          _id: 1,
          'images.primary': 1,
          imageSource: 1,
          imageLicense: 1,
          imageStatus: 1,
        },
      }
    );

    for await (const doc of cursor) {
      const hasPrimary = typeof doc.images?.primary === 'string' && doc.images.primary.trim().length > 0;
      if (hasPrimary) {
        report.existingExternalImages++;
      } else {
        report.missingImages++;
      }

      const decision = classifyPerfumeImageFields(doc);

      if (decision.category === 'alreadyVerified') {
        report.alreadyVerifiedImages++;
        continue;
      }
      if (decision.category === 'broken' || decision.category === 'rejected') {
        report.alreadyTerminalImages++;
        continue;
      }
      if (decision.category === 'legacyFimgs' || decision.category === 'legacyOther') {
        report.legacyImages++;
      } else if (decision.category === 'placeholder') {
        report.placeholderRecords++;
      }

      if (decision.skip) {
        report.skippedAlreadyClassified++;
        continue;
      }

      report.updatesPlanned++;
      if (execute) {
        ops.push({
          updateOne: {
            filter: {
              _id: doc._id,
              imageStatus: { $ne: 'VERIFIED' },
            },
            update: {
              $set: decision.target,
            },
          },
        });

        if (ops.length >= batchSize) {
          const res = await Perfume.collection.bulkWrite(ops, { ordered: false });
          report.updatesApplied += res.modifiedCount || 0;
          ops = [];
        }
      }
    }

    if (execute && ops.length > 0) {
      const res = await Perfume.collection.bulkWrite(ops, { ordered: false });
      report.updatesApplied += res.modifiedCount || 0;
    }

    const postCounts = {
      perfumes: await coll.countDocuments(),
      cnosamples: await db.collection('cnosamples').countDocuments(),
      products: await db.collection('products').countDocuments(),
      users: await db.collection('users').countDocuments(),
      raw_imports: await db.collection('raw_imports').countDocuments(),
      withPrimaryUrl: await coll.countDocuments({ 'images.primary': { $type: 'string', $ne: '' } }),
      withFragranticaUrl: await coll.countDocuments({ 'urls.fragrantica': { $type: 'string', $ne: '' } }),
      withFragranticaId: await coll.countDocuments({ fragranticaId: { $type: 'string', $ne: '' } }),
    };

    const statusDistribution = await coll
      .aggregate([
        { $group: { _id: '$imageStatus', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ])
      .toArray();

    return {
      report,
      baselineCounts,
      postCounts,
      statusDistribution,
    };
  } finally {
    await mongoose.disconnect();
  }
}

const isCli = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isCli) {
  const execute = process.argv.includes('--execute');
  runClassification({ execute })
    .then((result) => {
      console.log('====================================================');
      console.log(`  PERFUME IMAGE GOVERNANCE [${result.report.mode}]`);
      console.log('====================================================');
      console.log(JSON.stringify(result, null, 2));
    })
    .catch((err) => {
      console.error('Classification failed:', err.message);
      process.exit(1);
    });
}
