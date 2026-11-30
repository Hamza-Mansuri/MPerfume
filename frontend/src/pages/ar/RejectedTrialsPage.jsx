import React, { useState, useEffect, useMemo } from 'react';
import {
  XCircle,
  Search,
  RotateCw,
  Eye,
  Trash2,
  Clock,
  Thermometer,
  CloudSun,
  Wind,
  Home,
  AlertTriangle,
  Building2,
  MapPin,
  Sparkles,
  Calendar,
  Layers,
  ArrowLeft,
  Filter,
  CheckCircle2,
  FlaskConical,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getRejectedTrials, deleteTrial, getTrialById } from '../../lib/api.js';
import ArSelect from '../../components/ar/ArSelect.jsx';
import TrialTimelineModal from '../../components/ar/TrialTimelineModal.jsx';

const POSITION_LABELS = {
  LEFT_ARM_UPPER: 'Left Arm — Upper',
  LEFT_ARM_LOWER: 'Left Arm — Lower',
  RIGHT_ARM_UPPER: 'Right Arm — Upper',
  RIGHT_ARM_LOWER: 'Right Arm — Lower',
};

export default function RejectedTrialsPage() {
  const [rejectedItems, setRejectedItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('All');
  const [reasonFilter, setReasonFilter] = useState('All');

  // Modals & Inspection
  const [selectedTrialForModal, setSelectedTrialForModal] = useState(null);
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  const triggerToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  useEffect(() => {
    loadRejectedData();
  }, [supplierFilter]);

  async function loadRejectedData() {
    setLoading(true);
    try {
      const res = await getRejectedTrials({
        supplier: supplierFilter !== 'All' ? supplierFilter : undefined,
        q: searchTerm,
      });
      setRejectedItems(res.rejectedItems || []);
      setTotalCount(res.total || 0);
    } catch (err) {
      console.error('Failed to load rejected trials:', err);
    } finally {
      setLoading(false);
    }
  }

  // Distinct suppliers for filter dropdown
  const supplierOptions = useMemo(() => {
    const set = new Set();
    rejectedItems.forEach((item) => {
      if (item.sampleSnapshot?.supplierName) {
        set.add(item.sampleSnapshot.supplierName);
      }
    });
    return ['All', ...Array.from(set).sort()];
  }, [rejectedItems]);

  const reasonOptions = ['All', 'Poor longevity', 'Weak projection', 'Off note', 'Unsuitable for production', 'Other'];

  // Client-side search & reason filtering
  const filteredItems = useMemo(() => {
    let items = rejectedItems;
    if (reasonFilter !== 'All') {
      items = items.filter((item) => {
        const r = (item.rejectionReason || '').toLowerCase();
        if (reasonFilter === 'Poor longevity') return r.includes('longevity') || r.includes('threshold') || r.includes('hour');
        if (reasonFilter === 'Weak projection') return r.includes('projection') || r.includes('sillage');
        if (reasonFilter === 'Off note') return r.includes('off') || r.includes('sour') || r.includes('metallic') || r.includes('harsh');
        if (reasonFilter === 'Unsuitable for production') return r.includes('production') || r.includes('unsuitable');
        return true;
      });
    }

    if (!searchTerm.trim()) return items;
    const q = searchTerm.toLowerCase().trim();
    return items.filter((item) => {
      const s = item.sampleSnapshot || {};
      const matchCno = (s.cnoSerial || '').toLowerCase().includes(q);
      const matchSup = (s.supplierName || '').toLowerCase().includes(q);
      const matchCode = (s.code || '').toLowerCase().includes(q);
      const matchInsp = (s.inspiration || '').toLowerCase().includes(q);
      const matchReason = (item.rejectionReason || '').toLowerCase().includes(q);
      const matchSerial = (item.trialSerial || '').toLowerCase().includes(q);
      return matchCno || matchSup || matchCode || matchInsp || matchReason || matchSerial;
    });
  }, [rejectedItems, searchTerm, reasonFilter]);

  // KPI Stats
  const stats = useMemo(() => {
    let poorLongevity = 0;
    let sensoryFault = 0;
    let otherRejections = 0;
    const supplierSet = new Set();

    rejectedItems.forEach((item) => {
      if (item.sampleSnapshot?.supplierName) {
        supplierSet.add(item.sampleSnapshot.supplierName);
      }
      const r = (item.rejectionReason || '').toLowerCase();
      if (r.includes('longevity') || r.includes('hour') || r.includes('duration') || r.includes('fade')) {
        poorLongevity += 1;
      } else if (r.includes('off') || r.includes('drydown') || r.includes('sour') || r.includes('note') || r.includes('projection')) {
        sensoryFault += 1;
      } else {
        otherRejections += 1;
      }
    });

    return {
      total: rejectedItems.length,
      poorLongevity,
      sensoryFault,
      otherRejections,
      uniqueSuppliers: supplierSet.size,
    };
  }, [rejectedItems]);

  // Handle View Details
  async function handleViewDetails(item) {
    setDetailLoading(true);
    try {
      const res = await getTrialById(item.trialId);
      if (res.trial) {
        setSelectedTrialForModal(res.trial);
        setSelectedSlotIdx(item.slotIndex !== undefined ? item.slotIndex : 0);
      } else {
        triggerToast('Could not load full trial details');
      }
    } catch (err) {
      console.error('Error loading trial detail:', err);
      triggerToast('Failed to fetch trial history');
    } finally {
      setDetailLoading(false);
    }
  }

  // Handle Delete Rejected Item from Ledger
  async function handleDeleteConfirm() {
    if (!deleteConfirmItem) return;
    try {
      await deleteTrial(deleteConfirmItem.trialId);
      setDeleteConfirmItem(null);
      triggerToast('Rejected trial record removed from ledger. CNO stock remains intact.');
      loadRejectedData();
    } catch (err) {
      console.error('Failed to delete trial:', err);
      triggerToast('Failed to remove rejected record');
    }
  }

  return (
    <div className="ar-page">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            zIndex: 9999,
            background: '#1e293b',
            color: '#f8fafc',
            padding: '12px 18px',
            borderRadius: 10,
            fontSize: 13,
            boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Sparkles size={16} style={{ color: 'var(--ar-green, #99C229)' }} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Detail Timeline Modal */}
      {selectedTrialForModal && (
        <TrialTimelineModal
          trial={selectedTrialForModal}
          initialSlotIdx={selectedSlotIdx}
          onClose={() => setSelectedTrialForModal(null)}
          onTrialUpdated={() => {
            setSelectedTrialForModal(null);
            loadRejectedData();
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmItem && (
        <div className="ar-modal-backdrop" onClick={() => setDeleteConfirmItem(null)}>
          <div
            className="ar-modal"
            style={{ maxWidth: 440, padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: '#fee2e2',
                color: '#dc2626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 16,
              }}
            >
              <Trash2 size={22} />
            </div>

            <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800, color: '#0f172a' }}>
              Remove from Rejected Ledger?
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b', lineHeight: 1.5 }}>
              Are you sure you want to remove trial{' '}
              <strong style={{ color: '#0f172a' }}>{deleteConfirmItem.trialSerial}</strong> for sample{' '}
              <strong style={{ color: '#0f172a' }}>{deleteConfirmItem.sampleSnapshot?.cnoSerial || 'Sample'}</strong>?
            </p>

            <div
              style={{
                padding: '10px 14px',
                background: '#fffbeb',
                borderRadius: 8,
                border: '1px solid #fde68a',
                fontSize: 12,
                color: '#92400e',
                marginBottom: 20,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
              }}
            >
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2, color: '#d97706' }} />
              <span>
                <strong>Safe Deletion:</strong> The original CNO stock intake and physical inventory will <strong>not</strong> be deleted.
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => setDeleteConfirmItem(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ar-btn-primary"
                style={{ background: '#dc2626', color: '#ffffff' }}
                onClick={handleDeleteConfirm}
              >
                Confirm Removal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Page Header */}
      <div className="ar-page-header">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#64748b' }}>
            <span>AR Portal</span>
            <span>/</span>
            <Link to="/ar/trials" style={{ color: '#475569', textDecoration: 'none', fontWeight: 600 }}>
              Trial & Testing
            </Link>
            <span>/</span>
            <span style={{ color: '#991b1b', fontWeight: 700 }}>Rejected Samples Ledger</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 9,
                background: '#fee2e2',
                border: '1px solid #fca5a5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#991b1b',
              }}
            >
              <XCircle size={20} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#0f172a' }}>
                Rejected Fragrance Samples
              </h1>
              <p style={{ margin: 0, fontSize: 12.5, color: '#64748b' }}>
                Permanent rejection history, sensory defect audits, and supplier traceability
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Link
            to="/ar/trials"
            className="ar-btn-secondary"
            style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}
          >
            <ArrowLeft size={14} />
            <span>Back to Trial Dashboard</span>
          </Link>
          <button
            type="button"
            className="ar-btn-secondary"
            onClick={loadRejectedData}
            disabled={loading}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}
            title="Refresh List"
          >
            <RotateCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="ar-kpi-grid" style={{ marginBottom: 20 }}>
        <div className="ar-kpi-card">
          <div
            className="ar-kpi-icon-box"
            style={{ background: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5' }}
          >
            <XCircle size={18} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">TOTAL REJECTED</span>
            <span className="ar-kpi-value" style={{ color: '#991b1b' }}>{stats.total}</span>
            <span className="ar-kpi-subtext">Owner-confirmed rejections</span>
          </div>
        </div>

        <div className="ar-kpi-card">
          <div
            className="ar-kpi-icon-box"
            style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}
          >
            <Clock size={18} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">POOR LONGEVITY</span>
            <span className="ar-kpi-value">{stats.poorLongevity}</span>
            <span className="ar-kpi-subtext">Failed ≤ 6h benchmark</span>
          </div>
        </div>

        <div className="ar-kpi-card">
          <div
            className="ar-kpi-icon-box"
            style={{ background: '#ffedd5', color: '#c2410c', border: '1px solid #fed7aa' }}
          >
            <AlertTriangle size={18} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">OFF-NOTE / DRYDOWN</span>
            <span className="ar-kpi-value">{stats.sensoryFault}</span>
            <span className="ar-kpi-subtext">Sensory & projection defect</span>
          </div>
        </div>

        <div className="ar-kpi-card">
          <div
            className="ar-kpi-icon-box"
            style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1' }}
          >
            <Building2 size={18} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">AFFECTED SUPPLIERS</span>
            <span className="ar-kpi-value">{stats.uniqueSuppliers}</span>
            <span className="ar-kpi-subtext">{stats.otherRejections} other reasons</span>
          </div>
        </div>
      </div>

      {/* Purchasing Dossier Notice */}
      <div
        className="ar-card"
        style={{
          marginBottom: 16,
          padding: '12px 16px',
          background: 'linear-gradient(90deg, #fff1f2 0%, #fffbeb 50%, #f8fafc 100%)',
          border: '1px solid #fecdd3',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <FlaskConical size={18} style={{ color: '#be123c', flexShrink: 0 }} />
        <div style={{ fontSize: 12.5, color: '#475569', lineHeight: 1.4 }}>
          <strong style={{ color: '#881337', display: 'inline' }}>
            Permanent Supplier Traceability & Purchasing Dossier:{' '}
          </strong>
          Every rejected trial retains a full immutable snapshot of the original supplier, batch code, application body spot, and environmental longevity results.
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div
        className="ar-card"
        style={{
          marginBottom: 16,
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div className="ar-filter-primary" style={{ position: 'relative', flex: 1, minWidth: 260 }}>
          <Search
            size={14}
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
          />
          <input
            type="text"
            className="ar-input"
            style={{ paddingLeft: 30, fontSize: 12.5 }}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search CNO, supplier, code, inspiration, or rejection reason..."
          />
        </div>

        <div className="ar-filter-actions" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0, flex: '1 1 150px' }}>
            <ArSelect
              label="Supplier"
              value={supplierFilter}
              onChange={setSupplierFilter}
              options={supplierOptions}
              width="100%"
            />
          </div>

          <div style={{ minWidth: 0, flex: '1 1 150px' }}>
            <ArSelect
              label="Rejection Reason"
              value={reasonFilter}
              onChange={setReasonFilter}
              options={reasonOptions}
              width="100%"
            />
          </div>
        </div>
      </div>

      {/* Table Section */}
      <div className="ar-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="ar-table-container">
          <div className="ar-table-scroll">
            <table className="ar-table">
            <thead>
              <tr>
                <th style={{ width: '13%' }}>Sample / CNO</th>
                <th style={{ width: '10%' }}>Supplier</th>
                <th style={{ width: '8%' }}>Code</th>
                <th style={{ width: '16%' }}>Inspiration / Formulation</th>
                <th style={{ width: '11%' }}>Application Spot</th>
                <th style={{ width: '10%' }}>Trial Date</th>
                <th style={{ width: '10%' }}>Longevity</th>
                <th style={{ width: '14%' }}>Rejection Reason</th>
                <th style={{ width: '8%' }}>Status</th>
                <th style={{ width: '7%', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
                    <RotateCw size={24} className="animate-spin" style={{ margin: '0 auto 8px', color: 'var(--ar-green)' }} />
                    <div style={{ fontSize: 13, fontWeight: 600 }}>Loading rejected samples ledger...</div>
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: '50%',
                        background: '#f0fdf4',
                        color: '#16a34a',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 12px',
                      }}
                    >
                      <CheckCircle2 size={24} />
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                      No Rejected Samples Found
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#64748b' }}>
                      {searchTerm || supplierFilter !== 'All' || reasonFilter !== 'All'
                        ? 'No rejected samples match the current search filters.'
                        : 'Only samples with an explicit owner REJECT decision are archived here.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredItems.map((item, idx) => {
                  const snap = item.sampleSnapshot || {};
                  const posLabel = POSITION_LABELS[item.position] || item.position?.replace(/_/g, ' ');

                  return (
                    <tr key={`${item.trialId}-${item.slotIndex || idx}`}>
                      {/* Sample / CNO */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <span className="ar-code-badge" style={{ alignSelf: 'flex-start' }}>
                            {snap.cnoSerial || 'CNO-SAMPLE'}
                          </span>
                          <span style={{ fontSize: 11, color: '#64748b' }}>
                            Trial: <strong>{item.trialSerial}</strong>
                          </span>
                        </div>
                      </td>

                      {/* Supplier */}
                      <td>
                        <strong style={{ color: '#0f172a' }}>{snap.supplierName || '—'}</strong>
                      </td>

                      {/* Code */}
                      <td>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#334155' }}>
                          {snap.code || '—'}
                        </span>
                      </td>

                      {/* Inspiration / Formulation */}
                      <td>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>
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

                      {/* Trial Date */}
                      <td>
                        <div style={{ fontSize: 12, color: '#0f172a', fontWeight: 600 }}>
                          {item.appliedDate || (item.appliedAt ? new Date(item.appliedAt).toLocaleDateString('en-IN') : '—')}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          {item.appliedTime || ''}
                        </div>
                      </td>

                      {/* Observed Longevity */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Clock size={12} style={{ color: '#be123c' }} />
                          <strong style={{ color: '#be123c', fontSize: 13 }}>
                            {item.finalObservedLongevity || (item.actualFragranceLongevityHours ? `${item.actualFragranceLongevityHours}h` : `${Math.floor((item.overallLongevityMinutes || 0) / 60)}h`)}
                          </strong>
                        </div>
                        {item.automaticRecommendation === 'RECOMMENDED_FOR_REJECTION' && (
                          <span
                            style={{
                              display: 'inline-block',
                              fontSize: 9.5,
                              fontWeight: 700,
                              color: '#991b1b',
                              background: '#fee2e2',
                              padding: '1px 5px',
                              borderRadius: 3,
                              border: '1px solid #fca5a5',
                              marginTop: 2,
                            }}
                          >
                            ≤6h Threshold
                          </span>
                        )}
                      </td>

                      {/* Rejection Reason */}
                      <td>
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            background: '#fee2e2',
                            color: '#991b1b',
                            border: '1px solid #fca5a5',
                            padding: '2px 8px',
                            borderRadius: 6,
                            fontSize: 11.5,
                            fontWeight: 700,
                          }}
                        >
                          <XCircle size={12} style={{ flexShrink: 0 }} />
                          <span>{item.rejectionReason || 'Rejected'}</span>
                        </div>
                        {item.ownerAssessment && (
                          <p
                            style={{
                              margin: '3px 0 0',
                              fontSize: 11,
                              color: '#64748b',
                              fontStyle: 'italic',
                              maxWidth: 180,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={item.ownerAssessment}
                          >
                            "{item.ownerAssessment}"
                          </p>
                        )}
                      </td>

                      {/* Status */}
                      <td>
                        <span className="ar-badge-status rejected">
                          REJECTED
                        </span>
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                          <button
                            type="button"
                            className="ar-icon-action"
                            onClick={() => handleViewDetails(item)}
                            disabled={detailLoading}
                            title="View Full Trial History"
                            style={{ color: '#475569', background: '#f8fafc', border: '1px solid #e2e8f0' }}
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            type="button"
                            className="ar-icon-action"
                            onClick={() => setDeleteConfirmItem(item)}
                            title="Delete from Rejected Ledger"
                            style={{ color: '#ef4444', background: '#fef2f2', border: '1px solid #fecaca' }}
                          >
                            <Trash2 size={13} />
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
      </div>
    </div>
  );
}
