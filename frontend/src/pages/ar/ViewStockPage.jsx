import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ListFilter,
  Search,
  Plus,
  FileDown,
  FileSpreadsheet,
  FileText,
  Eye,
  Trash2,
  X,
  RotateCw,
  RotateCcw,
  FlaskConical,
  Calendar,
  Layers,
  Thermometer,
  Clock,
  Tag,
  CheckCircle,
  Sparkles,
  Printer,
  Download,
  AlertTriangle,
  Upload,
  FileUp,
  AlertCircle,
  CheckCircle2,
  Boxes,
  ChevronDown,
  ChevronUp,
  Building2,
} from 'lucide-react';
import { startOfDay, endOfDay } from 'date-fns';
import { getCnoSamples, deleteCnoSample, createCnoSample } from '../../lib/api.js';
import {
  exportCnoToExcel,
  exportSingleCnoPdf,
  downloadCnoExcelTemplate,
  validateAndParseCnoExcel,
} from '../../utils/cnoExport.js';
import ArSelect from '../../components/ar/ArSelect.jsx';
import ArDateRangePicker from '../../components/ar/ArDateRangePicker.jsx';
import ArPagination from '../../components/ar/ArPagination.jsx';
import EvaluateSampleModal, { getLifecycleBadgeMeta } from '../../components/ar/EvaluateSampleModal.jsx';

