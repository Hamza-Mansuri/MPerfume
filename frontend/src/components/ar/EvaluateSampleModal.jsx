import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FlaskConical,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Building2,
  X,
  Save,
  ExternalLink,
  Loader2,
  Award,
  Star,
  RotateCcw,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  updateCnoSample,
  getCnoEvaluationMatches,
  getCnoFormulationEvaluationMatches,
  getCnoPreviewMatches,
  getCnoFormulationPreviewMatches,
  searchCnoEvaluationMatches,
  searchCnoPreviewMatches,
  reportBrokenPerfumeImage,
} from '../../lib/api.js';
import { resolvePerfumeImage } from '../../utils/perfumeImage.js';
import PerfumeFlaconPlaceholder from '../perfumes/PerfumeFlaconPlaceholder.jsx';

const BENCHMARK_MATCH_PAGE_SIZE = 5;

const DEFAULT_EXPLORE_PAGINATION = {
  page: 1,
  limit: 24,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPrevPage: false,
};

function getExplorePageNumbers(currentPage, totalPages) {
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

function mergeOrderedTierItems(matched = [], all = [], maxTotal = 6) {
  const seen = new Set();
  const ordered = [];
  for (const item of matched || []) {
    const clean = String(item || '').trim();
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      ordered.push({ label: clean, isMatched: true });
    }
  }
  for (const item of all || []) {
    if (ordered.length >= maxTotal) break;
    const clean = String(item || '').trim();
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      ordered.push({ label: clean, isMatched: false });
    }
  }
  return ordered;
}

function mergeUniqueMatches(existing = [], incoming = []) {
  const seen = new Set(existing.map((m) => String(m?.perfumeId || '')).filter(Boolean));
  const appended = [];
  for (const item of incoming) {
    const id = String(item?.perfumeId || '');
    if (id && seen.has(id)) continue;
    if (id) seen.add(id);
    appended.push(item);
  }
  return [...existing, ...appended];
}

function MatchPerfumeThumb({ match }) {
  const [imageError, setImageError] = useState(false);
  const resolved = resolvePerfumeImage(match);

  useEffect(() => {
    setImageError(false);
  }, [match?.perfumeId, resolved.url]);

  const handleImageError = () => {
    setImageError(true);
    if (resolved.canReportBroken) {
      reportBrokenPerfumeImage(match);
    }
  };

  if (imageError || !resolved.url) {
    return <PerfumeFlaconPlaceholder brand={match?.brand} name={match?.name} variant="thumb" />;
  }

  return (
    <img
      src={resolved.url}
      alt={`${match.brand || ''} ${match.name || ''}`.trim()}
      referrerPolicy={resolved.isLegacyExternal ? 'no-referrer' : undefined}
      style={{
        width: 34,
        height: 34,
        objectFit: 'contain',
        borderRadius: 6,
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        padding: 2,
        flexShrink: 0,
      }}
      onError={handleImageError}
    />
  );
}

