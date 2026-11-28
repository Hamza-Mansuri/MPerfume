import 'dotenv/config';
import mongoose from 'mongoose';
import Perfume from '../models/Perfume.js';
import Product from '../models/Product.js';
import CnoSample from '../models/CnoSample.js';
import FragranceIntelligence from '../models/FragranceIntelligence.js';
import FragranceUsage from '../models/FragranceUsage.js';
import { demoProducts } from '../data/demoProducts.js';
import {
  calculateDefaultExpiry,
  formatLocation,
  normalizeFormulationItems,
} from '../controllers/cnoController.js';
import {
  getFragranceDashboardStats,
  syncCnoSampleToFragranceIntelligence,
} from '../services/fragranceIntelligenceService.js';

const TEST_BATCH_SERIALS = [
  'TEST-CNO-001',
  'TEST-CNO-002',
  'TEST-CNO-003',
  'TEST-CNO-004',
  'TEST-CNO-005',
];

async function resolveDatabaseProfiles() {
  // Read live Perfume ("Aventus") read-only so matched benchmark uses real DB notes/accords
  const aventusDoc = await Perfume.findOne(
    { normalizedName: 'aventus' },
    { name: 1, brand: 1, notes: 1, accords: 1, gender: 1 }
  )
    .sort({ 'rating.count': -1 })
    .lean();

  const amberNoirDb = await Product.findOne(
    { name: /^Amber Noir$/i },
    { name: 1, family: 1, notes: 1, type: 1 }
  ).lean();
  const amberNoirSource = amberNoirDb || demoProducts.find((p) => p.name === 'Amber Noir');

  const aventusTop = aventusDoc?.notes?.top?.length
    ? aventusDoc.notes.top.slice(0, 4)
    : ['Pineapple', 'Bergamot', 'Black Currant', 'Apple'];
  const aventusHeart = aventusDoc?.notes?.middle?.length
    ? aventusDoc.notes.middle.slice(0, 4)
    : ['Birch', 'Patchouli', 'Moroccan Jasmine', 'Rose'];
  const aventusBase = aventusDoc?.notes?.base?.length
    ? aventusDoc.notes.base.slice(0, 4)
    : ['Musk', 'Oak Moss', 'Ambergris', 'Vanille'];
  const aventusAccords = aventusDoc?.accords?.length
    ? aventusDoc.accords.map((a) => (typeof a === 'string' ? a : a?.name)).filter(Boolean).slice(0, 5)
    : ['Fruity', 'Sweet', 'Woody', 'Smoky', 'Citrus'];

  const amberNoirNotes = Array.isArray(amberNoirSource?.notes)
    ? amberNoirSource.notes
    : ['Amber', 'Black Pepper', 'Vanilla', 'Patchouli'];
  const amberNoirAccords = amberNoirSource?.family
    ? String(amberNoirSource.family)
        .split(/[\s•·+&,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : ['Amber', 'Spicy'];

  return {
    aventusProfile: {
      topNotes: aventusTop,
      heartNotes: aventusHeart,
      baseNotes: aventusBase,
      accords: aventusAccords,
      idealFor: aventusDoc?.gender === 'Men' ? 'Men' : 'Unisex',
    },
    amberNoirProfile: {
      topNotes: amberNoirNotes.slice(0, 1),
      heartNotes: amberNoirNotes.slice(1, 2),
      baseNotes: amberNoirNotes.slice(2),
      accords: amberNoirAccords,
      idealFor: 'Unisex',
    },
  };
}

function buildTestBatchDefinitions({ aventusProfile, amberNoirProfile }) {
  // 5 CNO sample batches totaling EXACTLY 10 formulations = 10 FragranceUsage records:
  // - TEST Velvet Amber: 3 usages (PRIVATE)
  // - TEST Royal Oud: 2 usages (PRIVATE)
  // - TEST White Musk: 2 usages (PRIVATE)
  // - TEST Secret Blend X-01: 1 usage (PRIVATE, intentionally unmatched in any external/store DB)
  // - Aventus: 1 usage (GLOBAL_BENCHMARK, linked cleanly to real Perfume DB record)
  // - Amber Noir: 1 usage (MOTIWALA_STORE, matched cleanly to Store catalog)
  return [
    {
      serialNo: 'TEST-CNO-001',
      batchId: 'TEST-BATCH-FI-001',
      supplierName: 'TEST Supplier Alpha',
      sampleDate: new Date('2026-11-10T10:00:00.000Z'),
      location: { zone: 'TEST-A', rackNo: 'R1', shelfNo: 'S1', boxNo: 'B1', addressNotes: 'Controlled FI Test Batch' },
      formulations: [
        {
          code: 'TVA-101',
          usedInProduct: 'TEST Velvet Amber',
          inspiration: 'Original Private Formula',
          idealFor: 'Unisex',
          suitableFor: ['Perfume', 'Attar'],
          topNotes: ['Bergamot', 'Saffron'],
          heartNotes: ['Velvet Rose', 'Cashmere Wood'],
          baseNotes: ['Warm Amber', 'Madagascar Vanilla', 'Benzoin'],
          accords: ['Amber', 'Sweet', 'Warm Spicy', 'Powdery'],
          meta: {
            productName: 'TEST Signature Perfume',
            usagePercentage: 20,
            description: 'Rich amber-vanilla signature oil blend used across signature Motiwala lines.',
            internalNotes: 'TEST DATA · First batch trial with TEST Supplier Alpha.',
          },
        },
        {
          code: 'AVT-102',
          usedInProduct: 'Aventus',
          inspiration: 'Aventus (Creed)',
          idealFor: aventusProfile.idealFor,
          suitableFor: ['Perfume'],
          topNotes: aventusProfile.topNotes,
          heartNotes: aventusProfile.heartNotes,
          baseNotes: aventusProfile.baseNotes,
          accords: aventusProfile.accords,
          meta: {
            productName: 'TEST Luxury EDP',
            usagePercentage: 18,
            notesSnapshot: 'Database-matched benchmark reference (Creed Aventus) at 18% EDP oil.',
          },
        },
      ],
    },
    {
      serialNo: 'TEST-CNO-002',
      batchId: 'TEST-BATCH-FI-002',
      supplierName: 'TEST Supplier Beta',
      sampleDate: new Date('2026-11-12T11:30:00.000Z'),
      location: { zone: 'TEST-A', rackNo: 'R1', shelfNo: 'S2', boxNo: 'B2', addressNotes: 'Controlled FI Test Batch' },
      formulations: [
        {
          code: 'TRO-201',
          usedInProduct: 'TEST Royal Oud',
          inspiration: 'Original Private Formula',
          idealFor: 'Unisex',
          suitableFor: ['Attar', 'Perfume'],
          topNotes: ['Cardamom', 'Saffron'],
          heartNotes: ['Cambodian Oud', 'Cedarwood'],
          baseNotes: ['Sandalwood', 'Patchouli', 'Musk'],
          accords: ['Oud', 'Woody', 'Warm Spicy'],
          meta: {
            productName: 'TEST Oud Collection',
            usagePercentage: 24,
            description: 'Deep smoky royal oud concentrate for high-projection attar and oud blends.',
            internalNotes: 'TEST DATA · Private oud base introduced via TEST Supplier Beta.',
          },
        },
        {
          code: 'TWM-202',
          usedInProduct: 'TEST White Musk',
          inspiration: 'Original Private Formula',
          idealFor: 'Unisex',
          suitableFor: ['Deo', 'Body Spray'],
          topNotes: ['Aldehydes', 'Clean Citrus'],
          heartNotes: ['Lily-of-the-Valley', 'White Jasmine'],
          baseNotes: ['White Musk', 'Sandalwood'],
          accords: ['Musky', 'Powdery', 'Fresh'],
          meta: {
            productName: 'TEST Body Spray',
            usagePercentage: 12,
            description: 'Clean crystalline white musk accord suitable for body sprays and ambient mists.',
            internalNotes: 'TEST DATA · Light crisp dry-down test.',
          },
        },
      ],
    },
    {
      serialNo: 'TEST-CNO-003',
      batchId: 'TEST-BATCH-FI-003',
      supplierName: 'TEST Supplier Gamma',
      sampleDate: new Date('2026-11-15T14:00:00.000Z'),
      location: { zone: 'TEST-B', rackNo: 'R2', shelfNo: 'S1', boxNo: 'B1', addressNotes: 'Controlled FI Test Batch' },
      formulations: [
        {
          code: 'TVA-301',
          usedInProduct: 'TEST Velvet Amber',
          inspiration: 'Original Private Formula',
          idealFor: 'Women',
          suitableFor: ['Perfume'],
          topNotes: ['Bergamot', 'Saffron'],
          heartNotes: ['Velvet Rose', 'Cashmere Wood'],
          baseNotes: ['Warm Amber', 'Madagascar Vanilla', 'Benzoin'],
          accords: ['Amber', 'Sweet', 'Warm Spicy', 'Powdery'],
          meta: {
            productName: 'TEST Luxury EDP',
            usagePercentage: 22,
            notesSnapshot: 'Second batch evaluation of TEST Velvet Amber via TEST Supplier Gamma (22%).',
          },
        },
        {
          code: 'SBX-302',
          usedInProduct: 'TEST Secret Blend X-01',
          inspiration: 'Confidential House Formula X-01',
          idealFor: 'Unisex',
          suitableFor: ['Attar', 'Perfume'],
          topNotes: ['Bergamot', 'Pink Pepper'],
          heartNotes: ['Rose', 'Saffron', 'Jasmine'],
          baseNotes: ['Amber', 'Musk', 'Cedarwood'],
          accords: ['Amber', 'Woody', 'Floral', 'Spicy'],
          meta: {
            productName: 'TEST Premium Attar',
            usagePercentage: null, // Explicitly test honest "Recorded" display without fabricated %
            description: 'Strictly confidential proprietary house oil with zero external catalog match.',
            internalNotes: 'TEST DATA · Private formula stored internally without requiring DB match.',
          },
        },
      ],
    },
    {
      serialNo: 'TEST-CNO-004',
      batchId: 'TEST-BATCH-FI-004',
      supplierName: 'TEST Supplier Alpha',
      sampleDate: new Date('2026-11-18T16:15:00.000Z'),
      location: { zone: 'TEST-B', rackNo: 'R2', shelfNo: 'S3', boxNo: 'B4', addressNotes: 'Controlled FI Test Batch' },
      formulations: [
        {
          code: 'TRO-401',
          usedInProduct: 'TEST Royal Oud',
          inspiration: 'Original Private Formula',
          idealFor: 'Men',
          suitableFor: ['Bakhoor', 'Attar'],
          topNotes: ['Cardamom', 'Saffron'],
          heartNotes: ['Cambodian Oud', 'Cedarwood'],
          baseNotes: ['Sandalwood', 'Patchouli', 'Musk'],
          accords: ['Oud', 'Woody', 'Warm Spicy'],
          meta: {
            productName: 'TEST Premium Bakhoor',
            usagePercentage: 26,
            notesSnapshot: 'Second formulation using TEST Royal Oud targeted for TEST Premium Bakhoor.',
          },
        },
        {
          code: 'AMN-402',
          usedInProduct: 'Amber Noir',
          inspiration: 'Amber Noir (Motiwala Store)',
          idealFor: amberNoirProfile.idealFor,
          suitableFor: ['Perfume'],
          topNotes: amberNoirProfile.topNotes,
          heartNotes: amberNoirProfile.heartNotes,
          baseNotes: amberNoirProfile.baseNotes,
          accords: amberNoirProfile.accords,
          meta: {
            productName: 'TEST Night Reserve Perfume',
            usagePercentage: 18,
            notesSnapshot: 'Store-linked formulation using Amber Noir catalog profile.',
          },
        },
      ],
    },
    {
      serialNo: 'TEST-CNO-005',
      batchId: 'TEST-BATCH-FI-005',
      supplierName: 'TEST Supplier Beta',
      sampleDate: new Date('2026-11-22T09:45:00.000Z'),
      location: { zone: 'TEST-C', rackNo: 'R1', shelfNo: 'S2', boxNo: 'B3', addressNotes: 'Controlled FI Test Batch' },
      formulations: [
        {
          code: 'TVA-501',
          usedInProduct: 'TEST Velvet Amber',
          inspiration: 'Original Private Formula',
          idealFor: 'Unisex',
          suitableFor: ['Attar'],
          topNotes: ['Bergamot', 'Saffron'],
          heartNotes: ['Velvet Rose', 'Cashmere Wood'],
          baseNotes: ['Warm Amber', 'Madagascar Vanilla', 'Benzoin'],
          accords: ['Amber', 'Sweet', 'Warm Spicy', 'Powdery'],
          meta: {
            productName: 'TEST Premium Attar',
            usagePercentage: 18,
            notesSnapshot: 'Third formulation using TEST Velvet Amber (concentrated Attar format).',
          },
        },
        {
          code: 'TWM-502',
          usedInProduct: 'TEST White Musk',
          inspiration: 'Original Private Formula',
          idealFor: 'Unisex',
          suitableFor: ['Room Freshener (R/F)'],
          topNotes: ['Aldehydes', 'Clean Citrus'],
          heartNotes: ['Lily-of-the-Valley', 'White Jasmine'],
          baseNotes: ['White Musk', 'Sandalwood'],
          accords: ['Musky', 'Powdery', 'Fresh'],
          meta: {
            productName: 'TEST Room Freshener',
            usagePercentage: 10,
            notesSnapshot: 'Second usage of TEST White Musk formulated for TEST Room Freshener.',
          },
        },
      ],
    },
  ];
}

export async function getCollectionSnapshot() {
  return {
    perfumes: await Perfume.countDocuments(),
    cnosamples: await CnoSample.countDocuments(),
    products: await Product.countDocuments(),
    fragrance_intelligences: await FragranceIntelligence.countDocuments(),
    fragrance_usages: await FragranceUsage.countDocuments(),
    test_cnosamples: await CnoSample.countDocuments({ isTestData: true }),
    test_fragrance_intelligences: await FragranceIntelligence.countDocuments({ isTestData: true }),
    test_fragrance_usages: await FragranceUsage.countDocuments({ isTestData: true }),
  };
}

export async function cleanupTestData() {
  const before = await getCollectionSnapshot();

  // 1. Delete ONLY test usages (isTestData: true or linked to TEST-CNO-001..005)
  const testSamples = await CnoSample.find(
    { $or: [{ isTestData: true }, { serialNo: { $in: TEST_BATCH_SERIALS } }] },
    { _id: 1, serialNo: 1 }
  ).lean();
  const testSampleIds = testSamples.map((s) => s._id);

  const deletedUsages = await FragranceUsage.deleteMany({
    $or: [
      { isTestData: true },
      ...(testSampleIds.length > 0 ? [{ sampleId: { $in: testSampleIds } }] : []),
      { batchSerialNo: { $in: TEST_BATCH_SERIALS } },
    ],
  });

  // 2. Delete ONLY FragranceIntelligence records marked isTestData: true that have zero real non-test usages left
  const testFrags = await FragranceIntelligence.find({ isTestData: true }, { _id: 1, displayName: 1 }).lean();
  let deletedFragsCount = 0;
  for (const frag of testFrags) {
    const remainingRealUsages = await FragranceUsage.countDocuments({
      fragranceId: frag._id,
      isTestData: { $ne: true },
    });
    if (remainingRealUsages === 0) {
      await FragranceIntelligence.deleteOne({ _id: frag._id, isTestData: true });
      deletedFragsCount += 1;
    }
  }

  // 3. Delete ONLY test CnoSample records
  const deletedSamples = await CnoSample.deleteMany({
    $or: [{ isTestData: true }, { serialNo: { $in: TEST_BATCH_SERIALS } }],
  });

  const after = await getCollectionSnapshot();
  return {
    action: 'cleanup',
    before,
    deleted: {
      cnosamples: deletedSamples.deletedCount || 0,
      fragrance_intelligences: deletedFragsCount,
      fragrance_usages: deletedUsages.deletedCount || 0,
    },
    after,
  };
}

export async function seedTestData() {
  const before = await getCollectionSnapshot();
  const profiles = await resolveDatabaseProfiles();
  const batches = buildTestBatchDefinitions(profiles);

  const syncedSamples = [];

  for (const b of batches) {
    const rawItems = b.formulations.map((f) => ({
      sampleDate: b.sampleDate,
      supplierName: b.supplierName,
      code: f.code,
      usedInProduct: f.usedInProduct,
      inspiration: f.inspiration,
      idealFor: f.idealFor,
      suitableFor: f.suitableFor,
      packageCount: 1,
      sampleQuantity: 50,
      quantityUnit: 'ml',
      boxesReceived: 1,
      location: b.location,
      lifecycleStatus: 'AWAITING_TRIAL',
      price: 1200,
      expiryDate: calculateDefaultExpiry(b.sampleDate),
      profile: f.accords.slice(0, 2).join(' • ') || 'Oriental',
      topNotes: f.topNotes,
      heartNotes: f.heartNotes,
      baseNotes: f.baseNotes,
      accords: f.accords,
    }));

    const existing = await CnoSample.findOne({ serialNo: b.serialNo });
    const normalizedItems = normalizeFormulationItems(rawItems, b.serialNo, existing?.items || []);

    const samplePayload = {
      serialNo: b.serialNo,
      batchId: b.batchId,
      totalItems: normalizedItems.length,
      totalUnits: normalizedItems.length,
      totalValuation: normalizedItems.length * 1200,
      items: normalizedItems,
      sampleDate: b.sampleDate,
      supplierName: b.supplierName,
      code: b.formulations.map((f) => f.code).join(', '),
      inspiration: b.formulations.map((f) => f.inspiration).join(', '),
      usedInProduct: b.formulations.map((f) => f.usedInProduct).join(', '),
      idealFor: b.formulations[0].idealFor,
      suitableFor: Array.from(new Set(b.formulations.flatMap((f) => f.suitableFor))),
      packageCount: normalizedItems.length,
      sampleQuantity: normalizedItems.length * 50,
      quantityUnit: 'ml',
      boxesReceived: normalizedItems.length,
      price: 1200,
      expiryDate: calculateDefaultExpiry(b.sampleDate),
      location: {
        ...b.location,
        formatted: formatLocation(b.location),
      },
      profile: b.formulations[0].accords.slice(0, 2).join(' • '),
      lifecycleStatus: 'AWAITING_TRIAL',
      batchLifecycleStatus: 'RECEIVED',
      isTestData: true,
    };

    let sampleDoc;
    if (existing) {
      Object.assign(existing, samplePayload);
      sampleDoc = await existing.save();
    } else {
      sampleDoc = await CnoSample.create(samplePayload);
    }

    const itemMeta = b.formulations.map((f) => ({
      ...f.meta,
      isTestData: true,
    }));

    const links = await syncCnoSampleToFragranceIntelligence(sampleDoc, itemMeta);
    syncedSamples.push({
      serialNo: sampleDoc.serialNo,
      sampleId: sampleDoc._id.toString(),
      links,
    });
  }

  const dashboardSummary = await getFragranceDashboardStats();
  const after = await getCollectionSnapshot();

  return {
    action: 'seed',
    before,
    after,
    syncedSamples,
    dashboardSummary: {
      totalFragrances: dashboardSummary.totalFragrances,
      privateFragrances: dashboardSummary.privateFragrances,
      totalUsageRecords: dashboardSummary.totalUsageRecords,
      denominatorCount: dashboardSummary.denominatorCount,
      mostUsed: dashboardSummary.mostUsed,
    },
  };
}

// Execute cleanly only when invoked directly via CLI
const isMain =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());

if (isMain) {
  const isCleanup = process.argv.includes('--cleanup');
  (async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    try {
      const result = isCleanup ? await cleanupTestData() : await seedTestData();
      console.log('========================================================================');
      console.log(`   FRAGRANCE INTELLIGENCE TEST DATA — ${isCleanup ? 'CLEANUP' : 'SEED'}`);
      console.log('========================================================================');
      console.log('BEFORE COUNTS:', JSON.stringify(result.before));
      console.log('AFTER  COUNTS:', JSON.stringify(result.after));
      if (isCleanup) {
        console.log('REMOVED TEST RECORDS:', JSON.stringify(result.deleted));
      } else {
        console.log('SUMMARY:', JSON.stringify(result.dashboardSummary));
      }
      if (result.before.perfumes !== result.after.perfumes) {
        throw new Error(`SAFETY ERROR: perfumes count changed (${result.before.perfumes} -> ${result.after.perfumes})`);
      }
    } finally {
      await mongoose.disconnect();
    }
  })().catch((err) => {
    console.error('Seed/Cleanup failed:', err);
    process.exit(1);
  });
}
