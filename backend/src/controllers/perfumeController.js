import mongoose from 'mongoose';
import Perfume, { IMAGE_SOURCES, IMAGE_STATUSES } from '../models/Perfume.js';
import { searchWikimediaCandidates } from '../services/wikimediaService.js';
import {
  parseMultipartUploadIfPresent,
  processPerfumeImageCuration,
} from '../services/perfumeCurationService.js';

// In-memory deduplication guard so repeat client errors for the same perfume don't hammer MongoDB
const brokenTelemetryGuard = new Map();
const TELEMETRY_COOLDOWN_MS = 15 * 60 * 1000;
const TELEMETRY_GUARD_MAX = 5000;

function recordTelemetryCooldown(idStr) {
  if (brokenTelemetryGuard.size >= TELEMETRY_GUARD_MAX) {
    const oldestKey = brokenTelemetryGuard.keys().next().value;
    if (oldestKey) brokenTelemetryGuard.delete(oldestKey);
  }
  brokenTelemetryGuard.set(idStr, Date.now());
}

function hasRecentTelemetryCooldown(idStr) {
  const ts = brokenTelemetryGuard.get(idStr);
  if (!ts) return false;
  if (Date.now() - ts > TELEMETRY_COOLDOWN_MS) {
    brokenTelemetryGuard.delete(idStr);
    return false;
  }
  return true;
}

