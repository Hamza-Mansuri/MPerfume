import Appointment from '../models/Appointment.js';
import CnoSample from '../models/CnoSample.js';

// Timezone and date helpers (Asia/Kolkata +05:30 default for Motiwala Perfumes)
export function getNowInKolkata(date = new Date()) {
  const d = new Date(date);
  // Returns Date object adjusted to local / Kolkata context
  return d;
}

export function parseAppointmentDateTime(dateStr, timeStr) {
  if (!dateStr) return null;
  // Clean date YYYY-MM-DD
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return null;

  let hours = 0;
  let minutes = 0;

  if (timeStr) {
    const raw = timeStr.trim();
    const isPM = /pm/i.test(raw);
    const isAM = /am/i.test(raw);
    const cleaned = raw.replace(/[^\d:]/g, '');
    const parts = cleaned.split(':').map(Number);
    hours = parts[0] || 0;
    minutes = parts[1] || 0;

    if (isPM && hours < 12) hours += 12;
    if (isAM && hours === 12) hours = 0;
  }

  // Create local Date instance
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

export function calculateDurationMinutes(startTimeStr, endTimeStr) {
  if (!startTimeStr || !endTimeStr) return 60;
  const start = parseAppointmentDateTime('2026-01-01', startTimeStr);
  const end = parseAppointmentDateTime('2026-01-01', endTimeStr);
  if (!start || !end) return 60;
  let diff = (end.getTime() - start.getTime()) / 60000;
  if (diff <= 0) diff += 24 * 60; // Next day wrap
  return Math.max(15, Math.round(diff));
}

export function computeCountdownAndStatus(apt, now = new Date()) {
  const nowMs = now.getTime();
  const appointmentDate = apt.appointment?.date || '';
  const startTimeStr = apt.appointment?.startTime || '09:00 AM';
  const endTimeStr = apt.appointment?.endTime || '10:00 AM';

  const scheduledStart = parseAppointmentDateTime(appointmentDate, startTimeStr);
  const scheduledEnd = parseAppointmentDateTime(appointmentDate, endTimeStr);

  const meetingStatus = apt.meeting?.status || 'NOT_STARTED';
  const baseStatus = apt.status || 'UPCOMING';

  let currentStatus = baseStatus;
  let countdown = {
    text: '',
    badgeColor: 'green', // 'green' | 'amber' | 'orange' | 'red' | 'blue' | 'gray'
    type: 'UPCOMING',
    remainingMinutes: 0,
  };

  // 1. Explicit CANCELLED
  if (baseStatus === 'CANCELLED') {
    return {
      status: 'CANCELLED',
      countdown: { text: 'CANCELLED', badgeColor: 'gray', type: 'CANCELLED' },
    };
  }

  // 2. Active or Snoozed Meeting
  if (meetingStatus === 'IN_PROGRESS' || meetingStatus === 'SNOOZED' || meetingStatus === 'TIME_OVER') {
    const endMs = apt.meeting?.scheduledEndAt ? new Date(apt.meeting.scheduledEndAt).getTime() : 0;
    const remainingMs = endMs - nowMs;
    const remainingMins = Math.round(remainingMs / 60000);

    if (remainingMs <= 0) {
      return {
        status: 'MEETING_OVER',
        countdown: {
          text: 'MEETING TIME OVER',
          badgeColor: 'red',
          type: 'TIME_OVER',
          remainingMinutes: 0,
          remainingMs: 0,
        },
      };
    }

    const h = Math.floor(remainingMs / 3600000);
    const m = Math.floor((remainingMs % 3600000) / 60000);
    const s = Math.floor((remainingMs % 60000) / 1000);
    const timeFormatted = h > 0
      ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

    if (meetingStatus === 'SNOOZED') {
      return {
        status: 'SNOOZED',
        countdown: {
          text: `SNOOZED • ${timeFormatted}`,
          badgeColor: 'orange',
          type: 'SNOOZED',
          remainingMinutes: remainingMins,
          remainingMs,
        },
      };
    }

    let color = 'green';
    if (remainingMins <= 5) color = 'red';
    else if (remainingMins <= 15) color = 'orange';

    return {
      status: 'IN_PROGRESS',
      countdown: {
        text: `IN PROGRESS • ${timeFormatted}`,
        badgeColor: color,
        type: 'IN_PROGRESS',
        remainingMinutes: remainingMins,
        remainingMs,
      },
    };
  }

  // 3. Completed
  if (baseStatus === 'COMPLETED' || meetingStatus === 'COMPLETED') {
    return {
      status: 'COMPLETED',
      countdown: { text: 'COMPLETED', badgeColor: 'green', type: 'COMPLETED' },
    };
  }

  // 4. Calculate based on scheduled date and time
  if (!scheduledStart) {
    return {
      status: baseStatus,
      countdown: { text: baseStatus, badgeColor: 'gray', type: baseStatus },
    };
  }

  const diffMs = scheduledStart.getTime() - nowMs;
  const diffDays = Math.floor(diffMs / (24 * 3600 * 1000));
  const diffHours = Math.floor((diffMs % (24 * 3600 * 1000)) / (3600 * 1000));
  const diffMinutes = Math.floor((diffMs % (3600 * 1000)) / 60000);

  // Check today date match
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const isToday = appointmentDate === todayStr;

  if (diffMs > 0) {
    if (diffDays >= 3) {
      currentStatus = 'UPCOMING';
      countdown = {
        text: `${diffDays} DAYS LEFT`,
        badgeColor: 'green',
        type: 'UPCOMING',
        remainingMinutes: Math.round(diffMs / 60000),
      };
    } else if (diffDays >= 1) {
      currentStatus = 'UPCOMING';
      countdown = {
        text: diffDays === 1 ? `1 DAY ${Math.max(0, diffHours)}H LEFT` : `${diffDays} DAYS LEFT`,
        badgeColor: 'amber',
        type: 'UPCOMING',
        remainingMinutes: Math.round(diffMs / 60000),
      };
    } else {
      // Within 24 hours / today
      currentStatus = isToday ? 'TODAY' : 'UPCOMING';
      if (diffHours > 0) {
        countdown = {
          text: `TODAY • ${diffHours}H ${diffMinutes}M LEFT`,
          badgeColor: 'orange',
          type: 'TODAY',
          remainingMinutes: Math.round(diffMs / 60000),
        };
      } else if (diffMinutes > 0) {
        countdown = {
          text: `TODAY • ${diffMinutes} MIN LEFT`,
          badgeColor: 'orange',
          type: 'TODAY',
          remainingMinutes: diffMinutes,
        };
      } else {
        countdown = {
          text: 'STARTING NOW',
          badgeColor: 'orange',
          type: 'STARTING_NOW',
          remainingMinutes: 0,
        };
      }
    }
  } else {
    // Scheduled start is in past
    const endMs = scheduledEnd ? scheduledEnd.getTime() : scheduledStart.getTime() + 3600000;
    if (nowMs <= endMs) {
      // In the scheduled appointment slot
      currentStatus = 'TODAY';
      countdown = {
        text: 'TIME TO MEET',
        badgeColor: 'orange',
        type: 'DUE_NOW',
      };
    } else {
      // Overdue / past
      currentStatus = 'MISSED';
      countdown = {
        text: 'OVERDUE / MISSED',
        badgeColor: 'red',
        type: 'MISSED',
      };
    }
  }

  return { status: currentStatus, countdown };
}

// Generate serial: APT-YYYY-XXXX
async function generateAppointmentSerial() {
  const currentYear = new Date().getFullYear();
  const prefix = `APT-${currentYear}-`;
  const regex = new RegExp(`^APT-${currentYear}-(\\d{4})$`);

  const latest = await Appointment.findOne({ appointmentSerial: { $regex: regex } })
    .sort({ appointmentSerial: -1 })
    .lean();

  let nextSeq = 1;
  if (latest && latest.appointmentSerial) {
    const match = latest.appointmentSerial.match(regex);
    if (match && match[1]) {
      nextSeq = parseInt(match[1], 10) + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

// GET /api/appointments
export async function getAppointments(req, res) {
  try {
    const { q, status, priority, supplier, view, startDate, endDate } = req.query;
    const filter = {};

    if (priority && priority !== 'ALL') {
      filter['appointment.priority'] = priority;
    }

    if (supplier && supplier !== 'ALL') {
      filter['supplier.supplierName'] = { $regex: new RegExp(supplier.trim(), 'i') };
    }

    if (startDate && endDate) {
      filter['appointment.date'] = { $gte: startDate, $lte: endDate };
    }

    let appointments = await Appointment.find(filter).sort({ 'appointment.date': 1, 'appointment.startTime': 1 }).lean();

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // Get start & end of current week (Monday to Sunday)
    const dayOfWeek = now.getDay() || 7; // 1 (Mon) - 7 (Sun)
    const monday = new Date(now);
    monday.setDate(now.getDate() - (dayOfWeek - 1));
    const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const sundayStr = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;

    let todayCount = 0;
    let upcomingCount = 0;
    let thisWeekCount = 0;
    let needsAttentionCount = 0;
    let meetingsCompletedCount = 0;
    let cancelledCount = 0;
    let activeMeeting = null;

    // Enhance each appointment with computed live status & countdown
    const enhancedAppointments = appointments.map((item) => {
      const computed = computeCountdownAndStatus(item, now);
      const dynamicStatus = computed.status;
      const countdown = computed.countdown;

      // Stats calculation
      if (item.meeting?.status === 'IN_PROGRESS' || item.meeting?.status === 'SNOOZED' || countdown.type === 'TIME_OVER') {
        if (!activeMeeting) {
          activeMeeting = { ...item, dynamicStatus, countdown };
        }
      }

      if (dynamicStatus === 'TODAY' || item.appointment?.date === todayStr) {
        todayCount++;
      }
      if (dynamicStatus === 'UPCOMING' && item.appointment?.date > todayStr) {
        upcomingCount++;
      }
      if (item.appointment?.date >= mondayStr && item.appointment?.date <= sundayStr) {
        thisWeekCount++;
      }
      if (dynamicStatus === 'MISSED' || countdown.type === 'TIME_OVER' || (item.appointment?.priority === 'URGENT' && dynamicStatus !== 'COMPLETED')) {
        needsAttentionCount++;
      }
      if (dynamicStatus === 'COMPLETED' || item.meeting?.status === 'COMPLETED') {
        meetingsCompletedCount++;
      }
      if (dynamicStatus === 'CANCELLED' || item.status === 'CANCELLED') {
        cancelledCount++;
      }

      return {
        ...item,
        dynamicStatus,
        countdown,
      };
    });

    // Client-side text search if `q` was supplied
    let result = enhancedAppointments;
    if (q && q.trim()) {
      const term = q.trim().toLowerCase();
      result = result.filter((item) => {
        return (
          (item.appointmentSerial || '').toLowerCase().includes(term) ||
          (item.supplier?.supplierName || '').toLowerCase().includes(term) ||
          (item.supplier?.companyName || '').toLowerCase().includes(term) ||
          (item.supplier?.contactPerson || '').toLowerCase().includes(term) ||
          (item.appointment?.title || '').toLowerCase().includes(term) ||
          (item.appointment?.purpose || '').toLowerCase().includes(term)
        );
      });
    }

    // Filter by dynamic status if requested
    if (status && status !== 'ALL') {
      if (status === 'TODAY') {
        result = result.filter((item) => item.dynamicStatus === 'TODAY' || item.appointment?.date === todayStr);
      } else if (status === 'UPCOMING') {
        result = result.filter((item) => item.dynamicStatus === 'UPCOMING');
      } else if (status === 'IN_PROGRESS') {
        result = result.filter((item) => item.dynamicStatus === 'IN_PROGRESS');
      } else if (status === 'COMPLETED') {
        result = result.filter((item) => item.dynamicStatus === 'COMPLETED');
      } else if (status === 'NEEDS_ATTENTION' || status === 'MISSED') {
        result = result.filter((item) => item.dynamicStatus === 'MISSED' || item.countdown?.type === 'TIME_OVER');
      } else if (status === 'CANCELLED') {
        result = result.filter((item) => item.dynamicStatus === 'CANCELLED');
      }
    }

    res.json({
      success: true,
      appointments: result,
      total: result.length,
      stats: {
        today: todayCount,
        upcoming: upcomingCount,
        activeMeeting: activeMeeting ? 1 : 0,
        thisWeek: thisWeekCount,
        needsAttention: needsAttentionCount,
        completed: meetingsCompletedCount,
        completedMeetings: meetingsCompletedCount,
        cancelled: cancelledCount,
        totalAppointments: appointments.length,
      },
      activeMeeting,
    });
  } catch (error) {
    console.error('Error fetching appointments:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// GET /api/appointments/active-meeting
export async function getActiveMeeting(req, res) {
  try {
    const active = await Appointment.findOne({
      'meeting.status': { $in: ['IN_PROGRESS', 'TIME_OVER', 'SNOOZED'] },
    }).lean();

    if (!active) {
      return res.json({ success: true, activeMeeting: null });
    }

    const computed = computeCountdownAndStatus(active, new Date());
    res.json({
      success: true,
      activeMeeting: {
        ...active,
        dynamicStatus: computed.status,
        countdown: computed.countdown,
      },
    });
  } catch (error) {
    console.error('Error getting active meeting:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// GET /api/appointments/suppliers
export async function getSupplierSuggestions(req, res) {
  try {
    const suppliersMap = new Map();

    // Past appointments
    const apts = await Appointment.find({}, 'supplier').lean();
    apts.forEach((a) => {
      if (a.supplier?.supplierName) {
        const name = a.supplier.supplierName.trim();
        if (!suppliersMap.has(name.toLowerCase())) {
          suppliersMap.set(name.toLowerCase(), {
            supplierName: name,
            companyName: a.supplier.companyName || '',
            contactPerson: a.supplier.contactPerson || '',
            phone: a.supplier.phone || '',
            email: a.supplier.email || '',
            city: a.supplier.city || '',
            state: a.supplier.state || '',
            category: a.supplier.category || '',
            businessType: a.supplier.businessType || '',
          });
        }
      }
    });

    // CNO samples suppliers
    const cnoSuppliers = await CnoSample.find({}, 'supplierName companyName').lean();
    cnoSuppliers.forEach((c) => {
      if (c.supplierName) {
        const name = c.supplierName.trim();
        if (!suppliersMap.has(name.toLowerCase())) {
          suppliersMap.set(name.toLowerCase(), {
            supplierName: name,
            companyName: c.companyName || '',
            contactPerson: '',
            phone: '',
            email: '',
            city: '',
            state: '',
            category: 'Fragrance Oils & Compounds',
            businessType: 'Manufacturer',
          });
        }
      }
    });

    res.json({
      success: true,
      suppliers: Array.from(suppliersMap.values()),
    });
  } catch (error) {
    console.error('Error getting supplier suggestions:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// GET /api/appointments/:id
export async function getAppointmentById(req, res) {
  try {
    const apt = await Appointment.findById(req.params.id).lean();
    if (!apt) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    const computed = computeCountdownAndStatus(apt, new Date());
    res.json({
      success: true,
      appointment: {
        ...apt,
        dynamicStatus: computed.status,
        countdown: computed.countdown,
      },
    });
  } catch (error) {
    console.error('Error fetching appointment:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// POST /api/appointments
export async function createAppointment(req, res) {
  try {
    const { supplier, appointment, notes, followUp } = req.body;

    if (!supplier?.supplierName?.trim()) {
      return res.status(400).json({ success: false, message: 'Supplier Name is required' });
    }
    if (!appointment?.title?.trim()) {
      return res.status(400).json({ success: false, message: 'Appointment Title is required' });
    }
    if (!appointment?.date?.trim()) {
      return res.status(400).json({ success: false, message: 'Appointment Date is required' });
    }
    if (!appointment?.startTime?.trim()) {
      return res.status(400).json({ success: false, message: 'Start Time is required' });
    }

    const appointmentSerial = await generateAppointmentSerial();

    const durationMinutes =
      appointment.durationMinutes ||
      calculateDurationMinutes(appointment.startTime, appointment.endTime || appointment.startTime);

    const newApt = new Appointment({
      appointmentSerial,
      supplier: {
        supplierId: supplier.supplierId || '',
        supplierName: supplier.supplierName.trim(),
        companyName: supplier.companyName?.trim() || '',
        contactPerson: supplier.contactPerson?.trim() || '',
        phone: supplier.phone?.trim() || '',
        email: supplier.email?.trim() || '',
        city: supplier.city?.trim() || '',
        state: supplier.state?.trim() || '',
        businessType: supplier.businessType?.trim() || 'Manufacturer',
        category: supplier.category?.trim() || 'Fragrance Oils',
        productsSupplied: supplier.productsSupplied?.trim() || '',
        moq: supplier.moq?.trim() || '',
        priceRange: supplier.priceRange?.trim() || '',
        isNewSupplier: Boolean(supplier.isNewSupplier),
      },
      appointment: {
        title: appointment.title.trim(),
        purpose: appointment.purpose?.trim() || '',
        date: appointment.date.trim(),
        startTime: appointment.startTime.trim(),
        endTime: appointment.endTime?.trim() || appointment.startTime.trim(),
        durationMinutes,
        priority: appointment.priority || 'MEDIUM',
        expectedOutcome: appointment.expectedOutcome?.trim() || '',
      },
      status: 'UPCOMING',
      notes: notes?.trim() || '',
      followUp: {
        date: followUp?.date || '',
        nextAction: followUp?.nextAction?.trim() || '',
        notes: followUp?.notes?.trim() || '',
      },
      meeting: {
        status: 'NOT_STARTED',
        extensions: [],
      },
    });

    await newApt.save();

    const computed = computeCountdownAndStatus(newApt.toObject(), new Date());
    res.status(201).json({
      success: true,
      message: 'Appointment scheduled successfully',
      appointment: {
        ...newApt.toObject(),
        dynamicStatus: computed.status,
        countdown: computed.countdown,
      },
    });
  } catch (error) {
    console.error('Error creating appointment:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// PUT /api/appointments/:id
export async function updateAppointment(req, res) {
  try {
    const { supplier, appointment, notes, followUp, status } = req.body;
    const apt = await Appointment.findById(req.params.id);
    if (!apt) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    if (supplier) {
      if (supplier.supplierName) apt.supplier.supplierName = supplier.supplierName.trim();
      if (supplier.companyName !== undefined) apt.supplier.companyName = supplier.companyName.trim();
      if (supplier.contactPerson !== undefined) apt.supplier.contactPerson = supplier.contactPerson.trim();
      if (supplier.phone !== undefined) apt.supplier.phone = supplier.phone.trim();
      if (supplier.email !== undefined) apt.supplier.email = supplier.email.trim();
      if (supplier.city !== undefined) apt.supplier.city = supplier.city.trim();
      if (supplier.state !== undefined) apt.supplier.state = supplier.state.trim();
      if (supplier.businessType !== undefined) apt.supplier.businessType = supplier.businessType.trim();
      if (supplier.category !== undefined) apt.supplier.category = supplier.category.trim();
      if (supplier.productsSupplied !== undefined) apt.supplier.productsSupplied = supplier.productsSupplied.trim();
      if (supplier.moq !== undefined) apt.supplier.moq = supplier.moq.trim();
      if (supplier.priceRange !== undefined) apt.supplier.priceRange = supplier.priceRange.trim();
      if (supplier.isNewSupplier !== undefined) apt.supplier.isNewSupplier = Boolean(supplier.isNewSupplier);
    }

    if (appointment) {
      if (appointment.title) apt.appointment.title = appointment.title.trim();
      if (appointment.purpose !== undefined) apt.appointment.purpose = appointment.purpose.trim();
      if (appointment.date) apt.appointment.date = appointment.date.trim();
      if (appointment.startTime) apt.appointment.startTime = appointment.startTime.trim();
      if (appointment.endTime) apt.appointment.endTime = appointment.endTime.trim();
      if (appointment.durationMinutes) apt.appointment.durationMinutes = appointment.durationMinutes;
      if (appointment.priority) apt.appointment.priority = appointment.priority;
      if (appointment.expectedOutcome !== undefined) apt.appointment.expectedOutcome = appointment.expectedOutcome.trim();
    }

    if (notes !== undefined) apt.notes = notes.trim();
    if (followUp) {
      if (followUp.date !== undefined) apt.followUp.date = followUp.date;
      if (followUp.nextAction !== undefined) apt.followUp.nextAction = followUp.nextAction.trim();
      if (followUp.notes !== undefined) apt.followUp.notes = followUp.notes.trim();
    }
    if (status) apt.status = status;

    await apt.save();

    const computed = computeCountdownAndStatus(apt.toObject(), new Date());
    res.json({
      success: true,
      message: 'Appointment updated successfully',
      appointment: {
        ...apt.toObject(),
        dynamicStatus: computed.status,
        countdown: computed.countdown,
      },
    });
  } catch (error) {
    console.error('Error updating appointment:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// POST /api/appointments/:id/start-meeting
export async function startMeeting(req, res) {
  try {
    const { durationMinutes = 60 } = req.body;
    const apt = await Appointment.findById(req.params.id);
    if (!apt) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    const now = new Date();
    const plannedMinutes = Number(durationMinutes) || 60;
    const scheduledEnd = new Date(now.getTime() + plannedMinutes * 60 * 1000);

    apt.meeting.startedAt = now;
    apt.meeting.plannedDurationMinutes = plannedMinutes;
    apt.meeting.scheduledEndAt = scheduledEnd;
    apt.meeting.status = 'IN_PROGRESS';
    apt.status = 'IN_PROGRESS';

    await apt.save();

    const computed = computeCountdownAndStatus(apt.toObject(), now);
    res.json({
      success: true,
      message: 'Meeting started successfully',
      appointment: {
        ...apt.toObject(),
        dynamicStatus: computed.status,
        countdown: computed.countdown,
      },
    });
  } catch (error) {
    console.error('Error starting meeting:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// POST /api/appointments/:id/extend-meeting
export async function extendMeeting(req, res) {
  try {
    const { additionalMinutes = 15, reason = '' } = req.body;
    const apt = await Appointment.findById(req.params.id);
    if (!apt) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    const currentEnd = apt.meeting.scheduledEndAt ? new Date(apt.meeting.scheduledEndAt) : new Date();
    const newEnd = new Date(currentEnd.getTime() + Number(additionalMinutes) * 60 * 1000);

    apt.meeting.scheduledEndAt = newEnd;
    apt.meeting.status = 'IN_PROGRESS';
    apt.meeting.extensions.push({
      extendedAt: new Date(),
      additionalMinutes: Number(additionalMinutes),
      newScheduledEndAt: newEnd,
      reason: reason || `Extended by +${additionalMinutes} mins`,
    });

    await apt.save();

    const computed = computeCountdownAndStatus(apt.toObject(), new Date());
    res.json({
      success: true,
      message: `Meeting extended by ${additionalMinutes} minutes`,
      appointment: {
        ...apt.toObject(),
        dynamicStatus: computed.status,
        countdown: computed.countdown,
      },
    });
  } catch (error) {
    console.error('Error extending meeting:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// POST /api/appointments/:id/end-meeting
export async function endMeeting(req, res) {
  try {
    const { outcome = '', notes = '' } = req.body;
    const apt = await Appointment.findById(req.params.id);
    if (!apt) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    const now = new Date();
    const startedAt = apt.meeting.startedAt ? new Date(apt.meeting.startedAt) : now;
    const actualMinutes = Math.max(1, Math.round((now.getTime() - startedAt.getTime()) / 60000));

    apt.meeting.actualEndAt = now;
    apt.meeting.actualDurationMinutes = actualMinutes;
    apt.meeting.status = 'COMPLETED';
    apt.meeting.outcome = outcome || apt.meeting.outcome;
    if (notes) apt.meeting.notes = notes;
    apt.status = 'COMPLETED';

    await apt.save();

    const computed = computeCountdownAndStatus(apt.toObject(), now);
    res.json({
      success: true,
      message: 'Meeting completed and saved to history',
      appointment: {
        ...apt.toObject(),
        dynamicStatus: computed.status,
        countdown: computed.countdown,
      },
    });
  } catch (error) {
    console.error('Error ending meeting:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// PATCH /api/appointments/:id/status
export async function updateStatus(req, res) {
  try {
    const { status } = req.body;
    const apt = await Appointment.findById(req.params.id);
    if (!apt) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    apt.status = status;
    if (status === 'COMPLETED' && apt.meeting?.status !== 'COMPLETED') {
      apt.meeting.status = 'COMPLETED';
      apt.meeting.actualEndAt = new Date();
    }

    await apt.save();

    const computed = computeCountdownAndStatus(apt.toObject(), new Date());
    res.json({
      success: true,
      message: `Status updated to ${status}`,
      appointment: {
        ...apt.toObject(),
        dynamicStatus: computed.status,
        countdown: computed.countdown,
      },
    });
  } catch (error) {
    console.error('Error updating status:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// POST /api/appointments/:id/snooze-meeting
export async function snoozeMeeting(req, res) {
  try {
    const { snoozeMinutes = 5 } = req.body;
    const apt = await Appointment.findById(req.params.id);
    if (!apt) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    const now = new Date();
    const mins = Number(snoozeMinutes) || 5;
    const newEnd = new Date(now.getTime() + mins * 60 * 1000);

    apt.meeting.scheduledEndAt = newEnd;
    apt.meeting.status = 'SNOOZED';
    apt.meeting.snoozeCount = (apt.meeting.snoozeCount || 0) + 1;
    apt.meeting.lastSnoozedAt = now;
    apt.status = 'SNOOZED';

    apt.meeting.extensions.push({
      extendedAt: now,
      additionalMinutes: mins,
      newScheduledEndAt: newEnd,
      reason: `Snooze #${apt.meeting.snoozeCount} (+${mins}m)`,
    });

    await apt.save();

    const computed = computeCountdownAndStatus(apt.toObject(), now);
    res.json({
      success: true,
      message: `Meeting snoozed for ${mins} minutes`,
      appointment: {
        ...apt.toObject(),
        dynamicStatus: computed.status,
        countdown: computed.countdown,
      },
    });
  } catch (error) {
    console.error('Error snoozing meeting:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// POST /api/appointments/:id/cancel
export async function cancelAppointment(req, res) {
  try {
    const apt = await Appointment.findById(req.params.id);
    if (!apt) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    if (apt.meeting?.status && apt.meeting.status !== 'NOT_STARTED') {
      return res.status(400).json({
        success: false,
        message: 'Active or past meetings cannot be cancelled. Use End Meeting instead.',
      });
    }

    apt.status = 'CANCELLED';
    await apt.save();

    const computed = computeCountdownAndStatus(apt.toObject(), new Date());
    res.json({
      success: true,
      message: 'Appointment cancelled successfully',
      appointment: {
        ...apt.toObject(),
        dynamicStatus: computed.status,
        countdown: computed.countdown,
      },
    });
  } catch (error) {
    console.error('Error cancelling appointment:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// DELETE /api/appointments/:id
export async function deleteAppointment(req, res) {
  try {
    const apt = await Appointment.findByIdAndDelete(req.params.id);
    if (!apt) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    res.json({ success: true, message: 'Appointment record deleted successfully' });
  } catch (error) {
    console.error('Error deleting appointment:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}
