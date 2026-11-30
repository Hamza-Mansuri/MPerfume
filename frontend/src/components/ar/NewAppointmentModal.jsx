import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  Clock,
  Building2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { getAppointmentSuppliers, createAppointment, updateAppointment } from '../../lib/api.js';
import ThemedTimePicker from './ThemedTimePicker.jsx';
import ThemedSelect from './ThemedSelect.jsx';

const TITLE_SUGGESTIONS = [
  'New Fragrance Sample Discussion',
  'Supplier Price Negotiation',
  'Sample Review & Testing',
  'Packaging & Bottle Sourcing',
  'Bulk Order & Supply Planning',
  'Annual Vendor Partnership Review',
];

const CATEGORY_OPTIONS = [
  'Fragrance Oils & Compounds',
  'Essential Oils & Natural Extracts',
  'Aroma Chemicals',
  'Packaging & Glass Bottles',
  'Caps, Collars & Spray Pumps',
  'Ready Attars & Fine Blends',
  'Laboratory & Testing Services',
  'Other Raw Materials',
];

const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low (Routine Check-in)', color: '#9ca3af' },
  { value: 'MEDIUM', label: 'Medium (Standard Business)', color: '#8cb324' },
  { value: 'HIGH', label: 'High (Important Negotiation)', color: '#f59e0b' },
  { value: 'URGENT', label: 'Urgent (Immediate Sample / Critical Order)', color: '#ef4444' },
];

const BUSINESS_TYPE_OPTIONS = [
  'Manufacturer / Formulator',
  'Direct Importer',
  'Wholesale Stockist',
  'Authorized Distributor',
  'Packaging Specialist',
  'Other',
];

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const raw = timeStr.trim();
  const isPM = /pm/i.test(raw);
  const isAM = /am/i.test(raw);
  const cleaned = raw.replace(/[^\d:]/g, '');
  const [h = 0, m = 0] = cleaned.split(':').map(Number);
  let hrs = h;
  if (isPM && hrs < 12) hrs += 12;
  if (isAM && hrs === 12) hrs = 0;
  return hrs * 60 + m;
}

function calculateSmartDuration(startStr, endStr) {
  if (!startStr || !endStr) return { minutes: 60, isValid: true };
  const startMins = parseTimeToMinutes(startStr);
  const endMins = parseTimeToMinutes(endStr);
  const diff = endMins - startMins;
  if (diff <= 0) {
    return { minutes: 0, isValid: false, error: 'End time must be after start time' };
  }
  return { minutes: diff, isValid: true };
}

function getBlankFormData(initialDate = null) {
  const today = initialDate || new Date().toISOString().split('T')[0];
  return {
    supplierName: '',
    companyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    city: 'Surat',
    state: 'Gujarat',
    category: 'Fragrance Oils & Compounds',
    businessType: 'Manufacturer / Formulator',
    productsSupplied: '',
    moq: '',
    priceRange: '',
    isNewSupplier: false,

    title: '',
    purpose: '',
    date: today,
    startTime: '10:00 AM',
    endTime: '11:00 AM',
    durationMinutes: 60,
    priority: 'MEDIUM',
    expectedOutcome: '',

    notes: '',
    followUpDate: '',
    followUpNextAction: '',
    followUpNotes: '',
  };
}