// Escape regex special characters to prevent ReDoS / query errors
function escapeRegex(str = '') {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// In-memory cache for catalog filter facets (expires every 1 hour)
let cachedFacets = null;
let cachedFacetsTime = 0;
const FACETS_TTL_MS = 60 * 60 * 1000;

/**
 * GET /api/perfumes
 * Paginated and filtered perfume listing
 */
export async function listPerfumes(req, res) {
  try {
    const parsedPage = parseInt(req.query.page, 10);
    const parsedLimit = parseInt(req.query.limit, 10);
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
    const limit = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.min(100, parsedLimit) : 24;
    const skip = (page - 1) * limit;

    const queryFilter = {};

    const nonQueryFilter = {};

    // 1. Search Query (q): Flexible search across name, brand, notes, accords (supports multi-word tokens)
    const q = (req.query.q || req.query.search || '').trim();
    const qTokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const buildTokenOr = (token) => {
      const rx = new RegExp(escapeRegex(token), 'i');
      return [
        { name: rx },
        { brand: rx },
        { 'accords.name': rx },
        { 'notes.all': rx }
      ];
    };
    if (qTokens.length === 1) {
      queryFilter.$or = buildTokenOr(qTokens[0]);
    } else if (qTokens.length > 1) {
      queryFilter.$and = qTokens.map((tok) => ({ $or: buildTokenOr(tok) }));
    }

    // 2. Specific Perfume Name Search/Filter
    const name = (req.query.name || '').trim();
    if (name) {
      queryFilter.name = new RegExp(escapeRegex(name), 'i');
      nonQueryFilter.name = queryFilter.name;
    }

    // 3. Brand Search / Filter (supports comma-separated list or single brand)
    const brand = (req.query.brand || '').trim();
    if (brand) {
      const brandList = brand.split(',').map(b => b.trim()).filter(Boolean);
      if (brandList.length === 1) {
        queryFilter.brand = new RegExp(`^${escapeRegex(brandList[0])}$`, 'i');
      } else if (brandList.length > 1) {
        queryFilter.brand = {
          $in: brandList.map(b => new RegExp(`^${escapeRegex(b)}$`, 'i'))
        };
      }
      nonQueryFilter.brand = queryFilter.brand;
    }

    // 4. Gender Filter (Men, Women, Unisex)
    const gender = (req.query.gender || '').trim();
    if (gender && gender.toLowerCase() !== 'all') {
      const genderList = gender.split(',').map(g => {
        const val = g.trim().toLowerCase();
        if (val === 'men' || val === 'male') return 'Men';
        if (val === 'women' || val === 'female') return 'Women';
        if (val === 'unisex') return 'Unisex';
        return g.trim();
      }).filter(Boolean);

      if (genderList.length === 1) {
        queryFilter.gender = genderList[0];
      } else if (genderList.length > 1) {
        queryFilter.gender = { $in: genderList };
      }
      nonQueryFilter.gender = queryFilter.gender;
    }

    // 5. Year Filtering
    const year = parseInt(req.query.year, 10);
    const minYear = parseInt(req.query.minYear, 10);
    const maxYear = parseInt(req.query.maxYear, 10);
    if (!isNaN(year)) {
      queryFilter.year = year;
      nonQueryFilter.year = queryFilter.year;
    } else if (!isNaN(minYear) || !isNaN(maxYear)) {
      queryFilter.year = {};
      if (!isNaN(minYear)) queryFilter.year.$gte = minYear;
      if (!isNaN(maxYear)) queryFilter.year.$lte = maxYear;
      nonQueryFilter.year = queryFilter.year;
    }

    // 6. Rating Filtering
    const minRating = parseFloat(req.query.minRating);
    const maxRating = parseFloat(req.query.maxRating);
    if (!isNaN(minRating) || !isNaN(maxRating)) {
      queryFilter['rating.value'] = {};
      if (!isNaN(minRating)) queryFilter['rating.value'].$gte = minRating;
      if (!isNaN(maxRating)) queryFilter['rating.value'].$lte = maxRating;
      nonQueryFilter['rating.value'] = queryFilter['rating.value'];
    }

    // 7. Accord Filtering (supports single or comma-separated accords)
    const accord = (req.query.accord || req.query.accords || '').trim();
    if (accord && accord.toLowerCase() !== 'all') {
      const accordList = accord.split(',').map(a => a.trim()).filter(Boolean);
      queryFilter['accords.name'] = {
        $in: accordList.map(a => new RegExp(`^${escapeRegex(a)}$`, 'i'))
      };
      nonQueryFilter['accords.name'] = queryFilter['accords.name'];
    }

    // 8. Note Filtering (supports single or comma-separated notes)
    const note = (req.query.note || req.query.notes || '').trim();
    if (note && note.toLowerCase() !== 'all') {
      const noteList = note.split(',').map(n => n.trim()).filter(Boolean);
      queryFilter['notes.all'] = {
        $in: noteList.map(n => new RegExp(escapeRegex(n), 'i'))
      };
      nonQueryFilter['notes.all'] = queryFilter['notes.all'];
    }

    // 9. Primary Image Filter (preserve existing public "Photos Only" behavior)
    if (req.query.hasImage === 'true') {
      queryFilter['images.primary'] = { $exists: true, $ne: null, $nin: ['', null] };
      nonQueryFilter['images.primary'] = queryFilter['images.primary'];
    }

    // 9b. Internal Governance Image Status & Source Filters
    const imageStatusParam = (req.query.imageStatus || '').trim();
    if (imageStatusParam && imageStatusParam.toLowerCase() !== 'all') {
      const requested = imageStatusParam.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
      const valid = requested.filter(s => IMAGE_STATUSES.includes(s));
      if (valid.length !== requested.length || valid.length === 0) {
        return res.status(400).json({
          success: false,
          message: `Invalid imageStatus filter. Allowed values: ${IMAGE_STATUSES.join(', ')}`
        });
      }
      queryFilter.imageStatus = valid.length === 1 ? valid[0] : { $in: valid };
      nonQueryFilter.imageStatus = queryFilter.imageStatus;
    }

    const imageSourceParam = (req.query.imageSource || '').trim();
    if (imageSourceParam && imageSourceParam.toLowerCase() !== 'all') {
      const requested = imageSourceParam.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
      const valid = requested.filter(s => IMAGE_SOURCES.includes(s));
      if (valid.length !== requested.length || valid.length === 0) {
        return res.status(400).json({
          success: false,
          message: `Invalid imageSource filter. Allowed values: ${IMAGE_SOURCES.join(', ')}`
        });
      }
      queryFilter.imageSource = valid.length === 1 ? valid[0] : { $in: valid };
      nonQueryFilter.imageSource = queryFilter.imageSource;
    }

    // Lean projection for fast catalog grid performance
    const projection = {
      name: 1,
      brand: 1,
      slug: 1,
      fragranticaId: 1,
      gender: 1,
      year: 1,
      rating: 1,
      reviewsCount: 1,
      type: 1,
      category: 1,
      family: 1,
      longevity: 1,
      sillage: 1,
      images: 1,
      urls: 1,
      imageSource: 1,
      imageLicense: 1,
      imageAttribution: 1,
      imageSourceUrl: 1,
      imageSourcePageUrl: 1,
      imageFetchedAt: 1,
      imageApprovedAt: 1,
      imageApprovedBy: 1,
      imageStatus: 1,
      imageChecksum: 1,
      imageWidth: 1,
      imageHeight: 1,
      imageNotes: 1,
      accords: 1,
      notes: 1,
      perfumers: 1,
      description: 1
    };

    // 10. Relevance-ranked path when sort=relevance & non-empty search query q
    const sortParam = (req.query.sort || 'popular').toLowerCase().trim();
    if (sortParam === 'relevance' && q) {
      const textQueryStr =
        qTokens.length <= 1 ? q : qTokens.map((t) => `"${t.replace(/"/g, '')}"`).join(' ');
      const textMatchFilter = { ...nonQueryFilter, $text: { $search: textQueryStr } };

      let usedTextSearch = true;
      let matchStageFilter = textMatchFilter;
      let total = await Perfume.countDocuments(textMatchFilter);

      if (total === 0) {
        usedTextSearch = false;
        matchStageFilter = queryFilter;
        total = await Perfume.countDocuments(queryFilter);
      }

      const totalPages = Math.ceil(total / limit) || 1;
      if (total === 0 || skip >= total) {
        return res.json({
          success: true,
          pagination: {
            page,
            currentPage: page,
            limit,
            total,
            totalPages,
            hasNextPage: false,
            hasPrevPage: page > 1,
            hasPreviousPage: page > 1
          },
          perfumes: []
        });
      }

      const escapedPhrase = escapeRegex(q);
      const exactRegex = `^${escapedPhrase}$`;
      const prefixRegex = `^${escapedPhrase}`;
      const tokenMatchersName = qTokens.map((tok) => ({
        $regexMatch: { input: { $ifNull: ['$name', ''] }, regex: escapeRegex(tok), options: 'i' }
      }));
      const tokenMatchersBrand = qTokens.map((tok) => ({
        $regexMatch: { input: { $ifNull: ['$brand', ''] }, regex: escapeRegex(tok), options: 'i' }
      }));
      const primaryTokenRegex = qTokens.length > 1 ? escapeRegex(qTokens[0]) : escapedPhrase;

      const relScoreExpr = {
        $add: [
          // Priority 1: Perfume name
          {
            $cond: [
              { $regexMatch: { input: { $ifNull: ['$name', ''] }, regex: exactRegex, options: 'i' } },
              60,
              {
                $cond: [
                  { $regexMatch: { input: { $ifNull: ['$name', ''] }, regex: prefixRegex, options: 'i' } },
                  50,
                  {
                    $cond: [
                      { $regexMatch: { input: { $ifNull: ['$name', ''] }, regex: escapedPhrase, options: 'i' } },
                      40,
                      {
                        $cond: [
                          tokenMatchersName.length > 0 ? { $and: tokenMatchersName } : false,
                          32,
                          {
                            $cond: [
                              { $regexMatch: { input: { $ifNull: ['$name', ''] }, regex: primaryTokenRegex, options: 'i' } },
                              16,
                              0
                            ]
                          }
                        ]
                      }
                    ]
                  }
                ]
              }
            ]
          },
          // Priority 2: Brand
          {
            $cond: [
              { $regexMatch: { input: { $ifNull: ['$brand', ''] }, regex: exactRegex, options: 'i' } },
              34,
              {
                $cond: [
                  { $regexMatch: { input: { $ifNull: ['$brand', ''] }, regex: escapedPhrase, options: 'i' } },
                  26,
                  {
                    $cond: [
                      tokenMatchersBrand.length > 0 ? { $and: tokenMatchersBrand } : false,
                      20,
                      0
                    ]
                  }
                ]
              }
            ]
          },
          // Priority 3: Notes
          {
            $cond: [
              {
                $anyElementTrue: {
                  $map: {
                    input: { $cond: [{ $isArray: '$notes.all' }, '$notes.all', []] },
                    as: 'n',
                    in: {
                      $regexMatch: {
                        input: { $convert: { input: '$$n', to: 'string', onError: '', onNull: '' } },
                        regex: primaryTokenRegex,
                        options: 'i'
                      }
                    }
                  }
                }
              },
              18,
              0
            ]
          },
          // Priority 4: Accords
          {
            $cond: [
              {
                $anyElementTrue: {
                  $map: {
                    input: { $cond: [{ $isArray: '$accords' }, '$accords', []] },
                    as: 'a',
                    in: {
                      $regexMatch: {
                        input: {
                          $cond: [
                            { $eq: [{ $type: '$$a' }, 'object'] },
                            { $convert: { input: '$$a.name', to: 'string', onError: '', onNull: '' } },
                            { $convert: { input: '$$a', to: 'string', onError: '', onNull: '' } }
                          ]
                        },
                        regex: primaryTokenRegex,
                        options: 'i'
                      }
                    }
                  }
                }
              },
              12,
              0
            ]
          },
          usedTextSearch ? { $min: [15, { $multiply: [{ $ifNull: ['$_textScore', 0] }, 1.1] }] } : 0
        ]
      };

      const perfumes = await Perfume.aggregate([
        { $match: matchStageFilter },
        {
          $addFields: {
            ...(usedTextSearch ? { _textScore: { $meta: 'textScore' } } : {}),
            _relScore: relScoreExpr
          }
        },
        { $sort: { _relScore: -1, 'rating.count': -1, 'rating.value': -1, _id: 1 } },
        { $skip: skip },
        { $limit: limit },
        { $project: projection }
      ]).allowDiskUse(true);

      return res.json({
        success: true,
        pagination: {
          page,
          currentPage: page,
          limit,
          total,
          totalPages,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1,
          hasPreviousPage: page > 1
        },
        perfumes
      });
    }

    // Standard indexed sorting
    let sortOptions = { 'rating.count': -1, 'rating.value': -1 }; // default: most popular/reviewed first

    switch (sortParam) {
      case 'rating':
      case 'rating-desc':
        sortOptions = { 'rating.value': -1, 'rating.count': -1 };
        break;
      case 'rating-asc':
        sortOptions = { 'rating.value': 1, 'rating.count': -1 };
        break;
      case 'reviews':
      case 'reviews-desc':
      case 'popular':
        sortOptions = { 'rating.count': -1, 'rating.value': -1 };
        break;
      case 'newest':
      case 'year-desc':
        sortOptions = { year: -1, 'rating.value': -1 };
        break;
      case 'oldest':
      case 'year-asc':
        sortOptions = { year: 1, 'rating.value': -1 };
        break;
      case 'name':
      case 'name-asc':
      case 'az':
        sortOptions = { name: 1 };
        break;
      case 'name-desc':
      case 'za':
        sortOptions = { name: -1 };
        break;
      case 'brand':
      case 'brand-asc':
        sortOptions = { brand: 1, name: 1 };
        break;
      default:
        sortOptions = { 'rating.count': -1, 'rating.value': -1 };
    }

    // Parallel execution of count & paginated records
    const [total, perfumes] = await Promise.all([
      Perfume.countDocuments(queryFilter),
      Perfume.find(queryFilter)
        .select(projection)
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .allowDiskUse(true)
        .lean()
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return res.json({
      success: true,
      pagination: {
        page,
        currentPage: page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
        hasPreviousPage: page > 1
      },
      perfumes
    });
  } catch (error) {
    console.error('Error in listPerfumes:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve perfumes catalog' });
  }
}

/**
 * GET /api/perfumes/filters
 * Aggregated facets for fast UI filter dropdowns (brands, accords, genders, year bounds)
 */
export async function getPerfumeFilters(req, res) {
  try {
    const now = Date.now();
    if (cachedFacets && now - cachedFacetsTime < FACETS_TTL_MS) {
      return res.json({ success: true, facets: cachedFacets });
    }

    const [topBrands, topAccords, yearStats] = await Promise.all([
      // Top 60 brands by perfume count
      Perfume.aggregate([
        { $match: { brand: { $ne: null, $ne: '' } } },
        { $group: { _id: '$brand', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 60 }
      ]),
      // Top 30 accords across catalog
      Perfume.aggregate([
        { $unwind: '$accords' },
        { $match: { 'accords.name': { $ne: null, $ne: '' } } },
        { $group: { _id: '$accords.name', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 30 }
      ]),
      // Year range bounds
      Perfume.aggregate([
        { $match: { year: { $ne: null, $gte: 1800, $lte: 2030 } } },
        { $group: { _id: null, minYear: { $min: '$year' }, maxYear: { $max: '$year' } } }
      ])
    ]);

    const facets = {
      brands: topBrands.map(b => ({ name: b._id, count: b.count })),
      accords: topAccords.map(a => ({ name: a._id, count: a.count })),
      genders: ['Women', 'Men', 'Unisex'],
      yearRange: {
        min: yearStats[0]?.minYear || 1900,
        max: yearStats[0]?.maxYear || new Date().getFullYear()
      },
      ratingRange: { min: 1.0, max: 5.0 }
    };

    cachedFacets = facets;
    cachedFacetsTime = now;

    return res.json({ success: true, facets });
  } catch (error) {
    console.error('Error in getPerfumeFilters:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve filter facets' });
  }
}

/**
 * GET /api/perfumes/:identifier
 * Detailed perfume document by slug, fragranticaId, or MongoDB _id
 */
export async function getPerfume(req, res) {
  try {
    const { identifier } = req.params;
    if (!identifier) {
      return res.status(400).json({ success: false, message: 'Identifier is required' });
    }

    let perfume = null;

    // 1. Try matching by slug
    perfume = await Perfume.findOne({ slug: identifier.toLowerCase().trim() }).lean();

    // 2. Try matching by fragranticaId if numeric
    if (!perfume && /^\d+$/.test(identifier)) {
      perfume = await Perfume.findOne({ fragranticaId: identifier }).lean();
    }

    // 3. Try matching by MongoDB _id if valid ObjectId
    if (!perfume && mongoose.Types.ObjectId.isValid(identifier)) {
      perfume = await Perfume.findById(identifier).lean();
    }

    // 4. Resilient fallback for minor transliteration or naming variations (e.g. alnoud vs alonoud)
    if (!perfume) {
      const words = identifier.toLowerCase().split(/[-_]+/).filter(w => w.length > 1);
      if (words.length >= 2) {
        const filteredWords = words.filter(w => !['eau', 'de', 'parfum', 'edp', 'edt', 'for', 'men', 'women'].includes(w));
        if (filteredWords.length >= 2) {
          // Allow optional vowels between consonants to handle romanization differences (e.g. alnoud vs alonoud)
          const regexPatterns = filteredWords.map(w => w.split('').map(c => escapeRegex(c)).join('[aeiou]*'));
          const combinedPattern = regexPatterns.join('.*');
          perfume = await Perfume.findOne({
            $or: [
              { slug: new RegExp(combinedPattern, 'i') },
              {
                $and: [
                  { brand: new RegExp(escapeRegex(filteredWords[0]), 'i') },
                  { name: new RegExp(regexPatterns.slice(1).join('.*'), 'i') }
                ]
              }
            ]
          }).lean();
        }
      }
    }

    if (!perfume) {
      return res.status(404).json({ success: false, message: 'Perfume not found' });
    }

    return res.json({ success: true, perfume });
  } catch (error) {
    console.error('Error in getPerfume:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve perfume details' });
  }
}

/**
 * GET /api/perfumes/image-governance/summary
 * Aggregated image governance counts for internal admin UI
 */
export async function getImageGovernanceSummary(req, res) {
  try {
    const [total, byStatus, bySource, byLicense] = await Promise.all([
      Perfume.countDocuments(),
      Perfume.aggregate([{ $group: { _id: '$imageStatus', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
      Perfume.aggregate([{ $group: { _id: '$imageSource', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
      Perfume.aggregate([{ $group: { _id: '$imageLicense', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    ]);

    const toMap = (rows) => Object.fromEntries(rows.map(r => [r._id || 'UNCLASSIFIED', r.count]));
    return res.json({
      success: true,
      total,
      byStatus: toMap(byStatus),
      bySource: toMap(bySource),
      byLicense: toMap(byLicense),
    });
  } catch (error) {
    console.error('Error in getImageGovernanceSummary:', error);
    return res.status(500).json({ success: false, message: 'Failed to load image governance summary' });
  }
}

/**
 * POST /api/perfumes/:id/image-status
 * Passive client-side telemetry endpoint.
 * Strict guardrails:
 *   - Allowed transition ONLY: UNVERIFIED_LEGACY -> BROKEN
 *   - Public callers can NEVER mark images VERIFIED (403 Forbidden)
 *   - Rejects unknown/invalid statuses (400 Bad Request)
 *   - Atomic update + cooldown deduplication prevents repeat writes
 */
export async function reportPerfumeImageStatus(req, res) {
  try {
    const { id } = req.params;
    const rawStatus = req.body?.status ?? req.body?.imageStatus ?? '';
    const requestedStatus = String(rawStatus).trim().toUpperCase();

    if (!requestedStatus || !IMAGE_STATUSES.includes(requestedStatus)) {
      return res.status(400).json({
        success: false,
        message: `Invalid image status "${rawStatus}". Allowed status values: ${IMAGE_STATUSES.join(', ')}`,
      });
    }

    if (requestedStatus === 'VERIFIED') {
      return res.status(403).json({
        success: false,
        message: 'Public telemetry cannot mark an image as VERIFIED.',
      });
    }

    if (requestedStatus !== 'BROKEN') {
      return res.status(400).json({
        success: false,
        message: 'Invalid image status transition. Only UNVERIFIED_LEGACY -> BROKEN telemetry is allowed.',
      });
    }

    let doc = null;
    const cleanId = String(id || '').trim();
    if (mongoose.Types.ObjectId.isValid(cleanId)) {
      doc = await Perfume.findById(cleanId).select('_id imageStatus imageSource').lean();
    } else if (/^\d+$/.test(cleanId)) {
      doc = await Perfume.findOne({ fragranticaId: cleanId }).select('_id imageStatus imageSource').lean();
    } else if (cleanId) {
      doc = await Perfume.findOne({ slug: cleanId.toLowerCase() }).select('_id imageStatus imageSource').lean();
    }

    if (!doc) {
      return res.status(404).json({ success: false, message: 'Perfume record not found' });
    }

    const docIdStr = doc._id.toString();

    if (doc.imageStatus === 'BROKEN' || hasRecentTelemetryCooldown(docIdStr)) {
      return res.json({
        success: true,
        transitioned: false,
        deduplicated: true,
        perfumeId: docIdStr,
        imageStatus: doc.imageStatus || 'BROKEN',
      });
    }

    if (doc.imageStatus !== 'UNVERIFIED_LEGACY') {
      return res.json({
        success: true,
        transitioned: false,
        deduplicated: false,
        perfumeId: docIdStr,
        imageStatus: doc.imageStatus || null,
        message: `Skipped: transition is only permitted from UNVERIFIED_LEGACY (current: ${doc.imageStatus || 'UNCLASSIFIED'}).`,
      });
    }

    const updated = await Perfume.findOneAndUpdate(
      { _id: doc._id, imageStatus: 'UNVERIFIED_LEGACY' },
      { $set: { imageStatus: 'BROKEN' } },
      { new: true, projection: { _id: 1, imageStatus: 1 } }
    ).lean();

    if (updated) {
      recordTelemetryCooldown(docIdStr);
      return res.json({
        success: true,
        transitioned: true,
        deduplicated: false,
        perfumeId: docIdStr,
        imageStatus: updated.imageStatus,
      });
    }

    return res.json({
      success: true,
      transitioned: false,
      deduplicated: true,
      perfumeId: docIdStr,
      imageStatus: doc.imageStatus,
    });
  } catch (error) {
    console.error('Error in reportPerfumeImageStatus:', error);
    return res.status(500).json({ success: false, message: 'Failed to update image status telemetry' });
  }
}

/**
 * GET /api/perfumes/curation/wikimedia-search
 * Admin-only search over the official Wikimedia Commons MediaWiki API.
 */
export async function searchWikimediaForPerfume(req, res) {
  try {
    const brand = String(req.query.brand || '').trim();
    const name = String(req.query.name || '').trim();
    const query = String(req.query.q || req.query.query || '').trim();
    const limit = Math.min(24, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);

    if (!query && !brand && !name) {
      return res.status(400).json({
        success: false,
        message: 'Provide perfume brand/name or a Wikimedia search query.',
      });
    }

    const result = await searchWikimediaCandidates({ brand, name, query, limit, offset });
    return res.json({ success: true, ...result });
  } catch (error) {
    console.error('Error in searchWikimediaForPerfume:', error);
    return res.status(502).json({
      success: false,
      message: error.message || 'Wikimedia Commons API lookup failed',
    });
  }
}

/**
 * PUT /api/perfumes/:id/image-governance
 * Admin-only image curation endpoint supporting PREVIEW, APPROVE, REJECT, REMOVE_VERIFIED_IMAGE.
 */
export async function curatePerfumeImageGovernance(req, res) {
  try {
    const { id } = req.params;
    const cleanId = String(id || '').trim();

    let perfumeDoc = null;
    if (mongoose.Types.ObjectId.isValid(cleanId)) {
      perfumeDoc = await Perfume.findById(cleanId);
    } else if (/^\d+$/.test(cleanId)) {
      perfumeDoc = await Perfume.findOne({ fragranticaId: cleanId });
    } else if (cleanId) {
      perfumeDoc = await Perfume.findOne({ slug: cleanId.toLowerCase() });
    }

    if (!perfumeDoc) {
      return res.status(404).json({ success: false, message: 'Perfume record not found' });
    }

    const { body, uploadedFile } = await parseMultipartUploadIfPresent(req);

    const result = await processPerfumeImageCuration({
      perfumeDoc,
      payload: body,
      uploadedFile,
      adminUser: req.user,
    });

    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      });
    }
    console.error('Error in curatePerfumeImageGovernance:', error);
    return res.status(500).json({ success: false, message: 'Failed to process image curation request' });
  }
}
