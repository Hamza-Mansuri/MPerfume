import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Search,
  Plus,
  Trash2,
  Calendar,
  Clock,
  Thermometer,
  CloudSun,
  Wind,
  Home,
  CheckCircle2,
  AlertCircle,
  FlaskConical,
  Building2,
  MapPin,
  Sparkles,
  Layers,
} from 'lucide-react';
import {
  getCnoSamples,
  getTrialStockFormulations,
  createTrial,
  getOutdoorTrialWeather,
} from '../../lib/api.js';
import { parseCelsiusTemperature } from '../../utils/trialTemperatureEstimate.js';
import AiTemperatureEstimateBox from './AiTemperatureEstimateBox.jsx';

const POSITIONS = [
  { id: 'LEFT_ARM_UPPER', label: 'LEFT ARM — UPPER', arm: 'Left', part: 'Upper Arm' },
  { id: 'LEFT_ARM_LOWER', label: 'LEFT ARM — LOWER', arm: 'Left', part: 'Lower Arm / Wrist' },
  { id: 'RIGHT_ARM_UPPER', label: 'RIGHT ARM — UPPER', arm: 'Right', part: 'Upper Arm' },
  { id: 'RIGHT_ARM_LOWER', label: 'RIGHT ARM — LOWER', arm: 'Right', part: 'Lower Arm / Wrist' },
];

function time12To24(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return '12:00';
  const clean = timeStr.trim().toUpperCase();
  const m12 = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/);
  if (m12) {
    let hours = parseInt(m12[1], 10);
    const minutes = m12[2];
    const modifier = m12[3];
    if (modifier === 'PM' && hours < 12) hours += 12;
    if (modifier === 'AM' && hours === 12) hours = 0;
    return `${String(hours).padStart(2, '0')}:${minutes}`;
  }
  const m24 = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) {
    return `${String(parseInt(m24[1], 10)).padStart(2, '0')}:${m24[2]}`;
  }
  return '12:00';
}

