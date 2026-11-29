import { demoProducts } from '../data/products.js';

/**
 * Normalize VITE_API_URL so both `https://api.onrender.com` and
 * `https://api.onrender.com/api/` resolve cleanly to `<origin>/api`.
 */
export function normalizeApiBaseUrl(rawUrl) {
  const cleaned = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!cleaned) {
    return typeof window !== 'undefined' ? '/api' : 'http://localhost:5001/api';
  }
  return /\/api$/i.test(cleaned) ? cleaned : `${cleaned}/api`;
}

export const API_URL = normalizeApiBaseUrl(import.meta.env?.VITE_API_URL);

export async function searchProducts(query) {
  if (!query?.trim()) return demoProducts;
  try {
    const response = await fetch(`${API_URL}/products/search?q=${encodeURIComponent(query)}`);
    if (!response.ok) throw new Error('API unavailable');
    const data = await response.json();
    return data.products || [];
  } catch {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return demoProducts
      .map((product) => {
        const haystack = [product.name, product.type, product.family, ...product.notes, ...product.mood].join(' ').toLowerCase();
        return { product, score: terms.reduce((sum, term) => sum + (haystack.includes(term) ? 3 : 0), 0) };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.product);
  }
}

export async function getProduct(slug) {
  try {
    const response = await fetch(`${API_URL}/products/${slug}`);
    if (!response.ok) throw new Error('API unavailable');
    const data = await response.json();
    return data.product;
  } catch {
    return demoProducts.find((product) => product.slug === slug);
  }
}

export async function getRecommendations(query, direction = '') {
  try {
    const response = await fetch(`${API_URL}/recommendations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, direction })
    });
    if (!response.ok) throw new Error('API unavailable');
    return response.json();
  } catch {
    const enriched = `${query} ${direction}`.trim();
    const products = await searchProducts(enriched);
    return {
      explanation: buildFallbackExplanation(query, direction),
      suggestions: suggestionMap(direction || query),
      products: products.length ? products : demoProducts.slice(0, 4)
    };
  }
}

function suggestionMap(value = '') {
  const v = value.toLowerCase();
  if (v.includes('oud') || v.includes('deep')) return ['Sweeter with vanilla', 'Cleaner with musk', 'Warmer with amber'];
  if (v.includes('rose') || v.includes('floral')) return ['Deeper with oud', 'Softer with musk', 'Sweeter with vanilla'];
  if (v.includes('fresh') || v.includes('citrus')) return ['Drier with cedar', 'Greener with vetiver', 'Softer with musk'];
  return ['Make it sweeter', 'Make it fresher', 'Make it deeper'];
}

function buildFallbackExplanation(query, direction) {
  if (direction) return `If you want ${query || 'this profile'} to feel ${direction.toLowerCase()}, these catalog matches move the scent in that direction.`;
  return `These fragrances are the closest catalog matches for “${query}”, ranked by notes, scent family and mood.`;
}


// ============================================================================
// CNO (Chief Nose Officer) Sample Management & Database API
// ============================================================================

export async function getNextCnoSerial() {
  try {
    const res = await fetch(`${API_URL}/cno/next-serial`);
    if (!res.ok) throw new Error('API unavailable');
    const data = await res.json();
    return data.nextSerial;
  } catch {
    const year = new Date().getFullYear();
    const local = JSON.parse(localStorage.getItem('mp_cno_samples') || '[]');
    const nextNum = local.length + 1;
    return `CNO-${year}-${String(nextNum).padStart(4, '0')}`;
  }
}

export async function getCnoProductSuggestions(query = '') {
  try {
    const res = await fetch(`${API_URL}/cno/suggestions?q=${encodeURIComponent(query)}`);
    if (!res.ok) throw new Error('API unavailable');
    const data = await res.json();
    return data.suggestions || [];
  } catch {
    const q = query.toLowerCase().trim();
    return demoProducts
      .filter((p) => {
        if (!q) return true;
        const haystack = `${p.name} ${p.family || ''} ${p.type || ''} ${(p.notes || []).join(' ')}`.toLowerCase();
        return haystack.includes(q);
      })
      .slice(0, 8)
      .map((p) => ({
        id: p.slug,
        name: p.name,
        type: p.type || 'Perfume',
        family: p.family || 'Fragrance',
        notes: p.notes || [],
        price: p.price,
        slug: p.slug,
      }));
  }
}

export async function createCnoSample(sampleData) {
  try {
    const res = await fetch(`${API_URL}/cno`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sampleData),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || 'Failed to save CNO Sample');
    }
    const result = await res.json();
    syncSampleToLocalStorage(result.sample);
    return result.sample;
  } catch (err) {
    console.warn('Backend API request failed, persisting to local storage backup:', err.message);
    const fallbackSample = {
      ...sampleData,
      _id: 'local_' + Date.now(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    syncSampleToLocalStorage(fallbackSample);
    return fallbackSample;
  }
}

export async function getCnoSamples(params = {}) {
  const queryParams = new URLSearchParams();
  if (params.q) queryParams.set('q', params.q);
  if (params.idealFor && params.idealFor !== 'All') queryParams.set('idealFor', params.idealFor);
  if (params.profile && params.profile !== 'All') queryParams.set('profile', params.profile);
  if (params.supplier) queryParams.set('supplier', params.supplier);
  if (params.status && params.status !== 'All') queryParams.set('status', params.status);
  if (params.lifecycleStatus && params.lifecycleStatus !== 'All') queryParams.set('lifecycleStatus', params.lifecycleStatus);
  if (params.page) queryParams.set('page', params.page);
  if (params.limit) queryParams.set('limit', params.limit);

  const qs = queryParams.toString();
  const url = `${API_URL}/cno${qs ? `?${qs}` : ''}`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`API error ${res.status}`);
    const data = await res.json();
    return data;
  } catch (err) {
    console.warn('API fetch unavailable, falling back to local storage:', err.message);
    const local = JSON.parse(localStorage.getItem('mp_cno_samples') || '[]');
    let filtered = [...local];
    if (params.q) {
      const q = params.q.toLowerCase();
      filtered = filtered.filter((s) =>
        [s.serialNo, s.supplierName, s.code, s.inspiration, s.usedInProduct, s.profile]
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }
    if (params.idealFor && params.idealFor !== 'All') {
      filtered = filtered.filter((s) => s.idealFor === params.idealFor);
    }
    if (params.profile && params.profile !== 'All') {
      filtered = filtered.filter((s) => s.profile === params.profile);
    }
    return {
      success: true,
      total: filtered.length,
      page: 1,
      totalPages: 1,
      samples: filtered,
    };
  }
}

export async function deleteCnoSample(id) {
  try {
    const res = await fetch(`${API_URL}/cno/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Failed to delete sample');
  } catch {
    // Local fallback
  }
  const local = JSON.parse(localStorage.getItem('mp_cno_samples') || '[]');
  const updated = local.filter((s) => (s._id || s.id) !== id);
  localStorage.setItem('mp_cno_samples', JSON.stringify(updated));
  return true;
}

export async function updateCnoSample(id, sampleData) {
  try {
    const res = await fetch(`${API_URL}/cno/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sampleData),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to update CNO Sample');
    }
    const data = await res.json();
    syncSampleToLocalStorage(data.sample);
    return data.sample;
  } catch (err) {
    console.error('updateCnoSample error:', err);
    throw err;
  }
}

export async function addCnoEvaluation(id, evaluationData) {
  try {
    const res = await fetch(`${API_URL}/cno/${id}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(evaluationData),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to record CNO evaluation');
    }
    const data = await res.json();
    syncSampleToLocalStorage(data.sample);
    return data;
  } catch (err) {
    console.error('addCnoEvaluation error:', err);
    throw err;
  }
}

export async function addCnoFormulationEvaluation(cnoId, formulationId, evaluationData) {
  try {
    const res = await fetch(
      `${API_URL}/cno/${encodeURIComponent(cnoId)}/formulations/${encodeURIComponent(formulationId)}/evaluate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...evaluationData, formulationId }),
      }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to record formulation evaluation');
    }
    const data = await res.json();
    if (data.sample) syncSampleToLocalStorage(data.sample);
    return data;
  } catch (err) {
    console.error('addCnoFormulationEvaluation error:', err);
    throw err;
  }
}

export async function getCnoWeather(date) {
  try {
    const dStr = date ? `?date=${encodeURIComponent(date)}` : '';
    const res = await fetch(`${API_URL}/cno/weather${dStr}`);
    if (!res.ok) throw new Error('Weather lookup failed');
    return await res.json();
  } catch (err) {
    console.warn('getCnoWeather error, falling back to seasonal baseline:', err.message);
    return {
      success: true,
      temperature: '28°C',
      humidity: '62%',
      source: 'Manual Entry',
      fetchedAt: new Date().toISOString(),
    };
  }
}

function syncSampleToLocalStorage(sample) {
  try {
    const local = JSON.parse(localStorage.getItem('mp_cno_samples') || '[]');
    const existingIndex = local.findIndex((s) => (s._id || s.id) === (sample._id || sample.id));
    if (existingIndex >= 0) {
      local[existingIndex] = sample;
    } else {
      local.unshift(sample);
    }
    localStorage.setItem('mp_cno_samples', JSON.stringify(local));
  } catch (e) {
    console.error('LocalStorage sync error:', e);
  }
}

// ============================================================================
// Global Perfume Archive (74,548 Records) API
// ============================================================================

export async function getPerfumes(params = {}, options = {}) {
  const queryParams = new URLSearchParams();
  if (params.page) queryParams.set('page', params.page);
  if (params.limit) queryParams.set('limit', params.limit);
  if (params.q) queryParams.set('q', params.q);
  if (params.name) queryParams.set('name', params.name);
  if (params.brand && params.brand !== 'All') queryParams.set('brand', params.brand);
  if (params.gender && params.gender !== 'All') queryParams.set('gender', params.gender);
  if (params.year) queryParams.set('year', params.year);
  if (params.minYear) queryParams.set('minYear', params.minYear);
  if (params.maxYear) queryParams.set('maxYear', params.maxYear);
  if (params.minRating) queryParams.set('minRating', params.minRating);
  if (params.accord && params.accord !== 'All') queryParams.set('accord', params.accord);
  if (params.note && params.note !== 'All') queryParams.set('note', params.note);
  if (params.hasImage) queryParams.set('hasImage', 'true');
  if (params.imageStatus && params.imageStatus !== 'All') queryParams.set('imageStatus', params.imageStatus);
  if (params.imageSource && params.imageSource !== 'All') queryParams.set('imageSource', params.imageSource);
  if (params.sort) queryParams.set('sort', params.sort);

  const qs = queryParams.toString();
  const url = `${API_URL}/perfumes${qs ? `?${qs}` : ''}`;

  const fetchOptions = options.signal ? { signal: options.signal } : undefined;
  const res = await fetch(url, fetchOptions);
  if (!res.ok) {
    throw new Error(`Failed to load perfumes: ${res.status}`);
  }
  return res.json();
}

export async function getPerfumeByIdentifier(identifier) {
  if (!identifier) throw new Error('Identifier is required');
  const cleanId = String(identifier).trim().replace(/\s+/g, '-');
  const res = await fetch(`${API_URL}/perfumes/${encodeURIComponent(cleanId)}`);
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(`Failed to load perfume details: ${res.status}`);
  }
  const data = await res.json();
  return data.perfume;
}

export async function getPerfumeFilters() {
  const res = await fetch(`${API_URL}/perfumes/filters`);
  if (!res.ok) {
    throw new Error(`Failed to load perfume filters: ${res.status}`);
  }
  const data = await res.json();
  return data.facets;
}

export async function getPerfumeImageGovernanceSummary() {
  const res = await fetch(`${API_URL}/perfumes/image-governance/summary`);
  if (!res.ok) {
    throw new Error(`Failed to load image governance summary: ${res.status}`);
  }
  return res.json();
}

// ============================================================================
// Authentication & Admin Curation Helpers (Phase 3)
// ============================================================================

const AUTH_TOKEN_KEY = 'mp_access_token';
const AUTH_USER_KEY = 'mp_auth_user';

export function getStoredAuthSession() {
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY) || '';
    const rawUser = localStorage.getItem(AUTH_USER_KEY);
    const user = rawUser ? JSON.parse(rawUser) : null;
    return { token, user };
  } catch {
    return { token: '', user: null };
  }
}

export function setStoredAuthSession({ accessToken, user }) {
  try {
    if (accessToken) localStorage.setItem(AUTH_TOKEN_KEY, accessToken);
    if (user) localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
}

export function clearStoredAuthSession() {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function loginAuthUser({ email, password }) {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Sign in failed');
  }
  setStoredAuthSession(data);
  return data;
}

export async function registerAuthUser({ name, email, password }) {
  const res = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Registration failed');
  }
  setStoredAuthSession(data);
  return data;
}

export async function searchWikimediaCommons({ brand = '', name = '', query = '', limit = 12, offset = 0 } = {}) {
  const { token } = getStoredAuthSession();
  const qs = new URLSearchParams();
  if (brand) qs.set('brand', brand);
  if (name) qs.set('name', name);
  if (query) qs.set('query', query);
  qs.set('limit', String(limit));
  qs.set('offset', String(offset));

  const res = await fetch(`${API_URL}/perfumes/curation/wikimedia-search?${qs.toString()}`, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Wikimedia search failed (${res.status})`);
  }
  return data;
}

export async function curatePerfumeImage(perfumeId, payloadOrFormData) {
  const { token } = getStoredAuthSession();
  const isFormData = typeof FormData !== 'undefined' && payloadOrFormData instanceof FormData;
  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
  };

  const res = await fetch(`${API_URL}/perfumes/${encodeURIComponent(perfumeId)}/image-governance`, {
    method: 'PUT',
    headers,
    body: isFormData ? payloadOrFormData : JSON.stringify(payloadOrFormData),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Curation update failed (${res.status})`);
  }
  return data;
}

// Client-side session deduplication cache so broken images never retry or flood telemetry
const reportedBrokenIds = new Set();

export async function reportBrokenPerfumeImage(perfumeOrId) {
  const id =
    typeof perfumeOrId === 'string'
      ? perfumeOrId.trim()
      : String(perfumeOrId?._id || perfumeOrId?.perfumeId || perfumeOrId?.fragranticaId || perfumeOrId?.slug || '').trim();

  if (!id || reportedBrokenIds.has(id)) return { skipped: true };
  reportedBrokenIds.add(id);

  try {
    if (typeof sessionStorage !== 'undefined') {
      const key = `mp_img_broken_${id}`;
      if (sessionStorage.getItem(key)) return { skipped: true };
      sessionStorage.setItem(key, '1');
    }
  } catch {
    // Ignore storage quota / privacy mode restrictions
  }

  try {
    const res = await fetch(`${API_URL}/perfumes/${encodeURIComponent(id)}/image-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'BROKEN' }),
      keepalive: true,
    });
    if (!res.ok) return { ok: false, status: res.status };
    return await res.json();
  } catch {
    return { ok: false };
  }
}

