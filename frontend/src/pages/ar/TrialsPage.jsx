import React, { useState, useEffect, useMemo } from 'react';
import {
  FlaskConical,
  Plus,
  Search,
  RotateCw,
  Eye,
  Trash2,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Building2,
  Layers,
  Award,
  Check,
  X,
  Sparkles,
} from 'lucide-react';
import {
  getTrials,
  deleteTrial,
  getTrialAlerts,
  getDecidedSamples,
  getTrialById,
} from '../../lib/api.js';
import ArSelect from '../../components/ar/ArSelect.jsx';
import NewTrialModal from '../../components/ar/NewTrialModal.jsx';
import TrialTimelineModal from '../../components/ar/TrialTimelineModal.jsx';

const POSITION_LABELS = {
  LEFT_ARM_UPPER: 'Left Arm — Upper',
  LEFT_ARM_LOWER: 'Left Arm — Lower',
  RIGHT_ARM_UPPER: 'Right Arm — Upper',
  RIGHT_ARM_LOWER: 'Right Arm — Lower',
};

// Slot individual decision badge
function getSlotDecisionBadge(app) {
  const dec = (app?.ownerDecision || app?.decisionStatus || '').toUpperCase();
  if (dec === 'PASS' || dec === 'PASSED') {
    return {
      label: 'PASS',
      bg: '#dcfce7',
      color: '#15803d',
      border: '#86efac',
    };
  }
  if (dec === 'REJECT' || dec === 'REJECTED') {
    return {
      label: 'REJECT',
      bg: '#fee2e2',
      color: '#991b1b',
      border: '#fca5a5',
    };
  }
  if (dec === 'TESTING') {
    return {
      label: 'TESTING',
      bg: '#e0f2fe',
      color: '#0369a1',
      border: '#bae6fd',
    };
  }
  return {
    label: 'PENDING',
    bg: '#f1f5f9',
    color: '#64748b',
    border: '#cbd5e1',
  };
}

// Session aggregate status presentation helper
function getSessionStatusBadge(tr) {
  const agg = tr.aggregateSummary || {};
  const s = (agg.aggregateStatus || tr.status || '').toUpperCase();
  const label = agg.label || tr.status || 'TESTING';

  if (s === 'COMPLETED' || label.includes('ALL PASSED')) {
    return {
      label: label || 'COMPLETED — ALL PASSED',
      bg: '#dcfce7',
      color: '#15803d',
      border: '#86efac',
    };
  }
  if (s === 'REJECTED' || label.includes('ALL REJECTED')) {
    return {
      label: label || 'COMPLETED — ALL REJECTED',
      bg: '#fee2e2',
      color: '#991b1b',
      border: '#fca5a5',
    };
  }
  if (label.includes('MIXED DECISION') || s === 'COMPLETED_MIXED') {
    return {
      label: label || 'COMPLETED — MIXED',
      bg: '#f3e8ff',
      color: '#7e22ce',
      border: '#d8b4fe',
    };
  }
  if (s === 'MIXED_IN_PROGRESS' || label.includes('MIXED')) {
    return {
      label: label || 'MIXED / IN PROGRESS',
      bg: '#fff7ed',
      color: '#c2410c',
      border: '#fed7aa',
    };
  }
  if (s === 'TESTING') {
    return {
      label: label || 'TESTING',
      bg: '#e0f2fe',
      color: '#0369a1',
      border: '#bae6fd',
    };
  }
  if (s === 'RESULT_DUE' || s === 'DUE FOR RESULT') {
    return {
      label: 'DUE FOR RESULT',
      bg: '#fef3c7',
      color: '#b45309',
      border: '#fde68a',
    };
  }
  return {
    label: label || 'PENDING',
    bg: '#f1f5f9',
    color: '#475569',
    border: '#cbd5e1',
  };
}

