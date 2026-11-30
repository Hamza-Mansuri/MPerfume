import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Sparkles,
  Search,
  Check,
  Plus,
  X,
  Layers,
  ArrowRight,
  Flame,
  Globe,
  Store,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  Star,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { demoProducts } from '../../data/products.js';
import { globalFragrances } from '../../data/globalFragrances.js';
import { getPerfumes } from '../../lib/api.js';
import {
  extractPerfumeAccords,
  extractPerfumeNotes,
  mapPerfumeToInspirationPayload,
} from '../../utils/fragranceAdoption.js';

function buildPaginationPages(currentPage, totalPages) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  if (currentPage <= 3) {
    return [1, 2, 3, 4, '...', totalPages];
  }
  if (currentPage >= totalPages - 2) {
    return [1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
}

const QUICK_TOP_PRESETS = [
  'Bergamot',
  'Rose',
  'Lemon',
  'Pink Pepper',
  'Grapefruit',
  'Lavender',
  'Mint',
  'Saffron',
];

const QUICK_HEART_PRESETS = [
  'Jasmine',
  'Bulgarian Rose',
  'Cardamom',
  'Nutmeg',
  'Lavender',
  'Cinnamon',
  'Geranium',
  'Iris',
];

const QUICK_BASE_PRESETS = [
  'Oud (Agarwood)',
  'White Musk',
  'Amber',
  'Sandalwood',
  'Vanilla',
  'Patchouli',
  'Cedarwood',
  'Leather',
];

export default function IntelligentScentMatcher({
  onAdoptInspiration,
  onApplyUsedInProduct,
  currentUsedInProduct = '',
  currentInspiration = '',
}) {
  // Pyramid Notes State
  const [topNotes, setTopNotes] = useState(['Bergamot', 'Rose']);
  const [heartNotes, setHeartNotes] = useState(['Jasmine', 'Cardamom']);
  const [baseNotes, setBaseNotes] = useState(['Oud (Agarwood)', 'White Musk', 'Amber']);

  // Tag inputs
  const [newTopNote, setNewTopNote] = useState('');
  const [newHeartNote, setNewHeartNote] = useState('');
  const [newBaseNote, setNewBaseNote] = useState('');

  // Active view tab: 'store' | 'global' | 'fragrantica'
  const [activeTab, setActiveTab] = useState('store');

  // Unified search bar state across all three tabs
  const [searchQuery, setSearchQuery] = useState('');

  // Fragrantica MongoDB archive pagination state (server-side, 24 per page)
  const [fragranticaPage, setFragranticaPage] = useState(1);
  const [fragranticaPerfumes, setFragranticaPerfumes] = useState([]);
  const [fragranticaPagination, setFragranticaPagination] = useState({
    page: 1,
    limit: 24,
    total: 74548,
    totalPages: 3107,
    hasNextPage: true,
    hasPrevPage: false,
  });
  const [fragranticaLoading, setFragranticaLoading] = useState(false);
  const [fragranticaError, setFragranticaError] = useState('');
  const [fragranticaHasLoaded, setFragranticaHasLoaded] = useState(false);

  const fragranticaTimerRef = useRef(null);
  const fragranticaAbortRef = useRef(null);

  // Load from store catalog preset dropdown
  const [selectedCatalogProduct, setSelectedCatalogProduct] = useState('');

  // Notification feedback
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const triggerFeedback = (msg) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(''), 3000);
  };

  // Add note helpers
  const addNote = (setter, val, currentList) => {
    const trimmed = val.trim();
    if (!trimmed) return;
    if (!currentList.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
      setter([...currentList, trimmed]);
    }
  };

  const removeNote = (setter, noteToRemove, currentList) => {
    setter(currentList.filter((n) => n !== noteToRemove));
  };

  // Preset chip toggle
  const togglePreset = (note, list, setter) => {
    if (list.some((n) => n.toLowerCase() === note.toLowerCase())) {
      removeNote(setter, note, list);
    } else {
      addNote(setter, note, list);
    }
  };

  // Sync with left form's "Used In Product" or catalog preset
  const handleLoadStoreProduct = (prodName) => {
    if (!prodName) return;
    const found = demoProducts.find(
      (p) =>
        p.name.toLowerCase().includes(prodName.toLowerCase()) ||
        prodName.toLowerCase().includes(p.name.toLowerCase())
    );
    if (found) {
      const all = found.notes || [];
      setTopNotes(all.slice(0, Math.ceil(all.length / 3)));
      setHeartNotes(all.slice(Math.ceil(all.length / 3), Math.ceil((all.length * 2) / 3)));
      setBaseNotes(all.slice(Math.ceil((all.length * 2) / 3)));
      triggerFeedback(`Loaded notes from ${found.name} (${found.type})!`);
    } else {
      triggerFeedback(`Could not find "${prodName}" in catalog.`);
    }
  };

  // Calculate matching scores
  const allUserNotes = useMemo(() => {
    return [...topNotes, ...heartNotes, ...baseNotes].map((n) => n.toLowerCase().trim());
  }, [topNotes, heartNotes, baseNotes]);

  // Match in-store Motiwala products
  const storeMatches = useMemo(() => {
    if (!allUserNotes.length) return [];

    const scored = demoProducts.map((p) => {
      const pNotes = (p.notes || []).map((n) => n.toLowerCase().trim());
      const matchedNotes = [];

      allUserNotes.forEach((un) => {
        pNotes.forEach((pn) => {
          if (pn.includes(un) || un.includes(pn)) {
            if (!matchedNotes.includes(pn)) matchedNotes.push(pn);
          }
        });
      });

      // Calculate score percentage
      const matchRatio = (matchedNotes.length * 2) / (allUserNotes.length + pNotes.length);
      const score = Math.min(98, Math.round(matchRatio * 75 + matchedNotes.length * 10 + 20));

      return {
        product: p,
        score,
        matchedCount: matchedNotes.length,
        matchedNotes,
      };
    });

    return scored
      .filter((m) => m.matchedCount > 0 || m.score >= 50)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  }, [allUserNotes]);

  // Match global benchmark iconic perfumes
  const globalMatches = useMemo(() => {
    if (!allUserNotes.length) return [];

    const scored = globalFragrances.map((gf) => {
      const gNotes = [
        ...gf.topNotes,
        ...gf.heartNotes,
        ...gf.baseNotes,
      ].map((n) => n.toLowerCase().trim());

      const matchedNotes = [];

      allUserNotes.forEach((un) => {
        gNotes.forEach((gn) => {
          if (gn.includes(un) || un.includes(gn)) {
            if (!matchedNotes.includes(gn)) matchedNotes.push(gn);
          }
        });
      });

      const matchRatio = (matchedNotes.length * 2) / (allUserNotes.length + gNotes.length);
      const score = Math.min(99, Math.round(matchRatio * 70 + matchedNotes.length * 12 + 25));

      return {
        fragrance: gf,
        score,
        matchedCount: matchedNotes.length,
        matchedNotes,
      };
    });

    return scored
      .filter((m) => m.matchedCount > 0 || m.score >= 55)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  }, [allUserNotes]);

  // Unified Search across Tab 1 (Motiwala In-Store) and Tab 2 (Global Benchmarks)
  const displayedStoreMatches = useMemo(() => {
    const clean = searchQuery.trim().toLowerCase();
    if (!clean) return storeMatches;
    const tokens = clean.split(/\s+/).filter(Boolean);

    return demoProducts
      .map((p) => {
        const haystack = [p.name, p.type, p.family, ...(p.notes || [])].join(' ').toLowerCase();
        const hits = tokens.filter((t) => haystack.includes(t)).length;
        if (hits !== tokens.length) return null;
        const baseMatch = storeMatches.find((m) => m.product.id === p.id);
        return {
          product: p,
          score: baseMatch ? baseMatch.score : 85,
          matchedNotes: baseMatch ? baseMatch.matchedNotes : (p.notes || []).slice(0, 4),
        };
      })
      .filter(Boolean);
  }, [searchQuery, storeMatches]);

  const displayedGlobalMatches = useMemo(() => {
    const clean = searchQuery.trim().toLowerCase();
    if (!clean) return globalMatches;
    const tokens = clean.split(/\s+/).filter(Boolean);

    return globalFragrances
      .map((gf) => {
        const haystack = [
          gf.name,
          gf.house,
          gf.vibe,
          gf.family,
          ...(gf.topNotes || []),
          ...(gf.heartNotes || []),
          ...(gf.baseNotes || []),
        ]
          .join(' ')
          .toLowerCase();
        const hits = tokens.filter((t) => haystack.includes(t)).length;
        if (hits !== tokens.length) return null;
        const baseMatch = globalMatches.find((m) => m.fragrance.id === gf.id);
        return {
          fragrance: gf,
          score: baseMatch ? baseMatch.score : 88,
          matchedNotes: baseMatch
            ? baseMatch.matchedNotes
            : [...(gf.topNotes || []).slice(0, 2), ...(gf.heartNotes || []).slice(0, 2)],
        };
      })
      .filter(Boolean);
  }, [searchQuery, globalMatches]);

  // Server-side Fragrantica search & pagination loader (with AbortController cancellation)
  const fetchFragranticaPerfumes = useCallback(async (queryText, targetPage) => {
    if (fragranticaAbortRef.current) {
      fragranticaAbortRef.current.abort();
      fragranticaAbortRef.current = null;
    }
    const controller = new AbortController();
    fragranticaAbortRef.current = controller;

    const trimmed = String(queryText || '').trim();
    setFragranticaLoading(true);
    setFragranticaError('');

    try {
      const res = await getPerfumes(
        {
          q: trimmed || undefined,
          page: targetPage,
          limit: 24,
          sort: trimmed ? 'relevance' : 'popular',
        },
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;

      if (res && res.success) {
        const nextPagination = res.pagination || {
          page: targetPage,
          limit: 24,
          total: 0,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: targetPage > 1,
        };
        setFragranticaPerfumes(res.perfumes || []);
        setFragranticaPagination(nextPagination);
        setFragranticaHasLoaded(true);
      } else {
        throw new Error(res?.message || 'Unable to load Fragrantica perfumes');
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      console.error('Fragrantica search error:', err);
      setFragranticaError('Unable to load Fragrantica archive. Please try again.');
    } finally {
      if (fragranticaAbortRef.current === controller) {
        fragranticaAbortRef.current = null;
        setFragranticaLoading(false);
      }
    }
  }, []);

  // Cleanup active timers & in-flight fetches on unmount
  useEffect(() => {
    return () => {
      if (fragranticaTimerRef.current) clearTimeout(fragranticaTimerRef.current);
      if (fragranticaAbortRef.current) fragranticaAbortRef.current.abort();
    };
  }, []);

  // Trigger immediate server fetch when switching into the Fragrantica tab
  useEffect(() => {
    if (activeTab === 'fragrantica') {
      if (fragranticaTimerRef.current) {
        clearTimeout(fragranticaTimerRef.current);
        fragranticaTimerRef.current = null;
      }
      fetchFragranticaPerfumes(searchQuery, fragranticaPage);
    }
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUnifiedSearchChange = (val) => {
    setSearchQuery(val);
    setFragranticaPage(1);

    if (activeTab === 'fragrantica') {
      if (fragranticaTimerRef.current) clearTimeout(fragranticaTimerRef.current);
      fragranticaTimerRef.current = setTimeout(() => {
        fragranticaTimerRef.current = null;
        fetchFragranticaPerfumes(val, 1);
      }, 380);
    }
  };

  const handleClearUnifiedSearch = () => {
    setSearchQuery('');
    setFragranticaPage(1);
    if (fragranticaTimerRef.current) {
      clearTimeout(fragranticaTimerRef.current);
      fragranticaTimerRef.current = null;
    }
    if (activeTab === 'fragrantica') {
      fetchFragranticaPerfumes('', 1);
    }
  };

  const handleFragranticaPageChange = (nextPage) => {
    const totalPages = Math.max(1, fragranticaPagination?.totalPages || 1);
    const bounded = Math.min(Math.max(1, Number(nextPage) || 1), totalPages);
    setFragranticaPage(bounded);
    if (fragranticaTimerRef.current) {
      clearTimeout(fragranticaTimerRef.current);
      fragranticaTimerRef.current = null;
    }
    fetchFragranticaPerfumes(searchQuery, bounded);
  };

  const searchPlaceholder =
    activeTab === 'store'
      ? 'Search Motiwala fragrances...'
      : activeTab === 'global'
        ? 'Search benchmark fragrances...'
        : 'Search 74,548 perfumes...';

  // Dynamic Olfactory Accord Profile Breakdown
  const accordBreakdown = useMemo(() => {
    let fresh = 0, floral = 0, woody = 0, amber = 0, spicy = 0;
    allUserNotes.forEach((note) => {
      const n = note.toLowerCase();
      if (/bergamot|lemon|grapefruit|mint|citrus|orange|lime/.test(n)) fresh += 2;
      else if (/rose|jasmine|lavender|iris|geranium|floral|violet/.test(n)) floral += 2;
      else if (/oud|sandalwood|cedarwood|patchouli|wood|vetiver|birch/.test(n)) woody += 2;
      else if (/amber|vanilla|musk|leather|tonka|ambergris/.test(n)) amber += 2;
      else if (/cardamom|nutmeg|cinnamon|saffron|pepper|clove|spice/.test(n)) spicy += 2;
      else fresh += 1;
    });
    const sum = fresh + floral + woody + amber + spicy || 1;
    return {
      fresh: Math.round((fresh / sum) * 100),
      floral: Math.round((floral / sum) * 100),
      woody: Math.round((woody / sum) * 100),
      amber: Math.round((amber / sum) * 100),
      spicy: Math.round((spicy / sum) * 100),
    };
  }, [allUserNotes]);

  return (
    <div className="ar-matching-panel">
      {/* Header Banner */}
      <div className="ar-matching-banner">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <span className="ar-matching-badge">
            <Sparkles size={12} />
            <span>AI Olfactory Intelligence</span>
          </span>
          {feedbackMsg && (
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                color: '#bbf447',
                background: 'rgba(153, 194, 41, 0.25)',
                padding: '3px 9px',
                borderRadius: 999,
                border: '1px solid #99c229',
              }}
            >
              {feedbackMsg}
            </span>
          )}
        </div>
        <h3 style={{ margin: '6px 0 4px', fontSize: 18, color: '#ffffff', fontWeight: 800 }}>
          Intelligent Scent Matching
        </h3>
        <p style={{ margin: 0, fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5 }}>
          Input the fragrance pyramid notes to instantly match formulation equivalents in Motiwala's store catalog and international iconic benchmarks.
        </p>
      </div>

      {/* Sync with "Used In Product" Quick Action */}
      {currentUsedInProduct && (
        <div
          style={{
            background: 'rgba(153, 194, 41, 0.08)',
            border: '1px dashed #99c229',
            borderRadius: 10,
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <small style={{ color: '#64748b', fontSize: 11, display: 'block', fontWeight: 600 }}>
              DETECTED IN FORM:
            </small>
            <strong style={{ fontSize: 13, color: '#0f172a' }}>{currentUsedInProduct}</strong>
          </div>
          <button
            type="button"
            className="ar-btn-primary"
            style={{ padding: '6px 12px', fontSize: 12 }}
            onClick={() => handleLoadStoreProduct(currentUsedInProduct)}
            title="Load this product's formulation pyramid into AI Matcher"
          >
            <Sparkles size={13} />
            <span>Sync with AI Scent</span>
          </button>
        </div>
      )}

      {/* INTERACTIVE FRAGRANCE PYRAMID EDITOR */}
      <div
        style={{
          background: '#f8fafc',
          border: '1px solid var(--ar-border)',
          borderRadius: 12,
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <strong style={{ fontSize: 13, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Layers size={15} style={{ color: 'var(--ar-green)' }} />
            <span>Fragrance Note Pyramid</span>
          </strong>
          <span style={{ fontSize: 11, color: '#64748b' }}>
            {allUserNotes.length} notes active
          </span>
        </div>

        {/* 1. TOP NOTES (Head Notes) */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#d97706', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              ▲ Top Notes (First 15m)
            </span>
            <small style={{ fontSize: 11, color: '#94a3b8' }}>Citrus, light florals, herbal sparkle</small>
          </div>

          {/* Quick presets */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
            {QUICK_TOP_PRESETS.map((p) => {
              const active = topNotes.some((n) => n.toLowerCase() === p.toLowerCase());
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => togglePreset(p, topNotes, setTopNotes)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: active ? '1px solid #d97706' : '1px solid #e2e8f0',
                    background: active ? '#fef3c7' : '#f8fafc',
                    color: active ? '#92400e' : '#475569',
                    transition: 'all 0.12s ease',
                  }}
                >
                  {active ? '✓ ' : '+ '}
                  {p}
                </button>
              );
            })}
          </div>

          {/* Tag Pill List */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
            {topNotes.map((n) => (
              <span
                key={n}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: '#fef3c7',
                  color: '#92400e',
                  fontSize: 11.5,
                  fontWeight: 700,
                }}
              >
                {n}
                <X
                  size={12}
                  style={{ cursor: 'pointer' }}
                  onClick={() => removeNote(setTopNotes, n, topNotes)}
                />
              </span>
            ))}
            <input
              type="text"
              placeholder="+ add top note..."
              value={newTopNote}
              onChange={(e) => setNewTopNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addNote(setTopNotes, newTopNote, topNotes);
                  setNewTopNote('');
                }
              }}
              style={{
                border: 'none',
                outline: 'none',
                background: 'transparent',
                fontSize: 11.5,
                color: '#111827',
                padding: '3px 6px',
                minWidth: 100,
              }}
            />
          </div>
        </div>

        {/* 2. HEART / MIDDLE NOTES */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              ◆ Heart / Middle Notes (2–4h)
            </span>
            <small style={{ fontSize: 11, color: '#94a3b8' }}>Floral core, warm spices, aromatics</small>
          </div>

          {/* Quick presets */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
            {QUICK_HEART_PRESETS.map((p) => {
              const active = heartNotes.some((n) => n.toLowerCase() === p.toLowerCase());
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => togglePreset(p, heartNotes, setHeartNotes)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: active ? '1px solid #0284c7' : '1px solid #e2e8f0',
                    background: active ? '#e0f2fe' : '#f8fafc',
                    color: active ? '#0369a1' : '#475569',
                    transition: 'all 0.12s ease',
                  }}
                >
                  {active ? '✓ ' : '+ '}
                  {p}
                </button>
              );
            })}
          </div>

          {/* Tag Pill List */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
            {heartNotes.map((n) => (
              <span
                key={n}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: '#e0f2fe',
                  color: '#0369a1',
                  fontSize: 11.5,
                  fontWeight: 700,
                }}
              >
                {n}
                <X
                  size={12}
                  style={{ cursor: 'pointer' }}
                  onClick={() => removeNote(setHeartNotes, n, heartNotes)}
                />
              </span>
            ))}
            <input
              type="text"
              placeholder="+ add heart note..."
              value={newHeartNote}
              onChange={(e) => setNewHeartNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addNote(setHeartNotes, newHeartNote, heartNotes);
                  setNewHeartNote('');
                }
              }}
              style={{
                border: 'none',
                outline: 'none',
                background: 'transparent',
                fontSize: 11.5,
                color: '#111827',
                padding: '3px 6px',
                minWidth: 110,
              }}
            />
          </div>
        </div>

        {/* 3. BASE NOTES */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              ▼ Base Notes (6–12h+ Drydown)
            </span>
            <small style={{ fontSize: 11, color: '#94a3b8' }}>Oud, amber, musk, woody fixatives</small>
          </div>

          {/* Quick presets */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
            {QUICK_BASE_PRESETS.map((p) => {
              const active = baseNotes.some((n) => n.toLowerCase() === p.toLowerCase());
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => togglePreset(p, baseNotes, setBaseNotes)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: active ? '1px solid #16a34a' : '1px solid #e2e8f0',
                    background: active ? '#dcfce7' : '#f8fafc',
                    color: active ? '#15803d' : '#475569',
                    transition: 'all 0.12s ease',
                  }}
                >
                  {active ? '✓ ' : '+ '}
                  {p}
                </button>
              );
            })}
          </div>

          {/* Tag Pill List */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
            {baseNotes.map((n) => (
              <span
                key={n}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: '#dcfce7',
                  color: '#15803d',
                  fontSize: 11.5,
                  fontWeight: 700,
                }}
              >
                {n}
                <X
                  size={12}
                  style={{ cursor: 'pointer' }}
                  onClick={() => removeNote(setBaseNotes, n, baseNotes)}
                />
              </span>
            ))}
            <input
              type="text"
              placeholder="+ add base note..."
              value={newBaseNote}
              onChange={(e) => setNewBaseNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addNote(setBaseNotes, newBaseNote, baseNotes);
                  setNewBaseNote('');
                }
              }}
              style={{
                border: 'none',
                outline: 'none',
                background: 'transparent',
                fontSize: 11.5,
                color: '#111827',
                padding: '3px 6px',
                minWidth: 100,
              }}
            />
          </div>
        </div>
      </div>

      {/* LIVE OLFACTORY ACCORD COMPOSITION */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid var(--ar-border)',
          borderRadius: 12,
          padding: '12px 14px',
          boxShadow: 'var(--ar-shadow)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--ar-text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={13} style={{ color: 'var(--ar-gold)' }} />
            <span>Accord Harmony Profile</span>
          </span>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--ar-green-dark)', background: 'var(--ar-green-light)', padding: '2px 8px', borderRadius: 999 }}>
            Balanced Sillage
          </span>
        </div>

        {/* Multi-segment progress bar */}
        <div style={{ height: 8, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden', display: 'flex' }}>
          <div style={{ width: `${accordBreakdown.fresh}%`, background: '#10b981', transition: 'width 0.3s ease' }} title={`Fresh: ${accordBreakdown.fresh}%`} />
          <div style={{ width: `${accordBreakdown.floral}%`, background: '#ec4899', transition: 'width 0.3s ease' }} title={`Floral: ${accordBreakdown.floral}%`} />
          <div style={{ width: `${accordBreakdown.woody}%`, background: '#854d0e', transition: 'width 0.3s ease' }} title={`Woody: ${accordBreakdown.woody}%`} />
          <div style={{ width: `${accordBreakdown.amber}%`, background: '#d97706', transition: 'width 0.3s ease' }} title={`Amber: ${accordBreakdown.amber}%`} />
          <div style={{ width: `${accordBreakdown.spicy}%`, background: '#ef4444', transition: 'width 0.3s ease' }} title={`Spicy: ${accordBreakdown.spicy}%`} />
        </div>

        {/* Accord percentages legend */}
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginTop: 8, fontSize: 11 }}>
          <span style={{ color: '#059669', fontWeight: 600 }}>🌿 Fresh {accordBreakdown.fresh}%</span>
          <span style={{ color: '#db2777', fontWeight: 600 }}>🌸 Floral {accordBreakdown.floral}%</span>
          <span style={{ color: '#78350f', fontWeight: 600 }}>🪵 Woody {accordBreakdown.woody}%</span>
          <span style={{ color: '#b45309', fontWeight: 600 }}>✨ Amber {accordBreakdown.amber}%</span>
          <span style={{ color: '#dc2626', fontWeight: 600 }}>🌶️ Spicy {accordBreakdown.spicy}%</span>
        </div>
      </div>

      {/* THREE-SOURCE MATCH RESULTS TABS (Motiwala In-Store | Global Benchmarks | Fragrantica) */}
      <div>
        <div
          role="tablist"
          aria-label="Fragrance recommendation sources"
          style={{
            display: 'flex',
            borderRadius: 10,
            background: '#f1f5f9',
            padding: 4,
            marginBottom: 10,
            gap: 4,
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'store'}
            onClick={() => setActiveTab('store')}
            style={{
              flex: '1 0 auto',
              padding: '7px 8px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              fontSize: 11.5,
              fontWeight: activeTab === 'store' ? 700 : 600,
              background: activeTab === 'store' ? '#ffffff' : 'transparent',
              color: activeTab === 'store' ? '#0f172a' : '#64748b',
              boxShadow: activeTab === 'store' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
            }}
          >
            <Store size={14} style={{ color: activeTab === 'store' ? 'var(--ar-green)' : 'inherit' }} />
            <span>Motiwala In-Store ({displayedStoreMatches.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'global'}
            onClick={() => setActiveTab('global')}
            style={{
              flex: '1 0 auto',
              padding: '7px 8px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              fontSize: 11.5,
              fontWeight: activeTab === 'global' ? 700 : 600,
              background: activeTab === 'global' ? '#ffffff' : 'transparent',
              color: activeTab === 'global' ? '#0f172a' : '#64748b',
              boxShadow: activeTab === 'global' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
            }}
          >
            <Globe size={14} style={{ color: activeTab === 'global' ? '#0284c7' : 'inherit' }} />
            <span>Global Benchmarks ({displayedGlobalMatches.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'fragrantica'}
            onClick={() => setActiveTab('fragrantica')}
            style={{
              flex: '1 0 auto',
              padding: '7px 8px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              fontSize: 11.5,
              fontWeight: activeTab === 'fragrantica' ? 700 : 600,
              background: activeTab === 'fragrantica' ? '#ffffff' : 'transparent',
              color: activeTab === 'fragrantica' ? '#0f172a' : '#64748b',
              boxShadow: activeTab === 'fragrantica' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
            }}
          >
            <Database size={14} style={{ color: activeTab === 'fragrantica' ? 'var(--ar-green)' : 'inherit' }} />
            <span>
              Fragrantica (
              {fragranticaHasLoaded && !searchQuery.trim()
                ? (fragranticaPagination.total || 74548).toLocaleString()
                : fragranticaHasLoaded
                  ? (fragranticaPagination.total || 0).toLocaleString()
                  : '74,548'}
              )
            </span>
          </button>
        </div>

        {/* UNIFIED PERSISTENT SEARCH BAR ACROSS ALL THREE TABS */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: 9,
            padding: '0 10px',
            marginBottom: 12,
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          <Search size={15} style={{ color: '#64748b', flexShrink: 0 }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleUnifiedSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            style={{
              flex: 1,
              minWidth: 0,
              border: 'none',
              outline: 'none',
              padding: '8px 2px',
              fontSize: 12.5,
              color: '#0f172a',
              background: 'transparent',
            }}
          />
          {Boolean(searchQuery) && (
            <button
              type="button"
              onClick={handleClearUnifiedSearch}
              aria-label="Clear search"
              title="Clear search"
              style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                border: 'none',
                background: '#f1f5f9',
                color: '#475569',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* TAB 1: IN-STORE MOTIWALA MATCHES */}
        {activeTab === 'store' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {displayedStoreMatches.length === 0 ? (
              <div style={{ padding: '26px 15px', textAlign: 'center', color: '#64748b', fontSize: 13, background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 10 }}>
                <p style={{ margin: '0 0 4px', fontWeight: 700, color: '#334155' }}>No fragrances found</p>
                <small>
                  {searchQuery.trim()
                    ? 'Try another perfume name, brand, note or accord.'
                    : 'Try selecting notes like Oud, Rose, Amber, Bergamot, or Musk.'}
                </small>
              </div>
            ) : (
              displayedStoreMatches.map(({ product, score, matchedNotes }) => (
                <div
                  key={product.id}
                  style={{
                    background: '#ffffff',
                    border: '1px solid var(--ar-border)',
                    borderRadius: 10,
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    transition: 'transform 0.15s ease, border-color 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 200px', minWidth: 0 }}>
                    <img
                      src={product.image}
                      alt={product.name}
                      style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 13.5, color: '#0f172a' }}>{product.name}</strong>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: 999,
                            background: product.type === 'Attar' ? '#fef3c7' : '#e0f2fe',
                            color: product.type === 'Attar' ? '#92400e' : '#0369a1',
                          }}
                        >
                          {product.type}
                        </span>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 800,
                            padding: '1px 7px',
                            borderRadius: 999,
                            background: 'rgba(153, 194, 41, 0.16)',
                            color: '#365314',
                            border: '1px solid rgba(153, 194, 41, 0.3)',
                          }}
                        >
                          {score}% Match
                        </span>
                      </div>
                      <p style={{ margin: '3px 0 0', fontSize: 11.5, color: '#64748b' }}>
                        Matched: <strong style={{ color: '#15803d' }}>{matchedNotes.join(', ')}</strong> · ₹{product.price}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="ar-btn-secondary"
                    style={{
                      padding: '6px 10px',
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: '#273c09',
                      borderColor: '#99c229',
                      background: 'rgba(153, 194, 41, 0.1)',
                      flexShrink: 0,
                    }}
                    onClick={() => {
                      if (onApplyUsedInProduct) {
                        onApplyUsedInProduct({
                          name: `${product.name} (${product.type})`,
                          productName: product.name,
                          type: product.type,
                          family: product.family,
                          notes: product.notes || [],
                          price: product.price,
                        });
                        triggerFeedback(`Applied "${product.name}" to form!`);
                      }
                    }}
                    title="Insert this product into 'Used In Which Product' field on the left"
                  >
                    <span>Use in Form</span>
                    <ArrowRight size={12} />
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 2: GLOBAL INTERNET BENCHMARK EQUIVALENTS */}
        {activeTab === 'global' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {displayedGlobalMatches.length === 0 ? (
              <div style={{ padding: '26px 15px', textAlign: 'center', color: '#64748b', fontSize: 13, background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 10 }}>
                <p style={{ margin: '0 0 4px', fontWeight: 700, color: '#334155' }}>No fragrances found</p>
                <small>
                  {searchQuery.trim()
                    ? 'Try another perfume name, brand, note or accord.'
                    : 'Try selecting notes like Bergamot, Pineapple, Rose, Saffron, or Oud.'}
                </small>
              </div>
            ) : (
              displayedGlobalMatches.map(({ fragrance, score, matchedNotes }) => (
                <div
                  key={fragrance.id}
                  style={{
                    background: '#ffffff',
                    border: '1px solid var(--ar-border)',
                    borderRadius: 10,
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                  }}
                >
                  <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 14, color: '#0f172a' }}>{fragrance.name}</strong>
                      <small style={{ color: '#64748b', fontSize: 12 }}>({fragrance.house})</small>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 800,
                          padding: '1px 7px',
                          borderRadius: 999,
                          background: '#e0f2fe',
                          color: '#0369a1',
                          border: '1px solid #bae6fd',
                        }}
                      >
                        {score}% Benchmark Match
                      </span>
                    </div>

                    <p style={{ margin: '3px 0 2px', fontSize: 11.5, color: '#475569' }}>
                      {fragrance.vibe}
                    </p>

                    <div style={{ fontSize: 11, color: '#64748b' }}>
                      Matched Notes: <strong style={{ color: '#0369a1' }}>{matchedNotes.join(', ')}</strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="ar-btn-primary"
                    style={{
                      padding: '6px 12px',
                      fontSize: 11.5,
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                    onClick={() => {
                      if (onAdoptInspiration) {
                        const inspirationPayload = {
                          name: `${fragrance.name} (${fragrance.house})`,
                          rawName: fragrance.name,
                          house: fragrance.house,
                          topNotes: fragrance.topNotes || [],
                          heartNotes: fragrance.heartNotes || [],
                          baseNotes: fragrance.baseNotes || [],
                          accords: fragrance.family ? fragrance.family.split(/[\s•·+&,]+/).map(s => s.trim()).filter(Boolean) : [],
                          family: fragrance.family || 'French',
                          gender: fragrance.gender || 'Unisex',
                        };
                        onAdoptInspiration(inspirationPayload);
                        triggerFeedback(`Adopted "${fragrance.name}" with Pyramid & Accords!`);
                      }
                    }}
                    title="Insert this perfume and its full Olfactory Pyramid into the form"
                  >
                    <Sparkles size={12} />
                    <span>Adopt Inspiration</span>
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: FRAGRANTICA ARCHIVE (74,548 PERFUMES IN MONGODB) */}
        {activeTab === 'fragrantica' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {fragranticaLoading ? (
              <div
                style={{
                  padding: '28px 15px',
                  textAlign: 'center',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 10,
                  color: '#475569',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <Loader2 size={16} className="ar-spin" style={{ color: 'var(--ar-green)' }} />
                <span>Searching 74,548 fragrances...</span>
              </div>
            ) : fragranticaError ? (
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: 10,
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#991b1b', fontSize: 12.5, fontWeight: 600 }}>
                  <AlertCircle size={15} />
                  <span>{fragranticaError}</span>
                </div>
                <button
                  type="button"
                  className="ar-btn-secondary"
                  onClick={() => fetchFragranticaPerfumes(searchQuery, fragranticaPage)}
                  style={{ padding: '4px 10px', fontSize: 12, fontWeight: 700, borderColor: '#fca5a5', color: '#991b1b', background: '#ffffff' }}
                >
                  Try Again
                </button>
              </div>
            ) : fragranticaPerfumes.length === 0 ? (
              <div
                style={{
                  padding: '28px 15px',
                  textAlign: 'center',
                  color: '#64748b',
                  fontSize: 13,
                  background: '#f8fafc',
                  border: '1px dashed #cbd5e1',
                  borderRadius: 10,
                }}
              >
                <p style={{ margin: '0 0 4px', fontWeight: 700, color: '#334155' }}>No fragrances found</p>
                <small>Try another perfume name, brand, note or accord.</small>
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 6,
                    fontSize: 12,
                    color: '#64748b',
                  }}
                >
                  <span>
                    Showing <strong style={{ color: '#0f172a' }}>{fragranticaPerfumes.length}</strong> of{' '}
                    <strong style={{ color: '#0f172a' }}>
                      {(fragranticaPagination.total || 0).toLocaleString()}
                    </strong>{' '}
                    perfumes
                  </span>
                  {fragranticaPagination.totalPages > 1 && (
                    <span style={{ fontSize: 11.5 }}>
                      Page {fragranticaPagination.page} of {fragranticaPagination.totalPages.toLocaleString()}
                    </span>
                  )}
                </div>

                {fragranticaPerfumes.map((perfume) => {
                  const pId = perfume._id?.toString?.() || perfume._id || perfume.id || perfume.slug;
                  const accordsList = extractPerfumeAccords(perfume);
                  const { topNotes: pTop, heartNotes: pHeart, baseNotes: pBase } = extractPerfumeNotes(perfume);
                  const fragranticaUrl = perfume.urls?.fragrantica || null;

                  return (
                    <div
                      key={pId}
                      style={{
                        background: '#ffffff',
                        border: '1px solid var(--ar-border)',
                        borderRadius: 10,
                        padding: '12px 14px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                        minWidth: 0,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 14, color: '#0f172a', wordBreak: 'break-word' }}>
                              {perfume.name}
                            </strong>
                            {perfume.fragranticaId && (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  padding: '1px 6px',
                                  borderRadius: 999,
                                  background: '#f1f5f9',
                                  color: '#475569',
                                  border: '1px solid #e2e8f0',
                                }}
                              >
                                #{perfume.fragranticaId}
                              </span>
                            )}
                            {perfume.rating?.value ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  padding: '1px 7px',
                                  borderRadius: 999,
                                  background: '#fffbeb',
                                  color: '#b45309',
                                  border: '1px solid #fde68a',
                                }}
                              >
                                <Star size={10} fill="#d97706" color="#d97706" />
                                <span>{perfume.rating.value}</span>
                              </span>
                            ) : null}
                          </div>

                          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2, display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                            <span>{perfume.brand}</span>
                            {perfume.year && <span>· {perfume.year}</span>}
                            {perfume.gender && <span>· {perfume.gender}</span>}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', flexShrink: 0 }}>
                          {fragranticaUrl && (
                            <a
                              href={fragranticaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ar-btn-secondary"
                              style={{
                                padding: '5px 9px',
                                fontSize: 11,
                                fontWeight: 700,
                                color: '#b45309',
                                borderColor: '#fde68a',
                                background: '#fffbeb',
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                            >
                              <span>View on Fragrantica</span>
                              <ExternalLink size={11} />
                            </a>
                          )}

                          <button
                            type="button"
                            className="ar-btn-primary"
                            style={{
                              padding: '6px 12px',
                              fontSize: 11.5,
                              fontWeight: 700,
                            }}
                            onClick={() => {
                              if (onAdoptInspiration) {
                                onAdoptInspiration(mapPerfumeToInspirationPayload(perfume));
                                triggerFeedback(`Adopted "${perfume.name}" with Pyramid & Accords!`);
                              }
                            }}
                            title="Adopt top, heart, base notes & accords into the formulation form"
                          >
                            <Sparkles size={12} />
                            <span>Adopt Inspiration</span>
                          </button>
                        </div>
                      </div>

                      {accordsList.length > 0 && (
                        <div style={{ fontSize: 11.5, color: '#475569', display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                          <strong style={{ color: '#7c3aed', fontSize: 11 }}>Accords:</strong>
                          <span>
                            {accordsList.slice(0, 5).join(' · ')}
                            {accordsList.length > 5 ? ` (+${accordsList.length - 5})` : ''}
                          </span>
                        </div>
                      )}

                      {(pTop.length > 0 || pHeart.length > 0 || pBase.length > 0) && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, color: '#475569' }}>
                          {pTop.length > 0 && (
                            <div>
                              <strong style={{ color: '#d97706' }}>Top:</strong>{' '}
                              {pTop.slice(0, 5).join(' · ')}
                              {pTop.length > 5 ? ` (+${pTop.length - 5})` : ''}
                            </div>
                          )}
                          {pHeart.length > 0 && (
                            <div>
                              <strong style={{ color: '#db2777' }}>Heart:</strong>{' '}
                              {pHeart.slice(0, 5).join(' · ')}
                              {pHeart.length > 5 ? ` (+${pHeart.length - 5})` : ''}
                            </div>
                          )}
                          {pBase.length > 0 && (
                            <div>
                              <strong style={{ color: '#15803d' }}>Base:</strong>{' '}
                              {pBase.slice(0, 5).join(' · ')}
                              {pBase.length > 5 ? ` (+${pBase.length - 5})` : ''}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {fragranticaPagination.totalPages > 1 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 8,
                      paddingTop: 8,
                      borderTop: '1px solid #e2e8f0',
                    }}
                  >
                    <button
                      type="button"
                      className="ar-btn-secondary"
                      disabled={!fragranticaPagination.hasPrevPage || fragranticaPage <= 1}
                      onClick={() => handleFragranticaPageChange(fragranticaPage - 1)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '5px 10px',
                        fontSize: 12,
                        fontWeight: 600,
                        opacity: !fragranticaPagination.hasPrevPage || fragranticaPage <= 1 ? 0.5 : 1,
                      }}
                    >
                      <ChevronLeft size={14} />
                      <span>Previous</span>
                    </button>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
                      {buildPaginationPages(
                        fragranticaPagination.page || 1,
                        fragranticaPagination.totalPages || 1
                      ).map((pNum, pIdx) =>
                        pNum === '...' ? (
                          <span key={`el-${pIdx}`} style={{ padding: '0 4px', fontSize: 12, color: '#94a3b8' }}>
                            ...
                          </span>
                        ) : (
                          <button
                            key={pNum}
                            type="button"
                            onClick={() => handleFragranticaPageChange(pNum)}
                            style={{
                              minWidth: 28,
                              height: 28,
                              padding: '0 7px',
                              borderRadius: 6,
                              fontSize: 12,
                              fontWeight: pNum === fragranticaPagination.page ? 700 : 600,
                              border:
                                pNum === fragranticaPagination.page
                                  ? '1px solid var(--ar-green, #99C229)'
                                  : '1px solid #cbd5e1',
                              background:
                                pNum === fragranticaPagination.page
                                  ? 'var(--ar-green, #99C229)'
                                  : '#ffffff',
                              color: pNum === fragranticaPagination.page ? '#ffffff' : '#334155',
                              cursor: 'pointer',
                            }}
                          >
                            {pNum}
                          </button>
                        )
                      )}
                    </div>

                    <button
                      type="button"
                      className="ar-btn-secondary"
                      disabled={!fragranticaPagination.hasNextPage}
                      onClick={() => handleFragranticaPageChange(fragranticaPage + 1)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '5px 10px',
                        fontSize: 12,
                        fontWeight: 600,
                        opacity: !fragranticaPagination.hasNextPage ? 0.5 : 1,
                      }}
                    >
                      <span>Next</span>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