function buildMatchWindowQuery(params = {}) {
  const qp = new URLSearchParams();
  if (params.limit !== undefined) qp.set('limit', String(params.limit));
  if (params.offset !== undefined) qp.set('offset', String(params.offset));
  const qs = qp.toString();
  return qs ? `?${qs}` : '';
}

// GET /api/cno/:id/evaluations/:evaluationId/matches (Phase 4A Contract)
export async function getCnoEvaluationMatches(cnoId, evaluationId = 'latest', params = {}, options = {}) {
  const qs = buildMatchWindowQuery(params);
  const res = await fetch(
    `${API_URL}/cno/${cnoId}/evaluations/${evaluationId}/matches${qs}`,
    options.signal ? { signal: options.signal } : undefined
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Failed to fetch perfume matches: ${res.status}`);
  }
  return res.json();
}

// GET /api/cno/:id/formulations/:formulationId/evaluations/:evaluationId/matches
export async function getCnoFormulationEvaluationMatches(cnoId, formulationId, evaluationId = 'latest', params = {}, options = {}) {
  const qs = buildMatchWindowQuery(params);
  const res = await fetch(
    `${API_URL}/cno/${encodeURIComponent(cnoId)}/formulations/${encodeURIComponent(formulationId)}/evaluations/${encodeURIComponent(evaluationId)}/matches${qs}`,
    options.signal ? { signal: options.signal } : undefined
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Failed to fetch formulation perfume matches: ${res.status}`);
  }
  return res.json();
}

