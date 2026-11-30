import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar,
  CalendarDays,
  Plus,
  Search,
  Filter,
  RefreshCw,
  Clock,
  Building2,
  User,
  Phone,
  Eye,
  Play,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  List,
  LayoutGrid,
  Check,
  X,
  XCircle,
  ExternalLink,
  Tag,
  ArrowRight,
} from 'lucide-react';
import { getAppointments, deleteAppointment, updateAppointmentStatus, cancelAppointmentBooking } from '../../lib/api.js';
import { useMeetingTimer } from '../../context/MeetingTimerContext.jsx';
import NewAppointmentModal from '../../components/ar/NewAppointmentModal.jsx';
import StartMeetingModal from '../../components/ar/StartMeetingModal.jsx';
import AppointmentDetailModal from '../../components/ar/AppointmentDetailModal.jsx';

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState([]);
  const [stats, setStats] = useState({
    today: 0,
    upcoming: 0,
    activeMeeting: 0,
    needsAttention: 0,
    completed: 0,
    cancelled: 0,
    completedMeetings: 0,
    thisWeek: 0,
    totalAppointments: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'calendar'

  // Calendar State
  const [calendarSubMode, setCalendarSubMode] = useState('month'); // 'month' | 'week' | 'day'
  const [calendarCursor, setCalendarCursor] = useState(() => new Date());

  // Modals state
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState(null);
  const [initialModalDate, setInitialModalDate] = useState(null);

  const [startMeetingTarget, setStartMeetingTarget] = useState(null);
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReasonText, setCancelReasonText] = useState('Supplier rescheduled / cancelled');
  const [actionSubmitting, setActionSubmitting] = useState(false);

  const { activeMeeting, refreshActiveMeeting } = useMeetingTimer();

  // Load appointments
  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getAppointments({
        q: searchQuery,
        status: statusFilter,
        priority: priorityFilter,
      });
      if (res.success) {
        setAppointments(res.appointments || []);
        if (res.stats) setStats(res.stats);
      } else {
        setError(res.message || 'Failed to load appointments');
      }
    } catch (err) {
      setError(err.message || 'Failed to load appointments from server');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter, priorityFilter]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  // Handlers
  const handleOpenNewModal = (date = null) => {
    setEditingAppointment(null);
    setInitialModalDate(date);
    setNewModalOpen(true);
  };

  const handleEditAppointment = (apt) => {
    setEditingAppointment(apt);
    setNewModalOpen(true);
  };

  const handleSavedAppointment = () => {
    fetchAppointments();
    refreshActiveMeeting();
  };

  const handleStartMeetingClick = (apt) => {
    setStartMeetingTarget(apt);
  };

  const handleMeetingStarted = () => {
    fetchAppointments();
    refreshActiveMeeting();
  };

  const handleQuickStatusChange = async (apt, newStatus) => {
    try {
      const res = await updateAppointmentStatus(apt._id, newStatus);
      if (res.success) {
        fetchAppointments();
      } else {
        setError(res.message || 'Failed to update status');
      }
    } catch (err) {
      setError(err.message || 'Failed to update status');
    }
  };

  const handleQuickDelete = (apt) => {
    setDeleteTarget(apt);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setActionSubmitting(true);
    try {
      const res = await deleteAppointment(deleteTarget._id);
      if (res.success) {
        fetchAppointments();
        setDeleteTarget(null);
      } else {
        setError(res.message || 'Failed to delete appointment');
      }
    } catch (err) {
      setError(err.message || 'Failed to delete appointment');
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleCancelAppointment = (apt) => {
    setCancelTarget(apt);
    setCancelReasonText('Supplier rescheduled / cancelled');
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setActionSubmitting(true);
    try {
      const res = await cancelAppointmentBooking(cancelTarget._id, cancelReasonText);
      if (res.success) {
        fetchAppointments();
        setCancelTarget(null);
      } else {
        setError(res.message || 'Failed to cancel appointment');
      }
    } catch (err) {
      setError(err.message || 'Failed to cancel appointment');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Calendar Navigation Helpers
  const calendarTitle = useMemo(() => {
    if (calendarSubMode === 'month') {
      return calendarCursor.toLocaleString('default', { month: 'long', year: 'numeric' });
    }
    if (calendarSubMode === 'week') {
      const start = new Date(calendarCursor);
      const day = start.getDay() || 7;
      start.setDate(start.getDate() - (day - 1));
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return `${start.toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }
    return calendarCursor.toLocaleDateString([], { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' });
  }, [calendarCursor, calendarSubMode]);

  const handlePrevCalendar = () => {
    const d = new Date(calendarCursor);
    if (calendarSubMode === 'month') {
      d.setMonth(d.getMonth() - 1);
    } else if (calendarSubMode === 'week') {
      d.setDate(d.getDate() - 7);
    } else {
      d.setDate(d.getDate() - 1);
    }
    setCalendarCursor(d);
  };

  const handleNextCalendar = () => {
    const d = new Date(calendarCursor);
    if (calendarSubMode === 'month') {
      d.setMonth(d.getMonth() + 1);
    } else if (calendarSubMode === 'week') {
      d.setDate(d.getDate() + 7);
    } else {
      d.setDate(d.getDate() + 1);
    }
    setCalendarCursor(d);
  };

  const handleTodayCalendar = () => {
    setCalendarCursor(new Date());
  };

  // Calendar Days Grid Calculation (Monday-Sunday)
  const monthDays = useMemo(() => {
    const year = calendarCursor.getFullYear();
    const month = calendarCursor.getMonth();

    const firstDayIndex = new Date(year, month, 1).getDay(); // 0 is Sun
    const adjustedFirstDay = firstDayIndex === 0 ? 6 : firstDayIndex - 1; // 0 is Mon, 6 is Sun
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();

    const prevMonthDays = new Date(year, month, 0).getDate();

    const days = [];

    // Prev month padding
    for (let i = adjustedFirstDay - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({ dayNumber: d, dateStr, isCurrentMonth: false });
    }

    // Current month days
    for (let d = 1; d <= totalDaysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({ dayNumber: d, dateStr, isCurrentMonth: true });
    }

    // Next month padding to complete 35 or 42 cells
    const remaining = 42 - days.length;
    for (let d = 1; d <= remaining && days.length < 42; d++) {
      const dateStr = `${year}-${String(month + 2).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({ dayNumber: d, dateStr, isCurrentMonth: false });
    }

    return days;
  }, [calendarCursor]);

  // Map appointments to dateStr for rapid calendar lookup
  const appointmentsByDate = useMemo(() => {
    const map = {};
    appointments.forEach((apt) => {
      const d = apt.appointment?.date;
      if (d) {
        if (!map[d]) map[d] = [];
        map[d].push(apt);
      }
    });
    return map;
  }, [appointments]);

  // Color badge helpers
  const getBadgeColors = (badgeColor) => {
    switch (badgeColor) {
      case 'green':
        return { bg: '#ecfccb', text: '#4d7c0f', border: '#d9f99d' };
      case 'amber':
        return { bg: '#fef3c7', text: '#b45309', border: '#fde68a' };
      case 'orange':
        return { bg: '#ffedd5', text: '#c2410c', border: '#fed7aa' };
      case 'red':
        return { bg: '#fee2e2', text: '#b91c1c', border: '#fecaca' };
      default:
        return { bg: '#f3f4f6', text: '#4b5563', border: '#e5e7eb' };
    }
  };

  return (
    <div className="ar-appointments-dashboard" style={{ maxWidth: '1440px', margin: '0 auto' }}>
      {/* Top Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '24px',
          flexWrap: 'wrap',
          gap: '16px',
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
              OPERATIONS & SUPPLIER RELATIONS
            </span>
          </div>
          <h1
            style={{
              margin: '4px 0 0',
              fontSize: '26px',
              fontWeight: 800,
              color: '#111827',
              letterSpacing: '-0.02em',
            }}
          >
            Appointments & Supplier Meetings
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#6b7280' }}>
            Manage supplier visits, meetings, follow-ups and business discussions.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={fetchAppointments}
            disabled={loading}
            style={{
              padding: '9px 14px',
              borderRadius: '10px',
              border: '1px solid #d1d5db',
              background: '#ffffff',
              color: '#374151',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
            title="Refresh appointments"
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenNewModal()}
            style={{
              padding: '10px 20px',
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
              boxShadow: '0 4px 14px rgba(140, 179, 36, 0.4)',
            }}
          >
            <Plus size={16} />
            <span>+ New Appointment</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Cards - 6 Core Operational Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        {/* 1. TODAY'S APPOINTMENTS */}
        <div
          onClick={() => setStatusFilter(statusFilter === 'TODAY' ? 'ALL' : 'TODAY')}
          style={{
            background: '#ffffff',
            borderRadius: '16px',
            padding: '18px 20px',
            border: statusFilter === 'TODAY' ? '2px solid #8cb324' : '1px solid #e5e7eb',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#658217', letterSpacing: '0.05em' }}>
              TODAY'S APPOINTMENTS
            </span>
            <Calendar size={18} color="#8cb324" />
          </div>
          <div style={{ fontSize: '28px', fontWeight: 900, color: '#111827', margin: '8px 0 2px' }}>
            {stats.today || 0}
          </div>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>Scheduled for today</div>
        </div>

        {/* 2. UPCOMING */}
        <div
          onClick={() => setStatusFilter(statusFilter === 'UPCOMING' ? 'ALL' : 'UPCOMING')}
          style={{
            background: '#ffffff',
            borderRadius: '16px',
            padding: '18px 20px',
            border: statusFilter === 'UPCOMING' ? '2px solid #0284c7' : '1px solid #e5e7eb',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#0369a1', letterSpacing: '0.05em' }}>
              UPCOMING
            </span>
            <Clock size={18} color="#0284c7" />
          </div>
          <div style={{ fontSize: '28px', fontWeight: 900, color: '#111827', margin: '8px 0 2px' }}>
            {stats.upcoming || 0}
          </div>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>Future supplier visits</div>
        </div>

        {/* 3. ACTIVE MEETING */}
        <div
          onClick={() => setStatusFilter(statusFilter === 'IN_PROGRESS' ? 'ALL' : 'IN_PROGRESS')}
          style={{
            background: activeMeeting ? '#f0fdf4' : '#ffffff',
            borderRadius: '16px',
            padding: '18px 20px',
            border:
              activeMeeting
                ? '2px solid #22c55e'
                : statusFilter === 'IN_PROGRESS'
                ? '2px solid #16a34a'
                : '1px solid #e5e7eb',
            boxShadow: activeMeeting ? '0 4px 12px rgba(34, 197, 94, 0.2)' : '0 1px 3px rgba(0,0,0,0.05)',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                color: activeMeeting ? '#15803d' : '#16a34a',
                letterSpacing: '0.05em',
              }}
            >
              ACTIVE MEETING
            </span>
            <Play size={18} color="#16a34a" fill={activeMeeting ? '#16a34a' : 'none'} />
          </div>
          <div style={{ fontSize: '28px', fontWeight: 900, color: '#111827', margin: '8px 0 2px' }}>
            {activeMeeting ? 1 : (stats.activeMeeting || 0)}
          </div>
          <div style={{ fontSize: '12px', color: activeMeeting ? '#15803d' : '#6b7280', fontWeight: activeMeeting ? 600 : 400 }}>
            {activeMeeting ? `${activeMeeting.supplier?.supplierName || 'Meeting in session'}` : 'No meeting active'}
          </div>
        </div>

        {/* 4. NEEDS ATTENTION */}
        <div
          onClick={() => setStatusFilter(statusFilter === 'NEEDS_ATTENTION' ? 'ALL' : 'NEEDS_ATTENTION')}
          style={{
            background: stats.needsAttention > 0 ? '#fef2f2' : '#ffffff',
            borderRadius: '16px',
            padding: '18px 20px',
            border:
              statusFilter === 'NEEDS_ATTENTION'
                ? '2px solid #ef4444'
                : stats.needsAttention > 0
                ? '1px solid #fecaca'
                : '1px solid #e5e7eb',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                color: stats.needsAttention > 0 ? '#dc2626' : '#6b7280',
                letterSpacing: '0.05em',
              }}
            >
              NEEDS ATTENTION
            </span>
            <AlertTriangle size={18} color={stats.needsAttention > 0 ? '#dc2626' : '#9ca3af'} />
          </div>
          <div
            style={{
              fontSize: '28px',
              fontWeight: 900,
              color: stats.needsAttention > 0 ? '#dc2626' : '#111827',
              margin: '8px 0 2px',
            }}
          >
            {stats.needsAttention || 0}
          </div>
          <div style={{ fontSize: '12px', color: stats.needsAttention > 0 ? '#b91c1c' : '#6b7280' }}>
            Overdue or unresolved
          </div>
        </div>

        {/* 5. COMPLETED */}
        <div
          onClick={() => setStatusFilter(statusFilter === 'COMPLETED' ? 'ALL' : 'COMPLETED')}
          style={{
            background: '#ffffff',
            borderRadius: '16px',
            padding: '18px 20px',
            border: statusFilter === 'COMPLETED' ? '2px solid #16a34a' : '1px solid #e5e7eb',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#16a34a', letterSpacing: '0.05em' }}>
              COMPLETED
            </span>
            <CheckCircle2 size={18} color="#16a34a" />
          </div>
          <div style={{ fontSize: '28px', fontWeight: 900, color: '#111827', margin: '8px 0 2px' }}>
            {stats.completed || stats.completedMeetings || 0}
          </div>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>Concluded dossier history</div>
        </div>

        {/* 6. CANCELLED */}
        <div
          onClick={() => setStatusFilter(statusFilter === 'CANCELLED' ? 'ALL' : 'CANCELLED')}
          style={{
            background: '#ffffff',
            borderRadius: '16px',
            padding: '18px 20px',
            border: statusFilter === 'CANCELLED' ? '2px solid #6b7280' : '1px solid #e5e7eb',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#6b7280', letterSpacing: '0.05em' }}>
              CANCELLED
            </span>
            <XCircle size={18} color="#6b7280" />
          </div>
          <div style={{ fontSize: '28px', fontWeight: 900, color: '#111827', margin: '8px 0 2px' }}>
            {stats.cancelled || 0}
          </div>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>Cancelled appointments</div>
        </div>
      </div>

      {/* Control & Filter Toolbar */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          padding: '14px 18px',
          border: '1px solid #e5e7eb',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        {/* Left: Search input */}
        <div style={{ position: 'relative', minWidth: 0, flex: '1 1 240px' }}>
          <Search
            size={16}
            style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#9ca3af' }}
          />
          <input
            type="text"
            placeholder="Search supplier, company, contact person, or agenda..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px 9px 36px',
              borderRadius: '10px',
              border: '1px solid #e5e7eb',
              fontSize: '13px',
              outline: 'none',
              background: '#f9fafb',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Middle: Filter Dropdowns */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #d1d5db',
              fontSize: '13px',
              background: '#ffffff',
              color: '#374151',
              fontWeight: 500,
            }}
          >
            <option value="ALL">All Statuses</option>
            <option value="TODAY">Today's Visits</option>
            <option value="UPCOMING">Upcoming</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="NEEDS_ATTENTION">Needs Attention / Overdue</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          {/* Priority Filter */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #d1d5db',
              fontSize: '13px',
              background: '#ffffff',
              color: '#374151',
              fontWeight: 500,
            }}
          >
            <option value="ALL">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>

        {/* Right: View Toggle (List vs Calendar) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            background: '#f3f4f6',
            borderRadius: '10px',
            padding: '3px',
          }}
        >
          <button
            type="button"
            onClick={() => setViewMode('list')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '8px',
              border: 'none',
              background: viewMode === 'list' ? '#ffffff' : 'transparent',
              color: viewMode === 'list' ? '#111827' : '#6b7280',
              fontSize: '12px',
              fontWeight: viewMode === 'list' ? 700 : 500,
              cursor: 'pointer',
              boxShadow: viewMode === 'list' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
            }}
          >
            <List size={14} />
            <span>List</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '8px',
              border: 'none',
              background: viewMode === 'calendar' ? '#ffffff' : 'transparent',
              color: viewMode === 'calendar' ? '#111827' : '#6b7280',
              fontSize: '12px',
              fontWeight: viewMode === 'calendar' ? 700 : 500,
              cursor: 'pointer',
              boxShadow: viewMode === 'calendar' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
            }}
          >
            <Calendar size={14} />
            <span>Calendar</span>
          </button>
        </div>
      </div>

      {/* VIEW MODE 1: LIST / TABLE VIEW */}
      {viewMode === 'list' && (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e5e7eb',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            overflow: 'hidden',
          }}
        >
          <div className="ar-table-scroll">
            <table className="ar-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#fafbf7', borderBottom: '1px solid #e5e7eb', color: '#6b7280' }}>
                  <th style={{ padding: '12px 18px', fontWeight: 700, fontSize: '11px', letterSpacing: '0.05em' }}>
                    DATE & TIME
                  </th>
                  <th style={{ padding: '12px 18px', fontWeight: 700, fontSize: '11px', letterSpacing: '0.05em' }}>
                    SUPPLIER
                  </th>
                  <th style={{ padding: '12px 18px', fontWeight: 700, fontSize: '11px', letterSpacing: '0.05em' }}>
                    CONTACT
                  </th>
                  <th style={{ padding: '12px 18px', fontWeight: 700, fontSize: '11px', letterSpacing: '0.05em' }}>
                    BUSINESS / COMPANY
                  </th>
                  <th style={{ padding: '12px 18px', fontWeight: 700, fontSize: '11px', letterSpacing: '0.05em' }}>
                    PURPOSE / TITLE
                  </th>
                  <th style={{ padding: '12px 18px', fontWeight: 700, fontSize: '11px', letterSpacing: '0.05em' }}>
                    COUNTDOWN
                  </th>
                  <th style={{ padding: '12px 18px', fontWeight: 700, fontSize: '11px', letterSpacing: '0.05em' }}>
                    STATUS
                  </th>
                  <th style={{ padding: '12px 18px', fontWeight: 700, fontSize: '11px', letterSpacing: '0.05em', textAlign: 'right' }}>
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody>
                {appointments.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '48px 20px', textAlign: 'center', color: '#6b7280' }}>
                      <div style={{ marginBottom: '8px' }}>
                        <CalendarDays size={36} color="#d1d5db" />
                      </div>
                      <strong style={{ display: 'block', fontSize: '15px', color: '#374151' }}>
                        No appointments found
                      </strong>
                      <p style={{ margin: '4px 0 16px', fontSize: '13px' }}>
                        Schedule a meeting with a supplier or adjust your search filter.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleOpenNewModal()}
                        style={{
                          padding: '8px 18px',
                          borderRadius: '8px',
                          border: 'none',
                          background: '#8cb324',
                          color: '#ffffff',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        + Schedule Appointment
                      </button>
                    </td>
                  </tr>
                ) : (
                  appointments.map((apt) => {
                    const colors = getBadgeColors(apt.countdown?.badgeColor);
                    const isMeetingActive = apt.meeting?.status === 'IN_PROGRESS';

                    return (
                      <tr
                        key={apt._id}
                        style={{
                          borderBottom: '1px solid #f3f4f6',
                          transition: 'background 0.15s ease',
                          background: isMeetingActive ? '#fafdf2' : '#ffffff',
                        }}
                        onMouseEnter={(e) => {
                          if (!isMeetingActive) e.currentTarget.style.background = '#fafbf7';
                        }}
                        onMouseLeave={(e) => {
                          if (!isMeetingActive) e.currentTarget.style.background = '#ffffff';
                        }}
                      >
                        {/* DATE & TIME */}
                        <td style={{ padding: '14px 18px' }}>
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: 800,
                              color: '#658217',
                              letterSpacing: '0.05em',
                              display: 'block',
                            }}
                          >
                            {apt.appointmentSerial}
                          </span>
                          <strong style={{ fontSize: '13px', color: '#111827' }}>
                            {apt.appointment?.date}
                          </strong>
                          <div style={{ fontSize: '12px', color: '#6b7280' }}>
                            {apt.appointment?.startTime} – {apt.appointment?.endTime}
                          </div>
                        </td>

                        {/* SUPPLIER */}
                        <td style={{ padding: '14px 18px' }}>
                          <strong style={{ color: '#111827', fontSize: '13px' }}>
                            {apt.supplier?.supplierName}
                          </strong>
                          {apt.supplier?.category && (
                            <span
                              style={{
                                display: 'block',
                                fontSize: '11px',
                                color: '#6b7280',
                              }}
                            >
                              {apt.supplier.category}
                            </span>
                          )}
                        </td>

                        {/* CONTACT */}
                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ color: '#374151', fontWeight: 600 }}>
                            {apt.supplier?.contactPerson || '—'}
                          </div>
                          {apt.supplier?.phone && (
                            <div style={{ fontSize: '11px', color: '#6b7280' }}>
                              {apt.supplier.phone}
                            </div>
                          )}
                        </td>

                        {/* BUSINESS / COMPANY */}
                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ color: '#374151' }}>
                            {apt.supplier?.companyName || '—'}
                          </div>
                          <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                            {apt.supplier?.city ? `${apt.supplier.city}, ${apt.supplier.state || ''}` : ''}
                          </div>
                        </td>

                        {/* PURPOSE / TITLE */}
                        <td style={{ padding: '14px 18px', maxWidth: '240px' }}>
                          <div
                            style={{
                              fontWeight: 600,
                              color: '#111827',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {apt.appointment?.title}
                          </div>
                          {apt.appointment?.purpose && (
                            <div
                              style={{
                                fontSize: '12px',
                                color: '#6b7280',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {apt.appointment.purpose}
                            </div>
                          )}
                        </td>

                        {/* COUNTDOWN BADGE */}
                        <td style={{ padding: '14px 18px' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              background: colors.bg,
                              color: colors.text,
                              border: `1px solid ${colors.border}`,
                              fontSize: '11px',
                              fontWeight: 800,
                              letterSpacing: '0.02em',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {apt.countdown?.text || apt.dynamicStatus}
                          </span>
                        </td>

                        {/* STATUS */}
                        <td style={{ padding: '14px 18px' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              background:
                                apt.dynamicStatus === 'COMPLETED'
                                  ? '#ecfccb'
                                  : apt.dynamicStatus === 'CANCELLED'
                                  ? '#f3f4f6'
                                  : apt.dynamicStatus === 'MISSED'
                                  ? '#fee2e2'
                                  : '#e0f2fe',
                              color:
                                apt.dynamicStatus === 'COMPLETED'
                                  ? '#4d7c0f'
                                  : apt.dynamicStatus === 'CANCELLED'
                                  ? '#6b7280'
                                  : apt.dynamicStatus === 'MISSED'
                                  ? '#b91c1c'
                                  : '#0369a1',
                              fontSize: '11px',
                              fontWeight: 800,
                            }}
                          >
                            {apt.dynamicStatus}
                          </span>
                        </td>

                        {/* ACTIONS */}
                        <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            {/* If Meeting is Active: Show Meeting Active / Timer action */}
                            {isMeetingActive && (
                              <button
                                type="button"
                                onClick={() => setSelectedAppointment(apt)}
                                title="Open Active Meeting Timer"
                                style={{
                                  border: '1px solid #86efac',
                                  background: '#f0fdf4',
                                  color: '#166534',
                                  padding: '5px 10px',
                                  borderRadius: '6px',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  fontSize: '11px',
                                  fontWeight: 800,
                                }}
                              >
                                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
                                Active
                              </button>
                            )}

                            {/* Start Meeting Button if eligible and not started */}
                            {apt.dynamicStatus !== 'COMPLETED' &&
                              apt.dynamicStatus !== 'CANCELLED' &&
                              (!apt.meeting?.status || apt.meeting?.status === 'NOT_STARTED') &&
                              !isMeetingActive && (
                                <button
                                  type="button"
                                  onClick={() => handleStartMeetingClick(apt)}
                                  title="Start Meeting"
                                  style={{
                                    border: 'none',
                                    background: '#ecfccb',
                                    color: '#4d7c0f',
                                    padding: '5px 8px',
                                    borderRadius: '6px',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                  }}
                                >
                                  <Play size={12} fill="#4d7c0f" /> Start
                                </button>
                              )}

                            {/* View Dossier Button */}
                            <button
                              type="button"
                              onClick={() => setSelectedAppointment(apt)}
                              title="View Details"
                              style={{
                                border: '1px solid #e5e7eb',
                                background: '#ffffff',
                                color: '#374151',
                                padding: '5px',
                                borderRadius: '6px',
                                cursor: 'pointer',
                              }}
                            >
                              <Eye size={14} />
                            </button>

                            {/* Edit Button - only if uncompleted & uncancelled */}
                            {apt.dynamicStatus !== 'COMPLETED' && apt.dynamicStatus !== 'CANCELLED' && (
                              <button
                                type="button"
                                onClick={() => handleEditAppointment(apt)}
                                title="Edit Appointment"
                                style={{
                                  border: '1px solid #e5e7eb',
                                  background: '#ffffff',
                                  color: '#374151',
                                  padding: '5px',
                                  borderRadius: '6px',
                                  cursor: 'pointer',
                                }}
                              >
                                <Edit2 size={14} />
                              </button>
                            )}

                            {/* Cancel Appointment Button - strictly if unstarted and not already cancelled/completed */}
                            {apt.dynamicStatus !== 'COMPLETED' &&
                              apt.dynamicStatus !== 'CANCELLED' &&
                              (!apt.meeting?.status || apt.meeting?.status === 'NOT_STARTED') && (
                                <button
                                  type="button"
                                  onClick={() => handleCancelAppointment(apt)}
                                  title="Cancel Appointment"
                                  style={{
                                    border: '1px solid #e5e7eb',
                                    background: '#ffffff',
                                    color: '#6b7280',
                                    padding: '5px',
                                    borderRadius: '6px',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <XCircle size={14} />
                                </button>
                              )}

                            {/* Delete */}
                            <button
                              type="button"
                              onClick={() => handleQuickDelete(apt)}
                              title="Delete Record"
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: '#ef4444',
                                padding: '5px',
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW MODE 2: CALENDAR VIEW */}
      {viewMode === 'calendar' && (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e5e7eb',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            overflow: 'hidden',
          }}
        >
          {/* Calendar Header with Navigation & Submode Toggles */}
          <div
            style={{
              padding: '16px 20px',
              borderBottom: '1px solid #e5e7eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
              background: '#fafbf7',
            }}
          >
            {/* Title & Navigation */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#111827' }}>
                {calendarTitle}
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button
                  type="button"
                  onClick={handlePrevCalendar}
                  style={{
                    border: '1px solid #d1d5db',
                    background: '#ffffff',
                    borderRadius: '6px',
                    width: '30px',
                    height: '30px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: '#374151',
                  }}
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={handleTodayCalendar}
                  style={{
                    border: '1px solid #d1d5db',
                    background: '#ffffff',
                    borderRadius: '6px',
                    padding: '0 10px',
                    height: '30px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    color: '#374151',
                  }}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={handleNextCalendar}
                  style={{
                    border: '1px solid #d1d5db',
                    background: '#ffffff',
                    borderRadius: '6px',
                    width: '30px',
                    height: '30px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: '#374151',
                  }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            {/* Submode Buttons: Month / Week / Day */}
            <div
              style={{
                display: 'flex',
                background: '#f3f4f6',
                borderRadius: '8px',
                padding: '3px',
              }}
            >
              {['month', 'week', 'day'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCalendarSubMode(mode)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '6px',
                    border: 'none',
                    background: calendarSubMode === mode ? '#ffffff' : 'transparent',
                    color: calendarSubMode === mode ? '#111827' : '#6b7280',
                    fontSize: '12px',
                    fontWeight: calendarSubMode === mode ? 700 : 500,
                    cursor: 'pointer',
                    textTransform: 'capitalize',
                  }}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Month Submode */}
          {calendarSubMode === 'month' && (
            <div className="ar-table-scroll">
              <div style={{ minWidth: '680px' }}>
              {/* Day Name Header Row */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(7, 1fr)',
                  borderBottom: '1px solid #e5e7eb',
                  background: '#f9fafb',
                  textAlign: 'center',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#6b7280',
                  padding: '8px 0',
                }}
              >
                <div>MON</div>
                <div>TUE</div>
                <div>WED</div>
                <div>THU</div>
                <div>FRI</div>
                <div>SAT</div>
                <div>SUN</div>
              </div>

              {/* 42-cell Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(7, 1fr)',
                  gridAutoRows: 'minmax(110px, 1fr)',
                }}
              >
                {monthDays.map((cell, idx) => {
                  const dayApts = appointmentsByDate[cell.dateStr] || [];
                  const isToday =
                    cell.dateStr === new Date().toISOString().split('T')[0];

                  return (
                    <div
                      key={idx}
                      onClick={() => handleOpenNewModal(cell.dateStr)}
                      style={{
                        borderRight: (idx + 1) % 7 === 0 ? 'none' : '1px solid #f3f4f6',
                        borderBottom: '1px solid #f3f4f6',
                        padding: '8px',
                        background: cell.isCurrentMonth
                          ? isToday
                            ? '#fafdf2'
                            : '#ffffff'
                          : '#fafafa',
                        cursor: 'pointer',
                        transition: 'background 0.15s ease',
                        position: 'relative',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = '#f9fafb';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = cell.isCurrentMonth
                          ? isToday
                            ? '#fafdf2'
                            : '#ffffff'
                          : '#fafafa';
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '6px',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: isToday ? 900 : 700,
                            color: isToday
                              ? '#ffffff'
                              : cell.isCurrentMonth
                              ? '#1f2937'
                              : '#9ca3af',
                            background: isToday ? '#8cb324' : 'transparent',
                            borderRadius: '50%',
                            width: '22px',
                            height: '22px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {cell.dayNumber}
                        </span>
                        {dayApts.length > 0 && (
                          <span style={{ fontSize: '10px', color: '#658217', fontWeight: 800 }}>
                            {dayApts.length} {dayApts.length === 1 ? 'visit' : 'visits'}
                          </span>
                        )}
                      </div>

                      {/* Appointment Event Chips */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {dayApts.slice(0, 3).map((apt) => {
                          const colors = getBadgeColors(apt.countdown?.badgeColor);
                          return (
                            <div
                              key={apt._id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedAppointment(apt);
                              }}
                              style={{
                                padding: '3px 6px',
                                borderRadius: '4px',
                                background: colors.bg,
                                border: `1px solid ${colors.border}`,
                                color: colors.text,
                                fontSize: '11px',
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                cursor: 'pointer',
                              }}
                              title={`${apt.appointment?.startTime} - ${apt.supplier?.supplierName}: ${apt.appointment?.title}`}
                            >
                              <span style={{ opacity: 0.85, marginRight: '4px', fontWeight: 600 }}>
                                {apt.appointment?.startTime}
                              </span>
                              <span>{apt.supplier?.supplierName}</span>
                            </div>
                          );
                        })}
                        {dayApts.length > 3 && (
                          <div style={{ fontSize: '10px', color: '#6b7280', fontWeight: 700, paddingLeft: '4px' }}>
                            +{dayApts.length - 3} more
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              </div>
            </div>
          )}

          {/* Week & Day Submodes */}
          {calendarSubMode !== 'month' && (
            <div style={{ padding: '32px 24px', textAlign: 'center' }}>
              <CalendarDays size={32} color="#8cb324" style={{ marginBottom: '8px' }} />
              <h4 style={{ margin: '0 0 6px', fontSize: '16px', fontWeight: 800, color: '#111827' }}>
                {calendarTitle}
              </h4>
              <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#6b7280' }}>
                Showing scheduled appointments for this time range.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: '14px', textAlign: 'left' }}>
                {appointments.map((apt) => (
                  <div
                    key={apt._id}
                    onClick={() => setSelectedAppointment(apt)}
                    style={{
                      border: '1px solid #e5e7eb',
                      borderRadius: '12px',
                      padding: '14px',
                      background: '#fafbf7',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontSize: '11px', fontWeight: 800, color: '#658217' }}>
                        {apt.appointment?.date} • {apt.appointment?.startTime}
                      </span>
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          padding: '2px 6px',
                          borderRadius: '4px',
                          background: '#ecfccb',
                          color: '#4d7c0f',
                        }}
                      >
                        {apt.appointment?.priority}
                      </span>
                    </div>
                    <strong style={{ fontSize: '14px', color: '#111827', display: 'block' }}>
                      {apt.supplier?.supplierName}
                    </strong>
                    <div style={{ fontSize: '12px', color: '#4b5563', marginTop: '2px' }}>
                      {apt.appointment?.title}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <NewAppointmentModal
        key={newModalOpen ? (editingAppointment ? `edit-${editingAppointment._id}` : `new-${initialModalDate || 'clean'}`) : 'closed'}
        isOpen={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        onSaved={handleSavedAppointment}
        editAppointment={editingAppointment}
        initialDate={initialModalDate}
      />

      <StartMeetingModal
        isOpen={Boolean(startMeetingTarget)}
        onClose={() => setStartMeetingTarget(null)}
        appointment={startMeetingTarget}
        onMeetingStarted={handleMeetingStarted}
      />

      <AppointmentDetailModal
        isOpen={Boolean(selectedAppointment)}
        onClose={() => setSelectedAppointment(null)}
        appointment={selectedAppointment}
        onEdit={(apt) => {
          setSelectedAppointment(null);
          handleEditAppointment(apt);
        }}
        onStartMeeting={(apt) => {
          handleStartMeetingClick(apt);
        }}
        onUpdated={(updated) => {
          setSelectedAppointment(updated);
          fetchAppointments();
        }}
        onDeleted={() => {
          setSelectedAppointment(null);
          fetchAppointments();
        }}
      />

      {/* Custom Application-Themed Delete Confirmation Modal (No Native window.confirm) */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'rgba(17, 24, 39, 0.6)',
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
              padding: '22px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              borderTop: '6px solid #ef4444',
              fontFamily: 'inherit',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  background: '#fee2e2',
                  color: '#dc2626',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Trash2 size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#111827' }}>
                  Delete Appointment Record?
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#6b7280' }}>
                  Permanent removal from operational dossier
                </p>
              </div>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <strong style={{ display: 'block', fontSize: '15px', color: '#111827', marginBottom: '4px' }}>
                {deleteTarget.supplier?.supplierName}
              </strong>
              <p style={{ margin: 0, fontSize: '13px', color: '#4b5563', lineHeight: 1.5 }}>
                Are you sure you want to permanently delete this appointment record? This action cannot be undone.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={actionSubmitting}
                style={{
                  padding: '9px 16px',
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
                onClick={handleConfirmDelete}
                disabled={actionSubmitting}
                style={{
                  padding: '9px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {actionSubmitting ? 'Deleting...' : 'Delete Record'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Application-Themed Cancel Appointment Modal (No Native window.prompt) */}
      {cancelTarget && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'rgba(17, 24, 39, 0.6)',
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
              maxWidth: '460px',
              width: '100%',
              maxHeight: 'calc(100dvh - 24px)',
              overflowY: 'auto',
              padding: '22px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              borderTop: '6px solid #f59e0b',
              fontFamily: 'inherit',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  background: '#fef3c7',
                  color: '#b45309',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <XCircle size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#111827' }}>
                  Cancel Supplier Appointment
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#6b7280' }}>
                  Update appointment status to Cancelled
                </p>
              </div>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <strong style={{ display: 'block', fontSize: '15px', color: '#111827', marginBottom: '2px' }}>
                {cancelTarget.supplier?.supplierName}
              </strong>
              <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '12px' }}>
                {cancelTarget.appointment?.title} • {cancelTarget.appointment?.date} ({cancelTarget.appointment?.startTime})
              </div>

              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#374151', marginBottom: '6px' }}>
                Cancellation Reason (Optional)
              </label>
              <textarea
                rows={2}
                value={cancelReasonText}
                onChange={(e) => setCancelReasonText(e.target.value)}
                placeholder="e.g. Supplier requested reschedule / flight delayed..."
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '10px',
                  border: '1px solid #d1d5db',
                  fontSize: '13px',
                  fontFamily: 'inherit',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                disabled={actionSubmitting}
                style={{
                  padding: '9px 16px',
                  borderRadius: '10px',
                  border: '1px solid #d1d5db',
                  background: '#ffffff',
                  color: '#374151',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Keep Appointment
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={actionSubmitting}
                style={{
                  padding: '9px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#c2410c',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {actionSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
