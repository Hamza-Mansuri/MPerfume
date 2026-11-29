import Perfume from '../models/Perfume.js';

/**
 * Normalizes fragrance note or accord string for deterministic comparison.
 * - Trims whitespace
 * - Converts to lower case
 * - Replaces dashes/underscores/slashes with spaces
 * - Collapses multi-spaces
 */
export function normalizeFragranceString(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .toLowerCase()
    .trim()
    .replace(/[-_/\\,.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Default modular weightings for similarity calculation.
 */
export const DEFAULT_WEIGHTS = {
  accords: 0.40,
  topNotes: 0.15,
  heartNotes: 0.15,
  baseNotes: 0.20,
  profile: 0.10,
};

/**
 * Calculates overlap between CNO query array and perfume target array.
 * Returns { score (0-100), matchedItems: originalCasingArray }
 */
export function calculateDimensionOverlap(cnoItems = [], perfumeItems = []) {
  if (!Array.isArray(cnoItems) || cnoItems.length === 0) {
    return { active: false, score: 0, matchedItems: [] };
  }

  // Deduplicate and normalize CNO query items
  const cnoMap = new Map();
  for (const item of cnoItems) {
    const norm = normalizeFragranceString(item);
    if (norm && !cnoMap.has(norm)) {
      cnoMap.set(norm, item); // preserve display name
    }
  }

  if (cnoMap.size === 0) {
    return { active: false, score: 0, matchedItems: [] };
  }

  // Normalize perfume target items
  const targetNormSet = new Set();
  for (const item of perfumeItems) {
    const norm = normalizeFragranceString(item);
    if (norm) targetNormSet.add(norm);
  }

  // Count matches
  const matchedDisplayItems = [];
  for (const [norm, displayVal] of cnoMap.entries()) {
    if (targetNormSet.has(norm)) {
      matchedDisplayItems.push(displayVal);
    }
  }

  const matchedCount = matchedDisplayItems.length;
  const cnoTotal = cnoMap.size;
  const targetTotal = targetNormSet.size;

  if (matchedCount === 0) {
    return { active: true, score: 0, matchedItems: [] };
  }

  // Recall (coverage of what CNO asked for): 70% weight
  const recall = matchedCount / cnoTotal;
  // Jaccard similarity (precision penalty for noisy extras): 30% weight
  const unionCount = cnoTotal + targetTotal - matchedCount;
  const jaccard = unionCount > 0 ? matchedCount / unionCount : 0;

  const rawScore = (recall * 0.7 + jaccard * 0.3) * 100;
  const score = Math.round(Math.min(100, Math.max(0, rawScore)) * 10) / 10;

  return {
    active: true,
    score,
    matchedItems: matchedDisplayItems,
  };
}

/**
 * Calculates profile / fragrance family overlap if available.
 */
export function calculateProfileOverlap(cnoProfile, perfumeDoc) {
  if (!cnoProfile || typeof cnoProfile !== 'string' || !cnoProfile.trim()) {
    return { active: false, score: 0, available: false };
  }

  const pFamily = perfumeDoc.family || perfumeDoc.category;
  if (!pFamily || typeof pFamily !== 'string' || !pFamily.trim()) {
    return { active: false, score: 0, available: false };
  }

  const normCno = normalizeFragranceString(cnoProfile);
  const normPerf = normalizeFragranceString(pFamily);

  if (normCno === normPerf || normPerf.includes(normCno) || normCno.includes(normPerf)) {
    return { active: true, score: 100, available: true };
  }

  return { active: true, score: 20, available: true };
}

/**
 * Generates a deterministic match explanation from matched attributes.
 */
export function generateMatchExplanation(matchedAccords, matchedTopNotes, matchedHeartNotes, matchedBaseNotes) {
  const parts = [];

  if (matchedAccords.length > 0) {
    const accordText = matchedAccords.slice(0, 3).join(', ');
    parts.push(`strong overlap in ${accordText} accord${matchedAccords.length > 1 ? 's' : ''}`);
  }

  const noteParts = [];
  if (matchedTopNotes.length > 0) {
    noteParts.push(`${matchedTopNotes.slice(0, 2).join(' & ')} top note${matchedTopNotes.length > 1 ? 's' : ''}`);
  }
  if (matchedHeartNotes.length > 0) {
    noteParts.push(`${matchedHeartNotes.slice(0, 2).join(' & ')} heart note${matchedHeartNotes.length > 1 ? 's' : ''}`);
  }
  if (matchedBaseNotes.length > 0) {
    noteParts.push(`${matchedBaseNotes.slice(0, 2).join(' & ')} base note${matchedBaseNotes.length > 1 ? 's' : ''}`);
  }

  if (noteParts.length > 0) {
    parts.push(`matching ${noteParts.join(', ')}`);
  }

  if (parts.length === 0) {
    return 'Low olfactory correspondence with this formulation.';
  }

  const text = parts.join(', with ');
  return text.charAt(0).toUpperCase() + text.slice(1) + '.';
}

/**
 * Computes deterministic similarity score (0-100) between CNO profile and a single perfume document.
 */
export function calculatePerfumeSimilarity(cnoProfile = {}, perfumeDoc = {}, sampleProfile = '', weights = DEFAULT_WEIGHTS) {
  // Extract target perfume notes and accords
  const perfumeAccords = Array.isArray(perfumeDoc.accords)
    ? perfumeDoc.accords.map((a) => (typeof a === 'string' ? a : a?.name || '')).filter(Boolean)
    : [];

  const perfumeTopNotes = Array.isArray(perfumeDoc.notes?.top) ? perfumeDoc.notes.top : [];
  const perfumeHeartNotes = Array.isArray(perfumeDoc.notes?.middle) ? perfumeDoc.notes.middle : [];
  const perfumeBaseNotes = Array.isArray(perfumeDoc.notes?.base) ? perfumeDoc.notes.base : [];
  const perfumeAllNotes = Array.isArray(perfumeDoc.notes?.all) ? perfumeDoc.notes.all : [];

  // If perfume has no tiered notes but has notes.all, use notes.all as fallback comparison pool
  const effectiveTopPool = perfumeTopNotes.length ? perfumeTopNotes : perfumeAllNotes;
  const effectiveHeartPool = perfumeHeartNotes.length ? perfumeHeartNotes : perfumeAllNotes;
  const effectiveBasePool = perfumeBaseNotes.length ? perfumeBaseNotes : perfumeAllNotes;

  // 1. Accords Overlap (40%)
  const accordResult = calculateDimensionOverlap(cnoProfile.accords || [], perfumeAccords);

  // 2. Top Notes Overlap (15%)
  const topResult = calculateDimensionOverlap(cnoProfile.topNotes || [], effectiveTopPool);

  // 3. Heart Notes Overlap (15%)
  const heartResult = calculateDimensionOverlap(cnoProfile.heartNotes || [], effectiveHeartPool);

  // 4. Base Notes Overlap (20%)
  const baseResult = calculateDimensionOverlap(cnoProfile.baseNotes || [], effectiveBasePool);

  // 5. Profile / Family Overlap (10%)
  const profileResult = calculateProfileOverlap(sampleProfile, perfumeDoc);

  // Dynamic weight normalization for active dimensions
  const activeDimensions = [
    { key: 'accords', result: accordResult, weight: weights.accords },
    { key: 'topNotes', result: topResult, weight: weights.topNotes },
    { key: 'heartNotes', result: heartResult, weight: weights.heartNotes },
    { key: 'baseNotes', result: baseResult, weight: weights.baseNotes },
    { key: 'profile', result: profileResult, weight: weights.profile },
  ].filter((d) => d.result.active);

  let totalActiveWeight = activeDimensions.reduce((sum, d) => sum + d.weight, 0);
  let totalScore = 0;

  if (totalActiveWeight > 0) {
    for (const d of activeDimensions) {
      const normalizedWeight = d.weight / totalActiveWeight;
      totalScore += d.result.score * normalizedWeight;
    }
  }

  const finalSimilarity = Math.round(Math.min(100, Math.max(0, totalScore)) * 10) / 10;

  const explanation = generateMatchExplanation(
    accordResult.matchedItems,
    topResult.matchedItems,
    heartResult.matchedItems,
    baseResult.matchedItems
  );

  return {
    similarity: finalSimilarity,
    breakdown: {
      accords: accordResult.score,
      topNotes: topResult.score,
      heartNotes: heartResult.score,
      baseNotes: baseResult.score,
      profile: profileResult.available ? profileResult.score : null,
    },
    matchedAccords: accordResult.matchedItems,
    matchedTopNotes: topResult.matchedItems,
    matchedHeartNotes: heartResult.matchedItems,
    matchedBaseNotes: baseResult.matchedItems,
    explanation,
  };
}

/**
 * Retrieves candidate perfumes from MongoDB Atlas using indexed $in queries.
 * Performance critical: never loads all 74,548 documents.
 */
export async function findCandidatePerfumes(cnoProfile = {}) {
  const normAccords = (cnoProfile.accords || []).map(normalizeFragranceString).filter(Boolean);
  const normNotes = [
    ...(cnoProfile.topNotes || []),
    ...(cnoProfile.heartNotes || []),
    ...(cnoProfile.baseNotes || []),
  ].map(normalizeFragranceString).filter(Boolean);

  if (normAccords.length === 0 && normNotes.length === 0) {
    return [];
  }

  const orConditions = [];
  if (normAccords.length > 0) {
    orConditions.push({ 'accords.name': { $in: normAccords } });
  }
  if (normNotes.length > 0) {
    orConditions.push({ 'notes.all': { $in: normNotes } });
  }

  const query = orConditions.length === 1 ? orConditions[0] : { $or: orConditions };

  // Fetch candidate documents with strict projection
  const candidates = await Perfume.find(query)
    .select('name brand gender year rating type category family accords notes images urls fragranticaId')
    .sort({ 'rating.value': -1, 'rating.count': -1 })
    .limit(300)
    .lean();

  return candidates;
}

/**
 * Main engine entry point: Matches a CNO evaluation fragrance profile against the 74,548 perfume database.
 * Supports progressive offset/limit pagination over the ranked match list (defaults to Top 5).
 */
export async function matchFragranceProfile(fragranceProfile = {}, sampleProfile = '', limit = 5, offset = 0) {
  const parsedLimit = Number.parseInt(limit, 10);
  const parsedOffset = Number.parseInt(offset, 10);
  const safeLimit = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.min(50, parsedLimit) : 5;
  const safeOffset = Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0;

  const hasAccords = Array.isArray(fragranceProfile.accords) && fragranceProfile.accords.length > 0;
  const hasTop = Array.isArray(fragranceProfile.topNotes) && fragranceProfile.topNotes.length > 0;
  const hasHeart = Array.isArray(fragranceProfile.heartNotes) && fragranceProfile.heartNotes.length > 0;
  const hasBase = Array.isArray(fragranceProfile.baseNotes) && fragranceProfile.baseNotes.length > 0;

  if (!hasAccords && !hasTop && !hasHeart && !hasBase) {
    return {
      matches: [],
      total: 0,
      limit: safeLimit,
      offset: safeOffset,
      hasMore: false,
      message: 'No fragrance profile is available for matching.',
    };
  }

  // 1. Retrieve candidates efficiently
  const candidates = await findCandidatePerfumes(fragranceProfile);

  if (candidates.length === 0) {
    return {
      matches: [],
      total: 0,
      limit: safeLimit,
      offset: safeOffset,
      hasMore: false,
      message: 'No matching perfumes found in the database.',
    };
  }

  // 2. Score candidates deterministically
  const scored = [];
  for (const doc of candidates) {
    const scoreResult = calculatePerfumeSimilarity(fragranceProfile, doc, sampleProfile);
    if (scoreResult.similarity > 0) {
      scored.push({
        perfumeDoc: doc,
        ...scoreResult,
      });
    }
  }

  // 3. Sort descending by similarity with deterministic tie-breakers so paginated slices never drift or repeat
  scored.sort((a, b) => {
    if (b.similarity !== a.similarity) {
      return b.similarity - a.similarity;
    }
    const ratingB = b.perfumeDoc.rating?.value || 0;
    const ratingA = a.perfumeDoc.rating?.value || 0;
    if (ratingB !== ratingA) {
      return ratingB - ratingA;
    }
    const countB = b.perfumeDoc.rating?.count || 0;
    const countA = a.perfumeDoc.rating?.count || 0;
    if (countB !== countA) {
      return countB - countA;
    }
    return String(a.perfumeDoc._id || '').localeCompare(String(b.perfumeDoc._id || ''));
  });

  // 4. Select requested ranked window [offset, offset + limit)
  const total = scored.length;
  const sliced = scored.slice(safeOffset, safeOffset + safeLimit);
  const topMatches = sliced.map((item, idx) => {
    const p = item.perfumeDoc;
    return {
      rank: safeOffset + idx + 1,
      perfumeId: p._id?.toString() || p.id,
      name: p.name,
      brand: p.brand,
      similarity: item.similarity,
      breakdown: item.breakdown,
      matchedAccords: item.matchedAccords,
      matchedTopNotes: item.matchedTopNotes,
      matchedHeartNotes: item.matchedHeartNotes,
      matchedBaseNotes: item.matchedBaseNotes,
      explanation: item.explanation,
      rating: p.rating?.value || null,
      launchYear: p.year || null,
      gender: p.gender || null,
      image: p.images?.primary || p.images?.thumbnail || null,
      fragranticaUrl: p.urls?.fragrantica || null,
      fragranticaId: p.fragranticaId || null,
    };
  });

  const hasMore = safeOffset + topMatches.length < total;

  return {
    matches: topMatches,
    total,
    limit: safeLimit,
    offset: safeOffset,
    hasMore,
    message: topMatches.length
      ? `Found ${topMatches.length} matching perfumes.`
      : safeOffset > 0 && total > 0
      ? 'No more fragrance matches available.'
      : 'No matching perfumes found in the database.',
  };
}

function escapeRegexLiteral(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildTextSearchString(query = '') {
  const clean = String(query || '').trim();
  const tokens = clean.split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) return clean;
  // Quote individual tokens so multi-word queries require all terms across indexed fields
  return tokens.map((t) => `"${t.replace(/"/g, '')}"`).join(' ');
}

function buildRegexSearchMatch(query = '') {
  const tokens = String(query || '').trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;

  const perTokenFilters = tokens.map((tok) => {
    const rx = new RegExp(escapeRegexLiteral(tok), 'i');
    return {
      $or: [
        { name: rx },
        { brand: rx },
        { 'accords.name': rx },
        { 'notes.all': rx },
      ],
    };
  });

  return perTokenFilters.length === 1 ? perTokenFilters[0] : { $and: perTokenFilters };
}

function buildNormalizedPoolExpr(fieldPath, isAccordObjectArray = false) {
  return {
    $filter: {
      input: {
        $setUnion: [
          {
            $map: {
              input: {
                $cond: [{ $isArray: fieldPath }, fieldPath, []],
              },
              as: 'item',
              in: {
                $trim: {
                  input: {
                    $toLower: isAccordObjectArray
                      ? {
                          $cond: [
                            { $eq: [{ $type: '$$item' }, 'object'] },
                            { $convert: { input: '$$item.name', to: 'string', onError: '', onNull: '' } },
                            { $convert: { input: '$$item', to: 'string', onError: '', onNull: '' } },
                          ],
                        }
                      : { $convert: { input: '$$item', to: 'string', onError: '', onNull: '' } },
                  },
                },
              },
            },
          },
          [],
        ],
      },
      as: 'val',
      cond: { $ne: ['$$val', ''] },
    },
  };
}

function buildDimensionRecallJaccardExpr(poolVar, queryTerms) {
  const queryCount = queryTerms.length;
  return {
    $let: {
      vars: {
        hits: { $size: { $setIntersection: [poolVar, queryTerms] } },
        targetCount: { $size: poolVar },
      },
      in: {
        $cond: [
          { $eq: ['$$hits', 0] },
          0,
          {
            $multiply: [
              {
                $add: [
                  { $multiply: [{ $divide: ['$$hits', queryCount] }, 0.7] },
                  {
                    $multiply: [
                      {
                        $divide: [
                          '$$hits',
                          { $max: [1, { $subtract: [{ $add: [queryCount, '$$targetCount'] }, '$$hits'] }] },
                        ],
                      },
                      0.3,
                    ],
                  },
                ],
              },
              100,
            ],
          },
        ],
      },
    },
  };
}

function computeQueryFieldMatchDetails(query = '', perfumeDoc = {}) {
  const cleanQuery = normalizeFragranceString(query);
  const tokens = cleanQuery.split(/\s+/).filter(Boolean);
  if (!cleanQuery || tokens.length === 0) {
    return { searchScore: 0, matchedFields: [] };
  }

  const nameNorm = normalizeFragranceString(perfumeDoc.name || '');
  const brandNorm = normalizeFragranceString(perfumeDoc.brand || '');
  const accordNorms = Array.isArray(perfumeDoc.accords)
    ? perfumeDoc.accords.map((a) => normalizeFragranceString(typeof a === 'string' ? a : a?.name || '')).filter(Boolean)
    : [];
  const noteNorms = Array.isArray(perfumeDoc.notes?.all)
    ? perfumeDoc.notes.all.map((n) => normalizeFragranceString(n)).filter(Boolean)
    : [];

  let searchScore = 0;
  const matchedFields = [];

  if (nameNorm) {
    if (nameNorm === cleanQuery) {
      searchScore += 45;
      matchedFields.push('name');
    } else if (nameNorm.startsWith(cleanQuery)) {
      searchScore += 36;
      matchedFields.push('name');
    } else if (nameNorm.includes(cleanQuery) || tokens.every((t) => nameNorm.includes(t))) {
      searchScore += 28;
      matchedFields.push('name');
    } else if (tokens.some((t) => nameNorm.includes(t))) {
      searchScore += 14;
      matchedFields.push('name');
    }
  }

  if (brandNorm) {
    if (brandNorm === cleanQuery) {
      searchScore += 42;
      matchedFields.push('brand');
    } else if (brandNorm.includes(cleanQuery) || tokens.every((t) => brandNorm.includes(t))) {
      searchScore += 30;
      matchedFields.push('brand');
    } else if (tokens.some((t) => brandNorm.includes(t))) {
      searchScore += 15;
      matchedFields.push('brand');
    }
  }

  if (accordNorms.some((a) => a === cleanQuery || a.includes(cleanQuery) || tokens.every((t) => a.includes(t)))) {
    searchScore += 22;
    matchedFields.push('accords');
  } else if (tokens.some((t) => accordNorms.some((a) => a.includes(t)))) {
    searchScore += 12;
    matchedFields.push('accords');
  }

  if (noteNorms.some((n) => n === cleanQuery || n.includes(cleanQuery) || tokens.every((t) => n.includes(t)))) {
    searchScore += 18;
    matchedFields.push('notes');
  } else if (tokens.some((t) => noteNorms.some((n) => n.includes(t)))) {
    searchScore += 10;
    matchedFields.push('notes');
  }

  if (typeof perfumeDoc._textScore === 'number' && perfumeDoc._textScore > 0) {
    searchScore += Math.min(20, perfumeDoc._textScore * 1.2);
  }

  return {
    searchScore: Math.round(Math.min(100, searchScore) * 10) / 10,
    matchedFields,
  };
}

const ALLOWED_SEARCH_SORTS = new Set(['best-match', 'rating', 'rating-desc', 'newest', 'name-asc', 'name']);

/**
 * Server-side paginated exploration across 74,548 perfumes combining
 * search relevance (name, brand, accords, notes) with active formulation similarity.
 */
export async function searchMatchingPerfumes({
  query = '',
  fragranceProfile = {},
  sampleProfile = '',
  page = 1,
  limit = 24,
  sort = 'best-match',
} = {}) {
  const parsedPage = parseInt(page, 10);
  const parsedLimit = parseInt(limit, 10);
  const safePage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
  const safeLimit = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.min(50, parsedLimit) : 24;
  const skip = (safePage - 1) * safeLimit;

  const normalizedSort = String(sort || 'best-match').trim().toLowerCase();
  const safeSort = ALLOWED_SEARCH_SORTS.has(normalizedSort) ? normalizedSort : 'best-match';

  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) {
    return {
      query: '',
      sort: safeSort,
      matches: [],
      pagination: {
        page: 1,
        limit: safeLimit,
        total: 0,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
      message: 'Enter a search query to explore matching perfumes.',
    };
  }

  // Unique normalized formulation arrays for isolated profile similarity scoring
  const normAccords = [...new Set((fragranceProfile.accords || []).map(normalizeFragranceString).filter(Boolean))];
  const normTop = [...new Set((fragranceProfile.topNotes || []).map(normalizeFragranceString).filter(Boolean))];
  const normHeart = [...new Set((fragranceProfile.heartNotes || []).map(normalizeFragranceString).filter(Boolean))];
  const normBase = [...new Set((fragranceProfile.baseNotes || []).map(normalizeFragranceString).filter(Boolean))];
  const normFamily = normalizeFragranceString(sampleProfile || '');

  const hasNoteOrAccordProfile = normAccords.length + normTop.length + normHeart.length + normBase.length > 0;
  const activeWeightSum =
    (normAccords.length > 0 ? DEFAULT_WEIGHTS.accords : 0) +
    (normTop.length > 0 ? DEFAULT_WEIGHTS.topNotes : 0) +
    (normHeart.length > 0 ? DEFAULT_WEIGHTS.heartNotes : 0) +
    (normBase.length > 0 ? DEFAULT_WEIGHTS.baseNotes : 0);

  // Stage 1: Use fast indexed MongoDB $text search first; fall back to regex tokens if $text yields 0 hits
  const textSearchStr = buildTextSearchString(cleanQuery);
  let matchFilter = textSearchStr ? { $text: { $search: textSearchStr } } : null;
  let usedTextSearch = Boolean(matchFilter);
  let total = matchFilter ? await Perfume.countDocuments(matchFilter) : 0;

  if (total === 0) {
    const regexFilter = buildRegexSearchMatch(cleanQuery);
    if (!regexFilter) {
      return {
        query: cleanQuery,
        sort: safeSort,
        matches: [],
        pagination: {
          page: safePage,
          limit: safeLimit,
          total: 0,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: safePage > 1,
        },
        message: `No perfumes found for "${cleanQuery}".`,
      };
    }
    matchFilter = regexFilter;
    usedTextSearch = false;
    total = await Perfume.countDocuments(matchFilter);
  }

  const totalPages = Math.ceil(total / safeLimit) || 1;
  if (total === 0 || skip >= total) {
    return {
      query: cleanQuery,
      sort: safeSort,
      matches: [],
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages,
        hasNextPage: false,
        hasPrevPage: total > 0 && safePage > 1,
      },
      message: total === 0
        ? `No perfumes found for "${cleanQuery}".`
        : `Requested page ${safePage} exceeds ${totalPages} pages.`,
    };
  }

  // Stage 2: In-DB aggregation combining search relevance & profile similarity without loading all records
  const escapedFullPhrase = escapeRegexLiteral(cleanQuery);
  const exactRegex = `^${escapedFullPhrase}$`;
  const prefixRegex = `^${escapedFullPhrase}`;

  const poolVars = {};
  const dimScoreAddends = [];
  if (activeWeightSum > 0) {
    if (normAccords.length > 0) {
      poolVars.accPool = buildNormalizedPoolExpr('$accords', true);
      dimScoreAddends.push({
        $multiply: [
          buildDimensionRecallJaccardExpr('$$accPool', normAccords),
          DEFAULT_WEIGHTS.accords / activeWeightSum,
        ],
      });
    }
    if (normTop.length > 0) {
      poolVars.topPool = {
        $cond: [
          { $gt: [{ $size: { $ifNull: ['$notes.top', []] } }, 0] },
          buildNormalizedPoolExpr('$notes.top', false),
          buildNormalizedPoolExpr('$notes.all', false),
        ],
      };
      dimScoreAddends.push({
        $multiply: [
          buildDimensionRecallJaccardExpr('$$topPool', normTop),
          DEFAULT_WEIGHTS.topNotes / activeWeightSum,
        ],
      });
    }
    if (normHeart.length > 0) {
      poolVars.midPool = {
        $cond: [
          { $gt: [{ $size: { $ifNull: ['$notes.middle', []] } }, 0] },
          buildNormalizedPoolExpr('$notes.middle', false),
          buildNormalizedPoolExpr('$notes.all', false),
        ],
      };
      dimScoreAddends.push({
        $multiply: [
          buildDimensionRecallJaccardExpr('$$midPool', normHeart),
          DEFAULT_WEIGHTS.heartNotes / activeWeightSum,
        ],
      });
    }
    if (normBase.length > 0) {
      poolVars.basePool = {
        $cond: [
          { $gt: [{ $size: { $ifNull: ['$notes.base', []] } }, 0] },
          buildNormalizedPoolExpr('$notes.base', false),
          buildNormalizedPoolExpr('$notes.all', false),
        ],
      };
      dimScoreAddends.push({
        $multiply: [
          buildDimensionRecallJaccardExpr('$$basePool', normBase),
          DEFAULT_WEIGHTS.baseNotes / activeWeightSum,
        ],
      });
    }
  }

  const dbSimExpr =
    dimScoreAddends.length > 0
      ? {
          $let: {
            vars: poolVars,
            in: dimScoreAddends.length === 1 ? dimScoreAddends[0] : { $add: dimScoreAddends },
          },
        }
      : 0;

  // Family alignment small boost when available
  const familyBonusExpr = normFamily
    ? {
        $cond: [
          {
            $or: [
              { $regexMatch: { input: { $ifNull: ['$family', ''] }, regex: escapeRegexLiteral(normFamily), options: 'i' } },
              { $regexMatch: { input: { $ifNull: ['$category', ''] }, regex: escapeRegexLiteral(normFamily), options: 'i' } },
            ],
          },
          5,
          0,
        ],
      }
    : 0;

  const dbSearchScoreExpr = {
    $min: [
      100,
      {
        $add: [
          {
            $cond: [
              { $regexMatch: { input: { $ifNull: ['$name', ''] }, regex: exactRegex, options: 'i' } },
              45,
              {
                $cond: [
                  { $regexMatch: { input: { $ifNull: ['$name', ''] }, regex: prefixRegex, options: 'i' } },
                  36,
                  {
                    $cond: [
                      { $regexMatch: { input: { $ifNull: ['$name', ''] }, regex: escapedFullPhrase, options: 'i' } },
                      26,
                      0,
                    ],
                  },
                ],
              },
            ],
          },
          {
            $cond: [
              { $regexMatch: { input: { $ifNull: ['$brand', ''] }, regex: exactRegex, options: 'i' } },
              42,
              {
                $cond: [
                  { $regexMatch: { input: { $ifNull: ['$brand', ''] }, regex: escapedFullPhrase, options: 'i' } },
                  30,
                  0,
                ],
              },
            ],
          },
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
                            { $convert: { input: '$$a', to: 'string', onError: '', onNull: '' } },
                          ],
                        },
                        regex: escapedFullPhrase,
                        options: 'i',
                      },
                    },
                  },
                },
              },
              22,
              0,
            ],
          },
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
                        regex: escapedFullPhrase,
                        options: 'i',
                      },
                    },
                  },
                },
              },
              18,
              0,
            ],
          },
          usedTextSearch
            ? { $min: [20, { $multiply: [{ $ifNull: ['$_textScore', 0] }, 1.2] }] }
            : 10,
        ],
      },
    ],
  };

  let sortStage;
  switch (safeSort) {
    case 'rating':
    case 'rating-desc':
      sortStage = { 'rating.value': -1, 'rating.count': -1, _combinedScore: -1, _id: 1 };
      break;
    case 'newest':
      sortStage = { year: -1, _combinedScore: -1, 'rating.value': -1, _id: 1 };
      break;
    case 'name-asc':
    case 'name':
      sortStage = { name: 1, brand: 1, _id: 1 };
      break;
    case 'best-match':
    default:
      sortStage = { _combinedScore: -1, _dbSim: -1, 'rating.value': -1, 'rating.count': -1, _id: 1 };
  }

  const pipeline = [
    { $match: matchFilter },
    {
      $addFields: {
        ...(usedTextSearch ? { _textScore: { $meta: 'textScore' } } : {}),
        _dbSim: { $min: [100, { $add: [dbSimExpr, familyBonusExpr] }] },
        _dbSearchScore: dbSearchScoreExpr,
      },
    },
    {
      $addFields: {
        _combinedScore: hasNoteOrAccordProfile
          ? { $add: [{ $multiply: ['$_dbSim', 0.65] }, { $multiply: ['$_dbSearchScore', 0.35] }] }
          : '$_dbSearchScore',
      },
    },
    { $sort: sortStage },
    { $skip: skip },
    { $limit: safeLimit },
    {
      $project: {
        name: 1,
        brand: 1,
        gender: 1,
        year: 1,
        rating: 1,
        type: 1,
        category: 1,
        family: 1,
        accords: 1,
        notes: 1,
        images: 1,
        imageSource: 1,
        imageStatus: 1,
        urls: 1,
        fragranticaId: 1,
        _textScore: 1,
        _dbSim: 1,
        _dbSearchScore: 1,
        _combinedScore: 1,
      },
    },
  ];

  const pageDocs = await Perfume.aggregate(pipeline).allowDiskUse(true);

  // Stage 3: Format ONLY the paginated page (<= 50 docs) using exact calculatePerfumeSimilarity math
  const matches = pageDocs.map((p, idx) => {
    const scoreResult = calculatePerfumeSimilarity(fragranceProfile, p, sampleProfile);
    const { searchScore, matchedFields } = computeQueryFieldMatchDetails(cleanQuery, p);
    const combinedScore = hasNoteOrAccordProfile
      ? Math.round((scoreResult.similarity * 0.65 + searchScore * 0.35) * 10) / 10
      : searchScore;

    const perfumeAccords = Array.isArray(p.accords)
      ? p.accords.map((a) => (typeof a === 'string' ? a : a?.name || '')).filter(Boolean)
      : [];

    return {
      rank: skip + idx + 1,
      perfumeId: p._id?.toString() || p.id,
      name: p.name,
      brand: p.brand,
      similarity: scoreResult.similarity,
      searchScore,
      combinedScore,
      matchedFields,
      breakdown: scoreResult.breakdown,
      matchedAccords: scoreResult.matchedAccords,
      matchedTopNotes: scoreResult.matchedTopNotes,
      matchedHeartNotes: scoreResult.matchedHeartNotes,
      matchedBaseNotes: scoreResult.matchedBaseNotes,
      accords: perfumeAccords.slice(0, 6),
      topNotes: Array.isArray(p.notes?.top) ? p.notes.top.slice(0, 6) : [],
      heartNotes: Array.isArray(p.notes?.middle) ? p.notes.middle.slice(0, 6) : [],
      baseNotes: Array.isArray(p.notes?.base) ? p.notes.base.slice(0, 6) : [],
      explanation: scoreResult.explanation,
      rating: p.rating?.value || null,
      ratingCount: p.rating?.count || 0,
      launchYear: p.year || null,
      gender: p.gender || null,
      image: p.images?.primary || p.images?.thumbnail || null,
      images: p.images || undefined,
      imageSource: p.imageSource || undefined,
      imageStatus: p.imageStatus || undefined,
      urls: p.urls || undefined,
      fragranticaUrl: p.urls?.fragrantica || null,
      fragranticaId: p.fragranticaId || null,
    };
  });

  return {
    query: cleanQuery,
    sort: safeSort,
    matches,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPrevPage: safePage > 1,
    },
    message: `Showing ${matches.length} of ${total.toLocaleString()} matching perfumes for "${cleanQuery}".`,
  };
}