// POST /api/cno/:id/matches/preview
export async function getCnoPreviewMatches(cnoId, fragranceProfile, options = {}) {
  const res = await fetch(`${API_URL}/cno/${cnoId}/matches/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fragranceProfile || {}),
    ...(options.signal ? { signal: options.signal } : {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Failed to fetch perfume preview matches: ${res.status}`);
  }
  return res.json();
}

// POST /api/cno/:id/formulations/:formulationId/matches/preview
export async function getCnoFormulationPreviewMatches(cnoId, formulationId, payload, options = {}) {
  const res = await fetch(
    `${API_URL}/cno/${encodeURIComponent(cnoId)}/formulations/${encodeURIComponent(formulationId)}/matches/preview`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
      ...(options.signal ? { signal: options.signal } : {}),
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Failed to fetch formulation preview matches: ${res.status}`);
  }
  return res.json();
}

// GET paginated server-side search + formulation similarity matches
export async function searchCnoEvaluationMatches(
  cnoId,
  formulationId,
  evaluationId = 'latest',
  params = {},
  options = {}
) {
  const qp = new URLSearchParams();
  qp.set('mode', 'search');
  qp.set('q', params.q ?? '');
  if (params.page) qp.set('page', String(params.page));
  if (params.limit) qp.set('limit', String(params.limit));
  if (params.sort) qp.set('sort', params.sort);

  const basePath = formulationId
    ? `${API_URL}/cno/${encodeURIComponent(cnoId)}/formulations/${encodeURIComponent(formulationId)}/evaluations/${encodeURIComponent(evaluationId)}/matches`
    : `${API_URL}/cno/${encodeURIComponent(cnoId)}/evaluations/${encodeURIComponent(evaluationId)}/matches`;

  const res = await fetch(`${basePath}?${qp.toString()}`, options.signal ? { signal: options.signal } : undefined);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Unable to search perfumes (${res.status})`);
  }
  return res.json();
}

