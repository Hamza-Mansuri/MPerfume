import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  Trash2,
  Clock,
  Thermometer,
  CloudSun,
  Wind,
  Home,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  AlertCircle,
  FlaskConical,
  Building2,
  MapPin,
  Sparkles,
  Calendar,
  Save,
  Check,
  RotateCcw,
  SquarePen,
} from 'lucide-react';
import {
  updateTrial,
  recordTrialResult,
  moveToRejectedTrial,
  getOutdoorTrialWeather,
} from '../../lib/api.js';
import { parseCelsiusTemperature } from '../../utils/trialTemperatureEstimate.js';
import AiTemperatureEstimateBox from './AiTemperatureEstimateBox.jsx';

// Convert "04:24 PM" or "16:24" to 24-hour "HH:mm" for HTML <input type="time">
export function time12To24(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return '00:00';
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
  return timeStr;
}

// Convert 24-hour "16:24" to 12-hour "04:24 PM"
export function time24To12(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return '';
  const clean = timeStr.trim().toUpperCase();
  const m = clean.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return timeStr;
  let hours = parseInt(m[1], 10);
  const minutes = m[2];
  const modifier = hours >= 12 ? 'PM' : 'AM';
  if (hours === 0) hours = 12;
  else if (hours > 12) hours -= 12;
  return `${String(hours).padStart(2, '0')}:${minutes} ${modifier}`;
}

export function getCurrentDateString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCurrentTimeString() {
  const d = new Date();
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDateDisplay(dateStr) {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

// Calculate duration between start and end time in minutes (intra-day)
function calculateDurationMins(startTime, endTime) {
  if (!startTime || !endTime) return 0;
  const parse = (str) => {
    const clean = str.trim().toUpperCase();
    const m12 = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/);
    if (m12) {
      let h = parseInt(m12[1], 10);
      const m = parseInt(m12[2], 10);
      if (m12[3] === 'PM' && h < 12) h += 12;
      if (m12[3] === 'AM' && h === 12) h = 0;
      return h * 60 + m;
    }
    const m24 = clean.match(/^(\d{1,2}):(\d{2})$/);
    if (m24) return parseInt(m24[1], 10) * 60 + parseInt(m24[2], 10);
    return null;
  };
  const s = parse(startTime);
  const e = parse(endTime);
  if (s === null || e === null) return 0;
  let diff = e - s;
  if (diff < 0) diff += 24 * 60;
  return diff;
}

// Multi-day observation record duration
export function calculateMultiDayDurationMins(startDate, startTime, endDate, endTime) {
  if (!startTime || !endTime) return 0;
  if (startDate && endDate) {
    const s24 = time12To24(startTime);
    const e24 = time12To24(endTime);
    const dStart = new Date(`${startDate}T${s24}:00`);
    const dEnd = new Date(`${endDate}T${e24}:00`);
    if (!isNaN(dStart.getTime()) && !isNaN(dEnd.getTime())) {
      const diffMs = dEnd.getTime() - dStart.getTime();
      return Math.max(0, Math.floor(diffMs / (1000 * 60)));
    }
  }
  return calculateDurationMins(startTime, endTime);
}

/**
 * Authoritative timezone-safe parser for sample application instant in Asia/Kolkata (IST = UTC+5:30)
 * Evaluates individual sample appliedDate and appliedTime.
 */
export function getSampleAppliedInstant(app) {
  if (!app) return new Date();

  const { appliedDate, appliedTime, appliedAt } = app;

  if (appliedDate && appliedTime) {
    const cleanDate = String(appliedDate).trim();
    const cleanTime = String(appliedTime).trim();

    let year, month, day;
    if (cleanDate.includes('/')) {
      const parts = cleanDate.split('/');
      if (parts.length === 3) {
        day = parseInt(parts[0], 10);
        month = parseInt(parts[1], 10);
        year = parseInt(parts[2], 10);
      }
    } else if (cleanDate.includes('-')) {
      const parts = cleanDate.split('-');
      if (parts.length === 3) {
        year = parseInt(parts[0], 10);
        month = parseInt(parts[1], 10);
        day = parseInt(parts[2], 10);
      }
    }

    let hours = 12,
      minutes = 0;
    const m12 = cleanTime.toUpperCase().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/);
    if (m12) {
      hours = parseInt(m12[1], 10);
      minutes = parseInt(m12[2], 10);
      const mod = m12[3];
      if (mod === 'PM' && hours < 12) hours += 12;
      if (mod === 'AM' && hours === 12) hours = 0;
    } else {
      const m24 = cleanTime.match(/^(\d{1,2}):(\d{2})$/);
      if (m24) {
        hours = parseInt(m24[1], 10);
        minutes = parseInt(m24[2], 10);
      }
    }

    if (year && month && day) {
      const pad = (n) => String(n).padStart(2, '0');
      const iso = `${year}-${pad(month)}-${pad(day)}T${pad(hours)}:${pad(minutes)}:00+05:30`;
      const parsed = new Date(iso);
      if (!isNaN(parsed.getTime())) {
        return parsed;
      }
    }
  }

  if (appliedAt) {
    const d = new Date(appliedAt);
    if (!isNaN(d.getTime())) return d;
  }

  return new Date();
}

