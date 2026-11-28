import mongoose from 'mongoose';
import FragranceIntelligence, {
  FRAGRANCE_SOURCE_TYPES,
  normalizeFragranceName,
} from '../models/FragranceIntelligence.js';
import FragranceUsage from '../models/FragranceUsage.js';
import CnoSample from '../models/CnoSample.js';
import Product from '../models/Product.js';
import Perfume from '../models/Perfume.js';
import { demoProducts } from '../data/demoProducts.js';
import {
  checkNormalizedDuplicates,
  computeAnalyticsMap,
  generateNextInternalCode,
  getFragranceDashboardStats,
  linkOrCreateFragranceUsage,
  listFragrancesWithAnalytics,
  resolveLocalSourceClassification,
  sanitizeNotesObject,
  sanitizeStringList,
} from '../services/fragranceIntelligenceService.js';

function escapeRegex(str = '') {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getActorName(req) {
  return req.user?.name || req.user?.email || 'Admin';
}

// GET /api/fragrance-intelligence/summary
export async function getSummary(req, res, next) {
  try {
    const summary = await getFragranceDashboardStats();
    res.json({ success: true, summary });
  } catch (err) {
    next(err);
  }
}

// GET /api/fragrance-intelligence/suggestions?q=...
// Confidential authenticated autocomplete combining FragranceIntelligence + local catalog references
export async function getSuggestions(req, res, next) {
  try {
    const q = String(req.query.q || '').trim();
    const normalized = normalizeFragranceName(q);
    const rx = q ? new RegExp(escapeRegex(q), 'i') : null;

    const intelFilter = { isArchived: false };
    if (rx) {
      intelFilter.$or = [
        { displayName: rx },
        { normalizedName: rx },
        { internalCode: rx },
        { linkedReferenceName: rx },
        { accords: rx },
        { 'notes.top': rx },
        { 'notes.heart': rx },
        { 'notes.base': rx },
      ];
    }

    const intelDocs = await FragranceIntelligence.find(intelFilter)
      .sort({ updatedAt: -1 })
      .limit(12)
      .lean();

    const analyticsMap = await computeAnalyticsMap(intelDocs.map((d) => d._id));

    const intelligence = intelDocs
      .map((d) => {
        const analytics = analyticsMap.get(String(d._id));
        return {
          _id: d._id,
          displayName: d.displayName,
          normalizedName: d.normalizedName,
          internalCode: d.internalCode,
          sourceType: d.sourceType,
          isPrivate: d.isPrivate,
          linkedReferenceName: d.linkedReferenceName,
          usageCount: analytics?.usageCount || 0,
          recommendedFormats: d.recommendedFormats || [],
          notes: d.notes || { top: [], heart: [], base: [] },
          accords: d.accords || [],
        };
      })
      .sort((a, b) => b.usageCount - a.usageCount);

    const exactMatch = normalized
      ? intelligence.find((item) => item.normalizedName === normalized) || null
      : null;

    // Local store & Perfume DB matches (NO external crawling)
    let storeCatalog = [];
    try {
      const dbProducts = rx
        ? await Product.find({ name: rx }).limit(6).lean()
        : await Product.find().limit(6).lean();
      const pool = dbProducts.length ? dbProducts : demoProducts;
      storeCatalog = pool
        .filter((p) => !q || String(p.name || '').toLowerCase().includes(q.toLowerCase()))
        .slice(0, 5)
        .map((p) => ({
          id: p._id || p.slug,
          name: p.name,
          slug: p.slug || '',
          type: p.type || 'Perfume',
          family: p.family || '',
          price: p.price,
        }));
    } catch {
      storeCatalog = [];
    }

    let localPerfumes = [];
    if (q.length >= 2) {
      localPerfumes = await Perfume.find(
        {
          $or: [
            { normalizedName: new RegExp(escapeRegex(normalized), 'i') },
            { name: rx },
          ],
        },
        { _id: 1, name: 1, brand: 1, year: 1, gender: 1 }
      )
        .sort({ 'rating.count': -1 })
        .limit(5)
        .lean();
    }

    const storeExact = normalized
      ? storeCatalog.find((p) => normalizeFragranceName(p.name) === normalized)
      : null;
    const perfumeExact = normalized
      ? localPerfumes.find((p) => normalizeFragranceName(p.name) === normalized)
      : null;

    const willCreateNewPrivate = Boolean(q.length >= 2 && !exactMatch && !storeExact && !perfumeExact);

    res.json({
      success: true,
      query: q,
      exactMatch,
      willCreateNewPrivate,
      predictedSourceType: exactMatch
        ? exactMatch.sourceType
        : storeExact
        ? 'MOTIWALA_STORE'
        : perfumeExact
        ? 'FRAGRANTICA'
        : 'PRIVATE',
      intelligence,
      storeCatalog,
      localPerfumes,
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/fragrance-intelligence/check-duplicate
export async function checkDuplicate(req, res, next) {
  try {
    const name = String(req.body?.displayName || req.query?.q || '').trim();
    const excludeId = req.body?.excludeId || null;
    if (!name) {
      return res.json({ success: true, exactMatches: [], similarMatches: [], previewSourceType: 'PRIVATE' });
    }
    const [dups, previewClass] = await Promise.all([
      checkNormalizedDuplicates(name, excludeId),
      resolveLocalSourceClassification(name, {}),
    ]);
    res.json({
      success: true,
      ...dups,
      previewSourceType: previewClass.sourceType,
      previewIsPrivate: previewClass.isPrivate,
      previewReferenceName: previewClass.linkedReferenceName || '',
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/fragrance-intelligence
export async function listFragrances(req, res, next) {
  try {
    const result = await listFragrancesWithAnalytics(req.query);
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

// POST /api/fragrance-intelligence
export async function createFragrance(req, res, next) {
  try {
    const rawName = String(req.body?.displayName || req.body?.name || '').trim();
    if (!rawName) {
      return res.status(400).json({
        success: false,
        message: 'Fragrance display name is required',
      });
    }

    const normalized = normalizeFragranceName(rawName);
    const { exactMatches, similarMatches } = await checkNormalizedDuplicates(rawName);

    // Normalized exact collision: refuse blind duplicate unless user confirmed intentional distinct override
    if (exactMatches.length > 0 && !req.body?.confirmDuplicate) {
      return res.status(409).json({
        success: false,
        code: 'DUPLICATE_NORMALIZED_FRAGRANCE',
        message: `Existing fragrance found: ${exactMatches[0].displayName} (${exactMatches[0].internalCode || 'Existing record'}). Link or open existing record instead.`,
        existing: exactMatches[0],
        similarMatches,
      });
    }

    const requestedSource = req.body?.sourceType;
    if (requestedSource && !FRAGRANCE_SOURCE_TYPES.includes(requestedSource)) {
      return res.status(400).json({
        success: false,
        message: `Invalid sourceType. Allowed values: ${FRAGRANCE_SOURCE_TYPES.join(', ')}`,
      });
    }

    const classification = await resolveLocalSourceClassification(rawName, {
      explicitSourceType: requestedSource || 'PRIVATE',
      explicitIsPrivate: req.body?.isPrivate,
      linkedPerfumeId: req.body?.linkedPerfumeId || null,
      linkedStoreProductId: req.body?.linkedStoreProductId || null,
      linkedStoreSlug: req.body?.linkedStoreSlug || '',
      linkedReferenceName: req.body?.linkedReferenceName || '',
      linkedReferenceBrand: req.body?.linkedReferenceBrand || '',
    });

    let internalCode = String(req.body?.internalCode || '').trim().toUpperCase();
    if (!internalCode) {
      internalCode = await generateNextInternalCode();
    } else {
      const codeExists = await FragranceIntelligence.findOne({ internalCode }).lean();
      if (codeExists) {
        return res.status(409).json({
          success: false,
          message: `Internal code "${internalCode}" is already assigned to ${codeExists.displayName}`,
        });
      }
    }

    const notes = sanitizeNotesObject(req.body?.notes, req.body);
    const accords = sanitizeStringList(req.body?.accords);
    const recommendedFormats = sanitizeStringList(req.body?.recommendedFormats || req.body?.productTypes);

    const fragrance = await FragranceIntelligence.create({
      displayName: rawName,
      normalizedName: normalized,
      internalCode,
      ...classification,
      notes,
      accords,
      genderTarget: String(req.body?.genderTarget || 'Unisex').trim() || 'Unisex',
      recommendedFormats,
      description: String(req.body?.description || '').trim(),
      internalNotes: String(req.body?.internalNotes || '').trim(),
      createdBy: getActorName(req),
      updatedBy: getActorName(req),
    });

    // Optional initial usage link if user supplied product usage right away
    let initialUsage = null;
    if (req.body?.initialUsage && req.body.initialUsage.productName) {
      const u = req.body.initialUsage;
      const outcome = await linkOrCreateFragranceUsage({
        displayName: fragrance.displayName,
        fragranceIntelligenceId: fragrance._id,
        entityType: u.entityType || 'PRODUCT',
        productName: u.productName,
        productTypes: sanitizeStringList(u.productTypes || recommendedFormats),
        supplierName: u.supplierName || '',
        batchSerialNo: u.batchSerialNo || '',
        formulationId: u.formulationId || '',
        usagePercentage: u.usagePercentage ?? null,
        source: u.source || 'MANUAL',
        usedAt: u.usedAt || new Date(),
        notesSnapshot: u.notesSnapshot || '',
      });
      initialUsage = outcome.usage;
    }

    const detail = await getFragranceDetailSafe(fragrance._id);
    res.status(201).json({
      success: true,
      fragrance: detail?.fragrance || fragrance,
      analytics: detail?.analytics,
      initialUsage,
      similarMatches,
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A fragrance with that internal code already exists',
      });
    }
    next(err);
  }
}

async function getFragranceDetailSafe(id) {
  const { getFragranceDetailWorkspace } = await import('../services/fragranceIntelligenceService.js');
  return getFragranceDetailWorkspace(id);
}

// GET /api/fragrance-intelligence/:id
export async function getFragranceById(req, res, next) {
  try {
    const detail = await getFragranceDetailSafe(req.params.id);
    if (!detail) {
      return res.status(404).json({
        success: false,
        message: 'Fragrance Intelligence record not found',
      });
    }
    res.json({ success: true, ...detail });
  } catch (err) {
    next(err);
  }
}

// PUT /api/fragrance-intelligence/:id
export async function updateFragrance(req, res, next) {
  try {
    const doc = mongoose.Types.ObjectId.isValid(req.params.id)
      ? await FragranceIntelligence.findById(req.params.id)
      : await FragranceIntelligence.findOne({ internalCode: String(req.params.id).trim().toUpperCase() });

    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Fragrance Intelligence record not found',
      });
    }

    if (req.body?.displayName !== undefined) {
      const nextName = String(req.body.displayName || '').trim();
      if (!nextName) {
        return res.status(400).json({ success: false, message: 'Display name cannot be empty' });
      }
      const nextNorm = normalizeFragranceName(nextName);
      const conflict = await FragranceIntelligence.findOne({
        _id: { $ne: doc._id },
        normalizedName: nextNorm,
        isArchived: false,
      }).lean();
      if (conflict && !req.body?.confirmDuplicate) {
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_NORMALIZED_FRAGRANCE',
          message: `Another active fragrance "${conflict.displayName}" already uses that normalized name.`,
          existing: conflict,
        });
      }
      doc.displayName = nextName;
      doc.normalizedName = nextNorm;
    }

    if (req.body?.internalCode !== undefined) {
      const nextCode = String(req.body.internalCode || '').trim().toUpperCase();
      if (nextCode && nextCode !== doc.internalCode) {
        const dup = await FragranceIntelligence.findOne({
          _id: { $ne: doc._id },
          internalCode: nextCode,
        }).lean();
        if (dup) {
          return res.status(409).json({
            success: false,
            message: `Internal code "${nextCode}" is already used by ${dup.displayName}`,
          });
        }
        doc.internalCode = nextCode;
      }
    }

    if (req.body?.sourceType !== undefined) {
      if (!FRAGRANCE_SOURCE_TYPES.includes(req.body.sourceType)) {
        return res.status(400).json({
          success: false,
          message: `Invalid sourceType. Allowed: ${FRAGRANCE_SOURCE_TYPES.join(', ')}`,
        });
      }
      doc.sourceType = req.body.sourceType;
      doc.sourceOverride = true;
      if (req.body.isPrivate === undefined) {
        doc.isPrivate = doc.sourceType === 'PRIVATE';
      }
    }

    if (req.body?.isPrivate !== undefined) {
      doc.isPrivate = Boolean(req.body.isPrivate);
      doc.sourceOverride = true;
    }

    if (req.body?.linkedPerfumeId !== undefined) {
      if (!req.body.linkedPerfumeId) {
        doc.linkedPerfumeId = null;
      } else if (mongoose.Types.ObjectId.isValid(String(req.body.linkedPerfumeId))) {
        const p = await Perfume.findById(req.body.linkedPerfumeId, { _id: 1, name: 1, brand: 1 }).lean();
        if (!p) {
          return res.status(404).json({ success: false, message: 'Referenced Perfume record not found' });
        }
        doc.linkedPerfumeId = p._id;
        if (!req.body.linkedReferenceName) doc.linkedReferenceName = p.name;
        if (!req.body.linkedReferenceBrand) doc.linkedReferenceBrand = p.brand || '';
      } else {
        return res.status(400).json({ success: false, message: 'Invalid linkedPerfumeId' });
      }
    }

    if (req.body?.linkedReferenceName !== undefined) {
      doc.linkedReferenceName = String(req.body.linkedReferenceName || '').trim();
    }
    if (req.body?.linkedReferenceBrand !== undefined) {
      doc.linkedReferenceBrand = String(req.body.linkedReferenceBrand || '').trim();
    }

    if (req.body?.notes !== undefined || req.body?.topNotes !== undefined || req.body?.heartNotes !== undefined || req.body?.baseNotes !== undefined) {
      doc.notes = sanitizeNotesObject(req.body?.notes, req.body);
      doc.markModified('notes');
    }
    if (req.body?.accords !== undefined) {
      doc.accords = sanitizeStringList(req.body.accords);
    }
    if (req.body?.recommendedFormats !== undefined) {
      doc.recommendedFormats = sanitizeStringList(req.body.recommendedFormats);
    }
    if (req.body?.genderTarget !== undefined) {
      doc.genderTarget = String(req.body.genderTarget || 'Unisex').trim() || 'Unisex';
    }
    if (req.body?.description !== undefined) {
      doc.description = String(req.body.description || '').trim();
    }
    if (req.body?.internalNotes !== undefined) {
      doc.internalNotes = String(req.body.internalNotes || '').trim();
    }
    if (req.body?.isArchived !== undefined) {
      doc.isArchived = Boolean(req.body.isArchived);
    }

    doc.updatedBy = getActorName(req);
    await doc.save();

    // All FragranceUsage docs reference `fragranceId` (ObjectId), so historical relationships
    // remain 100% intact when `displayName` changes!
    const detail = await getFragranceDetailSafe(doc._id);
    res.json({ success: true, ...detail });
  } catch (err) {
    next(err);
  }
}

// POST /api/fragrance-intelligence/:id/usage
export async function addFragranceUsage(req, res, next) {
  try {
    const doc = await FragranceIntelligence.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Fragrance Intelligence record not found' });
    }

    const productName = String(req.body?.productName || '').trim();
    if (!productName && !req.body?.batchSerialNo && !req.body?.formulationId) {
      return res.status(400).json({
        success: false,
        message: 'Provide at least a product name or CNO batch/formulation reference',
      });
    }

    let sampleId = req.body?.sampleId || null;
    let batchSerialNo = String(req.body?.batchSerialNo || '').trim();

    if (!sampleId && batchSerialNo) {
      const cno = await CnoSample.findOne({ serialNo: batchSerialNo }, { _id: 1, supplierName: 1 }).lean();
      if (cno) sampleId = cno._id;
    }

    let parsedPct = null;
    if (req.body?.usagePercentage !== undefined && req.body?.usagePercentage !== null && req.body?.usagePercentage !== '') {
      const num = Number(req.body.usagePercentage);
      if (!Number.isFinite(num) || num < 0 || num > 100) {
        return res.status(400).json({
          success: false,
          message: 'Usage percentage must be a valid number between 0 and 100',
        });
      }
      parsedPct = num;
    }

    const outcome = await linkOrCreateFragranceUsage({
      displayName: doc.displayName,
      fragranceIntelligenceId: doc._id,
      actor: getActorName(req),
      entityType: req.body?.entityType || (sampleId ? 'CNO_FORMULATION' : 'PRODUCT'),
      sampleId,
      batchSerialNo,
      formulationId: req.body?.formulationId || '',
      formulationCode: req.body?.formulationCode || '',
      supplierName: req.body?.supplierName || '',
      productName: productName || doc.displayName,
      productTypes: sanitizeStringList(req.body?.productTypes),
      idealFor: req.body?.idealFor || '',
      usagePercentage: parsedPct,
      source: req.body?.source || 'MANUAL',
      usedAt: req.body?.usedAt || new Date(),
      notesSnapshot: req.body?.notesSnapshot || '',
    });

    const detail = await getFragranceDetailSafe(doc._id);
    res.status(201).json({
      success: true,
      usage: outcome.usage,
      createdNewUsage: outcome.createdNewUsage,
      ...detail,
    });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/fragrance-intelligence/:id/usage/:usageId
export async function removeFragranceUsage(req, res, next) {
  try {
    const { id, usageId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(usageId)) {
      return res.status(400).json({ success: false, message: 'Invalid ID format' });
    }
    const deleted = await FragranceUsage.findOneAndDelete({ _id: usageId, fragranceId: id });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Usage record not found' });
    }
    const detail = await getFragranceDetailSafe(id);
    res.json({ success: true, removedUsageId: usageId, ...detail });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/fragrance-intelligence/:id/archive
export async function toggleArchiveFragrance(req, res, next) {
  try {
    const doc = await FragranceIntelligence.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Fragrance Intelligence record not found' });
    }
    doc.isArchived = req.body?.isArchived !== undefined ? Boolean(req.body.isArchived) : !doc.isArchived;
    doc.updatedBy = getActorName(req);
    await doc.save();

    const detail = await getFragranceDetailSafe(doc._id);
    res.json({ success: true, archived: doc.isArchived, ...detail });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/fragrance-intelligence/:id
export async function deleteFragrance(req, res, next) {
  try {
    const doc = await FragranceIntelligence.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Fragrance Intelligence record not found' });
    }

    const usageCount = await FragranceUsage.countDocuments({ fragranceId: doc._id });
    const modeArchive = req.query?.archive === 'true' || req.body?.archive === true;
    const forceDelete = req.query?.force === 'true' || req.body?.force === true;

    if (usageCount > 0 && !forceDelete) {
      if (modeArchive) {
        doc.isArchived = true;
        doc.updatedBy = getActorName(req);
        await doc.save();
        return res.json({
          success: true,
          action: 'archived',
          usageCount,
          message: `Fragrance "${doc.displayName}" is linked to ${usageCount} usage record(s) and has been safely archived.`,
        });
      }
      return res.status(409).json({
        success: false,
        code: 'LINKED_USAGES_EXIST',
        usageCount,
        message: `Cannot permanently delete "${doc.displayName}" because it is linked to ${usageCount} usage record(s). Archive it instead to preserve historical intelligence.`,
      });
    }

    if (usageCount > 0 && forceDelete) {
      await FragranceUsage.deleteMany({ fragranceId: doc._id });
    }

    await doc.deleteOne();
    res.json({
      success: true,
      action: 'deleted',
      deletedUsages: forceDelete ? usageCount : 0,
      message: `Fragrance "${doc.displayName}" deleted.`,
    });
  } catch (err) {
    next(err);
  }
}