// POST paginated server-side search + live workspace formulation profile matches
export async function searchCnoPreviewMatches(cnoId, formulationId, payload = {}, options = {}) {
  const url = formulationId
    ? `${API_URL}/cno/${encodeURIComponent(cnoId)}/formulations/${encodeURIComponent(formulationId)}/matches/preview`
    : `${API_URL}/cno/${encodeURIComponent(cnoId)}/matches/preview`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...(payload || {}), mode: 'search' }),
    ...(options.signal ? { signal: options.signal } : {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Unable to search perfumes (${res.status})`);
  }
  return res.json();
}

// ============================================================================
// New Fragrance Trial & Testing System API
// ============================================================================

export async function getTrialStockFormulations(params = {}) {
  const queryParams = new URLSearchParams();
  if (params.q) queryParams.set('q', params.q);
  const qs = queryParams.toString();
  const res = await fetch(`${API_URL}/trials/stock-formulations${qs ? `?${qs}` : ''}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to load trial stock formulations');
  }
  return res.json();
}

export async function getTrials(params = {}) {
  const queryParams = new URLSearchParams();
  if (params.page) queryParams.set('page', params.page);
  if (params.limit) queryParams.set('limit', params.limit);
  if (params.status && params.status !== 'All') queryParams.set('status', params.status);
  if (params.position && params.position !== 'All') queryParams.set('position', params.position);
  if (params.supplier) queryParams.set('supplier', params.supplier);
  if (params.q) queryParams.set('q', params.q);

  const qs = queryParams.toString();
  const res = await fetch(`${API_URL}/trials${qs ? `?${qs}` : ''}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to load trials');
  }
  return res.json();
}

export async function getTrialById(id) {
  const res = await fetch(`${API_URL}/trials/${id}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to load trial');
  }
  return res.json();
}

