/**
 * Shared pure helpers for mapping MongoDB perfume records into Add Formulation inspiration
 * payloads and merging notes/accords without creating duplicates or losing existing entries.
 */

export function normalizeFragranceToken(val = '') {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Merges incoming notes/accords onto existing formulation items, preserving existing items
 * and order while rejecting case-insensitive duplicates (e.g. "Bergamot" vs "bergamot").
 */
export function mergeUniqueFragranceItems(existingList = [], incomingList = []) {
  const seen = new Set();
  const merged = [];

  for (const item of existingList || []) {
    const label = String(item || '').trim();
    const key = normalizeFragranceToken(label);
    if (label && !seen.has(key)) {
      seen.add(key);
      merged.push(label);
    }
  }

  for (const item of incomingList || []) {
    const label = String(item || '').trim();
    const key = normalizeFragranceToken(label);
    if (label && !seen.has(key)) {
      seen.add(key);
      merged.push(label);
    }
  }

  return merged;
}

export function normalizeGenderForForm(gender = '') {
  const clean = String(gender || '').trim().toLowerCase();
  if (!clean) return '';
  if (clean === 'men' || clean === 'male' || clean === 'masculine') return 'Men';
  if (clean === 'women' || clean === 'female' || clean === 'feminine') return 'Women';
  if (clean === 'unisex') return 'Unisex';
  return '';
}

export function extractPerfumeAccords(perfume = {}) {
  if (!Array.isArray(perfume?.accords)) return [];
  return mergeUniqueFragranceItems(
    [],
    perfume.accords.map((a) => (typeof a === 'string' ? a : a?.name || '')).filter(Boolean)
  );
}

export function extractPerfumeNotes(perfume = {}) {
  const rawTop = Array.isArray(perfume?.notes?.top) ? perfume.notes.top : perfume?.topNotes || [];
  const rawMiddle = Array.isArray(perfume?.notes?.middle) ? perfume.notes.middle : perfume?.heartNotes || [];
  const rawBase = Array.isArray(perfume?.notes?.base) ? perfume.notes.base : perfume?.baseNotes || [];
  const rawAll = Array.isArray(perfume?.notes?.all) ? perfume.notes.all : [];

  const topNotes = mergeUniqueFragranceItems([], rawTop);
  const heartNotes = mergeUniqueFragranceItems([], rawMiddle);
  const baseNotes = mergeUniqueFragranceItems([], rawBase);

  // Rare records without tiered arrays still preserve notes.all cleanly without fabricating notes
  if (topNotes.length === 0 && heartNotes.length === 0 && baseNotes.length === 0 && rawAll.length > 0) {
    const cleanAll = mergeUniqueFragranceItems([], rawAll);
    const third = Math.ceil(cleanAll.length / 3);
    return {
      topNotes: cleanAll.slice(0, third),
      heartNotes: cleanAll.slice(third, third * 2),
      baseNotes: cleanAll.slice(third * 2),
      usesAllNotesFallback: true,
    };
  }

  return {
    topNotes,
    heartNotes,
    baseNotes,
    usesAllNotesFallback: false,
  };
}

/**
 * Maps a MongoDB Perfume document into the standard Adopt Inspiration payload consumed by AddStockPage.
 */
export function mapPerfumeToInspirationPayload(perfume = {}) {
  const { topNotes, heartNotes, baseNotes } = extractPerfumeNotes(perfume);
  const accords = extractPerfumeAccords(perfume);
  const brand = String(perfume?.brand || '').trim();
  const rawName = String(perfume?.name || '').trim();
  const genderNormalized = normalizeGenderForForm(perfume?.gender);

  return {
    source: 'fragrantica',
    perfumeId: perfume?._id?.toString?.() || perfume?._id || perfume?.id || null,
    fragranticaId: perfume?.fragranticaId || null,
    fragranticaUrl: perfume?.urls?.fragrantica || null,
    name: brand ? `${rawName} (${brand})` : rawName,
    rawName,
    house: brand,
    launchYear: perfume?.year || null,
    gender: genderNormalized || undefined,
    rating: perfume?.rating?.value || null,
    topNotes,
    heartNotes,
    baseNotes,
    accords,
  };
}

/**
 * Pure formulation state merger used by AddStockPage.handleAdoptInspiration so existing
 * formulation notes and unrelated fields are preserved while avoiding duplicates.
 */
export function adoptInspirationIntoState(currentState = {}, item) {
  if (typeof item === 'string') {
    return {
      ...currentState,
      inspiration: item,
    };
  }
  if (!item || typeof item !== 'object') {
    return { ...currentState };
  }

  const nextTop =
    Array.isArray(item.topNotes) && item.topNotes.length > 0
      ? mergeUniqueFragranceItems(currentState.topNotes || [], item.topNotes)
      : [...(currentState.topNotes || [])];

  const nextHeart =
    Array.isArray(item.heartNotes) && item.heartNotes.length > 0
      ? mergeUniqueFragranceItems(currentState.heartNotes || [], item.heartNotes)
      : [...(currentState.heartNotes || [])];

  const nextBase =
    Array.isArray(item.baseNotes) && item.baseNotes.length > 0
      ? mergeUniqueFragranceItems(currentState.baseNotes || [], item.baseNotes)
      : [...(currentState.baseNotes || [])];

  const nextAccords =
    Array.isArray(item.accords) && item.accords.length > 0
      ? mergeUniqueFragranceItems(currentState.mainAccords || [], item.accords)
      : [...(currentState.mainAccords || [])];

  const normalizedGender = normalizeGenderForForm(item.gender);

  return {
    ...currentState,
    inspiration: item.name || currentState.inspiration || '',
    topNotes: nextTop,
    heartNotes: nextHeart,
    baseNotes: nextBase,
    mainAccords: nextAccords,
    idealFor: normalizedGender || currentState.idealFor || '',
  };
}
