import React, { useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  Building2,
  User,
  Phone,
  Mail,
  MapPin,
  Tag,
  Play,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Edit2,
  Trash2,
  Plus,
  ArrowRight,
  FileText,
  Briefcase,
  History,
} from 'lucide-react';
import { useMeetingTimer } from '../../context/MeetingTimerContext.jsx';
import { updateAppointmentStatus, deleteAppointment, cancelAppointmentBooking } from '../../lib/api.js';

export default function AppointmentDetailModal({
  isOpen,
  onClose,
  appointment,
  onEdit,
  onStartMeeting,
  onUpdated,
  onDeleted,
}) {
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showCancelPrompt, setShowCancelPrompt] = useState(false);
  const [cancelReasonText, setCancelReasonText] = useState('Supplier cancelled/rescheduled');

  const { activeMeeting, remainingMs, extendMeeting, endMeeting, snoozeMeeting, requestEndMeeting } = useMeetingTimer();

  if (!isOpen || !appointment) return null;

  const isCurrentActive = activeMeeting?._id === appointment._id;

  // Format countdown
  const formatTimer = (ms) => {
    if (ms <= 0) return '00:00:00';
    const totalSecs = Math.floor(ms / 1000);
    const h = Math.floor(totalSecs / 3600);
    const m = Math.floor((totalSecs % 3600) / 60);
    const s = totalSecs % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleStatusChange = async (newStatus) => {
    setSubmitting(true);
    try {
      const res = await updateAppointmentStatus(appointment._id, newStatus);
      if (res.success && onUpdated) {
        onUpdated(res.appointment);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancelAppointment = async () => {
    setSubmitting(true);
    try {
      const res = await cancelAppointmentBooking(appointment._id, cancelReasonText);
      if (res.success && onUpdated) {
        onUpdated(res.appointment);
        setShowCancelPrompt(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    setSubmitting(true);
    try {
      const res = await deleteAppointment(appointment._id);
      if (res.success) {
        if (onDeleted) onDeleted(appointment._id);
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const badgeBg =
    appointment.countdown?.badgeColor === 'green'
      ? '#ecfccb'
      : appointment.countdown?.badgeColor === 'amber'
      ? '#fef3c7'
      : appointment.countdown?.badgeColor === 'orange'
      ? '#ffedd5'
      : appointment.countdown?.badgeColor === 'red'
      ? '#fee2e2'
      : '#f3f4f6';

  const badgeColor =
    appointment.countdown?.badgeColor === 'green'
      ? '#4d7c0f'
      : appointment.countdown?.badgeColor === 'amber'
      ? '#b45309'
      : appointment.countdown?.badgeColor === 'orange'
      ? '#c2410c'
      : appointment.countdown?.badgeColor === 'red'
      ? '#b91c1c'
      : '#4b5563';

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
        className="ar-modal ar-modal-sheet"
        style={{
          background: '#ffffff',
          borderRadius: '20px',
          maxWidth: '680px',
          width: '100%',
          maxHeight: '92dvh',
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
            flexWrap: 'wrap',
            gap: 10,
            background: '#fafbf7',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  color: '#658217',
                  letterSpacing: '0.06em',
                }}
              >
                {appointment.appointmentSerial}
              </span>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: '6px',
                  background: badgeBg,
                  color: badgeColor,
                }}
              >
                {appointment.countdown?.text || appointment.status}
              </span>
            </div>
            <h2 style={{ margin: '4px 0 0', fontSize: '20px', fontWeight: 800, color: '#111827' }}>
              {appointment.appointment?.title}
            </h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => {
                onEdit(appointment);
              }}
              style={{
                border: '1px solid #e5e7eb',
                background: '#ffffff',
                borderRadius: '8px',
                padding: '6px 12px',
                fontSize: '12px',
                fontWeight: 600,
                color: '#374151',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Edit2 size={13} /> Edit
            </button>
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
        </div>

        {/* Scrollable Content */}
        <div style={{ overflowY: 'auto', padding: '24px 28px', flex: 1 }}>
          {/* Active Meeting Live Banner if currently running */}
          {isCurrentActive && (
            <div
              style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: '12px',
                padding: '16px',
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: '#16a34a',
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase',
                  }}
                >
                  🟢 Meeting In Progress
                </span>
                <div style={{ fontSize: '24px', fontWeight: 900, color: '#111827', fontFamily: 'monospace' }}>
                  {formatTimer(remainingMs)}
                </div>
                <div style={{ fontSize: '12px', color: '#6b7280' }}>
                  Started at{' '}
                  {appointment.meeting?.startedAt
                    ? new Date(appointment.meeting.startedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'now'}{' '}
                  • Scheduled end:{' '}
                  {appointment.meeting?.scheduledEndAt
                    ? new Date(appointment.meeting.scheduledEndAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => snoozeMeeting(5)}
                  style={{
                    padding: '8px 12px',
                    fontSize: '12px',
                    fontWeight: 700,
                    borderRadius: '8px',
                    border: '1px solid #fed7aa',
                    background: '#fff7ed',
                    color: '#c2410c',
                    cursor: 'pointer',
                  }}
                >
                  Snooze 5m
                </button>
                <button
                  type="button"
                  onClick={() => extendMeeting(15, '+15m')}
                  style={{
                    padding: '8px 12px',
                    fontSize: '12px',
                    fontWeight: 700,
                    borderRadius: '8px',
                    border: '1px solid #86efac',
                    background: '#ffffff',
                    color: '#166534',
                    cursor: 'pointer',
                  }}
                >
                  +15m
                </button>
                <button
                  type="button"
                  onClick={() => extendMeeting(30, '+30m')}
                  style={{
                    padding: '8px 12px',
                    fontSize: '12px',
                    fontWeight: 700,
                    borderRadius: '8px',
                    border: '1px solid #86efac',
                    background: '#ffffff',
                    color: '#166534',
                    cursor: 'pointer',
                  }}
                >
                  +30m
                </button>
                <button
                  type="button"
                  onClick={() => (requestEndMeeting ? requestEndMeeting() : endMeeting('Concluded from modal'))}
                  style={{
                    padding: '8px 14px',
                    fontSize: '12px',
                    fontWeight: 700,
                    borderRadius: '8px',
                    border: 'none',
                    background: '#dc2626',
                    color: '#ffffff',
                    cursor: 'pointer',
                  }}
                >
                  End Meeting
                </button>
              </div>
            </div>
          )}

          {/* Supplier Profile Card */}
          <div
            style={{
              background: '#fafbf7',
              border: '1px solid #e5e7eb',
              borderRadius: '14px',
              padding: '16px 20px',
              marginBottom: '20px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <Building2 size={16} color="#8cb324" />
              <strong style={{ fontSize: '13px', color: '#374151', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Supplier Dossier
              </strong>
              {appointment.supplier?.category && (
                <span
                  style={{
                    marginLeft: 'auto',
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    background: '#ecfccb',
                    color: '#4d7c0f',
                  }}
                >
                  {appointment.supplier.category}
                </span>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
              <div>
                <span style={{ fontSize: '11px', color: '#6b7280', display: 'block' }}>Supplier Name</span>
                <strong style={{ fontSize: '15px', color: '#111827' }}>{appointment.supplier?.supplierName}</strong>
                {appointment.supplier?.companyName && (
                  <div style={{ fontSize: '12px', color: '#4b5563' }}>{appointment.supplier.companyName}</div>
                )}
              </div>

              <div>
                <span style={{ fontSize: '11px', color: '#6b7280', display: 'block' }}>Primary Contact</span>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#111827' }}>
                  {appointment.supplier?.contactPerson || '—'}
                </div>
                {appointment.supplier?.phone && (
                  <div style={{ fontSize: '12px', color: '#4b5563', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Phone size={11} /> {appointment.supplier.phone}
                  </div>
                )}
                {appointment.supplier?.email && (
                  <div style={{ fontSize: '12px', color: '#4b5563', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Mail size={11} /> {appointment.supplier.email}
                  </div>
                )}
              </div>

              <div>
                <span style={{ fontSize: '11px', color: '#6b7280', display: 'block' }}>Location & Type</span>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#111827' }}>
                  {appointment.supplier?.city ? `${appointment.supplier.city}, ${appointment.supplier.state || ''}` : 'Surat, Gujarat'}
                </div>
                <div style={{ fontSize: '12px', color: '#6b7280' }}>
                  {appointment.supplier?.businessType || 'Manufacturer'}
                </div>
              </div>
            </div>

            {(appointment.supplier?.moq || appointment.supplier?.productsSupplied) && (
              <div
                style={{
                  marginTop: '12px',
                  paddingTop: '10px',
                  borderTop: '1px dashed #e5e7eb',
                  display: 'flex',
                  gap: '16px',
                  flexWrap: 'wrap',
                  fontSize: '12px',
                }}
              >
                {appointment.supplier?.productsSupplied && (
                  <div>
                    <span style={{ color: '#6b7280' }}>Supplied: </span>
                    <strong style={{ color: '#374151' }}>{appointment.supplier.productsSupplied}</strong>
                  </div>
                )}
                {appointment.supplier?.moq && (
                  <div>
                    <span style={{ color: '#6b7280' }}>MOQ/Price: </span>
                    <strong style={{ color: '#374151' }}>{appointment.supplier.moq}</strong>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Schedule & Timing Card */}
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e5e7eb',
              borderRadius: '14px',
              padding: '16px 20px',
              marginBottom: '20px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <Clock size={16} color="#8cb324" />
              <strong style={{ fontSize: '13px', color: '#374151', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Schedule & Chronometry
              </strong>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
              <div>
                <span style={{ fontSize: '11px', color: '#6b7280', display: 'block' }}>Date</span>
                <strong style={{ fontSize: '14px', color: '#111827' }}>{appointment.appointment?.date}</strong>
              </div>
              <div>
                <span style={{ fontSize: '11px', color: '#6b7280', display: 'block' }}>Scheduled Window</span>
                <strong style={{ fontSize: '14px', color: '#111827' }}>
                  {appointment.appointment?.startTime} – {appointment.appointment?.endTime}
                </strong>
              </div>
              <div>
                <span style={{ fontSize: '11px', color: '#6b7280', display: 'block' }}>Planned Duration</span>
                <strong style={{ fontSize: '14px', color: '#111827' }}>
                  {appointment.appointment?.durationMinutes} Minutes
                </strong>
              </div>
              <div>
                <span style={{ fontSize: '11px', color: '#6b7280', display: 'block' }}>Priority</span>
                <span
                  style={{
                    display: 'inline-block',
                    fontSize: '11px',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    background:
                      appointment.appointment?.priority === 'URGENT'
                        ? '#fee2e2'
                        : appointment.appointment?.priority === 'HIGH'
                        ? '#ffedd5'
                        : '#f3f4f6',
                    color:
                      appointment.appointment?.priority === 'URGENT'
                        ? '#b91c1c'
                        : appointment.appointment?.priority === 'HIGH'
                        ? '#c2410c'
                        : '#374151',
                  }}
                >
                  {appointment.appointment?.priority || 'MEDIUM'}
                </span>
              </div>
            </div>
          </div>

          {/* Discussion Agenda & Outcome */}
          <div style={{ marginBottom: '20px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#4b5563', display: 'block', marginBottom: '6px' }}>
              Discussion Agenda & Purpose
            </span>
            <div
              style={{
                background: '#f9fafb',
                border: '1px solid #e5e7eb',
                borderRadius: '10px',
                padding: '12px 14px',
                fontSize: '13px',
                color: '#374151',
                lineHeight: 1.5,
              }}
            >
              {appointment.appointment?.purpose || 'No detailed agenda provided.'}
            </div>
          </div>

          {/* Meeting Historical Log (if completed or has extensions) */}
          {appointment.meeting?.status === 'COMPLETED' && (
            <div
              style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: '12px',
                padding: '16px',
                marginBottom: '20px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                <CheckCircle2 size={16} color="#16a34a" />
                <strong style={{ fontSize: '13px', color: '#166534', textTransform: 'uppercase' }}>
                  Completed Meeting Record
                </strong>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', fontSize: '12px' }}>
                <div>
                  <span style={{ color: '#6b7280' }}>Actual Start: </span>
                  <strong style={{ color: '#111827' }}>
                    {appointment.meeting?.startedAt
                      ? new Date(appointment.meeting.startedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </strong>
                </div>
                <div>
                  <span style={{ color: '#6b7280' }}>Actual End: </span>
                  <strong style={{ color: '#111827' }}>
                    {appointment.meeting?.actualEndAt
                      ? new Date(appointment.meeting.actualEndAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </strong>
                </div>
                <div>
                  <span style={{ color: '#6b7280' }}>Actual Duration: </span>
                  <strong style={{ color: '#111827' }}>
                    {appointment.meeting?.actualDurationMinutes || appointment.appointment?.durationMinutes} min
                  </strong>
                </div>
                <div>
                  <span style={{ color: '#6b7280' }}>Extensions: </span>
                  <strong style={{ color: '#111827' }}>
                    {appointment.meeting?.extensions?.length || 0} time(s)
                  </strong>
                </div>
                <div>
                  <span style={{ color: '#6b7280' }}>Snooze Count: </span>
                  <strong style={{ color: '#111827' }}>
                    {appointment.meeting?.snoozeCount || 0} time(s)
                  </strong>
                </div>
              </div>
              {appointment.meeting?.outcome && (
                <div style={{ marginTop: '10px', fontSize: '12px', color: '#166534' }}>
                  <strong>Outcome: </strong> {appointment.meeting.outcome}
                </div>
              )}
            </div>
          )}

          {/* Follow-up Section */}
          {(appointment.followUp?.date || appointment.followUp?.nextAction) && (
            <div
              style={{
                background: '#faf5ff',
                border: '1px solid #e9d5ff',
                borderRadius: '12px',
                padding: '12px 16px',
                marginBottom: '20px',
              }}
            >
              <strong style={{ fontSize: '12px', color: '#6b21a8', display: 'block', marginBottom: '4px' }}>
                Follow-Up Action Required
              </strong>
              <div style={{ fontSize: '13px', color: '#4c1d95' }}>
                {appointment.followUp.nextAction}
              </div>
              {appointment.followUp.date && (
                <div style={{ fontSize: '11px', color: '#7c3aed', marginTop: '4px' }}>
                  Target: {appointment.followUp.date}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className="ar-modal-footer"
          style={{
            padding: '16px 28px',
            borderTop: '1px solid #e5e7eb',
            background: '#fafbf7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          {/* Left Action: Start Meeting button if not started */}
          <div>
            {appointment.status !== 'COMPLETED' &&
              appointment.status !== 'CANCELLED' &&
              appointment.meeting?.status !== 'IN_PROGRESS' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartMeeting(appointment);
                  }}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#8cb324',
                    color: '#ffffff',
                    fontSize: '13px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 2px 8px rgba(140, 179, 36, 0.35)',
                  }}
                >
                  <Play size={15} fill="#ffffff" />
                  <span>Start Meeting</span>
                </button>
              )}
          </div>

          {/* Right Action buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {appointment.status !== 'COMPLETED' && (
              <button
                type="button"
                onClick={() => handleStatusChange('COMPLETED')}
                disabled={submitting}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: '1px solid #d1d5db',
                  background: '#ffffff',
                  color: '#15803d',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <CheckCircle2 size={14} /> Mark Completed
              </button>
            )}

            {appointment.status !== 'CANCELLED' &&
              appointment.status !== 'COMPLETED' &&
              (!appointment.meeting?.status || appointment.meeting?.status === 'NOT_STARTED') && (
                showCancelPrompt ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', width: '100%' }}>
                    <input
                      type="text"
                      placeholder="Cancellation reason (optional)"
                      value={cancelReasonText}
                      onChange={(e) => setCancelReasonText(e.target.value)}
                      style={{
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: '1px solid #d1d5db',
                        fontSize: '13px',
                        flex: '1 1 160px',
                        minWidth: 0,
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleConfirmCancelAppointment}
                      disabled={submitting}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        background: '#dc2626',
                        color: '#ffffff',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Confirm Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCancelPrompt(false)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '6px',
                        border: '1px solid #d1d5db',
                        background: '#ffffff',
                        color: '#4b5563',
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      Back
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowCancelPrompt(true)}
                    disabled={submitting}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: '1px solid #d1d5db',
                      background: '#ffffff',
                      color: '#6b7280',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <XCircle size={14} /> Cancel Appointment
                  </button>
                )
              )}

            {confirmDelete ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={submitting}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Confirm Delete
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                style={{
                  padding: '8px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'transparent',
                  color: '#ef4444',
                  cursor: 'pointer',
                }}
                title="Delete Appointment"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
