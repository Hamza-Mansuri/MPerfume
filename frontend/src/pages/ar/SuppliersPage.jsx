import React, { useState, useEffect, useMemo } from 'react';
import {
  Building2,
  Package,
  MapPin,
  Sparkles,
  ArrowRight,
  X,
  Search,
  Barcode as BarcodeIcon,
} from 'lucide-react';
import { searchProducts } from '../../lib/api.js';
import { demoProducts } from '../../data/products.js';
import { applyCustomAddresses } from '../../lib/productAddressStore.js';
import ArPagination from '../../components/ar/ArPagination.jsx';
import StockLocatorNav from '../../components/ar/StockLocatorNav.jsx';
import BarcodeModal from '../../components/ar/BarcodeModal.jsx';
import BarcodeScannerModal from '../../components/ar/BarcodeScannerModal.jsx';

export default function SuppliersPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedInspiration, setSelectedInspiration] = useState('All');
  const [supplierPage, setSupplierPage] = useState(1);
  const pageSize = 10;

  // Modals
  const [activeSupplierModal, setActiveSupplierModal] = useState(null);
  const [modalSearchTerm, setModalSearchTerm] = useState('');
  const [barcodeModalProduct, setBarcodeModalProduct] = useState(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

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
      setProducts(applyCustomAddresses(base));
    } catch {
      setProducts(applyCustomAddresses(demoProducts));
    } finally {
      setLoading(false);
    }
  }

  // Extract distinct inspirations for filter
  const availableInspirations = useMemo(() => {
    const list = [...new Set(products.map((p) => (p.inspiration || '').trim()).filter(Boolean))].sort();
    return ['All', 'Original Creations Only', ...list];
  }, [products]);

  // Aggregated Supplier Summary Cards (NO PRICES)
  const supplierSummaries = useMemo(() => {
    const map = {};

    products.forEach((p) => {
      const sName = p.supplierName || 'Motiwala Atelier Direct';
      if (!map[sName]) {
        map[sName] = {
          name: sName,
          products: [],
          totalPieces: 0,
          inspirations: new Set(),
          zones: new Set(),
        };
      }
      map[sName].products.push(p);
      const pcs = p.pieces ?? p.stock ?? 20;
      map[sName].totalPieces += pcs;
      if (p.inspiration && p.inspiration.trim()) {
        map[sName].inspirations.add(p.inspiration.trim());
      }
      if (p.zone) {
        map[sName].zones.add(p.zone);
      }
    });

    let list = Object.values(map);

    // Apply search query
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      list = list.filter((s) => {
        const matchesSupplier = s.name.toLowerCase().includes(q);
        const matchesInspiration = Array.from(s.inspirations).some((insp) => insp.toLowerCase().includes(q));
        const matchesProduct = s.products.some((prod) =>
          [prod.name, prod.supplierCode, prod.shopLocation].join(' ').toLowerCase().includes(q)
        );
        return matchesSupplier || matchesInspiration || matchesProduct;
      });
    }

    // Apply inspiration filter if selected
    if (selectedInspiration !== 'All') {
      if (selectedInspiration === 'Original Creations Only') {
        list = list.filter((s) => s.products.some((p) => !p.inspiration));
      } else {
        list = list.filter((s) => s.inspirations.has(selectedInspiration));
      }
    }

    return list.sort((a, b) => b.totalPieces - a.totalPieces);
  }, [products, searchTerm, selectedInspiration]);

  // Paginated suppliers
  const paginatedSuppliers = useMemo(() => {
    const start = (supplierPage - 1) * pageSize;
    return supplierSummaries.slice(start, start + pageSize);
  }, [supplierSummaries, supplierPage]);

  // Products inside the active supplier modal
  const modalSupplierProducts = useMemo(() => {
    if (!activeSupplierModal) return [];
    return activeSupplierModal.products.filter((p) => {
      if (!modalSearchTerm.trim()) return true;
      const q = modalSearchTerm.toLowerCase().trim();
      const haystack = [
        p.name,
        p.inspiration,
        p.supplierCode,
        p.rackNo,
        p.shelfNo,
        p.boxNo,
        p.zone,
        p.shopLocation,
      ].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [activeSupplierModal, modalSearchTerm]);

  return (
    <div>
      {/* Top Header */}
      <div className="ar-page-header">
        <div>
          <h1>
            <Building2 size={24} style={{ color: 'var(--ar-green)' }} />
            <span>Fragrance Companies & Formulation Suppliers</span>
          </h1>
          <p>
            Review master supplier formulations, benchmark inspiration accords supplied, and total pieces stationed in the shop floor.
          </p>
        </div>
      </div>

      {/* Shared Navigation Bar linking all 3 sections + Camera Scanner launcher */}
      <StockLocatorNav
        supplierCount={supplierSummaries.length}
        productCount={products.length}
        onOpenScanner={() => setIsScannerOpen(true)}
      />

      {/* Filter / Search Bar for Suppliers */}
      <div
        className="ar-card"
        style={{
          padding: '1.15rem 1.4rem',
          marginBottom: '1.25rem',
          background: 'linear-gradient(135deg, #ffffff 0%, #fbfdf7 100%)',
          border: '1.5px solid rgba(153, 194, 41, 0.35)',
        }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
          {/* Search box */}
          <div style={{ position: 'relative' }}>
            <Search
              size={18}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--ar-green)',
              }}
            />
            <input
              type="text"
              className="ar-input"
              style={{ paddingLeft: '38px', height: '42px', fontSize: '13.5px' }}
              placeholder="Search fragrance company or supplied inspiration..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setSupplierPage(1);
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{
                  position: 'absolute',
                  right: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                Clear
              </button>
            )}
          </div>

          {/* Inspiration Accord filter */}
          <div>
            <select
              className="ar-select"
              value={selectedInspiration}
              onChange={(e) => {
                setSelectedInspiration(e.target.value);
                setSupplierPage(1);
              }}
              style={{ width: '100%', height: '42px', fontSize: '13px' }}
            >
              {availableInspirations.map((insp) => (
                <option key={insp} value={insp}>
                  {insp === 'All' ? '✨ All Inspirations & Accords' : `✨ ${insp}`}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Supplier Cards Grid */}
      <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>
          Showing <strong>{supplierSummaries.length ? `${(supplierPage - 1) * pageSize + 1}–${Math.min(supplierPage * pageSize, supplierSummaries.length)} of ${supplierSummaries.length}` : '0'}</strong> fragrance companies
        </span>
        {searchTerm && (
          <span style={{ fontSize: 12, color: 'var(--ar-green)', fontWeight: 700 }}>
            Query: "{searchTerm}"
          </span>
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(330px, 100%), 1fr))',
          gap: '1.25rem',
        }}
      >
        {supplierSummaries.length === 0 ? (
          <div className="ar-card" style={{ gridColumn: '1/-1', textAlign: 'center', padding: '50px 20px' }}>
            <Building2 size={44} style={{ color: '#94a3b8', margin: '0 auto 12px', display: 'block' }} />
            <strong style={{ fontSize: 16, color: '#1e293b', display: 'block', marginBottom: 6 }}>
              No Fragrance Company Matches Current Filters
            </strong>
            <p style={{ color: '#64748b', fontSize: 13, margin: '0 auto 14px' }}>
              Try clearing your search query or inspiration accord filter.
            </p>
            <button
              type="button"
              className="ar-btn-secondary"
              onClick={() => {
                setSearchTerm('');
                setSelectedInspiration('All');
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          paginatedSuppliers.map((supp) => (
            <div
              key={supp.name}
              className="ar-card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                padding: '1.4rem',
                border: '1px solid var(--ar-border)',
                borderRadius: 14,
                boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
              }}
            >
              {/* Card Header: Supplier Name & Formulations Count */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                <div>
                  <small style={{ color: 'var(--ar-text-muted)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>
                    FRAGRANCE FORMULATOR
                  </small>
                  <h3 style={{ margin: '2px 0 0', fontSize: 18, color: '#0f172a' }}>
                    {supp.name}
                  </h3>
                </div>
                <span
                  style={{
                    background: 'rgba(153, 194, 41, 0.15)',
                    color: '#2d4b06',
                    fontSize: 11.5,
                    fontWeight: 700,
                    padding: '3px 9px',
                    borderRadius: 999,
                  }}
                >
                  {supp.products.length} Formulations
                </span>
              </div>

              {/* Total Pieces Badge (NO PRICE SHOWN) */}
              <div
                style={{
                  background: '#f8fafc',
                  borderRadius: 10,
                  padding: '10px 14px',
                  marginBottom: 12,
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <small style={{ color: '#64748b', fontSize: 11.5, fontWeight: 700 }}>
                  TOTAL PIECES STATIONED:
                </small>
                <strong style={{ fontSize: 16, color: '#0f172a' }}>
                  {supp.totalPieces} <span style={{ fontSize: 12, fontWeight: 500, color: '#64748b' }}>bottles</span>
                </strong>
              </div>

              {/* Inspirations & Accords Supplied */}
              <div style={{ marginBottom: 14 }}>
                <small style={{ color: '#64748b', fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 6 }}>
                  INSPIRATIONS & ACCORDS PROVIDED:
                </small>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {Array.from(supp.inspirations).slice(0, 4).map((insp) => (
                    <span
                      key={insp}
                      style={{
                        fontSize: 11,
                        background: '#f1f5f9',
                        color: '#334155',
                        padding: '3px 8px',
                        borderRadius: 6,
                        border: '1px solid #e2e8f0',
                      }}
                    >
                      ✨ {insp}
                    </span>
                  ))}
                  {supp.inspirations.size === 0 && (
                    <span style={{ fontSize: 11.5, color: '#94a3b8', fontStyle: 'italic' }}>
                      Artisanal bespoke formulations
                    </span>
                  )}
                  {supp.inspirations.size > 4 && (
                    <span style={{ fontSize: 11, color: '#64748b', alignSelf: 'center', fontWeight: 600 }}>
                      +{supp.inspirations.size - 4} more
                    </span>
                  )}
                </div>
              </div>

              {/* Active Physical Zones */}
              <div style={{ marginBottom: 'auto', paddingBottom: 14 }}>
                <small style={{ color: '#64748b', fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  ACTIVE PHYSICAL ZONES:
                </small>
                <span style={{ fontSize: 12, color: '#475569', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <MapPin size={13} style={{ color: 'var(--ar-green)' }} />
                  {Array.from(supp.zones).slice(0, 2).join(' · ') || 'Main Showroom Counter'}
                </span>
              </div>

              {/* Show Products Button */}
              <button
                type="button"
                className="ar-btn-primary"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  padding: '10px 16px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  marginTop: 10,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
                onClick={() => {
                  setActiveSupplierModal(supp);
                  setModalSearchTerm('');
                }}
              >
                <Package size={16} />
                <span>Show Products ({supp.products.length} Formulations)</span>
                <ArrowRight size={15} />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {supplierSummaries.length > pageSize && (
        <div style={{ marginTop: '1.5rem' }}>
          <ArPagination
            currentPage={supplierPage}
            totalItems={supplierSummaries.length}
            pageSize={pageSize}
            onPageChange={setSupplierPage}
            showRowsSelector={false}
          />
        </div>
      )}

      {/* SUPPLIER MANIFEST MODAL (NO PRICES) */}
      {activeSupplierModal && (
        <div className="ar-modal-backdrop" onClick={() => setActiveSupplierModal(null)}>
          <div
            className="ar-modal-card"
            style={{ maxWidth: '850px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="ar-modal-header" style={{ padding: '1.25rem 1.5rem', background: '#f8fafc' }}>
              <div>
                <span className="ar-section-legend" style={{ margin: 0 }}>
                  Company Formulation Inventory Manifest
                </span>
                <h3 style={{ margin: '4px 0 0', fontSize: 18, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Building2 size={20} style={{ color: 'var(--ar-green)' }} />
                  <span>{activeSupplierModal.name}</span>
                </h3>
              </div>
              <button
                type="button"
                className="ar-icon-action"
                onClick={() => setActiveSupplierModal(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            {/* Metrics & Search Filter Banner (NO VALUATION / PRICES) */}
            <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid #f1f5f9', background: '#ffffff' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 10,
                  marginBottom: '1rem',
                }}
              >
                <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                  <small style={{ color: '#64748b', fontSize: 11, display: 'block' }}>TOTAL FORMULATIONS</small>
                  <strong style={{ fontSize: 16 }}>{activeSupplierModal.products.length} Products</strong>
                </div>
                <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                  <small style={{ color: '#64748b', fontSize: 11, display: 'block' }}>TOTAL PIECES SUPPLIED</small>
                  <strong style={{ fontSize: 16, color: '#0f172a' }}>
                    {activeSupplierModal.totalPieces} Bottles in Shop
                  </strong>
                </div>
              </div>

              {/* Search inside modal */}
              <div style={{ position: 'relative' }}>
                <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  className="ar-input"
                  style={{ paddingLeft: '32px', height: '36px', fontSize: '13px' }}
                  placeholder="Filter products from this company by name, code, inspiration, or rack..."
                  value={modalSearchTerm}
                  onChange={(e) => setModalSearchTerm(e.target.value)}
                />
              </div>
            </div>

            {/* Modal Body: Products Table (NO PRICES COLUMN) */}
            <div className="ar-modal-body" style={{ overflowY: 'auto', padding: '0', flex: 1 }}>
              <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
                <table className="ar-table">
                  <thead style={{ position: 'sticky', top: 0, zIndex: 2 }}>
                    <tr>
                      <th>Product & Code</th>
                      <th>Benchmark Inspiration</th>
                      <th>Pieces in Shop</th>
                      <th>Physical Shop Address</th>
                      <th style={{ textAlign: 'center' }}>Barcode & Label</th>
                    </tr>
                  </thead>
                  <tbody>
                    {modalSupplierProducts.length === 0 ? (
                      <tr>
                        <td colSpan="5" style={{ textAlign: 'center', padding: '30px 0', color: '#94a3b8' }}>
                          No products found matching "{modalSearchTerm}"
                        </td>
                      </tr>
                    ) : (
                      modalSupplierProducts.map((p) => {
                        const pcs = p.pieces ?? p.stock ?? 20;
                        return (
                          <tr key={p.slug || p.id}>
                            <td>
                              <strong style={{ display: 'block', color: '#0f172a' }}>{p.name}</strong>
                              <span className="ar-code-badge">{p.supplierCode || p.code || 'MP-CODE'}</span>
                              <small style={{ display: 'block', color: '#64748b', fontSize: 11 }}>
                                {p.type} · {p.size || '50 ml'}
                              </small>
                            </td>

                            <td>
                              {p.inspiration ? (
                                <strong style={{ color: '#92400e', fontSize: 12.5 }}>
                                  ✨ {p.inspiration}
                                </strong>
                              ) : (
                                <span style={{ color: '#94a3b8', fontSize: 12 }}>— Original Formulation —</span>
                              )}
                            </td>

                            <td>
                              <strong style={{ fontSize: 14, color: pcs <= 10 ? '#b45309' : '#0f172a' }}>
                                {pcs}
                              </strong>
                              <span style={{ fontSize: 11.5, color: '#64748b' }}> pcs</span>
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
                                <MapPin size={13} />
                                <span>{p.shopLocation || `${p.zone} · ${p.rackNo} · ${p.shelfNo} · ${p.boxNo}`}</span>
                              </div>
                            </td>

                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                className="ar-btn-secondary"
                                style={{ padding: '5px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                                onClick={() => setBarcodeModalProduct(p)}
                                title="View & Print Barcode Label"
                              >
                                <BarcodeIcon size={14} />
                                <span>Barcode</span>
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

            {/* Modal Footer */}
            <div className="ar-modal-footer">
              <span style={{ marginRight: 'auto', fontSize: 12, color: '#64748b' }}>
                Showing {modalSupplierProducts.length} of {activeSupplierModal.products.length} products
              </span>
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => setActiveSupplierModal(null)}
              >
                Close Manifest
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Barcode Preview & Print Modal */}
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
      />
    </div>
  );
}