export async function createTrial(trialData) {
  const res = await fetch(`${API_URL}/trials`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(trialData),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to create trial');
  }
  return res.json();
}

export async function updateTrial(id, trialData) {
  const res = await fetch(`${API_URL}/trials/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(trialData),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to update trial');
  }
  return res.json();
}

export async function recordTrialResult(id, resultData) {
  const res = await fetch(`${API_URL}/trials/${id}/result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(resultData),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to record trial result');
  }
  return res.json();
}

export async function moveToRejectedTrial(id, data = {}) {
  const res = await fetch(`${API_URL}/trials/${id}/reject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to move sample to rejected');
  }
  return res.json();
}

export async function getRejectedTrials(params = {}) {
  const queryParams = new URLSearchParams();
  if (params.page) queryParams.set('page', params.page);
  if (params.limit) queryParams.set('limit', params.limit);
  if (params.supplier) queryParams.set('supplier', params.supplier);
  if (params.q) queryParams.set('q', params.q);

  const qs = queryParams.toString();
  const res = await fetch(`${API_URL}/trials/rejected${qs ? `?${qs}` : ''}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to load rejected trials');
  }
  return res.json();
}

export async function getDecidedSamples(params = {}) {
  const queryParams = new URLSearchParams();
  if (params.page) queryParams.set('page', params.page);
  if (params.limit) queryParams.set('limit', params.limit);
  if (params.decision) queryParams.set('decision', params.decision);
  if (params.supplier) queryParams.set('supplier', params.supplier);
  if (params.q) queryParams.set('q', params.q);

  const qs = queryParams.toString();
  const res = await fetch(`${API_URL}/trials/decisions${qs ? `?${qs}` : ''}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to load decided samples');
  }
  return res.json();
}

export async function getTrialAlerts() {
  try {
    const res = await fetch(`${API_URL}/trials/alerts`);
    if (!res.ok) return { success: true, alertCount: 0, alerts: [] };
    return res.json();
  } catch {
    return { success: true, alertCount: 0, alerts: [] };
  }
}

export async function getOutdoorTrialWeather() {
  try {
    const res = await fetch(`${API_URL}/trials/weather`);
    if (!res.ok) return { success: false, temperature: '31°C', source: 'Default' };
    return res.json();
  } catch {
    return { success: false, temperature: '31°C', source: 'Default' };
  }
}

export async function deleteTrial(id) {
  const res = await fetch(`${API_URL}/trials/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to delete trial');
  }
  return res.json();
}