function FragranceMatchCard({ match, idx, variant = 'benchmark' }) {
  const isExplore = variant === 'explore';
  const isTopRank = !isExplore && idx === 0;

  const tierConfigs = [
    {
      key: 'accords',
      label: 'Accords:',
      labelColor: '#7c3aed',
      matchedBg: '#f5f3ff',
      matchedBorder: '#ddd6fe',
      items: isExplore
        ? mergeOrderedTierItems(match.matchedAccords, match.accords, 6)
        : (match.matchedAccords || []).map((x) => ({ label: x, isMatched: true })),
    },
    {
      key: 'top',
      label: 'Top:',
      labelColor: '#0369a1',
      matchedBg: '#e0f2fe',
      matchedBorder: '#bae6fd',
      items: isExplore
        ? mergeOrderedTierItems(match.matchedTopNotes, match.topNotes, 6)
        : (match.matchedTopNotes || []).map((x) => ({ label: x, isMatched: true })),
    },
    {
      key: 'heart',
      label: 'Heart:',
      labelColor: '#b45309',
      matchedBg: '#fef3c7',
      matchedBorder: '#fde68a',
      items: isExplore
        ? mergeOrderedTierItems(match.matchedHeartNotes, match.heartNotes, 6)
        : (match.matchedHeartNotes || []).map((x) => ({ label: x, isMatched: true })),
    },
    {
      key: 'base',
      label: 'Base:',
      labelColor: '#15803d',
      matchedBg: '#f0fdf4',
      matchedBorder: '#bbf7d0',
      items: isExplore
        ? mergeOrderedTierItems(match.matchedBaseNotes, match.baseNotes, 6)
        : (match.matchedBaseNotes || []).map((x) => ({ label: x, isMatched: true })),
    },
  ];

  return (
    <div
      style={{
        background: isTopRank ? '#fcfffa' : '#f8fafc',
        border: isTopRank ? '1.5px solid rgba(140, 179, 36, 0.45)' : '1px solid #e2e8f0',
        borderRadius: 10,
        padding: '12px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: '1 1 220px' }}>
          <div
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              background: isTopRank ? 'var(--ar-green, #99C229)' : '#e2e8f0',
              color: isTopRank ? '#ffffff' : '#334155',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: 12.5,
              flexShrink: 0,
            }}
          >
            #{match.rank || idx + 1}
          </div>

          <MatchPerfumeThumb match={match} />

          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 14, color: '#0f172a', wordBreak: 'break-word' }}>{match.name}</strong>
              {isTopRank && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    fontSize: 10.5,
                    fontWeight: 700,
                    background: '#ecfdf5',
                    color: '#047857',
                    border: '1px solid #a7f3d0',
                    borderRadius: 999,
                    padding: '1px 7px',
                  }}
                >
                  <Award size={10} />
                  <span>Top Benchmark Match</span>
                </span>
              )}
              {isExplore && Array.isArray(match.matchedFields) && match.matchedFields.length > 0 && (
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    background: '#eef2ff',
                    color: '#4338ca',
                    border: '1px solid #c7d2fe',
                    borderRadius: 999,
                    padding: '1px 7px',
                    textTransform: 'capitalize',
                  }}
                >
                  Matched in {match.matchedFields.join(' & ')}
                </span>
              )}
            </div>
            <div style={{ fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span>{match.brand}</span>
              {(match.launchYear || match.year) && <span>· {match.launchYear || match.year}</span>}
              {match.gender && <span>· {match.gender}</span>}
              {match.rating && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: '#d97706', fontWeight: 600 }}>
                  <Star size={11} fill="#d97706" />
                  <span>{match.rating}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 12,
              fontWeight: 800,
              background: isTopRank ? '#ecfdf5' : '#f1f5f9',
              color: isTopRank ? '#047857' : '#334155',
              border: `1px solid ${isTopRank ? '#a7f3d0' : '#cbd5e1'}`,
              borderRadius: 999,
              padding: '3px 10px',
            }}
          >
            <span>{match.similarityPercentage || `${Number(match.similarity || 0).toFixed(1)}%`}</span>
            <span style={{ fontSize: 10.5, fontWeight: 600, opacity: 0.85 }}>Match</span>
          </span>

          {match.fragranticaUrl && (
            <a
              href={match.fragranticaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ar-btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 11.5,
                fontWeight: 700,
                padding: '4px 10px',
                color: '#b45309',
                borderColor: '#fde68a',
                background: '#fffbeb',
                textDecoration: 'none',
                borderRadius: 6,
              }}
            >
              <span>View on Fragrantica</span>
              <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>

      {match.explanation && (
        <div style={{ fontSize: 12, color: '#475569', background: '#ffffff', border: '1px solid #f1f5f9', borderRadius: 6, padding: '6px 10px' }}>
          <span style={{ fontWeight: 600, color: '#1e293b' }}>Why this matched: </span>
          <span>{match.explanation}</span>
        </div>
      )}

      {match.breakdown && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 11, color: '#475569' }}>
          <span>Accords: <strong>{match.breakdown.accords}%</strong></span>
          <span>· Top: <strong>{match.breakdown.topNotes}%</strong></span>
          <span>· Heart: <strong>{match.breakdown.heartNotes}%</strong></span>
          <span>· Base: <strong>{match.breakdown.baseNotes}%</strong></span>
          {match.breakdown.profile !== null && match.breakdown.profile !== undefined && (
            <span>· Profile: <strong>{match.breakdown.profile}%</strong></span>
          )}
        </div>
      )}

      {tierConfigs.some((t) => t.items.length > 0) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 11.5 }}>
          {tierConfigs.map((tier) => {
            if (tier.items.length === 0) return null;
            return (
              <div key={tier.key} style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                <span style={{ color: tier.labelColor, fontWeight: 700 }}>{tier.label}</span>
                {tier.items.map((item, iIdx) => (
                  <span
                    key={iIdx}
                    style={{
                      background: item.isMatched ? tier.matchedBg : '#ffffff',
                      color: item.isMatched ? tier.labelColor : '#475569',
                      border: `1px solid ${item.isMatched ? tier.matchedBorder : '#e2e8f0'}`,
                      borderRadius: 4,
                      padding: '1px 6px',
                      fontSize: 11,
                      fontWeight: item.isMatched ? 600 : 500,
                    }}
                  >
                    {item.label}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const parseList = (val) => {
  if (Array.isArray(val)) return val.map(String).map((x) => x.trim()).filter(Boolean);
  if (typeof val === 'string' && val.trim()) {
    return val.split(/[,•·+&]+/).map((x) => x.trim()).filter(Boolean);
  }
  return [];
};

// Strictly resolve Stage 1 intake profile for a specific formulation (never mixes siblings)
export function resolveStage1Profile(s, targetFormulationId = null, targetIdx = null) {
  if (!s) return { topNotes: [], heartNotes: [], baseNotes: [], accords: [] };

  const items = Array.isArray(s.items) ? s.items : [];
  let sourceObj = null;

  if (items.length > 0) {
    if (targetFormulationId) {
      sourceObj = items.find(
        (it) =>
          it &&
          (it.formulationId === targetFormulationId ||
            it.serialNo === targetFormulationId ||
            it.stageId === targetFormulationId ||
            String(it.code || '').trim() === String(targetFormulationId).trim())
      );
    }
    if (!sourceObj && typeof targetIdx === 'number' && targetIdx >= 0 && items[targetIdx]) {
      sourceObj = items[targetIdx];
    }
    if (!sourceObj && items.length === 1) {
      sourceObj = items[0];
    }
    if (!sourceObj) {
      return { topNotes: [], heartNotes: [], baseNotes: [], accords: [] };
    }
  } else {
    sourceObj = s;
  }

  return {
    topNotes: parseList(sourceObj.topNotes || sourceObj.fragranceProfile?.topNotes || []),
    heartNotes: parseList(sourceObj.heartNotes || sourceObj.fragranceProfile?.heartNotes || []),
    baseNotes: parseList(sourceObj.baseNotes || sourceObj.fragranceProfile?.baseNotes || []),
    accords: parseList(
      sourceObj.accords || sourceObj.mainAccords || sourceObj.fragranceProfile?.accords || []
    ),
  };
}

function getCanonicalFormId(parentSerialNo, idx, item) {
  if (item?.formulationId) return item.formulationId;
  if (item?.serialNo && /-F\d+$/i.test(item.serialNo)) return item.serialNo;
  return `${parentSerialNo}-F${String(idx + 1).padStart(2, '0')}`;
}

export function getLifecycleBadgeMeta(status) {
  switch (status) {
    case 'APPROVED':
      return { label: 'APPROVED', dot: '#10b981', bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };
    case 'REJECTED':
      return { label: 'REJECTED', dot: '#ef4444', bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' };
    case 'RETEST_REQUIRED':
      return { label: 'RETEST REQUIRED', dot: '#f59e0b', bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
    case 'UNDER_EVALUATION':
      return { label: 'UNDER EVALUATION', dot: '#0284c7', bg: '#e0f2fe', color: '#0369a1', border: '#bae6fd' };
    default:
      return { label: 'AWAITING TRIAL', dot: '#94a3b8', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
  }
}

function formatDateShort(dateVal) {
  if (!dateVal) return 'N/A';
  try {
    return new Date(dateVal).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(dateVal);
  }
}

// Build isolated initial workspace state for a single formulation tab
function createFormulationTabState(ctx) {
  const evs = ctx.evaluations || [];
  const latestEv = evs.length > 0 ? evs[evs.length - 1] : null;
  const latestProf = latestEv?.fragranceProfile;
  const hasEvalProf =
    latestProf &&
    (latestProf.topNotes?.length || 0) +
      (latestProf.heartNotes?.length || 0) +
      (latestProf.baseNotes?.length || 0) +
      (latestProf.accords?.length || 0) >
      0;

  const s1 = ctx.stage1Profile || { topNotes: [], heartNotes: [], baseNotes: [], accords: [] };
  const s1Count = s1.topNotes.length + s1.heartNotes.length + s1.baseNotes.length + s1.accords.length;

  const initialTop = hasEvalProf ? [...(latestProf.topNotes || [])] : [...s1.topNotes];
  const initialHeart = hasEvalProf ? [...(latestProf.heartNotes || [])] : [...s1.heartNotes];
  const initialBase = hasEvalProf ? [...(latestProf.baseNotes || [])] : [...s1.baseNotes];
  const initialAccords = hasEvalProf ? [...(latestProf.accords || [])] : [...s1.accords];

  return {
    topNotes: initialTop,
    heartNotes: initialHeart,
    baseNotes: initialBase,
    accords: initialAccords,
    inputTopNote: '',
    inputHeartNote: '',
    inputBaseNote: '',
    inputAccord: '',
    sourceType: hasEvalProf ? 'evaluation' : s1Count > 0 ? 'intake' : 'empty',
    sourceTrialNumber: hasEvalProf ? latestEv?.trialNumber || evs.length : 0,

    // Isolated Fragrance Matching state for this tab ONLY
    matches: [],
    loadingMatches: false,
    loadingMoreMatches: false,
    hasMoreMatches: false,
    totalMatches: 0,
    matchedNextOffset: 0,
    matchedRequestContext: null,
    matchError: false,
    loadMoreError: '',
    hasAttemptedMatch: false,

    // Isolated Explore All Fragrance Matches state for this tab ONLY
    searchQuery: '',
    searchSort: 'best-match',
    searchPage: 1,
    searchResults: [],
    searchPagination: { ...DEFAULT_EXPLORE_PAGINATION },
    searchLoading: false,
    searchError: '',
    hasSearched: false,
    lastSearchedQuery: '',

    saving: false,
    errorMsg: '',
    successMsg: '',
  };
}

export default function EvaluateSampleModal({
  sample,
  formulationId = null,
  formulationIndex = null,
  onClose,
  onEvaluationSaved,
}) {
  if (!sample) return null;

  const [currentSample, setCurrentSample] = useState(sample);

  // Build ordered list of independent formulations in this parent batch
  const formulations = useMemo(() => {
    const parentSerial = currentSample.serialNo;
    const rawItems = Array.isArray(currentSample.items) ? currentSample.items : [];

    if (rawItems.length === 0) {
      const fId = `${parentSerial}-F01`;
      return [
        {
          isItemScoped: false,
          itemIndex: -1,
          item: currentSample,
          parentBatchSerial: parentSerial,
          formulationId: fId,
          formulationNumber: 1,
          totalFormulations: 1,
          code: currentSample.code || '—',
          supplierName: currentSample.supplierName,
          sampleDate: currentSample.sampleDate,
          expiryDate: currentSample.expiryDate,
          sampleQuantity: currentSample.sampleQuantity || 0,
          quantityUnit: currentSample.quantityUnit || 'ml',
          packageCount: currentSample.packageCount ?? currentSample.boxesReceived ?? 1,
          location: currentSample.location,
          inspiration: currentSample.inspiration || '',
          usedInProduct: currentSample.usedInProduct || '',
          idealFor: currentSample.idealFor || 'Unisex',
          suitableFor: currentSample.suitableFor || [],
          price: currentSample.price || 0,
          profile: currentSample.profile || 'French',
          remarks: currentSample.remarks || '',
          lifecycleStatus: currentSample.lifecycleStatus || 'AWAITING_TRIAL',
          stage1Profile: resolveStage1Profile(currentSample),
          evaluations: Array.isArray(currentSample.evaluations) ? currentSample.evaluations : [],
        },
      ];
    }

    return rawItems.map((it, idx) => {
      const fId = getCanonicalFormId(parentSerial, idx, it);
      const itemEvals = Array.isArray(it.evaluations) ? it.evaluations : [];
      const fallbackSingle =
        rawItems.length === 1 && itemEvals.length === 0 && Array.isArray(currentSample.evaluations)
          ? currentSample.evaluations
          : [];

      return {
        isItemScoped: true,
        itemIndex: idx,
        item: it,
        parentBatchSerial: parentSerial,
        formulationId: fId,
        formulationNumber: it.formulationNumber || idx + 1,
        totalFormulations: rawItems.length,
        code: it.code || '—',
        supplierName: it.supplierName || currentSample.supplierName,
        sampleDate: it.sampleDate || currentSample.sampleDate,
        expiryDate: it.expiryDate || currentSample.expiryDate,
        sampleQuantity:
          it.sampleQuantity !== undefined && it.sampleQuantity !== null
            ? it.sampleQuantity
            : rawItems.length === 1
            ? currentSample.sampleQuantity || 0
            : 0,
        quantityUnit: it.quantityUnit || currentSample.quantityUnit || 'ml',
        packageCount: it.packageCount ?? it.boxesReceived ?? 1,
        location: it.location || currentSample.location,
        inspiration: it.inspiration || '',
        usedInProduct: it.usedInProduct || '',
        idealFor: it.idealFor || currentSample.idealFor || 'Unisex',
        suitableFor: Array.isArray(it.suitableFor) && it.suitableFor.length > 0 ? it.suitableFor : currentSample.suitableFor || [],
        price: it.price || 0,
        profile: it.profile || currentSample.profile || 'French',
        remarks: it.remarks || '',
        lifecycleStatus: it.lifecycleStatus || 'AWAITING_TRIAL',
        stage1Profile: resolveStage1Profile(currentSample, fId, idx),
        evaluations: itemEvals.length > 0 ? itemEvals : fallbackSingle,
      };
    });
  }, [currentSample]);

  // Resolve starting tab index from clicked formulationId or formulationIndex (defaults to 0)
  const resolveInitialIdx = (list, targetId, targetIdx) => {
    if (targetId) {
      const found = list.findIndex(
        (f) => f.formulationId === targetId || String(f.code) === String(targetId)
      );
      if (found >= 0) return found;
    }
    if (typeof targetIdx === 'number' && targetIdx >= 0 && targetIdx < list.length) {
      return targetIdx;
    }
    return 0;
  };

  const [activeTabIdx, setActiveTabIdx] = useState(() =>
    resolveInitialIdx(formulations, formulationId, formulationIndex)
  );

  // Per-formulation isolated workspace state map keyed strictly by formulationId
  const [stateByFormId, setStateByFormId] = useState(() => {
    const initial = {};
    formulations.forEach((f) => {
      initial[f.formulationId] = createFormulationTabState(f);
    });
    return initial;
  });

  // Reset workspace cleanly if a completely different parent batch is opened
  const sampleId = currentSample._id || currentSample.id;
  const searchTimersRef = useRef({});
  const searchAbortControllersRef = useRef({});
  const matchAbortControllersRef = useRef({});
  const matchRequestSeqRef = useRef({});

  useEffect(() => {
    return () => {
      Object.values(searchTimersRef.current).forEach((t) => clearTimeout(t));
      Object.values(searchAbortControllersRef.current).forEach((c) => c.abort());
      Object.values(matchAbortControllersRef.current).forEach((c) => c.abort());
    };
  }, []);
  useEffect(() => {
    setCurrentSample(sample);
    const parentSerial = sample.serialNo;
    const rawItems = Array.isArray(sample.items) ? sample.items : [];
    const nextList =
      rawItems.length === 0
        ? [
            {
              formulationId: `${parentSerial}-F01`,
              code: sample.code || '—',
              lifecycleStatus: sample.lifecycleStatus || 'AWAITING_TRIAL',
              stage1Profile: resolveStage1Profile(sample),
              evaluations: Array.isArray(sample.evaluations) ? sample.evaluations : [],
            },
          ]
        : rawItems.map((it, idx) => {
            const fId = getCanonicalFormId(parentSerial, idx, it);
            const itemEvals = Array.isArray(it.evaluations) ? it.evaluations : [];
            const fallbackSingle =
              rawItems.length === 1 && itemEvals.length === 0 && Array.isArray(sample.evaluations)
                ? sample.evaluations
                : [];
            return {
              formulationId: fId,
              code: it.code || '—',
              lifecycleStatus: it.lifecycleStatus || 'AWAITING_TRIAL',
              stage1Profile: resolveStage1Profile(sample, fId, idx),
              evaluations: itemEvals.length > 0 ? itemEvals : fallbackSingle,
            };
          });

    setActiveTabIdx(resolveInitialIdx(nextList, formulationId, formulationIndex));
    setStateByFormId((prev) => {
      // If opening a different parent sample, build fresh tabs; if same parent updated, preserve active tab state
      const isSameSample = Object.keys(prev).some((k) => k.startsWith(`${parentSerial}-`));
      if (!isSameSample) {
        const fresh = {};
        nextList.forEach((f) => {
          fresh[f.formulationId] = createFormulationTabState(f);
        });
        return fresh;
      }
      const merged = { ...prev };
      nextList.forEach((f) => {
        if (!merged[f.formulationId]) {
          merged[f.formulationId] = createFormulationTabState(f);
        }
      });
      return merged;
    });
  }, [sample._id || sample.id, formulationId, formulationIndex]);

  const activeCtx = formulations[activeTabIdx] || formulations[0];
  const activeFormId = activeCtx.formulationId;
  const tabState = stateByFormId[activeFormId] || createFormulationTabState(activeCtx);

  const patchTabState = (fId, updater) => {
    setStateByFormId((prev) => {
      const current = prev[fId] || createFormulationTabState(formulations.find((x) => x.formulationId === fId) || activeCtx);
      const patch = typeof updater === 'function' ? updater(current) : updater;
      return {
        ...prev,
        [fId]: { ...current, ...patch },
      };
    });
  };


  const handleAddChip = (field, inputField, val) => {
    const trimmed = (val || '').trim();
    if (!trimmed) return;
    const fId = activeFormId;
    const currentList = tabState[field] || [];
    if (currentList.some((x) => x.toLowerCase() === trimmed.toLowerCase())) {
      patchTabState(fId, { [inputField]: '' });
      return;
    }
    const nextNotes = {
      topNotes: [...(tabState.topNotes || [])],
      heartNotes: [...(tabState.heartNotes || [])],
      baseNotes: [...(tabState.baseNotes || [])],
      accords: [...(tabState.accords || [])],
      [field]: [...currentList, trimmed],
    };
    patchTabState(fId, {
      [field]: nextNotes[field],
      [inputField]: '',
      ...(tabState.searchQuery?.trim() ? { searchPage: 1 } : {}),
    });
    if (tabState.searchQuery?.trim()) {
      scheduleExploreSearch(fId, {
        query: tabState.searchQuery,
        page: 1,
        sort: tabState.searchSort,
        profileSnapshot: nextNotes,
        immediate: false,
      });
    }
  };

  const handleRemoveChip = (field, idx) => {
    const fId = activeFormId;
    const nextFieldList = (tabState[field] || []).filter((_, i) => i !== idx);
    const nextNotes = {
      topNotes: [...(tabState.topNotes || [])],
      heartNotes: [...(tabState.heartNotes || [])],
      baseNotes: [...(tabState.baseNotes || [])],
      accords: [...(tabState.accords || [])],
      [field]: nextFieldList,
    };
    patchTabState(fId, {
      [field]: nextFieldList,
      ...(tabState.searchQuery?.trim() ? { searchPage: 1 } : {}),
    });
    if (tabState.searchQuery?.trim()) {
      scheduleExploreSearch(fId, {
        query: tabState.searchQuery,
        page: 1,
        sort: tabState.searchSort,
        profileSnapshot: nextNotes,
        immediate: false,
      });
    }
  };

  const handleResetToIntake = () => {
    const fId = activeFormId;
    if (matchAbortControllersRef.current[fId]) {
      matchAbortControllersRef.current[fId].abort();
      delete matchAbortControllersRef.current[fId];
    }
    matchRequestSeqRef.current[fId] = (matchRequestSeqRef.current[fId] || 0) + 1;

    const s1 = activeCtx.stage1Profile;
    const nextNotes = {
      topNotes: [...s1.topNotes],
      heartNotes: [...s1.heartNotes],
      baseNotes: [...s1.baseNotes],
      accords: [...s1.accords],
    };
    patchTabState(fId, {
      ...nextNotes,
      matches: [],
      hasAttemptedMatch: false,
      loadingMatches: false,
      loadingMoreMatches: false,
      hasMoreMatches: false,
      totalMatches: 0,
      matchedNextOffset: 0,
      matchedRequestContext: null,
      matchError: false,
      loadMoreError: '',
      ...(tabState.searchQuery?.trim() ? { searchPage: 1 } : {}),
    });
    if (tabState.searchQuery?.trim()) {
      scheduleExploreSearch(fId, {
        query: tabState.searchQuery,
        page: 1,
        sort: tabState.searchSort,
        profileSnapshot: nextNotes,
        immediate: false,
      });
    }
  };

  const scheduleExploreSearch = (
    targetFormId,
    {
      query = '',
      page = 1,
      sort = 'best-match',
      profileSnapshot = null,
      immediate = false,
    } = {}
  ) => {
    if (searchTimersRef.current[targetFormId]) {
      clearTimeout(searchTimersRef.current[targetFormId]);
      delete searchTimersRef.current[targetFormId];
    }
    if (searchAbortControllersRef.current[targetFormId]) {
      searchAbortControllersRef.current[targetFormId].abort();
      delete searchAbortControllersRef.current[targetFormId];
    }

    const trimmedQuery = String(query || '').trim();
    if (!trimmedQuery) {
      patchTabState(targetFormId, {
        searchResults: [],
        searchPagination: { ...DEFAULT_EXPLORE_PAGINATION },
        searchLoading: false,
        searchError: '',
        hasSearched: false,
        lastSearchedQuery: '',
      });
      return;
    }

    const ctxForTarget = formulations.find((f) => f.formulationId === targetFormId) || activeCtx;
    const currentTabSnapshot = stateByFormId[targetFormId] || createFormulationTabState(ctxForTarget);
    const snapNotes = profileSnapshot || {
      topNotes: [...(currentTabSnapshot.topNotes || [])],
      heartNotes: [...(currentTabSnapshot.heartNotes || [])],
      baseNotes: [...(currentTabSnapshot.baseNotes || [])],
      accords: [...(currentTabSnapshot.accords || [])],
    };

    const runQuery = async () => {
      const controller = new AbortController();
      searchAbortControllersRef.current[targetFormId] = controller;
      patchTabState(targetFormId, {
        searchLoading: true,
        searchError: '',
      });

      try {
        const evs = ctxForTarget.evaluations || [];
        const latestEv = evs.length > 0 ? evs[evs.length - 1] : null;
        const s1 = ctxForTarget.stage1Profile || { topNotes: [], heartNotes: [], baseNotes: [], accords: [] };
        const sameJson = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {});

        const savedProfileMatches =
          latestEv && (latestEv.trialId || latestEv._id) && sameJson(latestEv.fragranceProfile, snapNotes);
        const intakeProfileMatches = !latestEv && sameJson(s1, snapNotes);

        let result;
        if (savedProfileMatches || intakeProfileMatches) {
          const evalId = savedProfileMatches ? latestEv.trialId || latestEv._id : 'latest';
          result = await searchCnoEvaluationMatches(
            sampleId,
            ctxForTarget.isItemScoped ? targetFormId : null,
            evalId,
            { q: trimmedQuery, page, limit: 24, sort },
            { signal: controller.signal }
          );
        } else {
          result = await searchCnoPreviewMatches(
            sampleId,
            ctxForTarget.isItemScoped ? targetFormId : null,
            {
              formulationId: targetFormId,
              profile: ctxForTarget.profile,
              fragranceProfile: snapNotes,
              q: trimmedQuery,
              page,
              limit: 24,
              sort,
            },
            { signal: controller.signal }
          );
        }

        if (controller.signal.aborted) return;

        patchTabState(targetFormId, {
          searchLoading: false,
          searchError: '',
          hasSearched: true,
          lastSearchedQuery: trimmedQuery,
          searchResults: Array.isArray(result?.matches) ? result.matches : [],
          searchPagination: result?.pagination || { ...DEFAULT_EXPLORE_PAGINATION, page },
        });
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted) {
          return;
        }
        console.error('Explore fragrance search error:', err);
        patchTabState(targetFormId, {
          searchLoading: false,
          searchError: 'Unable to search perfumes. Please try again.',
          searchResults: [],
        });
      } finally {
        if (searchAbortControllersRef.current[targetFormId] === controller) {
          delete searchAbortControllersRef.current[targetFormId];
        }
      }
    };

    const delayMs = immediate ? 0 : 380;
    if (delayMs === 0) {
      runQuery();
    } else {
      searchTimersRef.current[targetFormId] = setTimeout(() => {
        delete searchTimersRef.current[targetFormId];
        runQuery();
      }, delayMs);
    }
  };

  const handleExploreSearchInputChange = (val) => {
    const fId = activeFormId;
    patchTabState(fId, {
      searchQuery: val,
      searchPage: 1,
    });
    scheduleExploreSearch(fId, {
      query: val,
      page: 1,
      sort: tabState.searchSort,
      immediate: false,
    });
  };

  const handleClearExploreSearch = () => {
    const fId = activeFormId;
    patchTabState(fId, {
      searchQuery: '',
      searchPage: 1,
      searchResults: [],
      searchPagination: { ...DEFAULT_EXPLORE_PAGINATION },
      searchLoading: false,
      searchError: '',
      hasSearched: false,
      lastSearchedQuery: '',
    });
    scheduleExploreSearch(fId, { query: '' });
  };

  const handleExploreSortChange = (nextSort) => {
    const fId = activeFormId;
    patchTabState(fId, {
      searchSort: nextSort,
      searchPage: 1,
    });
    if (tabState.searchQuery?.trim()) {
      scheduleExploreSearch(fId, {
        query: tabState.searchQuery,
        page: 1,
        sort: nextSort,
        immediate: true,
      });
    }
  };

  const handleExplorePageChange = (nextPage) => {
    const fId = activeFormId;
    const totalPages = Math.max(1, tabState.searchPagination?.totalPages || 1);
    const bounded = Math.min(Math.max(1, Number(nextPage) || 1), totalPages);
    patchTabState(fId, { searchPage: bounded });
    if (tabState.searchQuery?.trim()) {
      scheduleExploreSearch(fId, {
        query: tabState.searchQuery,
        page: bounded,
        sort: tabState.searchSort,
        immediate: true,
      });
    }
  };

  const isModifiedFromStage1 = useMemo(() => {
    const s1 = activeCtx.stage1Profile || { topNotes: [], heartNotes: [], baseNotes: [], accords: [] };
    const sameArrays = (a = [], b = []) => {
      if (a.length !== b.length) return false;
      const sa = [...a].map((x) => x.toLowerCase()).sort();
      const sb = [...b].map((x) => x.toLowerCase()).sort();
      return sa.every((v, i) => v === sb[i]);
    };
    return (
      !sameArrays(tabState.topNotes, s1.topNotes) ||
      !sameArrays(tabState.heartNotes, s1.heartNotes) ||
      !sameArrays(tabState.baseNotes, s1.baseNotes) ||
      !sameArrays(tabState.accords, s1.accords)
    );
  }, [activeCtx.stage1Profile, tabState.topNotes, tabState.heartNotes, tabState.baseNotes, tabState.accords]);

  const executeBenchmarkMatchRequest = async ({
    fId,
    requestCtx,
    limit = BENCHMARK_MATCH_PAGE_SIZE,
    offset = 0,
    signal,
  }) => {
    if (requestCtx.useEvalEndpoint && requestCtx.evalId) {
      return requestCtx.isItemScoped
        ? getCnoFormulationEvaluationMatches(sampleId, fId, requestCtx.evalId, { limit, offset }, { signal })
        : getCnoEvaluationMatches(sampleId, requestCtx.evalId, { limit, offset }, { signal });
    }
    const payload = {
      formulationId: fId,
      profile: requestCtx.profile,
      fragranceProfile: requestCtx.snapNotes,
      limit,
      offset,
    };
    return requestCtx.isItemScoped
      ? getCnoFormulationPreviewMatches(sampleId, fId, payload, { signal })
      : getCnoPreviewMatches(sampleId, payload, { signal });
  };

  // Scoped Fragrance Matching strictly for the active formulation tab
  const handleFindMatches = async () => {
    const fId = activeFormId;
    if (matchAbortControllersRef.current[fId]) {
      matchAbortControllersRef.current[fId].abort();
      delete matchAbortControllersRef.current[fId];
    }
    const reqSeq = (matchRequestSeqRef.current[fId] || 0) + 1;
    matchRequestSeqRef.current[fId] = reqSeq;

    const snapNotes = {
      topNotes: [...(tabState.topNotes || [])],
      heartNotes: [...(tabState.heartNotes || [])],
      baseNotes: [...(tabState.baseNotes || [])],
      accords: [...(tabState.accords || [])],
    };

    const totalNotes =
      snapNotes.topNotes.length +
      snapNotes.heartNotes.length +
      snapNotes.baseNotes.length +
      snapNotes.accords.length;

    if (totalNotes === 0) {
      patchTabState(fId, {
        hasAttemptedMatch: true,
        matchError: false,
        loadMoreError: '',
        loadingMatches: false,
        loadingMoreMatches: false,
        hasMoreMatches: false,
        totalMatches: 0,
        matchedNextOffset: 0,
        matchedRequestContext: null,
        matches: [],
      });
      return;
    }

    const controller = new AbortController();
    matchAbortControllersRef.current[fId] = controller;

    patchTabState(fId, {
      loadingMatches: true,
      loadingMoreMatches: false,
      matchError: false,
      loadMoreError: '',
      hasMoreMatches: false,
      hasAttemptedMatch: true,
    });

    try {
      const evs = activeCtx.evaluations || [];
      const latestEv = evs.length > 0 ? evs[evs.length - 1] : null;
      const matchesStoredEval =
        latestEv &&
        tabState.sourceType === 'evaluation' &&
        !isModifiedFromStage1 &&
        JSON.stringify(latestEv.fragranceProfile || {}) === JSON.stringify(snapNotes);

      const requestCtx = {
        isItemScoped: activeCtx.isItemScoped,
        profile: activeCtx.profile,
        snapNotes,
        useEvalEndpoint: Boolean(matchesStoredEval && (latestEv.trialId || latestEv._id)),
        evalId: latestEv?.trialId || latestEv?._id || null,
      };

      const result = await executeBenchmarkMatchRequest({
        fId,
        requestCtx,
        limit: BENCHMARK_MATCH_PAGE_SIZE,
        offset: 0,
        signal: controller.signal,
      });

      if (controller.signal.aborted || matchRequestSeqRef.current[fId] !== reqSeq) return;

      const incoming = Array.isArray(result?.matches) ? result.matches : [];
      const total = typeof result?.total === 'number' ? result.total : incoming.length;
      const hasMore =
        typeof result?.hasMore === 'boolean'
          ? result.hasMore && incoming.length > 0
          : incoming.length === BENCHMARK_MATCH_PAGE_SIZE;

      patchTabState(fId, {
        loadingMatches: false,
        loadingMoreMatches: false,
        matchError: false,
        loadMoreError: '',
        matches: incoming,
        totalMatches: total,
        matchedNextOffset: incoming.length,
        hasMoreMatches: hasMore,
        matchedRequestContext: requestCtx,
      });
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted || matchRequestSeqRef.current[fId] !== reqSeq) {
        return;
      }
      console.error('Formulation fragrance matching error:', err);
      patchTabState(fId, {
        loadingMatches: false,
        loadingMoreMatches: false,
        matchError: true,
        hasMoreMatches: false,
        totalMatches: 0,
        matchedNextOffset: 0,
        matchedRequestContext: null,
        matches: [],
      });
    } finally {
      if (matchAbortControllersRef.current[fId] === controller) {
        delete matchAbortControllersRef.current[fId];
      }
    }
  };

  // Progressively load next 5 ranked benchmark matches for the active formulation tab
  const handleLoadMoreMatches = async () => {
    const fId = activeFormId;
    if (
      tabState.loadingMatches ||
      tabState.loadingMoreMatches ||
      !tabState.hasMoreMatches ||
      !tabState.matchedRequestContext
    ) {
      return;
    }

    const reqSeq = matchRequestSeqRef.current[fId] || 0;
    const requestCtx = tabState.matchedRequestContext;
    const offset = tabState.matchedNextOffset ?? (tabState.matches?.length || 0);

    const controller = new AbortController();
    matchAbortControllersRef.current[fId] = controller;

    patchTabState(fId, {
      loadingMoreMatches: true,
      loadMoreError: '',
    });

    try {
      const result = await executeBenchmarkMatchRequest({
        fId,
        requestCtx,
        limit: BENCHMARK_MATCH_PAGE_SIZE,
        offset,
        signal: controller.signal,
      });

      if (controller.signal.aborted || (matchRequestSeqRef.current[fId] || 0) !== reqSeq) return;

      const incoming = Array.isArray(result?.matches) ? result.matches : [];
      patchTabState(fId, (current) => {
        const prevMatches = Array.isArray(current.matches) ? current.matches : [];
        const mergedMatches = mergeUniqueMatches(prevMatches, incoming);
        const advancedOffset = offset + incoming.length;
        const total =
          typeof result?.total === 'number'
            ? result.total
            : Math.max(current.totalMatches || 0, mergedMatches.length);
        const hasMore =
          incoming.length === 0
            ? false
            : typeof result?.hasMore === 'boolean'
            ? result.hasMore
            : incoming.length === BENCHMARK_MATCH_PAGE_SIZE && advancedOffset < total;

        return {
          loadingMoreMatches: false,
          loadMoreError: '',
          matches: mergedMatches,
          totalMatches: total,
          matchedNextOffset: advancedOffset,
          hasMoreMatches: hasMore,
        };
      });
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted || (matchRequestSeqRef.current[fId] || 0) !== reqSeq) {
        return;
      }
      console.error('Load more fragrance matches error:', err);
      patchTabState(fId, {
        loadingMoreMatches: false,
        loadMoreError: 'Unable to load more fragrance matches. Please try again.',
      });
    } finally {
      if (matchAbortControllersRef.current[fId] === controller) {
        delete matchAbortControllersRef.current[fId];
      }
    }
  };

  // Save updated Fragrance Profile strictly for the active formulation tab
  const handleSaveProfile = async () => {
    const fId = activeFormId;
    const fCode = activeCtx.code;
    patchTabState(fId, { errorMsg: '', successMsg: '' });

    const nextProfile = {
      topNotes: [...(tabState.topNotes || [])],
      heartNotes: [...(tabState.heartNotes || [])],
      baseNotes: [...(tabState.baseNotes || [])],
      accords: [...(tabState.accords || [])],
    };

    patchTabState(fId, { saving: true });
    try {
      let updatePayload;
      if (activeCtx.isItemScoped && Array.isArray(currentSample.items) && activeCtx.itemIndex >= 0) {
        const updatedItems = currentSample.items.map((it, idx) => {
          if (idx !== activeCtx.itemIndex) return it;
          const nextItem = {
            ...it,
            topNotes: nextProfile.topNotes,
            heartNotes: nextProfile.heartNotes,
            baseNotes: nextProfile.baseNotes,
            accords: nextProfile.accords,
            mainAccords: nextProfile.accords,
          };
          if (Array.isArray(it.evaluations) && it.evaluations.length > 0) {
            nextItem.evaluations = it.evaluations.map((ev, evIdx) =>
              evIdx === it.evaluations.length - 1
                ? { ...ev, fragranceProfile: nextProfile }
                : ev
            );
          }
          return nextItem;
        });

        updatePayload =
          currentSample.items.length === 1
            ? {
                items: updatedItems,
                topNotes: nextProfile.topNotes,
                heartNotes: nextProfile.heartNotes,
                baseNotes: nextProfile.baseNotes,
                accords: nextProfile.accords,
              }
            : { items: updatedItems };
      } else {
        updatePayload = {
          topNotes: nextProfile.topNotes,
          heartNotes: nextProfile.heartNotes,
          baseNotes: nextProfile.baseNotes,
          accords: nextProfile.accords,
        };
        if (Array.isArray(currentSample.evaluations) && currentSample.evaluations.length > 0) {
          updatePayload.evaluations = currentSample.evaluations.map((ev, evIdx) =>
            evIdx === currentSample.evaluations.length - 1
              ? { ...ev, fragranceProfile: nextProfile }
              : ev
          );
        }
      }

      const updatedSample = await updateCnoSample(sampleId, updatePayload);
      if (updatedSample) {
        setCurrentSample(updatedSample);
      }

      patchTabState(fId, {
        saving: false,
        successMsg: `✅ Fragrance profile saved for ${fId} (Code ${fCode})!`,
      });

      if (onEvaluationSaved && updatedSample) {
        const updatedForm =
          Array.isArray(updatedSample.items) && activeCtx.itemIndex >= 0
            ? updatedSample.items[activeCtx.itemIndex]
            : activeCtx;
        onEvaluationSaved(updatedSample, updatedForm);
      }
    } catch (err) {
      console.error('Save formulation fragrance profile failed:', err);
      patchTabState(fId, {
        saving: false,
        errorMsg: err.message || 'Failed to save fragrance profile.',
      });
    }
  };

  const statusMeta = getLifecycleBadgeMeta(activeCtx.lifecycleStatus);
  const formattedFormNum = String(activeCtx.formulationNumber || 1).padStart(2, '0');
  const isMultiBatch = formulations.length > 1;
  const totalNotesCount =
    (tabState.topNotes?.length || 0) +
    (tabState.heartNotes?.length || 0) +
    (tabState.baseNotes?.length || 0) +
    (tabState.accords?.length || 0);

  return (
    <div className="ar-modal-backdrop" onClick={onClose}>
      <div
        className="ar-modal"
        style={{
          width: '94vw',
          maxWidth: 1120,
          height: '92vh',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
          borderRadius: 14,
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          boxShadow: '0 20px 48px -10px rgba(15, 23, 42, 0.16)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ==================== TOP HEADER ==================== */}
        <div
          style={{
            padding: '1rem 1.5rem',
            background: '#ffffff',
            color: '#0f172a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #e2e8f0',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: 'rgba(153, 194, 41, 0.14)',
                border: '1px solid rgba(153, 194, 41, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--ar-green-dark, #2d4b06)',
                flexShrink: 0,
              }}
            >
              <FlaskConical size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: '0.07em',
                    color: '#4d7c0f',
                    textTransform: 'uppercase',
                  }}
                >
                  {activeCtx.parentBatchSerial}
                  {isMultiBatch ? ` · ${formulations.length} FORMULATIONS` : ''} · EVALUATE WORKSPACE
                </span>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: statusMeta.bg,
                    color: statusMeta.color,
                    border: `1px solid ${statusMeta.border}`,
                  }}
                >
                  {statusMeta.label}
                </span>
              </div>
              <h3 style={{ margin: '2px 0 0', fontSize: 17.5, color: '#0f172a', fontWeight: 800 }}>
                {activeCtx.formulationId} · Code {activeCtx.code}
              </h3>
              <small style={{ color: '#64748b', fontSize: 12 }}>
                Supplier: <strong>{activeCtx.supplierName}</strong>
                {isMultiBatch &&
                  ` · Formulation ${activeCtx.formulationNumber} of ${activeCtx.totalFormulations}`}
              </small>
            </div>
          </div>

          <button
            type="button"
            className="ar-icon-action"
            style={{ color: '#64748b', background: '#f8fafc', border: '1px solid #e2e8f0' }}
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* ==================== FORMULATION TABS BAR (PERSISTENT) ==================== */}
        {isMultiBatch && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 1.5rem',
              background: '#f8fafc',
              borderBottom: '1px solid #e2e8f0',
              overflowX: 'auto',
              WebkitOverflowScrolling: 'touch',
              flexShrink: 0,
            }}
          >
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: '#64748b',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                whiteSpace: 'nowrap',
                marginRight: 4,
              }}
            >
              Formulations:
            </span>

            {formulations.map((form, idx) => {
              const isActive = idx === activeTabIdx;
              const fMeta = getLifecycleBadgeMeta(form.lifecycleStatus);
              const fTabState = stateByFormId[form.formulationId];
              const hasMatchesCached = (fTabState?.matches?.length || 0) > 0;

              return (
                <button
                  key={form.formulationId}
                  type="button"
                  onClick={() => setActiveTabIdx(idx)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '6px 14px',
                    borderRadius: 9,
                    fontSize: 12.5,
                    fontWeight: isActive ? 800 : 600,
                    background: isActive ? '#ffffff' : 'transparent',
                    color: isActive ? '#273c09' : '#64748b',
                    border: isActive ? '1.5px solid var(--ar-green)' : '1px solid #cbd5e1',
                    boxShadow: isActive ? '0 2px 6px rgba(140, 179, 36, 0.14)' : 'none',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.15s ease',
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      width: 19,
                      height: 19,
                      borderRadius: '50%',
                      background: isActive ? 'var(--ar-green)' : '#cbd5e1',
                      color: '#ffffff',
                      fontSize: 11,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {idx + 1}
                  </span>
                  <span>{form.code || `F${String(idx + 1).padStart(2, '0')}`}</span>
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: fMeta.dot,
                      flexShrink: 0,
                    }}
                    title={`Status: ${fMeta.label}`}
                  />
                  {hasMatchesCached && (
                    <Sparkles size={11} style={{ color: 'var(--ar-green)' }} title="Matches generated" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* ==================== SCROLLABLE FORMULATION WORKSPACE ==================== */}
        <div
          key={activeFormId}
          style={{
            padding: '1.25rem 1.5rem',
            overflowY: 'auto',
            overflowX: 'hidden',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: '1.15rem',
            minWidth: 0,
          }}
        >
          {/* Feedback Banners */}
          {tabState.errorMsg && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                padding: '10px 14px',
                borderRadius: 8,
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={16} />
              <span>{tabState.errorMsg}</span>
            </div>
          )}

          {tabState.successMsg && (
            <div
              style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                color: '#166534',
                padding: '10px 14px',
                borderRadius: 8,
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <CheckCircle2 size={16} />
              <span>{tabState.successMsg}</span>
            </div>
          )}

          {/* 1. FORMULATION HEADER & STAGE 1 SAMPLE / PRODUCT DOSSIER (Matches View/Dossier Hierarchy) */}
          <div
            style={{
              background: '#f8fafc',
              border: '1.5px solid #e2e8f0',
              borderRadius: 12,
              padding: '14px 18px',
            }}
          >
            {/* Formulation Identity Tiles */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: 10,
                paddingBottom: 12,
                marginBottom: 12,
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 12px' }}>
                <small style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b', display: 'block', letterSpacing: '0.05em' }}>
                  PARENT BATCH
                </small>
                <strong style={{ fontSize: 14, color: '#0f172a' }}>{activeCtx.parentBatchSerial}</strong>
              </div>
              <div style={{ background: 'rgba(140, 179, 36, 0.08)', border: '1px solid rgba(140, 179, 36, 0.35)', borderRadius: 8, padding: '8px 12px' }}>
                <small style={{ fontSize: 10.5, fontWeight: 700, color: '#365314', display: 'block', letterSpacing: '0.05em' }}>
                  FORMULATION
                </small>
                <strong style={{ fontSize: 14, color: '#273c09' }}>{activeCtx.formulationId}</strong>
                {isMultiBatch && (
                  <div style={{ fontSize: 10.5, color: '#4d7c0f', fontWeight: 600 }}>
                    Formulation {formattedFormNum} of {String(activeCtx.totalFormulations).padStart(2, '0')}
                  </div>
                )}
              </div>
              <div style={{ background: '#e0f2fe', border: '1px solid #bae6fd', borderRadius: 8, padding: '8px 12px' }}>
                <small style={{ fontSize: 10.5, fontWeight: 700, color: '#0369a1', display: 'block', letterSpacing: '0.05em' }}>
                  CODE
                </small>
                <strong style={{ fontSize: 14, color: '#0c4a6e' }}>Code {activeCtx.code}</strong>
              </div>
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 12px' }}>
                <small style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b', display: 'block', letterSpacing: '0.05em' }}>
                  SUPPLIER
                </small>
                <strong style={{ fontSize: 14, color: '#0f172a' }}>{activeCtx.supplierName}</strong>
              </div>
            </div>

            {/* Stage 1 Sample & Product Mapping Info (Read-Only from MongoDB) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px 16px', fontSize: 12.5 }}>
              <div>
                <small style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Used In Which Product</small>
                <strong style={{ color: '#0f172a' }}>{activeCtx.usedInProduct || 'Direct Accord'}</strong>
              </div>
              <div>
                <small style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Benchmark Inspiration</small>
                <span style={{ color: activeCtx.inspiration ? '#92400e' : '#4d7c0f', fontWeight: 700 }}>
                  {activeCtx.inspiration ? `✨ ${activeCtx.inspiration}` : 'Original Formula'}
                </span>
              </div>
              <div>
                <small style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Ideal For & Profile</small>
                <strong>{activeCtx.idealFor || 'Unisex'}</strong>
                {activeCtx.profile && <span style={{ color: '#64748b' }}> · {activeCtx.profile}</span>}
              </div>
              <div>
                <small style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Quantity & Packaging</small>
                <strong>{activeCtx.sampleQuantity || 0} {activeCtx.quantityUnit || 'ml'}</strong>
                <span style={{ color: '#475569' }}> · {activeCtx.packageCount || 1} pkg{(activeCtx.packageCount || 1) > 1 ? 's' : ''}</span>
              </div>
              <div>
                <small style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Sample Date & Expiry</small>
                <strong>{formatDateShort(activeCtx.sampleDate)}</strong>
                <div style={{ fontSize: 11, color: '#64748b' }}>Exp: {formatDateShort(activeCtx.expiryDate)}</div>
              </div>
              <div>
                <small style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Price / Unit Cost</small>
                <strong style={{ color: '#2d4b06' }}>
                  {activeCtx.price ? `₹${activeCtx.price}` : 'Not Specified'}
                </strong>
              </div>
              <div>
                <small style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Warehouse Location</small>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#0f172a', fontWeight: 600 }}>
                  <Building2 size={13} style={{ color: 'var(--ar-green)' }} />
                  <span>{activeCtx.location?.formatted || 'Shelf coordinates unassigned'}</span>
                </div>
              </div>
              {activeCtx.suitableFor && activeCtx.suitableFor.length > 0 && (
                <div>
                  <small style={{ color: '#64748b', display: 'block', fontSize: 11, marginBottom: 3 }}>Suitable Applications</small>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {activeCtx.suitableFor.map((app) => (
                      <span
                        key={app}
                        style={{
                          background: 'rgba(140, 179, 36, 0.14)',
                          color: '#365314',
                          border: '1px solid rgba(153, 194, 41, 0.4)',
                          borderRadius: 999,
                          padding: '1px 8px',
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        ✓ {app}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {activeCtx.remarks && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #e2e8f0', fontSize: 12, color: '#475569' }}>
                <strong style={{ color: '#334155' }}>Intake Remarks:</strong> {activeCtx.remarks}
              </div>
            )}
          </div>

          {/* 2. FRAGRANCE PROFILE — OLFACTORY ARCHITECTURE (Strictly for Active Formulation) */}
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '16px 18px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={17} style={{ color: 'var(--ar-green)' }} />
                <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  Fragrance Profile — Olfactory Architecture ({activeCtx.code})
                </h4>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {tabState.sourceType === 'evaluation' && !isModifiedFromStage1 ? (
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      padding: '3px 10px',
                      borderRadius: 999,
                      background: '#ecfdf5',
                      color: '#047857',
                      border: '1px solid #a7f3d0',
                    }}
                  >
                    🧪 Loaded from saved evaluation · Code {activeCtx.code}
                  </span>
                ) : tabState.sourceType === 'intake' && !isModifiedFromStage1 ? (
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      padding: '3px 10px',
                      borderRadius: 999,
                      background: '#e0f2fe',
                      color: '#0369a1',
                      border: '1px solid #bae6fd',
                    }}
                  >
                    📋 Loaded from Stock Intake · Code {activeCtx.code}
                  </span>
                ) : isModifiedFromStage1 ? (
                  <>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        padding: '3px 10px',
                        borderRadius: 999,
                        background: '#fef3c7',
                        color: '#92400e',
                        border: '1px solid #fde68a',
                      }}
                    >
                      ✏️ Customized for {activeCtx.code}
                    </span>
                    <button
                      type="button"
                      className="ar-btn-secondary"
                      style={{ padding: '3px 9px', fontSize: 11 }}
                      onClick={handleResetToIntake}
                    >
                      <RotateCcw size={11} />
                      <span>Reset to Intake</span>
                    </button>
                  </>
                ) : (
                  <span style={{ fontSize: 12, color: '#64748b' }}>
                    Define notes & accords independently for {activeCtx.formulationId}
                  </span>
                )}
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 14,
              }}
            >
              {/* TOP NOTES */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px', display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                  🍋 Top Notes ({tabState.topNotes.length})
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10, minHeight: 36 }}>
                  {tabState.topNotes.map((note, idx) => (
                    <span
                      key={idx}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '3px 9px',
                        background: '#e0f2fe',
                        color: '#0369a1',
                        border: '1px solid #bae6fd',
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      <span>{note}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveChip('topNotes', idx)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', color: '#0369a1' }}
                        title="Remove note"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                  {tabState.topNotes.length === 0 && (
                    <span style={{ color: '#94a3b8', fontSize: 12, fontStyle: 'italic', alignSelf: 'center' }}>No top notes</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                  <input
                    type="text"
                    className="ar-input"
                    style={{ fontSize: 12.5, padding: '5px 10px', height: 32 }}
                    placeholder="Add top note..."
                    value={tabState.inputTopNote}
                    onChange={(e) => patchTabState(activeFormId, { inputTopNote: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddChip('topNotes', 'inputTopNote', tabState.inputTopNote);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="ar-btn-secondary"
                    style={{ padding: '0 10px', height: 32, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}
                    onClick={() => handleAddChip('topNotes', 'inputTopNote', tabState.inputTopNote)}
                  >
                    + Add
                  </button>
                </div>
              </div>

              {/* HEART NOTES */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px', display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#b45309', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                  🌹 Heart Notes ({tabState.heartNotes.length})
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10, minHeight: 36 }}>
                  {tabState.heartNotes.map((note, idx) => (
                    <span
                      key={idx}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '3px 9px',
                        background: '#fef3c7',
                        color: '#b45309',
                        border: '1px solid #fde68a',
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      <span>{note}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveChip('heartNotes', idx)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', color: '#b45309' }}
                        title="Remove note"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                  {tabState.heartNotes.length === 0 && (
                    <span style={{ color: '#94a3b8', fontSize: 12, fontStyle: 'italic', alignSelf: 'center' }}>No heart notes</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                  <input
                    type="text"
                    className="ar-input"
                    style={{ fontSize: 12.5, padding: '5px 10px', height: 32 }}
                    placeholder="Add heart note..."
                    value={tabState.inputHeartNote}
                    onChange={(e) => patchTabState(activeFormId, { inputHeartNote: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddChip('heartNotes', 'inputHeartNote', tabState.inputHeartNote);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="ar-btn-secondary"
                    style={{ padding: '0 10px', height: 32, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}
                    onClick={() => handleAddChip('heartNotes', 'inputHeartNote', tabState.inputHeartNote)}
                  >
                    + Add
                  </button>
                </div>
              </div>

              {/* BASE NOTES */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px', display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#15803d', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                  🪵 Base Notes ({tabState.baseNotes.length})
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10, minHeight: 36 }}>
                  {tabState.baseNotes.map((note, idx) => (
                    <span
                      key={idx}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '3px 9px',
                        background: '#f0fdf4',
                        color: '#15803d',
                        border: '1px solid #bbf7d0',
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      <span>{note}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveChip('baseNotes', idx)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', color: '#15803d' }}
                        title="Remove note"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                  {tabState.baseNotes.length === 0 && (
                    <span style={{ color: '#94a3b8', fontSize: 12, fontStyle: 'italic', alignSelf: 'center' }}>No base notes</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                  <input
                    type="text"
                    className="ar-input"
                    style={{ fontSize: 12.5, padding: '5px 10px', height: 32 }}
                    placeholder="Add base note..."
                    value={tabState.inputBaseNote}
                    onChange={(e) => patchTabState(activeFormId, { inputBaseNote: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddChip('baseNotes', 'inputBaseNote', tabState.inputBaseNote);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="ar-btn-secondary"
                    style={{ padding: '0 10px', height: 32, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}
                    onClick={() => handleAddChip('baseNotes', 'inputBaseNote', tabState.inputBaseNote)}
                  >
                    + Add
                  </button>
                </div>
              </div>

              {/* ACCORDS */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px', display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                  ✨ Accords ({tabState.accords.length})
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10, minHeight: 36 }}>
                  {tabState.accords.map((acc, idx) => (
                    <span
                      key={idx}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '3px 9px',
                        background: '#f5f3ff',
                        color: '#7c3aed',
                        border: '1px solid #ddd6fe',
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      <span>{acc}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveChip('accords', idx)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', color: '#7c3aed' }}
                        title="Remove accord"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                  {tabState.accords.length === 0 && (
                    <span style={{ color: '#94a3b8', fontSize: 12, fontStyle: 'italic', alignSelf: 'center' }}>No accords</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                  <input
                    type="text"
                    className="ar-input"
                    style={{ fontSize: 12.5, padding: '5px 10px', height: 32 }}
                    placeholder="Add accord..."
                    value={tabState.inputAccord}
                    onChange={(e) => patchTabState(activeFormId, { inputAccord: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddChip('accords', 'inputAccord', tabState.inputAccord);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="ar-btn-secondary"
                    style={{ padding: '0 10px', height: 32, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}
                    onClick={() => handleAddChip('accords', 'inputAccord', tabState.inputAccord)}
                  >
                    + Add
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 3. FRAGRANCE MATCHES (Per-Formulation Tab Scope) */}
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '16px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Sparkles size={17} style={{ color: 'var(--ar-green)' }} />
                  <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                    FRAGRANCE MATCHES — {activeCtx.formulationId} (Code {activeCtx.code})
                  </h4>
                </div>
                <p style={{ margin: '3px 0 0', fontSize: 12, color: '#64748b' }}>
                  Compare ONLY formulation <strong>{activeCtx.formulationId}</strong> against 74,548 perfumes.
                </p>
              </div>

              <button
                type="button"
                className="ar-btn-primary"
                onClick={handleFindMatches}
                disabled={tabState.loadingMatches}
                style={{
                  background: 'linear-gradient(135deg, #8cb324 0%, #65a30d 100%)',
                  padding: '8px 18px',
                  fontSize: 13,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  borderRadius: 8,
                  cursor: tabState.loadingMatches ? 'not-allowed' : 'pointer',
                  border: 'none',
                  color: '#ffffff',
                }}
              >
                {tabState.loadingMatches ? (
                  <>
                    <Loader2 size={15} className="ar-spin" />
                    <span>Matching against 74,548 perfumes...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={15} />
                    <span>✨ Find Fragrance Matches</span>
                  </>
                )}
              </button>
            </div>

            {!tabState.hasAttemptedMatch && !tabState.loadingMatches && (
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px dashed #cbd5e1',
                  borderRadius: 8,
                  padding: '14px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <span style={{ fontSize: 12.5, color: '#475569' }}>
                  No fragrance matches generated for formulation <strong>{activeCtx.formulationId} (Code {activeCtx.code})</strong> yet.
                </span>
              </div>
            )}

            {tabState.hasAttemptedMatch && totalNotesCount === 0 && !tabState.loadingMatches && tabState.matches.length === 0 && (
              <div
                style={{
                  background: '#fef3c7',
                  border: '1px solid #fde68a',
                  borderRadius: 8,
                  padding: '14px 18px',
                  color: '#92400e',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 2 }}>
                  Fragrance profile required
                </div>
                <div style={{ fontSize: 12.5, color: '#78350f' }}>
                  Add notes or accords to formulation <strong>{activeCtx.code}</strong> before finding fragrance matches.
                </div>
              </div>
            )}

            {tabState.matchError && (
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: 8,
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#991b1b', fontSize: 13 }}>
                  <AlertCircle size={16} />
                  <span style={{ fontWeight: 600 }}>Unable to find fragrance matches</span>
                </div>
                <button
                  type="button"
                  className="ar-btn-secondary"
                  onClick={handleFindMatches}
                  style={{ padding: '4px 12px', fontSize: 12, fontWeight: 700, borderColor: '#fca5a5', color: '#991b1b', background: '#ffffff' }}
                >
                  Try Again
                </button>
              </div>
            )}

            {tabState.matches.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Top {tabState.matches.length} Benchmark Matches for {activeCtx.formulationId} ({activeCtx.code})
                </div>
                {tabState.matches.map((m, idx) => (
                  <FragranceMatchCard key={m.perfumeId || idx} match={m} idx={idx} variant="benchmark" />
                ))}

                {tabState.loadMoreError && (
                  <div
                    style={{
                      background: '#fef2f2',
                      border: '1px solid #fecaca',
                      borderRadius: 8,
                      padding: '8px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 12, fontWeight: 600, color: '#991b1b' }}>
                      {tabState.loadMoreError}
                    </span>
                    <button
                      type="button"
                      className="ar-btn-secondary"
                      onClick={handleLoadMoreMatches}
                      style={{ padding: '4px 10px', fontSize: 11.5, fontWeight: 700, borderColor: '#fca5a5', color: '#991b1b', background: '#ffffff' }}
                    >
                      Try Again
                    </button>
                  </div>
                )}

                {tabState.hasMoreMatches ? (
                  <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 2 }}>
                    <button
                      type="button"
                      onClick={handleLoadMoreMatches}
                      disabled={tabState.loadingMoreMatches || tabState.loadingMatches}
                      style={{
                        padding: '6px 16px',
                        fontSize: 12.5,
                        fontWeight: 700,
                        borderRadius: 8,
                        border: '1px solid rgba(140, 179, 36, 0.45)',
                        background: '#f7fee7',
                        color: '#365314',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        cursor: tabState.loadingMoreMatches || tabState.loadingMatches ? 'not-allowed' : 'pointer',
                        opacity: tabState.loadingMoreMatches || tabState.loadingMatches ? 0.7 : 1,
                        maxWidth: '100%',
                      }}
                    >
                      {tabState.loadingMoreMatches ? (
                        <>
                          <Loader2 size={13} className="ar-spin" />
                          <span>Loading 5 more...</span>
                        </>
                      ) : (
                        <span>+ More</span>
                      )}
                    </button>
                  </div>
                ) : !tabState.loadingMatches ? (
                  <div
                    style={{
                      textAlign: 'center',
                      fontSize: 11.5,
                      color: '#64748b',
                      padding: '4px 0 2px',
                    }}
                  >
                    No more fragrance matches available.
                  </div>
                ) : null}
              </div>
            )}

            {/* 3B. EXPLORE ALL FRAGRANCE MATCHES (Server-Side Search + Formulation Ranking + Pagination) */}
            <div
              style={{
                borderTop: '1px solid #e2e8f0',
                paddingTop: 16,
                marginTop: 4,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                minWidth: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <h5 style={{ margin: 0, fontSize: 13, fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    EXPLORE ALL FRAGRANCE MATCHES
                  </h5>
                  <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#64748b' }}>
                    Search across 74,548 perfumes ranked by search relevance +{' '}
                    <strong>{activeCtx.formulationId}</strong> ({activeCtx.code}) profile similarity.
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, maxWidth: '100%' }}>
                  <label
                    htmlFor={`explore-sort-${activeFormId}`}
                    style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b', whiteSpace: 'nowrap' }}
                  >
                    Sort:
                  </label>
                  <select
                    id={`explore-sort-${activeFormId}`}
                    value={tabState.searchSort || 'best-match'}
                    onChange={(e) => handleExploreSortChange(e.target.value)}
                    className="ar-input"
                    style={{
                      padding: '5px 10px',
                      fontSize: 12,
                      fontWeight: 600,
                      borderRadius: 7,
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#0f172a',
                      minWidth: 0,
                      width: 'auto',
                    }}
                  >
                    <option value="best-match">Best Match</option>
                    <option value="rating">Rating</option>
                    <option value="newest">Newest</option>
                    <option value="name-asc">Name A–Z</option>
                  </select>
                </div>
              </div>

              {/* Responsive Debounced Search Input */}
              <div
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  width: '100%',
                  boxSizing: 'border-box',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: 9,
                  padding: '0 10px',
                  gap: 8,
                }}
              >
                <Search size={15} style={{ color: '#64748b', flexShrink: 0 }} />
                <input
                  type="text"
                  value={tabState.searchQuery || ''}
                  onChange={(e) => handleExploreSearchInputChange(e.target.value)}
                  placeholder="Search by perfume name, brand, note, accord..."
                  aria-label={`Search fragrance database for ${activeCtx.formulationId}`}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    border: 'none',
                    outline: 'none',
                    padding: '9px 2px',
                    fontSize: 13,
                    color: '#0f172a',
                    background: 'transparent',
                  }}
                />
                {Boolean(tabState.searchQuery) && (
                  <button
                    type="button"
                    onClick={handleClearExploreSearch}
                    aria-label="Clear fragrance search"
                    title="Clear search"
                    style={{
                      width: 24,
                      height: 24,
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

              {/* Explore States: Idle / Loading / Error / No Results / Paginated Results */}
              {!String(tabState.searchQuery || '').trim() ? (
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px dashed #cbd5e1',
                    borderRadius: 8,
                    padding: '12px 14px',
                    fontSize: 12.5,
                    color: '#475569',
                  }}
                >
                  Search the fragrance database to explore more matches.
                </div>
              ) : tabState.searchLoading ? (
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    padding: '18px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    color: '#475569',
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  <Loader2 size={16} className="ar-spin" style={{ color: 'var(--ar-green)' }} />
                  <span>Searching 74,548 perfumes...</span>
                </div>
              ) : tabState.searchError ? (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 8,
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
                    <span>{tabState.searchError}</span>
                  </div>
                  <button
                    type="button"
                    className="ar-btn-secondary"
                    onClick={() =>
                      scheduleExploreSearch(activeFormId, {
                        query: tabState.searchQuery,
                        page: tabState.searchPage,
                        sort: tabState.searchSort,
                        immediate: true,
                      })
                    }
                    style={{ padding: '4px 12px', fontSize: 12, fontWeight: 700, borderColor: '#fca5a5', color: '#991b1b', background: '#ffffff' }}
                  >
                    Try Again
                  </button>
                </div>
              ) : tabState.hasSearched && tabState.searchResults.length === 0 ? (
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    padding: '16px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                  }}
                >
                  <span style={{ fontSize: 12.5, color: '#475569' }}>
                    No perfumes found for &quot;{tabState.lastSearchedQuery || tabState.searchQuery.trim()}&quot;.
                  </span>
                  <button
                    type="button"
                    className="ar-btn-secondary"
                    onClick={handleClearExploreSearch}
                    style={{ padding: '4px 10px', fontSize: 11.5, fontWeight: 600 }}
                  >
                    Clear Search
                  </button>
                </div>
              ) : tabState.searchResults.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 8,
                      fontSize: 12,
                      color: '#475569',
                    }}
                  >
                    <span>
                      Showing <strong>{tabState.searchResults.length}</strong> of{' '}
                      <strong>{(tabState.searchPagination?.total || 0).toLocaleString()}</strong> matching perfumes
                    </span>
                    {tabState.searchPagination?.totalPages > 1 && (
                      <span style={{ fontSize: 11.5, color: '#64748b' }}>
                        Page {tabState.searchPagination.page} of {tabState.searchPagination.totalPages.toLocaleString()}
                      </span>
                    )}
                  </div>

                  {tabState.searchResults.map((m, idx) => (
                    <FragranceMatchCard key={m.perfumeId || idx} match={m} idx={idx} variant="explore" />
                  ))}

                  {tabState.searchPagination?.totalPages > 1 && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 8,
                        paddingTop: 8,
                        borderTop: '1px solid #f1f5f9',
                      }}
                    >
                      <button
                        type="button"
                        className="ar-btn-secondary"
                        disabled={!tabState.searchPagination.hasPrevPage || tabState.searchPage <= 1}
                        onClick={() => handleExplorePageChange((tabState.searchPage || 1) - 1)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '5px 10px',
                          fontSize: 12,
                          fontWeight: 600,
                          opacity: !tabState.searchPagination.hasPrevPage || tabState.searchPage <= 1 ? 0.5 : 1,
                        }}
                      >
                        <ChevronLeft size={14} />
                        <span>Previous</span>
                      </button>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
                        {getExplorePageNumbers(
                          tabState.searchPagination.page || 1,
                          tabState.searchPagination.totalPages || 1
                        ).map((pNum, pIdx) =>
                          pNum === '...' ? (
                            <span key={`e-${pIdx}`} style={{ padding: '0 4px', fontSize: 12, color: '#94a3b8' }}>
                              ...
                            </span>
                          ) : (
                            <button
                              key={pNum}
                              type="button"
                              onClick={() => handleExplorePageChange(pNum)}
                              style={{
                                minWidth: 30,
                                height: 30,
                                padding: '0 8px',
                                borderRadius: 6,
                                fontSize: 12,
                                fontWeight: pNum === tabState.searchPagination.page ? 700 : 600,
                                border:
                                  pNum === tabState.searchPagination.page
                                    ? '1px solid var(--ar-green, #99C229)'
                                    : '1px solid #cbd5e1',
                                background:
                                  pNum === tabState.searchPagination.page
                                    ? 'var(--ar-green, #99C229)'
                                    : '#ffffff',
                                color: pNum === tabState.searchPagination.page ? '#ffffff' : '#334155',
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
                        disabled={!tabState.searchPagination.hasNextPage}
                        onClick={() => handleExplorePageChange((tabState.searchPage || 1) + 1)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '5px 10px',
                          fontSize: 12,
                          fontWeight: 600,
                          opacity: !tabState.searchPagination.hasNextPage ? 0.5 : 1,
                        }}
                      >
                        <span>Next</span>
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* ==================== MODAL FOOTER ==================== */}
        <div
          style={{
            padding: '0.9rem 1.5rem',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <button type="button" className="ar-btn-secondary" onClick={onClose} disabled={tabState.saving}>
            Close
          </button>

          <button
            type="button"
            className="ar-btn-primary"
            style={{
              padding: '9px 22px',
              fontWeight: 800,
              fontSize: 13.5,
              background: 'var(--ar-green, #99C229)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              border: 'none',
              borderRadius: 8,
              cursor: tabState.saving ? 'not-allowed' : 'pointer',
            }}
            onClick={handleSaveProfile}
            disabled={tabState.saving}
          >
            {tabState.saving ? (
              <span>Saving Profile...</span>
            ) : (
              <>
                <Save size={16} />
                <span>Save Fragrance Profile ({activeCtx.code} · {activeCtx.formulationId})</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
