import mongoose from 'mongoose';
import FragranceIntelligence, {
  FRAGRANCE_SOURCE_TYPES,
  normalizeFragranceName,
} from '../models/FragranceIntelligence.js';
import FragranceUsage, {
  FRAGRANCE_USAGE_ENTITY_TYPES,
  FRAGRANCE_USAGE_SOURCES,
} from '../models/FragranceUsage.js';
import CnoSample from '../models/CnoSample.js';
import Product from '../models/Product.js';
import Perfume from '../models/Perfume.js';
import { demoProducts } from '../data/demoProducts.js';

const BENCHMARK_SEED_NAMES = new Set([
  'bleu de chanel',
  'baccarat rouge 540',
  'aventus',
  'sauvage',
  'oud wood',
  'tobacco vanille',
  'santal 33',
  'halfeti',
  'la vie est belle',
  'black opium',
  'lost cherry',
  'omegari',
  'acquia di gio',
  'acqua di gio',
]);

function escapeRegex(str = '') {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function sanitizeStringList(input) {
  if (!input) return [];
  const raw = Array.isArray(input)
    ? input
    : String(input)
        .split(/[\n,]+/)
        .map((s) => s.trim());
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function sanitizeNotesObject(rawNotes = {}, flatFallback = {}) {
  const top = sanitizeStringList(rawNotes?.top ?? flatFallback?.topNotes);
  const heart = sanitizeStringList(rawNotes?.heart ?? flatFallback?.heartNotes ?? flatFallback?.middleNotes);
  const base = sanitizeStringList(rawNotes?.base ?? flatFallback?.baseNotes);
  return { top, heart, base };
}

/**
 * Generates sequential internal code: FI-2026-0001, FI-2026-0002, ...
 */
export async function generateNextInternalCode() {
  const year = new Date().getFullYear();
  const prefix = `FI-${year}-`;
  const docs = await FragranceIntelligence.find(
    { internalCode: new RegExp(`^${prefix}\\d+$`, 'i') },
    { internalCode: 1 }
  ).lean();

  let maxNum = 0;
  const rx = new RegExp(`^${prefix}(\\d+)$`, 'i');
  for (const d of docs) {
    const m = String(d.internalCode || '').match(rx);
    if (m) {
      const n = parseInt(m[1], 10) || 0;
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
}

/**
 * Resolves fragrance source ONLY against local database collections / local store data.
 * Strictly NEVER performs external web scraping, crawling, or Fragrantica HTTP requests.
 * Private proprietary names default to sourceType='PRIVATE', isPrivate=true, linkedPerfumeId=null.
 */
export async function resolveLocalSourceClassification(rawName, options = {}) {
  const cleanName = String(rawName || '').trim();
  const normalized = normalizeFragranceName(cleanName);

  // Explicit admin source selection takes top priority
  if (options.explicitSourceType && FRAGRANCE_SOURCE_TYPES.includes(options.explicitSourceType)) {
    const src = options.explicitSourceType;
    const isPrivate =
      options.explicitIsPrivate !== undefined
        ? Boolean(options.explicitIsPrivate)
        : src === 'PRIVATE';

    let linkedPerfumeId = options.linkedPerfumeId || null;
    let linkedReferenceName = String(options.linkedReferenceName || '').trim();
    let linkedReferenceBrand = String(options.linkedReferenceBrand || '').trim();
    let linkedStoreProductId = options.linkedStoreProductId || null;
    let linkedStoreSlug = String(options.linkedStoreSlug || '').trim();

    if (linkedPerfumeId && mongoose.Types.ObjectId.isValid(String(linkedPerfumeId))) {
      const refPerfume = await Perfume.findById(linkedPerfumeId, { name: 1, brand: 1 }).lean();
      if (refPerfume) {
        linkedReferenceName = linkedReferenceName || refPerfume.name;
        linkedReferenceBrand = linkedReferenceBrand || refPerfume.brand;
      }
    }

    return {
      sourceType: src,
      sourceOverride: true,
      isPrivate,
      linkedPerfumeId: linkedPerfumeId || null,
      linkedStoreProductId: linkedStoreProductId || null,
      linkedStoreSlug,
      linkedReferenceName,
      linkedReferenceBrand,
    };
  }

  if (!normalized) {
    return {
      sourceType: 'PRIVATE',
      sourceOverride: false,
      isPrivate: true,
      linkedPerfumeId: null,
      linkedStoreProductId: null,
      linkedStoreSlug: '',
      linkedReferenceName: '',
      linkedReferenceBrand: '',
    };
  }

  // 1. Exact match against Motiwala Store catalog (Product collection or local demoProducts)
  const storeMatchDb = await Product.findOne(
    { name: new RegExp(`^${escapeRegex(cleanName)}$`, 'i') },
    { _id: 1, name: 1, slug: 1, type: 1 }
  ).lean();

  if (storeMatchDb) {
    return {
      sourceType: 'MOTIWALA_STORE',
      sourceOverride: false,
      isPrivate: false,
      linkedPerfumeId: null,
      linkedStoreProductId: storeMatchDb._id,
      linkedStoreSlug: storeMatchDb.slug || '',
      linkedReferenceName: storeMatchDb.name,
      linkedReferenceBrand: 'Motiwala Perfumes',
    };
  }

  const demoMatch = demoProducts.find(
    (p) => normalizeFragranceName(p.name) === normalized
  );
  if (demoMatch) {
    return {
      sourceType: 'MOTIWALA_STORE',
      sourceOverride: false,
      isPrivate: false,
      linkedPerfumeId: null,
      linkedStoreProductId: null,
      linkedStoreSlug: demoMatch.slug || '',
      linkedReferenceName: demoMatch.name,
      linkedReferenceBrand: 'Motiwala Perfumes',
    };
  }

  // 2. Local benchmark or existing Perfume DB exact normalized match (NO external fetch)
  // Note: Only match exact normalized public perfume name when non-proprietary
  if (options.linkedPerfumeId && mongoose.Types.ObjectId.isValid(String(options.linkedPerfumeId))) {
    const pDoc = await Perfume.findById(options.linkedPerfumeId, { _id: 1, name: 1, brand: 1 }).lean();
    if (pDoc) {
      return {
        sourceType: BENCHMARK_SEED_NAMES.has(normalized) ? 'GLOBAL_BENCHMARK' : 'FRAGRANTICA',
        sourceOverride: false,
        isPrivate: false,
        linkedPerfumeId: pDoc._id,
        linkedStoreProductId: null,
        linkedStoreSlug: '',
        linkedReferenceName: pDoc.name,
        linkedReferenceBrand: pDoc.brand || '',
      };
    }
  }

  const localPerfumeMatch = await Perfume.findOne(
    { normalizedName: normalized },
    { _id: 1, name: 1, brand: 1, rating: 1 }
  )
    .sort({ 'rating.count': -1 })
    .lean();

  if (localPerfumeMatch) {
    return {
      sourceType: BENCHMARK_SEED_NAMES.has(normalized) ? 'GLOBAL_BENCHMARK' : 'FRAGRANTICA',
      sourceOverride: false,
      isPrivate: false,
      linkedPerfumeId: localPerfumeMatch._id,
      linkedStoreProductId: null,
      linkedStoreSlug: '',
      linkedReferenceName: localPerfumeMatch.name,
      linkedReferenceBrand: localPerfumeMatch.brand || '',
    };
  }

  if (BENCHMARK_SEED_NAMES.has(normalized)) {
    return {
      sourceType: 'GLOBAL_BENCHMARK',
      sourceOverride: false,
      isPrivate: false,
      linkedPerfumeId: null,
      linkedStoreProductId: null,
      linkedStoreSlug: '',
      linkedReferenceName: cleanName,
      linkedReferenceBrand: '',
    };
  }

  // 3. Default to confidential PRIVATE Motiwala fragrance
  return {
    sourceType: 'PRIVATE',
    sourceOverride: false,
    isPrivate: true,
    linkedPerfumeId: null,
    linkedStoreProductId: null,
    linkedStoreSlug: '',
    linkedReferenceName: '',
    linkedReferenceBrand: '',
  };
}

/**
 * Checks normalized duplicate matches and nearby similar distinct fragrances
 * without auto-merging distinct proprietary names.
 */
export async function checkNormalizedDuplicates(name, excludeId = null) {
  const cleanName = String(name || '').trim();
  const normalized = normalizeFragranceName(cleanName);
  if (!normalized) return { exactMatches: [], similarMatches: [] };

  const baseFilter = { isArchived: false };
  if (excludeId && mongoose.Types.ObjectId.isValid(String(excludeId))) {
    baseFilter._id = { $ne: new mongoose.Types.ObjectId(String(excludeId)) };
  }

  const exactMatches = await FragranceIntelligence.find({
    ...baseFilter,
    normalizedName: normalized,
  })
    .select('_id displayName normalizedName internalCode sourceType isPrivate linkedReferenceName')
    .limit(5)
    .lean();

  const token = normalized.split(' ')[0];
  let similarMatches = [];
  if (token && token.length >= 3) {
    similarMatches = await FragranceIntelligence.find({
      ...baseFilter,
      normalizedName: {
        $ne: normalized,
        $regex: escapeRegex(token),
        $options: 'i',
      },
    })
      .select('_id displayName normalizedName internalCode sourceType isPrivate')
      .limit(5)
      .lean();
  }

  return { exactMatches, similarMatches };
}

/**
 * Computes total formulation/entity denominator across the system so Usage Frequency %
 * is transparent, consistent, and derived live from MongoDB.
 */
export async function getTotalFormulationDenominator() {
  const [samples, nonSampleUsageCount] = await Promise.all([
    CnoSample.find({}, { items: 1 }).lean(),
    FragranceUsage.countDocuments({
      $or: [{ sampleId: null }, { sampleId: { $exists: false } }],
    }),
  ]);

  let totalCnoFormulations = 0;
  for (const s of samples) {
    totalCnoFormulations += Array.isArray(s.items) && s.items.length > 0 ? s.items.length : 1;
  }

  return totalCnoFormulations + nonSampleUsageCount;
}

/**
 * Computes derived analytics per FragranceIntelligence ID directly from FragranceUsage.
 * Never fabricates missing percentage values: `avgConcentration` stays null when none recorded.
 */
export async function computeAnalyticsMap(fragranceIds = [], denominatorOverride = null) {
  const objectIds = fragranceIds
    .map((id) => (id instanceof mongoose.Types.ObjectId ? id : new mongoose.Types.ObjectId(String(id))))
    .filter(Boolean);

  if (objectIds.length === 0) return new Map();

  const [denominator, agg] = await Promise.all([
    denominatorOverride !== null ? Promise.resolve(denominatorOverride) : getTotalFormulationDenominator(),
    FragranceUsage.aggregate([
      { $match: { fragranceId: { $in: objectIds } } },
      {
        $group: {
          _id: '$fragranceId',
          usageCount: { $sum: 1 },
          firstUsed: { $min: '$usedAt' },
          lastUsed: { $max: '$usedAt' },
          suppliersRaw: { $addToSet: '$supplierName' },
          batchesRaw: { $addToSet: '$batchSerialNo' },
          productTypesNested: { $push: '$productTypes' },
          percentagesRaw: { $push: '$usagePercentage' },
        },
      },
    ]),
  ]);

  const effectiveDenominator = Math.max(denominator || 0, 1);
  const map = new Map();

  for (const row of agg) {
    const validPercentages = (row.percentagesRaw || []).filter(
      (v) => typeof v === 'number' && Number.isFinite(v)
    );
    const avgConcentration =
      validPercentages.length > 0
        ? Number((validPercentages.reduce((sum, n) => sum + n, 0) / validPercentages.length).toFixed(2))
        : null;

    const productTypes = Array.from(
      new Set(
        (row.productTypesNested || [])
          .flat()
          .map((t) => String(t || '').trim())
          .filter(Boolean)
      )
    );

    const suppliers = (row.suppliersRaw || []).map((s) => String(s || '').trim()).filter(Boolean);
    const batches = (row.batchesRaw || []).map((b) => String(b || '').trim()).filter(Boolean);
    const denom = Math.max(effectiveDenominator, row.usageCount);

    map.set(String(row._id), {
      usageCount: row.usageCount,
      usageFrequency: Number(((row.usageCount / denom) * 100).toFixed(2)),
      denominatorCount: denom,
      avgConcentration,
      concentrationCount: validPercentages.length,
      concentrationDisplay: avgConcentration !== null ? `${avgConcentration}%` : 'Recorded',
      firstUsed: row.firstUsed || null,
      lastUsed: row.lastUsed || null,
      distinctBatchesCount: batches.length,
      distinctSuppliersCount: suppliers.length,
      suppliers,
      productTypes,
    });
  }

  return map;
}

export function emptyAnalytics(denominator = 1) {
  return {
    usageCount: 0,
    usageFrequency: 0,
    denominatorCount: Math.max(denominator || 1, 1),
    avgConcentration: null,
    concentrationCount: 0,
    concentrationDisplay: 'Recorded',
    firstUsed: null,
    lastUsed: null,
    distinctBatchesCount: 0,
    distinctSuppliersCount: 0,
    suppliers: [],
    productTypes: [],
  };
}

/**
 * Finds or creates a FragranceIntelligence master record and creates its FragranceUsage link
 * cleanly for a formulation / CNO entry / manual product link.
 */
export async function linkOrCreateFragranceUsage({
  displayName,
  fragranceIntelligenceId = null,
  sourceType = null,
  isPrivate = undefined,
  linkedPerfumeId = null,
  linkedReferenceName = '',
  linkedReferenceBrand = '',
  notes = {},
  accords = [],
  genderTarget = 'Unisex',
  recommendedFormats = [],
  description = '',
  internalNotes = '',
  actor = 'Admin',
  isTestData = false,
  // Usage payload
  entityType = 'CNO_FORMULATION',
  sampleId = null,
  batchSerialNo = '',
  formulationId = '',
  formulationCode = '',
  supplierName = '',
  productName = '',
  productTypes = [],
  idealFor = '',
  usagePercentage = null,
  source = 'ADD_STOCK',
  usedAt = new Date(),
  notesSnapshot = '',
  metadata = {},
}) {
  const cleanName = String(displayName || '').trim();
  const normalized = normalizeFragranceName(cleanName);

  let fragranceDoc = null;

  // 1. Direct ID lookup if user clicked an existing Fragrance Intelligence suggestion
  if (fragranceIntelligenceId && mongoose.Types.ObjectId.isValid(String(fragranceIntelligenceId))) {
    fragranceDoc = await FragranceIntelligence.findOne({
      _id: fragranceIntelligenceId,
      isArchived: false,
    });
  }

  // 2. Normalized exact match lookup (e.g. "amber noir" -> existing "Amber Noir")
  if (!fragranceDoc && normalized) {
    fragranceDoc = await FragranceIntelligence.findOne({
      normalizedName: normalized,
      isArchived: false,
    });
  }

  const sanitizedNotes = sanitizeNotesObject(notes);
  const sanitizedAccords = sanitizeStringList(accords);
  const sanitizedFormats = sanitizeStringList(
    recommendedFormats.length > 0 ? recommendedFormats : productTypes
  );

  let createdNewMaster = false;

  if (!fragranceDoc) {
    if (!cleanName) {
      return { fragrance: null, usage: null, createdNewMaster: false };
    }

    const classification = await resolveLocalSourceClassification(cleanName, {
      explicitSourceType: sourceType,
      explicitIsPrivate: isPrivate,
      linkedPerfumeId,
      linkedReferenceName,
      linkedReferenceBrand,
    });

    const internalCode = await generateNextInternalCode();

    fragranceDoc = await FragranceIntelligence.create({
      displayName: cleanName,
      normalizedName: normalized,
      internalCode,
      ...classification,
      notes: sanitizedNotes,
      accords: sanitizedAccords,
      genderTarget: String(genderTarget || 'Unisex').trim() || 'Unisex',
      recommendedFormats: sanitizedFormats,
      description: String(description || '').trim(),
      internalNotes: String(internalNotes || '').trim(),
      createdBy: actor,
      updatedBy: actor,
      isTestData: Boolean(isTestData),
    });
    createdNewMaster = true;
  } else {
    // Gently backfill missing profile metadata without overwriting user-curated fields or private displayName
    let dirty = false;
    if ((!fragranceDoc.notes?.top || fragranceDoc.notes.top.length === 0) && sanitizedNotes.top.length > 0) {
      fragranceDoc.notes.top = sanitizedNotes.top;
      dirty = true;
    }
    if ((!fragranceDoc.notes?.heart || fragranceDoc.notes.heart.length === 0) && sanitizedNotes.heart.length > 0) {
      fragranceDoc.notes.heart = sanitizedNotes.heart;
      dirty = true;
    }
    if ((!fragranceDoc.notes?.base || fragranceDoc.notes.base.length === 0) && sanitizedNotes.base.length > 0) {
      fragranceDoc.notes.base = sanitizedNotes.base;
      dirty = true;
    }
    if ((!fragranceDoc.accords || fragranceDoc.accords.length === 0) && sanitizedAccords.length > 0) {
      fragranceDoc.accords = sanitizedAccords;
      dirty = true;
    }
    if (sanitizedFormats.length > 0) {
      const mergedFormats = sanitizeStringList([
        ...(fragranceDoc.recommendedFormats || []),
        ...sanitizedFormats,
      ]);
      if (mergedFormats.length > (fragranceDoc.recommendedFormats || []).length) {
        fragranceDoc.recommendedFormats = mergedFormats;
        dirty = true;
      }
    }
    if (dirty) {
      fragranceDoc.markModified('notes');
      fragranceDoc.updatedBy = actor;
      await fragranceDoc.save();
    }
  }

  // 3. Create relational FragranceUsage record (with formulation deduplication guard)
  const cleanEntityType = FRAGRANCE_USAGE_ENTITY_TYPES.includes(entityType)
    ? entityType
    : 'CNO_FORMULATION';
  const cleanSource = FRAGRANCE_USAGE_SOURCES.includes(source) ? source : 'ADD_STOCK';

  const dedupeFilter =
    sampleId && formulationId
      ? {
          fragranceId: fragranceDoc._id,
          sampleId,
          formulationId: String(formulationId).trim(),
        }
      : null;

  let usageDoc = dedupeFilter ? await FragranceUsage.findOne(dedupeFilter) : null;
  let createdNewUsage = false;

  if (!usageDoc) {
    const validPct =
      usagePercentage !== null &&
      usagePercentage !== undefined &&
      usagePercentage !== '' &&
      Number.isFinite(Number(usagePercentage))
        ? Number(usagePercentage)
        : null;

    usageDoc = await FragranceUsage.create({
      fragranceId: fragranceDoc._id,
      entityType: cleanEntityType,
      sampleId: sampleId || null,
      batchSerialNo: String(batchSerialNo || '').trim(),
      formulationId: String(formulationId || '').trim(),
      formulationCode: String(formulationCode || '').trim(),
      supplierName: String(supplierName || '').trim(),
      productName: String(productName || cleanName || fragranceDoc.displayName).trim(),
      productTypes: sanitizeStringList(productTypes),
      idealFor: String(idealFor || '').trim(),
      usagePercentage: validPct,
      source: cleanSource,
      usedAt: usedAt ? new Date(usedAt) : new Date(),
      notesSnapshot: String(notesSnapshot || '').trim(),
      metadata,
      isTestData: Boolean(isTestData),
    });
    createdNewUsage = true;
  }

  return {
    fragrance: fragranceDoc,
    usage: usageDoc,
    createdNewMaster,
    createdNewUsage,
  };
}

/**
 * Hooks into CNO Sample creation (`Add Stock`) to automatically sync each formulation
 * referencing a fragrance name into FragranceIntelligence + FragranceUsage.
 */
export async function syncCnoSampleToFragranceIntelligence(sample, itemMetadata = []) {
  if (!sample) return [];
  const doc = typeof sample.toObject === 'function' ? sample.toObject() : sample;
  const items = Array.isArray(doc.items) && doc.items.length > 0 ? doc.items : [doc];

  const results = [];

  for (let idx = 0; idx < items.length; idx += 1) {
    const it = items[idx] || {};
    const meta = Array.isArray(itemMetadata) ? itemMetadata[idx] || {} : {};
    const explicitId = it.fragranceIntelligenceId || meta.fragranceIntelligenceId || null;
    const rawUsedIn = String(it.usedInProduct || '').trim();
    const rawInspiration = String(it.inspiration || '').trim();

    // Only auto-sync when a product/formulation name or explicit Fragrance Intelligence selection is supplied
    const targetName = rawUsedIn || rawInspiration;
    if (!targetName && !explicitId) continue;

    const cleanFormId =
      it.formulationId || `${doc.serialNo}-F${String(idx + 1).padStart(2, '0')}`;

    const linkedNotesSnapshot = [
      rawInspiration && rawUsedIn && normalizeFragranceName(rawInspiration) !== normalizeFragranceName(rawUsedIn)
        ? `Inspiration: ${rawInspiration}`
        : '',
      it.code ? `Supplier Code: ${it.code}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const rowIsTestData = Boolean(doc.isTestData || it.isTestData || meta.isTestData);

    const outcome = await linkOrCreateFragranceUsage({
      displayName: targetName,
      fragranceIntelligenceId: explicitId,
      notes: {
        top: it.topNotes || [],
        heart: it.heartNotes || [],
        base: it.baseNotes || [],
      },
      accords: it.accords || [],
      genderTarget: it.idealFor || doc.idealFor || 'Unisex',
      recommendedFormats: it.suitableFor || doc.suitableFor || [],
      description: meta.description || '',
      internalNotes: meta.internalNotes || '',
      isTestData: rowIsTestData,
      entityType: doc.items && doc.items.length > 0 ? 'CNO_FORMULATION' : 'CNO_SAMPLE',
      sampleId: doc._id,
      batchSerialNo: doc.serialNo,
      formulationId: cleanFormId,
      formulationCode: it.code || doc.code || '',
      supplierName: it.supplierName || doc.supplierName || '',
      productName: meta.productName || rawUsedIn || targetName,
      productTypes: it.suitableFor || doc.suitableFor || [],
      idealFor: it.idealFor || doc.idealFor || '',
      usagePercentage:
        meta.usagePercentage !== undefined ? meta.usagePercentage : null,
      source: 'ADD_STOCK',
      usedAt: it.sampleDate || doc.sampleDate || doc.createdAt || new Date(),
      notesSnapshot: meta.notesSnapshot || linkedNotesSnapshot,
      metadata: {
        inspirationRaw: rawInspiration,
        usedInProductRaw: rawUsedIn,
        ...(rowIsTestData ? { isTestData: true } : {}),
      },
    });

    if (outcome?.fragrance) {
      results.push({
        formulationId: cleanFormId,
        fragranceId: outcome.fragrance._id,
        displayName: outcome.fragrance.displayName,
        internalCode: outcome.fragrance.internalCode,
        sourceType: outcome.fragrance.sourceType,
        isPrivate: outcome.fragrance.isPrivate,
        createdNewMaster: outcome.createdNewMaster,
      });
    }
  }

  return results;
}

/**
 * Computes global KPI stats, Most Used ranking, and filter facets from MongoDB live.
 */
export async function getFragranceDashboardStats() {
  const [activeRecords, archivedCount, totalFormulationBase, totalUsageDocs, distinctFormulations] =
    await Promise.all([
      FragranceIntelligence.find({ isArchived: false })
        .sort({ createdAt: -1 })
        .lean(),
      FragranceIntelligence.countDocuments({ isArchived: true }),
      getTotalFormulationDenominator(),
      FragranceUsage.countDocuments(),
      FragranceUsage.distinct('formulationId', { formulationId: { $ne: '' } }),
    ]);

  const activeIds = activeRecords.map((r) => r._id);
  const analyticsMap = await computeAnalyticsMap(activeIds, totalFormulationBase);

  const enriched = activeRecords.map((r) => ({
    ...r,
    analytics: analyticsMap.get(String(r._id)) || emptyAnalytics(totalFormulationBase),
  }));

  const sortedByUsage = [...enriched].sort((a, b) => {
    const diff = (b.analytics?.usageCount || 0) - (a.analytics?.usageCount || 0);
    if (diff !== 0) return diff;
    const bLast = b.analytics?.lastUsed ? new Date(b.analytics.lastUsed).getTime() : 0;
    const aLast = a.analytics?.lastUsed ? new Date(a.analytics.lastUsed).getTime() : 0;
    return bLast - aLast;
  });

  const mostUsedCandidate = sortedByUsage.find((r) => (r.analytics?.usageCount || 0) > 0) || null;
  const privateCount = activeRecords.filter((r) => r.isPrivate || r.sourceType === 'PRIVATE').length;

  const sourceCounts = {};
  const productTypesSet = new Set();

  for (const r of enriched) {
    sourceCounts[r.sourceType] = (sourceCounts[r.sourceType] || 0) + 1;
    for (const f of r.recommendedFormats || []) productTypesSet.add(f);
    for (const f of r.analytics?.productTypes || []) productTypesSet.add(f);
  }

  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recentlyAddedCount = activeRecords.filter(
    (r) => new Date(r.createdAt).getTime() >= thirtyDaysAgo
  ).length;

  return {
    totalFragrances: activeRecords.length,
    archivedCount,
    privateFragrances: privateCount,
    totalUsageRecords: totalUsageDocs,
    productsUsingFragrances: distinctFormulations.length,
    recentlyAddedCount,
    denominatorCount: totalFormulationBase,
    mostUsed: mostUsedCandidate
      ? {
          _id: mostUsedCandidate._id,
          displayName: mostUsedCandidate.displayName,
          internalCode: mostUsedCandidate.internalCode,
          sourceType: mostUsedCandidate.sourceType,
          isPrivate: mostUsedCandidate.isPrivate,
          usageCount: mostUsedCandidate.analytics.usageCount,
          usageFrequency: mostUsedCandidate.analytics.usageFrequency,
        }
      : null,
    topUsedFragrances: sortedByUsage.slice(0, 5),
    recentlyAdded: enriched.slice(0, 5),
    sourceBreakdown: sourceCounts,
    availableProductTypes: Array.from(productTypesSet).sort(),
  };
}

/**
 * Lists filtered, sorted, paginated FragranceIntelligence items with derived usage metrics.
 */
export async function listFragrancesWithAnalytics(queryParams = {}) {
  const {
    q = '',
    sourceType = 'All',
    usageFilter = 'most-used',
    productType = 'All',
    includeArchived = 'false',
    page = 1,
    limit = 25,
  } = queryParams;

  const filter = {};
  if (includeArchived !== 'true') {
    filter.isArchived = false;
  }

  if (sourceType && sourceType !== 'All') {
    if (sourceType === 'PRIVATE_ONLY') {
      filter.isPrivate = true;
    } else {
      filter.sourceType = sourceType;
    }
  }

  const search = String(q || '').trim();
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    // Also match fragrances referenced by a matching productName / supplierName / batchSerialNo in FragranceUsage
    const matchingUsages = await FragranceUsage.find(
      {
        $or: [
          { productName: rx },
          { supplierName: rx },
          { batchSerialNo: rx },
          { formulationId: rx },
          { formulationCode: rx },
        ],
      },
      { fragranceId: 1 }
    ).lean();
    const matchedUsageFragIds = matchingUsages.map((u) => u.fragranceId);

    filter.$or = [
      { displayName: rx },
      { normalizedName: rx },
      { internalCode: rx },
      { linkedReferenceName: rx },
      { 'notes.top': rx },
      { 'notes.heart': rx },
      { 'notes.base': rx },
      { accords: rx },
      { description: rx },
      { internalNotes: rx },
      ...(matchedUsageFragIds.length > 0 ? [{ _id: { $in: matchedUsageFragIds } }] : []),
    ];
  }

  const [candidates, totalFormulationBase] = await Promise.all([
    FragranceIntelligence.find(filter)
      .populate('linkedPerfumeId', 'name brand slug urls year gender')
      .lean(),
    getTotalFormulationDenominator(),
  ]);

  const analyticsMap = await computeAnalyticsMap(
    candidates.map((c) => c._id),
    totalFormulationBase
  );

  let items = candidates.map((c) => ({
    ...c,
    analytics: analyticsMap.get(String(c._id)) || emptyAnalytics(totalFormulationBase),
  }));

  if (productType && productType !== 'All') {
    const targetPt = productType.toLowerCase();
    items = items.filter((item) => {
      const formats = [
        ...(item.recommendedFormats || []),
        ...(item.analytics?.productTypes || []),
      ].map((f) => String(f).toLowerCase());
      return formats.some((f) => f === targetPt || f.includes(targetPt));
    });
  }

  if (usageFilter === 'never-used') {
    items = items.filter((item) => (item.analytics?.usageCount || 0) === 0);
  } else if (usageFilter === 'used-only') {
    items = items.filter((item) => (item.analytics?.usageCount || 0) > 0);
  }

  // Sort consistently
  items.sort((a, b) => {
    if (usageFilter === 'least-used') {
      const diff = (a.analytics?.usageCount || 0) - (b.analytics?.usageCount || 0);
      if (diff !== 0) return diff;
    } else if (usageFilter === 'recent') {
      const bTs = new Date(b.analytics?.lastUsed || b.createdAt).getTime();
      const aTs = new Date(a.analytics?.lastUsed || a.createdAt).getTime();
      if (bTs !== aTs) return bTs - aTs;
    } else if (usageFilter === 'az') {
      return a.displayName.localeCompare(b.displayName);
    } else {
      // Default: most-used, tie-broken by lastUsed then createdAt
      const diff = (b.analytics?.usageCount || 0) - (a.analytics?.usageCount || 0);
      if (diff !== 0) return diff;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 25));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const paged = items.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  return {
    items: paged,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages,
    },
  };
}

/**
 * Full Detail Workspace payload for one FragranceIntelligence entry.
 */
export async function getFragranceDetailWorkspace(identifier) {
  let doc = null;
  if (mongoose.Types.ObjectId.isValid(String(identifier))) {
    doc = await FragranceIntelligence.findById(identifier)
      .populate('linkedPerfumeId', 'name brand slug urls year gender accords notes')
      .lean();
  } else {
    doc = await FragranceIntelligence.findOne({
      internalCode: String(identifier || '').trim().toUpperCase(),
    })
      .populate('linkedPerfumeId', 'name brand slug urls year gender accords notes')
      .lean();
  }

  if (!doc) return null;

  const [analyticsMap, usages] = await Promise.all([
    computeAnalyticsMap([doc._id]),
    FragranceUsage.find({ fragranceId: doc._id })
      .sort({ usedAt: -1, createdAt: -1 })
      .lean(),
  ]);

  const analytics = analyticsMap.get(String(doc._id)) || emptyAnalytics();

  // Fetch linked CNO sample status details safely
  const sampleIds = Array.from(
    new Set(usages.map((u) => u.sampleId).filter(Boolean).map((id) => String(id)))
  );
  const sampleDocs =
    sampleIds.length > 0
      ? await CnoSample.find(
          { _id: { $in: sampleIds } },
          {
            serialNo: 1,
            supplierName: 1,
            sampleDate: 1,
            lifecycleStatus: 1,
            batchLifecycleStatus: 1,
            status: 1,
            location: 1,
            items: 1,
          }
        ).lean()
      : [];
  const sampleById = new Map(sampleDocs.map((s) => [String(s._id), s]));

  const enrichedUsages = usages.map((u) => {
    const s = u.sampleId ? sampleById.get(String(u.sampleId)) : null;
    const itemMatch = s?.items?.find((it) => it.formulationId === u.formulationId) || null;
    return {
      ...u,
      sampleStatus: itemMatch?.lifecycleStatus || s?.lifecycleStatus || null,
      batchLifecycleStatus: s?.batchLifecycleStatus || null,
      locationFormatted: s?.location?.formatted || '',
    };
  });

  // Aggregate unique related CNO batches & suppliers
  const relatedSamples = sampleDocs.map((s) => ({
    _id: s._id,
    serialNo: s.serialNo,
    supplierName: s.supplierName,
    sampleDate: s.sampleDate,
    lifecycleStatus: s.lifecycleStatus,
    batchLifecycleStatus: s.batchLifecycleStatus,
    formulationsCount: Array.isArray(s.items) ? s.items.length || 1 : 1,
    matchedFormulations: usages
      .filter((u) => u.sampleId && String(u.sampleId) === String(s._id))
      .map((u) => ({
        formulationId: u.formulationId,
        formulationCode: u.formulationCode,
        productName: u.productName,
        usedAt: u.usedAt,
      })),
  }));

  const supplierMap = new Map();
  for (const u of usages) {
    const sup = String(u.supplierName || '').trim();
    if (!sup) continue;
    if (!supplierMap.has(sup)) {
      supplierMap.set(sup, {
        supplierName: sup,
        count: 0,
        lastSuppliedAt: u.usedAt,
        serials: new Set(),
      });
    }
    const entry = supplierMap.get(sup);
    entry.count += 1;
    if (u.usedAt && new Date(u.usedAt) > new Date(entry.lastSuppliedAt)) {
      entry.lastSuppliedAt = u.usedAt;
    }
    if (u.batchSerialNo) entry.serials.add(u.batchSerialNo);
  }
  const relatedSuppliers = Array.from(supplierMap.values()).map((s) => ({
    supplierName: s.supplierName,
    usageCount: s.count,
    lastSuppliedAt: s.lastSuppliedAt,
    serials: Array.from(s.serials),
  }));

  const timeline = [
    {
      id: `created-${doc._id}`,
      type: 'CREATED',
      title: `Registered internal fragrance "${doc.displayName}"`,
      subtitle: `${doc.internalCode || ''} · Source: ${doc.sourceType}${doc.isPrivate ? ' (Confidential Private)' : ''}`,
      timestamp: doc.createdAt,
    },
    ...enrichedUsages.map((u) => ({
      id: `usage-${u._id}`,
      type: 'USAGE',
      title: `${u.productName || doc.displayName} — ${u.formulationId || u.batchSerialNo || u.entityType}`,
      subtitle: [
        u.supplierName ? `Supplier: ${u.supplierName}` : '',
        u.productTypes?.length ? `Formats: ${u.productTypes.join(', ')}` : '',
        u.usagePercentage !== null && u.usagePercentage !== undefined
          ? `Concentration: ${u.usagePercentage}%`
          : 'Concentration: Recorded',
        `Via ${u.source}`,
      ]
        .filter(Boolean)
        .join(' · '),
      timestamp: u.usedAt || u.createdAt,
    })),
  ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  return {
    fragrance: doc,
    analytics,
    usages: enrichedUsages,
    relatedSamples,
    relatedSuppliers,
    timeline,
  };
}
