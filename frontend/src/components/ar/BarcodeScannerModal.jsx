import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  X,
  ScanBarcode,
  Camera,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Package,
  Sparkles,
  ArrowRight,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

// Plays a gentle high-tech confirmation beep via Web Audio API synth
function playScanBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime); // A5 note
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  } catch {
    // AudioContext blocked or not supported - silently ignore
  }
}

export default function BarcodeScannerModal({
  isOpen,
  onClose,
  products = [],
  onSelectProduct,
}) {
  const navigate = useNavigate();
  const [scannedCode, setScannedCode] = useState('');
  const [matchedProduct, setMatchedProduct] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualInput, setManualInput] = useState('');
  const html5QrCodeRef = useRef(null);
  const scannerContainerId = 'motiwala-barcode-reader';

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setScannedCode('');
      setMatchedProduct(null);
      setCameraError('');
      setManualInput('');
    } else {
      // Delay slightly to ensure DOM element is mounted
      const timer = setTimeout(() => {
        startCamera();
      }, 350);
      return () => clearTimeout(timer);
    }
    return () => {
      stopCamera();
    };
  }, [isOpen]);

  const findProductByCode = (code) => {
    if (!code) return null;
    const clean = code.trim().toLowerCase();
    return products.find((p) => {
      const pCode = (p.supplierCode || p.code || p.sku || '').toLowerCase();
      const pSlug = (p.slug || p.id || '').toLowerCase();
      const pName = (p.name || '').toLowerCase();
      return (
        pCode === clean ||
        pCode.replace(/[^a-z0-9]/g, '') === clean.replace(/[^a-z0-9]/g, '') ||
        clean.includes(pCode) ||
        pSlug === clean ||
        pName === clean
      );
    });
  };

  const handleSuccessfulScan = (decodedText) => {
    if (!decodedText) return;
    setScannedCode(decodedText);
    playScanBeep();

    const product = findProductByCode(decodedText);
    if (product) {
      setMatchedProduct(product);
      if (onSelectProduct) onSelectProduct(product);
    } else {
      setMatchedProduct(null);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    try {
      const container = document.getElementById(scannerContainerId);
      if (!container) return;

      if (!html5QrCodeRef.current) {
        html5QrCodeRef.current = new Html5Qrcode(scannerContainerId);
      }

      const qrCode = html5QrCodeRef.current;
      if (qrCode.isScanning) {
        return;
      }

      const config = {
        fps: 15,
        qrbox: { width: 260, height: 160 },
        aspectRatio: 1.333,
      };

      await qrCode.start(
        { facingMode: 'environment' }, // Default to back camera on mobile phones
        config,
        (decodedText) => {
          handleSuccessfulScan(decodedText);
        },
        () => {
          // Scanner frame error (no barcode in frame yet) - silent
        }
      );
      setCameraActive(true);
    } catch (err) {
      console.warn('Camera start error:', err);
      setCameraActive(false);
      setCameraError(
        'Camera permission was denied or no rear camera was detected. You can use manual code input or test buttons below.'
      );
    }
  };

  const stopCamera = async () => {
    if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
      try {
        await html5QrCodeRef.current.stop();
        html5QrCodeRef.current.clear();
      } catch (err) {
        console.warn('Error stopping camera:', err);
      }
    }
    setCameraActive(false);
  };

  const handleManualSearch = (e) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    handleSuccessfulScan(manualInput.trim());
  };

  if (!isOpen) return null;

  return (
    <div className="ar-modal-backdrop" onClick={onClose}>
      <div
        className="ar-modal-card"
        style={{
          maxWidth: '580px',
          width: '95%',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 16,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="ar-modal-header"
          style={{
            background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
            color: '#ffffff',
            padding: '1.15rem 1.4rem',
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ScanBarcode size={22} style={{ color: 'var(--ar-green, #99C229)' }} />
            <div>
              <h3 style={{ margin: 0, fontSize: 17, color: '#ffffff' }}>
                Shop Floor Bottle & Barcode Scanner
              </h3>
              <p style={{ margin: 0, fontSize: 11.5, color: '#94a3b8' }}>
                Point camera at barcode or enter code to instantly reveal shop location
              </p>
            </div>
          </div>
          <button
            type="button"
            className="ar-icon-action"
            onClick={onClose}
            aria-label="Close"
            style={{ color: '#cbd5e1' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="ar-modal-body" style={{ padding: '1.25rem', overflowY: 'auto' }}>
          {/* CAMERA VIEWFINDER CONTAINER */}
          {!matchedProduct && (
            <div style={{ marginBottom: '1.25rem' }}>
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  background: '#090d16',
                  borderRadius: 12,
                  overflow: 'hidden',
                  border: '2px solid rgba(153, 194, 41, 0.4)',
                  minHeight: '220px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {/* HTML5 QR / Barcode Scanner target */}
                <div
                  id={scannerContainerId}
                  style={{
                    width: '100%',
                    maxWidth: '100%',
                    borderRadius: 12,
                    overflow: 'hidden',
                  }}
                />

                {/* Status Overlay */}
                {!cameraActive && (
                  <div style={{ padding: '24px 16px', textAlign: 'center', color: '#cbd5e1' }}>
                    <Camera size={36} style={{ color: '#64748b', margin: '0 auto 8px', display: 'block' }} />
                    <span style={{ fontSize: 13, fontWeight: 600, display: 'block' }}>
                      Initializing Mobile Camera Viewfinder...
                    </span>
                    {cameraError && (
                      <p style={{ color: '#fca5a5', fontSize: 12, maxWidth: 360, margin: '8px auto 0' }}>
                        {cameraError}
                      </p>
                    )}
                    <button
                      type="button"
                      className="ar-btn-secondary"
                      onClick={startCamera}
                      style={{ marginTop: 12, fontSize: 12, padding: '5px 12px' }}
                    >
                      <RefreshCw size={13} /> Retry Camera
                    </button>
                  </div>
                )}
              </div>

              {cameraActive && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    marginTop: 8,
                    fontSize: 12,
                    color: '#16a34a',
                    fontWeight: 700,
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: '#16a34a',
                      display: 'inline-block',
                      animation: 'pulse 1.5s infinite',
                    }}
                  />
                  <span>Live Camera Active · Hold bottle barcode in center frame</span>
                </div>
              )}
            </div>
          )}

          {/* SUCCESSFUL MATCH PRODUCT DOSSIER */}
          {matchedProduct && (
            <div
              style={{
                background: 'linear-gradient(135deg, #ffffff 0%, #f7fee7 100%)',
                border: '2px solid var(--ar-green, #99C229)',
                borderRadius: 14,
                padding: '1.25rem',
                marginBottom: '1rem',
                boxShadow: '0 4px 14px rgba(153, 194, 41, 0.2)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 10,
                  color: '#2d4b06',
                }}
              >
                <CheckCircle2 size={20} style={{ color: '#16a34a' }} />
                <strong style={{ fontSize: 14, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Product Found & Location Verified
                </strong>
                <span
                  style={{
                    marginLeft: 'auto',
                    fontSize: 11,
                    background: '#dcfce7',
                    color: '#166534',
                    padding: '2px 8px',
                    borderRadius: 999,
                    fontWeight: 800,
                  }}
                >
                  Code: {scannedCode}
                </span>
              </div>

              {/* Product Info Row */}
              <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 14 }}>
                <img
                  src={matchedProduct.image || '/images/notes/oud.jpg'}
                  alt={matchedProduct.name}
                  style={{ width: 68, height: 68, borderRadius: 10, objectFit: 'cover', border: '1px solid #cbd5e1' }}
                  onError={(e) => {
                    e.currentTarget.src = '/images/notes/oud.jpg';
                  }}
                />
                <div style={{ flex: 1 }}>
                  <h4 style={{ margin: '0 0 3px', fontSize: 18, color: '#0f172a' }}>
                    {matchedProduct.name}
                  </h4>
                  <div style={{ fontSize: 12.5, color: '#475569' }}>
                    Supplier: <strong>{matchedProduct.supplierName}</strong> · Type:{' '}
                    <strong>{matchedProduct.type || 'Attar'}</strong>
                  </div>
                  {matchedProduct.inspiration && (
                    <div style={{ marginTop: 4 }}>
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          color: '#92400e',
                          background: '#fef3c7',
                          padding: '2px 7px',
                          borderRadius: 4,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Sparkles size={11} />
                        <span>Inspired by: {matchedProduct.inspiration}</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* 4-Tier Exact Physical Address Coordinates Highlight */}
              <div
                style={{
                  background: '#ffffff',
                  border: '1.5px solid var(--ar-green, #99C229)',
                  borderRadius: 10,
                  padding: '12px 14px',
                  marginBottom: 14,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <MapPin size={15} style={{ color: 'var(--ar-green)' }} />
                  <strong style={{ fontSize: 12.5, color: '#2d4b06', textTransform: 'uppercase' }}>
                    Exact Physical Shop Address:
                  </strong>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: 8,
                    textAlign: 'center',
                  }}
                >
                  <div style={{ background: '#f8fafc', padding: '8px 4px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                    <small style={{ fontSize: 10.5, color: '#64748b', display: 'block' }}>ZONE</small>
                    <strong style={{ fontSize: 12, color: '#0f172a' }}>
                      {matchedProduct.zone ? matchedProduct.zone.split(' ')[0] : 'Showroom'}
                    </strong>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '8px 4px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                    <small style={{ fontSize: 10.5, color: '#64748b', display: 'block' }}>RACK NO</small>
                    <strong style={{ fontSize: 13, color: '#0f172a' }}>
                      {matchedProduct.rackNo || 'Rack 01'}
                    </strong>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '8px 4px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                    <small style={{ fontSize: 10.5, color: '#64748b', display: 'block' }}>SHELF NO</small>
                    <strong style={{ fontSize: 13, color: '#0f172a' }}>
                      {matchedProduct.shelfNo || 'Shelf 01'}
                    </strong>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '8px 4px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                    <small style={{ fontSize: 10.5, color: '#64748b', display: 'block' }}>BOX / TRAY</small>
                    <strong style={{ fontSize: 13, color: 'var(--ar-green-dark, #2d4b06)' }}>
                      {matchedProduct.boxNo || 'Box 01'}
                    </strong>
                  </div>
                </div>

                {matchedProduct.addressNotes && (
                  <div style={{ marginTop: 8, fontSize: 12, color: '#475569', fontStyle: 'italic' }}>
                    📍 Note: {matchedProduct.addressNotes}
                  </div>
                )}
              </div>

              {/* Stock Pieces Summary (NO PRICES) */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: '#f8fafc',
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px solid #e2e8f0',
                  marginBottom: 14,
                }}
              >
                <span style={{ fontSize: 12.5, color: '#475569', fontWeight: 600 }}>
                  Stock Count in Shop Floor:
                </span>
                <strong style={{ fontSize: 14, color: '#0f172a' }}>
                  {matchedProduct.pieces ?? matchedProduct.stock ?? 20} Bottles Available
                </strong>
              </div>

              {/* Actions for matched product */}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="ar-btn-primary"
                  onClick={() => {
                    onClose();
                    navigate(`/ar/stock/address?product=${matchedProduct.slug || matchedProduct.id}`);
                  }}
                  style={{ flex: 1, justifyContent: 'center', fontSize: 12.5 }}
                >
                  <span>Edit Shop Address</span>
                  <ArrowRight size={14} />
                </button>
                <button
                  type="button"
                  className="ar-btn-secondary"
                  onClick={() => {
                    setMatchedProduct(null);
                    setScannedCode('');
                    startCamera();
                  }}
                  style={{ fontSize: 12.5 }}
                >
                  <RefreshCw size={13} />
                  <span>Scan Another Bottle</span>
                </button>
              </div>
            </div>
          )}

          {/* NOT FOUND ALERT */}
          {scannedCode && !matchedProduct && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: 10,
                padding: '12px 14px',
                marginBottom: '1rem',
                color: '#991b1b',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                <AlertCircle size={16} />
                <span>Barcode "{scannedCode}" Not Found in System</span>
              </div>
              <p style={{ margin: '4px 0 8px', fontSize: 12, color: '#b91c1c' }}>
                No registered fragrance formulation matches this code. You can assign this code to a product in "Add / Edit Product Address".
              </p>
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => {
                  setScannedCode('');
                  startCamera();
                }}
                style={{ fontSize: 12, padding: '4px 10px' }}
              >
                Scan Again
              </button>
            </div>
          )}

          {/* MANUAL / SCANNER GUN INPUT FALLBACK */}
          <form
            onSubmit={handleManualSearch}
            style={{
              background: '#f8fafc',
              padding: '12px 14px',
              borderRadius: 10,
              border: '1px solid #e2e8f0',
              marginTop: '0.5rem',
            }}
          >
            <label
              style={{
                display: 'block',
                fontSize: 12,
                fontWeight: 700,
                color: '#334155',
                marginBottom: 6,
              }}
            >
              ⌨️ Or Enter Barcode / Code Manually (or use USB Gun):
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                className="ar-input"
                style={{ height: '38px', fontSize: '13px' }}
                placeholder="e.g. GIV-OUD-901, FIR-RSM-202, or MP-..."
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
              />
              <button
                type="submit"
                className="ar-btn-primary"
                style={{ height: '38px', padding: '0 16px', fontSize: '13px', whiteSpace: 'nowrap' }}
              >
                Lookup
              </button>
            </div>
          </form>

          {/* QUICK DEMO SIMULATION SHORTCUTS */}
          <div style={{ marginTop: '1rem' }}>
            <small style={{ color: '#64748b', fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 6 }}>
              QUICK TEST SIMULATION BARCODES (Click to test without camera):
            </small>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => handleSuccessfulScan('GIV-OUD-901')}
                style={{ fontSize: 11, padding: '4px 8px' }}
              >
                GIV-OUD-901 (Oud Royale)
              </button>
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => handleSuccessfulScan('FIR-RSM-202')}
                style={{ fontSize: 11, padding: '4px 8px' }}
              >
                FIR-RSM-202 (Rose Musk)
              </button>
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => handleSuccessfulScan('IFF-SMK-303')}
                style={{ fontSize: 11, padding: '4px 8px' }}
              >
                IFF-SMK-303 (Smoky Amber)
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="ar-modal-footer" style={{ padding: '0.85rem 1.25rem' }}>
          <button type="button" className="ar-btn-secondary" onClick={onClose} style={{ fontSize: 12.5 }}>
            Close Scanner
          </button>
        </div>
      </div>
    </div>
  );
}
