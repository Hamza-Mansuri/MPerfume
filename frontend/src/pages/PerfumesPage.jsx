import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Sparkles, Compass, AlertCircle, RefreshCw } from 'lucide-react';
import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import PerfumeCard from '../components/perfumes/PerfumeCard.jsx';
import PerfumeFilters from '../components/perfumes/PerfumeFilters.jsx';
import PerfumePagination from '../components/perfumes/PerfumePagination.jsx';
import { getPerfumes, getPerfumeFilters } from '../lib/api.js';
import '../styles/perfumes.css';

const ALLOWED_LIMITS = new Set([24, 48, 72]);
const ALLOWED_SORTS = new Set([
  'popular',
  'rating-desc',
  'rating-asc',
  'newest',
  'oldest',
  'name-asc',
  'name-desc',
  'brand-asc'
]);

function parsePageParam(val) {
  const n = parseInt(val, 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

function parseLimitParam(val) {
  const n = parseInt(val, 10);
  return ALLOWED_LIMITS.has(n) ? n : 24;
}

function parseSortParam(val) {
  const normalized = (val || '').trim().toLowerCase();
  return ALLOWED_SORTS.has(normalized) ? normalized : 'popular';
}

export default function PerfumesPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Initialize filters from searchParams or defaults
  const [filters, setFilters] = useState(() => ({
    q: searchParams.get('q') || '',
    brand: searchParams.get('brand') || 'All',
    gender: searchParams.get('gender') || 'All',
    accord: searchParams.get('accord') || 'All',
    minRating: searchParams.get('minRating') || 'All',
    era: searchParams.get('era') || 'All',
    hasImage: searchParams.get('hasImage') === 'true',
    sort: parseSortParam(searchParams.get('sort'))
  }));

  const [page, setPage] = useState(() => parsePageParam(searchParams.get('page')));
  const [limit, setLimit] = useState(() => parseLimitParam(searchParams.get('limit')));

  const [perfumes, setPerfumes] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [facets, setFacets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const resultsRef = useRef(null);
  const activeRequestRef = useRef(null);

  // Load Facets on Mount
  useEffect(() => {
    let alive = true;
    getPerfumeFilters()
      .then((data) => {
        if (alive) setFacets(data);
      })
      .catch((err) => {
        console.warn('Facets loading notice:', err.message);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Fetch Perfumes with AbortController cancellation to avoid duplicate/stale fetches
  const fetchPerfumes = useCallback(async (externalSignal) => {
    if (activeRequestRef.current) {
      activeRequestRef.current.abort();
    }
    const controller = new AbortController();
    activeRequestRef.current = controller;

    const handleExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
        return;
      }
      externalSignal.addEventListener('abort', handleExternalAbort, { once: true });
    }

    setLoading(true);
    setError(null);

    try {
      // Calculate era min/max year
      let minYear = null;
      let maxYear = null;
      if (filters.era === '2020s') { minYear = 2020; maxYear = 2030; }
      else if (filters.era === '2010s') { minYear = 2010; maxYear = 2019; }
      else if (filters.era === '2000s') { minYear = 2000; maxYear = 2009; }
      else if (filters.era === '1990s') { minYear = 1990; maxYear = 1999; }
      else if (filters.era === 'vintage') { maxYear = 1989; }

      const params = {
        page,
        limit,
        q: filters.q || undefined,
        brand: filters.brand !== 'All' ? filters.brand : undefined,
        gender: filters.gender !== 'All' ? filters.gender : undefined,
        accord: filters.accord !== 'All' ? filters.accord : undefined,
        minRating: filters.minRating !== 'All' ? filters.minRating : undefined,
        minYear: minYear || undefined,
        maxYear: maxYear || undefined,
        hasImage: filters.hasImage || undefined,
        sort: filters.sort
      };

      const res = await getPerfumes(params, { signal: controller.signal });
      if (controller.signal.aborted) return;

      if (res && res.success) {
        const nextPagination = res.pagination || { total: 0, totalPages: 1 };
        setPerfumes(res.perfumes || []);
        setPagination(nextPagination);

        if (nextPagination.total > 0 && page > nextPagination.totalPages) {
          setPage(nextPagination.totalPages);
        }
      } else {
        throw new Error(res?.message || 'Failed to retrieve perfumes');
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        return;
      }
      console.error('Perfumes fetch error:', err);
      setError(err.message || 'Unable to load fragrances from archive');
    } finally {
      if (externalSignal) {
        externalSignal.removeEventListener('abort', handleExternalAbort);
      }
      if (activeRequestRef.current === controller) {
        activeRequestRef.current = null;
        setLoading(false);
      }
    }
  }, [page, limit, filters]);

  // Synchronize URL search params (only update when query string actually changes)
  useEffect(() => {
    const params = new URLSearchParams();
    if (filters.q) params.set('q', filters.q);
    if (filters.brand !== 'All') params.set('brand', filters.brand);
    if (filters.gender !== 'All') params.set('gender', filters.gender);
    if (filters.accord !== 'All') params.set('accord', filters.accord);
    if (filters.minRating !== 'All') params.set('minRating', filters.minRating);
    if (filters.era !== 'All') params.set('era', filters.era);
    if (filters.hasImage) params.set('hasImage', 'true');
    if (filters.sort !== 'popular') params.set('sort', filters.sort);
    if (page > 1) params.set('page', String(page));
    if (limit !== 24) params.set('limit', String(limit));

    if (params.toString() !== searchParams.toString()) {
      setSearchParams(params, { replace: true });
    }
  }, [filters, page, limit, searchParams, setSearchParams]);

  // Debounced search / filter trigger with request cancellation on cleanup
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchPerfumes(controller.signal);
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchPerfumes]);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: key === 'sort' ? parseSortParam(value) : value
    }));
    setPage(1); // Reset to page 1 on filter alteration
  };

  const handleClearFilters = () => {
    setFilters({
      q: '',
      brand: 'All',
      gender: 'All',
      accord: 'All',
      minRating: 'All',
      era: 'All',
      hasImage: false,
      sort: 'popular'
    });
    setPage(1);
  };

  const handlePageChange = (newPage) => {
    const requested = parsePageParam(newPage);
    const bounded = pagination.total > 0 && pagination.totalPages > 0
      ? Math.min(requested, pagination.totalPages)
      : requested;
    setPage(bounded);
    if (resultsRef.current) {
      resultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 320, behavior: 'smooth' });
    }
  };

  return (
    <div className="perfumes-page">
      <Header />

      {/* Editorial Luxury Hero Section */}
      <section className="perfumes-hero">
        <div className="shell perfumes-hero-content">
          <div className="perfumes-hero-text">
            <span className="perfumes-badge">
              <Sparkles size={11} />
              <span>Global Olfactory Compendium</span>
            </span>
            <h1>
              The World Fragrance <em>Archive</em>
            </h1>
            <p>
              An encyclopedic repository of over 74,000 historic and contemporary formulations.
              Explore noble accords, olfactory architectures, legendary perfume houses, and master artisan creations.
            </p>
          </div>

          <div className="perfumes-hero-stats">
            <div className="perfumes-count-pill">
              <strong>{pagination.total ? pagination.total.toLocaleString() : '74,548'}</strong>
              <span>Curated Formulations</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Shell */}
      <main className="shell" style={{ flex: 1, paddingBottom: '70px' }}>
        {/* Filter Controls */}
        <PerfumeFilters
          filters={filters}
          facets={facets}
          onFilterChange={handleFilterChange}
          onClearFilters={handleClearFilters}
          totalResults={pagination.total}
        />

        {/* Results Toolbar */}
        <div ref={resultsRef} className="perfumes-toolbar" style={{ scrollMarginTop: '20px' }}>
          <div>
            Showing{' '}
            <strong>
              {pagination.total && perfumes.length ? (page - 1) * limit + 1 : 0}–
              {Math.min((page - 1) * limit + perfumes.length, pagination.total)}
            </strong>{' '}
            of <strong>{pagination.total.toLocaleString()}</strong> fragrances
            {pagination.totalPages > 1 && ` (Page ${page} of ${pagination.totalPages.toLocaleString()})`}
          </div>

          <div className="perfumes-per-page-select">
            <label htmlFor="limit-select">Show per page:</label>
            <select
              id="limit-select"
              value={limit}
              onChange={(e) => {
                setLimit(parseLimitParam(e.target.value));
                setPage(1);
              }}
            >
              <option value="24">24</option>
              <option value="48">48</option>
              <option value="72">72</option>
            </select>
          </div>
        </div>

        {/* Loading State: Skeletons */}
        {loading ? (
          <div className="perfumes-skeleton-grid" aria-busy="true" aria-label="Loading fragrances">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="perfume-skeleton-card">
                <div className="perfume-skeleton-image" />
                <div className="perfume-skeleton-body">
                  <div className="perfume-skeleton-line" style={{ width: '40%' }} />
                  <div className="perfume-skeleton-line" style={{ width: '80%', height: '22px' }} />
                  <div className="perfume-skeleton-line" style={{ width: '60%' }} />
                  <div className="perfume-skeleton-line" style={{ width: '100%', marginTop: 'auto' }} />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          /* Error State */
          <div className="perfumes-state-container">
            <div className="perfumes-state-icon">
              <AlertCircle size={28} />
            </div>
            <h3>Unable to Load Fragrances</h3>
            <p>{error}</p>
            <button
              type="button"
              className="primary-btn"
              onClick={() => fetchPerfumes()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <RefreshCw size={15} />
              <span>Retry Search</span>
            </button>
          </div>
        ) : perfumes.length === 0 ? (
          /* Empty Search State */
          <div className="perfumes-state-container">
            <div className="perfumes-state-icon">
              <Compass size={28} />
            </div>
            <h3>No Fragrances Located</h3>
            <p>
              We could not find any perfumes in the 74,000+ archive matching your current combination of filters.
              Try clearing specific search terms or selecting "All" across your active criteria.
            </p>
            <button type="button" className="primary-btn" onClick={handleClearFilters}>
              Clear All Filters
            </button>
          </div>
        ) : (
          /* Grid of Results */
          <>
            <div className="perfumes-grid">
              {perfumes.map((p) => (
                <PerfumeCard key={p._id || p.slug || p.fragranticaId} perfume={p} />
              ))}
            </div>

            {/* Server-side Pagination */}
            <PerfumePagination
              page={page}
              totalPages={pagination.totalPages}
              onPageChange={handlePageChange}
            />
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
