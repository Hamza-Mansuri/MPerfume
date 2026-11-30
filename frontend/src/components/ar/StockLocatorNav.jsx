import React from 'react';
import { NavLink } from 'react-router-dom';
import { Building2, Compass, MapPinPlus, ScanBarcode } from 'lucide-react';

export default function StockLocatorNav({
  supplierCount,
  productCount,
  onOpenScanner,
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: '1.25rem',
        padding: '8px 12px',
        background: '#ffffff',
        borderRadius: 12,
        border: '1px solid var(--ar-border, #e2e8f0)',
        boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
      }}
    >
      {/* 3 Nav Tabs */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          background: '#f1f5f9',
          padding: 4,
          borderRadius: 10,
          flexWrap: 'wrap',
        }}
      >
        {/* Tab 1: By Company / Supplier */}
        <NavLink
          to="/ar/stock/suppliers"
          style={({ isActive }) => ({
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            padding: '9px 14px',
            minHeight: 42,
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 700,
            textDecoration: 'none',
            transition: 'all 0.16s ease',
            background: isActive ? 'var(--ar-green, #99C229)' : 'transparent',
            color: isActive ? '#ffffff' : '#475569',
            boxShadow: isActive ? '0 2px 4px rgba(153, 194, 41, 0.3)' : 'none',
          })}
        >
          <Building2 size={16} />
          <span>By Company / Supplier {supplierCount !== undefined ? `(${supplierCount})` : '(8)'}</span>
        </NavLink>

        {/* Tab 2: Shop Floor Bottle Locator */}
        <NavLink
          to="/ar/stock/locator"
          style={({ isActive }) => ({
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            padding: '9px 14px',
            minHeight: 42,
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 700,
            textDecoration: 'none',
            transition: 'all 0.16s ease',
            background: isActive ? 'var(--ar-green, #99C229)' : 'transparent',
            color: isActive ? '#ffffff' : '#475569',
            boxShadow: isActive ? '0 2px 4px rgba(153, 194, 41, 0.3)' : 'none',
          })}
        >
          <Compass size={16} />
          <span>Shop Floor Bottle Locator {productCount !== undefined ? `(${productCount})` : '(286)'}</span>
        </NavLink>

        {/* Tab 3: Add / Edit Product Address */}
        <NavLink
          to="/ar/stock/address"
          style={({ isActive }) => ({
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            padding: '9px 14px',
            minHeight: 42,
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 700,
            textDecoration: 'none',
            transition: 'all 0.16s ease',
            background: isActive ? 'var(--ar-green, #99C229)' : 'transparent',
            color: isActive ? '#ffffff' : '#475569',
            boxShadow: isActive ? '0 2px 4px rgba(153, 194, 41, 0.3)' : 'none',
          })}
        >
          <MapPinPlus size={16} />
          <span>Add / Edit Product Address</span>
        </NavLink>
      </div>

      {/* Barcode Camera Scanner Trigger Button */}
      {onOpenScanner && (
        <button
          type="button"
          onClick={onOpenScanner}
          className="ar-btn-primary"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 16px',
            fontSize: 13,
            fontWeight: 700,
            borderRadius: 9,
            cursor: 'pointer',
            background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
            border: '1px solid #334155',
            color: '#f8fafc',
            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.25)',
          }}
          title="Open Mobile or Webcam Barcode Scanner"
        >
          <ScanBarcode size={17} style={{ color: 'var(--ar-green, #99C229)' }} />
          <span>Scan Bottle Barcode</span>
        </button>
      )}
    </div>
  );
}
