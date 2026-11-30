import React, { useState, useRef, useEffect } from 'react';
import { Clock, ChevronDown, Check } from 'lucide-react';

const HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES_CHIPS = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];
const COMMON_TIMES = [
  '09:00 AM',
  '10:00 AM',
  '11:00 AM',
  '12:00 PM',
  '01:00 PM',
  '02:00 PM',
  '03:00 PM',
  '04:00 PM',
  '05:00 PM',
];

export default function ThemedTimePicker({
  value = '10:00 AM',
  onChange,
  label = '',
  required = false,
  error = '',
  disabled = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Parse time string e.g. "10:15 AM"
  const parseTime = (timeStr) => {
    if (!timeStr) return { hour: 10, minute: '00', period: 'AM' };
    const raw = String(timeStr).trim();
    const period = /pm/i.test(raw) ? 'PM' : 'AM';
    const cleaned = raw.replace(/[^\d:]/g, '');
    const parts = cleaned.split(':');
    let hour = parseInt(parts[0], 10) || 10;
    if (hour > 12) hour = hour % 12 || 12;
    if (hour === 0) hour = 12;
    let minute = parts[1] ? String(parts[1]).padStart(2, '0').slice(0, 2) : '00';
    return { hour, minute, period };
  };

  const parsed = parseTime(value);

  // Close on outside click or Escape
  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const setHour = (h) => {
    const formatted = `${String(h).padStart(2, '0')}:${parsed.minute} ${parsed.period}`;
    onChange(formatted);
  };

  const setMinute = (m) => {
    const formatted = `${String(parsed.hour).padStart(2, '0')}:${String(m).padStart(2, '0')} ${parsed.period}`;
    onChange(formatted);
  };

  const setPeriod = (p) => {
    const formatted = `${String(parsed.hour).padStart(2, '0')}:${parsed.minute} ${p}`;
    onChange(formatted);
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      {label && (
        <label
          style={{
            display: 'block',
            fontSize: '12px',
            fontWeight: 700,
            color: error ? '#dc2626' : '#374151',
            marginBottom: '6px',
            letterSpacing: '0.01em',
          }}
        >
          {label} {required && <span style={{ color: '#dc2626' }}>*</span>}
        </label>
      )}

      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        style={{
          width: '100%',
          padding: '10px 14px',
          borderRadius: '10px',
          border: error
            ? '1px solid #ef4444'
            : isOpen
            ? '1px solid #8cb324'
            : '1px solid #d1d5db',
          background: disabled ? '#f9fafb' : '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          cursor: disabled ? 'not-allowed' : 'pointer',
          outline: 'none',
          boxShadow: isOpen
            ? '0 0 0 3px rgba(140, 179, 36, 0.15)'
            : '0 1px 2px rgba(0, 0, 0, 0.04)',
          transition: 'all 0.15s ease',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Clock size={16} color={error ? '#dc2626' : '#8cb324'} />
          <span style={{ fontSize: '13px', fontWeight: 800, color: '#111827', fontFamily: 'monospace' }}>
            {value || 'Select Time'}
          </span>
        </div>

        <ChevronDown
          size={15}
          color="#6b7280"
          style={{
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.2s ease',
          }}
        />
      </button>

      {error && (
        <span style={{ display: 'block', fontSize: '11px', color: '#dc2626', marginTop: '4px', fontWeight: 600 }}>
          {error}
        </span>
      )}

      {/* Popover Time Selector */}
      {isOpen && (
        <div
          className="ar-timepicker-popover"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 9999,
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e5e7eb',
            boxShadow: '0 16px 36px -6px rgba(0, 0, 0, 0.16), 0 0 0 1px rgba(0, 0, 0, 0.04)',
            width: '320px',
            maxWidth: 'calc(100vw - 32px)',
            padding: '16px',
            boxSizing: 'border-box',
            animation: 'fadeIn 0.12s ease-out',
          }}
        >
          {/* Header Display */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingBottom: '12px',
              borderBottom: '1px solid #f3f4f6',
              marginBottom: '14px',
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#658217', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Select Meeting Time
            </span>
            <span
              style={{
                fontFamily: 'monospace',
                fontSize: '18px',
                fontWeight: 900,
                color: '#111827',
                background: '#fafbf7',
                padding: '2px 8px',
                borderRadius: '6px',
                border: '1px solid #e5e7eb',
              }}
            >
              {String(parsed.hour).padStart(2, '0')}:{parsed.minute} {parsed.period}
            </span>
          </div>

          {/* Quick Preset Shortcuts */}
          <div style={{ marginBottom: '14px' }}>
            <span style={{ fontSize: '10px', fontWeight: 800, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '6px' }}>
              Quick Suggestions
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
              {COMMON_TIMES.map((t) => {
                const isMatch = value === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      onChange(t);
                    }}
                    style={{
                      padding: '5px 4px',
                      borderRadius: '8px',
                      border: isMatch ? '1px solid #8cb324' : '1px solid #e5e7eb',
                      background: isMatch ? '#ecfccb' : '#fafafa',
                      color: isMatch ? '#365314' : '#374151',
                      fontSize: '11px',
                      fontWeight: isMatch ? 800 : 600,
                      cursor: 'pointer',
                      textAlign: 'center',
                      transition: 'all 0.12s ease',
                    }}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clean Hour, Minute, Period Selectors */}
          <div style={{ marginBottom: '14px', background: '#fafbf7', borderRadius: '12px', padding: '12px', border: '1px solid #e5e7eb' }}>
            <span style={{ fontSize: '10px', fontWeight: 800, color: '#658217', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: '8px' }}>
              Exact Chronometry Control
            </span>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              {/* Hour Dropdown */}
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: '10px', color: '#6b7280', display: 'block', marginBottom: '2px' }}>Hour</span>
                <select
                  value={parsed.hour}
                  onChange={(e) => setHour(Number(e.target.value))}
                  style={{
                    width: '100%',
                    padding: '8px',
                    borderRadius: '8px',
                    border: '1px solid #d1d5db',
                    fontSize: '14px',
                    fontWeight: 700,
                    color: '#111827',
                    background: '#ffffff',
                    cursor: 'pointer',
                  }}
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}
                    </option>
                  ))}
                </select>
              </div>

              <span style={{ fontSize: '18px', fontWeight: 900, color: '#9ca3af', marginTop: '14px' }}>:</span>

              {/* Minute Dropdown */}
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: '10px', color: '#6b7280', display: 'block', marginBottom: '2px' }}>Minute</span>
                <select
                  value={parsed.minute}
                  onChange={(e) => setMinute(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px',
                    borderRadius: '8px',
                    border: '1px solid #d1d5db',
                    fontSize: '14px',
                    fontWeight: 700,
                    color: '#111827',
                    background: '#ffffff',
                    cursor: 'pointer',
                  }}
                >
                  {MINUTES_CHIPS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              {/* Period Buttons AM / PM */}
              <div style={{ flex: 1.1 }}>
                <span style={{ fontSize: '10px', color: '#6b7280', display: 'block', marginBottom: '2px' }}>Period</span>
                <div style={{ display: 'flex', background: '#e5e7eb', borderRadius: '8px', padding: '2px' }}>
                  <button
                    type="button"
                    onClick={() => setPeriod('AM')}
                    style={{
                      flex: 1,
                      padding: '6px 0',
                      border: 'none',
                      borderRadius: '6px',
                      background: parsed.period === 'AM' ? '#8cb324' : 'transparent',
                      color: parsed.period === 'AM' ? '#ffffff' : '#4b5563',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      transition: 'all 0.12s ease',
                    }}
                  >
                    AM
                  </button>
                  <button
                    type="button"
                    onClick={() => setPeriod('PM')}
                    style={{
                      flex: 1,
                      padding: '6px 0',
                      border: 'none',
                      borderRadius: '6px',
                      background: parsed.period === 'PM' ? '#8cb324' : 'transparent',
                      color: parsed.period === 'PM' ? '#ffffff' : '#4b5563',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      transition: 'all 0.12s ease',
                    }}
                  >
                    PM
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Minute Chips (5-minute steps) */}
          <div style={{ marginBottom: '14px' }}>
            <span style={{ fontSize: '10px', fontWeight: 800, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: '6px' }}>
              Direct Minute Selection
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '4px' }}>
              {MINUTES_CHIPS.map((m) => {
                const isSelected = parsed.minute === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMinute(m)}
                    style={{
                      padding: '6px 0',
                      borderRadius: '6px',
                      border: isSelected ? '1px solid #8cb324' : '1px solid #e5e7eb',
                      background: isSelected ? '#ecfccb' : '#ffffff',
                      color: isSelected ? '#365314' : '#374151',
                      fontSize: '11px',
                      fontWeight: isSelected ? 800 : 600,
                      cursor: 'pointer',
                      textAlign: 'center',
                      transition: 'all 0.1s ease',
                    }}
                  >
                    :{m}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Done / Apply Button */}
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            style={{
              width: '100%',
              padding: '9px',
              borderRadius: '10px',
              border: 'none',
              background: '#8cb324',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              boxShadow: '0 2px 6px rgba(140, 179, 36, 0.3)',
            }}
          >
            <Check size={14} />
            <span>Apply Time</span>
          </button>
        </div>
      )}
    </div>
  );
}
