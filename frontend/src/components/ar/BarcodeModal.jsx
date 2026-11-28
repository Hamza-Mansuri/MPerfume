import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { X, Printer, Download, MapPin, Package, Sparkles } from 'lucide-react';

export default function BarcodeModal({ product, onClose }) {
  const svgRef = useRef(null);

  if (!product) return null;

  const barcodeValue = (
    product.supplierCode ||
    product.code ||
    product.sku ||
    `MP-${(product.name || 'FRG').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}-${product.rackNo ? product.rackNo.replace(/\D/g, '') : '01'}`
  ).trim();

  useEffect(() => {
    if (svgRef.current && barcodeValue) {
      try {
        JsBarcode(svgRef.current, barcodeValue, {
          format: 'CODE128',
          lineColor: '#0f172a',
          width: 2,
          height: 54,
          displayValue: true,
          font: 'monospace',
          fontSize: 14,
          fontOptions: 'bold',
          margin: 10,
          background: '#ffffff',
        });
      } catch (err) {
        console.error('Failed to generate barcode', err);
      }
    }
  }, [barcodeValue]);

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=520,height=420');
    if (!printWindow) return;

    const svgHtml = svgRef.current ? svgRef.current.outerHTML : '';
    const content = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Motiwala Product Label - ${product.name}</title>
          <style>
            @page { size: auto; margin: 6mm; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              margin: 0;
              padding: 10px;
              display: flex;
              justify-content: center;
              align-items: center;
              background: #fff;
            }
            .label-card {
              width: 320px;
              border: 1.5px solid #000;
              border-radius: 8px;
              padding: 12px;
              text-align: center;
              background: #fff;
            }
            .brand-name {
              font-size: 11px;
              font-weight: 800;
              letter-spacing: 1px;
              color: #475569;
              text-transform: uppercase;
              margin-bottom: 3px;
            }
            .prod-title {
              font-size: 16px;
              font-weight: 800;
              color: #0f172a;
              margin: 2px 0;
            }
            .insp-tag {
              display: inline-block;
              font-size: 11px;
              font-weight: 600;
              color: #92400e;
              background: #fef3c7;
              padding: 2px 6px;
              border-radius: 4px;
              margin: 3px 0 6px;
            }
            .coords-box {
              background: #f1f5f9;
              border: 1px dashed #64748b;
              border-radius: 6px;
              padding: 6px;
              margin: 6px 0;
              font-size: 12.5px;
              font-weight: 800;
              color: #1e293b;
            }
            .barcode-wrap svg {
              max-width: 100%;
              height: auto;
            }
          </style>
        </head>
        <body>
          <div class="label-card">
            <div class="brand-name">Motiwala Atelier & Showroom</div>
            <div class="prod-title">${product.name}</div>
            ${product.inspiration ? `<div class="insp-tag">✨ ${product.inspiration}</div>` : ''}
            <div class="coords-box">
              📍 ${product.zone || 'Showroom'} · ${product.rackNo || 'Rack 01'} · ${product.shelfNo || 'Shelf 01'} · ${product.boxNo || 'Box 01'}
            </div>
            <div class="barcode-wrap">
              ${svgHtml}
            </div>
            <div style="font-size: 10px; color: #64748b; margin-top: 4px;">
              Formulation Code: ${barcodeValue} · Supplier: ${product.supplierName || 'Motiwala Atelier'}
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            };
          </script>
        </body>
      </html>
    `;
    printWindow.document.write(content);
    printWindow.document.close();
  };

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const svgData = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Barcode-${barcodeValue}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="ar-modal-backdrop" onClick={onClose}>
      <div
        className="ar-modal-card"
        style={{ maxWidth: '480px', textAlign: 'center' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="ar-modal-header" style={{ padding: '1rem 1.25rem' }}>
          <h3 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Package size={18} style={{ color: 'var(--ar-green)' }} />
            <span>Product Shelf & Bottle Barcode</span>
          </h3>
          <button type="button" className="ar-icon-action" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="ar-modal-body" style={{ padding: '1.25rem' }}>
          {/* Product Header */}
          <h4 style={{ margin: '0 0 4px', fontSize: 18, color: '#0f172a' }}>{product.name}</h4>
          <span style={{ fontSize: 12, color: '#64748b' }}>
            Supplier: <strong>{product.supplierName || 'Motiwala'}</strong> · Type:{' '}
            <strong>{product.type || 'Attar'}</strong>
          </span>

          {product.inspiration && (
            <div style={{ marginTop: 6 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#92400e',
                  background: '#fef3c7',
                  padding: '3px 8px',
                  borderRadius: 6,
                  border: '1px solid #fde68a',
                }}
              >
                <Sparkles size={12} />
                <span>Inspired by: {product.inspiration}</span>
              </span>
            </div>
          )}

          {/* 4-Tier Physical Address coordinates box */}
          <div
            style={{
              background: 'linear-gradient(135deg, rgba(153, 194, 41, 0.15) 0%, rgba(153, 194, 41, 0.05) 100%)',
              border: '1.5px solid var(--ar-green, #99C229)',
              borderRadius: 10,
              padding: '10px 14px',
              margin: '14px 0',
              textAlign: 'left',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <MapPin size={14} style={{ color: 'var(--ar-green)' }} />
              <strong style={{ fontSize: 12, textTransform: 'uppercase', color: '#2d4b06' }}>
                Physical Shop Floor Coordinates:
              </strong>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: 6,
                textAlign: 'center',
              }}
            >
              <div style={{ background: '#fff', padding: '6px 4px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                <small style={{ display: 'block', fontSize: 10, color: '#64748b' }}>ZONE</small>
                <strong style={{ fontSize: 11.5, color: '#0f172a' }}>
                  {product.zone ? product.zone.split(' ')[0] : 'Showroom'}
                </strong>
              </div>
              <div style={{ background: '#fff', padding: '6px 4px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                <small style={{ display: 'block', fontSize: 10, color: '#64748b' }}>RACK</small>
                <strong style={{ fontSize: 12, color: '#0f172a' }}>{product.rackNo || 'Rack 01'}</strong>
              </div>
              <div style={{ background: '#fff', padding: '6px 4px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                <small style={{ display: 'block', fontSize: 10, color: '#64748b' }}>SHELF</small>
                <strong style={{ fontSize: 12, color: '#0f172a' }}>{product.shelfNo || 'Shelf 01'}</strong>
              </div>
              <div style={{ background: '#fff', padding: '6px 4px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                <small style={{ display: 'block', fontSize: 10, color: '#64748b' }}>BOX / TRAY</small>
                <strong style={{ fontSize: 12, color: 'var(--ar-green-dark, #2d4b06)' }}>
                  {product.boxNo || 'Box 01'}
                </strong>
              </div>
            </div>
          </div>

          {/* Barcode Render Canvas */}
          <div
            style={{
              background: '#ffffff',
              padding: '12px 10px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              display: 'flex',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            <svg ref={svgRef} style={{ maxWidth: '100%', height: 'auto' }} />
          </div>

          <div style={{ marginTop: 10, fontSize: 12, color: '#64748b' }}>
            Bottles in Shop: <strong>{product.pieces ?? product.stock ?? 20} Pieces</strong>
          </div>
        </div>

        {/* Modal Footer with Actions */}
        <div
          className="ar-modal-footer"
          style={{ justifyContent: 'space-between', padding: '0.9rem 1.25rem' }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="ar-btn-primary"
              onClick={handlePrint}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}
            >
              <Printer size={14} />
              <span>Print Sticker Label</span>
            </button>
            <button
              type="button"
              className="ar-btn-secondary"
              onClick={handleDownloadSvg}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}
            >
              <Download size={14} />
              <span>SVG</span>
            </button>
          </div>
          <button type="button" className="ar-btn-secondary" onClick={onClose} style={{ fontSize: 12.5 }}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
