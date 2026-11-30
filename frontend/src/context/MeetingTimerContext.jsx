import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  getActiveMeeting,
  startAppointmentMeeting,
  extendAppointmentMeeting,
  snoozeAppointmentMeeting,
  endAppointmentMeeting,
} from '../lib/api.js';
import {
  Clock,
  Play,
  CheckCircle2,
  AlertTriangle,
  Plus,
  X,
  ExternalLink,
  ChevronUp,
  ChevronDown,
  Volume2,
  BellRing,
  RotateCcw,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const MeetingTimerContext = createContext(null);

// Audio & Speech Synthesis Engine
let sharedAudioCtx = null;

function getAudioContext() {
  if (!sharedAudioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) sharedAudioCtx = new AudioContextClass();
  }
  if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockBrowserAudio() {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  if ('speechSynthesis' in window) {
    try {
      const primer = new SpeechSynthesisUtterance('');
      primer.volume = 0;
      window.speechSynthesis.speak(primer);
    } catch {}
  }
}

function playAlarmBeeps() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Beep 1
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(880, now);
    osc1.frequency.setValueAtTime(1046.5, now + 0.12);
    gain1.gain.setValueAtTime(0.2, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.3);

    // Beep 2
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(880, now + 0.35);
    osc2.frequency.setValueAtTime(1046.5, now + 0.47);
    gain2.gain.setValueAtTime(0.25, now + 0.35);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.35);
    osc2.stop(now + 0.65);
  } catch {}
}

function speakMeetingOver(supplierName = '') {
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const nameStr = supplierName ? `with ${supplierName}` : '';
    const text = `Meeting ${nameStr} is over. Meeting is over. Please take action.`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    window.speechSynthesis.speak(utterance);
  } catch {}
}

