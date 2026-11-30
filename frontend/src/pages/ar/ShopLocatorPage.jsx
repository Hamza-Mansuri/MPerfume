import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Compass,
  Search,
  MapPin,
  Package,
  Grid,
  List,
  Barcode as BarcodeIcon,
  Sparkles,
  ArrowRight,
  X,
  Edit,
} from 'lucide-react';
import { searchProducts } from '../../lib/api.js';
import { demoProducts } from '../../data/products.js';
import { applyCustomAddresses, SHOP_ZONES } from '../../lib/productAddressStore.js';
import ArPagination from '../../components/ar/ArPagination.jsx';
import StockLocatorNav from '../../components/ar/StockLocatorNav.jsx';
import BarcodeModal from '../../components/ar/BarcodeModal.jsx';
import BarcodeScannerModal from '../../components/ar/BarcodeScannerModal.jsx';

export default function ShopLocatorPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || searchParams.get('code') || '';

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [selectedSupplier, setSelectedSupplier] = useState('All');
  const [selectedInspiration, setSelectedInspiration] = useState('All');
  const [selectedZone, setSelectedZone] = useState('All Shop Zones');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // View Mode: 'grid' | 'table'
  const [viewMode, setViewMode] = useState('grid');

  // Modals
  const [activeProductModal, setActiveProductModal] = useState(null);
  const [barcodeModalProduct, setBarcodeModalProduct] = useState(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  // Pagination
  const [locatorPage, setLocatorPage] = useState(1);
  const pageSize = 10;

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

  // Reset pagination when filters change
  useEffect(() => {
    setLocatorPage(1);
  }, [searchTerm, selectedSupplier, selectedInspiration, selectedZone, inStockOnly, lowStockOnly]);

  const availableSuppliers = useMemo(() => {
    const list = [...new Set(products.map((p) => (p.supplierName || '').trim()).filter(Boolean))].sort();
    return ['All', ...list];
  }, [products]);

  const availableInspirations = useMemo(() => {
    const list = [...new Set(products.map((p) => (p.inspiration || '').trim()).filter(Boolean))].sort();
    return ['All', 'Original Creations Only', ...list];
  }, [products]);

  // Filtered products list
  const filteredProducts = useMemo(() => {
    return products.filter((item) => {
      if (selectedSupplier !== 'All') {
        if ((item.supplierName || '').trim() !== selectedSupplier) return false;
      }

      if (selectedInspiration !== 'All') {
        if (selectedInspiration === 'Original Creations Only') {
          if ((item.inspiration || '').trim() !== '') return false;
        } else {
          if ((item.inspiration || '').trim().toLowerCase() !== selectedInspiration.toLowerCase()) return false;
        }
      }

      if (selectedZone !== 'All Shop Zones') {
        const itemZone = (item.zone || item.shopLocation || '').toLowerCase();
        if (!itemZone.includes(selectedZone.toLowerCase())) return false;
      }

      const piecesCount = item.pieces ?? item.stock ?? 20;
      if (inStockOnly && piecesCount <= 0) return false;
      if (lowStockOnly && piecesCount > 10) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const haystack = [
          item.name,
          item.inspiration,
          item.supplierName,
          item.supplierCode,
          item.sku,
          item.zone,
          item.rackNo,
          item.shelfNo,
          item.boxNo,
          item.shopLocation,
          item.family,
          item.type,
          ...(item.notes || []),
        ].join(' ').toLowerCase();

        return haystack.includes(q);
      }

      return true;
    });
  }, [products, selectedSupplier, selectedInspiration, selectedZone, inStockOnly, lowStockOnly, searchTerm]);

  const paginatedProducts = useMemo(() => {
    const start = (locatorPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, locatorPage]);

  return (
    <div>
      {/* Top Header */}
      <div className="ar-page-header">
        <div>
          <h1>
            <Compass size={24} style={{ color: 'var(--ar-green)' }} />
            <span>Shop Floor Bottle Locator & Shelf Coordinates</span>
          </h1>
          <p>
            Pinpoint exact physical shop coordinates (Zone &middot; Rack &middot; Shelf &middot; Box) and benchmark inspirations across the Motiwala atelier floor.
          </p>
        </div>
      </div>

      {/* Shared Navigation Bar */}
      <StockLocatorNav
        supplierCount={availableSuppliers.length > 1 ? availableSuppliers.length - 1 : 8}
        productCount={filteredProducts.length}
        onOpenScanner={() => setIsScannerOpen(true)}
      />

      {/* Search Omnibar & Filter Controls */}
      <div
        className="ar-card"
        style={{
          padding: '1.25rem 1.5rem',
          marginBottom: '1.5rem',
          background: 'linear-gradient(135deg, #ffffff 0%, #fbfdf7 100%)',
          border: '1.5px solid rgba(153, 194, 41, 0.35)',
        }}
      >
        {/* Search input */}
        <div style={{ position: 'relative', marginBottom: '1rem' }}>
          <Search
            size={20}
            style={{
              position: 'absolute',
              left: 14,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--ar-green)',
            }}
          />
          <input
            type="text"
            className="ar-input"
            style={{
              paddingLeft: '44px',
              height: '46px',
              fontSize: '15px',
              borderRadius: '10px',
              borderColor: '#cbd5e1',
            }}
            placeholder="Search by benchmark inspiration (e.g. 'Bleu de Chanel'), supplier code, perfume name, or rack/box..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            autoFocus
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              style={{
                position: 'absolute',
                right: 14,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              Clear
            </button>
          )}
        </div>

        {/* Dropdowns Row */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 12,
            alignItems: 'center',
          }}
        >
          {/* By Supplier */}
          <div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
              🏢 Filter by Company:
            </label>
            <select
              className="ar-select"
              value={selectedSupplier}
              onChange={(e) => setSelectedSupplier(e.target.value)}
              style={{ width: '100%', height: '36px', fontSize: 12.5 }}
            >
              {availableSuppliers.map((s) => (
                <option key={s} value={s}>
                  {s === 'All' ? 'All Companies / Suppliers' : s}
                </option>
              ))}
            </select>
          </div>

          {/* By Inspiration */}
          <div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
              ✨ Filter by Inspiration:
            </label>
            <select
              className="ar-select"
              value={selectedInspiration}
              onChange={(e) => setSelectedInspiration(e.target.value)}
              style={{ width: '100%', height: '36px', fontSize: 12.5 }}
            >
              {availableInspirations.map((insp) => (
                <option key={insp} value={insp}>
                  {insp === 'All' ? 'All Inspirations (Benchmark & Originals)' : insp}
                </option>
              ))}
            </select>
          </div>

          {/* By Shop Zone */}
          <div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
              📍 Filter by Shop Zone:
            </label>
            <select
              className="ar-select"
              value={selectedZone}
              onChange={(e) => setSelectedZone(e.target.value)}
              style={{ width: '100%', height: '36px', fontSize: 12.5 }}
            >
              <option value="All Shop Zones">All Shop Zones</option>
              {SHOP_ZONES.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
          </div>

          {/* Stock Toggles */}
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', paddingTop: 12 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#334155', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                style={{ accentColor: 'var(--ar-green)' }}
              />
              <span>In Stock Only</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#b45309', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => setLowStockOnly(e.target.checked)}
                style={{ accentColor: '#f59e0b' }}
              />
              <span>Low Stock (≤10)</span>
            </label>
          </div>
        </div>
      </div>

      {/* View Switcher & Status Bar */}
      <div
        style={{
          marginBottom: '1rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>
          Showing <strong>{filteredProducts.length ? `${(locatorPage - 1) * pageSize + 1}–${Math.min(locatorPage * pageSize, filteredProducts.length)} of ${filteredProducts.length}` : '0'}</strong> bottles across shop coordinates
        </span>

        {/* Grid / Table Toggle */}
        <div
          style={{
            display: 'flex',
            background: '#f1f5f9',
            borderRadius: 8,
            padding: 3,
            border: '1px solid #cbd5e1',
          }}
        >
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            style={{
              background: viewMode === 'grid' ? '#ffffff' : 'transparent',
              border: 'none',
              borderRadius: 6,
              padding: '5px 10px',
              cursor: 'pointer',
              fontWeight: viewMode === 'grid' ? 700 : 500,
              fontSize: 12,
              color: viewMode === 'grid' ? 'var(--ar-text-main)' : '#64748b',
              boxShadow: viewMode === 'grid' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Grid size={14} />
            <span>Grid Cards</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            style={{
              background: viewMode === 'table' ? '#ffffff' : 'transparent',
              border: 'none',
              borderRadius: 6,
              padding: '5px 10px',
              cursor: 'pointer',
              fontWeight: viewMode === 'table' ? 700 : 500,
              fontSize: 12,
              color: viewMode === 'table' ? 'var(--ar-text-main)' : '#64748b',
              boxShadow: viewMode === 'table' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <List size={14} />
            <span>Table List</span>
          </button>
        </div>
      </div>

      {/* GRID VIEW (NO PRICES) */}
      {viewMode === 'grid' && (
        <div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(290px, 100%), 1fr))',
              gap: '1.25rem',
            }}
          >
            {filteredProducts.length === 0 ? (
              <div className="ar-card" style={{ gridColumn: '1/-1', textAlign: 'center', padding: '60px 20px' }}>
                <Package size={44} style={{ color: '#94a3b8', margin: '0 auto 12px', display: 'block' }} />
                <strong style={{ fontSize: 16, color: '#1e293b', display: 'block', marginBottom: 6 }}>
                  No Product Found at Current Coordinates
                </strong>
                <p style={{ color: '#64748b', fontSize: 13, maxWidth: 440, margin: '0 auto 16px' }}>
                  We could not locate any product matching your filters.
                </p>
                <button
                  type="button"
                  className="ar-btn-secondary"
                  onClick={() => {
                    setSearchTerm('');
                    setSelectedSupplier('All');
                    setSelectedInspiration('All');
                    setSelectedZone('All Shop Zones');
                  }}
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              paginatedProducts.map((p) => {
                const piecesCount = p.pieces ?? p.stock ?? 20;
                const isLow = piecesCount <= 10 && piecesCount > 0;
                const isOut = piecesCount <= 0;

                return (
                  <div
                    key={p.slug || p.id}
                    className="ar-card"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      borderRadius: 14,
                      overflow: 'hidden',
                      border: '1px solid var(--ar-border)',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                    }}
                  >
                    {/* Image Banner */}
                    <div style={{ height: 160, position: 'relative', background: '#f8fafc', overflow: 'hidden' }}>
                      <img
                        src={p.image || '/images/notes/oud.jpg'}
                        alt={p.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={(e) => {
                          e.currentTarget.src = '/images/notes/oud.jpg';
                        }}
                      />

                      {/* Supplier Badge */}
                      <span
                        style={{
                          position: 'absolute',
                          top: 10,
                          left: 10,
                          background: 'rgba(15, 23, 42, 0.82)',
                          backdropFilter: 'blur(4px)',
                          color: '#ffffff',
                          fontSize: 10.5,
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: 6,
                        }}
                      >
                        {p.supplierName ? p.supplierName.split(' ')[0] : 'Supplier'}
                      </span>

                      {/* Pieces in Shop */}
                      <span
                        style={{
                          position: 'absolute',
                          top: 10,
                          right: 10,
                          background: isOut ? '#fee2e2' : isLow ? '#fef3c7' : '#ecfdf5',
                          color: isOut ? '#b91c1c' : isLow ? '#b45309' : '#047857',
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: 999,
                          border: '1px solid',
                          borderColor: isOut ? '#fecaca' : isLow ? '#fde68a' : '#a7f3d0',
                        }}
                      >
                        {piecesCount} Bottles in Shop
                      </span>
                    </div>

                    {/* Card Body */}
                    <div style={{ padding: '1.15rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
                      {/* 4-Tier Physical Address Badge */}
                      <div
                        style={{
                          background: 'rgba(153, 194, 41, 0.12)',
                          border: '1.5px solid rgba(153, 194, 41, 0.35)',
                          borderRadius: 8,
                          padding: '6px 10px',
                          marginBottom: '10px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 7,
                        }}
                        title={`Physical Shop Coordinates: ${p.shopLocation}`}
                      >
                        <MapPin size={14} style={{ color: 'var(--ar-green)', flexShrink: 0 }} />
                        <strong
                          style={{
                            fontSize: 12.5,
                            color: '#2d4b06',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {p.rackNo || 'Rack 01'} · {p.shelfNo || 'Shelf 01'} · {p.boxNo || 'Box 01'}
                        </strong>
                        <span style={{ fontSize: 10.5, color: '#4d7313', marginLeft: 'auto' }}>
                          {p.zone ? p.zone.split(' ')[0] : 'Shop'}
                        </span>
                      </div>

                      {/* Product Name & Code */}
                      <div style={{ marginBottom: 8 }}>
                        <h3 style={{ margin: '0 0 3px', fontSize: 16, color: '#0f172a' }}>{p.name}</h3>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 11.5, color: '#64748b' }}>
                            Code: <strong>{p.supplierCode || p.code || 'BDC-901'}</strong>
                          </span>
                        </div>
                      </div>

                      {/* Inspiration Accord */}
                      <div style={{ marginBottom: 12 }}>
                        {p.inspiration ? (
                          <span
                            style={{
                              display: 'inline-block',
                              fontSize: 11.5,
                              fontWeight: 700,
                              background: '#fef3c7',
                              color: '#92400e',
                              padding: '2px 8px',
                              borderRadius: 6,
                              border: '1px solid #fde68a',
                            }}
                          >
                            ✨ Inspired by: {p.inspiration}
                          </span>
                        ) : (
                          <span
                            style={{
                              display: 'inline-block',
                              fontSize: 11,
                              color: '#64748b',
                              background: '#f1f5f9',
                              padding: '2px 7px',
                              borderRadius: 6,
                            }}
                          >
                            Original Artisanal Formulation
                          </span>
                        )}
                      </div>

                      {/* Card Bottom Actions (NO PRICES) */}
                      <div
                        style={{
                          paddingTop: '12px',
                          marginTop: 'auto',
                          borderTop: '1px solid #f1f5f9',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        {/* Barcode button */}
                        <button
                          type="button"
                          className="ar-btn-secondary"
                          style={{
                            padding: '6px 10px',
                            fontSize: 12,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                          onClick={() => setBarcodeModalProduct(p)}
                          title="View & Print Barcode Label"
                        >
                          <BarcodeIcon size={14} />
                          <span>Barcode</span>
                        </button>

                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="ar-btn-secondary"
                            style={{ padding: '6px 10px', fontSize: 12 }}
                            onClick={() => setActiveProductModal(p)}
                            title="Inspect Physical Coordinates"
                          >
                            <span>Inspect</span>
                          </button>

                          <button
                            type="button"
                            className="ar-btn-secondary"
                            style={{ padding: '6px 8px', fontSize: 12, color: 'var(--ar-green-dark, #2d4b06)' }}
                            onClick={() => navigate(`/ar/stock/address?product=${p.slug || p.id}`)}
                            title="Edit Address Coordinates"
                          >
                            <Edit size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination */}
          {filteredProducts.length > pageSize && (
            <div style={{ marginTop: '1.5rem' }}>
              <ArPagination
                currentPage={locatorPage}
                totalItems={filteredProducts.length}
                pageSize={pageSize}
                onPageChange={setLocatorPage}
                showRowsSelector={false}
              />
            </div>
          )}
        </div>
      )}

      {/* TABLE VIEW (NO PRICE COLUMN) */}
      {viewMode === 'table' && (
        <div>
          <div className="ar-card">
            <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
              <table className="ar-table">
                <thead>
                  <tr>
                    <th>Product & Code</th>
                    <th>Company / Supplier</th>
                    <th>Inspiration</th>
                    <th>Pieces in Shop</th>
                    <th>Physical Shop Address</th>
                    <th style={{ textAlign: 'center' }}>Barcode</th>
                    <th style={{ textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedProducts.map((p) => {
                    const piecesCount = p.pieces ?? p.stock ?? 20;
                    const isLow = piecesCount <= 10 && piecesCount > 0;
                    const isOut = piecesCount <= 0;

                    return (
                      <tr key={p.slug || p.id}>
                        {/* Product */}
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

                        {/* Supplier */}
                        <td>
                          <span style={{ fontWeight: 600 }}>{p.supplierName}</span>
                        </td>

                        {/* Inspiration */}
                        <td>
                          {p.inspiration ? (
                            <strong style={{ color: '#92400e' }}>✨ {p.inspiration}</strong>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>— Original —</span>
                          )}
                        </td>

                        {/* Pieces in Shop */}
                        <td>
                          <span
                            style={{
                              fontWeight: 700,
                              color: isOut ? '#b91c1c' : isLow ? '#b45309' : '#0f172a',
                            }}
                          >
                            {piecesCount} Pieces
                          </span>
                        </td>

                        {/* Physical Address */}
                        <td>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              background: 'rgba(153, 194, 41, 0.12)',
                              color: '#2d4b06',
                              padding: '3px 8px',
                              borderRadius: 6,
                              fontSize: 12,
                              fontWeight: 700,
                            }}
                          >
                            <MapPin size={12} />
                            <span>{p.shopLocation || `${p.zone} · ${p.rackNo} · ${p.shelfNo} · ${p.boxNo}`}</span>
                          </span>
                        </td>

                        {/* Barcode action */}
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

                        {/* Inspect & Edit Actions */}
                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button
                              type="button"
                              className="ar-btn-secondary"
                              style={{ padding: '4px 10px', fontSize: 12 }}
                              onClick={() => setActiveProductModal(p)}
                            >
                              Inspect
                            </button>
                            <button
                              type="button"
                              className="ar-btn-secondary"
                              style={{ padding: '4px 8px', fontSize: 12, color: 'var(--ar-green-dark, #2d4b06)' }}
                              onClick={() => navigate(`/ar/stock/address?product=${p.slug || p.id}`)}
                              title="Edit Shop Floor Address"
                            >
                              <Edit size={12} />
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

          {/* Pagination */}
          {filteredProducts.length > pageSize && (
            <div style={{ marginTop: '1.5rem' }}>
              <ArPagination
                currentPage={locatorPage}
                totalItems={filteredProducts.length}
                pageSize={pageSize}
                onPageChange={setLocatorPage}
                showRowsSelector={false}
              />
            </div>
          )}
        </div>
      )}

      {/* INSPECT PRODUCT LOCATION MODAL (NO PRICES) */}
      {activeProductModal && (
        <div className="ar-modal-backdrop" onClick={() => setActiveProductModal(null)}>
          <div className="ar-modal-card" style={{ maxWidth: '560px' }} onClick={(e) => e.stopPropagation()}>
            <div className="ar-modal-header">
              <h3>
                <MapPin size={18} style={{ color: 'var(--ar-green)' }} />
                <span>Physical Shop Coordinate Dossier</span>
              </h3>
              <button
                type="button"
                className="ar-icon-action"
                onClick={() => setActiveProductModal(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="ar-modal-body">
              {/* Product Headline */}
              <div style={{ display: 'flex', gap: 14, marginBottom: 16 }}>
                <img
                  src={activeProductModal.image || '/images/notes/oud.jpg'}
                  alt={activeProductModal.name}
                  style={{ width: 64, height: 64, borderRadius: 10, objectFit: 'cover' }}
                  onError={(e) => {
                    e.currentTarget.src = '/images/notes/oud.jpg';
                  }}
                />
                <div>
                  <h4 style={{ margin: '0 0 2px', fontSize: 17, color: '#0f172a' }}>
                    {activeProductModal.name}
                  </h4>
                  <span style={{ fontSize: 12.5, color: '#64748b' }}>
                    Supplier: <strong>{activeProductModal.supplierName}</strong> · Code:{' '}
                    <strong>{activeProductModal.supplierCode || 'BDC-9042'}</strong>
                  </span>
                  {activeProductModal.inspiration && (
                    <div style={{ marginTop: 4 }}>
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          color: '#92400e',
                          background: '#fef3c7',
                          padding: '2px 7px',
                          borderRadius: 4,
                        }}
                      >
                        ✨ Benchmark Inspiration: {activeProductModal.inspiration}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* 4-Tier Physical Address Highlight */}
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(153, 194, 41, 0.15) 0%, rgba(153, 194, 41, 0.05) 100%)',
                  border: '1.5px solid var(--ar-green)',
                  borderRadius: 12,
                  padding: '16px',
                  marginBottom: 16,
                }}
              >
                <small
                  style={{
                    color: '#2d4b06',
                    fontSize: 11,
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  EXACT LOCATION IN OWNER'S SHOP:
                </small>
                <div className="ar-responsive-4" style={{ gap: 8, marginTop: 10 }}>
                  <div style={{ background: '#ffffff', padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(153, 194, 41, 0.3)' }}>
                    <small style={{ color: '#64748b', fontSize: 10.5, display: 'block' }}>ZONE</small>
                    <strong style={{ fontSize: 12, color: '#0f172a' }}>
                      {activeProductModal.zone ? activeProductModal.zone.split(' ')[0] : 'Showroom'}
                    </strong>
                  </div>
                  <div style={{ background: '#ffffff', padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(153, 194, 41, 0.3)' }}>
                    <small style={{ color: '#64748b', fontSize: 10.5, display: 'block' }}>RACK NO</small>
                    <strong style={{ fontSize: 13, color: '#0f172a' }}>
                      {activeProductModal.rackNo || 'Rack 01'}
                    </strong>
                  </div>
                  <div style={{ background: '#ffffff', padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(153, 194, 41, 0.3)' }}>
                    <small style={{ color: '#64748b', fontSize: 10.5, display: 'block' }}>SHELF NO</small>
                    <strong style={{ fontSize: 13, color: '#0f172a' }}>
                      {activeProductModal.shelfNo || 'Shelf 01'}
                    </strong>
                  </div>
                  <div style={{ background: '#ffffff', padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(153, 194, 41, 0.3)' }}>
                    <small style={{ color: '#64748b', fontSize: 10.5, display: 'block' }}>BOX / TRAY</small>
                    <strong style={{ fontSize: 13, color: 'var(--ar-green-dark, #2d4b06)' }}>
                      {activeProductModal.boxNo || 'Box 01'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Pieces Summary (NO PRICES) */}
              <div style={{ background: '#f8fafc', padding: '12px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                <small style={{ color: '#64748b', fontSize: 11, display: 'block' }}>PIECES AVAILABLE IN SHOP</small>
                <strong style={{ fontSize: 18, color: '#0f172a' }}>
                  {activeProductModal.pieces ?? activeProductModal.stock ?? 20} Bottles
                </strong>
              </div>
            </div>

            <div className="ar-modal-footer" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="ar-btn-primary"
                onClick={() => {
                  const p = activeProductModal;
                  setActiveProductModal(null);
                  navigate(`/ar/stock/address?product=${p.slug || p.id}`);
                }}
                style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Edit size={13} />
                <span>Change Shop Address</span>
              </button>
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => setActiveProductModal(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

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
      />
    </div>
  );
}