export default function NewAppointmentModal({
  isOpen,
  onClose,
  onSaved,
  editAppointment = null,
  initialDate = null,
}) {
  const isEditMode = Boolean(editAppointment);

  // Form State
  const [formData, setFormData] = useState(() => getBlankFormData(initialDate));
  const [supplierList, setSupplierList] = useState([]);
  const [supplierSuggestions, setSupplierSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [timeError, setTimeError] = useState('');

  // Fetch past suppliers for smart autocomplete once
  useEffect(() => {
    let mounted = true;
    getAppointmentSuppliers()
      .then((res) => {
        if (mounted && res.success && Array.isArray(res.suppliers)) {
          setSupplierList(res.suppliers);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Strict mode distinction: Reset completely when opening New vs Loading Edit
  useEffect(() => {
    if (!isOpen) {
      // Clean reset when modal closes
      setFormData(getBlankFormData(null));
      setError('');
      setTimeError('');
      setShowSuggestions(false);
      return;
    }

    if (editAppointment) {
      // EDIT MODE: Populate with existing appointment data
      setFormData({
        supplierName: editAppointment.supplier?.supplierName || '',
        companyName: editAppointment.supplier?.companyName || '',
        contactPerson: editAppointment.supplier?.contactPerson || '',
        phone: editAppointment.supplier?.phone || '',
        email: editAppointment.supplier?.email || '',
        city: editAppointment.supplier?.city || 'Surat',
        state: editAppointment.supplier?.state || 'Gujarat',
        category: editAppointment.supplier?.category || 'Fragrance Oils & Compounds',
        businessType: editAppointment.supplier?.businessType || 'Manufacturer / Formulator',
        productsSupplied: editAppointment.supplier?.productsSupplied || '',
        moq: editAppointment.supplier?.moq || '',
        priceRange: editAppointment.supplier?.priceRange || '',
        isNewSupplier: Boolean(editAppointment.supplier?.isNewSupplier),

        title: editAppointment.appointment?.title || '',
        purpose: editAppointment.appointment?.purpose || '',
        date: editAppointment.appointment?.date || new Date().toISOString().split('T')[0],
        startTime: editAppointment.appointment?.startTime || '10:00 AM',
        endTime: editAppointment.appointment?.endTime || '11:00 AM',
        durationMinutes: editAppointment.appointment?.durationMinutes || 60,
        priority: editAppointment.appointment?.priority || 'MEDIUM',
        expectedOutcome: editAppointment.appointment?.expectedOutcome || '',

        notes: editAppointment.notes || '',
        followUpDate: editAppointment.followUp?.date || '',
        followUpNextAction: editAppointment.followUp?.nextAction || '',
        followUpNotes: editAppointment.followUp?.notes || '',
      });
      setShowMoreDetails(true);
    } else {
      // NEW APPOINTMENT MODE: ALWAYS START COMPLETELY FROM SCRATCH
      setFormData(getBlankFormData(initialDate));
      setShowMoreDetails(false);
    }
    setError('');
    setTimeError('');
  }, [isOpen, editAppointment, initialDate]);

  if (!isOpen) return null;

  // Handle supplier search filtering
  const handleSupplierNameChange = (e) => {
    const val = e.target.value;
    setFormData((prev) => ({ ...prev, supplierName: val }));

    if (val.trim().length > 0) {
      const term = val.toLowerCase();
      const matches = supplierList.filter(
        (s) =>
          (s.supplierName || '').toLowerCase().includes(term) ||
          (s.companyName || '').toLowerCase().includes(term)
      );
      setSupplierSuggestions(matches.slice(0, 6));
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
    }
  };

  const handleSelectSupplier = (s) => {
    setFormData((prev) => ({
      ...prev,
      supplierName: s.supplierName,
      companyName: s.companyName || prev.companyName,
      contactPerson: s.contactPerson || prev.contactPerson,
      phone: s.phone || prev.phone,
      email: s.email || prev.email,
      city: s.city || prev.city,
      state: s.state || prev.state,
      category: s.category || prev.category,
      businessType: s.businessType || prev.businessType,
      isNewSupplier: false,
    }));
    setShowSuggestions(false);
  };

  // Smart duration recalculation & validation
  const handleStartTimeChange = (newStartTime) => {
    setFormData((prev) => {
      const check = calculateSmartDuration(newStartTime, prev.endTime);
      setTimeError(check.isValid ? '' : check.error);
      return {
        ...prev,
        startTime: newStartTime,
        durationMinutes: check.isValid ? check.minutes : prev.durationMinutes,
      };
    });
  };

  const handleEndTimeChange = (newEndTime) => {
    setFormData((prev) => {
      const check = calculateSmartDuration(prev.startTime, newEndTime);
      setTimeError(check.isValid ? '' : check.error);
      return {
        ...prev,
        endTime: newEndTime,
        durationMinutes: check.isValid ? check.minutes : prev.durationMinutes,
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.supplierName.trim()) {
      setError('Please provide a Supplier / Vendor Name.');
      return;
    }
    if (!formData.title.trim()) {
      setError('Please provide an Appointment Title.');
      return;
    }
    if (!formData.date.trim()) {
      setError('Please select an Appointment Date.');
      return;
    }

    const durationCheck = calculateSmartDuration(formData.startTime, formData.endTime);
    if (!durationCheck.isValid) {
      setError('End time must be after start time.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        supplier: {
          supplierName: formData.supplierName.trim(),
          companyName: formData.companyName.trim(),
          contactPerson: formData.contactPerson.trim(),
          phone: formData.phone.trim(),
          email: formData.email.trim(),
          city: formData.city.trim(),
          state: formData.state.trim(),
          category: formData.category,
          businessType: formData.businessType,
          productsSupplied: formData.productsSupplied.trim(),
          moq: formData.moq.trim(),
          priceRange: formData.priceRange.trim(),
          isNewSupplier: formData.isNewSupplier,
        },
        appointment: {
          title: formData.title.trim(),
          purpose: formData.purpose.trim(),
          date: formData.date.trim(),
          startTime: formData.startTime.trim(),
          endTime: formData.endTime.trim(),
          durationMinutes: durationCheck.minutes,
          priority: formData.priority,
          expectedOutcome: formData.expectedOutcome.trim(),
        },
        notes: formData.notes.trim(),
        followUp: {
          date: formData.followUpDate,
          nextAction: formData.followUpNextAction.trim(),
          notes: formData.followUpNotes.trim(),
        },
      };

      let res;
      if (editAppointment?._id) {
        res = await updateAppointment(editAppointment._id, payload);
      } else {
        res = await createAppointment(payload);
      }

      if (res.success) {
        // Complete form reset
        setFormData(getBlankFormData(null));
        onSaved(res.appointment);
        onClose();
      } else {
        setError(res.message || 'Failed to save appointment');
      }
    } catch (err) {
      setError(err.message || 'An error occurred while saving appointment');
    } finally {
      setSubmitting(false);
    }
  };

  const formatDurationDisplay = (mins) => {
    if (mins <= 0) return 'Invalid timing';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `${h} hour${h > 1 ? 's' : ''} ${m} minute${m > 1 ? 's' : ''}`;
    if (h > 0) return `${h} hour${h > 1 ? 's' : ''}`;
    return `${m} minute${m !== 1 ? 's' : ''}`;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9995,
        background: 'rgba(17, 24, 39, 0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        backdropFilter: 'blur(3px)',
      }}
    >
      <div
        className="ar-modal ar-modal-sheet"
        style={{
          background: '#ffffff',
          borderRadius: '20px',
          maxWidth: '920px',
          width: '95%',
          maxHeight: '90dvh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          fontFamily: 'inherit',
        }}
      >
        {/* Header */}
        <div
          className="ar-modal-header"
          style={{
            padding: '20px 28px',
            borderBottom: '1px solid #e5e7eb',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#fafbf7',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: '#8cb324',
                }}
              />
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#658217', letterSpacing: '0.06em' }}>
                MOTIWALA OPERATIONAL DOSSIER
              </span>
            </div>
            <h2 style={{ margin: '4px 0 0', fontSize: '20px', fontWeight: 800, color: '#111827' }}>
              {isEditMode ? 'Edit Appointment' : 'Schedule Supplier Appointment'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              border: 'none',
              background: '#f3f4f6',
              borderRadius: '10px',
              width: '34px',
              height: '34px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#4b5563',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="ar-modal-body" style={{ overflowY: 'auto', padding: '24px 28px', flex: 1 }}>
          {error && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '12px 16px',
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                color: '#dc2626',
                fontSize: '13px',
              }}
            >
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {/* SECTION 1: SUPPLIER INFORMATION */}
          <div style={{ marginBottom: '24px' }}>
            <div
              style={{
                fontSize: '12px',
                fontWeight: 800,
                color: '#374151',
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '12px',
              }}
            >
              <Building2 size={16} color="#8cb324" />
              <span>Supplier & Counterparty Information</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '16px' }}>
              {/* Supplier Name with Autocomplete */}
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '5px' }}>
                  Supplier / Vendor Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. BGT Fragrances, Givaudan, QWER"
                  value={formData.supplierName}
                  onChange={handleSupplierNameChange}
                  onFocus={() => {
                    if (formData.supplierName.trim()) setShowSuggestions(true);
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: '1px solid #d1d5db',
                    fontSize: '14px',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />

                {/* Suggestions Dropdown */}
                {showSuggestions && supplierSuggestions.length > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      zIndex: 10,
                      background: '#ffffff',
                      borderRadius: '10px',
                      boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
                      border: '1px solid #e5e7eb',
                      marginTop: '4px',
                      maxHeight: '180px',
                      overflowY: 'auto',
                    }}
                  >
                    {supplierSuggestions.map((s, idx) => (
                      <div
                        key={idx}
                        onClick={() => handleSelectSupplier(s)}
                        style={{
                          padding: '10px 14px',
                          borderBottom: '1px solid #f3f4f6',
                          cursor: 'pointer',
                          fontSize: '13px',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = '#f9fafb')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = '#ffffff')}
                      >
                        <strong style={{ color: '#111827' }}>{s.supplierName}</strong>
                        {s.companyName && (
                          <span style={{ color: '#6b7280', marginLeft: '6px', fontSize: '12px' }}>
                            ({s.companyName})
                          </span>
                        )}
                        {s.category && (
                          <span
                            style={{
                              marginLeft: '8px',
                              fontSize: '10px',
                              padding: '2px 6px',
                              background: '#ecfccb',
                              color: '#4d7c0f',
                              borderRadius: '4px',
                            }}
                          >
                            {s.category}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Company / Business Name */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '5px' }}>
                  Company / Organization
                </label>
                <input
                  type="text"
                  placeholder="e.g. BGT Aromatic Solutions Pvt Ltd"
                  value={formData.companyName}
                  onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: '1px solid #d1d5db',
                    fontSize: '14px',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Contact Person */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '5px' }}>
                  Contact Person
                </label>
                <input
                  type="text"
                  placeholder="e.g. Mr. Tariq Khan (Sales Director)"
                  value={formData.contactPerson}
                  onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: '1px solid #d1d5db',
                    fontSize: '14px',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Phone */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '5px' }}>
                  Phone / Mobile
                </label>
                <input
                  type="tel"
                  placeholder="e.g. +91 98250 12345"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: '1px solid #d1d5db',
                    fontSize: '14px',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Email */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '5px' }}>
                  Email Address
                </label>
                <input
                  type="email"
                  placeholder="e.g. contact@suppliercorp.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: '1px solid #d1d5db',
                    fontSize: '14px',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: APPOINTMENT DETAILS */}
          <div style={{ marginBottom: '24px' }}>
            <div
              style={{
                fontSize: '12px',
                fontWeight: 800,
                color: '#374151',
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '12px',
              }}
            >
              <Calendar size={16} color="#8cb324" />
              <span>Meeting Schedule & Objectives</span>
            </div>

            {/* Title with suggestion tags */}
            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '5px' }}>
                Appointment Title *
              </label>
              <input
                type="text"
                required
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="Meeting subject or primary purpose"
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid #d1d5db',
                  fontSize: '14px',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                {TITLE_SUGGESTIONS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setFormData((p) => ({ ...p, title: tag }))}
                    style={{
                      background: formData.title === tag ? '#ecfccb' : '#f3f4f6',
                      border: formData.title === tag ? '1px solid #a3e635' : '1px solid #e5e7eb',
                      borderRadius: '6px',
                      padding: '3px 8px',
                      fontSize: '11px',
                      color: formData.title === tag ? '#365314' : '#4b5563',
                      cursor: 'pointer',
                      fontWeight: 500,
                    }}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Date, Start Time, End Time & Smart Duration - 4 Column Layout on Desktop */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '16px' }}>
              {/* Date Input with Calendar Icon */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '5px' }}>
                  Appointment Date *
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: '1px solid #d1d5db',
                      fontSize: '13px',
                      outline: 'none',
                      boxSizing: 'border-box',
                      fontWeight: 600,
                      color: '#111827',
                    }}
                  />
                </div>
              </div>

              {/* Start Time with ThemedTimePicker */}
              <div>
                <ThemedTimePicker
                  label="Start Time"
                  required
                  value={formData.startTime}
                  onChange={handleStartTimeChange}
                  error={timeError}
                />
              </div>

              {/* End Time with ThemedTimePicker */}
              <div>
                <ThemedTimePicker
                  label="End Time"
                  required
                  value={formData.endTime}
                  onChange={handleEndTimeChange}
                  error={timeError}
                />
              </div>

              {/* Smart Planned Duration */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '5px' }}>
                  Planned Duration
                </label>
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: timeError ? '#fef2f2' : '#f9fafb',
                    border: timeError ? '1px solid #fecaca' : '1px solid #e5e7eb',
                    fontSize: '13px',
                    fontWeight: 700,
                    color: timeError ? '#dc2626' : '#1f2937',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Clock size={15} color={timeError ? '#dc2626' : '#8cb324'} />
                  <span>
                    {timeError ? 'Invalid Range' : formatDurationDisplay(formData.durationMinutes)}
                  </span>
                </div>
              </div>
            </div>

            {/* Custom Themed Dropdowns: Priority & Category - 2 Column Layout */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '16px' }}>
              <div>
                <ThemedSelect
                  label="Priority Level"
                  value={formData.priority}
                  options={PRIORITY_OPTIONS}
                  onChange={(val) => setFormData((p) => ({ ...p, priority: val }))}
                />
              </div>

              <div>
                <ThemedSelect
                  label="Category"
                  value={formData.category}
                  options={CATEGORY_OPTIONS}
                  onChange={(val) => setFormData((p) => ({ ...p, category: val }))}
                />
              </div>
            </div>

            {/* Purpose / Objective */}
            <div style={{ marginTop: '14px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#4b5563', marginBottom: '5px' }}>
                Meeting Objective & Agenda
              </label>
              <textarea
                rows={2}
                placeholder="Key discussion points: samples to evaluate, pricing targets, volume commitments..."
                value={formData.purpose}
                onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid #d1d5db',
                  fontSize: '13px',
                  outline: 'none',
                  boxSizing: 'border-box',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          </div>

          {/* SECTION 3: OPTIONAL COMMERCIAL DETAILS & FOLLOW-UP ACCORDION */}
          <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '16px', marginBottom: '16px' }}>
            <button
              type="button"
              onClick={() => setShowMoreDetails(!showMoreDetails)}
              style={{
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '13px',
                fontWeight: 700,
                color: '#4b5563',
                padding: 0,
              }}
            >
              {showMoreDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              <span>Additional Commercial & Follow-Up Details (Optional)</span>
            </button>

            {showMoreDetails && (
              <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                      Location / City
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Surat, Mumbai, Kannauj"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #d1d5db',
                        fontSize: '13px',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                  <div>
                    <ThemedSelect
                      label="Business Nature"
                      value={formData.businessType}
                      options={BUSINESS_TYPE_OPTIONS}
                      onChange={(val) => setFormData((p) => ({ ...p, businessType: val }))}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                      MOQ / Price Range
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. MOQ: 5kg, ₹12,000/kg"
                      value={formData.moq}
                      onChange={(e) => setFormData({ ...formData, moq: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #d1d5db',
                        fontSize: '13px',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>

                {/* Internal Notes */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                    Confidential Internal Notes
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Private notes for Chief Nose Officer or management..."
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #d1d5db',
                      fontSize: '13px',
                      boxSizing: 'border-box',
                      fontFamily: 'inherit',
                    }}
                  />
                </div>

                {/* Follow up */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                      Target Follow-up Date
                    </label>
                    <input
                      type="date"
                      value={formData.followUpDate}
                      onChange={(e) => setFormData({ ...formData, followUpDate: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #d1d5db',
                        fontSize: '13px',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                      Next Action Required
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Request batch COA, Dispatch purchase order"
                      value={formData.followUpNextAction}
                      onChange={(e) => setFormData({ ...formData, followUpNextAction: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #d1d5db',
                        fontSize: '13px',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div
            className="ar-modal-footer"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '12px',
              padding: '16px 0 0',
              background: 'transparent',
              borderTop: '1px solid #e5e7eb',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '10px 18px',
                borderRadius: '10px',
                border: '1px solid #d1d5db',
                background: '#ffffff',
                color: '#374151',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || Boolean(timeError)}
              style={{
                padding: '10px 22px',
                borderRadius: '10px',
                border: 'none',
                background: submitting || timeError ? '#d1d5db' : '#8cb324',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 700,
                cursor: submitting || timeError ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: timeError ? 'none' : '0 2px 8px rgba(140, 179, 36, 0.35)',
              }}
            >
              <Calendar size={16} />
              <span>{submitting ? 'Saving...' : isEditMode ? 'Update Appointment' : 'Schedule Appointment'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
