import React, { useState, useEffect } from 'react';
import {
  X,
  Play,
  Clock,
  Building2,
  Calendar,
  AlertCircle,
  Timer,
  CheckCircle2,
} from 'lucide-react';
import { useMeetingTimer } from '../../context/MeetingTimerContext.jsx';

const DURATION_PRESETS = [
  { label: '15 min', minutes: 15 },
  { label: '30 min', minutes: 30 },
  { label: '45 min', minutes: 45 },
  { label: '1 hour', minutes: 60 },
  { label: '1.5 hours', minutes: 90 },
  { label: '2 hours', minutes: 120 },
  { label: '3 hours', minutes: 180 },
];

export default function StartMeetingModal({ isOpen, onClose, appointment, onMeetingStarted }) {
  const [selectedMinutes, setSelectedMinutes] = useState(60);
  const [isCustom, setIsCustom] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(60);
  const [startTime, setStartTime] = useState(new Date());
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  const { startMeeting, unlockBrowserAudio } = useMeetingTimer();

  // Update live clock every second while modal is open
  useEffect(() => {
    if (!isOpen) return;
    setStartTime(new Date());
    const interval = setInterval(() => {
      setStartTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, [isOpen]);

  if (!isOpen || !appointment) return null;

  const activeDuration = isCustom ? Number(customMinutes) || 60 : selectedMinutes;
  const calculatedEndTime = new Date(startTime.getTime() + activeDuration * 60 * 1000);

  const formatClock = (date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const formatShortTime = (date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const handleStart = async () => {
    setError('');
    setStarting(true);
    try {
      if (typeof unlockBrowserAudio === 'function') {
        unlockBrowserAudio();
      }
      const res = await startMeeting(appointment._id, activeDuration);
      if (res.success) {
        if (onMeetingStarted) onMeetingStarted(res.appointment);
        onClose();
      } else {
        setError(res.message || 'Failed to start meeting');
      }
    } catch (err) {
      setError(err.message || 'Error initiating meeting');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9996,
        background: 'rgba(17, 24, 39, 0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        backdropFilter: 'blur(3px)',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '20px',
          maxWidth: '520px',
          width: '100%',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          fontFamily: 'inherit',
          borderTop: '5px solid #8cb324',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: '1px solid #e5e7eb',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#fafbf7',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: '#ecfccb',
                color: '#658217',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Play size={18} fill="#658217" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#111827' }}>
                Start Supplier Meeting
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#6b7280' }}>
                Automatic timestamping & synchronized chronometry
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              border: 'none',
              background: '#f3f4f6',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#4b5563',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '24px' }}>
          {error && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '8px',
                padding: '10px 14px',
                marginBottom: '16px',
                color: '#dc2626',
                fontSize: '13px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Supplier Dossier Pill */}
          <div
            style={{
              background: '#f9fafb',
              border: '1px solid #e5e7eb',
              borderRadius: '12px',
              padding: '12px 16px',
              marginBottom: '20px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: '#658217',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  {appointment.appointmentSerial}
                </span>
                <h4 style={{ margin: '2px 0 0', fontSize: '15px', fontWeight: 700, color: '#111827' }}>
                  {appointment.supplier?.supplierName}
                </h4>
                {appointment.supplier?.companyName && (
                  <p style={{ margin: '1px 0 0', fontSize: '12px', color: '#6b7280' }}>
                    {appointment.supplier.companyName}
                  </p>
                )}
              </div>
              <div style={{ textAlign: 'right' }}>
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    background: '#e0f2fe',
                    color: '#0369a1',
                    padding: '2px 8px',
                    borderRadius: '6px',
                  }}
                >
                  {appointment.appointment?.priority} PRIORITY
                </span>
                <div style={{ fontSize: '12px', color: '#374151', fontWeight: 600, marginTop: '4px' }}>
                  {appointment.appointment?.title}
                </div>
              </div>
            </div>
          </div>

          {/* Automatic System Start Time Capture */}
          <div
            style={{
              background: '#ecfccb',
              border: '1px solid #d9f99d',
              borderRadius: '12px',
              padding: '14px 18px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div>
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#4d7c0f', textTransform: 'uppercase' }}>
                System-Captured Start Time
              </div>
              <div style={{ fontSize: '18px', fontWeight: 900, color: '#1f2937', fontFamily: 'monospace' }}>
                {formatClock(startTime)}
              </div>
              <div style={{ fontSize: '11px', color: '#658217', marginTop: '2px' }}>
                {startTime.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' })}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#4d7c0f', textTransform: 'uppercase' }}>
                Auto-Calculated End
              </div>
              <div style={{ fontSize: '18px', fontWeight: 900, color: '#1f2937', fontFamily: 'monospace' }}>
                {formatShortTime(calculatedEndTime)}
              </div>
              <div style={{ fontSize: '11px', color: '#658217', marginTop: '2px' }}>
                ({activeDuration} min window)
              </div>
            </div>
          </div>

          {/* Duration Selector */}
          <div style={{ marginBottom: '24px' }}>
            <label
              style={{
                display: 'block',
                fontSize: '13px',
                fontWeight: 700,
                color: '#374151',
                marginBottom: '10px',
              }}
            >
              How long is this meeting?
            </label>
            <div className="ar-responsive-4" style={{ gap: '8px', marginBottom: '10px' }}>
              {DURATION_PRESETS.map((preset) => (
                <button
                  key={preset.minutes}
                  type="button"
                  onClick={() => {
                    setSelectedMinutes(preset.minutes);
                    setIsCustom(false);
                  }}
                  style={{
                    padding: '10px 8px',
                    borderRadius: '10px',
                    border:
                      !isCustom && selectedMinutes === preset.minutes
                        ? '2px solid #8cb324'
                        : '1px solid #e5e7eb',
                    background:
                      !isCustom && selectedMinutes === preset.minutes ? '#fafdf2' : '#ffffff',
                    color:
                      !isCustom && selectedMinutes === preset.minutes ? '#365314' : '#374151',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setIsCustom(true)}
                style={{
                  padding: '10px 8px',
                  borderRadius: '10px',
                  border: isCustom ? '2px solid #8cb324' : '1px solid #e5e7eb',
                  background: isCustom ? '#fafdf2' : '#ffffff',
                  color: isCustom ? '#365314' : '#374151',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Custom
              </button>
            </div>

            {isCustom && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
                <input
                  type="number"
                  min="5"
                  max="480"
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Math.max(5, Number(e.target.value) || 15))}
                  style={{
                    width: '100px',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1px solid #8cb324',
                    fontSize: '14px',
                    fontWeight: 700,
                  }}
                />
                <span style={{ fontSize: '13px', color: '#4b5563', fontWeight: 600 }}>Minutes</span>
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="ar-modal-footer" style={{ padding: '12px 0 0', background: 'transparent', borderTop: 'none', display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={starting}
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
              type="button"
              onClick={handleStart}
              disabled={starting}
              style={{
                padding: '10px 24px',
                borderRadius: '10px',
                border: 'none',
                background: '#8cb324',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(140, 179, 36, 0.4)',
              }}
            >
              <Play size={16} fill="#ffffff" />
              <span>{starting ? 'Starting Meeting...' : 'Confirm & Start Meeting'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
