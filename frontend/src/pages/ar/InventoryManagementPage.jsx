import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Boxes,
  AlertTriangle,
  Clock,
  Calendar,
  CheckCircle,
  Search,
  Filter,
  Plus,
  ArrowRight,
  TrendingUp,
  FlaskConical,
  RefreshCw,
  FileSpreadsheet,
} from 'lucide-react';
import { getCnoSamples } from '../../lib/api.js';
import { exportCnoToExcel } from '../../utils/cnoExport.js';
import ArPagination from '../../components/ar/ArPagination.jsx';

function formatDate(d) {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return String(d);
  }
}

export default function InventoryManagementPage() {
  const navigate = useNavigate();
  const [samples, setSamples] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'urgent7' | 'warning30' | 'healthy'
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    loadInventory();
  }, []);

  async function loadInventory() {
    setLoading(true);
    try {
      const res = await getCnoSamples({ limit: 100 });
      setSamples(res.samples || []);
    } catch (e) {
      console.error('Error loading inventory samples:', e);
    } finally {
      setLoading(false);
    }
  }

  // Calculate shelf-life countdown and status for an item
  const getShelfLifeStatus = (expiryDate) => {
    if (!expiryDate) return { label: 'Indefinite / Not Set', status: 'normal', days: Infinity };
    const now = new Date();
    const exp = new Date(expiryDate);
    const diffTime = exp.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return { label: `Expired ${Math.abs(diffDays)}d ago`, status: 'expired', days: diffDays };
    }
    if (diffDays <= 7) {
      return { label: `⚠️ ${diffDays} day${diffDays === 1 ? '' : 's'} remaining`, status: 'urgent', days: diffDays };
    }
    if (diffDays <= 30) {
      return { label: `⏳ ${diffDays} days remaining`, status: 'warning', days: diffDays };
    }
    return { label: `${diffDays} days remaining`, status: 'healthy', days: diffDays };
  };

  // KPIs
  const metrics = useMemo(() => {
    let urgent7Count = 0;
    let warning30Count = 0;
    let expiredCount = 0;
    let healthyCount = 0;
    let totalUnits = 0;
    let totalValuation = 0;

    samples.forEach((s) => {
      const units = s.boxesReceived || 1;
      const unitPrice = s.price || 0;
      totalUnits += units;
      totalValuation += units * unitPrice;

      if (!s.expiryDate) {
        healthyCount++;
        return;
      }
      const { status } = getShelfLifeStatus(s.expiryDate);
      if (status === 'expired') expiredCount++;
      else if (status === 'urgent') urgent7Count++;
      else if (status === 'warning') warning30Count++;
      else healthyCount++;
    });

    return {
      totalBatches: samples.length,
      urgent7Count,
      warning30Count,
      expiredCount,
      healthyCount,
      totalUnits,
      totalValuation,
    };
  }, [samples]);

  // Filtered samples
  const filteredSamples = useMemo(() => {
    return samples.filter((s) => {
      // Tab filter
      if (filterTab === 'urgent7') {
        const { status } = getShelfLifeStatus(s.expiryDate);
        if (status !== 'urgent' && status !== 'expired') return false;
      } else if (filterTab === 'warning30') {
        const { status } = getShelfLifeStatus(s.expiryDate);
        if (status !== 'warning') return false;
      } else if (filterTab === 'healthy') {
        const { status } = getShelfLifeStatus(s.expiryDate);
        if (status !== 'healthy' && status !== 'normal') return false;
      }

      // Search term
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const str = `${s.serialNo} ${s.supplierName} ${s.code} ${s.inspiration} ${s.usedInProduct}`.toLowerCase();
        if (!str.includes(q)) return false;
      }
      return true;
    });
  }, [samples, filterTab, searchTerm]);

  // Paginated slice for display (10 items per page standard)
  const paginatedSamples = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredSamples.slice(start, start + pageSize);
  }, [filteredSamples, currentPage, pageSize]);

  return (
    <div>
      {/* Top Header */}
      <div className="ar-page-header">
        <div>
          <h1>
            <Boxes size={24} style={{ color: 'var(--ar-green)' }} />
            <span>Inventory Management & Shelf-Life Chronometry</span>
          </h1>
          <p>
            Monitor fragrance stock volume, active valuation, formulation aging, and automated 7-day expiry clearances.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="ar-btn-secondary"
            onClick={() => exportCnoToExcel(filteredSamples, `Motiwala_Stock_Inventory_${new Date().toISOString().slice(0, 10)}.xlsx`)}
            disabled={!filteredSamples.length}
          >
            <FileSpreadsheet size={16} style={{ color: '#16a34a' }} />
            <span>Export Stock Sheet</span>
          </button>
          <button
            type="button"
            className="ar-btn-primary"
            onClick={() => navigate('/ar/stock/add')}
          >
            <Plus size={16} />
            <span>Add Stock</span>
          </button>
        </div>
      </div>

      {/* Critical 7-Day Alert Notification */}
      {(metrics.urgent7Count > 0 || metrics.expiredCount > 0) && (
        <div className={`ar-alert-banner ${metrics.expiredCount > 0 ? 'critical' : ''}`}>
          <AlertTriangle size={22} style={{ color: metrics.expiredCount > 0 ? '#dc2626' : '#d97706', flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>
              ⚠️ Stock Expiry Alert: {metrics.urgent7Count + metrics.expiredCount} Batch{metrics.urgent7Count + metrics.expiredCount > 1 ? 'es' : ''} Require Immediate Attention!
            </strong>
            <p>
              {metrics.expiredCount > 0 && <span><strong>{metrics.expiredCount} batch(es) have expired. </strong></span>}
              {metrics.urgent7Count > 0 && <span><strong>{metrics.urgent7Count} batch(es) expire within 7 days. </strong></span>}
              Please initiate clearance rotation or empty remaining liquid containers to prevent formulation degradation.
            </p>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="ar-kpi-grid">
        <div className="ar-kpi-card">
          <div className="ar-kpi-icon">
            <Boxes size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">Active Stock Batches</span>
            <span className="ar-kpi-value">{metrics.totalBatches}</span>
            <span className="ar-kpi-sub">{metrics.totalUnits} Units in Atelier</span>
          </div>
        </div>

        <div className="ar-kpi-card" style={{ borderColor: metrics.urgent7Count > 0 ? '#f59e0b' : undefined }}>
          <div className="ar-kpi-icon" style={{ background: '#fef3c7', color: '#b45309' }}>
            <AlertTriangle size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">7-Day Expiry Alerts</span>
            <span className="ar-kpi-value" style={{ color: metrics.urgent7Count > 0 ? '#b45309' : undefined }}>
              {metrics.urgent7Count}
            </span>
            <span className="ar-kpi-sub">
              {metrics.expiredCount > 0 ? `${metrics.expiredCount} expired` : 'Requires prompt clearance'}
            </span>
          </div>
        </div>

        <div className="ar-kpi-card">
          <div className="ar-kpi-icon" style={{ background: '#e0f2fe', color: '#0369a1' }}>
            <Clock size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">30-Day Warning</span>
            <span className="ar-kpi-value">{metrics.warning30Count}</span>
            <span className="ar-kpi-sub">Approaching shelf-life end</span>
          </div>
        </div>

        <div className="ar-kpi-card gold">
          <div className="ar-kpi-icon">
            <TrendingUp size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">Stock Valuation (Est.)</span>
            <span className="ar-kpi-value">
              ₹{metrics.totalValuation ? metrics.totalValuation.toLocaleString('en-IN') : '0'}
            </span>
            <span className="ar-kpi-sub">Calculated from unit costs</span>
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="ar-card" style={{ marginBottom: '1.5rem' }}>
        <div
          style={{
            padding: '1rem 1.4rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            borderBottom: '1px solid var(--ar-border)',
            background: '#fafafa',
          }}
        >
          {/* Tabs */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`ar-btn-secondary ${filterTab === 'all' ? 'active-split-btn' : ''}`}
              style={{
                fontSize: 12.5,
                padding: '6px 12px',
                background: filterTab === 'all' ? 'var(--ar-green-light)' : undefined,
                color: filterTab === 'all' ? '#2d4b06' : undefined,
                fontWeight: filterTab === 'all' ? 700 : 500,
                borderColor: filterTab === 'all' ? 'var(--ar-green)' : undefined,
              }}
              onClick={() => {
                setFilterTab('all');
                setCurrentPage(1);
              }}
            >
              All Batches ({metrics.totalBatches})
            </button>
            <button
              type="button"
              className={`ar-btn-secondary ${filterTab === 'urgent7' ? 'active-split-btn' : ''}`}
              style={{
                fontSize: 12.5,
                padding: '6px 12px',
                background: filterTab === 'urgent7' ? '#fef3c7' : undefined,
                color: filterTab === 'urgent7' ? '#92400e' : undefined,
                fontWeight: filterTab === 'urgent7' ? 700 : 500,
                borderColor: filterTab === 'urgent7' ? '#f59e0b' : undefined,
              }}
              onClick={() => {
                setFilterTab('urgent7');
                setCurrentPage(1);
              }}
            >
              ⚠️ Urgent ≤ 7 Days ({metrics.urgent7Count + metrics.expiredCount})
            </button>
            <button
              type="button"
              className={`ar-btn-secondary ${filterTab === 'warning30' ? 'active-split-btn' : ''}`}
              style={{
                fontSize: 12.5,
                padding: '6px 12px',
                background: filterTab === 'warning30' ? '#e0f2fe' : undefined,
                color: filterTab === 'warning30' ? '#0369a1' : undefined,
                fontWeight: filterTab === 'warning30' ? 700 : 500,
                borderColor: filterTab === 'warning30' ? '#0284c7' : undefined,
              }}
              onClick={() => {
                setFilterTab('warning30');
                setCurrentPage(1);
              }}
            >
              ⏳ 30-Day Warning ({metrics.warning30Count})
            </button>
            <button
              type="button"
              className={`ar-btn-secondary ${filterTab === 'healthy' ? 'active-split-btn' : ''}`}
              style={{
                fontSize: 12.5,
                padding: '6px 12px',
                background: filterTab === 'healthy' ? 'var(--ar-green-light)' : undefined,
                color: filterTab === 'healthy' ? '#2d4b06' : undefined,
                fontWeight: filterTab === 'healthy' ? 700 : 500,
                borderColor: filterTab === 'healthy' ? 'var(--ar-green)' : undefined,
              }}
              onClick={() => {
                setFilterTab('healthy');
                setCurrentPage(1);
              }}
            >
              ✅ Healthy Stock ({metrics.healthyCount})
            </button>
          </div>

          {/* Quick Search */}
          <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: '100%' }}>
            <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              className="ar-input"
              style={{ paddingLeft: '32px', fontSize: 13 }}
              placeholder="Search serial, code, supplier..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>
        </div>

        {/* Table View */}
        <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
          <table className="ar-table">
            <thead>
              <tr>
                <th>Batch / Code</th>
                <th>Supplier</th>
                <th>Inspiration / Product</th>
                <th>Units / Boxes</th>
                <th>Price & Valuation</th>
                <th>Expiry Date</th>
                <th>Shelf-Life Status</th>
                <th style={{ textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '40px 0', color: 'var(--ar-text-muted)' }}>
                    Loading stock chronometry...
                  </td>
                </tr>
              ) : filteredSamples.length === 0 ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '50px 0' }}>
                    <Boxes size={36} style={{ color: 'var(--ar-text-sub)', margin: '0 auto 10px', display: 'block' }} />
                    <strong style={{ display: 'block', fontSize: 14, color: 'var(--ar-text-main)' }}>
                      No Inventory Batches Found
                    </strong>
                    <p style={{ margin: '4px 0 14px', fontSize: 12.5, color: 'var(--ar-text-muted)' }}>
                      {searchTerm ? 'Try adjusting your search criteria.' : 'Log your first fragrance stock batch using Add Stock.'}
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedSamples.map((s) => {
                  const shelf = getShelfLifeStatus(s.expiryDate);
                  const units = s.boxesReceived || 1;
                  const unitPrice = s.price || 0;
                  const batchTotal = units * unitPrice;

                  return (
                    <tr key={s._id || s.id || s.serialNo}>
                      {/* Batch & Code */}
                      <td>
                        <strong style={{ display: 'block', color: 'var(--ar-text-main)' }}>
                          {s.serialNo}
                        </strong>
                        <span className="ar-code-badge">{s.code}</span>
                      </td>

                      {/* Supplier */}
                      <td>
                        <span style={{ fontWeight: 600 }}>{s.supplierName}</span>
                      </td>

                      {/* Inspiration */}
                      <td>
                        <strong>{s.inspiration || s.usedInProduct || 'Direct Formula'}</strong>
                        <small style={{ display: 'block', color: '#64748b', fontSize: 11.5 }}>
                          {s.profile} · {(s.suitableFor || []).slice(0, 2).join(', ')}
                        </small>
                      </td>

                      {/* Units */}
                      <td>
                        <strong style={{ fontSize: 14 }}>{units}</strong>
                        <span style={{ color: '#64748b', fontSize: 12 }}> boxes/vials</span>
                      </td>

                      {/* Price & Valuation */}
                      <td>
                        <strong style={{ color: 'var(--ar-green-dark, #2d4b06)' }}>
                          {unitPrice ? `₹${unitPrice.toLocaleString('en-IN')}` : '—'}
                        </strong>
                        {batchTotal > 0 && (
                          <small style={{ display: 'block', color: '#64748b', fontSize: 11 }}>
                            Total: ₹{batchTotal.toLocaleString('en-IN')}
                          </small>
                        )}
                      </td>

                      {/* Expiry Date */}
                      <td>
                        <span style={{ fontSize: 12.5, color: '#334155' }}>
                          {formatDate(s.expiryDate)}
                        </span>
                      </td>

                      {/* Shelf Life Status Badge */}
                      <td>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 8px',
                            borderRadius: 6,
                            fontSize: 11.5,
                            fontWeight: 700,
                            background:
                              shelf.status === 'expired'
                                ? '#fee2e2'
                                : shelf.status === 'urgent'
                                ? '#fef3c7'
                                : shelf.status === 'warning'
                                ? '#e0f2fe'
                                : '#f1f5f9',
                            color:
                              shelf.status === 'expired'
                                ? '#b91c1c'
                                : shelf.status === 'urgent'
                                ? '#92400e'
                                : shelf.status === 'warning'
                                ? '#0369a1'
                                : '#334155',
                          }}
                        >
                          {shelf.label}
                        </span>
                      </td>

                      {/* Action */}
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="ar-btn-secondary"
                          style={{ padding: '4px 10px', fontSize: 12 }}
                          onClick={() => navigate('/ar/stock/view')}
                        >
                          View Dossier
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Enterprise Pagination (Rule: Any view > 10 items) */}
        {filteredSamples.length > 0 && (
          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--ar-border)' }}>
            <ArPagination
              currentPage={currentPage}
              totalItems={filteredSamples.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </div>
    </div>
  );
}