function formatMins(mins) {
  if (!mins || mins <= 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function formatHours(hours) {
  if (hours === null || hours === undefined || isNaN(hours) || Number(hours) <= 0) {
    return 'Not Recorded';
  }
  const num = Number(hours);
  return num % 1 === 0 ? `${num}h` : `${num.toFixed(1)}h`;
}

function recalculateSlotLongevities(envs = [], threshold = 6, manualSlotHours = null) {
  const envsWithLongevity = (envs || []).filter(
    (e) =>
      e.actualLongevityHours !== null &&
      e.actualLongevityHours !== undefined &&
      !isNaN(e.actualLongevityHours) &&
      Number(e.actualLongevityHours) > 0
  );

  const acObs = (envs || []).find(
    (e) => e.type === 'AC' && e.actualLongevityHours !== null && Number(e.actualLongevityHours) > 0
  );
  const roomObs = (envs || []).find(
    (e) => e.type === 'NORMAL_ROOM' && e.actualLongevityHours !== null && Number(e.actualLongevityHours) > 0
  );
  const outdoorObs = (envs || []).find(
    (e) => e.type === 'OUTDOOR' && e.actualLongevityHours !== null && Number(e.actualLongevityHours) > 0
  );

  const acHours = acObs ? Number(Number(acObs.actualLongevityHours).toFixed(1)) : null;
  const roomHours = roomObs ? Number(Number(roomObs.actualLongevityHours).toFixed(1)) : null;
  const outdoorHours = outdoorObs ? Number(Number(outdoorObs.actualLongevityHours).toFixed(1)) : null;

  let avgHours = null;
  if (envsWithLongevity.length > 0) {
    const sumHours = envsWithLongevity.reduce((sum, e) => sum + Number(e.actualLongevityHours), 0);
    avgHours = Number((sumHours / envsWithLongevity.length).toFixed(1));
  }

  let overallHours = null;
  if (manualSlotHours !== null && manualSlotHours !== undefined && !isNaN(manualSlotHours) && Number(manualSlotHours) > 0) {
    overallHours = Number(Number(manualSlotHours).toFixed(1));
  } else if (avgHours !== null) {
    overallHours = avgHours;
  }

  const hasManualLongevity = overallHours !== null && overallHours > 0;
  const autoRec = !hasManualLongevity
    ? 'PENDING_DATA'
    : overallHours <= threshold
    ? 'RECOMMENDED_FOR_REJECTION'
    : 'LONGEVITY_PASSED';

  return {
    environments: envs,
    actualFragranceLongevityHours: overallHours,
    calculatedAverageHours: avgHours,
    acLongevityHours: acHours,
    normalRoomLongevityHours: roomHours,
    outdoorLongevityHours: outdoorHours,
    overallLongevityMinutes: overallHours !== null ? Math.round(overallHours * 60) : 0,
    calculatedAverageMinutes: avgHours !== null ? Math.round(avgHours * 60) : 0,
    acLongevityMinutes: acHours !== null ? Math.round(acHours * 60) : 0,
    normalRoomLongevityMinutes: roomHours !== null ? Math.round(roomHours * 60) : 0,
    outdoorLongevityMinutes: outdoorHours !== null ? Math.round(outdoorHours * 60) : 0,
    finalObservedLongevity: hasManualLongevity ? formatHours(overallHours) : 'Not Recorded',
    automaticRecommendation: autoRec,
  };
}

export default function TrialTimelineModal({ trial, initialSlotIdx = 0, onClose, onTrialUpdated }) {
  if (!trial) return null;

  const [currentTrial, setCurrentTrial] = useState(trial);
  const [activeSlotIdx, setActiveSlotIdx] = useState(initialSlotIdx || 0);

  useEffect(() => {
    if (initialSlotIdx !== undefined && initialSlotIdx !== null) {
      setActiveSlotIdx(initialSlotIdx);
    }
  }, [initialSlotIdx]);

  // Active slot being inspected
  const applications = currentTrial.applications || [];
  const currentSlot = applications[activeSlotIdx] || applications[0] || {};
  const sample = currentSlot.sampleSnapshot || {};

  // New Environment Observation Form State
  const [newEnvType, setNewEnvType] = useState('NORMAL_ROOM');
  const [newEnvTemp, setNewEnvTemp] = useState('28°C');
  const [newEnvTempSource, setNewEnvTempSource] = useState('Manual Entry');
  const [newTempRequiredError, setNewTempRequiredError] = useState(false);
  const [newEnvStartDate, setNewEnvStartDate] = useState(() => getCurrentDateString());
  const [newEnvStart, setNewEnvStart] = useState(() => getCurrentTimeString());
  const [newEnvEndDate, setNewEnvEndDate] = useState('');
  const [newEnvEnd, setNewEnvEnd] = useState('');
  const [newEnvManualLongevity, setNewEnvManualLongevity] = useState('');
  const [newEnvObs, setNewEnvObs] = useState('');

  // End observation modal state
  const [endingObsIdx, setEndingObsIdx] = useState(null);
  const [endObsEndDate, setEndObsEndDate] = useState(() => getCurrentDateString());
  const [endObsEndTime, setEndObsEndTime] = useState('');
  const [endObsManualLongevity, setEndObsManualLongevity] = useState('');
  const [endObsNotes, setEndObsNotes] = useState('');

  // Edit observation modal state
  const [editingObsIdx, setEditingObsIdx] = useState(null);
  const [editObsData, setEditObsData] = useState(null);

  // Live auto duration preview for observation record window
  const liveDurationMins = useMemo(() => {
    if (!newEnvStart || !newEnvEnd) return 0;
    return calculateMultiDayDurationMins(newEnvStartDate, newEnvStart, newEnvEndDate, newEnvEnd);
  }, [newEnvStartDate, newEnvStart, newEnvEndDate, newEnvEnd]);

  // Decision fields
  const [ownerDecision, setOwnerDecision] = useState(currentSlot.ownerDecision || 'PENDING');
  const [ownerAssessment, setOwnerAssessment] = useState(currentSlot.ownerAssessment || '');
  const [rejectionReason, setRejectionReason] = useState(currentSlot.rejectionReason || 'Poor longevity');
  const [customRejectionReason, setCustomRejectionReason] = useState('');
  const [actualFragranceHours, setActualFragranceHours] = useState(() => {
    if (currentSlot.actualFragranceLongevityHours !== null && currentSlot.actualFragranceLongevityHours !== undefined) {
      return currentSlot.actualFragranceLongevityHours;
    }
    if (currentSlot.overallLongevityMinutes && currentSlot.overallLongevityMinutes > 0) {
      return Number((currentSlot.overallLongevityMinutes / 60).toFixed(1));
    }
    return '';
  });
  const [showRejectDialog, setShowRejectDialog] = useState(false);

  // Session Aggregate Summary
  const sessionSummary = useMemo(() => {
    const apps = applications || [];
    const total = apps.length;
    const passed = apps.filter(
      (a) => a.ownerDecision === 'PASS' || a.decisionStatus === 'PASSED'
    ).length;
    const rejected = apps.filter(
      (a) => a.ownerDecision === 'REJECT' || a.decisionStatus === 'REJECTED'
    ).length;
    const pending = total - (passed + rejected);

    let badgeText = 'TESTING';
    let badgeBg = '#e0f2fe';
    let badgeColor = '#0369a1';
    let badgeBorder = '#bae6fd';

    if (total === 0) {
      badgeText = 'TESTING';
    } else if (pending === 0) {
      if (rejected === 0) {
        badgeText = 'COMPLETED — ALL PASSED';
        badgeBg = '#dcfce7';
        badgeColor = '#15803d';
        badgeBorder = '#86efac';
      } else if (passed === 0) {
        badgeText = 'COMPLETED — ALL REJECTED';
        badgeBg = '#fee2e2';
        badgeColor = '#991b1b';
        badgeBorder = '#fca5a5';
      } else {
        badgeText = 'COMPLETED — MIXED DECISION';
        badgeBg = '#f3e8ff';
        badgeColor = '#7e22ce';
        badgeBorder = '#d8b4fe';
      }
    } else if (passed > 0 || rejected > 0) {
      badgeText = 'MIXED / IN PROGRESS';
      badgeBg = '#fef3c7';
      badgeColor = '#b45309';
      badgeBorder = '#fde68a';
    }

    return {
      total,
      passed,
      rejected,
      pending,
      badgeText,
      badgeBg,
      badgeColor,
      badgeBorder,
    };
  }, [applications]);

  // Status & Notifications
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Synchronize slot state when active tab switches
  useEffect(() => {
    if (currentSlot) {
      setOwnerDecision(currentSlot.ownerDecision || 'PENDING');
      setOwnerAssessment(currentSlot.ownerAssessment || '');
      setRejectionReason(currentSlot.rejectionReason || 'Poor longevity');
      setActualFragranceHours(
        currentSlot.actualFragranceLongevityHours !== null && currentSlot.actualFragranceLongevityHours !== undefined
          ? currentSlot.actualFragranceLongevityHours
          : currentSlot.overallLongevityMinutes && currentSlot.overallLongevityMinutes > 0
          ? Number((currentSlot.overallLongevityMinutes / 60).toFixed(1))
          : ''
      );
      setNewEnvType('NORMAL_ROOM');
      setNewEnvTemp('28°C');
      setNewEnvTempSource('Manual Entry');
      setNewTempRequiredError(false);
      setNewEnvStartDate(getCurrentDateString());
      setNewEnvStart(getCurrentTimeString());
      setNewEnvEndDate('');
      setNewEnvEnd('');
      setNewEnvManualLongevity('');
    }
  }, [activeSlotIdx, currentTrial]);

  // Handle environment type switch in new observation form
  const handleEnvTypeChange = async (type) => {
    setNewEnvType(type);
    setNewTempRequiredError(false);
    setNewEnvStart(getCurrentTimeString());
    setNewEnvStartDate(getCurrentDateString());
    if (type === 'OUTDOOR') {
      try {
        const w = await getOutdoorTrialWeather();
        setNewEnvTemp(w.temperature || '31°C');
        setNewEnvTempSource('Open-Meteo API');
      } catch {
        setNewEnvTemp('31°C');
        setNewEnvTempSource('Open-Meteo API (Fallback)');
      }
    } else if (type === 'AC') {
      setNewEnvTemp('23°C');
      setNewEnvTempSource('Manual Entry');
    } else {
      setNewEnvTemp('28°C');
      setNewEnvTempSource('Manual Entry');
    }
  };

  // Add new observation to current slot
  const handleAddObservation = async () => {
    const tempCheck = parseCelsiusTemperature(newEnvTemp);
    if (!tempCheck.valid) {
      setNewTempRequiredError(true);
      setErrorMsg(tempCheck.message);
      return;
    }
    setNewTempRequiredError(false);

    if (!newEnvStart) {
      setErrorMsg('Please specify Start Time.');
      return;
    }

    let duration = 0;
    if (newEnvEnd) {
      duration = calculateMultiDayDurationMins(newEnvStartDate, newEnvStart, newEnvEndDate, newEnvEnd);
      if (duration <= 0) {
        setErrorMsg('End Time must be after Start Time.');
        return;
      }
    }

    const manualHours =
      newEnvManualLongevity !== '' && !isNaN(parseFloat(newEnvManualLongevity))
        ? parseFloat(newEnvManualLongevity)
        : null;

    const newEnv = {
      type: newEnvType,
      temperature: tempCheck.normalized,
      temperatureSource: newEnvTempSource,
      startDate: newEnvStartDate,
      startTime: newEnvStart,
      endDate: newEnvEndDate || (newEnvEnd ? newEnvStartDate : ''),
      endTime: newEnvEnd || '',
      durationMinutes: duration,
      actualLongevityHours: manualHours,
      actualLongevityMinutes: manualHours !== null ? Math.round(manualHours * 60) : 0,
      observation: newEnvObs.trim(),
    };

    const updatedApplications = [...applications];
    const targetSlot = { ...updatedApplications[activeSlotIdx] };
    const existingEnvs = [...(targetSlot.environments || []), newEnv];
    const threshold = currentTrial.rejectionRuleThresholdHours || 6;
    const slotManual =
      actualFragranceHours !== '' && !isNaN(parseFloat(actualFragranceHours))
        ? parseFloat(actualFragranceHours)
        : null;

    Object.assign(targetSlot, recalculateSlotLongevities(existingEnvs, threshold, slotManual));
    updatedApplications[activeSlotIdx] = targetSlot;

    setSaving(true);
    setErrorMsg('');
    try {
      const res = await updateTrial(currentTrial._id, {
        applications: updatedApplications,
      });
      setCurrentTrial(res.trial);
      if (onTrialUpdated) onTrialUpdated(res.trial);
      setNewEnvObs('');
      setNewEnvStartDate(getCurrentDateString());
      setNewEnvStart(getCurrentTimeString());
      setNewEnvEndDate('');
      setNewEnvEnd('');
      setNewEnvManualLongevity('');
      setSuccessMsg(
        newEnvEnd
          ? `✅ Environment observation recorded: ${newEnvType} (Duration: ${formatMins(duration)}${manualHours !== null ? `, Fragrance: ${manualHours}h` : ''}).`
          : `✅ Active observation started: ${newEnvType} at ${newEnvStart}.`
      );
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to add observation.');
    } finally {
      setSaving(false);
    }
  };

  // Confirm and complete active observation
  const handleConfirmEndObservation = async () => {
    if (endingObsIdx === null || endingObsIdx === undefined) return;
    const targetEnv = currentSlot.environments?.[endingObsIdx];
    if (!targetEnv) return;

    if (!endObsEndTime) {
      setErrorMsg('Please enter an End Time to complete the observation.');
      return;
    }

    const duration = calculateMultiDayDurationMins(
      targetEnv.startDate,
      targetEnv.startTime,
      endObsEndDate,
      endObsEndTime
    );
    if (duration <= 0) {
      setErrorMsg(`End Time (${endObsEndTime}) must be after Start Time (${targetEnv.startTime}).`);
      return;
    }

    const manualHours =
      endObsManualLongevity !== '' && !isNaN(parseFloat(endObsManualLongevity))
        ? parseFloat(endObsManualLongevity)
        : (targetEnv.actualLongevityHours ?? null);

    const updatedApplications = [...applications];
    const targetSlot = { ...updatedApplications[activeSlotIdx] };
    const updatedEnvs = (targetSlot.environments || []).map((env, idx) => {
      if (idx !== endingObsIdx) return env;
      return {
        ...env,
        endDate: endObsEndDate || '',
        endTime: endObsEndTime,
        durationMinutes: duration,
        actualLongevityHours: manualHours,
        actualLongevityMinutes: manualHours !== null ? Math.round(manualHours * 60) : 0,
        observation: endObsNotes.trim() || env.observation,
      };
    });

    const threshold = currentTrial.rejectionRuleThresholdHours || 6;
    const slotManual =
      actualFragranceHours !== '' && !isNaN(parseFloat(actualFragranceHours))
        ? parseFloat(actualFragranceHours)
        : null;

    Object.assign(targetSlot, recalculateSlotLongevities(updatedEnvs, threshold, slotManual));
    updatedApplications[activeSlotIdx] = targetSlot;

    setSaving(true);
    setErrorMsg('');
    try {
      const res = await updateTrial(currentTrial._id, {
        applications: updatedApplications,
      });
      setCurrentTrial(res.trial);
      if (onTrialUpdated) onTrialUpdated(res.trial);
      setEndingObsIdx(null);
      setEndObsEndDate(getCurrentDateString());
      setEndObsEndTime('');
      setEndObsManualLongevity('');
      setEndObsNotes('');
      setSuccessMsg(
        `✅ Observation completed: ${targetEnv.type} (Duration: ${formatMins(duration)}${manualHours !== null ? `, Fragrance: ${manualHours}h` : ''}).`
      );
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to complete observation.');
    } finally {
      setSaving(false);
    }
  };

  // Save edited observation
  const handleSaveEditObservation = async () => {
    if (editingObsIdx === null || editingObsIdx === undefined || !editObsData) return;
    const { startDate, startTime, endDate, endTime, temperature, observation, type, actualLongevityHours } = editObsData;

    const tempCheck = parseCelsiusTemperature(temperature);
    if (!tempCheck.valid) {
      setErrorMsg(tempCheck.message);
      return;
    }

    let duration = 0;
    if (endTime) {
      duration = calculateMultiDayDurationMins(startDate, startTime, endDate, endTime);
      if (duration <= 0) {
        setErrorMsg(`End Time (${endTime}) must be after Start Time (${startTime}).`);
        return;
      }
    }

    const manualHours =
      actualLongevityHours !== undefined &&
      actualLongevityHours !== null &&
      actualLongevityHours !== '' &&
      !isNaN(parseFloat(actualLongevityHours))
        ? parseFloat(actualLongevityHours)
        : null;

    const updatedApplications = [...applications];
    const targetSlot = { ...updatedApplications[activeSlotIdx] };
    const updatedEnvs = (targetSlot.environments || []).map((env, idx) => {
      if (idx !== editingObsIdx) return env;
      return {
        ...env,
        type: type || env.type,
        temperature: tempCheck.normalized,
        startDate: startDate || env.startDate || '',
        startTime,
        endDate: endDate || '',
        endTime: endTime || '',
        durationMinutes: duration,
        actualLongevityHours: manualHours,
        actualLongevityMinutes: manualHours !== null ? Math.round(manualHours * 60) : 0,
        observation: observation?.trim() || '',
      };
    });

    const threshold = currentTrial.rejectionRuleThresholdHours || 6;
    const slotManual =
      actualFragranceHours !== '' && !isNaN(parseFloat(actualFragranceHours))
        ? parseFloat(actualFragranceHours)
        : null;

    Object.assign(targetSlot, recalculateSlotLongevities(updatedEnvs, threshold, slotManual));
    updatedApplications[activeSlotIdx] = targetSlot;

    setSaving(true);
    setErrorMsg('');
    try {
      const res = await updateTrial(currentTrial._id, {
        applications: updatedApplications,
      });
      setCurrentTrial(res.trial);
      if (onTrialUpdated) onTrialUpdated(res.trial);
      setEditingObsIdx(null);
      setEditObsData(null);
      setSuccessMsg(`✅ Observation updated successfully.`);
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update observation.');
    } finally {
      setSaving(false);
    }
  };

  // Delete an observation from current slot
  const handleDeleteObservation = async (obsIdx) => {
    const updatedApplications = [...applications];
    const targetSlot = { ...updatedApplications[activeSlotIdx] };
    const remainingEnvs = (targetSlot.environments || []).filter((_, i) => i !== obsIdx);
    const threshold = currentTrial.rejectionRuleThresholdHours || 6;
    const slotManual =
      actualFragranceHours !== '' && !isNaN(parseFloat(actualFragranceHours))
        ? parseFloat(actualFragranceHours)
        : null;

    Object.assign(targetSlot, recalculateSlotLongevities(remainingEnvs, threshold, slotManual));
    updatedApplications[activeSlotIdx] = targetSlot;

    setSaving(true);
    setErrorMsg('');
    try {
      const res = await updateTrial(currentTrial._id, {
        applications: updatedApplications,
      });
      setCurrentTrial(res.trial);
      if (onTrialUpdated) onTrialUpdated(res.trial);
      setSuccessMsg('🗑 Observation removed.');
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to remove observation.');
    } finally {
      setSaving(false);
    }
  };

  // Record Final Result (Pass / Reject) — Stops 24-hr reminder and closes modal upon success
  const handleRecordResult = async (decision, reason = '') => {
    setSaving(true);
    setErrorMsg('');
    try {
      const effectiveReason = reason === 'Other' && customRejectionReason ? customRejectionReason : reason;
      const numHours =
        actualFragranceHours !== '' && !isNaN(parseFloat(actualFragranceHours))
          ? parseFloat(actualFragranceHours)
          : null;

      const res = await recordTrialResult(currentTrial._id, {
        slotIndex: activeSlotIdx,
        position: currentSlot.position,
        ownerDecision: decision,
        ownerAssessment: ownerAssessment.trim(),
        rejectionReason: effectiveReason,
        actualFragranceLongevityHours: numHours,
        finalLongevity: numHours !== null ? formatHours(numHours) : (currentSlot.finalObservedLongevity || ''),
      });

      if (onTrialUpdated) onTrialUpdated(res.trial);
      setShowRejectDialog(false);
      if (onClose) onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to record decision.');
      setSaving(false);
    }
  };

  // 24-Hour sample-level overdue calculation in Asia/Kolkata
  const now = new Date();
  const appliedInstant = getSampleAppliedInstant(currentSlot);
  const appliedAt = appliedInstant;
  const appliedTimeMs = appliedInstant.getTime();
  const dueTimeMs = appliedTimeMs + 24 * 60 * 60 * 1000;

  const isDecided =
    currentSlot.ownerDecision === 'PASS' ||
    currentSlot.ownerDecision === 'REJECT' ||
    currentSlot.decisionStatus === 'PASSED' ||
    currentSlot.decisionStatus === 'REJECTED';

  const elapsedMs = now.getTime() - appliedTimeMs;
  const is24hOverdue = !isDecided && now.getTime() >= dueTimeMs;
  const hoursSince = Math.floor(elapsedMs / (1000 * 60 * 60));
  const hoursOverdue = Math.max(0, hoursSince - 24);

  const thresholdHours = currentTrial.rejectionRuleThresholdHours || 6;
  const slotManualHours =
    currentSlot.actualFragranceLongevityHours !== null && currentSlot.actualFragranceLongevityHours !== undefined
      ? currentSlot.actualFragranceLongevityHours
      : currentSlot.calculatedAverageHours !== null && currentSlot.calculatedAverageHours !== undefined
      ? currentSlot.calculatedAverageHours
      : null;

  const hasManualLongevity = slotManualHours !== null && slotManualHours > 0;
  const isRecommendedReject = hasManualLongevity && slotManualHours <= thresholdHours;
  const isLongevityPassed = hasManualLongevity && slotManualHours > thresholdHours;

  return (
    <div className="ar-modal-backdrop" onClick={onClose}>
      <div
        className="ar-modal ar-modal-sheet"
        style={{
          width: '92vw',
          maxWidth: 1450,
          height: '92dvh',
          maxHeight: '92dvh',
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
            padding: '1.2rem 1.75rem',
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: 16.5, color: '#0f172a', fontWeight: 800 }}>
                  Trial Session {currentTrial.trialSerial}
                </h3>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: '0.3px',
                    padding: '3px 9px',
                    borderRadius: 999,
                    background: sessionSummary.badgeBg,
                    color: sessionSummary.badgeColor,
                    border: `1px solid ${sessionSummary.badgeBorder}`,
                  }}
                >
                  {sessionSummary.badgeText}
                </span>
                <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
                  {sessionSummary.total} Samples ({sessionSummary.passed} Passed · {sessionSummary.rejected} Rejected · {sessionSummary.pending} Testing)
                </span>
              </div>
              <small style={{ color: '#64748b', fontSize: 12 }}>
                Started:{' '}
                {currentSlot.appliedDate
                  ? formatDateDisplay(currentSlot.appliedDate)
                  : appliedAt && !isNaN(appliedAt.getTime())
                  ? appliedAt.toLocaleDateString('en-IN')
                  : '—'}{' '}
                {currentSlot.appliedTime || ''} · Evaluator: {currentTrial.evaluator || 'Hamza Mansuri'}
              </small>
            </div>
          </div>

          <button
            type="button"
            className="ar-icon-action"
            style={{ color: '#64748b', background: '#f8fafc', border: '1px solid #e2e8f0' }}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        {/* 4-Position Tab Bar */}
        <div
          style={{
            padding: '0 1.75rem',
            background: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            overflowX: 'auto',
          }}
        >
          {applications.map((app, idx) => {
            const isActive = idx === activeSlotIdx;
            const appSample = app.sampleSnapshot || {};
            const isPass = app.ownerDecision === 'PASS' || app.decisionStatus === 'PASSED';
            const isReject = app.ownerDecision === 'REJECT' || app.decisionStatus === 'REJECTED';
            const isTesting = !isPass && !isReject && ((app.environments && app.environments.length > 0) || app.appliedAt);

            return (
              <button
                key={app.position || idx}
                type="button"
                onClick={() => setActiveSlotIdx(idx)}
                style={{
                  padding: '12px 16px',
                  background: 'none',
                  border: 'none',
                  borderBottom: isActive ? '3px solid var(--ar-green, #99C229)' : '3px solid transparent',
                  color: isActive ? '#0f172a' : '#64748b',
                  fontWeight: isActive ? 800 : 600,
                  fontSize: 13,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  whiteSpace: 'nowrap',
                }}
              >
                <span
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    background: isActive ? 'var(--ar-green)' : '#cbd5e1',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 10.5,
                    fontWeight: 800,
                  }}
                >
                  {idx + 1}
                </span>
                <span>{app.position?.replace(/_/g, ' ')}</span>
                <span className="ar-code-badge" style={{ fontSize: 10.5 }}>
                  {appSample.cnoSerial || 'Sample'}
                </span>
                {appSample.code && (
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: '#334155', background: '#e2e8f0', padding: '1px 5px', borderRadius: 4 }}>
                    Code {appSample.code}
                  </span>
                )}
                {isPass ? (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      color: '#15803d',
                      background: '#dcfce7',
                      border: '1px solid #86efac',
                      padding: '2px 7px',
                      borderRadius: 4,
                    }}
                  >
                    PASS
                  </span>
                ) : isReject ? (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      color: '#991b1b',
                      background: '#fee2e2',
                      border: '1px solid #fca5a5',
                      padding: '2px 7px',
                      borderRadius: 4,
                    }}
                  >
                    REJECT
                  </span>
                ) : isTesting ? (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      color: '#0369a1',
                      background: '#e0f2fe',
                      border: '1px solid #bae6fd',
                      padding: '2px 7px',
                      borderRadius: 4,
                    }}
                  >
                    TESTING
                  </span>
                ) : (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      color: '#475569',
                      background: '#f1f5f9',
                      border: '1px solid #cbd5e1',
                      padding: '2px 7px',
                      borderRadius: 4,
                    }}
                  >
                    PENDING
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Modal Scrollable Body */}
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
          {/* Notifications */}
          {errorMsg && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '10px 14px', borderRadius: 8, fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', padding: '10px 14px', borderRadius: 8, fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 size={16} />
              <span>{successMsg}</span>
            </div>
          )}

          {/* 24-HOUR RESULT DUE ALERT BANNER */}
          {is24hOverdue && (
            <div
              style={{
                background: '#fffbeb',
                border: '1.5px solid #fde68a',
                borderRadius: 10,
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 22 }}>⚠️</span>
                <div>
                  <strong style={{ fontSize: 14, color: '#92400e', display: 'block' }}>
                    {hoursOverdue === 0
                      ? '24 HOURS COMPLETED — RESULT REQUIRED'
                      : `+${hoursOverdue} HOUR${hoursOverdue > 1 ? 'S' : ''} OVERDUE — RESULT REQUIRED`}
                  </strong>
                  <span style={{ fontSize: 12.5, color: '#78350f' }}>
                    {sample.cnoSerial} was applied {hoursSince} hours ago on {currentSlot.position?.replace(/_/g, ' ')}. Please record the final result below.
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="ar-btn-primary"
                  style={{ background: '#16a34a', padding: '6px 14px', fontSize: 12, fontWeight: 700 }}
                  onClick={() => handleRecordResult('PASS')}
                >
                  <Check size={14} />
                  <span>Pass Fragrance</span>
                </button>
                <button
                  type="button"
                  className="ar-btn-secondary"
                  style={{ borderColor: '#fca5a5', color: '#991b1b', background: '#ffffff', padding: '6px 14px', fontSize: 12, fontWeight: 700 }}
                  onClick={() => setShowRejectDialog(true)}
                >
                  <XCircle size={14} />
                  <span>Reject Fragrance</span>
                </button>
              </div>
            </div>
          )}

          {/* Top Dossier: Sample Traceability & Application Details */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              padding: '14px 18px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '12px 18px',
              fontSize: 13,
            }}
          >
            <div>
              <small style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Supplier & Sample Code</small>
              <strong style={{ color: '#0f172a' }}>{sample.supplierName}</strong>
              <div style={{ fontSize: 12, color: '#475569' }}>Code: {sample.code || '—'}</div>
              {sample.parentBatchSerial && sample.parentBatchSerial !== sample.cnoSerial && (
                <div style={{ fontSize: 11, color: '#64748b' }}>Parent Batch: {sample.parentBatchSerial}</div>
              )}
            </div>
            <div>
              <small style={{ color: '#64748b', display: 'block', fontSize: 11 }}>CNO Serial & Application</small>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="ar-code-badge">{sample.cnoSerial}</span>
                <span style={{ fontWeight: 700, color: '#0369a1', fontSize: 12 }}>
                  {currentSlot.position?.replace(/_/g, ' ')}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                Applied: {currentSlot.appliedDate} · {currentSlot.appliedTime}
              </div>
            </div>
            <div>
              <small style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Warehouse Location</small>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                <Building2 size={13} style={{ color: 'var(--ar-green)' }} />
                <span>{sample.warehouseLocation || 'Shelf Unassigned'}</span>
              </div>
              <div style={{ fontSize: 12, color: '#475569' }}>
                Stock Qty: {sample.sampleQuantity || 0} {sample.quantityUnit || 'ml'} ({sample.packageCount || 1} pkg)
              </div>
            </div>
            {sample.inspiration && (
              <div>
                <small style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Benchmark Inspiration</small>
                <span style={{ fontSize: 12, color: '#92400e', fontWeight: 700 }}>✨ {sample.inspiration}</span>
              </div>
            )}
          </div>

          {/* Section: Environment Observations Timeline */}
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '16px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                  Environment Testing Observations ({(currentSlot.environments || []).length})
                </h4>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                  Track olfactory behavior separately in AC, normal indoor room, and outdoor climate.
                </p>
              </div>
            </div>

            {/* Observations Timeline Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(currentSlot.environments || []).length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px 0', color: '#94a3b8', fontSize: 13, background: '#f8fafc', borderRadius: 8 }}>
                  No environment observations recorded yet for this position slot.
                </div>
              ) : (
                (currentSlot.environments || []).map((env, obsIdx) => {
                  const isAc = env.type === 'AC';
                  const isOutdoor = env.type === 'OUTDOOR';

                  return (
                    <div
                      key={obsIdx}
                      style={{
                        background: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 10,
                        padding: '12px 16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        {/* Type Icon Badge */}
                        <div
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 8,
                            background: isAc ? '#e0f2fe' : isOutdoor ? '#fef3c7' : '#f0fdf4',
                            color: isAc ? '#0369a1' : isOutdoor ? '#b45309' : '#15803d',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {isAc ? <Wind size={16} /> : isOutdoor ? <CloudSun size={16} /> : <Home size={16} />}
                        </div>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13.5, color: '#0f172a' }}>
                              {env.type?.replace(/_/g, ' ')}
                            </strong>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                fontSize: 11,
                                fontWeight: 700,
                                background: '#f1f5f9',
                                color: '#475569',
                                padding: '2px 7px',
                                borderRadius: 4,
                              }}
                            >
                              <Thermometer size={12} />
                              <span>{env.temperature || 'N/A'}</span>
                            </span>
                            <span style={{ fontSize: 11, color: '#94a3b8' }}>({env.temperatureSource})</span>
                            <AiTemperatureEstimateBox
                              environment={env.type}
                              temperature={env.temperature}
                              variant="pill"
                            />

                            {/* Fragrance Longevity Badge with strict 6-Hour Threshold Color Logic */}
                            {(() => {
                              const hasLongevity =
                                env.actualLongevityHours !== null &&
                                env.actualLongevityHours !== undefined &&
                                !isNaN(env.actualLongevityHours) &&
                                Number(env.actualLongevityHours) > 0;
                              const numH = hasLongevity ? Number(env.actualLongevityHours) : null;
                              const isPassed = numH !== null && numH > 6;
                              const isAtOrBelow = numH !== null && numH <= 6;

                              const bg = isPassed ? '#f0fdf4' : isAtOrBelow ? '#fee2e2' : '#f8fafc';
                              const color = isPassed ? '#15803d' : isAtOrBelow ? '#991b1b' : '#64748b';
                              const border = isPassed ? '#bbf7d0' : isAtOrBelow ? '#fca5a5' : '#e2e8f0';

                              return (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    fontSize: 11,
                                    fontWeight: 800,
                                    padding: '2px 8px',
                                    borderRadius: 4,
                                    background: bg,
                                    color: color,
                                    border: `1px solid ${border}`,
                                  }}
                                >
                                  <Sparkles size={11} />
                                  <span>
                                    Fragrance Longevity:{' '}
                                    <strong>
                                      {hasLongevity ? formatHours(numH) : 'Not Recorded'}
                                    </strong>
                                    {isPassed && (
                                      <span style={{ fontSize: 10, fontWeight: 700, marginLeft: 4 }}>
                                        (&gt; 6h)
                                      </span>
                                    )}
                                    {isAtOrBelow && (
                                      <span style={{ fontSize: 10, fontWeight: 700, marginLeft: 4 }}>
                                        (≤ 6h)
                                      </span>
                                    )}
                                  </span>
                                </span>
                              );
                            })()}
                          </div>

                          <div style={{ fontSize: 12, color: '#475569', marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span>
                              Start:{' '}
                              <strong>
                                {env.startDate ? `${formatDateDisplay(env.startDate)} ` : ''}
                                {env.startTime || '—'}
                              </strong>
                              {' · '}
                              End:{' '}
                              <strong>
                                {env.endDate ? `${formatDateDisplay(env.endDate)} ` : ''}
                                {env.endTime || '—'}
                              </strong>
                            </span>
                            <span>·</span>
                            <span>
                              Observation Window:{' '}
                              {env.endTime && (env.durationMinutes || 0) > 0 ? (
                                <strong style={{ color: '#0369a1' }}>
                                  {formatMins(env.durationMinutes)}
                                </strong>
                              ) : (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    fontSize: 11,
                                    fontWeight: 700,
                                    color: '#0284c7',
                                    background: '#e0f2fe',
                                    padding: '1px 7px',
                                    borderRadius: 999,
                                    border: '1px solid #bae6fd',
                                  }}
                                >
                                  <span
                                    style={{
                                      width: 6,
                                      height: 6,
                                      borderRadius: '50%',
                                      background: '#0284c7',
                                      display: 'inline-block',
                                    }}
                                  />
                                  <span>Active / In Progress</span>
                                </span>
                              )}
                            </span>
                          </div>

                          {env.observation && (
                            <div style={{ fontSize: 12, color: '#64748b', fontStyle: 'italic', marginTop: 3 }}>
                              "{env.observation}"
                            </div>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {!env.endTime || (env.durationMinutes || 0) <= 0 ? (
                          <button
                            type="button"
                            className="ar-btn-secondary"
                            onClick={() => {
                              setEndingObsIdx(obsIdx);
                              setEndObsEndDate(getCurrentDateString());
                              setEndObsEndTime(getCurrentTimeString());
                              setEndObsManualLongevity(env.actualLongevityHours ?? '');
                              setEndObsNotes(env.observation || '');
                            }}
                            style={{
                              padding: '5px 12px',
                              fontSize: 11.5,
                              fontWeight: 700,
                              background: '#f0fdf4',
                              color: '#15803d',
                              borderColor: '#bbf7d0',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 5,
                              cursor: 'pointer',
                            }}
                          >
                            <CheckCircle2 size={13} />
                            <span>End Observation</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="ar-icon-action"
                            onClick={() => {
                              setEditingObsIdx(obsIdx);
                              setEditObsData({
                                ...env,
                                startDate: env.startDate || currentSlot.appliedDate || getCurrentDateString(),
                                endDate: env.endDate || currentSlot.appliedDate || getCurrentDateString(),
                              });
                            }}
                            title="Edit observation times or notes"
                            style={{ color: '#475569', background: '#f8fafc', border: '1px solid #e2e8f0' }}
                          >
                            <SquarePen size={13} />
                          </button>
                        )}

                        <button
                          type="button"
                          className="ar-icon-action"
                          onClick={() => handleDeleteObservation(obsIdx)}
                          title="Delete this observation"
                          style={{ color: '#ef4444' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Inline Add Observation Form */}
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <strong style={{ fontSize: 13, color: '#0f172a' }}>+ Record New Environment Observation</strong>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                {/* Environment Type Buttons */}
                <div>
                  <label className="ar-label" style={{ fontSize: 11 }}>Environment</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                    {['AC', 'NORMAL_ROOM', 'OUTDOOR'].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => handleEnvTypeChange(t)}
                        style={{
                          padding: '6px 4px',
                          fontSize: 11,
                          fontWeight: 700,
                          borderRadius: 6,
                          border: '1px solid',
                          borderColor: newEnvType === t ? 'var(--ar-green)' : '#cbd5e1',
                          background: newEnvType === t ? '#f0fdf4' : '#ffffff',
                          color: newEnvType === t ? '#15803d' : '#475569',
                          cursor: 'pointer',
                        }}
                      >
                        {t === 'NORMAL_ROOM' ? 'Room' : t}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Temperature (Mandatory Editable Celsius) */}
                <div>
                  <label className="ar-label" style={{ fontSize: 11 }}>
                    Temperature <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 28"
                      className="ar-input"
                      style={{
                        fontSize: 12,
                        padding: '5px 28px 5px 8px',
                        borderColor:
                          (newTempRequiredError && !parseCelsiusTemperature(newEnvTemp).valid) ||
                          (newEnvTemp.trim() !== '' && !parseCelsiusTemperature(newEnvTemp).valid)
                            ? '#ef4444'
                            : undefined,
                      }}
                      value={newEnvTemp}
                      onChange={(e) => {
                        setNewEnvTemp(e.target.value);
                        setNewEnvTempSource('Manual Entry');
                        if (newTempRequiredError) setNewTempRequiredError(false);
                      }}
                    />
                    {!/c\s*$/i.test(String(newEnvTemp || '')) && (
                      <span
                        style={{
                          position: 'absolute',
                          right: 8,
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

                {/* Start Date */}
                <div>
                  <label className="ar-label" style={{ fontSize: 11 }}>Start Date</label>
                  <input
                    type="date"
                    className="ar-input"
                    style={{ fontSize: 12, padding: '5px 8px' }}
                    value={newEnvStartDate}
                    onChange={(e) => setNewEnvStartDate(e.target.value)}
                  />
                </div>

                {/* Start Time */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                    <label className="ar-label" style={{ fontSize: 11, margin: 0 }}>Start Time</label>
                    <button
                      type="button"
                      onClick={() => {
                        setNewEnvStartDate(getCurrentDateString());
                        setNewEnvStart(getCurrentTimeString());
                      }}
                      style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: 10.5, cursor: 'pointer', fontWeight: 700 }}
                    >
                      Set Now
                    </button>
                  </div>
                  <input
                    type="time"
                    className="ar-input"
                    style={{ fontSize: 12, padding: '5px 8px' }}
                    value={time12To24(newEnvStart)}
                    onChange={(e) => setNewEnvStart(time24To12(e.target.value))}
                  />
                </div>

                {/* End Date */}
                <div>
                  <label className="ar-label" style={{ fontSize: 11 }}>End Date (Optional)</label>
                  <input
                    type="date"
                    className="ar-input"
                    style={{ fontSize: 12, padding: '5px 8px' }}
                    value={newEnvEndDate}
                    onChange={(e) => setNewEnvEndDate(e.target.value)}
                  />
                </div>

                {/* End Time */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                    <label className="ar-label" style={{ fontSize: 11, margin: 0 }}>End Time (Optional)</label>
                    {newEnvEnd && (
                      <button
                        type="button"
                        onClick={() => setNewEnvEnd('')}
                        style={{ background: 'none', border: 'none', color: '#64748b', fontSize: 10, cursor: 'pointer' }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    type="time"
                    className="ar-input"
                    style={{ fontSize: 12, padding: '5px 8px' }}
                    value={newEnvEnd ? time12To24(newEnvEnd) : ''}
                    onChange={(e) => {
                      setNewEnvEnd(e.target.value ? time24To12(e.target.value) : '');
                      if (e.target.value && !newEnvEndDate) {
                        setNewEnvEndDate(newEnvStartDate || getCurrentDateString());
                      }
                    }}
                  />
                </div>

                {/* Observation Window Duration */}
                <div>
                  <label className="ar-label" style={{ fontSize: 11 }}>Observation Window</label>
                  <div
                    style={{
                      padding: '5px 8px',
                      background: '#ffffff',
                      borderRadius: 6,
                      border: '1px solid #e2e8f0',
                      fontWeight: 700,
                      fontSize: 12,
                      color: newEnvEnd ? '#0369a1' : '#0284c7',
                    }}
                  >
                    {newEnvEnd ? formatMins(liveDurationMins) : 'Active / In Progress'}
                  </div>
                </div>

                {/* Actual Fragrance Longevity Input */}
                <div>
                  <label className="ar-label" style={{ fontSize: 11, color: 'var(--ar-green-dark, #2d4b06)', fontWeight: 800 }}>
                    Actual Fragrance Longevity
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="120"
                      className="ar-input"
                      style={{ fontSize: 12, padding: '5px 8px', fontWeight: 700 }}
                      placeholder="e.g. 8"
                      value={newEnvManualLongevity}
                      onChange={(e) => setNewEnvManualLongevity(e.target.value)}
                    />
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#475569' }}>Hours</span>
                  </div>
                </div>
              </div>

              {/* AI Temperature-Based Longevity Suggestion (System Guidance Only — Never Overrides Actual Longevity) */}
              <AiTemperatureEstimateBox
                environment={newEnvType}
                temperature={newEnvTemp}
                variant="callout"
                showRequiredError={newTempRequiredError}
              />

              {/* Observation Text Input & Add Button */}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="ar-input"
                  style={{ flex: 1, minWidth: 240, fontSize: 12.5, padding: '6px 10px' }}
                  placeholder="Record projection, sillage, off-notes, or performance behavior..."
                  value={newEnvObs}
                  onChange={(e) => setNewEnvObs(e.target.value)}
                />
                <button
                  type="button"
                  className="ar-btn-primary"
                  onClick={handleAddObservation}
                  disabled={saving}
                  style={{ padding: '6px 14px', fontSize: 12, fontWeight: 700, background: 'var(--ar-green)', color: '#ffffff' }}
                >
                  <Plus size={14} />
                  <span>{newEnvEnd ? 'Add Completed Observation' : 'Start Active Observation'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Section: Longevity Summary & Calculations */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '16px 20px',
            }}
          >
            <h4 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
              Longevity Metrics & Performance Breakdown
            </h4>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 14px' }}>
                <span style={{ fontSize: 11, color: '#0369a1', fontWeight: 700, textTransform: 'uppercase' }}>AC Longevity</span>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                  {currentSlot.acLongevityHours !== null && currentSlot.acLongevityHours !== undefined
                    ? formatHours(currentSlot.acLongevityHours)
                    : 'Not Recorded'}
                </div>
              </div>

              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 14px' }}>
                <span style={{ fontSize: 11, color: '#15803d', fontWeight: 700, textTransform: 'uppercase' }}>Normal Room</span>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                  {currentSlot.normalRoomLongevityHours !== null && currentSlot.normalRoomLongevityHours !== undefined
                    ? formatHours(currentSlot.normalRoomLongevityHours)
                    : 'Not Recorded'}
                </div>
              </div>

              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 14px' }}>
                <span style={{ fontSize: 11, color: '#b45309', fontWeight: 700, textTransform: 'uppercase' }}>Outdoor Longevity</span>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                  {currentSlot.outdoorLongevityHours !== null && currentSlot.outdoorLongevityHours !== undefined
                    ? formatHours(currentSlot.outdoorLongevityHours)
                    : 'Not Recorded'}
                </div>
              </div>

              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 14px' }}>
                <span style={{ fontSize: 11, color: '#475569', fontWeight: 700, textTransform: 'uppercase' }}>Calculated Average</span>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                  {currentSlot.calculatedAverageHours !== null && currentSlot.calculatedAverageHours !== undefined
                    ? formatHours(currentSlot.calculatedAverageHours)
                    : 'Not Recorded'}
                </div>
              </div>

              <div style={{ background: '#ffffff', border: '1.5px solid var(--ar-green)', borderRadius: 8, padding: '10px 14px' }}>
                <span style={{ fontSize: 11, color: 'var(--ar-green-dark, #2d4b06)', fontWeight: 800, textTransform: 'uppercase' }}>
                  Overall Observed Longevity
                </span>
                <div style={{ fontSize: 18, fontWeight: 900, color: 'var(--ar-green-dark, #2d4b06)', marginTop: 2 }}>
                  {currentSlot.actualFragranceLongevityHours !== null && currentSlot.actualFragranceLongevityHours !== undefined
                    ? formatHours(currentSlot.actualFragranceLongevityHours)
                    : currentSlot.calculatedAverageHours !== null && currentSlot.calculatedAverageHours !== undefined
                    ? formatHours(currentSlot.calculatedAverageHours)
                    : 'Not Recorded'}
                </div>
              </div>
            </div>

            {/* Rejection Longevity Recommendation */}
            <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#475569' }}>
                System Longevity Recommendation (Threshold {thresholdHours}h):
              </span>
              {!hasManualLongevity ? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12,
                    fontWeight: 700,
                    padding: '3px 10px',
                    borderRadius: 999,
                    background: '#f1f5f9',
                    color: '#475569',
                    border: '1px solid #cbd5e1',
                  }}
                >
                  <Clock size={12} />
                  <span>AWAITING MANUAL LONGEVITY ENTRY (Testing In Progress)</span>
                </span>
              ) : isRecommendedReject ? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 12,
                    fontWeight: 800,
                    padding: '3px 10px',
                    borderRadius: 999,
                    background: '#fee2e2',
                    color: '#991b1b',
                    border: '1px solid #fca5a5',
                  }}
                >
                  <AlertTriangle size={12} />
                  <span>RECOMMENDED FOR REJECTION ({formatHours(slotManualHours)} ≤ {thresholdHours}h)</span>
                </span>
              ) : (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 12,
                    fontWeight: 800,
                    padding: '3px 10px',
                    borderRadius: 999,
                    background: '#dcfce7',
                    color: '#15803d',
                    border: '1px solid #86efac',
                  }}
                >
                  <CheckCircle2 size={12} />
                  <span>LONGEVITY PASSED ({formatHours(slotManualHours)} &gt; {thresholdHours}h)</span>
                </span>
              )}
            </div>
          </div>

          {/* Section: Owner Final Decision & Assessment */}
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: '16px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
              Owner Final Decision & Longevity Assessment
            </h4>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div>
                <label className="ar-label">
                  <span>Actual Fragrance Longevity</span>
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="120"
                    placeholder="e.g. 6.5"
                    className="ar-input"
                    style={{ width: 140, fontWeight: 700, fontSize: 13 }}
                    value={actualFragranceHours}
                    onChange={(e) => setActualFragranceHours(e.target.value)}
                  />
                  <span style={{ fontWeight: 700, color: '#475569', fontSize: 13 }}>Hours</span>
                </div>
                <small style={{ display: 'block', marginTop: 4, color: '#64748b', fontSize: 11.5 }}>
                  Enter the actual observed fragrance longevity. This is independent of the environment observation end time.
                </small>
              </div>

              <div>
                <label className="ar-label">
                  <span>Current Decision Status</span>
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 38 }}>
                  <strong
                    style={{
                      fontSize: 13,
                      padding: '4px 10px',
                      borderRadius: 6,
                      background:
                        currentSlot.ownerDecision === 'PASS'
                          ? '#dcfce7'
                          : currentSlot.ownerDecision === 'REJECT'
                          ? '#fee2e2'
                          : '#f1f5f9',
                      color:
                        currentSlot.ownerDecision === 'PASS'
                          ? '#15803d'
                          : currentSlot.ownerDecision === 'REJECT'
                          ? '#991b1b'
                          : '#475569',
                    }}
                  >
                    {currentSlot.ownerDecision || 'PENDING'}
                  </strong>
                  {currentSlot.rejectionReason && (
                    <span style={{ fontSize: 12, color: '#991b1b' }}>({currentSlot.rejectionReason})</span>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="ar-label">
                <span>Owner Final Assessment Notes</span>
              </label>
              <textarea
                className="ar-input"
                rows={3}
                placeholder="Good performance in AC, moderate performance indoors and weaker projection outdoors..."
                value={ownerAssessment}
                onChange={(e) => setOwnerAssessment(e.target.value)}
              />
            </div>

            {/* Action Buttons: Pass vs Reject */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingTop: 8 }}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="ar-btn-primary"
                  onClick={() => handleRecordResult('PASS')}
                  disabled={saving}
                  style={{
                    background: '#16a34a',
                    padding: '8px 20px',
                    fontSize: 13,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Check size={16} />
                  <span>✓ Pass Fragrance</span>
                </button>

                <button
                  type="button"
                  className="ar-btn-secondary"
                  onClick={() => setShowRejectDialog(true)}
                  disabled={saving}
                  style={{
                    borderColor: '#fca5a5',
                    color: '#991b1b',
                    background: '#ffffff',
                    padding: '8px 20px',
                    fontSize: 13,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <XCircle size={16} />
                  <span>✕ Reject Fragrance</span>
                </button>
              </div>

              <span style={{ fontSize: 11.5, color: '#64748b' }}>
                Recording PASS or REJECT permanently stops 24-hour reminder alerts for this slot.
              </span>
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
          <button type="button" className="ar-btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>

        {/* =========================================================================
            Inner Dialog: Reject Reason Prompt
           ========================================================================= */}
        {showRejectDialog && (
          <div
            className="ar-modal-backdrop"
            style={{ zIndex: 70 }}
            onClick={() => setShowRejectDialog(false)}
          >
            <div
              className="ar-modal"
              style={{
                width: '90vw',
                maxWidth: 480,
                background: '#ffffff',
                borderRadius: 12,
                padding: '20px',
                boxShadow: '0 24px 60px rgba(0,0,0,0.25)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h4 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 800, color: '#991b1b' }}>
                Move to Rejected Samples?
              </h4>
              <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
                Specify the primary reason for rejecting {sample.cnoSerial}. The original CNO stock sample will remain completely preserved in stock inventory.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                {[
                  'Poor longevity',
                  'Weak projection',
                  'Off note',
                  'Unsuitable for production',
                  'Other',
                ].map((r) => (
                  <label
                    key={r}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 13,
                      color: '#1e293b',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="radio"
                      name="rejectionReason"
                      value={r}
                      checked={rejectionReason === r}
                      onChange={() => setRejectionReason(r)}
                    />
                    <span>{r}</span>
                  </label>
                ))}
              </div>

              {rejectionReason === 'Other' && (
                <div style={{ marginBottom: 16 }}>
                  <input
                    type="text"
                    className="ar-input"
                    placeholder="Describe custom rejection reason..."
                    value={customRejectionReason}
                    onChange={(e) => setCustomRejectionReason(e.target.value)}
                  />
                </div>
              )}

              <div className="ar-modal-footer" style={{ padding: '12px 0 0', background: 'transparent', borderTop: 'none', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="ar-btn-secondary"
                  onClick={() => setShowRejectDialog(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ar-btn-primary"
                  style={{ background: '#dc2626', color: '#ffffff' }}
                  onClick={() => handleRecordResult('REJECT', rejectionReason)}
                  disabled={saving}
                >
                  Confirm Rejection
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            Inner Dialog: Complete / End Active Observation
           ========================================================================= */}
        {endingObsIdx !== null && (
          <div
            className="ar-modal-backdrop"
            style={{ zIndex: 75 }}
            onClick={() => setEndingObsIdx(null)}
          >
            <div
              className="ar-modal"
              style={{
                width: '90vw',
                maxWidth: 480,
                background: '#ffffff',
                borderRadius: 12,
                padding: '22px',
                boxShadow: '0 24px 60px rgba(0,0,0,0.25)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Clock size={18} style={{ color: 'var(--ar-green-dark, #2d4b06)' }} />
                <h4 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                  Complete {currentSlot.environments?.[endingObsIdx]?.type?.replace(/_/g, ' ')} Observation
                </h4>
              </div>
              <p style={{ margin: '0 0 16px', fontSize: 12.5, color: '#64748b', lineHeight: 1.5 }}>
                Started at{' '}
                <strong>
                  {currentSlot.environments?.[endingObsIdx]?.startDate
                    ? `${formatDateDisplay(currentSlot.environments[endingObsIdx].startDate)} `
                    : ''}
                  {currentSlot.environments?.[endingObsIdx]?.startTime}
                </strong>
                . Enter the conclusion time and actual fragrance longevity.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 18 }}>
                {/* Date & Time Grid */}
                <div className="ar-responsive-2" style={{ gap: 10 }}>
                  <div>
                    <label className="ar-label" style={{ fontSize: 11 }}>End Date</label>
                    <input
                      type="date"
                      className="ar-input"
                      value={endObsEndDate}
                      onChange={(e) => setEndObsEndDate(e.target.value)}
                    />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                      <label className="ar-label" style={{ fontSize: 11, margin: 0 }}>End Time</label>
                      <button
                        type="button"
                        onClick={() => {
                          setEndObsEndDate(getCurrentDateString());
                          setEndObsEndTime(getCurrentTimeString());
                        }}
                        style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: 10.5, cursor: 'pointer', fontWeight: 700 }}
                      >
                        Set Current Time
                      </button>
                    </div>
                    <input
                      type="time"
                      className="ar-input"
                      value={time12To24(endObsEndTime)}
                      onChange={(e) => setEndObsEndTime(time24To12(e.target.value))}
                    />
                  </div>
                </div>

                {/* Observation Window Duration Preview */}
                <div
                  style={{
                    fontSize: 12,
                    color: '#475569',
                    background: '#f8fafc',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span>Observation Window (Record Duration):</span>
                  <strong style={{ color: '#0369a1', fontSize: 13 }}>
                    {formatMins(
                      calculateMultiDayDurationMins(
                        currentSlot.environments?.[endingObsIdx]?.startDate,
                        currentSlot.environments?.[endingObsIdx]?.startTime,
                        endObsEndDate,
                        endObsEndTime
                      )
                    )}
                  </strong>
                </div>

                {/* Actual Fragrance Longevity Input */}
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <label className="ar-label" style={{ fontSize: 11.5, margin: 0, color: '#166534', fontWeight: 700 }}>
                      Actual Fragrance Longevity (Scent on Skin)
                    </label>
                    <span style={{ fontSize: 10.5, color: '#15803d' }}>Hours</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="120"
                      className="ar-input"
                      placeholder="e.g. 8"
                      value={endObsManualLongevity}
                      onChange={(e) => setEndObsManualLongevity(e.target.value)}
                      style={{ background: '#ffffff', fontWeight: 700, fontSize: 14 }}
                    />
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#166534' }}>Hours</span>
                  </div>
                  <small style={{ fontSize: 10.5, color: '#15803d', display: 'block', marginTop: 4 }}>
                    Enter how long the fragrance scent performed on skin. Independent of observation duration.
                  </small>
                </div>

                <div>
                  <label className="ar-label" style={{ fontSize: 11.5 }}>
                    Dry-Down & Projection Observations (Optional)
                  </label>
                  <textarea
                    className="ar-input"
                    rows={2}
                    value={endObsNotes}
                    onChange={(e) => setEndObsNotes(e.target.value)}
                    placeholder="Drydown, projection notes, or off-note performance..."
                  />
                </div>
              </div>

              <div className="ar-modal-footer" style={{ padding: '12px 0 0', background: 'transparent', borderTop: 'none', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="ar-btn-secondary"
                  onClick={() => setEndingObsIdx(null)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ar-btn-primary"
                  style={{ background: 'var(--ar-green)', color: '#ffffff', fontWeight: 700 }}
                  onClick={handleConfirmEndObservation}
                  disabled={saving}
                >
                  Confirm & Complete
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            Inner Dialog: Edit Existing Observation
           ========================================================================= */}
        {editingObsIdx !== null && editObsData && (
          <div
            className="ar-modal-backdrop"
            style={{ zIndex: 75 }}
            onClick={() => {
              setEditingObsIdx(null);
              setEditObsData(null);
            }}
          >
            <div
              className="ar-modal"
              style={{
                width: '90vw',
                maxWidth: 480,
                background: '#ffffff',
                borderRadius: 12,
                padding: '22px',
                boxShadow: '0 24px 60px rgba(0,0,0,0.25)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <SquarePen size={18} style={{ color: 'var(--ar-green-dark, #2d4b06)' }} />
                <h4 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                  Edit {editObsData.type?.replace(/_/g, ' ')} Observation
                </h4>
              </div>
              <p style={{ margin: '0 0 16px', fontSize: 12.5, color: '#64748b' }}>
                Adjust environment timestamps, temperature, or notes. Longevity metrics will update automatically.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 18 }}>
                {/* Start Date & Start Time */}
                <div className="ar-responsive-2" style={{ gap: 10 }}>
                  <div>
                    <label className="ar-label" style={{ fontSize: 11 }}>Start Date</label>
                    <input
                      type="date"
                      className="ar-input"
                      value={editObsData.startDate || ''}
                      onChange={(e) => setEditObsData({ ...editObsData, startDate: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="ar-label" style={{ fontSize: 11 }}>Start Time</label>
                    <input
                      type="time"
                      className="ar-input"
                      value={time12To24(editObsData.startTime || '')}
                      onChange={(e) => setEditObsData({ ...editObsData, startTime: time24To12(e.target.value) })}
                    />
                  </div>
                </div>

                {/* End Date & End Time */}
                <div className="ar-responsive-2" style={{ gap: 10 }}>
                  <div>
                    <label className="ar-label" style={{ fontSize: 11 }}>End Date (Optional)</label>
                    <input
                      type="date"
                      className="ar-input"
                      value={editObsData.endDate || ''}
                      onChange={(e) => setEditObsData({ ...editObsData, endDate: e.target.value })}
                    />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                      <label className="ar-label" style={{ fontSize: 11, margin: 0 }}>End Time (Optional)</label>
                      {editObsData.endTime && (
                        <button
                          type="button"
                          onClick={() => setEditObsData({ ...editObsData, endTime: '', endDate: '' })}
                          style={{ background: 'none', border: 'none', color: '#64748b', fontSize: 10, cursor: 'pointer' }}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <input
                      type="time"
                      className="ar-input"
                      value={editObsData.endTime ? time12To24(editObsData.endTime) : ''}
                      onChange={(e) =>
                        setEditObsData({
                          ...editObsData,
                          endTime: e.target.value ? time24To12(e.target.value) : '',
                          endDate: e.target.value && !editObsData.endDate ? (editObsData.startDate || getCurrentDateString()) : editObsData.endDate,
                        })
                      }
                    />
                  </div>
                </div>

                {/* Temperature & Observation Duration */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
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
                          paddingRight: 28,
                          borderColor: !parseCelsiusTemperature(editObsData.temperature).valid ? '#ef4444' : undefined,
                        }}
                        value={editObsData.temperature || ''}
                        onChange={(e) => setEditObsData({ ...editObsData, temperature: e.target.value })}
                        placeholder="e.g. 23"
                      />
                      {!/c\s*$/i.test(String(editObsData.temperature || '')) && (
                        <span
                          style={{
                            position: 'absolute',
                            right: 8,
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
                    <label className="ar-label" style={{ fontSize: 11 }}>Observation Window</label>
                    <div
                      style={{
                        padding: '6px 8px',
                        background: '#f8fafc',
                        borderRadius: 6,
                        border: '1px solid #e2e8f0',
                        fontWeight: 700,
                        fontSize: 12,
                        color: editObsData.endTime ? '#0369a1' : '#0284c7',
                      }}
                    >
                      {editObsData.endTime
                        ? formatMins(
                            calculateMultiDayDurationMins(
                              editObsData.startDate,
                              editObsData.startTime,
                              editObsData.endDate,
                              editObsData.endTime
                            )
                          )
                        : 'Active / In Progress'}
                    </div>
                  </div>
                </div>

                <AiTemperatureEstimateBox
                  environment={editObsData.type}
                  temperature={editObsData.temperature}
                  variant="callout"
                  showRequiredError
                />

                {/* Actual Fragrance Longevity Input */}
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <label className="ar-label" style={{ fontSize: 11.5, margin: 0, color: '#166534', fontWeight: 700 }}>
                      Actual Fragrance Longevity (Scent on Skin)
                    </label>
                    <span style={{ fontSize: 10.5, color: '#15803d' }}>Hours</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="120"
                      className="ar-input"
                      placeholder="e.g. 8"
                      value={editObsData.actualLongevityHours ?? ''}
                      onChange={(e) => setEditObsData({ ...editObsData, actualLongevityHours: e.target.value })}
                      style={{ background: '#ffffff', fontWeight: 700, fontSize: 14 }}
                    />
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#166534' }}>Hours</span>
                  </div>
                  <small style={{ fontSize: 10.5, color: '#15803d', display: 'block', marginTop: 4 }}>
                    Enter how long the fragrance scent performed on skin. Independent of observation duration.
                  </small>
                </div>

                <div>
                  <label className="ar-label" style={{ fontSize: 11 }}>Observation Notes</label>
                  <textarea
                    className="ar-input"
                    rows={2}
                    value={editObsData.observation || ''}
                    onChange={(e) => setEditObsData({ ...editObsData, observation: e.target.value })}
                    placeholder="Drydown and projection behavior..."
                  />
                </div>
              </div>

              <div className="ar-modal-footer" style={{ padding: '12px 0 0', background: 'transparent', borderTop: 'none', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="ar-btn-secondary"
                  onClick={() => {
                    setEditingObsIdx(null);
                    setEditObsData(null);
                  }}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ar-btn-primary"
                  style={{ background: 'var(--ar-green)', color: '#ffffff', fontWeight: 700 }}
                  onClick={handleSaveEditObservation}
                  disabled={saving}
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