// ==========================================
// APPOINTMENTS & SUPPLIER MEETINGS API
// ==========================================

export async function getAppointments(params = {}) {
  const q = new URLSearchParams();
  if (params.q) q.set('q', params.q);
  if (params.status && params.status !== 'ALL') q.set('status', params.status);
  if (params.priority && params.priority !== 'ALL') q.set('priority', params.priority);
  if (params.supplier && params.supplier !== 'ALL') q.set('supplier', params.supplier);
  if (params.startDate) q.set('startDate', params.startDate);
  if (params.endDate) q.set('endDate', params.endDate);
  if (params.view) q.set('view', params.view);

  const qs = q.toString();
  const res = await fetch(`${API_URL}/appointments${qs ? `?${qs}` : ''}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to load appointments');
  }
  return res.json();
}

export async function getActiveMeeting() {
  try {
    const res = await fetch(`${API_URL}/appointments/active-meeting`);
    if (!res.ok) return { success: true, activeMeeting: null };
    return res.json();
  } catch {
    return { success: true, activeMeeting: null };
  }
}

export async function getAppointmentById(id) {
  const res = await fetch(`${API_URL}/appointments/${id}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to fetch appointment');
  }
  return res.json();
}

export async function createAppointment(data) {
  const res = await fetch(`${API_URL}/appointments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to create appointment');
  }
  return res.json();
}

export async function updateAppointment(id, data) {
  const res = await fetch(`${API_URL}/appointments/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to update appointment');
  }
  return res.json();
}