export default function NewTrialModal({ onClose, onTrialCreated }) {
  // Stock formulations state for search selection (child formulation granularity)
  const [stockSamples, setStockSamples] = useState([]);
  const [loadingSamples, setLoadingSamples] = useState(true);
  const [sampleSearchQuery, setSampleSearchQuery] = useState('');

  // Outdoor live weather state
  const [outdoorWeather, setOutdoorWeather] = useState({
    temperature: '31°C',
    source: 'Open-Meteo API',
    fetchedAt: new Date().toISOString(),
  });

  // Active testing slots (1 to 4 positions)
  // Each slot: { position, selectedSample, appliedDate, appliedTime, environment, temperature, temperatureSource, startTime, observation }
  const now = new Date();
  const defaultDateStr = now.toISOString().slice(0, 10);
  const defaultTimeStr = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const [activeSlots, setActiveSlots] = useState([
    {
      position: 'LEFT_ARM_UPPER',
      selectedSample: null,
      appliedDate: defaultDateStr,
      appliedTime: defaultTimeStr,
      environment: 'NORMAL_ROOM',
      temperature: '28°C',
      temperatureSource: 'Manual Entry',
      startTime: defaultTimeStr,
      observation: 'Initial application on skin',
    },
  ]);

  // Which slot is currently choosing a stock sample
  const [activePickerSlotIdx, setActivePickerSlotIdx] = useState(0);
  const [isPickingSample, setIsPickingSample] = useState(false);

  // Overall trial state
  const [trialTitle, setTrialTitle] = useState('');
  const [evaluator, setEvaluatedBy] = useState('Hamza Mansuri');
  const [thresholdHours, setThresholdHours] = useState(6);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Load individual stock formulations on mount
  useEffect(() => {
    async function loadStock() {
      try {
        setLoadingSamples(true);
        const res = await getTrialStockFormulations();
        if (res && res.formulations && Array.isArray(res.formulations)) {
          setStockSamples(res.formulations);
        } else {
          // Fallback: expand CNO samples client-side
          const fallbackRes = await getCnoSamples({ limit: 100 });
          const rawSamples = fallbackRes.samples || [];
          const expanded = [];
          rawSamples.forEach((sample) => {
            if (Array.isArray(sample.items) && sample.items.length > 0) {
              sample.items.forEach((it, idx) => {
                expanded.push({
                  formulationId: it.stageId || `${sample._id}_${it.serialNo || sample.serialNo}_${it.code || idx}`,
                  cnoSampleId: sample._id,
                  serialNo: it.serialNo || sample.serialNo,
                  parentBatchSerial: sample.serialNo,
                  parentBatchId: sample.batchId || '',
                  stageId: it.stageId || '',
                  supplierName: it.supplierName || sample.supplierName,
                  code: it.code || '',
                  inspiration: it.inspiration || it.usedInProduct || sample.inspiration || '',
                  usedInProduct: it.usedInProduct || sample.usedInProduct || '',
                  packageCount: it.packageCount || 1,
                  sampleQuantity: it.sampleQuantity !== undefined ? it.sampleQuantity : (sample.sampleQuantity || 0),
                  quantityUnit: it.quantityUnit || sample.quantityUnit || 'ml',
                  price: it.price || 0,
                  profile: it.profile || sample.profile || '',
                  topNotes: it.topNotes || sample.topNotes || [],
                  heartNotes: it.heartNotes || sample.heartNotes || [],
                  baseNotes: it.baseNotes || sample.baseNotes || [],
                  accords: it.accords || sample.accords || [],
                  location: it.location || sample.location || {},
                  warehouseLocation: it.location?.formatted || sample.location?.formatted || '',
                  expiryDate: it.expiryDate || sample.expiryDate || null,
                });
              });
            } else {
              expanded.push({
                formulationId: `${sample._id}_${sample.serialNo}`,
                cnoSampleId: sample._id,
                serialNo: sample.serialNo,
                parentBatchSerial: sample.serialNo,
                parentBatchId: sample.batchId || '',
                stageId: '',
                supplierName: sample.supplierName,
                code: sample.code || '',
                inspiration: sample.inspiration || sample.usedInProduct || '',
                usedInProduct: sample.usedInProduct || '',
                packageCount: sample.packageCount || 1,
                sampleQuantity: sample.sampleQuantity || 0,
                quantityUnit: sample.quantityUnit || 'ml',
                price: sample.price || 0,
                profile: sample.profile || '',
                topNotes: sample.topNotes || [],
                heartNotes: sample.heartNotes || [],
                baseNotes: sample.baseNotes || [],
                accords: sample.accords || [],
                location: sample.location || {},
                warehouseLocation: sample.location?.formatted || '',
                expiryDate: sample.expiryDate || null,
              });
            }
          });
          setStockSamples(expanded);
        }
      } catch (err) {
        console.error('Failed to load stock formulations for trial:', err);
      } finally {
        setLoadingSamples(false);
      }
    }
    loadStock();
  }, []);

  // Fetch outdoor weather on mount
  useEffect(() => {
    async function fetchWeather() {
      try {
        const w = await getOutdoorTrialWeather();
        if (w && w.temperature) {
          setOutdoorWeather(w);
        }
      } catch (err) {
        console.warn('Weather lookup fallback:', err);
      }
    }
    fetchWeather();
  }, []);

  // Filtered formulations for selector (searches child code, inspiration, supplier, serial, profile, notes)
  const filteredStock = useMemo(() => {
    if (!sampleSearchQuery.trim()) return stockSamples;
    const q = sampleSearchQuery.toLowerCase().trim();
    return stockSamples.filter((s) => {
      const matchSerial = (s.serialNo || '').toLowerCase().includes(q);
      const matchParent = (s.parentBatchSerial || '').toLowerCase().includes(q);
      const matchSupplier = (s.supplierName || '').toLowerCase().includes(q);
      const matchCode = (String(s.code || '')).toLowerCase().includes(q);
      const matchInspiration = (s.inspiration || '').toLowerCase().includes(q);
      const matchProduct = (s.usedInProduct || '').toLowerCase().includes(q);
      const matchProfile = (s.profile || '').toLowerCase().includes(q);
      const matchNotes = [
        ...(s.topNotes || []),
        ...(s.heartNotes || []),
        ...(s.baseNotes || []),
        ...(s.accords || []),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
      return (
        matchSerial ||
        matchParent ||
        matchSupplier ||
        matchCode ||
        matchInspiration ||
        matchProduct ||
        matchProfile ||
        matchNotes
      );
    });
  }, [stockSamples, sampleSearchQuery]);

  // Helper: check if a formulation is already assigned to another slot in this trial session
  const getAssignedSlotInfo = (formulation) => {
    const matchIdx = activeSlots.findIndex((slot, idx) => {
      if (idx === activePickerSlotIdx || !slot.selectedSample) return false;
      const sel = slot.selectedSample;
      if (formulation.formulationId && sel.formulationId && formulation.formulationId === sel.formulationId) {
        return true;
      }
      if (formulation.serialNo && sel.serialNo && formulation.serialNo === sel.serialNo) {
        if (formulation.code || sel.code) {
          return String(formulation.code).trim() === String(sel.code).trim();
        }
        return true;
      }
      return false;
    });

    if (matchIdx >= 0) {
      const posMeta = POSITIONS.find((p) => p.id === activeSlots[matchIdx].position);
      return {
        slotIndex: matchIdx,
        label: posMeta?.label || `Slot #${matchIdx + 1}`,
      };
    }
    return null;
  };

  // Add position slot (up to 4)
  const handleAddSlot = (posId) => {
    if (activeSlots.length >= 4) return;
    if (activeSlots.some((s) => s.position === posId)) return;

    const nextSlot = {
      position: posId,
      selectedSample: null,
      appliedDate: defaultDateStr,
      appliedTime: defaultTimeStr,
      environment: 'NORMAL_ROOM',
      temperature: '28°C',
      temperatureSource: 'Manual Entry',
      startTime: defaultTimeStr,
      observation: '',
    };
    setActiveSlots((prev) => [...prev, nextSlot]);
    setActivePickerSlotIdx(activeSlots.length);
    setIsPickingSample(true);
  };

  // Remove slot
  const handleRemoveSlot = (idx) => {
    if (activeSlots.length <= 1) return;
    setActiveSlots((prev) => prev.filter((_, i) => i !== idx));
  };

  // Update slot field
  const updateSlot = (idx, field, value) => {
    setActiveSlots((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: value };

      // Auto temperature setting if environment switches
      if (field === 'environment') {
        if (value === 'OUTDOOR') {
          copy[idx].temperature = outdoorWeather.temperature || '31°C';
          copy[idx].temperatureSource = 'Open-Meteo API';
        } else if (value === 'AC') {
          copy[idx].temperature = '23°C';
          copy[idx].temperatureSource = 'Manual Entry';
        } else {
          copy[idx].temperature = '28°C';
          copy[idx].temperatureSource = 'Manual Entry';
        }
      }
      return copy;
    });
  };

  // Select sample for current slot
  const handleSelectSample = (sample) => {
    updateSlot(activePickerSlotIdx, 'selectedSample', sample);
    setIsPickingSample(false);
  };

  // Submit trial session
  const handleSubmitTrial = async () => {
    setErrorMsg('');

    // Validation: each slot must have a selected sample and valid temperature
    for (let i = 0; i < activeSlots.length; i++) {
      const slot = activeSlots[i];
      if (!slot.selectedSample) {
        const posInfo = POSITIONS.find((p) => p.id === slot.position);
        setErrorMsg(`Please select a stock sample for ${posInfo?.label || `Slot #${i + 1}`}.`);
        return;
      }
      const tempCheck = parseCelsiusTemperature(slot.temperature);
      if (!tempCheck.valid) {
        const posInfo = POSITIONS.find((p) => p.id === slot.position);
        setErrorMsg(`${posInfo?.label || `Slot #${i + 1}`}: ${tempCheck.message}`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        title: trialTitle.trim() || undefined,
        evaluator: evaluator.trim() || 'Hamza Mansuri',
        rejectionRuleThresholdHours: Number(thresholdHours) || 6,
        applications: activeSlots.map((slot) => {
          // Construct initial applied timestamp in Asia/Kolkata (+05:30)
          const appliedDate = slot.appliedDate || new Date().toISOString().slice(0, 10);
          const appliedTime = slot.appliedTime || '12:00 PM';
          const t24 = time12To24(appliedTime);
          const iso = `${appliedDate}T${t24}:00+05:30`;
          let appliedAt = new Date(iso);
          if (isNaN(appliedAt.getTime())) {
            appliedAt = new Date();
          }

          const sel = slot.selectedSample;
          return {
            position: slot.position,
            cnoSampleId: sel.cnoSampleId || sel._id || sel.id,
            cnoSerial: sel.serialNo,
            code: sel.code,
            supplierName: sel.supplierName,
            inspiration: sel.inspiration,
            usedInProduct: sel.usedInProduct,
            parentBatchSerial: sel.parentBatchSerial,
            parentBatchId: sel.parentBatchId,
            stageId: sel.stageId,
            profile: sel.profile,
            topNotes: sel.topNotes,
            heartNotes: sel.heartNotes,
            baseNotes: sel.baseNotes,
            accords: sel.accords,
            sampleQuantity: sel.sampleQuantity,
            quantityUnit: sel.quantityUnit,
            price: sel.price,
            warehouseLocation: sel.warehouseLocation,
            appliedAt,
            appliedDate: slot.appliedDate,
            appliedTime: slot.appliedTime,
            environments: [
              {
                type: slot.environment,
                temperature: parseCelsiusTemperature(slot.temperature).normalized || slot.temperature,
                temperatureSource: slot.temperatureSource,
                startTime: slot.startTime,
                endTime: '',
                durationMinutes: 0,
                observation: slot.observation,
              },
            ],
          };
        }),
      };

      const result = await createTrial(payload);
      setSubmitting(false);
      if (onTrialCreated) {
        onTrialCreated(result.trial);
      }
      onClose();
    } catch (err) {
      console.error('Create trial failed:', err);
      setSubmitting(false);
      setErrorMsg(err.message || 'Failed to start trial session.');
    }
  };

  return (
    <div className="ar-modal-backdrop" onClick={onClose}>
      <div
        className="ar-modal ar-modal-sheet"
        style={{
          width: '92vw',
          maxWidth: 1350,
          height: '90dvh',
          maxHeight: '90dvh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
          borderRadius: 14,
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          boxShadow: '0 20px 48px -10px rgba(15, 23, 42, 0.15)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '1.25rem 1.75rem',
            background: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 9,
                background: 'rgba(153, 194, 41, 0.12)',
                border: '1px solid rgba(153, 194, 41, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--ar-green-dark, #2d4b06)',
              }}
            >
              <FlaskConical size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 16.5, color: '#0f172a', fontWeight: 800 }}>
                Start New Fragrance Trial & Testing Session
              </h3>
              <small style={{ color: '#64748b', fontSize: 12 }}>
                Configure up to 4 body application spots · Environmental condition & longevity tracking
              </small>
            </div>
          </div>
          <button
            type="button"
            className="ar-icon-action"
            style={{ color: '#64748b', background: '#f8fafc', border: '1px solid #e2e8f0' }}
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div
          style={{
            padding: '1.5rem 1.75rem',
            overflowY: 'auto',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: '1.25rem',
          }}
        >
          {errorMsg && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                padding: '10px 14px',
                borderRadius: 8,
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Top Session Config Row */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              padding: '14px 18px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '14px 20px',
            }}
          >
            <div>
              <label className="ar-label">
                <span>Session Title (Optional)</span>
              </label>
              <input
                type="text"
                className="ar-input"
                placeholder="e.g. Morning Oudh & Amber Evaluation"
                value={trialTitle}
                onChange={(e) => setTrialTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="ar-label">
                <span>Evaluator / Chief Nose</span>
              </label>
              <input
                type="text"
                className="ar-input"
                value={evaluator}
                onChange={(e) => setEvaluatedBy(e.target.value)}
              />
            </div>
            <div>
              <label className="ar-label">
                <span>Rejection Longevity Threshold</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="number"
                  className="ar-input"
                  style={{ width: 90 }}
                  min="1"
                  max="24"
                  value={thresholdHours}
                  onChange={(e) => setThresholdHours(e.target.value)}
                />
                <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>hours (default 6h)</span>
              </div>
            </div>
            <div>
              <label className="ar-label">
                <span>Outdoor Weather Status</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#334155', fontWeight: 600 }}>
                <CloudSun size={16} style={{ color: '#d97706' }} />
                <span>Surat Warehouse: {outdoorWeather.temperature}</span>
                <span style={{ fontSize: 11, color: '#64748b' }}>({outdoorWeather.source})</span>
              </div>
            </div>
          </div>

          {/* Section: 4 Body Application Spots Selector */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                  Body Application Spots ({activeSlots.length} of 4 configured)
                </h4>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                  Select which arm positions are being tested in this session.
                </p>
              </div>

              {/* Quick Add Buttons for Unassigned Positions */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {POSITIONS.map((pos) => {
                  const isAssigned = activeSlots.some((s) => s.position === pos.id);
                  return (
                    <button
                      key={pos.id}
                      type="button"
                      disabled={isAssigned || activeSlots.length >= 4}
                      onClick={() => handleAddSlot(pos.id)}
                      style={{
                        padding: '4px 10px',
                        fontSize: 11.5,
                        fontWeight: 700,
                        borderRadius: 6,
                        border: '1px solid',
                        borderColor: isAssigned ? '#cbd5e1' : 'var(--ar-green)',
                        background: isAssigned ? '#f1f5f9' : '#f0fdf4',
                        color: isAssigned ? '#94a3b8' : '#15803d',
                        cursor: isAssigned || activeSlots.length >= 4 ? 'not-allowed' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <Plus size={12} />
                      <span>{pos.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Visual Body Diagram / Arm Slot Cards Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))',
                gap: 16,
              }}
            >
              {activeSlots.map((slot, idx) => {
                const posMeta = POSITIONS.find((p) => p.id === slot.position) || {};
                const s = slot.selectedSample;

                return (
                  <div
                    key={slot.position}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: 12,
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                      boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                    }}
                  >
                    {/* Slot Header: Position Title & Remove Button */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            background: 'var(--ar-green)',
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 11,
                            fontWeight: 800,
                          }}
                        >
                          {idx + 1}
                        </span>
                        <div>
                          <strong style={{ fontSize: 13, color: '#0f172a' }}>{posMeta.label}</strong>
                          <div style={{ fontSize: 11, color: '#64748b' }}>{posMeta.part}</div>
                        </div>
                      </div>

                      {activeSlots.length > 1 && (
                        <button
                          type="button"
                          className="ar-icon-action"
                          onClick={() => handleRemoveSlot(idx)}
                          title="Remove this position slot"
                          style={{ color: '#ef4444' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>

                    {/* Stock Sample Selection Box */}
                    <div
                      style={{
                        background: s ? '#f8fafc' : '#fffbeb',
                        border: s ? '1px solid #e2e8f0' : '1px dashed #fde68a',
                        borderRadius: 8,
                        padding: '10px 12px',
                      }}
                    >
                      {s ? (
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span className="ar-code-badge">{s.serialNo}</span>
                              {s.code && (
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#0369a1', background: '#e0f2fe', padding: '1px 6px', borderRadius: 4 }}>
                                  Code: {s.code}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setActivePickerSlotIdx(idx);
                                setIsPickingSample(true);
                              }}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#0284c7',
                                fontSize: 11.5,
                                fontWeight: 700,
                                cursor: 'pointer',
                                textDecoration: 'underline',
                              }}
                            >
                              Change Sample
                            </button>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                            <strong style={{ fontSize: 13, color: '#0f172a' }}>
                              {s.supplierName}
                            </strong>
                            {s.parentBatchSerial && s.parentBatchSerial !== s.serialNo && (
                              <span style={{ fontSize: 11, color: '#64748b' }}>
                                (Batch: {s.parentBatchSerial})
                              </span>
                            )}
                          </div>
                          {(s.inspiration || s.usedInProduct) && (
                            <div style={{ fontSize: 12, color: '#92400e', fontWeight: 600, marginTop: 2 }}>
                              ✨ {s.inspiration || s.usedInProduct}
                            </div>
                          )}
                          <div style={{ display: 'flex', gap: 8, fontSize: 11.5, color: '#64748b', marginTop: 4, flexWrap: 'wrap' }}>
                            <span>Qty: {s.sampleQuantity || 0} {s.quantityUnit || 'ml'}</span>
                            {s.profile && <span>· Profile: {s.profile}</span>}
                            {s.warehouseLocation && <span>· 📍 {s.warehouseLocation}</span>}
                          </div>
                        </div>
                      ) : (
                        <div style={{ textAlign: 'center', padding: '8px 0' }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#92400e', display: 'block', marginBottom: 6 }}>
                            No Sample Selected for this Position
                          </span>
                          <button
                            type="button"
                            className="ar-btn-secondary"
                            style={{
                              padding: '5px 12px',
                              fontSize: 12,
                              fontWeight: 700,
                              borderColor: '#fde68a',
                              background: '#ffffff',
                              color: '#b45309',
                            }}
                            onClick={() => {
                              setActivePickerSlotIdx(idx);
                              setIsPickingSample(true);
                            }}
                          >
                            <Search size={13} />
                            <span>Select Stock Sample</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Applied Date & Time */}
                    <div className="ar-responsive-2" style={{ gap: 8 }}>
                      <div>
                        <label className="ar-label" style={{ fontSize: 11 }}>Applied Date</label>
                        <input
                          type="date"
                          className="ar-input"
                          style={{ fontSize: 12, padding: '4px 8px' }}
                          value={slot.appliedDate}
                          onChange={(e) => updateSlot(idx, 'appliedDate', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="ar-label" style={{ fontSize: 11 }}>Applied Time</label>
                        <input
                          type="text"
                          className="ar-input"
                          style={{ fontSize: 12, padding: '4px 8px' }}
                          placeholder="e.g. 12:04 PM"
                          value={slot.appliedTime}
                          onChange={(e) => updateSlot(idx, 'appliedTime', e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Initial Environment Condition */}
                    <div>
                      <label className="ar-label" style={{ fontSize: 11 }}>Initial Environment Condition</label>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => updateSlot(idx, 'environment', 'AC')}
                          style={{
                            padding: '6px 4px',
                            borderRadius: 6,
                            fontSize: 11.5,
                            fontWeight: 700,
                            border: '1px solid',
                            borderColor: slot.environment === 'AC' ? '#0284c7' : '#cbd5e1',
                            background: slot.environment === 'AC' ? '#e0f2fe' : '#ffffff',
                            color: slot.environment === 'AC' ? '#0369a1' : '#475569',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 2,
                          }}
                        >
                          <Wind size={14} />
                          <span>AC Room</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => updateSlot(idx, 'environment', 'NORMAL_ROOM')}
                          style={{
                            padding: '6px 4px',
                            borderRadius: 6,
                            fontSize: 11.5,
                            fontWeight: 700,
                            border: '1px solid',
                            borderColor: slot.environment === 'NORMAL_ROOM' ? 'var(--ar-green)' : '#cbd5e1',
                            background: slot.environment === 'NORMAL_ROOM' ? '#f0fdf4' : '#ffffff',
                            color: slot.environment === 'NORMAL_ROOM' ? '#15803d' : '#475569',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 2,
                          }}
                        >
                          <Home size={14} />
                          <span>Normal Room</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => updateSlot(idx, 'environment', 'OUTDOOR')}
                          style={{
                            padding: '6px 4px',
                            borderRadius: 6,
                            fontSize: 11.5,
                            fontWeight: 700,
                            border: '1px solid',
                            borderColor: slot.environment === 'OUTDOOR' ? '#d97706' : '#cbd5e1',
                            background: slot.environment === 'OUTDOOR' ? '#fef3c7' : '#ffffff',
                            color: slot.environment === 'OUTDOOR' ? '#b45309' : '#475569',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 2,
                          }}
                        >
                          <CloudSun size={14} />
                          <span>Outdoor</span>
                        </button>
                      </div>
                    </div>

                    {/* Temperature Input & Source */}
                    <div className="ar-responsive-2" style={{ gap: 8 }}>
                      <div>
                        <label className="ar-label" style={{ fontSize: 11 }}>
                          Temperature <span style={{ color: '#dc2626' }}>*</span>
                        </label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type="text"
                            required
                            className="ar-input"
                            style={{
                              fontSize: 12,
                              padding: '4px 26px 4px 8px',
                              borderColor:
                                slot.temperature.trim() !== '' && !parseCelsiusTemperature(slot.temperature).valid
                                  ? '#ef4444'
                                  : undefined,
                            }}
                            placeholder="e.g. 28"
                            value={slot.temperature}
                            onChange={(e) => {
                              updateSlot(idx, 'temperature', e.target.value);
                              updateSlot(idx, 'temperatureSource', 'Manual Entry');
                            }}
                          />
                          {!/c\s*$/i.test(String(slot.temperature || '')) && (
                            <span
                              style={{
                                position: 'absolute',
                                right: 7,
                                fontSize: 11,
                                fontWeight: 700,
                                color: '#64748b',
                                pointerEvents: 'none',
                              }}
                            >
                              °C
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="ar-label" style={{ fontSize: 11 }}>Temp Source</label>
                        <span
                          style={{
                            display: 'block',
                            padding: '5px 8px',
                            fontSize: 11.5,
                            fontWeight: 600,
                            background: '#f8fafc',
                            borderRadius: 6,
                            border: '1px solid #e2e8f0',
                            color: '#475569',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {slot.temperatureSource}
                        </span>
                      </div>
                    </div>

                    <AiTemperatureEstimateBox
                      environment={slot.environment}
                      temperature={slot.temperature}
                      variant="compact"
                    />

                    {/* Initial Observation Note */}
                    <div>
                      <label className="ar-label" style={{ fontSize: 11 }}>Initial Application Observation</label>
                      <input
                        type="text"
                        className="ar-input"
                        style={{ fontSize: 12, padding: '4px 8px' }}
                        placeholder="e.g. Strong citrus opening, immediate sillage"
                        value={slot.observation}
                        onChange={(e) => updateSlot(idx, 'observation', e.target.value)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div
          className="ar-modal-footer"
          style={{
            padding: '1rem 1.75rem',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <button type="button" className="ar-btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>

          <button
            type="button"
            className="ar-btn-primary"
            onClick={handleSubmitTrial}
            disabled={submitting}
            style={{
              padding: '9px 24px',
              fontWeight: 800,
              fontSize: 13.5,
              background: 'var(--ar-green, #99C229)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              border: 'none',
              borderRadius: 8,
              cursor: submitting ? 'not-allowed' : 'pointer',
            }}
          >
            {submitting ? (
              <span>Starting Trial Session...</span>
            ) : (
              <>
                <FlaskConical size={16} />
                <span>Start Trial Session ({activeSlots.length} Spots)</span>
              </>
            )}
          </button>
        </div>

        {/* =========================================================================
            Inner Submodal: Stock Sample Selector
           ========================================================================= */}
        {isPickingSample && (
          <div
            className="ar-modal-backdrop"
            style={{ zIndex: 60 }}
            onClick={() => setIsPickingSample(false)}
          >
            <div
              className="ar-modal"
              style={{
                width: '92vw',
                maxWidth: 900,
                maxHeight: '85dvh',
                display: 'flex',
                flexDirection: 'column',
                padding: 0,
                background: '#ffffff',
                borderRadius: 12,
                overflow: 'hidden',
                boxShadow: '0 24px 60px rgba(0,0,0,0.25)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  padding: '1rem 1.5rem',
                  borderBottom: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <h4 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                    Select Stock Sample for {POSITIONS.find((p) => p.id === activeSlots[activePickerSlotIdx]?.position)?.label}
                  </h4>
                  <small style={{ color: '#64748b' }}>Search existing CNO inventory by code, supplier, notes, or accords</small>
                </div>
                <button
                  type="button"
                  className="ar-icon-action"
                  onClick={() => setIsPickingSample(false)}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Search Bar */}
              <div style={{ padding: '12px 1.5rem', borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
                <div className="ar-search-box" style={{ width: '100%' }}>
                  <Search size={16} className="ar-search-icon" />
                  <input
                    type="text"
                    className="ar-input"
                    placeholder="Search CNO serial, supplier, formulation code, notes..."
                    value={sampleSearchQuery}
                    onChange={(e) => setSampleSearchQuery(e.target.value)}
                    autoFocus
                  />
                </div>
              </div>

              {/* Sample Results List */}
              <div style={{ overflowY: 'auto', flex: 1, padding: '1rem 1.5rem', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {loadingSamples ? (
                  <div style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                    Loading stock formulations...
                  </div>
                ) : filteredStock.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                    No stock formulations match your search.
                  </div>
                ) : (
                  filteredStock.map((sample) => {
                    const assignedInfo = getAssignedSlotInfo(sample);
                    const isAssigned = Boolean(assignedInfo);

                    return (
                      <div
                        key={sample.formulationId || `${sample.cnoSampleId}_${sample.serialNo}_${sample.code}`}
                        onClick={() => {
                          if (!isAssigned) handleSelectSample(sample);
                        }}
                        style={{
                          padding: '12px 14px',
                          borderRadius: 8,
                          border: isAssigned ? '1px dashed #cbd5e1' : '1px solid #e2e8f0',
                          background: isAssigned ? '#f8fafc' : '#ffffff',
                          cursor: isAssigned ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          opacity: isAssigned ? 0.72 : 1,
                          transition: 'all 0.15s ease',
                        }}
                        onMouseEnter={(e) => {
                          if (!isAssigned) {
                            e.currentTarget.style.borderColor = 'var(--ar-green)';
                            e.currentTarget.style.background = '#fcfffa';
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (!isAssigned) {
                            e.currentTarget.style.borderColor = '#e2e8f0';
                            e.currentTarget.style.background = '#ffffff';
                          }
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span className="ar-code-badge">{sample.serialNo}</span>
                            <strong style={{ fontSize: 13.5, color: '#0f172a' }}>{sample.supplierName}</strong>
                            <span style={{ fontSize: 12, fontWeight: 700, color: '#0369a1', background: '#e0f2fe', padding: '2px 7px', borderRadius: 4 }}>
                              Code: {sample.code || '—'}
                            </span>
                            {sample.parentBatchSerial && sample.parentBatchSerial !== sample.serialNo && (
                              <span style={{ fontSize: 11, color: '#64748b' }}>
                                (Batch: {sample.parentBatchSerial})
                              </span>
                            )}
                            {isAssigned && (
                              <span style={{ fontSize: 11, fontWeight: 700, color: '#92400e', background: '#fef3c7', padding: '2px 8px', borderRadius: 4, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                ⚠️ In Use ({assignedInfo.label})
                              </span>
                            )}
                          </div>
                          {(sample.inspiration || sample.usedInProduct) && (
                            <div style={{ fontSize: 12, color: '#92400e', fontWeight: 600, marginTop: 3 }}>
                              ✨ {sample.inspiration || sample.usedInProduct}
                            </div>
                          )}
                          <div style={{ display: 'flex', gap: 10, fontSize: 11.5, color: '#64748b', marginTop: 4, flexWrap: 'wrap' }}>
                            <span>Qty: {sample.sampleQuantity || 0} {sample.quantityUnit || 'ml'}</span>
                            {sample.profile && <span>· Profile: {sample.profile}</span>}
                            {sample.topNotes?.length > 0 && <span>· Top: {sample.topNotes.slice(0, 2).join(', ')}</span>}
                            {sample.warehouseLocation && <span>· 📍 {sample.warehouseLocation}</span>}
                          </div>
                        </div>

                        {isAssigned ? (
                          <span
                            style={{
                              fontSize: 11.5,
                              color: '#94a3b8',
                              fontWeight: 700,
                              padding: '5px 10px',
                              background: '#f1f5f9',
                              borderRadius: 6,
                              flexShrink: 0,
                            }}
                          >
                            In Use
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="ar-btn-secondary"
                            style={{
                              padding: '6px 14px',
                              fontSize: 12,
                              fontWeight: 700,
                              flexShrink: 0,
                              borderColor: 'var(--ar-green, #99C229)',
                              color: 'var(--ar-green-dark, #2d4b06)',
                              background: 'rgba(153, 194, 41, 0.08)',
                            }}
                          >
                            Select
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
