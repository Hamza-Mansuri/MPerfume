import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  MapPin,
  MapPinPlus,
  Save,
  CheckCircle2,
  Package,
  Search,
  Sparkles,
  Barcode as BarcodeIcon,
  Printer,
  Edit,
  Building2,
  RefreshCw,
  Layers,
} from 'lucide-react';
import { searchProducts } from '../../lib/api.js';
import { demoProducts } from '../../data/products.js';
import {
  applyCustomAddresses,
  saveProductAddress,
  SHOP_ZONES,
} from '../../lib/productAddressStore.js';
import ArPagination from '../../components/ar/ArPagination.jsx';
import StockLocatorNav from '../../components/ar/StockLocatorNav.jsx';
import BarcodeModal from '../../components/ar/BarcodeModal.jsx';
import BarcodeScannerModal from '../../components/ar/BarcodeScannerModal.jsx';
import JsBarcode from 'jsbarcode';

export default function ProductAddressPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryProduct = searchParams.get('product') || '';

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [selectedProductSlug, setSelectedProductSlug] = useState('');
  const [selectedZone, setSelectedZone] = useState(SHOP_ZONES[0]);
  const [rackNo, setRackNo] = useState('Rack 01');
  const [shelfNo, setShelfNo] = useState('Shelf 01');
  const [boxNo, setBoxNo] = useState('Box 01');
  const [addressNotes, setAddressNotes] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');

  // Directory filter state
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryZone, setDirectoryZone] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All'); // 'All' | 'custom' | 'default'
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Modals
  const [barcodeModalProduct, setBarcodeModalProduct] = useState(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  // Barcode preview canvas ref in the editor card
  const editorSvgRef = useRef(null);

  useEffect(() => {
    loadProducts();
    const handleAddressChange = () => {
      loadProducts();
    };
    window.addEventListener('motiwala-address-changed', handleAddressChange);
    return () => window.removeEventListener('motiwala-address-changed', handleAddressChange);
  }, []);

  async function loadProducts() {
    setLoading(true);
    try {
      const res = await searchProducts('');
      const base = res && res.length ? res : demoProducts;
      const loaded = applyCustomAddresses(base);
      setProducts(loaded);

      // Pre-select product if in URL params
      if (queryProduct) {
        const found = loaded.find(
          (p) =>
            (p.slug || p.id) === queryProduct ||
            (p.supplierCode || '').toLowerCase() === queryProduct.toLowerCase() ||
            p.name.toLowerCase() === queryProduct.toLowerCase()
        );
        if (found) {
          selectProductForEditing(found);
        }
      } else if (loaded.length && !selectedProductSlug) {
        selectProductForEditing(loaded[0]);
      }
    } catch {
      const loaded = applyCustomAddresses(demoProducts);
      setProducts(loaded);
      if (loaded.length && !selectedProductSlug) {
        selectProductForEditing(loaded[0]);
      }
    } finally {
      setLoading(false);
    }
  }

  const selectedProduct = useMemo(() => {
    return products.find((p) => (p.slug || p.id) === selectedProductSlug) || null;
  }, [products, selectedProductSlug]);

  function selectProductForEditing(prod) {
    if (!prod) return;
    setSelectedProductSlug(prod.slug || prod.id);
    setSelectedZone(prod.zone || SHOP_ZONES[0]);
    setRackNo(prod.rackNo || 'Rack 01');
    setShelfNo(prod.shelfNo || 'Shelf 01');
    setBoxNo(prod.boxNo || 'Box 01');
    setAddressNotes(prod.addressNotes || '');
    setSaveSuccess('');
  }

  // Update barcode preview in the editor
  useEffect(() => {
    if (editorSvgRef.current && selectedProduct) {
      const barcodeValue = (
        selectedProduct.supplierCode ||
        selectedProduct.code ||
        selectedProduct.sku ||
        `MP-${(selectedProduct.name || 'FRG').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}-${rackNo.replace(/\D/g, '') || '01'}`
      ).trim();

      try {
        JsBarcode(editorSvgRef.current, barcodeValue, {
          format: 'CODE128',
          lineColor: '#0f172a',
          width: 2,
          height: 48,
          displayValue: true,
          font: 'monospace',
          fontSize: 13,
          fontOptions: 'bold',
          margin: 8,
          background: '#ffffff',
        });
      } catch (err) {
        console.error('Failed to render editor barcode', err);
      }
    }
  }, [selectedProduct, rackNo, shelfNo, boxNo]);

  const handleSaveAddress = (e) => {
    e.preventDefault();
    if (!selectedProduct) return;

    const productKey = selectedProduct.slug || selectedProduct.id;
    const addressData = {
      zone: selectedZone,
      rackNo: rackNo.trim(),
      shelfNo: shelfNo.trim(),
      boxNo: boxNo.trim(),
      addressNotes: addressNotes.trim(),
      shopLocation: `${selectedZone} · ${rackNo.trim()} · ${shelfNo.trim()} · ${boxNo.trim()}`,
    };

    const ok = saveProductAddress(productKey, addressData);
    if (ok) {
      setSaveSuccess(`Shop floor address updated for "${selectedProduct.name}"! Coordinates saved to ${addressData.shopLocation}`);
      // Refresh local list
      setProducts((prev) =>
        prev.map((p) =>
          (p.slug || p.id) === productKey
            ? { ...p, ...addressData, hasCustomAddress: true }
            : p
        )
      );
    }
  };

  // Filtered list for directory table
  const filteredDirectory = useMemo(() => {
    return products.filter((p) => {
      if (directoryZone !== 'All') {
        if ((p.zone || '').toLowerCase() !== directoryZone.toLowerCase()) return false;
      }

      if (statusFilter === 'custom' && !p.hasCustomAddress) return false;
      if (statusFilter === 'default' && p.hasCustomAddress) return false;

      if (directorySearch.trim()) {
        const q = directorySearch.toLowerCase().trim();
        const haystack = [
          p.name,
          p.supplierName,
          p.supplierCode,
          p.inspiration,
          p.zone,
          p.rackNo,
          p.shelfNo,
          p.boxNo,
          p.shopLocation,
        ].join(' ').toLowerCase();

        return haystack.includes(q);
      }

      return true;
    });
  }, [products, directoryZone, statusFilter, directorySearch]);

  const paginatedDirectory = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredDirectory.slice(start, start + pageSize);
  }, [filteredDirectory, currentPage]);

  return (
    <div>
      {/* Page Header */}
      <div className="ar-page-header">
        <div>
          <h1>
            <MapPinPlus size={24} style={{ color: 'var(--ar-green)' }} />
            <span>Product Shop Address & Shelf Allocation Manager</span>
          </h1>
          <p>
            Assign new physical shop coordinates or modify existing bottle locations (Zone &middot; Rack &middot; Shelf &middot; Box) for Motiwala inventory.
          </p>
        </div>
      </div>

      {/* Shared Nav Bar */}
      <StockLocatorNav
        productCount={products.length}
        onOpenScanner={() => setIsScannerOpen(true)}
      />

      {/* SUCCESS NOTIFICATION */}
      {saveSuccess && (
        <div
          style={{
            background: '#ecfdf5',
            border: '1.5px solid #a7f3d0',
            borderRadius: 12,
            padding: '12px 16px',
            marginBottom: '1.25rem',
            color: '#065f46',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={20} style={{ color: '#059669', flexShrink: 0 }} />
          <span>{saveSuccess}</span>
        </div>
      )}

      {/* MAIN TOP SECTION: ADD / EDIT ADDRESS FORM & LIVE BARCODE PREVIEW */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))',
          gap: '1.25rem',
          marginBottom: '2rem',
        }}
      >
        {/* LEFT COLUMN: THE ADDRESS FORM */}
        <div
          className="ar-card"
          style={{
            padding: '1.5rem',
            border: '1.5px solid rgba(153, 194, 41, 0.4)',
            borderRadius: 14,
            background: 'linear-gradient(135deg, #ffffff 0%, #fbfdf7 100%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: '1.25rem' }}>
            <MapPin size={20} style={{ color: 'var(--ar-green)' }} />
            <h3 style={{ margin: 0, fontSize: 17, color: '#0f172a' }}>
              Assign or Change Product Address
            </h3>
          </div>

          <form onSubmit={handleSaveAddress}>
            {/* Step 1: Select Product */}
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 5 }}>
                1. Select Motiwala Product to Assign / Relocate:
              </label>
              <select
                className="ar-select"
                value={selectedProductSlug}
                onChange={(e) => {
                  const found = products.find((p) => (p.slug || p.id) === e.target.value);
                  if (found) selectProductForEditing(found);
                }}
                style={{ width: '100%', height: '42px', fontSize: '13.5px', fontWeight: 600 }}
              >
                {products.map((p) => (
                  <option key={p.slug || p.id} value={p.slug || p.id}>
                    {p.name} ({p.supplierCode || 'MP-CODE'}) — [{p.zone ? p.zone.split(' ')[0] : 'Showroom'}: {p.rackNo || 'R1'} · {p.shelfNo || 'S1'} · {p.boxNo || 'B1'}]
                  </option>
                ))}
              </select>
            </div>

            {/* Step 2: 4-Tier Coordinates Grid */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                padding: '14px',
                marginBottom: '1rem',
              }}
            >
              <small style={{ color: '#2d4b06', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', display: 'block', marginBottom: 10 }}>
                2. Physical Shop Coordinates (4-Tier Pinpoint):
              </small>

              {/* Zone */}
              <div style={{ marginBottom: 10 }}>
                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                  Shop Floor Zone / Showcase:
                </label>
                <select
                  className="ar-select"
                  value={selectedZone}
                  onChange={(e) => setSelectedZone(e.target.value)}
                  style={{ width: '100%', height: '36px', fontSize: 12.5 }}
                >
                  {SHOP_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>

              {/* Rack, Shelf, Box in 3 Columns */}
              <div className="ar-grid-3" style={{ gap: 8 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 3 }}>
                    Rack No:
                  </label>
                  <input
                    type="text"
                    className="ar-input"
                    value={rackNo}
                    onChange={(e) => setRackNo(e.target.value)}
                    placeholder="e.g. Rack 01"
                    style={{ height: '36px', fontSize: '12.5px' }}
                    required
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 3 }}>
                    Shelf No:
                  </label>
                  <input
                    type="text"
                    className="ar-input"
                    value={shelfNo}
                    onChange={(e) => setShelfNo(e.target.value)}
                    placeholder="e.g. Shelf 02"
                    style={{ height: '36px', fontSize: '12.5px' }}
                    required
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 3 }}>
                    Box / Tray:
                  </label>
                  <input
                    type="text"
                    className="ar-input"
                    value={boxNo}
                    onChange={(e) => setBoxNo(e.target.value)}
                    placeholder="e.g. Box 08"
                    style={{ height: '36px', fontSize: '12.5px' }}
                    required
                  />
                </div>
              </div>

              {/* Special Location Notes */}
              <div style={{ marginTop: 10 }}>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 3 }}>
                  Optional Placement Note:
                </label>
                <input
                  type="text"
                  className="ar-input"
                  value={addressNotes}
                  onChange={(e) => setAddressNotes(e.target.value)}
                  placeholder="e.g. Front row left corner, behind crystal tester flacon"
                  style={{ height: '34px', fontSize: '12px' }}
                />
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              className="ar-btn-primary"
              style={{
                width: '100%',
                height: '44px',
                justifyContent: 'center',
                fontSize: 14,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Save size={17} />
              <span>Save & Update Shop Floor Address</span>
            </button>
          </form>
        </div>

        {/* RIGHT COLUMN: SELECTED PRODUCT PREVIEW & LIVE BARCODE LABEL CARD */}
        {selectedProduct ? (
          <div
            className="ar-card"
            style={{
              padding: '1.5rem',
              display: 'flex',
              flexDirection: 'column',
              borderRadius: 14,
              border: '1px solid var(--ar-border)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <div>
                <small style={{ color: '#64748b', fontSize: 11, fontWeight: 800, textTransform: 'uppercase' }}>
                  ACTIVE PRODUCT DOSSIER
                </small>
                <h3 style={{ margin: '2px 0 0', fontSize: 19, color: '#0f172a' }}>
                  {selectedProduct.name}
                </h3>
              </div>
              <span
                style={{
                  background: selectedProduct.hasCustomAddress ? 'rgba(153, 194, 41, 0.2)' : '#f1f5f9',
                  color: selectedProduct.hasCustomAddress ? '#2d4b06' : '#475569',
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: 6,
                }}
              >
                {selectedProduct.hasCustomAddress ? 'Custom Relocated' : 'Default Location'}
              </span>
            </div>

            {/* Product Meta */}
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 14 }}>
              <img
                src={selectedProduct.image || '/images/notes/oud.jpg'}
                alt={selectedProduct.name}
                style={{ width: 56, height: 56, borderRadius: 8, objectFit: 'cover', border: '1px solid #cbd5e1' }}
                onError={(e) => {
                  e.currentTarget.src = '/images/notes/oud.jpg';
                }}
              />
              <div>
                <div style={{ fontSize: 13, color: '#334155' }}>
                  Supplier: <strong>{selectedProduct.supplierName}</strong>
                </div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Code: <strong>{selectedProduct.supplierCode || 'MP-CODE'}</strong> · Type: <strong>{selectedProduct.type || 'Attar'}</strong>
                </div>
                {selectedProduct.inspiration && (
                  <div style={{ marginTop: 3 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#92400e', background: '#fef3c7', padding: '1px 6px', borderRadius: 4 }}>
                      ✨ {selectedProduct.inspiration}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Target Address Preview */}
            <div
              style={{
                background: 'rgba(153, 194, 41, 0.1)',
                border: '1.5px solid var(--ar-green, #99C229)',
                borderRadius: 10,
                padding: '10px 14px',
                marginBottom: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <MapPin size={14} style={{ color: 'var(--ar-green)' }} />
                <strong style={{ fontSize: 12, color: '#2d4b06', textTransform: 'uppercase' }}>
                  Configured Coordinates:
                </strong>
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
                {selectedZone} · {rackNo} · {shelfNo} · {boxNo}
              </div>
            </div>

            {/* Live Barcode Rendering */}
            <div style={{ textAlign: 'center', marginTop: 'auto', background: '#fff', border: '1px solid #cbd5e1', borderRadius: 8, padding: 8 }}>
              <svg ref={editorSvgRef} style={{ maxWidth: '100%', height: 'auto' }} />
            </div>

            <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="ar-btn-secondary"
                style={{ flex: 1, justifyContent: 'center', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                onClick={() => setBarcodeModalProduct({ ...selectedProduct, zone: selectedZone, rackNo, shelfNo, boxNo })}
              >
                <Printer size={14} />
                <span>Print Sticker Label</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="ar-card" style={{ padding: '2rem', textAlign: 'center' }}>
            <Package size={36} style={{ color: '#94a3b8', margin: '0 auto 8px' }} />
            <p style={{ color: '#64748b', fontSize: 13 }}>Select a product from the list to view its address & barcode.</p>
          </div>
        )}
      </div>

      {/* BOTTOM SECTION: ALL PRODUCT ADDRESSES DIRECTORY */}
      <div className="ar-card" style={{ padding: '1.4rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
          <div>
            <h3 style={{ margin: '0 0 2px', fontSize: 17, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Layers size={18} style={{ color: 'var(--ar-green)' }} />
              <span>Shop Floor Products Address Directory</span>
            </h3>
            <span style={{ fontSize: 12.5, color: '#64748b' }}>
              Showing {filteredDirectory.length} products across shop locations
            </span>
          </div>

          {/* Quick Filters */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', width: '100%' }}>
            {/* Search */}
            <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 0 }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                className="ar-input"
                style={{ paddingLeft: '30px', fontSize: '12.5px', width: '100%' }}
                placeholder="Search perfume or code..."
                value={directorySearch}
                onChange={(e) => {
                  setDirectorySearch(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>

            {/* Zone Filter */}
            <select
              className="ar-select"
              value={directoryZone}
              onChange={(e) => {
                setDirectoryZone(e.target.value);
                setCurrentPage(1);
              }}
              style={{ fontSize: '12.5px', flex: '1 1 140px', width: 'auto', minWidth: 0 }}
            >
              <option value="All">All Zones</option>
              {SHOP_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              className="ar-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              style={{ fontSize: '12.5px', flex: '1 1 140px', width: 'auto', minWidth: 0 }}
            >
              <option value="All">All Locations</option>
              <option value="custom">Custom Relocated</option>
              <option value="default">Default Assigned</option>
            </select>
          </div>
        </div>

        {/* Directory Table (NO PRICES) */}
        <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
          <table className="ar-table">
            <thead>
              <tr>
                <th>Product & Code</th>
                <th>Company / Formulator</th>
                <th>Inspiration</th>
                <th>Physical Shop Address</th>
                <th>Status</th>
                <th style={{ textAlign: 'center' }}>Barcode</th>
                <th style={{ textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedDirectory.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '30px 0', color: '#94a3b8' }}>
                    No products found matching directory filters
                  </td>
                </tr>
              ) : (
                paginatedDirectory.map((p) => (
                  <tr key={p.slug || p.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <img
                          src={p.image || '/images/notes/oud.jpg'}
                          alt={p.name}
                          style={{ width: 34, height: 34, borderRadius: 6, objectFit: 'cover' }}
                          onError={(e) => {
                            e.currentTarget.src = '/images/notes/oud.jpg';
                          }}
                        />
                        <div>
                          <strong style={{ display: 'block', color: '#0f172a' }}>{p.name}</strong>
                          <span className="ar-code-badge">{p.supplierCode || p.code || 'MP-CODE'}</span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span style={{ fontWeight: 600 }}>{p.supplierName}</span>
                    </td>

                    <td>
                      {p.inspiration ? (
                        <strong style={{ color: '#92400e', fontSize: 12 }}>✨ {p.inspiration}</strong>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: 11.5 }}>— Original —</span>
                      )}
                    </td>

                    <td>
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          background: 'rgba(153, 194, 41, 0.12)',
                          color: '#2d4b06',
                          padding: '4px 8px',
                          borderRadius: 6,
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        <MapPin size={12} />
                        <span>{p.shopLocation || `${p.zone} · ${p.rackNo} · ${p.shelfNo} · ${p.boxNo}`}</span>
                      </div>
                      {p.addressNotes && (
                        <small style={{ display: 'block', color: '#64748b', fontSize: 10.5, marginTop: 2 }}>
                          {p.addressNotes}
                        </small>
                      )}
                    </td>

                    <td>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: p.hasCustomAddress ? '#dcfce7' : '#f1f5f9',
                          color: p.hasCustomAddress ? '#166534' : '#64748b',
                        }}
                      >
                        {p.hasCustomAddress ? 'Custom Relocated' : 'Default Shelf'}
                      </span>
                    </td>

                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="ar-btn-secondary"
                        style={{ padding: '4px 8px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        onClick={() => setBarcodeModalProduct(p)}
                        title="View / Print Barcode"
                      >
                        <BarcodeIcon size={13} />
                        <span>Label</span>
                      </button>
                    </td>

                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="ar-btn-primary"
                        style={{ padding: '4px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        onClick={() => {
                          selectProductForEditing(p);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        <Edit size={12} />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredDirectory.length > pageSize && (
          <div style={{ marginTop: '1.25rem' }}>
            <ArPagination
              currentPage={currentPage}
              totalItems={filteredDirectory.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              showRowsSelector={false}
            />
          </div>
        )}
      </div>

      {/* Barcode Modal */}
      {barcodeModalProduct && (
        <BarcodeModal
          product={barcodeModalProduct}
          onClose={() => setBarcodeModalProduct(null)}
        />
      )}

      {/* Live Camera Scanner Modal */}
      <BarcodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        products={products}
        onSelectProduct={(p) => {
          selectProductForEditing(p);
          setIsScannerOpen(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
}