export default function TrialsPage() {
  // Primary Tab state: 'active' | 'decisions'
  const [activeTab, setActiveTab] = useState('active');

  // Active Sessions Data & Stats
  const [trials, setTrials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    pendingTrials: 0,
    currentlyTesting: 0,
    completed: 0,
    rejected: 0,
    dueForResult: 0,
    totalTrialSamples: 0,
  });

  // Active Sessions Search & Filter
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [positionFilter, setPositionFilter] = useState('All');

  // Decision Made Tab Data & Filters
  const [decidedSamples, setDecidedSamples] = useState([]);
  const [decidedLoading, setDecidedLoading] = useState(false);
  const [decidedTotal, setDecidedTotal] = useState(0);
  const [decidedDecisionFilter, setDecidedDecisionFilter] = useState('All');
  const [decidedSupplierFilter, setDecidedSupplierFilter] = useState('All');
  const [decidedSearchTerm, setDecidedSearchTerm] = useState('');

  // Modals & Navigation
  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedTrialForTimeline, setSelectedTrialForTimeline] = useState(null);
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(0);

  // Active Alerts & Toast
  const [activeAlerts, setActiveAlerts] = useState([]);
  const [toastMsg, setToastMsg] = useState('');

  const triggerToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  useEffect(() => {
    loadTrialsData();
    loadAlerts();
    loadDecidedData();
  }, [statusFilter, positionFilter]);

  useEffect(() => {
    if (activeTab === 'decisions') {
      loadDecidedData();
    }
  }, [activeTab, decidedDecisionFilter, decidedSupplierFilter]);

  async function loadTrialsData() {
    setLoading(true);
    try {
      const res = await getTrials({
        status: statusFilter,
        position: positionFilter,
        q: searchTerm,
      });
      setTrials(res.trials || []);
      if (res.stats) {
        setStats(res.stats);
      }
    } catch (err) {
      console.error('Failed to load trials:', err);
    } finally {
      setLoading(false);
    }
  }

  async function loadAlerts() {
    try {
      const data = await getTrialAlerts();
      setActiveAlerts(data.alerts || []);
    } catch (err) {
      console.warn('Failed to load trial alerts:', err);
    }
  }

  async function loadDecidedData() {
    setDecidedLoading(true);
    try {
      const res = await getDecidedSamples({
        decision: decidedDecisionFilter !== 'All' ? decidedDecisionFilter : undefined,
        supplier: decidedSupplierFilter !== 'All' ? decidedSupplierFilter : undefined,
        q: decidedSearchTerm,
      });
      setDecidedSamples(res.decidedSamples || []);
      setDecidedTotal(res.total || 0);
    } catch (err) {
      console.error('Failed to load decided samples:', err);
    } finally {
      setDecidedLoading(false);
    }
  }

  // Filtered Trials by Search
  const filteredTrials = useMemo(() => {
    if (!searchTerm.trim()) return trials;
    const q = searchTerm.toLowerCase().trim();
    return trials.filter((tr) => {
      const matchSerial = (tr.trialSerial || '').toLowerCase().includes(q);
      const matchTitle = (tr.title || '').toLowerCase().includes(q);
      const matchNotes = (tr.notes || '').toLowerCase().includes(q);
      const matchApp = (tr.applications || []).some((app) => {
        const s = app.sampleSnapshot || {};
        return (
          (s.cnoSerial || '').toLowerCase().includes(q) ||
          (s.supplierName || '').toLowerCase().includes(q) ||
          (s.code || '').toLowerCase().includes(q) ||
          (s.inspiration || '').toLowerCase().includes(q) ||
          (app.position || '').toLowerCase().includes(q)
        );
      });
      return matchSerial || matchTitle || matchNotes || matchApp;
    });
  }, [trials, searchTerm]);

  // Unique suppliers for Decision Made dropdown
  const decidedSupplierOptions = useMemo(() => {
    const set = new Set();
    decidedSamples.forEach((item) => {
      if (item.sampleSnapshot?.supplierName) {
        set.add(item.sampleSnapshot.supplierName);
      }
    });
    return ['All', ...Array.from(set).sort()];
  }, [decidedSamples]);

  // Client-side search for Decided Made tab
  const filteredDecidedSamples = useMemo(() => {
    if (!decidedSearchTerm.trim()) return decidedSamples;
    const q = decidedSearchTerm.toLowerCase().trim();
    return decidedSamples.filter((item) => {
      const s = item.sampleSnapshot || {};
      const matchCno = (s.cnoSerial || '').toLowerCase().includes(q);
      const matchSup = (s.supplierName || '').toLowerCase().includes(q);
      const matchCode = (s.code || '').toLowerCase().includes(q);
      const matchInsp = (s.inspiration || '').toLowerCase().includes(q);
      const matchSerial = (item.trialSerial || '').toLowerCase().includes(q);
      const matchNotes = (item.ownerNotes || item.decisionNotes || '').toLowerCase().includes(q);
      return matchCno || matchSup || matchCode || matchInsp || matchSerial || matchNotes;
    });
  }, [decidedSamples, decidedSearchTerm]);

  // Open Modal focused on a specific application slot
  const openTrialModal = (trial, slotIdx = 0) => {
    setSelectedTrialForTimeline(trial);
    setSelectedSlotIdx(slotIdx);
  };

  // View Decided Sample from individual record
  const handleViewDecidedSample = async (item) => {
    try {
      const res = await getTrialById(item.trialId);
      if (res.trial) {
        openTrialModal(res.trial, item.slotIndex !== undefined ? item.slotIndex : 0);
      } else {
        triggerToast('Could not load trial session record');
      }
    } catch (err) {
      console.error('Failed to view decided sample:', err);
      triggerToast('Failed to open trial details');
    }
  };

  // Handle Delete Trial Session
  const handleDeleteTrial = async (trialId, serial) => {
    if (
      !window.confirm(
        `Are you sure you want to delete trial session ${serial}? Original CNO stock records will NOT be affected.`
      )
    ) {
      return;
    }
    try {
      await deleteTrial(trialId);
      triggerToast(`🗑 Trial session ${serial} deleted successfully.`);
      loadTrialsData();
      loadAlerts();
      loadDecidedData();
    } catch (err) {
      alert(`Delete failed: ${err.message}`);
    }
  };

  return (
    <div className="ar-page">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            background: '#0f172a',
            color: '#ffffff',
            padding: '12px 20px',
            borderRadius: 8,
            boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
            zIndex: 9999,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* Header Bar */}
      <div className="ar-page-header">
        <div>
          <h1>
            <FlaskConical size={24} style={{ color: 'var(--ar-green)' }} />
            <span>Trial & Testing Dashboard</span>
          </h1>
          <p className="ar-page-subtitle">
            Fragrance testing across 4 body spots · Environmental longevity chronometry (AC, Room, Outdoor) · Individual formulation decisions
          </p>
        </div>

        <div className="ar-header-actions">
          <button
            type="button"
            className="ar-btn-primary"
            onClick={() => setShowNewModal(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              fontWeight: 800,
              fontSize: 13.5,
              padding: '9px 18px',
              background: 'linear-gradient(135deg, #8cb324 0%, #658215 100%)',
              boxShadow: '0 3px 10px rgba(140, 179, 36, 0.35)',
              borderRadius: 8,
              color: '#ffffff',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            <Plus size={16} strokeWidth={2.5} />
            <span>+ New Trial</span>
          </button>
        </div>
      </div>

      {/* 24-Hour Urgent Alert Banner */}
      {activeAlerts.length > 0 && (
        <div
          style={{
            background: '#fffbeb',
            border: '1.5px solid #fde68a',
            borderRadius: 10,
            padding: '14px 20px',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 24 }}>🚨</span>
            <div>
              <strong style={{ fontSize: 14, color: '#92400e', display: 'block' }}>
                {activeAlerts.length} Fragrance Trial Result{activeAlerts.length > 1 ? 's' : ''} Require Immediate Attention
              </strong>
              <div style={{ fontSize: 12.5, color: '#78350f', marginTop: 2 }}>
                <span style={{ fontWeight: 800, color: '#b45309' }}>
                  {activeAlerts[0]?.alertHeadline || 'RESULT REQUIRED'}:
                </span>{' '}
                <strong>{activeAlerts[0]?.cnoSerial}</strong> · {activeAlerts[0]?.supplierName}
                {activeAlerts[0]?.code ? ` · Code ${activeAlerts[0].code}` : ''} ({activeAlerts[0]?.positionLabel || 'Arm Spot'})
                {activeAlerts.length > 1 && ` (+${activeAlerts.length - 1} more overdue sample${activeAlerts.length > 2 ? 's' : ''})`}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="ar-btn-secondary"
            style={{ borderColor: '#fde68a', background: '#ffffff', color: '#92400e', fontWeight: 700, fontSize: 12 }}
            onClick={() => {
              const overdueAlert = activeAlerts[0];
              const overdueTrial = trials.find((t) => t._id === overdueAlert?.trialId);
              if (overdueTrial) {
                openTrialModal(overdueTrial, overdueAlert.slotIndex !== undefined ? overdueAlert.slotIndex : 0);
              } else {
                loadTrialsData();
              }
            }}
          >
            Update Result Now →
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="ar-kpi-grid">
        <div className="ar-kpi-card">
          <div className="ar-kpi-icon">
            <Clock size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">Pending Trials</span>
            <span className="ar-kpi-value">{stats.pendingTrials}</span>
            <span className="ar-kpi-sub">Awaiting session start</span>
          </div>
        </div>

        <div className="ar-kpi-card" style={{ borderLeftColor: '#0284c7' }}>
          <div className="ar-kpi-icon" style={{ background: '#e0f2fe', color: '#0369a1' }}>
            <FlaskConical size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">Currently Testing</span>
            <span className="ar-kpi-value">{stats.currentlyTesting}</span>
            <span className="ar-kpi-sub">Active skin applications</span>
          </div>
        </div>

        <div className="ar-kpi-card emerald">
          <div className="ar-kpi-icon">
            <CheckCircle2 size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">Passed Samples</span>
            <span className="ar-kpi-value">{stats.completed}</span>
            <span className="ar-kpi-sub">Passed for formulation</span>
          </div>
        </div>

        <div className="ar-kpi-card" style={{ borderLeftColor: '#dc2626' }}>
          <div className="ar-kpi-icon" style={{ background: '#fee2e2', color: '#b91c1c' }}>
            <XCircle size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">Rejected Samples</span>
            <span className="ar-kpi-value">{stats.rejected}</span>
            <span className="ar-kpi-sub">Preserved in history</span>
          </div>
        </div>

        <div className="ar-kpi-card amber">
          <div className="ar-kpi-icon">
            <AlertTriangle size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">Due for Result</span>
            <span className="ar-kpi-value" style={{ color: stats.dueForResult > 0 ? '#b45309' : undefined }}>
              {stats.dueForResult}
            </span>
            <span className="ar-kpi-sub">24h testing completed</span>
          </div>
        </div>

        <div className="ar-kpi-card gold">
          <div className="ar-kpi-icon">
            <Layers size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">Total Trial Samples</span>
            <span className="ar-kpi-value">{stats.totalTrialSamples}</span>
            <span className="ar-kpi-sub">Body slots evaluated</span>
          </div>
        </div>
      </div>

      {/* Primary Tab Switcher */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          borderBottom: '2px solid #e2e8f0',
          marginBottom: 20,
          background: '#ffffff',
          padding: '4px 8px 0',
          borderRadius: '10px 10px 0 0',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('active')}
          style={{
            padding: '12px 20px',
            fontWeight: 800,
            fontSize: 14,
            border: 'none',
            borderBottom: activeTab === 'active' ? '3px solid var(--ar-green, #8cb324)' : '3px solid transparent',
            background: 'transparent',
            color: activeTab === 'active' ? 'var(--ar-green-dark, #273c09)' : '#64748b',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            transition: 'all 0.15s ease',
          }}
        >
          <FlaskConical size={16} />
          <span>Active Trial Sessions</span>
          <span
            style={{
              fontSize: 11,
              padding: '2px 9px',
              borderRadius: 999,
              background: activeTab === 'active' ? '#e0f2fe' : '#f1f5f9',
              color: activeTab === 'active' ? '#0369a1' : '#64748b',
              fontWeight: 800,
            }}
          >
            {filteredTrials.length} Sessions
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('decisions')}
          style={{
            padding: '12px 20px',
            fontWeight: 800,
            fontSize: 14,
            border: 'none',
            borderBottom: activeTab === 'decisions' ? '3px solid var(--ar-green, #8cb324)' : '3px solid transparent',
            background: 'transparent',
            color: activeTab === 'decisions' ? 'var(--ar-green-dark, #273c09)' : '#64748b',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            transition: 'all 0.15s ease',
          }}
        >
          <Award size={16} />
          <span>Decision Made</span>
          <span
            style={{
              fontSize: 11,
              padding: '2px 9px',
              borderRadius: 999,
              background: activeTab === 'decisions' ? '#dcfce7' : '#f1f5f9',
              color: activeTab === 'decisions' ? '#15803d' : '#64748b',
              fontWeight: 800,
            }}
          >
            {decidedTotal} Decided Samples
          </span>
        </button>
      </div>

      {/* ============================================================== */}
      {/* TAB 1: ACTIVE TRIAL SESSIONS (GROUPED SESSIONS VIEW)           */}
      {/* ============================================================== */}
      {activeTab === 'active' && (
        <div className="ar-table-container">
          {/* Search & Filter Bar */}
          <div className="ar-filter-bar">
            <div className="ar-filter-primary" style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 260 }}>
              <div className="ar-search-box" style={{ flex: 1 }}>
                <Search size={16} className="ar-search-icon" />
                <input
                  type="text"
                  className="ar-input"
                  placeholder="Search trial serial, CNO, supplier, code..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            <div className="ar-filter-actions">
              {/* Status Filter */}
              <ArSelect
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { label: 'All Statuses', value: 'All' },
                  { label: 'Testing', value: 'TESTING' },
                  { label: 'Completed', value: 'COMPLETED' },
                  { label: 'Rejected', value: 'REJECTED' },
                  { label: 'Draft', value: 'DRAFT' },
                ]}
                width={140}
                searchable={false}
              />

              {/* Position Filter */}
              <ArSelect
                value={positionFilter}
                onChange={(e) => setPositionFilter(e.target.value)}
                options={[
                  { label: 'All Positions', value: 'All' },
                  { label: 'Left Arm — Upper', value: 'LEFT_ARM_UPPER' },
                  { label: 'Left Arm — Lower', value: 'LEFT_ARM_LOWER' },
                  { label: 'Right Arm — Upper', value: 'RIGHT_ARM_UPPER' },
                  { label: 'Right Arm — Lower', value: 'RIGHT_ARM_LOWER' },
                ]}
                width={180}
                searchable={false}
              />

              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => {
                  loadTrialsData();
                  loadAlerts();
                }}
                title="Refresh Trials from Atlas"
                style={{ padding: '8px 12px' }}
              >
                <RotateCw size={15} />
              </button>
            </div>
          </div>

          {/* Responsive Table */}
          <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
            <table className="ar-table">
              <thead>
                <tr>
                  <th style={{ width: '16%' }}>Trial Session</th>
                  <th style={{ width: '30%' }}>Application Spots & Formulation Samples</th>
                  <th style={{ width: '11%' }}>Applied Timestamp</th>
                  <th style={{ width: '13%' }}>Longevity Chronometry</th>
                  <th style={{ width: '12%' }}>System Rec (≤6h)</th>
                  <th style={{ width: '11%' }}>Session Status</th>
                  <th style={{ width: '7%', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '40px 0', color: 'var(--ar-text-muted)' }}>
                      Loading trial sessions from MongoDB Atlas...
                    </td>
                  </tr>
                ) : filteredTrials.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '50px 0' }}>
                      <FlaskConical size={36} style={{ color: 'var(--ar-text-sub)', margin: '0 auto 10px', display: 'block' }} />
                      <strong style={{ display: 'block', fontSize: 14, color: 'var(--ar-text-main)' }}>
                        No Fragrance Trials Found
                      </strong>
                      <p style={{ margin: '4px 0 14px', fontSize: 12.5, color: 'var(--ar-text-muted)' }}>
                        Start your first body-spot longevity trial session using the button below.
                      </p>
                      <button
                        type="button"
                        className="ar-btn-primary"
                        onClick={() => setShowNewModal(true)}
                        style={{ margin: '0 auto' }}
                      >
                        <Plus size={15} />
                        <span>+ New Trial</span>
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredTrials.map((tr) => {
                    const apps = tr.applications || [];
                    const started = tr.startedAt ? new Date(tr.startedAt) : null;
                    const sessionBadge = getSessionStatusBadge(tr);
                    const agg = tr.aggregateSummary || {};

                    return (
                      <tr key={tr._id}>
                        {/* Trial Session Serial & Title */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                            <strong style={{ fontSize: 13.5, color: 'var(--ar-text-main)' }}>
                              {tr.trialSerial}
                            </strong>
                            {tr.title && (
                              <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
                                {tr.title}
                              </span>
                            )}
                            <small style={{ fontSize: 11, color: '#94a3b8' }}>
                              Evaluator: {tr.evaluator || 'Hamza Mansuri'}
                            </small>

                            {/* Session summary indicator */}
                            {agg.total > 0 && (
                              <div style={{ marginTop: 4, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                <span style={{ fontSize: 10, fontWeight: 700, color: '#475569', background: '#f1f5f9', padding: '1px 6px', borderRadius: 4 }}>
                                  {agg.total} Sample{agg.total > 1 ? 's' : ''}
                                </span>
                                {agg.passed > 0 && (
                                  <span style={{ fontSize: 10, fontWeight: 700, color: '#15803d', background: '#dcfce7', padding: '1px 6px', borderRadius: 4 }}>
                                    {agg.passed} Pass
                                  </span>
                                )}
                                {agg.rejected > 0 && (
                                  <span style={{ fontSize: 10, fontWeight: 700, color: '#991b1b', background: '#fee2e2', padding: '1px 6px', borderRadius: 4 }}>
                                    {agg.rejected} Reject
                                  </span>
                                )}
                                {agg.pending > 0 && (
                                  <span style={{ fontSize: 10, fontWeight: 700, color: '#0369a1', background: '#e0f2fe', padding: '1px 6px', borderRadius: 4 }}>
                                    {agg.pending} Testing
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Application Spots & Formulation Samples */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 220 }}>
                            {apps.map((app, i) => {
                              const s = app.sampleSnapshot || {};
                              const posShort = app.position
                                ? app.position.replace('LEFT_ARM_', 'L-').replace('RIGHT_ARM_', 'R-').replace('_', ' ')
                                : `Slot ${i + 1}`;
                              const decBadge = getSlotDecisionBadge(app);

                              return (
                                <div
                                  key={i}
                                  onClick={() => openTrialModal(tr, i)}
                                  title="Click to view/edit this specific formulation slot"
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 8,
                                    fontSize: 12,
                                    background: '#f8fafc',
                                    padding: '5px 8px',
                                    borderRadius: 6,
                                    border: '1px solid #e2e8f0',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease',
                                  }}
                                  onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#8cb324')}
                                  onMouseLeave={(e) => (e.currentTarget.style.borderColor = '#e2e8f0')}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <span style={{ fontWeight: 800, color: '#0369a1', fontSize: 10.5, letterSpacing: '0.2px' }}>
                                      {posShort}
                                    </span>
                                    <span className="ar-code-badge" style={{ fontSize: 10.5 }}>
                                      {s.cnoSerial || 'Sample'}
                                    </span>
                                    {s.code && (
                                      <span style={{ fontSize: 11, fontWeight: 700, color: '#334155', background: '#f1f5f9', padding: '1px 5px', borderRadius: 4 }}>
                                        Code {s.code}
                                      </span>
                                    )}
                                    {/* Individual formulation decision badge */}
                                    <span
                                      style={{
                                        fontSize: 9.5,
                                        fontWeight: 800,
                                        padding: '1px 6px',
                                        borderRadius: 4,
                                        background: decBadge.bg,
                                        color: decBadge.color,
                                        border: `1px solid ${decBadge.border}`,
                                        letterSpacing: '0.3px',
                                      }}
                                    >
                                      {decBadge.label}
                                    </span>
                                  </div>

                                  <span
                                    style={{
                                      color: '#64748b',
                                      fontSize: 11,
                                      fontWeight: 600,
                                      maxWidth: 80,
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                    title={`${s.supplierName}${s.parentBatchSerial && s.parentBatchSerial !== s.cnoSerial ? ` (Batch: ${s.parentBatchSerial})` : ''}`}
                                  >
                                    {s.supplierName}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </td>

                        {/* Applied Timestamp */}
                        <td>
                          <div style={{ fontSize: 12.5, color: '#1e293b' }}>
                            {started ? started.toLocaleDateString('en-IN') : '—'}
                          </div>
                          <div style={{ fontSize: 11.5, color: '#64748b' }}>
                            {apps[0]?.appliedTime || (started ? started.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '—')}
                          </div>
                        </td>

                        {/* Longevity Chronometry */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                            <strong style={{ fontSize: 13.5, color: 'var(--ar-green-dark, #2d4b06)' }}>
                              {apps[0]?.finalObservedLongevity ||
                                (apps[0]?.actualFragranceLongevityHours
                                  ? `${apps[0].actualFragranceLongevityHours}h`
                                  : apps[0]?.overallLongevityMinutes
                                  ? `${Math.floor(apps[0].overallLongevityMinutes / 60)}h ${apps[0].overallLongevityMinutes % 60}m`
                                  : '0m')}
                            </strong>

                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 2 }}>
                              {apps[0]?.acLongevityHours !== null && apps[0]?.acLongevityHours !== undefined && apps[0].acLongevityHours > 0 && (
                                <span
                                  style={{
                                    fontSize: 10,
                                    padding: '1px 5px',
                                    borderRadius: 3,
                                    fontWeight: 700,
                                    background: apps[0].acLongevityHours > 6 ? '#f0fdf4' : '#fee2e2',
                                    color: apps[0].acLongevityHours > 6 ? '#15803d' : '#991b1b',
                                    border: `1px solid ${apps[0].acLongevityHours > 6 ? '#bbf7d0' : '#fca5a5'}`,
                                  }}
                                >
                                  AC: {apps[0].acLongevityHours}h
                                </span>
                              )}
                              {apps[0]?.normalRoomLongevityHours !== null && apps[0]?.normalRoomLongevityHours !== undefined && apps[0].normalRoomLongevityHours > 0 && (
                                <span
                                  style={{
                                    fontSize: 10,
                                    padding: '1px 5px',
                                    borderRadius: 3,
                                    fontWeight: 700,
                                    background: apps[0].normalRoomLongevityHours > 6 ? '#f0fdf4' : '#fee2e2',
                                    color: apps[0].normalRoomLongevityHours > 6 ? '#15803d' : '#991b1b',
                                    border: `1px solid ${apps[0].normalRoomLongevityHours > 6 ? '#bbf7d0' : '#fca5a5'}`,
                                  }}
                                >
                                  Room: {apps[0].normalRoomLongevityHours}h
                                </span>
                              )}
                              {apps[0]?.outdoorLongevityHours !== null && apps[0]?.outdoorLongevityHours !== undefined && apps[0].outdoorLongevityHours > 0 && (
                                <span
                                  style={{
                                    fontSize: 10,
                                    padding: '1px 5px',
                                    borderRadius: 3,
                                    fontWeight: 700,
                                    background: apps[0].outdoorLongevityHours > 6 ? '#f0fdf4' : '#fee2e2',
                                    color: apps[0].outdoorLongevityHours > 6 ? '#15803d' : '#991b1b',
                                    border: `1px solid ${apps[0].outdoorLongevityHours > 6 ? '#bbf7d0' : '#fca5a5'}`,
                                  }}
                                >
                                  Outdoor: {apps[0].outdoorLongevityHours}h
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* System Recommendation */}
                        <td>
                          {apps[0]?.automaticRecommendation === 'RECOMMENDED_FOR_REJECTION' ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: 999,
                                background: '#fee2e2',
                                color: '#991b1b',
                                border: '1px solid #fca5a5',
                              }}
                            >
                              <AlertTriangle size={11} />
                              <span>≤ 6h Reject</span>
                            </span>
                          ) : apps[0]?.automaticRecommendation === 'LONGEVITY_PASSED' ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: 999,
                                background: '#dcfce7',
                                color: '#15803d',
                                border: '1px solid #86efac',
                              }}
                            >
                              <CheckCircle2 size={11} />
                              <span>&gt; 6h Passed</span>
                            </span>
                          ) : (
                            <span style={{ fontSize: 11, color: '#94a3b8' }}>Pending Data</span>
                          )}
                        </td>

                        {/* Session Status Badge */}
                        <td>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '4px 10px',
                              borderRadius: 999,
                              fontSize: 10.5,
                              fontWeight: 800,
                              letterSpacing: '0.3px',
                              background: sessionBadge.bg,
                              color: sessionBadge.color,
                              border: `1px solid ${sessionBadge.border}`,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: sessionBadge.color }} />
                            <span>{sessionBadge.label}</span>
                          </span>
                        </td>

                        {/* Actions */}
                        <td>
                          <div className="ar-action-btn-group" style={{ justifyContent: 'center' }}>
                            <button
                              type="button"
                              className="ar-icon-action"
                              title="Open Trial Timeline & Record Results"
                              onClick={() => openTrialModal(tr, 0)}
                              style={{ background: 'rgba(140, 179, 36, 0.15)', borderColor: 'rgba(140, 179, 36, 0.5)', color: '#273c09' }}
                            >
                              <Eye size={15} style={{ color: 'var(--ar-green)' }} />
                            </button>

                            <button
                              type="button"
                              className="ar-icon-action"
                              title="Delete Trial Session"
                              onClick={() => handleDeleteTrial(tr._id, tr.trialSerial)}
                            >
                              <Trash2 size={15} style={{ color: '#ef4444' }} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: DECISION MADE (INDIVIDUAL CNO FORMULATION LEDGER)       */}
      {/* ============================================================== */}
      {activeTab === 'decisions' && (
        <div className="ar-table-container">
          {/* Decision Filters Bar */}
          <div className="ar-filter-bar">
            <div className="ar-filter-primary" style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 260 }}>
              <div className="ar-search-box" style={{ flex: 1 }}>
                <Search size={16} className="ar-search-icon" />
                <input
                  type="text"
                  className="ar-input"
                  placeholder="Search CNO serial, code, supplier, session, notes..."
                  value={decidedSearchTerm}
                  onChange={(e) => setDecidedSearchTerm(e.target.value)}
                />
              </div>
            </div>

            <div className="ar-filter-actions">
              {/* Decision Status Filter */}
              <ArSelect
                value={decidedDecisionFilter}
                onChange={(e) => setDecidedDecisionFilter(e.target.value)}
                options={[
                  { label: 'All Decisions', value: 'All' },
                  { label: 'Passed (Production)', value: 'PASSED' },
                  { label: 'Rejected (Defect/Short)', value: 'REJECTED' },
                ]}
                width={160}
                searchable={false}
              />

              {/* Supplier Filter */}
              <ArSelect
                value={decidedSupplierFilter}
                onChange={(e) => setDecidedSupplierFilter(e.target.value)}
                options={decidedSupplierOptions.map((s) => ({ label: s === 'All' ? 'All Suppliers' : s, value: s }))}
                width={160}
                searchable={false}
              />

              <button
                type="button"
                className="ar-btn-secondary"
                onClick={loadDecidedData}
                disabled={decidedLoading}
                title="Refresh Decided Samples"
                style={{ padding: '8px 12px' }}
              >
                <RotateCw size={15} className={decidedLoading ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          {/* Decision Made Responsive Table */}
          <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
            <table className="ar-table">
              <thead>
                <tr>
                  <th style={{ width: '14%' }}>Sample / CNO</th>
                  <th style={{ width: '11%' }}>Supplier & Code</th>
                  <th style={{ width: '16%' }}>Inspiration / Formulation</th>
                  <th style={{ width: '12%' }}>Application Spot</th>
                  <th style={{ width: '11%' }}>Observed Longevity</th>
                  <th style={{ width: '11%' }}>System Rec (≤6h)</th>
                  <th style={{ width: '10%' }}>Owner Decision</th>
                  <th style={{ width: '10%' }}>Decided Date & By</th>
                  <th style={{ width: '5%', textAlign: 'center' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {decidedLoading ? (
                  <tr>
                    <td colSpan="9" style={{ textAlign: 'center', padding: '40px 0', color: 'var(--ar-text-muted)' }}>
                      Loading decided fragrance samples...
                    </td>
                  </tr>
                ) : filteredDecidedSamples.length === 0 ? (
                  <tr>
                    <td colSpan="9" style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
                      <Award size={36} style={{ color: 'var(--ar-text-sub)', margin: '0 auto 10px', display: 'block' }} />
                      <strong style={{ display: 'block', fontSize: 14, color: 'var(--ar-text-main)' }}>
                        No Decided Fragrance Samples Yet
                      </strong>
                      <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#64748b' }}>
                        {decidedSearchTerm || decidedDecisionFilter !== 'All' || decidedSupplierFilter !== 'All'
                          ? 'No decided samples match the current filter criteria.'
                          : 'As you test individual fragrance formulations and mark them PASS or REJECT, each sample appears here as an independent decision record.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredDecidedSamples.map((item, idx) => {
                    const snap = item.sampleSnapshot || {};
                    const isPass = item.decisionStatus === 'PASSED' || item.ownerDecision === 'PASS';
                    const posLabel = POSITION_LABELS[item.position] || item.position?.replace(/_/g, ' ') || 'Slot';
                    const longNum = parseFloat(item.finalObservedLongevity || item.actualFragranceLongevityHours || 0);

                    return (
                      <tr key={`${item.trialId}-${item.slotIndex || idx}`}>
                        {/* Sample / CNO */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                            <span className="ar-code-badge" style={{ alignSelf: 'flex-start', fontWeight: 800 }}>
                              {snap.cnoSerial || item.cnoSampleId || 'CNO-SAMPLE'}
                            </span>
                            <span style={{ fontSize: 11, color: '#64748b' }}>
                              Session: <strong style={{ color: '#334155' }}>{item.trialSerial}</strong>
                            </span>
                          </div>
                        </td>

                        {/* Supplier & Code */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            <strong style={{ fontSize: 12.5, color: '#0f172a' }}>
                              {snap.supplierName || '—'}
                            </strong>
                            {snap.code && (
                              <span style={{ fontSize: 11, fontFamily: 'monospace', fontWeight: 700, color: '#475569' }}>
                                Code {snap.code}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Inspiration / Formulation */}
                        <td>
                          <div style={{ fontWeight: 600, color: '#0f172a', fontSize: 12.5 }}>
                            {snap.inspiration || snap.usedInProduct || 'Custom Formulation'}
                          </div>
                          {snap.profile && (
                            <span style={{ fontSize: 11, color: '#78350f' }}>{snap.profile}</span>
                          )}
                        </td>

                        {/* Application Spot */}
                        <td>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              color: '#0369a1',
                              background: '#e0f2fe',
                              padding: '2px 8px',
                              borderRadius: 4,
                              border: '1px solid #bae6fd',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {posLabel}
                          </span>
                        </td>

                        {/* Observed Longevity (Strict 6h color logic) */}
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                            <strong
                              style={{
                                fontSize: 13,
                                color: longNum > 6 ? '#15803d' : '#991b1b',
                              }}
                            >
                              {item.finalObservedLongevity || (item.actualFragranceLongevityHours ? `${item.actualFragranceLongevityHours}h` : '—')}
                            </strong>
                          </div>

                          {/* Individual environment breakdown if available */}
                          <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', marginTop: 3 }}>
                            {item.acLongevityHours !== null && item.acLongevityHours !== undefined && item.acLongevityHours > 0 && (
                              <span
                                style={{
                                  fontSize: 9.5,
                                  padding: '1px 4px',
                                  borderRadius: 3,
                                  fontWeight: 700,
                                  background: item.acLongevityHours > 6 ? '#f0fdf4' : '#fee2e2',
                                  color: item.acLongevityHours > 6 ? '#15803d' : '#991b1b',
                                }}
                              >
                                AC: {item.acLongevityHours}h
                              </span>
                            )}
                            {item.normalRoomLongevityHours !== null && item.normalRoomLongevityHours !== undefined && item.normalRoomLongevityHours > 0 && (
                              <span
                                style={{
                                  fontSize: 9.5,
                                  padding: '1px 4px',
                                  borderRadius: 3,
                                  fontWeight: 700,
                                  background: item.normalRoomLongevityHours > 6 ? '#f0fdf4' : '#fee2e2',
                                  color: item.normalRoomLongevityHours > 6 ? '#15803d' : '#991b1b',
                                }}
                              >
                                Room: {item.normalRoomLongevityHours}h
                              </span>
                            )}
                            {item.outdoorLongevityHours !== null && item.outdoorLongevityHours !== undefined && item.outdoorLongevityHours > 0 && (
                              <span
                                style={{
                                  fontSize: 9.5,
                                  padding: '1px 4px',
                                  borderRadius: 3,
                                  fontWeight: 700,
                                  background: item.outdoorLongevityHours > 6 ? '#f0fdf4' : '#fee2e2',
                                  color: item.outdoorLongevityHours > 6 ? '#15803d' : '#991b1b',
                                }}
                              >
                                Out: {item.outdoorLongevityHours}h
                              </span>
                            )}
                          </div>
                        </td>

                        {/* System Recommendation */}
                        <td>
                          {item.automaticRecommendation === 'RECOMMENDED_FOR_REJECTION' ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                fontSize: 10.5,
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: 999,
                                background: '#fee2e2',
                                color: '#991b1b',
                                border: '1px solid #fca5a5',
                              }}
                            >
                              <AlertTriangle size={11} />
                              <span>≤ 6h Reject</span>
                            </span>
                          ) : item.automaticRecommendation === 'LONGEVITY_PASSED' ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                fontSize: 10.5,
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: 999,
                                background: '#dcfce7',
                                color: '#15803d',
                                border: '1px solid #86efac',
                              }}
                            >
                              <CheckCircle2 size={11} />
                              <span>&gt; 6h Passed</span>
                            </span>
                          ) : (
                            <span style={{ fontSize: 11, color: '#94a3b8' }}>—</span>
                          )}
                        </td>

                        {/* Owner Decision */}
                        <td>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '3px 9px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 800,
                              letterSpacing: '0.3px',
                              background: isPass ? '#dcfce7' : '#fee2e2',
                              color: isPass ? '#15803d' : '#991b1b',
                              border: `1px solid ${isPass ? '#86efac' : '#fca5a5'}`,
                            }}
                          >
                            {isPass ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={3} />}
                            <span>{isPass ? 'PASS' : 'REJECT'}</span>
                          </span>
                        </td>

                        {/* Decided Date & By */}
                        <td>
                          <div style={{ fontSize: 11.5, color: '#0f172a', fontWeight: 600 }}>
                            {item.decisionDate
                              ? new Date(item.decisionDate).toLocaleDateString('en-IN')
                              : item.appliedDate || '—'}
                          </div>
                          <div style={{ fontSize: 10.5, color: '#64748b' }}>
                            {item.decisionBy || 'Hamza Mansuri'}
                          </div>
                        </td>

                        {/* Action */}
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            className="ar-icon-action"
                            title="Inspect Sample Trial Timeline"
                            onClick={() => handleViewDecidedSample(item)}
                            style={{ background: 'rgba(140, 179, 36, 0.15)', borderColor: 'rgba(140, 179, 36, 0.5)', color: '#273c09' }}
                          >
                            <Eye size={15} style={{ color: 'var(--ar-green)' }} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Trial Modal */}
      {showNewModal && (
        <NewTrialModal
          onClose={() => setShowNewModal(false)}
          onTrialCreated={(newTrial) => {
            triggerToast(`🎉 Trial session ${newTrial.trialSerial} started successfully!`);
            loadTrialsData();
            loadAlerts();
            loadDecidedData();
          }}
        />
      )}

      {/* Trial Timeline & Observation Modal */}
      {selectedTrialForTimeline && (
        <TrialTimelineModal
          trial={selectedTrialForTimeline}
          initialSlotIdx={selectedSlotIdx}
          onClose={() => setSelectedTrialForTimeline(null)}
          onTrialUpdated={(updated) => {
            setSelectedTrialForTimeline(updated);
            loadTrialsData();
            loadAlerts();
            loadDecidedData();
          }}
        />
      )}
    </div>
  );
}