export async function deleteAppointment(id) {
  const res = await fetch(`${API_URL}/appointments/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to delete appointment');
  }
  return res.json();
}

export async function startAppointmentMeeting(id, durationMinutes = 60) {
  const res = await fetch(`${API_URL}/appointments/${id}/start-meeting`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ durationMinutes }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to start meeting');
  }
  return res.json();
}

export async function extendAppointmentMeeting(id, additionalMinutes = 15, reason = '') {
  const res = await fetch(`${API_URL}/appointments/${id}/extend-meeting`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ additionalMinutes, reason }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to extend meeting');
  }
  return res.json();
}

export async function snoozeAppointmentMeeting(id, snoozeMinutes = 5) {
  const res = await fetch(`${API_URL}/appointments/${id}/snooze-meeting`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ snoozeMinutes }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to snooze meeting');
  }
  return res.json();
}

export async function cancelAppointmentBooking(id) {
  const res = await fetch(`${API_URL}/appointments/${id}/cancel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to cancel appointment');
  }
  return res.json();
}

export async function endAppointmentMeeting(id, outcome = '', notes = '') {
  const res = await fetch(`${API_URL}/appointments/${id}/end-meeting`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ outcome, notes }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to end meeting');
  }
  return res.json();
}

export async function updateAppointmentStatus(id, status) {
  const res = await fetch(`${API_URL}/appointments/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to update status');
  }
  return res.json();
}

export async function getAppointmentSuppliers() {
  try {
    const res = await fetch(`${API_URL}/appointments/suppliers`);
    if (!res.ok) return { success: true, suppliers: [] };
    return res.json();
  } catch {
    return { success: true, suppliers: [] };
  }
}

// ============================================================================
// FRAGRANCE INTELLIGENCE API (Confidential Admin / AR Layer)
// ============================================================================

async function authIntelFetch(path, options = {}) {
  const { token } = getStoredAuthSession();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${API_URL}/fragrance-intelligence${path}`, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    err.existing = data.existing;
    err.similarMatches = data.similarMatches;
    err.usageCount = data.usageCount;
    throw err;
  }
  return data;
}

export async function getFragranceIntelligenceSummary() {
  return authIntelFetch('/summary');
}

export async function getFragranceIntelligenceList(params = {}) {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.sourceType && params.sourceType !== 'All') qs.set('sourceType', params.sourceType);
  if (params.usageFilter) qs.set('usageFilter', params.usageFilter);
  if (params.productType && params.productType !== 'All') qs.set('productType', params.productType);
  if (params.includeArchived) qs.set('includeArchived', String(params.includeArchived));
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  const qStr = qs.toString();
  return authIntelFetch(qStr ? `?${qStr}` : '');
}

export async function getFragranceIntelligenceSuggestions(query = '') {
  try {
    return await authIntelFetch(`/suggestions?q=${encodeURIComponent(query)}`);
  } catch {
    return null;
  }
}

export async function checkFragranceDuplicate(displayName, excludeId = null) {
  return authIntelFetch('/check-duplicate', {
    method: 'POST',
    body: JSON.stringify({ displayName, excludeId }),
  });
}

export async function getFragranceIntelligenceDetail(id) {
  return authIntelFetch(`/${encodeURIComponent(id)}`);
}

export async function createFragranceIntelligence(payload) {
  return authIntelFetch('', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateFragranceIntelligence(id, payload) {
  return authIntelFetch(`/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function toggleArchiveFragranceIntelligence(id, isArchived) {
  return authIntelFetch(`/${encodeURIComponent(id)}/archive`, {
    method: 'PATCH',
    body: JSON.stringify({ isArchived }),
  });
}

export async function deleteFragranceIntelligence(id, { archive = false, force = false } = {}) {
  const qs = new URLSearchParams();
  if (archive) qs.set('archive', 'true');
  if (force) qs.set('force', 'true');
  const qStr = qs.toString();
  return authIntelFetch(`/${encodeURIComponent(id)}${qStr ? `?${qStr}` : ''}`, {
    method: 'DELETE',
  });
}

export async function addFragranceIntelligenceUsage(id, payload) {
  return authIntelFetch(`/${encodeURIComponent(id)}/usage`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function removeFragranceIntelligenceUsage(id, usageId) {
  return authIntelFetch(`/${encodeURIComponent(id)}/usage/${encodeURIComponent(usageId)}`, {
    method: 'DELETE',
  });
}