export default function ViewStockPage() {
  const navigate = useNavigate();

  const [samples, setSamples] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [idealForFilter, setIdealForFilter] = useState('All');
  const [profileFilter, setProfileFilter] = useState('All');
  const [dateRange, setDateRange] = useState(null); // [start, end]

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Selected sample for view modal and active sub-formulation index
  const [activeModalSample, setActiveModalSample] = useState(null);
  const [selectedSubFormIdx, setSelectedSubFormIdx] = useState(0);

  // Formulation-scoped evaluation modal state (tabs handle multi-formulation batches directly)
  const [evaluateTarget, setEvaluateTarget] = useState(null); // { sample, formulationId, formulationIndex }
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState(null);

  // Accordion Expand State for Batch Rows
  const [expandedBatches, setExpandedBatches] = useState(new Set());

  const toggleBatch = (id) => {
    setExpandedBatches((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Excel Import & Toast State
  const fileInputRef = React.useRef(null);
  const [importing, setImporting] = useState(false);
  const [importModalError, setImportModalError] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  const triggerToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  const handleFileImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setImporting(true);
    setImportModalError(null);

    const result = await validateAndParseCnoExcel(file);
    if (!result.success) {
      setImporting(false);
      setImportModalError({
        message: result.error,
        missingColumns: result.missingColumns || [],
        detectedHeaders: result.detectedHeaders || [],
      });
      return;
    }

    try {
      const rows = result.rows;
      const masterSerial = rows[0]?.serialNo || `CNO-IMP-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
      const batchId = `BATCH-IMP-${Date.now()}`;
      const totalUnits = rows.reduce((sum, r) => sum + (r.boxesReceived || 1), 0);
      const totalValuation = rows.reduce((sum, r) => sum + ((r.boxesReceived || 1) * (r.price || 0)), 0);

      const batchPayload = {
        serialNo: masterSerial,
        batchId,
        sampleDate: rows[0]?.sampleDate ? new Date(rows[0].sampleDate) : new Date(),
        supplierName: Array.from(new Set(rows.map((r) => r.supplierName))).join(', '),
        code: rows.map((r) => r.code).join(', '),
        inspiration: `${rows.length} Formulation${rows.length > 1 ? 's' : ''}: ${rows.map((r) => r.inspiration).filter(Boolean).slice(0, 3).join(', ')}`,
        usedInProduct: Array.from(new Set(rows.map((r) => r.usedInProduct).filter(Boolean))).join(', '),
        idealFor: rows[0]?.idealFor || 'Unisex',
        suitableFor: Array.from(new Set(rows.flatMap((r) => r.suitableFor || []))),
        boxesReceived: totalUnits,
        price: rows[0]?.price || 0,
        totalItems: rows.length,
        totalUnits,
        totalValuation,
        items: rows,
        status: 'Under Review',
        remarks: `Imported from Excel (${rows.length} rows)`,
      };

      await createCnoSample(batchPayload);
      await loadSamples();
      setImporting(false);
      triggerToast(`🎉 Successfully imported ${result.count} formulations as 1 consolidated batch!`);
    } catch (err) {
      setImporting(false);
      setImportModalError({
        message: `Database save error: ${err.message}`,
      });
    }
  };

  useEffect(() => {
    loadSamples();
  }, []);

  async function loadSamples() {
    setLoading(true);
    try {
      const res = await getCnoSamples({ limit: 100 });
      setSamples(res.samples || []);
    } catch (e) {
      console.error('Error loading samples:', e);
    } finally {
      setLoading(false);
    }
  }

  // Reactive live filtering across all dimensions
  const filteredSamples = useMemo(() => {
    return samples.filter((s) => {
      // 1. Gender / Ideal For
      if (idealForFilter !== 'All') {
        const itemGender = (s.idealFor || '').trim().toLowerCase();
        const targetGender = idealForFilter.toLowerCase();
        if (itemGender !== targetGender) return false;
      }

      // 2. Olfactory Profile
      if (profileFilter !== 'All') {
        const itemProfile = (s.profile || '').trim().toLowerCase();
        const targetProfile = profileFilter.toLowerCase();
        if (!itemProfile.includes(targetProfile)) return false;
      }

      // 3. Date Range Filter
      if (dateRange && (dateRange[0] || dateRange[1])) {
        const start = startOfDay(dateRange[0] || dateRange[1]);
        const end = endOfDay(dateRange[1] || dateRange[0] || start);

        let match = false;
        if (s.sampleDate) {
          const sd = new Date(s.sampleDate);
          if (!isNaN(sd) && sd >= start && sd <= end) match = true;
        }
        if (!match && s.receivedDate) {
          const rd = new Date(s.receivedDate);
          if (!isNaN(rd) && rd >= start && rd <= end) match = true;
        }
        if (!match) return false;
      }

      // 4. Search query (matches batch root + child formulations)
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchSerial = (s.serialNo || '').toLowerCase().includes(q);
        const matchCode = (s.code || '').toLowerCase().includes(q);
        const matchSupplier = (s.supplierName || '').toLowerCase().includes(q);
        const matchInspiration = (s.inspiration || '').toLowerCase().includes(q);
        const matchProduct = (s.usedInProduct || '').toLowerCase().includes(q);
        const matchRemarks = (s.remarks || '').toLowerCase().includes(q);
        const matchProfile = (s.profile || '').toLowerCase().includes(q);
        const matchLocation = (s.location?.formatted || s.location?.boxNo || s.location?.zone || '').toLowerCase().includes(q);
        const matchSubItems = Array.isArray(s.items) && s.items.some((it) =>
          [it?.formulationId, it?.serialNo, it?.code, it?.supplierName, it?.inspiration, it?.usedInProduct]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q)
        );
        if (!matchSerial && !matchCode && !matchSupplier && !matchInspiration && !matchProduct && !matchRemarks && !matchProfile && !matchLocation && !matchSubItems) {
          return false;
        }
      }

      return true;
    });
  }, [samples, searchTerm, idealForFilter, profileFilter, dateRange]);

  const isFiltered =
    searchTerm.trim() !== '' ||
    idealForFilter !== 'All' ||
    profileFilter !== 'All' ||
    Boolean(dateRange);

  const handleSearchChange = (val) => {
    setSearchTerm(val);
    setCurrentPage(1);
  };

  const handleGenderChange = (val) => {
    setIdealForFilter(val);
    setCurrentPage(1);
  };

  const handleProfileChange = (val) => {
    setProfileFilter(val);
    setCurrentPage(1);
  };

  const handleDateRangeChange = (range) => {
    setDateRange(range);
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    setSearchTerm('');
    setIdealForFilter('All');
    setProfileFilter('All');
    setDateRange(null);
    setCurrentPage(1);
  };

  // Pagination Slice
  const paginatedSamples = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredSamples.slice(start, start + pageSize);
  }, [filteredSamples, currentPage, pageSize]);

  const openEvaluateForFormulation = (batchSample, item = null, idx = 0) => {
    const fid =
      item?.formulationId ||
      (item?.serialNo && /-F\d+$/i.test(item.serialNo) ? item.serialNo : null) ||
      `${batchSample.serialNo}-F${String(idx + 1).padStart(2, '0')}`;
    setEvaluateTarget({
      sample: batchSample,
      formulationId: fid,
      formulationIndex: idx,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmTarget) return;
    const { id, serial } = deleteConfirmTarget;
    try {
      await deleteCnoSample(id);
      setSamples((prev) => prev.filter((s) => (s._id || s.id) !== id));
      if (activeModalSample && (activeModalSample._id || activeModalSample.id) === id) {
        setActiveModalSample(null);
      }
      setDeleteConfirmTarget(null);
      triggerToast(`Removed stock batch ${serial} cleanly.`);
    } catch (err) {
      setDeleteConfirmTarget(null);
      triggerToast(`Error deleting sample: ${err.message}`);
    }
  };

  // Helper date formatter
  const formatDate = (dateVal) => {
    if (!dateVal) return '—';
    try {
      return new Date(dateVal).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return String(dateVal);
    }
  };

  // Helper: Compact & Creative Inspiration Benchmark Pill
  const renderInspirationPill = (inspStr, key) => {
    if (!inspStr) return <span key={key} style={{ color: 'var(--ar-text-sub)', fontSize: 11 }}>—</span>;

    const match = String(inspStr).match(/^(.*?)\s*\((.*?)\)$/);
    const name = match ? match[1].trim() : String(inspStr).trim();
    const house = match ? match[2].trim() : null;

    return (
      <div
        key={key}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          background: 'rgba(140, 179, 36, 0.08)',
          border: '1px solid rgba(140, 179, 36, 0.28)',
          borderRadius: 5,
          padding: '1.5px 7px',
          fontSize: 11,
          lineHeight: 1.3,
          maxWidth: 210,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
        title={inspStr}
      >
        <Sparkles size={9} style={{ color: 'var(--ar-green)', flexShrink: 0 }} />
        <strong style={{ color: '#1e293b', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {name}
        </strong>
        {house && (
          <span style={{ color: '#64748b', fontSize: 10, fontWeight: 500, flexShrink: 0 }}>
            · {house}
          </span>
        )}
      </div>
    );
  };

  // KPI Statistics Calculation
  const stats = useMemo(() => {
    const total = samples.length;
    const inspired = samples.filter((s) => s.inspiration && s.inspiration.trim()).length;
    const totalPackages = samples.reduce(
      (acc, s) => acc + (s.packageCount ?? s.boxesReceived ?? s.totalUnits ?? 1),
      0
    );
    const suppliers = new Set(samples.map((s) => (s.supplierName || '').trim()).filter(Boolean)).size;
    return { total, inspired, totalPackages, suppliers };
  }, [samples]);

  // 7-day expiry chronometry calculation
  const expiryStats = useMemo(() => {
    const now = new Date();
    const nextWeek = new Date();
    nextWeek.setDate(now.getDate() + 7);

    const expiringSoon = samples.filter((s) => {
      if (!s.expiryDate) return false;
      const exp = new Date(s.expiryDate);
      return exp >= now && exp <= nextWeek;
    });

    const expired = samples.filter((s) => {
      if (!s.expiryDate) return false;
      const exp = new Date(s.expiryDate);
      return exp < now;
    });

    return { expiringSoon, expired };
  }, [samples]);

  return (
    <div>
      {/* Header */}
      <div className="ar-page-header">
        <div>
          <h1>
            <ListFilter size={24} style={{ color: 'var(--ar-green)' }} />
            <span>Fragrance Stock Registry</span>
          </h1>
          <p>
            Review all incoming fragrance formulation stock, view full technical evaluations, and export PDF / Excel sheets.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Hidden File Input for Excel Import */}
          <input
            type="file"
            ref={fileInputRef}
            accept=".xlsx, .xls"
            style={{ display: 'none' }}
            onChange={handleFileImport}
          />

          {/* Import Excel Button */}
          <button
            type="button"
            className="ar-btn-secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            title="Import formulations batch from Excel (.xlsx)"
            style={{
              borderColor: 'var(--ar-green)',
              color: '#273c09',
              background: 'rgba(140, 179, 36, 0.1)',
              fontWeight: 700,
            }}
          >
            <Upload size={15} style={{ color: 'var(--ar-green)' }} />
            <span>{importing ? 'Importing...' : 'Import Excel'}</span>
          </button>

          {/* Download Template Button */}
          <button
            type="button"
            className="ar-btn-secondary"
            onClick={downloadCnoExcelTemplate}
            title="Download verified empty Excel template with required column structure"
          >
            <Download size={14} style={{ color: '#64748b' }} />
            <span>Template</span>
          </button>

          {/* Export Excel Button */}
          <button
            type="button"
            className="ar-btn-secondary"
            onClick={() => exportCnoToExcel(filteredSamples, `Motiwala_Stock_Registry_${new Date().toISOString().slice(0, 10)}.xlsx`)}
            disabled={!filteredSamples.length}
            title="Download active registry as Excel (.xlsx)"
          >
            <FileSpreadsheet size={16} style={{ color: '#16a34a' }} />
            <span>Export Excel {filteredSamples.length ? `(${filteredSamples.length})` : ''}</span>
          </button>

          {/* Add Stock Button */}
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

      {/* 7-DAY EXPIRY ALERT NOTIFICATION BANNER */}
      {(expiryStats.expiringSoon.length > 0 || expiryStats.expired.length > 0) && (
        <div className={`ar-alert-banner ${expiryStats.expired.length > 0 ? 'critical' : ''}`} style={{ padding: '8px 14px', gap: 10 }}>
          <AlertTriangle size={15} style={{ color: expiryStats.expired.length > 0 ? '#dc2626' : '#d97706', flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong style={{ fontSize: 13 }}>
              Stock Expiry Notice: {expiryStats.expiringSoon.length + expiryStats.expired.length} Fragrance Batch{expiryStats.expiringSoon.length + expiryStats.expired.length > 1 ? 'es' : ''} Require Attention
            </strong>
            <p style={{ fontSize: 12, margin: '2px 0 0' }}>
              {expiryStats.expired.length > 0 && <span><strong>{expiryStats.expired.length} batch(es) expired. </strong></span>}
              {expiryStats.expiringSoon.length > 0 && <span><strong>{expiryStats.expiringSoon.length} batch(es) expire within 7 days.</strong> </span>}
              Review stock to empty containers or prioritize clearance rotation.
            </p>
          </div>
        </div>
      )}

      {/* KPI METRIC CARDS */}
      <div className="ar-kpi-grid">
        <div className="ar-kpi-card">
          <div className="ar-kpi-icon">
            <FlaskConical size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">Total Formulations</span>
            <span className="ar-kpi-value">{stats.total}</span>
            <span className="ar-kpi-sub">Verified Laboratory Entries</span>
          </div>
        </div>

        <div className="ar-kpi-card gold">
          <div className="ar-kpi-icon">
            <Sparkles size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">Benchmark Accords</span>
            <span className="ar-kpi-value">{stats.inspired}</span>
            <span className="ar-kpi-sub">Global Icons Matched</span>
          </div>
        </div>

        <div className="ar-kpi-card amber">
          <div className="ar-kpi-icon">
            <Boxes size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">Warehouse Packages</span>
            <span className="ar-kpi-value">{stats.totalPackages}</span>
            <span className="ar-kpi-sub">Total Stock Units</span>
          </div>
        </div>

        <div className="ar-kpi-card emerald">
          <div className="ar-kpi-icon">
            <Tag size={22} />
          </div>
          <div className="ar-kpi-content">
            <span className="ar-kpi-label">Master Suppliers</span>
            <span className="ar-kpi-value">{stats.suppliers}</span>
            <span className="ar-kpi-sub">International Fragrance Houses</span>
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="ar-table-container">
        {/* Search & Filter Bar */}
        <div className="ar-filter-bar">
          <div className="ar-filter-primary" style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 260 }}>
            <div className="ar-search-box" style={{ flex: 1 }}>
              <Search size={16} className="ar-search-icon" />
              <input
                type="text"
                className="ar-input"
                placeholder="Search serial, code, supplier, inspiration..."
                value={searchTerm}
                onChange={(e) => handleSearchChange(e.target.value)}
              />
            </div>

            {/* Rows selector shifted beside search filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
              <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#64748b', whiteSpace: 'nowrap' }}>
                Rows:
              </span>
              <ArSelect
                value={String(pageSize)}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                options={[
                  { label: '5', value: '5' },
                  { label: '10', value: '10' },
                  { label: '25', value: '25' },
                  { label: '50', value: '50' },
                ]}
                width={70}
                minWidth={70}
                searchable={false}
              />
            </div>
          </div>

          <div className="ar-filter-actions">
            {/* Filter by Ideal For (Gender) with ArSelect (Image 1 replica) */}
            <ArSelect
              value={idealForFilter}
              onChange={(e) => handleGenderChange(e.target.value)}
              options={[
                { label: 'All Genders', value: 'All' },
                { label: 'Men', value: 'Men' },
                { label: 'Women', value: 'Women' },
                { label: 'Unisex', value: 'Unisex' },
              ]}
              width={140}
              searchable={false}
            />

            {/* Filter by Profile with ArSelect (Image 1 replica) */}
            <ArSelect
              value={profileFilter}
              onChange={(e) => handleProfileChange(e.target.value)}
              options={[
                { label: 'All Profiles', value: 'All' },
                { label: 'French', value: 'French' },
                { label: 'Oriental', value: 'Oriental' },
                { label: 'Arabic / Khaliji', value: 'Arabic / Khaliji' },
                { label: 'Fresh Aquatic', value: 'Fresh Aquatic' },
                { label: 'Woody & Smoky', value: 'Woody & Smoky' },
                { label: 'Amber Gourmand', value: 'Amber Gourmand' },
                { label: 'Floral Musky', value: 'Floral Musky' },
                { label: 'Spicy Leather', value: 'Spicy Leather' },
              ]}
              width={160}
              searchable={true}
            />

            {/* Filter by Date Range (Image 2 replica) */}
            <ArDateRangePicker
              value={dateRange}
              onChange={handleDateRangeChange}
              placeholder="Filter by Date Range"
            />

            {/* Clear All Filters + Sample Count + Refresh */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              {isFiltered && (
                <button
                  type="button"
                  className="ar-btn-secondary"
                  onClick={handleClearFilters}
                  style={{
                    padding: '7px 11px',
                    fontSize: 12,
                    color: '#e11d48',
                    borderColor: '#fecdd3',
                    background: '#fff1f2',
                  }}
                  title="Reset all active filters"
                >
                  <X size={13} />
                  <span>Clear</span>
                </button>
              )}

              {/* Filter count indicator */}
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ar-text-muted)', whiteSpace: 'nowrap' }}>
                {filteredSamples.length} {filteredSamples.length === 1 ? 'sample' : 'samples'}
              </span>

              {/* Refresh Button */}
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={loadSamples}
                title="Refresh Registry from Atlas"
                style={{ padding: '8px 12px' }}
              >
                <RotateCw size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* Responsive Table */}
        <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
          <table className="ar-table">
            <thead>
              <tr>
                <th>Serial & Code</th>
                <th>Supplier</th>
                <th>Location</th>
                <th>Package & Qty</th>
                <th>Price & Expiry</th>
                <th>Sample Date</th>
                <th>Inspiration</th>
                <th>Ideal For</th>
                <th>Suitable Uses</th>
                <th>Profile</th>
                <th>Used In Product</th>
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="12" style={{ textAlign: 'center', padding: '40px 0', color: 'var(--ar-text-muted)' }}>
                    Loading samples from MongoDB Atlas...
                  </td>
                </tr>
              ) : paginatedSamples.length === 0 ? (
                <tr>
                  <td colSpan="12" style={{ textAlign: 'center', padding: '50px 0' }}>
                    <FlaskConical size={36} style={{ color: 'var(--ar-text-sub)', margin: '0 auto 10px', display: 'block' }} />
                    <strong style={{ display: 'block', fontSize: 14, color: 'var(--ar-text-main)' }}>
                      {isFiltered ? 'No Stock Records Match the Active Filters' : 'No Fragrance Stock Found'}
                    </strong>
                    <p style={{ margin: '4px 0 14px', fontSize: 12.5, color: 'var(--ar-text-muted)' }}>
                      {isFiltered
                        ? 'Try clearing search terms or selecting different gender or date options.'
                        : 'Register your first supplier fragrance stock using the Add Stock form.'}
                    </p>
                    {isFiltered ? (
                      <button
                        type="button"
                        className="ar-btn-secondary"
                        onClick={handleClearFilters}
                        style={{ margin: '0 auto' }}
                      >
                        <RotateCcw size={14} />
                        <span>Reset All Filters</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="ar-btn-primary"
                        onClick={() => navigate('/ar/stock/add')}
                        style={{ margin: '0 auto' }}
                      >
                        <Plus size={15} />
                        <span>Add Stock</span>
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedSamples.map((s) => {
                  const rowId = s._id || s.id || s.serialNo;
                  const isBatch = Array.isArray(s.items) && s.items.length > 1;
                  const isExpanded = expandedBatches.has(rowId);

                  return (
                    <React.Fragment key={rowId}>
                      <tr style={{ background: isBatch ? 'rgba(140, 179, 36, 0.03)' : undefined }}>
                        {/* Serial & Code */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 13.5, color: 'var(--ar-text-main)' }}>
                                {s.serialNo}
                              </strong>
                              {isBatch && (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    padding: '2px 8px',
                                    borderRadius: 999,
                                    fontSize: 10.5,
                                    fontWeight: 800,
                                    background: 'linear-gradient(135deg, rgba(140, 179, 36, 0.18) 0%, rgba(198, 165, 107, 0.18) 100%)',
                                    color: '#273c09',
                                    border: '1px solid rgba(140, 179, 36, 0.45)',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  <Boxes size={11} style={{ color: 'var(--ar-green)' }} />
                                  <span>{s.items.length} Formulations</span>
                                </span>
                              )}
                            </div>

                            {/* Codes & inline toggle */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                              {isBatch ? (
                                <>
                                  {s.items.slice(0, 3).map((sub, i) => (
                                    <span
                                      key={i}
                                      className="ar-code-badge"
                                      style={{
                                        fontSize: 11,
                                        padding: '1px 6px',
                                        background: '#f8fafc',
                                        border: '1px solid #e2e8f0',
                                      }}
                                      title={sub.inspiration || sub.code}
                                    >
                                      {sub.code || `Item ${i + 1}`}
                                    </span>
                                  ))}
                                  {s.items.length > 3 && (
                                    <span style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>
                                      +{s.items.length - 3} more
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => toggleBatch(rowId)}
                                    style={{
                                      background: isExpanded ? 'rgba(140, 179, 36, 0.2)' : '#f1f5f9',
                                      color: isExpanded ? '#273c09' : '#475569',
                                      border: '1px solid',
                                      borderColor: isExpanded ? 'var(--ar-green)' : '#cbd5e1',
                                      borderRadius: 4,
                                      padding: '1px 6px',
                                      fontSize: 10.5,
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 3,
                                      marginTop: 1,
                                    }}
                                    title={isExpanded ? 'Collapse sub-formulations' : 'Expand all sub-formulations in this batch'}
                                  >
                                    {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                                    <span>{isExpanded ? 'Hide' : 'Expand'}</span>
                                  </button>
                                </>
                              ) : (
                                <span className="ar-code-badge">{s.code}</span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Supplier */}
                        <td>
                          {isBatch ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {Array.from(new Set(s.items.map((it) => it.supplierName).filter(Boolean))).map((sup, i) => (
                                <span
                                  key={i}
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: 600,
                                    color: '#334155',
                                    background: '#f8fafc',
                                    padding: '1px 6px',
                                    borderRadius: 4,
                                    border: '1px solid #e2e8f0',
                                  }}
                                >
                                  {sup}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span style={{ fontWeight: 600 }}>{s.supplierName}</span>
                          )}
                        </td>

                        {/* Warehouse Location */}
                        <td>
                          {s.location?.formatted ? (
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '2px 7px',
                                borderRadius: 6,
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                fontSize: 11,
                                color: '#1e293b',
                                fontWeight: 600,
                                maxWidth: 160,
                              }}
                              title={`Warehouse: ${s.location.formatted}${s.location.notes ? ` (${s.location.notes})` : ''}`}
                            >
                              <Building2 size={12} style={{ color: 'var(--ar-green)', flexShrink: 0 }} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {s.location.formatted}
                              </span>
                            </div>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: 11 }}>—</span>
                          )}
                        </td>

                        {/* Package Count & Sample Quantity */}
                        <td>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: '#1e293b' }}>
                            {s.packageCount ?? s.totalUnits ?? s.boxesReceived ?? 1} <span style={{ fontSize: 10.5, fontWeight: 500, color: '#64748b' }}>pkgs</span>
                          </div>
                          {s.sampleQuantity > 0 && (
                            <span
                              style={{
                                display: 'inline-block',
                                fontSize: 10.5,
                                fontWeight: 700,
                                color: '#0284c7',
                                background: '#f0f9ff',
                                border: '1px solid #bae6fd',
                                borderRadius: 4,
                                padding: '1px 5px',
                                marginTop: 2,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {s.sampleQuantity} {s.quantityUnit || 'ml'}
                            </span>
                          )}
                        </td>

                        {/* Price & Expiry */}
                        <td>
                          <div style={{ fontWeight: 700, color: 'var(--ar-green-dark, #2d4b06)', fontSize: 13.5 }}>
                            {s.totalValuation
                              ? `Total ₹${s.totalValuation.toLocaleString('en-IN')}`
                              : s.price
                              ? `₹${s.price}`
                              : <span style={{ color: '#94a3b8' }}>—</span>}
                          </div>
                          {isBatch && (
                            <small style={{ color: '#64748b', fontSize: 11, display: 'block', marginTop: 1 }}>
                              {s.items.length} items combined
                            </small>
                          )}
                          {(() => {
                            const effExp = s.expiryDate || (isBatch && s.items?.find((it) => it.expiryDate)?.expiryDate);
                            if (!effExp) return <span style={{ fontSize: 10.5, color: '#94a3b8' }}>No exp</span>;
                            const now = new Date();
                            const nextWeek = new Date();
                            nextWeek.setDate(now.getDate() + 7);
                            const exp = new Date(effExp);
                            const isExpired = exp < now;
                            const isSoon = exp >= now && exp <= nextWeek;
                            return (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                  fontSize: 10,
                                  fontWeight: 700,
                                  borderRadius: 4,
                                  padding: '1px 5px',
                                  marginTop: 2,
                                  background: isExpired ? '#fef2f2' : isSoon ? '#fffbeb' : '#f8fafc',
                                  color: isExpired ? '#dc2626' : isSoon ? '#b45309' : '#475569',
                                  border: isExpired ? '1px solid #fecaca' : isSoon ? '1px solid #fde68a' : '1px solid #e2e8f0',
                                  whiteSpace: 'nowrap',
                                }}
                                title={`Expiry Date: ${formatDate(effExp)}`}
                              >
                                <AlertTriangle size={10} style={{ color: isExpired ? '#dc2626' : '#d97706', flexShrink: 0 }} />
                                <span>{isExpired ? 'Expired' : isSoon ? 'Expiring Soon' : `Exp: ${formatDate(effExp)}`}</span>
                              </span>
                            );
                          })()}
                        </td>

                        {/* Sample Date */}
                        <td>
                          <span style={{ color: 'var(--ar-text-muted)', fontSize: 12 }}>
                            {formatDate(s.sampleDate)}
                          </span>
                        </td>

                        {/* Inspiration */}
                        <td style={{ minWidth: 150, maxWidth: 220 }}>
                          {isBatch ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
                              {Array.from(new Set(s.items.map((it) => it.inspiration).filter(Boolean)))
                                .slice(0, 3)
                                .map((insp, i) => renderInspirationPill(insp, i))}
                              {Array.from(new Set(s.items.map((it) => it.inspiration).filter(Boolean))).length > 3 && (
                                <span style={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>
                                  +{Array.from(new Set(s.items.map((it) => it.inspiration).filter(Boolean))).length - 3} more
                                </span>
                              )}
                            </div>
                          ) : (
                            renderInspirationPill(s.inspiration)
                          )}
                        </td>

                        {/* Ideal For */}
                        <td>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 8px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 700,
                              background:
                                s.idealFor === 'Men'
                                  ? '#e0f2fe'
                                  : s.idealFor === 'Women'
                                  ? '#fce7f3'
                                  : '#f1f5f9',
                              color:
                                s.idealFor === 'Men'
                                  ? '#0369a1'
                                  : s.idealFor === 'Women'
                                  ? '#be185d'
                                  : '#334155',
                            }}
                          >
                            {s.idealFor || 'Unisex'}
                          </span>
                        </td>

                        {/* Suitable Uses */}
                        <td style={{ maxWidth: 220 }}>
                          {s.suitableFor && s.suitableFor.length ? (
                            s.suitableFor.map((item) => (
                              <span key={item} className="ar-format-pill">
                                {item}
                              </span>
                            ))
                          ) : (
                            <span style={{ color: 'var(--ar-text-sub)' }}>—</span>
                          )}
                        </td>

                        {/* Profile */}
                        <td>
                          <span style={{ fontSize: 12.5, fontWeight: 600, color: '#334155' }}>
                            {s.profile || 'French'}
                          </span>
                        </td>

                        {/* Used In Product */}
                        <td style={{ maxWidth: 160 }}>
                          <span style={{ fontSize: 12, color: '#0f172a', fontWeight: 600 }}>
                            {s.usedInProduct || 'Direct Formulation'}
                          </span>
                        </td>

                        {/* Action Button Group */}
                        <td>
                          <div className="ar-action-btn-group" style={{ justifyContent: 'center' }}>
                            {/* Evaluate Sample — opens directly into the tabbed Evaluate Dossier modal */}
                            <button
                              type="button"
                              className="ar-icon-action"
                              title={
                                isBatch
                                  ? `Evaluate Formulations in ${s.serialNo} (Tabbed Dossier)`
                                  : 'Evaluate Formulation (Olfactory Trial & Perfume Matching)'
                              }
                              onClick={() => openEvaluateForFormulation(s, s.items?.[0] || null, 0)}
                              style={{
                                background: 'rgba(140, 179, 36, 0.15)',
                                borderColor: 'rgba(140, 179, 36, 0.5)',
                                color: '#273c09',
                              }}
                            >
                              <FlaskConical size={15} style={{ color: 'var(--ar-green)' }} />
                            </button>

                            {/* View Full Info */}
                            <button
                              type="button"
                              className="ar-icon-action"
                              title="View Full Batch Dossier"
                              onClick={() => {
                                setActiveModalSample(s);
                                setSelectedSubFormIdx(0);
                              }}
                            >
                              <Eye size={15} />
                            </button>

                            {/* Download PDF */}
                            <button
                              type="button"
                              className="ar-icon-action"
                              title="Download PDF Report"
                              onClick={() => exportSingleCnoPdf(s)}
                            >
                              <FileText size={15} style={{ color: '#0284c7' }} />
                            </button>

                            {/* Export Excel (Batch with all formulation rows) */}
                            <button
                              type="button"
                              className="ar-icon-action"
                              title="Export Batch to Excel (All formulations in one sheet)"
                              onClick={() => exportCnoToExcel([s], `${s.serialNo}_Evaluation.xlsx`)}
                            >
                              <FileSpreadsheet size={15} style={{ color: '#16a34a' }} />
                            </button>

                            {/* Delete */}
                            <button
                              type="button"
                              className="ar-icon-action"
                              title="Delete Sample"
                              onClick={() => setDeleteConfirmTarget({ id: s._id || s.id, serial: s.serialNo })}
                            >
                              <Trash2 size={15} style={{ color: '#e11d48' }} />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* EXPANDABLE ACCORDION ROW FOR BATCH SUB-ITEMS */}
                      {isBatch && isExpanded && (
                        <tr style={{ background: '#f8fafc', borderBottom: '2px solid rgba(140, 179, 36, 0.4)' }}>
                          <td colSpan="12" style={{ padding: '12px 18px' }}>
                            <div
                              style={{
                                background: '#ffffff',
                                border: '1.5px solid rgba(140, 179, 36, 0.35)',
                                borderRadius: 10,
                                padding: '12px 16px',
                                boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  marginBottom: 10,
                                  flexWrap: 'wrap',
                                  gap: 8,
                                }}
                              >
                                <strong style={{ fontSize: 13, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <Boxes size={15} style={{ color: 'var(--ar-green)' }} />
                                  <span>Batch {s.serialNo} Details ({s.items.length} Independent Formulations)</span>
                                </strong>
                                <span style={{ fontSize: 12, color: '#64748b' }}>
                                  Total Batch Valuation:{' '}
                                  <strong style={{ color: 'var(--ar-green-dark, #2d4b06)' }}>
                                    ₹{s.totalValuation?.toLocaleString('en-IN') || 0}
                                  </strong>{' '}
                                  ({s.totalUnits || 0} total boxes)
                                </span>
                              </div>

                              <div style={{ overflowX: 'auto' }}>
                                <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                                  <thead>
                                    <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                                      <th style={{ padding: '7px 10px' }}>#</th>
                                      <th style={{ padding: '7px 10px' }}>Formulation</th>
                                      <th style={{ padding: '7px 10px' }}>Code</th>
                                      <th style={{ padding: '7px 10px' }}>Supplier</th>
                                      <th style={{ padding: '7px 10px' }}>Inspiration Benchmark</th>
                                      <th style={{ padding: '7px 10px' }}>Ideal For</th>
                                      <th style={{ padding: '7px 10px' }}>Units</th>
                                      <th style={{ padding: '7px 10px' }}>Unit Price</th>
                                      <th style={{ padding: '7px 10px' }}>Status</th>
                                      <th style={{ padding: '7px 10px', textAlign: 'center' }}>Actions</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {s.items.map((subItem, subIdx) => {
                                      const canonicalFormId =
                                        subItem.formulationId ||
                                        `${s.serialNo}-F${String(subIdx + 1).padStart(2, '0')}`;
                                      const statusMeta = getLifecycleBadgeMeta(
                                        subItem.lifecycleStatus || 'AWAITING_TRIAL'
                                      );
                                      const evalCount = Array.isArray(subItem.evaluations)
                                        ? subItem.evaluations.length
                                        : 0;

                                      return (
                                        <tr key={canonicalFormId || subIdx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                          <td style={{ padding: '8px 10px', fontWeight: 700, color: '#64748b' }}>
                                            #{subIdx + 1}
                                          </td>
                                          <td style={{ padding: '8px 10px', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                            {canonicalFormId}
                                          </td>
                                          <td style={{ padding: '8px 10px' }}>
                                            <span className="ar-code-badge">{subItem.code}</span>
                                          </td>
                                          <td style={{ padding: '8px 10px', fontWeight: 600 }}>
                                            {subItem.supplierName || s.supplierName}
                                          </td>
                                          <td style={{ padding: '8px 10px' }}>
                                            {renderInspirationPill(subItem.inspiration)}
                                          </td>
                                          <td style={{ padding: '8px 10px' }}>
                                            <span
                                              style={{
                                                fontSize: 11,
                                                fontWeight: 700,
                                                padding: '2px 6px',
                                                borderRadius: 999,
                                                background:
                                                  subItem.idealFor === 'Men'
                                                    ? '#e0f2fe'
                                                    : subItem.idealFor === 'Women'
                                                    ? '#fce7f3'
                                                    : '#f1f5f9',
                                                color:
                                                  subItem.idealFor === 'Men'
                                                    ? '#0369a1'
                                                    : subItem.idealFor === 'Women'
                                                    ? '#be185d'
                                                    : '#334155',
                                              }}
                                            >
                                              {subItem.idealFor || 'Unisex'}
                                            </span>
                                          </td>
                                          <td style={{ padding: '8px 10px', fontWeight: 700 }}>
                                            {subItem.boxesReceived ?? 1} boxes
                                          </td>
                                          <td style={{ padding: '8px 10px', color: 'var(--ar-green-dark, #2d4b06)', fontWeight: 600 }}>
                                            {subItem.price ? `₹${subItem.price}` : '—'}
                                          </td>
                                          <td style={{ padding: '8px 10px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                                              <span
                                                style={{
                                                  fontSize: 10.5,
                                                  fontWeight: 700,
                                                  padding: '2px 7px',
                                                  borderRadius: 999,
                                                  background: statusMeta.bg,
                                                  color: statusMeta.color,
                                                  border: `1px solid ${statusMeta.border}`,
                                                  whiteSpace: 'nowrap',
                                                }}
                                              >
                                                {statusMeta.label}
                                              </span>
                                              {evalCount > 0 && (
                                                <span style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b' }}>
                                                  ({evalCount} trial{evalCount > 1 ? 's' : ''})
                                                </span>
                                              )}
                                            </div>
                                          </td>
                                          <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                              <button
                                                type="button"
                                                className="ar-btn-secondary"
                                                style={{ padding: '4px 9px', fontSize: 11.5 }}
                                                onClick={() => {
                                                  setActiveModalSample(s);
                                                  setSelectedSubFormIdx(subIdx);
                                                }}
                                                title={`View olfactory dossier for ${canonicalFormId}`}
                                              >
                                                <Eye size={12} />
                                                <span>View</span>
                                              </button>
                                              <button
                                                type="button"
                                                className="ar-btn-primary"
                                                style={{
                                                  padding: '4px 10px',
                                                  fontSize: 11.5,
                                                  background: 'linear-gradient(135deg, #8cb324 0%, #65a30d 100%)',
                                                }}
                                                onClick={() => openEvaluateForFormulation(s, subItem, subIdx)}
                                                title={`Evaluate formulation ${canonicalFormId} (Code ${subItem.code}) independently`}
                                              >
                                                <FlaskConical size={12} />
                                                <span>Evaluate</span>
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Enterprise Pagination */}
        <ArPagination
          currentPage={currentPage}
          totalItems={filteredSamples.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          showRowsSelector={false}
        />
      </div>

      {/* ==================== ACTION MODAL: VIEW FULL INFORMATION ==================== */}
      {activeModalSample && (() => {
        const hasSubItems = Array.isArray(activeModalSample.items) && activeModalSample.items.length > 0;
        const currentItem = hasSubItems
          ? (activeModalSample.items[selectedSubFormIdx] || activeModalSample.items[0])
          : activeModalSample;
        const currentFormulationId = hasSubItems
          ? (currentItem.formulationId ||
             currentItem.serialNo ||
             `${activeModalSample.serialNo}-F${String(selectedSubFormIdx + 1).padStart(2, '0')}`)
          : activeModalSample.serialNo;
        const currentFormNumber = String(selectedSubFormIdx + 1).padStart(2, '0');
        const currentFormStatus = getLifecycleBadgeMeta(
          hasSubItems
            ? (currentItem.lifecycleStatus || 'AWAITING_TRIAL')
            : (activeModalSample.lifecycleStatus || 'AWAITING_TRIAL')
        );
        const currentItemEvaluations = hasSubItems
          ? (Array.isArray(currentItem.evaluations) && currentItem.evaluations.length > 0
              ? currentItem.evaluations
              : activeModalSample.items.length === 1 && Array.isArray(activeModalSample.evaluations)
              ? activeModalSample.evaluations
              : [])
          : (activeModalSample.evaluations || []);

        return (
          <div className="ar-modal-backdrop" onClick={() => setActiveModalSample(null)}>
            <div className="ar-modal" style={{ maxWidth: 780 }} onClick={(e) => e.stopPropagation()}>
              {/* Modal Header */}
              <div className="ar-modal-header">
                <div>
                  <span className="ar-section-legend" style={{ margin: 0 }}>
                    {activeModalSample.serialNo}
                    {hasSubItems && ` · ${activeModalSample.items.length} Formulations in Batch`}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0, fontSize: 18, color: 'var(--ar-text-main)' }}>
                      {hasSubItems
                        ? `${currentItem.code || currentFormulationId} — Formulation ${currentFormNumber}`
                        : `${currentFormulationId} · ${currentItem.code || ''}`}
                    </h3>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: currentFormStatus.bg,
                        color: currentFormStatus.color,
                        border: `1px solid ${currentFormStatus.border}`,
                      }}
                    >
                      {currentFormStatus.label}
                    </span>
                  </div>
                  {hasSubItems && (
                    <small style={{ color: '#64748b', fontSize: 11.5 }}>
                      Formulation ID: <strong>{currentFormulationId}</strong>
                    </small>
                  )}
                </div>
                <button
                  type="button"
                  className="ar-icon-action"
                  onClick={() => setActiveModalSample(null)}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Sub-formulations Tab Switcher for Consolidated Batches */}
              {hasSubItems && activeModalSample.items.length > 1 && (
                <div
                  style={{
                    display: 'flex',
                    gap: 8,
                    padding: '10px 24px',
                    background: '#f8fafc',
                    borderBottom: '1px solid var(--ar-border)',
                    overflowX: 'auto',
                    WebkitOverflowScrolling: 'touch',
                  }}
                >
                  {activeModalSample.items.map((sub, idx) => {
                    const isActive = selectedSubFormIdx === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedSubFormIdx(idx)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '6px 14px',
                          borderRadius: 8,
                          fontSize: 12.5,
                          fontWeight: isActive ? 700 : 500,
                          background: isActive ? '#fff' : 'transparent',
                          color: isActive ? '#273c09' : '#64748b',
                          border: isActive ? '1.5px solid var(--ar-green)' : '1px solid #e2e8f0',
                          boxShadow: isActive ? '0 2px 4px rgba(0,0,0,0.06)' : 'none',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <span
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: '50%',
                            background: isActive ? 'var(--ar-green)' : '#cbd5e1',
                            color: '#fff',
                            fontSize: 11,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {idx + 1}
                        </span>
                        <span>{sub.code || `Item ${idx + 1}`}</span>
                        {sub.inspiration && (
                          <span style={{ color: isActive ? '#4d7c0f' : '#94a3b8', fontSize: 11 }}>
                            ({sub.inspiration.split(' ')[0]})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Modal Body */}
              <div className="ar-modal-body">
                {/* Top Meta Pill */}
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid var(--ar-border)',
                    borderRadius: 10,
                    padding: '12px 16px',
                    marginBottom: '1.25rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <div>
                    <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11 }}>
                      SUPPLIER
                    </small>
                    <strong style={{ fontSize: 14 }}>{currentItem.supplierName || activeModalSample.supplierName}</strong>
                  </div>
                  <div>
                    <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11 }}>
                      INSPIRATION
                    </small>
                    <strong style={{ fontSize: 14, color: 'var(--ar-green)' }}>
                      {currentItem.inspiration || (!hasSubItems ? activeModalSample.inspiration : '') || 'Original Formula'}
                    </strong>
                  </div>
                  <div>
                    <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11 }}>
                      SAMPLE DATE
                    </small>
                    <strong style={{ fontSize: 13 }}>{formatDate(currentItem.sampleDate || activeModalSample.sampleDate)}</strong>
                  </div>
                </div>

                {/* Section 1: Specifications */}
                <div className="ar-form-section">
                  <div className="ar-section-legend">
                    <span>01. Sample & Product Mapping</span>
                  </div>
                  <div className="ar-grid-3">
                    <div>
                      <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11 }}>
                        Ideal For
                      </small>
                      <strong style={{ fontSize: 13 }}>{currentItem.idealFor || 'Unisex'}</strong>
                    </div>
                    <div>
                      <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11 }}>
                        Boxes / Vials Received
                      </small>
                      <strong style={{ fontSize: 13 }}>{currentItem.boxesReceived ?? 1} Units</strong>
                    </div>
                    <div>
                      <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11 }}>
                        Used In Which Product
                      </small>
                      <strong style={{ fontSize: 13, color: '#0f172a' }}>
                        {currentItem.usedInProduct || 'Direct Accord'}
                      </strong>
                    </div>
                  </div>

                  <div className="ar-grid-2" style={{ marginTop: 12 }}>
                    <div>
                      <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11 }}>
                        Price / Unit Cost
                      </small>
                      <strong style={{ fontSize: 13, color: 'var(--ar-green-dark, #2d4b06)' }}>
                        {currentItem.price ? `₹${currentItem.price}` : 'Not Specified'}
                      </strong>
                    </div>
                    <div>
                      <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11 }}>
                        Expiry Date (Shelf Life)
                      </small>
                      <strong style={{ fontSize: 13 }}>
                        {currentItem.expiryDate ? formatDate(currentItem.expiryDate) : 'Indefinite / Not Set'}
                      </strong>
                    </div>
                  </div>

                  <div style={{ marginTop: 12 }}>
                    <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11, marginBottom: 5 }}>
                      Suitable Applications / Formats
                    </small>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {(currentItem.suitableFor || []).map((app) => (
                        <span
                          key={app}
                          style={{
                            background: 'var(--ar-green-light)',
                            color: '#365314',
                            border: '1px solid rgba(153, 194, 41, 0.4)',
                            borderRadius: 999,
                            padding: '3px 10px',
                            fontSize: 11.5,
                            fontWeight: 700,
                          }}
                        >
                          ✓ {app}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Section 2: Olfactory Pyramid & Accords */}
                {((currentItem.topNotes && currentItem.topNotes.length > 0) ||
                  (currentItem.heartNotes && currentItem.heartNotes.length > 0) ||
                  (currentItem.baseNotes && currentItem.baseNotes.length > 0) ||
                  (currentItem.accords && currentItem.accords.length > 0)) && (
                  <div className="ar-form-section">
                    <div className="ar-section-legend">
                      <span>02. Initial Fragrance Profile & Olfactory Notes (Stock Intake)</span>
                    </div>

                    {/* Accords */}
                    {currentItem.accords && currentItem.accords.length > 0 && (
                      <div style={{ marginBottom: 12 }}>
                        <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11, marginBottom: 5 }}>
                          Main Accords
                        </small>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {currentItem.accords.map((acc) => (
                            <span
                              key={acc}
                              style={{
                                background: '#f1f5f9',
                                color: '#334155',
                                border: '1px solid #cbd5e1',
                                borderRadius: 6,
                                padding: '2px 8px',
                                fontSize: 11.5,
                                fontWeight: 600,
                              }}
                            >
                              {acc}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Notes Breakdown */}
                    <div className="ar-grid-3">
                      <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        <small style={{ color: '#0369a1', fontWeight: 700, display: 'block', fontSize: 11, marginBottom: 4 }}>
                          🍋 TOP NOTES
                        </small>
                        <span style={{ fontSize: 12.5, color: '#1e293b', fontWeight: 500 }}>
                          {Array.isArray(currentItem.topNotes) ? currentItem.topNotes.join(', ') : currentItem.topNotes || '—'}
                        </span>
                      </div>
                      <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        <small style={{ color: '#b45309', fontWeight: 700, display: 'block', fontSize: 11, marginBottom: 4 }}>
                          🌹 HEART NOTES
                        </small>
                        <span style={{ fontSize: 12.5, color: '#1e293b', fontWeight: 500 }}>
                          {Array.isArray(currentItem.heartNotes) ? currentItem.heartNotes.join(', ') : currentItem.heartNotes || '—'}
                        </span>
                      </div>
                      <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        <small style={{ color: '#15803d', fontWeight: 700, display: 'block', fontSize: 11, marginBottom: 4 }}>
                          🪵 BASE NOTES
                        </small>
                        <span style={{ fontSize: 12.5, color: '#1e293b', fontWeight: 500 }}>
                          {Array.isArray(currentItem.baseNotes) ? currentItem.baseNotes.join(', ') : currentItem.baseNotes || '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Section 3: Olfactory Profile & Stock Intake Details */}
                <div className="ar-form-section">
                  <div className="ar-section-legend">
                    <span>03. Olfactory Profile & Stock Intake Details</span>
                  </div>
                  <div className="ar-grid-3">
                    <div>
                      <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11 }}>
                        Profile
                      </small>
                      <strong style={{ fontSize: 13 }}>{currentItem.profile || 'French'}</strong>
                    </div>
                    <div>
                      <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11 }}>
                        Date of Receiving
                      </small>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>
                        {formatDate(currentItem.receivedDate || activeModalSample.receivedDate)}
                      </span>
                    </div>
                    <div>
                      <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11 }}>
                        Time of Receiving
                      </small>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>
                        {currentItem.receivedTime || activeModalSample.receivedTime || '—'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Section 4: Remarks */}
                <div className="ar-form-section">
                  <div className="ar-section-legend">
                    <span>04. Nose Remarks & Formulation Notes</span>
                  </div>
                  <p
                    style={{
                      background: '#f8fafc',
                      padding: '12px 14px',
                      borderRadius: 8,
                      fontSize: 13,
                      color: '#334155',
                      margin: 0,
                      lineHeight: 1.6,
                      border: '1px solid var(--ar-border)',
                    }}
                  >
                    {currentItem.remarks || 'No remarks recorded for this evaluation sample.'}
                  </p>
                </div>

                {/* Section 5: Completed Evaluation Trials (Strictly Scoped to Active Formulation) */}
                {currentItemEvaluations.length > 0 && (
                  <div className="ar-form-section">
                    <div className="ar-section-legend">
                      <span>05. Olfactory Trial Evaluations — {currentFormulationId} ({currentItemEvaluations.length} Recorded)</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {currentItemEvaluations.map((ev, i) => (
                        <div
                          key={ev._id || i}
                          style={{
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: 8,
                            padding: '10px 14px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 8,
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 13, color: '#1e293b' }}>
                                Trial #{ev.trialNumber || i + 1}
                              </strong>
                              {ev.evaluationResult && (
                                <span
                                  style={{
                                    fontSize: 10.5,
                                    fontWeight: 700,
                                    padding: '1px 7px',
                                    borderRadius: 999,
                                    background: '#ffffff',
                                    border: '1px solid #cbd5e1',
                                    color: '#334155',
                                  }}
                                >
                                  {ev.evaluationResult.replace(/_/g, ' ')}
                                </span>
                              )}
                              <span style={{ fontSize: 12, color: '#64748b' }}>
                                {ev.evaluatedBy || ev.evaluatorName ? `By ${ev.evaluatedBy || ev.evaluatorName}` : ''} • {formatDate(ev.trialDate)}
                              </span>
                            </div>
                            {(ev.blotterLongevity || ev.sprayLongevity || ev.silageRadius) && (
                              <div style={{ fontSize: 11.5, color: '#475569', marginTop: 4, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                                {ev.blotterLongevity && <span>Blotter: <strong>{ev.blotterLongevity}</strong></span>}
                                {ev.sprayLongevity && <span>Spray: <strong>{ev.sprayLongevity}</strong></span>}
                                {ev.silageRadius && <span>Sillage: <strong>{ev.silageRadius}</strong></span>}
                              </div>
                            )}
                            {ev.cnoNotes && (
                              <p style={{ margin: '4px 0 0', fontSize: 12, color: '#334155' }}>
                                {ev.cnoNotes}
                              </p>
                            )}
                            {(ev.drydownObservations || ev.dryDownNotes) && (
                              <p style={{ margin: '4px 0 0', fontSize: 12, color: '#334155' }}>
                                <em>"{ev.drydownObservations || ev.dryDownNotes}"</em>
                              </p>
                            )}

                            {/* Compact Fragrance Profile */}
                            {ev.fragranceProfile && (
                              (ev.fragranceProfile.topNotes?.length > 0 ||
                               ev.fragranceProfile.heartNotes?.length > 0 ||
                               ev.fragranceProfile.baseNotes?.length > 0 ||
                               ev.fragranceProfile.accords?.length > 0)
                            ) && (
                              <div
                                style={{
                                  marginTop: 6,
                                  padding: '6px 8px',
                                  background: '#ffffff',
                                  borderRadius: 4,
                                  border: '1px solid #e2e8f0',
                                  fontSize: 11,
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: 8,
                                }}
                              >
                                {ev.fragranceProfile.topNotes?.length > 0 && (
                                  <div>
                                    <strong style={{ color: '#0369a1' }}>Top:</strong>{' '}
                                    <span style={{ color: '#334155' }}>{ev.fragranceProfile.topNotes.join(' · ')}</span>
                                  </div>
                                )}
                                {ev.fragranceProfile.heartNotes?.length > 0 && (
                                  <div>
                                    <strong style={{ color: '#b45309' }}>Heart:</strong>{' '}
                                    <span style={{ color: '#334155' }}>{ev.fragranceProfile.heartNotes.join(' · ')}</span>
                                  </div>
                                )}
                                {ev.fragranceProfile.baseNotes?.length > 0 && (
                                  <div>
                                    <strong style={{ color: '#15803d' }}>Base:</strong>{' '}
                                    <span style={{ color: '#334155' }}>{ev.fragranceProfile.baseNotes.join(' · ')}</span>
                                  </div>
                                )}
                                {ev.fragranceProfile.accords?.length > 0 && (
                                  <div>
                                    <strong style={{ color: '#7c3aed' }}>Accords:</strong>{' '}
                                    <span style={{ color: '#334155' }}>{ev.fragranceProfile.accords.join(' · ')}</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="ar-modal-footer">
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {/* Evaluate Strictly This Formulation */}
                  <button
                    type="button"
                    className="ar-btn-primary"
                    onClick={() => {
                      const targetBatch = activeModalSample;
                      const targetIdx = selectedSubFormIdx;
                      setActiveModalSample(null);
                      openEvaluateForFormulation(targetBatch, currentItem, targetIdx);
                    }}
                    style={{ background: 'linear-gradient(135deg, #8cb324 0%, #65a30d 100%)' }}
                  >
                    <FlaskConical size={15} />
                    <span>Evaluate {currentItem.code ? `Code ${currentItem.code}` : 'Formulation'}</span>
                  </button>

                  {/* Download PDF button */}
                  <button
                    type="button"
                    className="ar-btn-secondary"
                    onClick={() => exportSingleCnoPdf({
                      ...activeModalSample,
                      ...currentItem,
                      serialNo: currentFormulationId,
                    })}
                  >
                    <FileText size={15} />
                    <span>Download PDF</span>
                  </button>

                  {/* Export Excel button */}
                  <button
                    type="button"
                    className="ar-btn-secondary"
                    onClick={() => exportCnoToExcel([activeModalSample], `${activeModalSample.serialNo}_Batch.xlsx`)}
                  >
                    <FileSpreadsheet size={15} style={{ color: '#16a34a' }} />
                    <span>Export Excel</span>
                  </button>
                </div>

                <button
                  type="button"
                  className="ar-btn-secondary"
                  onClick={() => setActiveModalSample(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================== EXCEL IMPORT ERROR / VALIDATION MODAL ==================== */}
      {importModalError && (
        <div className="ar-modal-backdrop" onClick={() => setImportModalError(null)}>
          <div className="ar-modal" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
            <div className="ar-modal-header" style={{ borderBottomColor: '#fecaca' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    background: '#fee2e2',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <AlertCircle size={20} style={{ color: '#dc2626' }} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, color: '#991b1b' }}>Excel Validation Failed</h3>
                  <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                    Uploaded spreadsheet does not match the required columns.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="ar-icon-action"
                onClick={() => setImportModalError(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="ar-modal-body">
              <p style={{ fontSize: 13.5, color: '#334155', marginTop: 0 }}>
                {importModalError.message}
              </p>

              {importModalError.missingColumns?.length > 0 && (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 8,
                    padding: '12px 14px',
                    marginBottom: 14,
                  }}
                >
                  <strong style={{ fontSize: 12.5, color: '#991b1b', display: 'block', marginBottom: 6 }}>
                    Missing Required Columns:
                  </strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {importModalError.missingColumns.map((col) => (
                      <span
                        key={col}
                        style={{
                          background: '#fee2e2',
                          color: '#b91c1c',
                          border: '1px solid #fca5a5',
                          padding: '3px 8px',
                          borderRadius: 6,
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        ✕ {col}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {importModalError.detectedHeaders?.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  <small style={{ color: 'var(--ar-text-muted)', display: 'block', fontSize: 11, marginBottom: 4 }}>
                    Columns Found in Uploaded File:
                  </small>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {importModalError.detectedHeaders.map((hdr) => (
                      <span
                        key={hdr}
                        style={{
                          background: '#f1f5f9',
                          color: '#475569',
                          padding: '2px 6px',
                          borderRadius: 4,
                          fontSize: 11,
                        }}
                      >
                        {hdr}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '12px 14px',
                }}
              >
                <strong style={{ fontSize: 12, color: '#475569', display: 'block', marginBottom: 4 }}>
                  💡 Quick Solution:
                </strong>
                <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                  Download our pre-configured standard Excel template to ensure all column names, casing, and structures match exactly.
                </p>
              </div>
            </div>

            <div className="ar-modal-footer">
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => {
                  downloadCnoExcelTemplate();
                  setImportModalError(null);
                }}
                style={{ borderColor: 'var(--ar-green)', color: '#273c09' }}
              >
                <Download size={14} style={{ color: 'var(--ar-green)' }} />
                <span>Download Template</span>
              </button>
              <button
                type="button"
                className="ar-btn-primary"
                onClick={() => setImportModalError(null)}
              >
                Close & Retry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TOAST NOTIFICATION CONTAINER ==================== */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            background: '#1e293b',
            color: '#fff',
            padding: '12px 20px',
            borderRadius: 10,
            boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            zIndex: 9999,
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={18} style={{ color: '#4ade80' }} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* ==================== DELETE CONFIRMATION MODAL (IN-APP) ==================== */}
      {deleteConfirmTarget && (
        <div className="ar-modal-backdrop" onClick={() => setDeleteConfirmTarget(null)}>
          <div className="ar-modal" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="ar-modal-header" style={{ borderBottomColor: '#fecaca' }}>
              <h3 style={{ margin: 0, fontSize: 16, color: '#991b1b' }}>Delete Stock Batch?</h3>
              <button type="button" className="ar-icon-action" onClick={() => setDeleteConfirmTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ar-modal-body">
              <p style={{ margin: 0, fontSize: 13.5, color: '#334155', lineHeight: 1.5 }}>
                Are you sure you want to remove stock batch <strong>{deleteConfirmTarget.serial}</strong> from the Stock Registry?
              </p>
            </div>
            <div className="ar-modal-footer">
              <button type="button" className="ar-btn-secondary" onClick={() => setDeleteConfirmTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="ar-btn-primary"
                style={{ background: '#dc2626', borderColor: '#dc2626' }}
                onClick={handleConfirmDelete}
              >
                Delete Stock Batch
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== EVALUATE SAMPLE MODAL (STAGE 2 — FORMULATION SCOPED) ==================== */}
      {evaluateTarget && (
        <EvaluateSampleModal
          sample={evaluateTarget.sample}
          formulationId={evaluateTarget.formulationId}
          formulationIndex={evaluateTarget.formulationIndex}
          onClose={() => setEvaluateTarget(null)}
          onEvaluationSaved={(updatedSample, savedFormulation) => {
            setSamples((prev) =>
              prev.map((s) => ((s._id || s.id) === (updatedSample._id || updatedSample.id) ? updatedSample : s))
            );
            setEvaluateTarget((prev) =>
              prev ? { ...prev, sample: updatedSample } : null
            );
            const fLabel = savedFormulation?.formulationId || evaluateTarget.formulationId || updatedSample.serialNo;
            triggerToast(`✅ Fragrance profile saved for ${fLabel}!`);
          }}
        />
      )}
    </div>
  );
}

