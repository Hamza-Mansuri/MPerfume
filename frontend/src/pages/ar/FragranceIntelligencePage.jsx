import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  FlaskConical,
  Lock,
  Sparkles,
  Search,
  Plus,
  Edit2,
  Trash2,
  Archive,
  RotateCcw,
  ArrowLeft,
  Calendar,
  TrendingUp,
  Layers,
  Building2,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  X,
  Link2,
} from 'lucide-react';
import {
  addFragranceIntelligenceUsage,
  checkFragranceDuplicate,
  createFragranceIntelligence,
  deleteFragranceIntelligence,
  getFragranceIntelligenceDetail,
  getFragranceIntelligenceList,
  getFragranceIntelligenceSummary,
  getPerfumes,
  removeFragranceIntelligenceUsage,
  toggleArchiveFragranceIntelligence,
  updateFragranceIntelligence,
} from '../../lib/api.js';

const SOURCE_META = {
  PRIVATE: {
    label: 'Private Confidential',
    bg: '#fef3c7',
    color: '#92400e',
    border: '#fcd34d',
  },
  MOTIWALA_STORE: {
    label: 'Motiwala Store',
    bg: '#ecfccb',
    color: '#3f6212',
    border: '#bef264',
  },
  GLOBAL_BENCHMARK: {
    label: 'Global Benchmark',
    bg: '#e0f2fe',
    color: '#0369a1',
    border: '#bae6fd',
  },
  FRAGRANTICA: {
    label: 'Fragrantica Ref',
    bg: '#f3e8ff',
    color: '#6b21a8',
    border: '#e9d5ff',
  },
  OTHER: {
    label: 'Other Source',
    bg: '#f1f5f9',
    color: '#334155',
    border: '#cbd5e1',
  },
};

const FORMAT_OPTIONS = [
  'Perfume',
  'Attar',
  'Deo',
  'Room Freshener (R/F)',
  'Bakhoor',
  'Cosmetics (Cos)',
];

function formatDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function splitCommaTags(val = '') {
  return String(val || '')
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function SourceBadge({ sourceType, isPrivate }) {
  const meta = SOURCE_META[sourceType] || SOURCE_META.OTHER;
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '3px 9px',
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 700,
        background: meta.bg,
        color: meta.color,
        border: `1px solid ${meta.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      {isPrivate ? <Lock size={11} /> : null}
      {meta.label}
    </span>
  );
}

export default function FragranceIntelligencePage() {
  const { id: routeId } = useParams();
  const navigate = useNavigate();

  // Dashboard / Registry State
  const [summary, setSummary] = useState(null);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [loadingList, setLoadingList] = useState(false);
  const [pageError, setPageError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Filters
  const [q, setQ] = useState('');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [usageFilter, setUsageFilter] = useState('most-used');
  const [productTypeFilter, setProductTypeFilter] = useState('All');
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);

  // Detail Workspace State
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Create / Edit Modal State
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [formState, setFormState] = useState({
    displayName: '',
    internalCode: '',
    sourceType: 'PRIVATE',
    isPrivate: true,
    genderTarget: 'Unisex',
    topNotesText: '',
    heartNotesText: '',
    baseNotesText: '',
    accordsText: '',
    recommendedFormats: ['Perfume', 'Attar'],
    linkedPerfumeId: '',
    linkedReferenceName: '',
    linkedReferenceBrand: '',
    description: '',
    internalNotes: '',
    confirmDuplicate: false,
  });
  const [dupCheck, setDupCheck] = useState(null);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState('');

  // Optional local perfume lookup inside modal (strictly read-only DB lookup, no web scraping)
  const [refQuery, setRefQuery] = useState('');
  const [refResults, setRefResults] = useState([]);

  // Add Usage Modal State
  const [usageModalOpen, setUsageModalOpen] = useState(false);
  const [usageTargetFragrance, setUsageTargetFragrance] = useState(null);
  const [usageForm, setUsageForm] = useState({
    productName: '',
    entityType: 'PRODUCT',
    batchSerialNo: '',
    formulationId: '',
    supplierName: '',
    productTypes: ['Perfume'],
    usagePercentage: '',
    usedAt: new Date().toISOString().slice(0, 10),
    notesSnapshot: '',
  });
  const [savingUsage, setSavingUsage] = useState(false);
  const [usageError, setUsageError] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4200);
  };

  const loadDashboard = useCallback(async () => {
    setLoadingList(true);
    setPageError('');
    try {
      const [sumRes, listRes] = await Promise.all([
        getFragranceIntelligenceSummary(),
        getFragranceIntelligenceList({
          q,
          sourceType: sourceFilter,
          usageFilter,
          productType: productTypeFilter,
          includeArchived: showArchived,
          page,
          limit: 20,
        }),
      ]);
      setSummary(sumRes.summary || null);
      setItems(listRes.items || []);
      setPagination(listRes.pagination || { total: 0, page: 1, totalPages: 1 });
    } catch (err) {
      setPageError(err.message || 'Failed to load Fragrance Intelligence registry.');
    } finally {
      setLoadingList(false);
    }
  }, [q, sourceFilter, usageFilter, productTypeFilter, showArchived, page]);

  const loadDetail = useCallback(async (targetId) => {
    if (!targetId) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    setPageError('');
    try {
      const res = await getFragranceIntelligenceDetail(targetId);
      setDetail(res);
    } catch (err) {
      setPageError(err.message || 'Failed to load Fragrance Intelligence dossier.');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (routeId) {
      loadDetail(routeId);
    } else {
      setDetail(null);
      const timer = setTimeout(() => {
        loadDashboard();
      }, 180);
      return () => clearTimeout(timer);
    }
  }, [routeId, loadDashboard, loadDetail]);

  // Real-time duplicate check inside Create/Edit modal
  useEffect(() => {
    if (!formModalOpen) return;
    const clean = formState.displayName.trim();
    if (clean.length < 2) {
      setDupCheck(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await checkFragranceDuplicate(clean, editingRecord?._id || null);
        setDupCheck(res);
      } catch {
        setDupCheck(null);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [formState.displayName, formModalOpen, editingRecord]);

  // Optional Perfume DB lookup inside modal for manual linking
  useEffect(() => {
    if (!formModalOpen || refQuery.trim().length < 2) {
      setRefResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const data = await getPerfumes({ q: refQuery.trim(), limit: 6, sort: 'relevance' });
        setRefResults(data.perfumes || []);
      } catch {
        setRefResults([]);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [refQuery, formModalOpen]);

  const openCreateModal = () => {
    setEditingRecord(null);
    setFormState({
      displayName: '',
      internalCode: '',
      sourceType: 'PRIVATE',
      isPrivate: true,
      genderTarget: 'Unisex',
      topNotesText: '',
      heartNotesText: '',
      baseNotesText: '',
      accordsText: '',
      recommendedFormats: ['Perfume', 'Attar'],
      linkedPerfumeId: '',
      linkedReferenceName: '',
      linkedReferenceBrand: '',
      description: '',
      internalNotes: '',
      confirmDuplicate: false,
    });
    setRefQuery('');
    setRefResults([]);
    setDupCheck(null);
    setFormError('');
    setFormModalOpen(true);
  };

  const openEditModal = (rec) => {
    setEditingRecord(rec);
    setFormState({
      displayName: rec.displayName || '',
      internalCode: rec.internalCode || '',
      sourceType: rec.sourceType || 'PRIVATE',
      isPrivate: Boolean(rec.isPrivate),
      genderTarget: rec.genderTarget || 'Unisex',
      topNotesText: (rec.notes?.top || []).join(', '),
      heartNotesText: (rec.notes?.heart || []).join(', '),
      baseNotesText: (rec.notes?.base || []).join(', '),
      accordsText: (rec.accords || []).join(', '),
      recommendedFormats: rec.recommendedFormats || [],
      linkedPerfumeId: rec.linkedPerfumeId?._id || rec.linkedPerfumeId || '',
      linkedReferenceName: rec.linkedReferenceName || '',
      linkedReferenceBrand: rec.linkedReferenceBrand || '',
      description: rec.description || '',
      internalNotes: rec.internalNotes || '',
      confirmDuplicate: false,
    });
    setRefQuery('');
    setRefResults([]);
    setDupCheck(null);
    setFormError('');
    setFormModalOpen(true);
  };

  const handleSaveFragrance = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!formState.displayName.trim()) {
      setFormError('Fragrance display name is required.');
      return;
    }

    const payload = {
      displayName: formState.displayName.trim(),
      internalCode: formState.internalCode.trim() || undefined,
      sourceType: formState.sourceType,
      isPrivate: formState.isPrivate,
      genderTarget: formState.genderTarget,
      notes: {
        top: splitCommaTags(formState.topNotesText),
        heart: splitCommaTags(formState.heartNotesText),
        base: splitCommaTags(formState.baseNotesText),
      },
      accords: splitCommaTags(formState.accordsText),
      recommendedFormats: formState.recommendedFormats,
      linkedPerfumeId: formState.linkedPerfumeId || null,
      linkedReferenceName: formState.linkedReferenceName.trim(),
      linkedReferenceBrand: formState.linkedReferenceBrand.trim(),
      description: formState.description.trim(),
      internalNotes: formState.internalNotes.trim(),
      confirmDuplicate: formState.confirmDuplicate,
    };

    setSavingForm(true);
    try {
      if (editingRecord) {
        const res = await updateFragranceIntelligence(editingRecord._id, payload);
        showToast(`✓ Updated "${res.fragrance?.displayName}" — historical links preserved.`);
        setFormModalOpen(false);
        if (routeId) {
          setDetail(res);
        } else {
          loadDashboard();
        }
      } else {
        const res = await createFragranceIntelligence(payload);
        showToast(`🧪 Created Fragrance Intelligence "${res.fragrance?.displayName}" (${res.fragrance?.internalCode}).`);
        setFormModalOpen(false);
        loadDashboard();
      }
    } catch (err) {
      if (err?.code === 'DUPLICATE_NORMALIZED_FRAGRANCE' && err.existing) {
        setFormError(
          `${err.message} Click "Open Existing Record" below or enable override if truly intentional.`
        );
        setDupCheck((prev) => ({ ...(prev || {}), exactMatches: [err.existing] }));
      } else {
        setFormError(err.message || 'Failed to save fragrance.');
      }
    } finally {
      setSavingForm(false);
    }
  };

  const openUsageModal = (frag) => {
    setUsageTargetFragrance(frag);
    setUsageForm({
      productName: frag.displayName || '',
      entityType: 'PRODUCT',
      batchSerialNo: '',
      formulationId: '',
      supplierName: '',
      productTypes: frag.recommendedFormats?.length ? [...frag.recommendedFormats] : ['Perfume'],
      usagePercentage: '',
      usedAt: new Date().toISOString().slice(0, 10),
      notesSnapshot: '',
    });
    setUsageError('');
    setUsageModalOpen(true);
  };

  const handleSaveUsage = async (e) => {
    e.preventDefault();
    if (!usageTargetFragrance) return;
    setUsageError('');
    if (!usageForm.productName.trim() && !usageForm.batchSerialNo.trim()) {
      setUsageError('Enter a product name or CNO batch serial.');
      return;
    }
    setSavingUsage(true);
    try {
      const payload = {
        productName: usageForm.productName.trim(),
        entityType: usageForm.entityType,
        batchSerialNo: usageForm.batchSerialNo.trim(),
        formulationId: usageForm.formulationId.trim(),
        supplierName: usageForm.supplierName.trim(),
        productTypes: usageForm.productTypes,
        usagePercentage: usageForm.usagePercentage === '' ? null : Number(usageForm.usagePercentage),
        usedAt: usageForm.usedAt || new Date().toISOString(),
        notesSnapshot: usageForm.notesSnapshot.trim(),
        source: 'MANUAL',
      };
      const res = await addFragranceIntelligenceUsage(usageTargetFragrance._id, payload);
      showToast(`✓ Recorded usage link for "${usageTargetFragrance.displayName}".`);
      setUsageModalOpen(false);
      if (routeId) {
        setDetail(res);
      } else {
        loadDashboard();
      }
    } catch (err) {
      setUsageError(err.message || 'Failed to add usage record.');
    } finally {
      setSavingUsage(false);
    }
  };

  const handleRemoveUsage = async (fragranceId, usageId) => {
    try {
      const res = await removeFragranceIntelligenceUsage(fragranceId, usageId);
      showToast('Removed usage link and recalculated metrics.');
      setDetail(res);
    } catch (err) {
      showToast(`Error: ${err.message}`);
    }
  };

  const handleArchiveToggle = async (frag) => {
    try {
      const nextArchived = !frag.isArchived;
      const res = await toggleArchiveFragranceIntelligence(frag._id, nextArchived);
      showToast(
        nextArchived
          ? `Archived "${frag.displayName}" cleanly (history preserved).`
          : `Restored "${frag.displayName}" to active registry.`
      );
      if (routeId) {
        setDetail(res);
      } else {
        loadDashboard();
      }
    } catch (err) {
      showToast(`Error: ${err.message}`);
    }
  };

  const handleSafeDelete = async (frag) => {
    try {
      const res = await deleteFragranceIntelligence(frag._id);
      showToast(res.message || `Deleted "${frag.displayName}".`);
      if (routeId) {
        navigate('/ar/fragrance-intelligence');
      } else {
        loadDashboard();
      }
    } catch (err) {
      if (err?.code === 'LINKED_USAGES_EXIST') {
        const archiveRes = await deleteFragranceIntelligence(frag._id, { archive: true });
        showToast(archiveRes.message || `Linked usages found — archived "${frag.displayName}" safely.`);
        if (routeId) {
          loadDetail(frag._id);
        } else {
          loadDashboard();
        }
      } else {
        showToast(`Error: ${err.message}`);
      }
    }
  };

  // ---------------------------------------------------------------------------
  // DETAIL WORKSPACE VIEW (/ar/fragrance-intelligence/:id)
  // ---------------------------------------------------------------------------
  if (routeId) {
    const frag = detail?.fragrance;
    const analytics = detail?.analytics || {};
    const usages = detail?.usages || [];
    const relatedSamples = detail?.relatedSamples || [];
    const relatedSuppliers = detail?.relatedSuppliers || [];
    const timeline = detail?.timeline || [];

    return (
      <div className="ar-page">
        {toastMsg && (
          <div
            style={{
              position: 'fixed',
              bottom: 24,
              right: 24,
              zIndex: 999,
              background: '#191410',
              color: '#fff',
              padding: '10px 16px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
            }}
          >
            {toastMsg}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <button
            type="button"
            className="ar-btn-secondary"
            onClick={() => navigate('/ar/fragrance-intelligence')}
          >
            <ArrowLeft size={16} />
            <span>Back to Fragrance Intelligence</span>
          </button>

          {frag && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => openEditModal(frag)}
              >
                <Edit2 size={15} />
                <span>Edit Profile &amp; Notes</span>
              </button>
              <button
                type="button"
                className="ar-btn-primary"
                onClick={() => openUsageModal(frag)}
              >
                <Plus size={15} />
                <span>Log Product Usage</span>
              </button>
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => handleArchiveToggle(frag)}
              >
                <Archive size={15} />
                <span>{frag.isArchived ? 'Restore' : 'Archive'}</span>
              </button>
              <button
                type="button"
                className="ar-btn-secondary"
                style={{ color: '#b91c1c' }}
                onClick={() => handleSafeDelete(frag)}
              >
                <Trash2 size={15} />
                <span>{usages.length > 0 ? 'Safe Delete' : 'Delete'}</span>
              </button>
            </div>
          )}
        </div>

        {loadingDetail && (
          <div className="ar-card" style={{ padding: 36, textAlign: 'center', color: 'var(--ar-text-muted)' }}>
            Loading Fragrance Intelligence dossier...
          </div>
        )}

        {!loadingDetail && pageError && (
          <div className="ar-card" style={{ padding: 24, color: '#b91c1c' }}>
            {pageError}
          </div>
        )}

        {!loadingDetail && frag && (
          <div style={{ display: 'grid', gap: 18 }}>
            {/* Dossier Header Card */}
            <div className="ar-card" style={{ padding: '24px 26px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
                    <span
                      style={{
                        fontFamily: 'monospace',
                        fontSize: 12,
                        fontWeight: 700,
                        padding: '3px 9px',
                        borderRadius: 6,
                        background: '#f1f5f9',
                        color: '#0f172a',
                      }}
                    >
                      {frag.internalCode || 'FI-INTERNAL'}
                    </span>
                    <SourceBadge sourceType={frag.sourceType} isPrivate={frag.isPrivate} />
                    {frag.isArchived && (
                      <span
                        style={{
                          padding: '3px 9px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          background: '#fee2e2',
                          color: '#991b1b',
                        }}
                      >
                        Archived
                      </span>
                    )}
                    <span style={{ fontSize: 12, color: 'var(--ar-text-muted)' }}>
                      Target: <strong>{frag.genderTarget || 'Unisex'}</strong>
                    </span>
                  </div>

                  <h1 style={{ margin: '4px 0 6px', fontSize: 28, color: 'var(--ar-text-main)' }}>
                    {frag.displayName}
                  </h1>

                  {(frag.linkedReferenceName || frag.linkedPerfumeId) && (
                    <div style={{ fontSize: 13, color: 'var(--ar-text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Link2 size={14} />
                      <span>
                        Reference Link:{' '}
                        <strong>
                          {frag.linkedReferenceName || frag.linkedPerfumeId?.name}
                          {frag.linkedReferenceBrand || frag.linkedPerfumeId?.brand
                            ? ` (${frag.linkedReferenceBrand || frag.linkedPerfumeId?.brand})`
                            : ''}
                        </strong>
                      </span>
                      {frag.linkedPerfumeId?.slug && (
                        <Link
                          to={`/perfumes/${frag.linkedPerfumeId.slug}`}
                          target="_blank"
                          style={{ color: 'var(--ar-green-dark)', fontWeight: 700, marginLeft: 4 }}
                        >
                          View Catalog Ref <ExternalLink size={12} style={{ display: 'inline' }} />
                        </Link>
                      )}
                    </div>
                  )}

                  {frag.description && (
                    <p style={{ margin: '10px 0 0', color: 'var(--ar-text-muted)', maxWidth: 740, fontSize: 14 }}>
                      {frag.description}
                    </p>
                  )}
                </div>

                <div style={{ minWidth: 0, flex: '1 1 200px', display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
                  <div style={{ fontSize: 11, color: 'var(--ar-text-sub)', textTransform: 'uppercase', fontWeight: 700 }}>
                    Applicable Formats
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {(frag.recommendedFormats?.length
                      ? frag.recommendedFormats
                      : analytics.productTypes || []
                    ).length > 0 ? (
                      (frag.recommendedFormats?.length
                        ? frag.recommendedFormats
                        : analytics.productTypes
                      ).map((fmt) => (
                        <span
                          key={fmt}
                          style={{
                            padding: '4px 10px',
                            borderRadius: 8,
                            fontSize: 12,
                            fontWeight: 600,
                            background: 'var(--ar-green-light)',
                            color: 'var(--ar-green-dark)',
                          }}
                        >
                          {fmt}
                        </span>
                      ))
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--ar-text-muted)' }}>Any format</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Analytics Metrics Row */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                  gap: 12,
                  marginTop: 20,
                  paddingTop: 18,
                  borderTop: '1px solid var(--ar-border)',
                }}
              >
                <div className="ar-mini-kpi">
                  <small style={{ color: 'var(--ar-text-muted)', fontWeight: 700, fontSize: 11 }}>
                    USAGE COUNT
                  </small>
                  <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--ar-text-main)', marginTop: 4 }}>
                    Used in {analytics.usageCount || 0} formulation{analytics.usageCount === 1 ? '' : 's'}
                  </div>
                </div>

                <div className="ar-mini-kpi">
                  <small style={{ color: 'var(--ar-text-muted)', fontWeight: 700, fontSize: 11 }}>
                    USAGE FREQUENCY
                  </small>
                  <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--ar-green-dark)', marginTop: 4 }}>
                    {analytics.usageFrequency || 0}%
                    <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--ar-text-muted)', marginLeft: 6 }}>
                      of {analytics.denominatorCount || 1} total
                    </span>
                  </div>
                </div>

                <div className="ar-mini-kpi">
                  <small style={{ color: 'var(--ar-text-muted)', fontWeight: 700, fontSize: 11 }}>
                    CONCENTRATION
                  </small>
                  <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--ar-text-main)', marginTop: 4 }}>
                    {analytics.avgConcentration !== null && analytics.avgConcentration !== undefined
                      ? `${analytics.avgConcentration}% avg`
                      : analytics.usageCount > 0
                      ? 'Recorded'
                      : '—'}
                  </div>
                  {analytics.concentrationCount > 0 && (
                    <small style={{ color: 'var(--ar-text-muted)', fontSize: 11 }}>
                      From {analytics.concentrationCount} quantified log(s)
                    </small>
                  )}
                </div>

                <div className="ar-mini-kpi">
                  <small style={{ color: 'var(--ar-text-muted)', fontWeight: 700, fontSize: 11 }}>
                    FIRST USED
                  </small>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 6 }}>
                    {formatDate(analytics.firstUsed)}
                  </div>
                </div>

                <div className="ar-mini-kpi">
                  <small style={{ color: 'var(--ar-text-muted)', fontWeight: 700, fontSize: 11 }}>
                    LAST USED
                  </small>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 6 }}>
                    {formatDate(analytics.lastUsed)}
                  </div>
                </div>
              </div>
            </div>

            {/* Notes, Accords & Confidential Internal Notes */}
            <div className="ar-card" style={{ padding: 22 }}>
              <h2 style={{ margin: '0 0 14px', fontSize: 17 }}>
                Olfactory Notes, Accords &amp; Confidential Intelligence
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
                <div style={{ padding: 12, borderRadius: 10, background: '#fffbeb', border: '1px solid #fde68a' }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#92400e', marginBottom: 6 }}>
                    TOP NOTES
                  </div>
                  <div style={{ fontSize: 13, color: '#1e293b' }}>
                    {frag.notes?.top?.length ? frag.notes.top.join(' · ') : 'Not specified yet'}
                  </div>
                </div>

                <div style={{ padding: 12, borderRadius: 10, background: '#fdf2f8', border: '1px solid #fbcfe8' }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#9d174d', marginBottom: 6 }}>
                    HEART NOTES
                  </div>
                  <div style={{ fontSize: 13, color: '#1e293b' }}>
                    {frag.notes?.heart?.length ? frag.notes.heart.join(' · ') : 'Not specified yet'}
                  </div>
                </div>

                <div style={{ padding: 12, borderRadius: 10, background: '#ecfdf5', border: '1px solid #a7f3d0' }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#065f46', marginBottom: 6 }}>
                    BASE NOTES
                  </div>
                  <div style={{ fontSize: 13, color: '#1e293b' }}>
                    {frag.notes?.base?.length ? frag.notes.base.join(' · ') : 'Not specified yet'}
                  </div>
                </div>

                <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#475569', marginBottom: 6 }}>
                    MAIN ACCORDS
                  </div>
                  <div style={{ fontSize: 13, color: '#1e293b' }}>
                    {frag.accords?.length ? frag.accords.join(' · ') : 'Not specified yet'}
                  </div>
                </div>
              </div>

              {frag.internalNotes && (
                <div
                  style={{
                    marginTop: 14,
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: 'var(--ar-gold-light)',
                    border: '1px solid var(--ar-gold-border)',
                    fontSize: 13,
                    color: '#451a03',
                  }}
                >
                  <strong>Confidential R&amp;D Notes:</strong> {frag.internalNotes}
                </div>
              )}
            </div>

            {/* Used In Products / Formulations Table */}
            <div className="ar-card" style={{ padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                <h2 style={{ margin: 0, fontSize: 17 }}>
                  Used In Products &amp; Formulations ({usages.length})
                </h2>
                <button
                  type="button"
                  className="ar-btn-primary"
                  onClick={() => openUsageModal(frag)}
                  style={{ padding: '7px 14px', fontSize: 13 }}
                >
                  <Plus size={14} />
                  <span>Add Usage</span>
                </button>
              </div>

              {usages.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--ar-text-muted)', fontSize: 14 }}>
                  No linked formulations or products recorded yet. Save stock in Add Stock with this
                  fragrance or click &quot;Add Usage&quot;.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="ar-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--ar-border)', textAlign: 'left', fontSize: 12, color: 'var(--ar-text-muted)' }}>
                        <th style={{ padding: '10px 8px' }}>Product / Formulation</th>
                        <th style={{ padding: '10px 8px' }}>Batch &amp; Supplier</th>
                        <th style={{ padding: '10px 8px' }}>Formats</th>
                        <th style={{ padding: '10px 8px' }}>Usage</th>
                        <th style={{ padding: '10px 8px' }}>Source</th>
                        <th style={{ padding: '10px 8px' }}>Date</th>
                        <th style={{ padding: '10px 8px', textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usages.map((u) => (
                        <tr key={u._id} style={{ borderBottom: '1px solid var(--ar-border)', fontSize: 13 }}>
                          <td style={{ padding: '10px 8px' }}>
                            <strong>{u.productName || frag.displayName}</strong>
                            {u.formulationId && (
                              <div style={{ fontSize: 11, fontFamily: 'monospace', color: 'var(--ar-green-dark)' }}>
                                {u.formulationId}
                                {u.formulationCode ? ` · Code ${u.formulationCode}` : ''}
                              </div>
                            )}
                            {u.notesSnapshot && (
                              <div style={{ fontSize: 11, color: 'var(--ar-text-muted)' }}>{u.notesSnapshot}</div>
                            )}
                          </td>
                          <td style={{ padding: '10px 8px' }}>
                            <div>{u.batchSerialNo || '—'}</div>
                            {u.supplierName && (
                              <small style={{ color: 'var(--ar-text-muted)' }}>{u.supplierName}</small>
                            )}
                          </td>
                          <td style={{ padding: '10px 8px' }}>
                            {u.productTypes?.length ? u.productTypes.join(', ') : '—'}
                          </td>
                          <td style={{ padding: '10px 8px', fontWeight: 700 }}>
                            {u.usagePercentage !== null && u.usagePercentage !== undefined
                              ? `${u.usagePercentage}%`
                              : 'Recorded'}
                          </td>
                          <td style={{ padding: '10px 8px' }}>
                            <span
                              style={{
                                fontSize: 11,
                                padding: '2px 7px',
                                borderRadius: 6,
                                background: '#f1f5f9',
                                fontWeight: 600,
                              }}
                            >
                              {u.source}
                            </span>
                          </td>
                          <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                            {formatDate(u.usedAt)}
                          </td>
                          <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                            <button
                              type="button"
                              className="ar-btn-secondary"
                              style={{ padding: '4px 8px', fontSize: 12, color: '#b91c1c' }}
                              onClick={() => handleRemoveUsage(frag._id, u._id)}
                              title="Unlink usage record"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Related Samples & Suppliers + Timeline */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: 18 }}>
              <div className="ar-card" style={{ padding: 22 }}>
                <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>
                  Related CNO Samples &amp; Suppliers
                </h2>
                {relatedSamples.length === 0 && relatedSuppliers.length === 0 ? (
                  <p style={{ color: 'var(--ar-text-muted)', fontSize: 13 }}>
                    No CNO sample batches linked yet.
                  </p>
                ) : (
                  <div style={{ display: 'grid', gap: 12 }}>
                    {relatedSuppliers.length > 0 && (
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ar-text-muted)', marginBottom: 6 }}>
                          SUPPLIERS ({relatedSuppliers.length})
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {relatedSuppliers.map((sup) => (
                            <span
                              key={sup.supplierName}
                              style={{
                                padding: '5px 10px',
                                borderRadius: 8,
                                background: '#f8fafc',
                                border: '1px solid var(--ar-border)',
                                fontSize: 12,
                              }}
                            >
                              <strong>{sup.supplierName}</strong> ({sup.usageCount})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {relatedSamples.map((s) => (
                      <div
                        key={s._id}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          border: '1px solid var(--ar-border)',
                          background: '#fffcf7',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ fontSize: 13 }}>{s.serialNo}</strong>
                          <span style={{ fontSize: 11, color: 'var(--ar-green-dark)', fontWeight: 700 }}>
                            {s.lifecycleStatus}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--ar-text-muted)', marginTop: 2 }}>
                          Supplier: {s.supplierName || '—'} · Date: {formatDate(s.sampleDate)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="ar-card" style={{ padding: 22 }}>
                <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>Intelligence Timeline</h2>
                <div style={{ display: 'grid', gap: 10 }}>
                  {timeline.map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        borderLeft: `3px solid ${ev.type === 'CREATED' ? 'var(--ar-gold)' : 'var(--ar-green)'}`,
                        paddingLeft: 12,
                        paddingTop: 2,
                        paddingBottom: 2,
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ar-text-main)' }}>
                        {ev.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ar-text-muted)' }}>
                        {ev.subtitle}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ar-text-sub)', marginTop: 2 }}>
                        {formatDate(ev.timestamp)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modals also mount cleanly on detail page */}
        {formModalOpen && renderFormModal()}
        {usageModalOpen && renderUsageModal()}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // SHARED MODALS RENDERERS
  // ---------------------------------------------------------------------------
  function renderFormModal() {
    return (
      <div className="ar-modal-backdrop" onClick={() => setFormModalOpen(false)}>
        <div
          className="ar-modal-card"
          style={{ maxWidth: 680, width: '95%' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="ar-modal-header">
            <div>
              <h3 style={{ margin: 0 }}>
                {editingRecord
                  ? `Edit Fragrance Intelligence — ${editingRecord.displayName}`
                  : 'Create Confidential Fragrance Intelligence Record'}
              </h3>
              <small style={{ color: 'var(--ar-text-muted)' }}>
                Private names are stored securely inside Motiwala AR and never searched externally.
              </small>
            </div>
            <button
              type="button"
              className="ar-icon-action"
              onClick={() => setFormModalOpen(false)}
            >
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleSaveFragrance} className="ar-modal-body" style={{ maxHeight: '78vh', overflowY: 'auto', display: 'grid', gap: 14 }}>
            {formError && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: 13,
                }}
              >
                {formError}
              </div>
            )}

            <div className="ar-grid-2" style={{ gap: 12 }}>
              <div className="ar-field">
                <label className="ar-label">
                  Fragrance Name <span className="req">*</span>
                </label>
                <input
                  type="text"
                  className="ar-input"
                  value={formState.displayName}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, displayName: e.target.value, confirmDuplicate: false }))
                  }
                  placeholder="e.g. Motiwala Oud 07, Amber Noir"
                  required
                />
              </div>

              <div className="ar-field">
                <label className="ar-label">Internal Code (Optional)</label>
                <input
                  type="text"
                  className="ar-input"
                  value={formState.internalCode}
                  onChange={(e) => setFormState((s) => ({ ...s, internalCode: e.target.value }))}
                  placeholder="Auto (FI-2026-...)"
                />
              </div>
            </div>

            {/* Duplicate & Similarity Warning Box */}
            {dupCheck?.exactMatches?.length > 0 && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: '#fffbeb',
                  border: '1px solid #fcd34d',
                  fontSize: 12,
                  color: '#92400e',
                }}
              >
                <div>
                  <strong>Existing fragrance found: {dupCheck.exactMatches[0].displayName}</strong> (
                  {dupCheck.exactMatches[0].internalCode})
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="ar-btn-secondary"
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => {
                      setFormModalOpen(false);
                      navigate(`/ar/fragrance-intelligence/${dupCheck.exactMatches[0]._id}`);
                    }}
                  >
                    Open Existing Record
                  </button>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formState.confirmDuplicate}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, confirmDuplicate: e.target.checked }))
                      }
                    />
                    <span>Create separate entry anyway</span>
                  </label>
                </div>
              </div>
            )}

            {dupCheck?.similarMatches?.length > 0 && !dupCheck?.exactMatches?.length && (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  fontSize: 12,
                  color: '#475569',
                }}
              >
                Similar existing names (kept separate unless linked):{' '}
                {dupCheck.similarMatches.map((m) => m.displayName).join(', ')}
              </div>
            )}

            <div className="ar-grid-3" style={{ gap: 12 }}>
              <div className="ar-field">
                <label className="ar-label">Source Classification</label>
                <select
                  className="ar-input"
                  value={formState.sourceType}
                  onChange={(e) => {
                    const nextSrc = e.target.value;
                    setFormState((s) => ({
                      ...s,
                      sourceType: nextSrc,
                      isPrivate: nextSrc === 'PRIVATE' ? true : s.isPrivate,
                    }));
                  }}
                >
                  <option value="PRIVATE">Private Confidential</option>
                  <option value="MOTIWALA_STORE">Motiwala Store</option>
                  <option value="GLOBAL_BENCHMARK">Global Benchmark</option>
                  <option value="FRAGRANTICA">Fragrantica Reference</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div className="ar-field">
                <label className="ar-label">Target Audience</label>
                <select
                  className="ar-input"
                  value={formState.genderTarget}
                  onChange={(e) => setFormState((s) => ({ ...s, genderTarget: e.target.value }))}
                >
                  <option value="Unisex">Unisex</option>
                  <option value="Men">Men</option>
                  <option value="Women">Women</option>
                </select>
              </div>

              <div className="ar-field" style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 8 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={formState.isPrivate}
                    onChange={(e) => setFormState((s) => ({ ...s, isPrivate: e.target.checked }))}
                  />
                  <span>Keep Confidential (Private)</span>
                </label>
              </div>
            </div>

            <div className="ar-field">
              <label className="ar-label">Applicable Formats</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {FORMAT_OPTIONS.map((fmt) => {
                  const active = formState.recommendedFormats.includes(fmt);
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() =>
                        setFormState((s) => ({
                          ...s,
                          recommendedFormats: active
                            ? s.recommendedFormats.filter((f) => f !== fmt)
                            : [...s.recommendedFormats, fmt],
                        }))
                      }
                      style={{
                        padding: '5px 11px',
                        borderRadius: 8,
                        border: `1px solid ${active ? 'var(--ar-green)' : 'var(--ar-border-input)'}`,
                        background: active ? 'var(--ar-green-light)' : '#fff',
                        color: active ? 'var(--ar-green-dark)' : 'var(--ar-text-muted)',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {active ? '✓ ' : ''}
                      {fmt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="ar-grid-2" style={{ gap: 12 }}>
              <div className="ar-field">
                <label className="ar-label">Top Notes (comma-separated)</label>
                <input
                  type="text"
                  className="ar-input"
                  value={formState.topNotesText}
                  onChange={(e) => setFormState((s) => ({ ...s, topNotesText: e.target.value }))}
                  placeholder="Bergamot, Saffron, Pineapple"
                />
              </div>
              <div className="ar-field">
                <label className="ar-label">Heart Notes (comma-separated)</label>
                <input
                  type="text"
                  className="ar-input"
                  value={formState.heartNotesText}
                  onChange={(e) => setFormState((s) => ({ ...s, heartNotesText: e.target.value }))}
                  placeholder="Taif Rose, Jasmine, Birch"
                />
              </div>
              <div className="ar-field">
                <label className="ar-label">Base Notes (comma-separated)</label>
                <input
                  type="text"
                  className="ar-input"
                  value={formState.baseNotesText}
                  onChange={(e) => setFormState((s) => ({ ...s, baseNotesText: e.target.value }))}
                  placeholder="Cambodian Oud, Ambergris, Musk"
                />
              </div>
              <div className="ar-field">
                <label className="ar-label">Main Accords (comma-separated)</label>
                <input
                  type="text"
                  className="ar-input"
                  value={formState.accordsText}
                  onChange={(e) => setFormState((s) => ({ ...s, accordsText: e.target.value }))}
                  placeholder="Woody, Amber, Warm Spicy"
                />
              </div>
            </div>

            {/* Optional Local Benchmark / Perfume Reference Picker */}
            <div className="ar-field" style={{ padding: 12, borderRadius: 10, background: '#fafaf9', border: '1px solid var(--ar-border)' }}>
              <label className="ar-label">Optional Reference Inspiration (Never replaces private name)</label>
              <div className="ar-grid-2" style={{ gap: 10 }}>
                <input
                  type="text"
                  className="ar-input"
                  value={formState.linkedReferenceName}
                  onChange={(e) => setFormState((s) => ({ ...s, linkedReferenceName: e.target.value }))}
                  placeholder="Optional reference name (e.g. Aventus)"
                />
                <input
                  type="text"
                  className="ar-input"
                  value={refQuery}
                  onChange={(e) => setRefQuery(e.target.value)}
                  placeholder="Search 74k local DB to link ID..."
                />
              </div>
              {refResults.length > 0 && (
                <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {refResults.map((p) => (
                    <button
                      key={p._id}
                      type="button"
                      className="ar-btn-secondary"
                      style={{ padding: '4px 9px', fontSize: 11 }}
                      onClick={() => {
                        setFormState((s) => ({
                          ...s,
                          linkedPerfumeId: p._id,
                          linkedReferenceName: p.name,
                          linkedReferenceBrand: p.brand || '',
                        }));
                        setRefResults([]);
                        setRefQuery('');
                      }}
                    >
                      Link {p.name} ({p.brand})
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="ar-field">
              <label className="ar-label">Confidential R&amp;D Notes &amp; Description</label>
              <textarea
                className="ar-input"
                rows={2}
                value={formState.internalNotes}
                onChange={(e) => setFormState((s) => ({ ...s, internalNotes: e.target.value }))}
                placeholder="Internal blending guidance, maceration observations, oil ratio targets..."
              />
            </div>

            <div className="ar-modal-footer" style={{ padding: '12px 0 0', background: 'transparent', borderTop: 'none', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => setFormModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="ar-btn-primary" disabled={savingForm}>
                <CheckCircle2 size={15} />
                <span>{savingForm ? 'Saving...' : editingRecord ? 'Save Changes' : 'Create Fragrance'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  function renderUsageModal() {
    return (
      <div className="ar-modal-backdrop" onClick={() => setUsageModalOpen(false)}>
        <div
          className="ar-modal-card"
          style={{ maxWidth: 540, width: '95%' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="ar-modal-header">
            <div>
              <h3 style={{ margin: 0 }}>
                Record Product / Formulation Usage
              </h3>
              <small style={{ color: 'var(--ar-text-muted)' }}>
                Fragrance: <strong>{usageTargetFragrance?.displayName}</strong>
              </small>
            </div>
            <button type="button" className="ar-icon-action" onClick={() => setUsageModalOpen(false)}>
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleSaveUsage} className="ar-modal-body" style={{ display: 'grid', gap: 12 }}>
            {usageError && (
              <div style={{ padding: 10, borderRadius: 8, background: '#fef2f2', color: '#b91c1c', fontSize: 13 }}>
                {usageError}
              </div>
            )}

            <div className="ar-field">
              <label className="ar-label">
                Product / Formulation Name <span className="req">*</span>
              </label>
              <input
                type="text"
                className="ar-input"
                value={usageForm.productName}
                onChange={(e) => setUsageForm((u) => ({ ...u, productName: e.target.value }))}
                placeholder="e.g. Royal Wedding Attar"
                required
              />
            </div>

            <div className="ar-grid-2" style={{ gap: 12 }}>
              <div className="ar-field">
                <label className="ar-label">CNO Batch Serial (Optional)</label>
                <input
                  type="text"
                  className="ar-input"
                  value={usageForm.batchSerialNo}
                  onChange={(e) => setUsageForm((u) => ({ ...u, batchSerialNo: e.target.value }))}
                  placeholder="e.g. CNO-2026-0021"
                />
              </div>
              <div className="ar-field">
                <label className="ar-label">Supplier Name (Optional)</label>
                <input
                  type="text"
                  className="ar-input"
                  value={usageForm.supplierName}
                  onChange={(e) => setUsageForm((u) => ({ ...u, supplierName: e.target.value }))}
                  placeholder="e.g. Givaudan"
                />
              </div>
            </div>

            <div className="ar-grid-2" style={{ gap: 12 }}>
              <div className="ar-field">
                <label className="ar-label">Concentration % (Optional)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  className="ar-input"
                  value={usageForm.usagePercentage}
                  onChange={(e) => setUsageForm((u) => ({ ...u, usagePercentage: e.target.value }))}
                  placeholder="Leave blank if unquantified"
                />
              </div>
              <div className="ar-field">
                <label className="ar-label">Usage Date</label>
                <input
                  type="date"
                  className="ar-input"
                  value={usageForm.usedAt}
                  onChange={(e) => setUsageForm((u) => ({ ...u, usedAt: e.target.value }))}
                />
              </div>
            </div>

            <div className="ar-field">
              <label className="ar-label">Usage Notes</label>
              <input
                type="text"
                className="ar-input"
                value={usageForm.notesSnapshot}
                onChange={(e) => setUsageForm((u) => ({ ...u, notesSnapshot: e.target.value }))}
                placeholder="Batch context, dilution notes, or format observations"
              />
            </div>

            <div className="ar-modal-footer" style={{ padding: '12px 0 0', background: 'transparent', borderTop: 'none', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => setUsageModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="ar-btn-primary" disabled={savingUsage}>
                <CheckCircle2 size={15} />
                <span>{savingUsage ? 'Recording...' : 'Save Usage Link'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // MAIN DASHBOARD / REGISTRY VIEW (/ar/fragrance-intelligence)
  // ---------------------------------------------------------------------------
  return (
    <div className="ar-page">
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            zIndex: 999,
            background: '#191410',
            color: '#fff',
            padding: '10px 16px',
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 600,
            boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* Page Header */}
      <div
        className="ar-page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 14,
          marginBottom: 20,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '3px 9px',
                borderRadius: 999,
                background: 'var(--ar-gold-light)',
                border: '1px solid var(--ar-gold-border)',
                fontSize: 11,
                fontWeight: 800,
                color: '#78350f',
              }}
            >
              <Lock size={11} /> CONFIDENTIAL INTERNAL LAYER
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: 26, color: 'var(--ar-text-main)', display: 'flex', alignItems: 'center', gap: 10 }}>
            <FlaskConical size={24} style={{ color: 'var(--ar-green)' }} />
            <span>Fragrance Intelligence</span>
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--ar-text-muted)', fontSize: 14 }}>
            Internal intelligence registry tracking store, benchmark, and private confidential
            fragrances across Motiwala formulations.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="ar-btn-primary" onClick={openCreateModal}>
            <Plus size={16} />
            <span>New Private Fragrance</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))',
          gap: 14,
          marginBottom: 20,
        }}
      >
        <div className="ar-card" style={{ padding: '16px 18px' }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ar-text-muted)', textTransform: 'uppercase' }}>
            Total Fragrances
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4, color: 'var(--ar-text-main)' }}>
            {summary?.totalFragrances ?? '—'}
          </div>
          <small style={{ color: 'var(--ar-text-muted)' }}>
            Active internal master records
          </small>
        </div>

        <div className="ar-card" style={{ padding: '16px 18px' }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: '#92400e', textTransform: 'uppercase' }}>
            Private Fragrances
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4, color: '#92400e' }}>
            {summary?.privateFragrances ?? '—'}
          </div>
          <small style={{ color: 'var(--ar-text-muted)' }}>Proprietary Motiwala blends</small>
        </div>

        <div
          className="ar-card"
          style={{
            padding: '16px 18px',
            cursor: summary?.mostUsed ? 'pointer' : 'default',
          }}
          onClick={() =>
            summary?.mostUsed && navigate(`/ar/fragrance-intelligence/${summary.mostUsed._id}`)
          }
        >
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ar-green-dark)', textTransform: 'uppercase' }}>
            Most Used Fragrance
          </div>
          <div style={{ fontSize: 18, fontWeight: 800, marginTop: 6, color: 'var(--ar-text-main)' }}>
            {summary?.mostUsed?.displayName || 'No usage yet'}
          </div>
          <small style={{ color: 'var(--ar-green-dark)', fontWeight: 700 }}>
            {summary?.mostUsed
              ? `Used in ${summary.mostUsed.usageCount} formulation(s) (${summary.mostUsed.usageFrequency}%)`
              : 'Add stock to begin tracking'}
          </small>
        </div>

        <div className="ar-card" style={{ padding: '16px 18px' }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ar-text-muted)', textTransform: 'uppercase' }}>
            Formulations Linked
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4, color: 'var(--ar-text-main)' }}>
            {summary?.productsUsingFragrances ?? '—'}
          </div>
          <small style={{ color: 'var(--ar-text-muted)' }}>
            {summary?.totalUsageRecords ?? 0} total usage link(s)
          </small>
        </div>

        <div className="ar-card" style={{ padding: '16px 18px' }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ar-text-muted)', textTransform: 'uppercase' }}>
            Recently Added (30d)
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4, color: 'var(--ar-text-main)' }}>
            {summary?.recentlyAddedCount ?? '—'}
          </div>
          <small style={{ color: 'var(--ar-text-muted)' }}>
            {summary?.recentlyAdded?.[0]?.displayName
              ? `Latest: ${summary.recentlyAdded[0].displayName}`
              : 'Ready for intake'}
          </small>
        </div>
      </div>

      {/* Top Ranked Leaderboard Strip */}
      {summary?.topUsedFragrances?.length > 0 && (
        <div className="ar-card" style={{ padding: '16px 20px', marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <TrendingUp size={16} style={{ color: 'var(--ar-green)' }} />
            <strong style={{ fontSize: 14 }}>Most Used Fragrances Ranking</strong>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
            {summary.topUsedFragrances.map((f, idx) => (
              <div
                key={f._id}
                onClick={() => navigate(`/ar/fragrance-intelligence/${f._id}`)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid var(--ar-border)',
                  background: '#fffdf9',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ar-text-sub)' }}>
                    #{idx + 1} · {f.internalCode}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {f.displayName}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--ar-green-dark)' }}>
                    {f.analytics?.usageCount || 0}×
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--ar-text-muted)' }}>
                    {f.analytics?.usageFrequency || 0}%
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filters Toolbar */}
      <div className="ar-card" style={{ padding: '16px 18px', marginBottom: 18 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '2 1 220px', minWidth: 0 }}>
            <Search
              size={15}
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--ar-text-sub)' }}
            />
            <input
              type="text"
              className="ar-input"
              style={{ paddingLeft: 36 }}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search fragrance name, product, supplier, or note..."
            />
          </div>

          <select
            className="ar-input"
            style={{ flex: '1 1 155px', width: 'auto' }}
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="All">All Sources</option>
            <option value="PRIVATE_ONLY">Private Only</option>
            <option value="PRIVATE">Source: Private</option>
            <option value="MOTIWALA_STORE">Motiwala Store</option>
            <option value="GLOBAL_BENCHMARK">Global Benchmark</option>
            <option value="FRAGRANTICA">Fragrantica Ref</option>
            <option value="OTHER">Other</option>
          </select>

          <select
            className="ar-input"
            style={{ flex: '1 1 155px', width: 'auto' }}
            value={usageFilter}
            onChange={(e) => {
              setUsageFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="most-used">Sort: Most Used</option>
            <option value="least-used">Sort: Least Used</option>
            <option value="recent">Recently Used</option>
            <option value="used-only">Used Only</option>
            <option value="never-used">Never Used</option>
            <option value="az">Name A → Z</option>
          </select>

          <select
            className="ar-input"
            style={{ flex: '1 1 155px', width: 'auto' }}
            value={productTypeFilter}
            onChange={(e) => {
              setProductTypeFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="All">All Product Types</option>
            {(summary?.availableProductTypes?.length ? summary.availableProductTypes : FORMAT_OPTIONS).map(
              (pt) => (
                <option key={pt} value={pt}>
                  {pt}
                </option>
              )
            )}
          </select>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => {
                setShowArchived(e.target.checked);
                setPage(1);
              }}
            />
            <span>Show Archived</span>
          </label>
        </div>
      </div>

      {pageError && (
        <div className="ar-card" style={{ padding: 16, marginBottom: 16, color: '#b91c1c', background: '#fef2f2' }}>
          {pageError}
        </div>
      )}

      {/* Registry Table */}
      <div className="ar-card" style={{ padding: 0, overflow: 'hidden' }}>
        {loadingList ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--ar-text-muted)' }}>
            Loading Fragrance Intelligence records...
          </div>
        ) : items.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center' }}>
            <Database size={32} style={{ color: 'var(--ar-gold)', marginBottom: 10 }} />
            <h3 style={{ margin: '0 0 6px' }}>No Fragrance Intelligence Records Found</h3>
            <p style={{ color: 'var(--ar-text-muted)', maxWidth: 460, margin: '0 auto 16px', fontSize: 14 }}>
              Add a new stock sample on Add Stock with a product name, or click &quot;New Private
              Fragrance&quot; to document an internal Motiwala formula.
            </p>
            <button type="button" className="ar-btn-primary" onClick={openCreateModal}>
              <Plus size={15} />
              <span>Create First Fragrance</span>
            </button>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="ar-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr
                  style={{
                    background: '#faf6ef',
                    borderBottom: '1px solid var(--ar-border)',
                    textAlign: 'left',
                    fontSize: 11,
                    fontWeight: 800,
                    color: 'var(--ar-text-muted)',
                    textTransform: 'uppercase',
                  }}
                >
                  <th style={{ padding: '12px 16px' }}>Fragrance &amp; Code</th>
                  <th style={{ padding: '12px 14px' }}>Source</th>
                  <th style={{ padding: '12px 14px' }}>Usage &amp; Frequency</th>
                  <th style={{ padding: '12px 14px' }}>Concentration</th>
                  <th style={{ padding: '12px 14px' }}>Formats &amp; Suppliers</th>
                  <th style={{ padding: '12px 14px' }}>Last Used</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const a = item.analytics || {};
                  return (
                    <tr
                      key={item._id}
                      style={{
                        borderBottom: '1px solid var(--ar-border)',
                        cursor: 'pointer',
                      }}
                      onClick={() => navigate(`/ar/fragrance-intelligence/${item._id}`)}
                    >
                      <td style={{ padding: '13px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 15, color: 'var(--ar-text-main)' }}>
                            {item.displayName}
                          </strong>
                          {item.internalCode && (
                            <span
                              style={{
                                fontFamily: 'monospace',
                                fontSize: 11,
                                padding: '2px 6px',
                                borderRadius: 5,
                                background: '#f1f5f9',
                                color: '#334155',
                              }}
                            >
                              {item.internalCode}
                            </span>
                          )}
                          {item.isArchived && (
                            <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: '#fee2e2', color: '#991b1b', fontWeight: 700 }}>
                              ARCHIVED
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--ar-text-muted)', marginTop: 3 }}>
                          {item.accords?.length ? item.accords.slice(0, 3).join(' · ') : 'No accords recorded'}
                          {item.linkedReferenceName ? ` · Ref: ${item.linkedReferenceName}` : ''}
                        </div>
                      </td>

                      <td style={{ padding: '13px 14px' }}>
                        <SourceBadge sourceType={item.sourceType} isPrivate={item.isPrivate} />
                      </td>

                      <td style={{ padding: '13px 14px' }}>
                        <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--ar-text-main)' }}>
                          {a.usageCount || 0} formulation{a.usageCount === 1 ? '' : 's'}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--ar-green-dark)', fontWeight: 600 }}>
                          {a.usageFrequency || 0}% frequency
                        </div>
                      </td>

                      <td style={{ padding: '13px 14px', fontSize: 13 }}>
                        {a.avgConcentration !== null && a.avgConcentration !== undefined ? (
                          <strong>{a.avgConcentration}%</strong>
                        ) : a.usageCount > 0 ? (
                          <span style={{ color: 'var(--ar-text-muted)' }}>Recorded</span>
                        ) : (
                          <span style={{ color: 'var(--ar-text-sub)' }}>—</span>
                        )}
                      </td>

                      <td style={{ padding: '13px 14px', fontSize: 12 }}>
                        <div>
                          {(item.recommendedFormats?.length
                            ? item.recommendedFormats
                            : a.productTypes || []
                          ).join(', ') || '—'}
                        </div>
                        {a.suppliers?.length > 0 && (
                          <small style={{ color: 'var(--ar-text-muted)' }}>
                            {a.suppliers.slice(0, 2).join(', ')}
                            {a.suppliers.length > 2 ? ` +${a.suppliers.length - 2}` : ''}
                          </small>
                        )}
                      </td>

                      <td style={{ padding: '13px 14px', fontSize: 13, whiteSpace: 'nowrap' }}>
                        {formatDate(a.lastUsed)}
                      </td>

                      <td
                        style={{ padding: '13px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="ar-btn-secondary"
                          style={{ padding: '5px 9px', fontSize: 12, marginRight: 6 }}
                          onClick={() => openUsageModal(item)}
                          title="Log usage"
                        >
                          <Plus size={13} />
                        </button>
                        <button
                          type="button"
                          className="ar-btn-secondary"
                          style={{ padding: '5px 10px', fontSize: 12 }}
                          onClick={() => navigate(`/ar/fragrance-intelligence/${item._id}`)}
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {pagination.totalPages > 1 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              padding: '12px 18px',
              borderTop: '1px solid var(--ar-border)',
              fontSize: 13,
            }}
          >
            <span>
              Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} fragrances)
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="ar-btn-secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="ar-btn-secondary"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {formModalOpen && renderFormModal()}
      {usageModalOpen && renderUsageModal()}
    </div>
  );
}