export function MeetingTimerProvider({ children }) {
  // Load initial cached active meeting from localStorage for 0ms route change latency
  const [activeMeeting, setActiveMeeting] = useState(() => {
    try {
      const saved = localStorage.getItem('mp_active_meeting');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [remainingMs, setRemainingMs] = useState(0);
  const [isAlertOpen, setIsAlertOpen] = useState(false);
  const [isConfirmEndOpen, setIsConfirmEndOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [completedDossier, setCompletedDossier] = useState(null);
  const [loading, setLoading] = useState(false);

  const alarmIntervalRef = useRef(null);
  const speechIntervalRef = useRef(null);
  const navigate = useNavigate();

  // Synchronize localStorage whenever activeMeeting updates
  useEffect(() => {
    try {
      if (activeMeeting) {
        localStorage.setItem('mp_active_meeting', JSON.stringify(activeMeeting));
      } else {
        localStorage.removeItem('mp_active_meeting');
      }
    } catch {}
  }, [activeMeeting]);

  // Fetch authoritative meeting state from MongoDB
  const refreshActiveMeeting = useCallback(async () => {
    try {
      const res = await getActiveMeeting();
      if (res.success && res.activeMeeting) {
        setActiveMeeting(res.activeMeeting);
        if (res.activeMeeting.meeting?.scheduledEndAt) {
          const diff = new Date(res.activeMeeting.meeting.scheduledEndAt).getTime() - Date.now();
          setRemainingMs(diff);
        }
      } else {
        setActiveMeeting(null);
        setRemainingMs(0);
      }
    } catch (err) {
      console.warn('Failed to fetch active meeting:', err);
    }
  }, []);

  useEffect(() => {
    refreshActiveMeeting();
  }, [refreshActiveMeeting]);

  // Stop all alarm sounds and speech loops
  const stopAlarmAndSpeech = useCallback(() => {
    if (alarmIntervalRef.current) {
      clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
    if (speechIntervalRef.current) {
      clearInterval(speechIntervalRef.current);
      speechIntervalRef.current = null;
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }, []);

  // High precision ticker based on target timestamp (No Drift, Tab-Proof)
  useEffect(() => {
    if (!activeMeeting || !activeMeeting.meeting?.scheduledEndAt) {
      stopAlarmAndSpeech();
      return;
    }

    const targetEndMs = new Date(activeMeeting.meeting.scheduledEndAt).getTime();

    const interval = setInterval(() => {
      const nowMs = Date.now();
      const diff = targetEndMs - nowMs;
      setRemainingMs(diff);

      if (diff <= 0) {
        // Meeting is over: Trigger ongoing Alarm & Speech
        setIsAlertOpen(true);

        if (!alarmIntervalRef.current) {
          // Play immediately
          playAlarmBeeps();
          speakMeetingOver(activeMeeting.supplier?.supplierName);

          // Beep every 3.5 seconds
          alarmIntervalRef.current = setInterval(() => {
            playAlarmBeeps();
          }, 3500);

          // Speak every 12 seconds until owner responds
          speechIntervalRef.current = setInterval(() => {
            speakMeetingOver(activeMeeting.supplier?.supplierName);
          }, 12000);
        }
      } else {
        // Still counting down or snoozed
        stopAlarmAndSpeech();
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      stopAlarmAndSpeech();
    };
  }, [activeMeeting, stopAlarmAndSpeech]);

  // Actions
  const handleStartMeeting = async (appointmentId, durationMinutes) => {
    unlockBrowserAudio();
    setLoading(true);
    try {
      const res = await startAppointmentMeeting(appointmentId, durationMinutes);
      if (res.success && res.appointment) {
        setActiveMeeting(res.appointment);
        const diff = new Date(res.appointment.meeting.scheduledEndAt).getTime() - Date.now();
        setRemainingMs(diff);
        setIsAlertOpen(false);
        stopAlarmAndSpeech();
      }
      return res;
    } finally {
      setLoading(false);
    }
  };

  const handleSnoozeMeeting = async (minutes = 5) => {
    if (!activeMeeting?._id) return;
    stopAlarmAndSpeech();
    setIsAlertOpen(false);
    setLoading(true);
    try {
      const res = await snoozeAppointmentMeeting(activeMeeting._id, minutes);
      if (res.success && res.appointment) {
        setActiveMeeting(res.appointment);
        const diff = new Date(res.appointment.meeting.scheduledEndAt).getTime() - Date.now();
        setRemainingMs(diff);
      }
      return res;
    } finally {
      setLoading(false);
    }
  };

  const handleExtendMeeting = async (additionalMinutes, reason = '') => {
    if (!activeMeeting?._id) return;
    stopAlarmAndSpeech();
    setIsAlertOpen(false);
    setLoading(true);
    try {
      const res = await extendAppointmentMeeting(activeMeeting._id, additionalMinutes, reason);
      if (res.success && res.appointment) {
        setActiveMeeting(res.appointment);
        const diff = new Date(res.appointment.meeting.scheduledEndAt).getTime() - Date.now();
        setRemainingMs(diff);
      }
      return res;
    } finally {
      setLoading(false);
    }
  };

  const handleEndMeeting = async (outcome = '', notes = '') => {
    if (!activeMeeting?._id) return;
    stopAlarmAndSpeech();
    setIsAlertOpen(false);
    setLoading(true);
    try {
      const res = await endAppointmentMeeting(activeMeeting._id, outcome, notes);
      if (res.success && res.appointment) {
        setCompletedDossier(res.appointment);
      }
      setActiveMeeting(null);
      setRemainingMs(0);
      localStorage.removeItem('mp_active_meeting');
      return res;
    } finally {
      setLoading(false);
    }
  };

  // Format countdown string
  const formatTime = (ms) => {
    if (ms <= 0) return '00:00:00';
    const totalSecs = Math.floor(ms / 1000);
    const h = Math.floor(totalSecs / 3600);
    const m = Math.floor((totalSecs % 3600) / 60);
    const s = totalSecs % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const isOverdue = remainingMs <= 0 && Boolean(activeMeeting);
  const isSnoozed = activeMeeting?.meeting?.status === 'SNOOZED';

  // Badge Theme
  let timerTheme = 'green';
  if (isOverdue) timerTheme = 'red';
  else if (isSnoozed) timerTheme = 'orange';
  else if (remainingMs <= 5 * 60 * 1000) timerTheme = 'red';
  else if (remainingMs <= 15 * 60 * 1000) timerTheme = 'orange';

  const scheduledEndTimeFormatted = activeMeeting?.meeting?.scheduledEndAt
    ? new Date(activeMeeting.meeting.scheduledEndAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <MeetingTimerContext.Provider
      value={{
        activeMeeting,
        remainingMs,
        isOverdue,
        isSnoozed,
        refreshActiveMeeting,
        startMeeting: handleStartMeeting,
        snoozeMeeting: handleSnoozeMeeting,
        extendMeeting: handleExtendMeeting,
        endMeeting: handleEndMeeting,
        requestEndMeeting: () => setIsConfirmEndOpen(true),
        unlockBrowserAudio,
        loading,
      }}
    >
      {children}

      {/* Global Persistent Mini-Timer Floating Corner Widget */}
      {activeMeeting && (
        <div
          className={`ar-meeting-float-widget theme-${timerTheme}`}
          style={{
            position: 'fixed',
            bottom: 'max(16px, env(safe-area-inset-bottom))',
            right: '16px',
            zIndex: 9990,
            background: '#ffffff',
            borderRadius: '16px',
            boxShadow: '0 12px 36px -4px rgba(0, 0, 0, 0.16), 0 0 0 1px rgba(0, 0, 0, 0.08)',
            borderLeft: `5px solid ${
              timerTheme === 'red' ? '#ef4444' : timerTheme === 'orange' ? '#f59e0b' : '#8cb324'
            }`,
            width: isMinimized ? 'auto' : '330px',
            maxWidth: 'calc(100vw - 24px)',
            transition: 'all 0.25s ease',
            fontFamily: 'inherit',
          }}
        >
          {isMinimized ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 14px',
                cursor: 'pointer',
              }}
              onClick={() => setIsMinimized(false)}
            >
              <span
                style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '50%',
                  background:
                    timerTheme === 'red' ? '#ef4444' : timerTheme === 'orange' ? '#f59e0b' : '#8cb324',
                  animation: timerTheme === 'red' ? 'pulseRed 1.2s infinite' : 'none',
                }}
              />
              <strong style={{ fontSize: '13px', color: '#1f2937' }}>
                {activeMeeting.supplier?.supplierName || 'Meeting'}:
              </strong>
              <span
                style={{
                  fontFamily: 'monospace',
                  fontWeight: 800,
                  fontSize: '13px',
                  color: timerTheme === 'red' ? '#dc2626' : '#111827',
                }}
              >
                {isOverdue ? 'TIME OVER' : formatTime(remainingMs)}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsMinimized(false);
                }}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: '#6b7280',
                  padding: 2,
                }}
              >
                <ChevronUp size={16} />
              </button>
            </div>
          ) : (
            <div style={{ padding: '16px 18px' }}>
              {/* Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background:
                        timerTheme === 'red' ? '#ef4444' : timerTheme === 'orange' ? '#f59e0b' : '#8cb324',
                      animation: timerTheme === 'red' ? 'pulseRed 1.2s infinite' : 'none',
                    }}
                  />
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase',
                      color:
                        timerTheme === 'red'
                          ? '#dc2626'
                          : timerTheme === 'orange'
                          ? '#d97706'
                          : '#658217',
                    }}
                  >
                    {isOverdue
                      ? '🚨 MEETING TIME OVER'
                      : isSnoozed
                      ? `🟠 SNOOZED (#${activeMeeting.meeting?.snoozeCount || 1})`
                      : '🟢 MEETING ACTIVE'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <button
                    type="button"
                    onClick={() => setIsMinimized(true)}
                    title="Minimize mini-timer"
                    style={{
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      color: '#9ca3af',
                      padding: '4px',
                    }}
                  >
                    <ChevronDown size={16} />
                  </button>
                </div>
              </div>

              {/* Supplier Info */}
              <div style={{ marginBottom: '12px' }}>
                <h4
                  style={{
                    margin: 0,
                    fontSize: '15px',
                    fontWeight: 700,
                    color: '#111827',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {activeMeeting.supplier?.supplierName}
                </h4>
                {activeMeeting.supplier?.companyName && (
                  <p
                    style={{
                      margin: '2px 0 0',
                      fontSize: '12px',
                      color: '#6b7280',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {activeMeeting.supplier.companyName}
                  </p>
                )}
              </div>

              {/* Timer Display */}
              <div
                style={{
                  background: timerTheme === 'red' ? '#fef2f2' : '#f9fafb',
                  borderRadius: '10px',
                  padding: '10px 14px',
                  marginBottom: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  border: `1px solid ${timerTheme === 'red' ? '#fecaca' : '#e5e7eb'}`,
                }}
              >
                <div>
                  <div
                    style={{
                      fontFamily: 'monospace',
                      fontSize: '22px',
                      fontWeight: 900,
                      color:
                        timerTheme === 'red'
                          ? '#dc2626'
                          : timerTheme === 'orange'
                          ? '#b45309'
                          : '#1f2937',
                      letterSpacing: '-0.02em',
                      lineHeight: 1,
                    }}
                  >
                    {isOverdue ? '00:00:00' : formatTime(remainingMs)}
                  </div>
                  <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '4px' }}>
                    {isOverdue
                      ? 'Action required: End or Snooze'
                      : `Scheduled end: ${scheduledEndTimeFormatted}`}
                  </div>
                </div>
                {isOverdue ? (
                  <BellRing size={24} color="#dc2626" style={{ animation: 'bounce 0.8s infinite' }} />
                ) : (
                  <Clock
                    size={24}
                    style={{
                      color: timerTheme === 'orange' ? '#f59e0b' : '#8cb324',
                      opacity: 0.85,
                    }}
                  />
                )}
              </div>

              {/* Action Buttons: Snooze 5m and End Meeting only (View removed) */}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => handleSnoozeMeeting(5)}
                  disabled={loading}
                  style={{
                    flex: 1,
                    padding: '8px 10px',
                    fontSize: '12px',
                    fontWeight: 700,
                    borderRadius: '8px',
                    border: '1px solid #fde68a',
                    background: '#fffbeb',
                    color: '#b45309',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                  }}
                >
                  <RotateCcw size={13} /> Snooze 5m
                </button>
                <button
                  type="button"
                  onClick={() => setIsConfirmEndOpen(true)}
                  disabled={loading}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    fontSize: '12px',
                    fontWeight: 700,
                    borderRadius: '8px',
                    border: 'none',
                    background: '#dc2626',
                    color: '#ffffff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  End Meeting
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Custom Application-Themed "End Meeting" Confirmation Modal (No Native window.confirm) */}
      {isConfirmEndOpen && activeMeeting && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'rgba(17, 24, 39, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            backdropFilter: 'blur(4px)',
          }}
        >
          <div
            className="ar-modal"
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              maxWidth: '460px',
              width: '100%',
              maxHeight: 'calc(100dvh - 24px)',
              overflowY: 'auto',
              padding: '24px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)',
              borderTop: '6px solid #8cb324',
              fontFamily: 'inherit',
              animation: 'modalSlideIn 0.18s ease-out',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  background: '#ecfccb',
                  color: '#658217',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Clock size={22} color="#658217" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#111827' }}>
                  End Supplier Meeting?
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#6b7280' }}>
                  Conclude this active session and save meeting records
                </p>
              </div>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <strong style={{ display: 'block', fontSize: '17px', color: '#111827', marginBottom: '4px' }}>
                {activeMeeting.supplier?.supplierName || 'Supplier Meeting'}
              </strong>
              <p style={{ margin: 0, fontSize: '13px', color: '#4b5563', lineHeight: 1.5 }}>
                Are you sure you want to end this meeting now?
              </p>
            </div>

            {/* Meeting Chronometry Snapshot */}
            <div
              className="ar-responsive-3"
              style={{
                background: '#fafbf7',
                border: '1px solid #e5e7eb',
                borderRadius: '12px',
                padding: '14px',
                marginBottom: '22px',
                gap: '8px',
                textAlign: 'center',
              }}
            >
              <div>
                <span style={{ fontSize: '10px', color: '#6b7280', textTransform: 'uppercase', display: 'block', fontWeight: 700 }}>
                  Started
                </span>
                <strong style={{ fontSize: '12px', color: '#111827', fontFamily: 'monospace' }}>
                  {activeMeeting.meeting?.startedAt
                    ? new Date(activeMeeting.meeting.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                    : '—'}
                </strong>
              </div>
              <div>
                <span style={{ fontSize: '10px', color: '#6b7280', textTransform: 'uppercase', display: 'block', fontWeight: 700 }}>
                  Scheduled End
                </span>
                <strong style={{ fontSize: '12px', color: '#111827', fontFamily: 'monospace' }}>
                  {scheduledEndTimeFormatted || '—'}
                </strong>
              </div>
              <div>
                <span style={{ fontSize: '10px', color: '#6b7280', textTransform: 'uppercase', display: 'block', fontWeight: 700 }}>
                  Elapsed
                </span>
                <strong style={{ fontSize: '12px', color: '#166534', fontFamily: 'monospace' }}>
                  {activeMeeting.meeting?.startedAt
                    ? (() => {
                        const elapsedSecs = Math.max(0, Math.floor((Date.now() - new Date(activeMeeting.meeting.startedAt).getTime()) / 1000));
                        const m = Math.floor(elapsedSecs / 60);
                        const s = elapsedSecs % 60;
                        return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
                      })()
                    : '00m 00s'}
                </strong>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setIsConfirmEndOpen(false)}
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
                onClick={() => {
                  setIsConfirmEndOpen(false);
                  handleEndMeeting('Concluded early by user');
                }}
                style={{
                  padding: '10px 20px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(220, 38, 38, 0.3)',
                }}
              >
                End Meeting
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Red Alert Modal (Alarm & Speech Active Until Responded) */}
      {isAlertOpen && activeMeeting && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            backdropFilter: 'blur(4px)',
          }}
        >
          <div
            className="ar-modal"
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              maxWidth: '480px',
              width: '100%',
              maxHeight: 'calc(100dvh - 24px)',
              overflowY: 'auto',
              padding: '24px',
              boxShadow: '0 25px 50px -12px rgba(220, 38, 38, 0.35)',
              borderTop: '8px solid #dc2626',
              fontFamily: 'inherit',
              animation: 'modalSlideIn 0.2s ease-out',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '16px' }}>
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '14px',
                  background: '#fee2e2',
                  color: '#dc2626',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <BellRing size={26} style={{ animation: 'bounce 0.8s infinite' }} />
              </div>
              <div style={{ flex: 1 }}>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 900,
                    color: '#dc2626',
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                  }}
                >
                  🔴 OPERATIONAL ALARM ACTIVE
                </span>
                <h3 style={{ margin: '2px 0 0', fontSize: '20px', fontWeight: 900, color: '#111827' }}>
                  Meeting Time Over
                </h3>
              </div>
            </div>

            <p style={{ fontSize: '14px', color: '#374151', lineHeight: 1.5, margin: '0 0 16px' }}>
              Your meeting with <strong>{activeMeeting.supplier?.supplierName}</strong> has reached its scheduled end time at{' '}
              <strong>{scheduledEndTimeFormatted}</strong>.
            </p>

            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '12px',
                padding: '14px',
                marginBottom: '20px',
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: 800, color: '#991b1b', marginBottom: '6px' }}>
                Please take action to stop the alarm:
              </div>
              <div style={{ fontSize: '12px', color: '#7f1d1d' }}>
                You can snooze the alarm for 5 minutes, or conclude and save the meeting history.
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              {/* SNOOZE 5 MIN BUTTON */}
              <button
                type="button"
                onClick={() => handleSnoozeMeeting(5)}
                disabled={loading}
                style={{
                  flex: '1 1 auto',
                  padding: '11px 18px',
                  borderRadius: '10px',
                  border: '1px solid #f59e0b',
                  background: '#fffbeb',
                  color: '#b45309',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <RotateCcw size={15} />
                <span>SNOOZE 5 MIN</span>
              </button>

              {/* END MEETING BUTTON */}
              <button
                type="button"
                onClick={() => handleEndMeeting('Meeting ended after time alert')}
                disabled={loading}
                style={{
                  flex: '1 1 auto',
                  padding: '11px 20px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 12px rgba(220, 38, 38, 0.4)',
                }}
              >
                <CheckCircle2 size={16} />
                <span>END MEETING</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Meeting Completed Confirmation Modal */}
      {completedDossier && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div
            className="ar-modal"
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              maxWidth: '440px',
              width: '100%',
              maxHeight: 'calc(100dvh - 24px)',
              overflowY: 'auto',
              padding: '22px 24px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.2)',
              borderTop: '6px solid #8cb324',
              textAlign: 'center',
              fontFamily: 'inherit',
            }}
          >
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '50%',
                background: '#ecfccb',
                color: '#658217',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '14px',
              }}
            >
              <CheckCircle2 size={30} />
            </div>
            <h3 style={{ margin: '0 0 6px', fontSize: '19px', fontWeight: 800, color: '#111827' }}>
              Meeting Completed
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#6b7280' }}>
              Meeting with <strong>{completedDossier.supplier?.supplierName}</strong> has been logged into history.
            </p>

            <div
              style={{
                background: '#f9fafb',
                borderRadius: '12px',
                padding: '12px 16px',
                marginBottom: '20px',
                textAlign: 'left',
                fontSize: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ color: '#6b7280' }}>Actual Duration:</span>
                <strong style={{ color: '#111827' }}>
                  {completedDossier.meeting?.actualDurationMinutes || 0} minutes
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ color: '#6b7280' }}>Snooze Count:</span>
                <strong style={{ color: '#111827' }}>
                  {completedDossier.meeting?.snoozeCount || 0} time(s)
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#6b7280' }}>Status:</span>
                <strong style={{ color: '#16a34a' }}>COMPLETED</strong>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCompletedDossier(null)}
              style={{
                width: '100%',
                padding: '10px 0',
                borderRadius: '10px',
                border: 'none',
                background: '#8cb324',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </MeetingTimerContext.Provider>
  );
}

export function useMeetingTimer() {
  const context = useContext(MeetingTimerContext);
  if (!context) {
    throw new Error('useMeetingTimer must be used within a MeetingTimerProvider');
  }
  return context;
}
