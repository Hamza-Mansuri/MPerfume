import mongoose from 'mongoose';
import Trial from '../models/Trial.js';
import CnoSample from '../models/CnoSample.js';
import { MOTIWALA_WAREHOUSE_COORDINATES } from './cnoController.js';

export const MIN_TRIAL_TEMP_C = -20;
export const MAX_TRIAL_TEMP_C = 65;

/**
 * Validates explicitly provided environment temperature strings (e.g. "28", "28°C", "33 °C").
 * Allows legacy omitting callers (`undefined`) cleanly while rejecting empty strings or non-Celsius text.
 */
export function validateTrialEnvTemperature(rawInput) {
  if (rawInput === undefined) {
    return { valid: true, provided: false, normalized: undefined };
  }
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return { valid: false, provided: true, message: 'Temperature is mandatory for each environment observation.' };
  }
  const match = trimmed.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(?:°\s*[cC]|[cC])?$/);
  if (!match) {
    return { valid: false, provided: true, message: 'Enter a valid numeric Celsius temperature (e.g. 28 or 28°C).' };
  }
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num < MIN_TRIAL_TEMP_C || num > MAX_TRIAL_TEMP_C) {
    return { valid: false, provided: true, message: `Temperature must be between ${MIN_TRIAL_TEMP_C}°C and ${MAX_TRIAL_TEMP_C}°C.` };
  }
  const rounded = Math.round(num * 10) / 10;
  return { valid: true, provided: true, normalized: `${rounded}°C` };
}

// Auto-generate serial: e.g. TR-2026-0001
export async function generateNextTrialSerial() {
  const currentYear = new Date().getFullYear();
  const prefix = `TR-${currentYear}-`;

  const latest = await Trial.findOne({ trialSerial: new RegExp(`^${prefix}`) })
    .sort({ trialSerial: -1 })
    .lean();

  if (!latest || !latest.trialSerial) {
    return `${prefix}0001`;
  }

  const parts = latest.trialSerial.split('-');
  const lastNum = parseInt(parts[2], 10);
  const nextNum = isNaN(lastNum) ? 1 : lastNum + 1;
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

// Convert "04:24 PM" or "16:24" to 24-hour "HH:mm"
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

    // Parse date components (handles YYYY-MM-DD or DD/MM/YYYY)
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

    // Parse time components (handles 12-hour "06:00 PM" or 24-hour "18:00")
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

  // Fallback to app.appliedAt if valid Date/ISO
  if (appliedAt) {
    const d = new Date(appliedAt);
    if (!isNaN(d.getTime())) return d;
  }

  return new Date();
}

// Convert "12:04 PM" or "14:30" string to minutes from start of day
export function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const clean = timeStr.trim().toUpperCase();

  // Handle 12-hour AM/PM format (e.g. "01:30 PM", "12:00 AM")
  const match12 = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/);
  if (match12) {
    let hours = parseInt(match12[1], 10);
    const minutes = parseInt(match12[2], 10);
    const modifier = match12[3];

    if (modifier === 'PM' && hours < 12) hours += 12;
    if (modifier === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
  }

  // Handle 24-hour format (e.g. "14:30")
  const match24 = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const hours = parseInt(match24[1], 10);
    const minutes = parseInt(match24[2], 10);
    return hours * 60 + minutes;
  }

  return null;
}

// Calculate duration between start and end time in minutes (intra-day)
export function calculateDurationMinutes(startTime, endTime) {
  const startMins = parseTimeToMinutes(startTime);
  const endMins = parseTimeToMinutes(endTime);

  if (startMins === null || endMins === null) return 0;
  let diff = endMins - startMins;
  if (diff < 0) {
    // Crosses midnight
    diff += 24 * 60;
  }
  return diff;
}

// Calculate observation duration across days or intra-day
export function calculateMultiDayDuration(startDate, startTime, endDate, endTime) {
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

  return calculateDurationMinutes(startTime, endTime);
}

// Format minutes into clean human string: e.g. 90 -> "1h 30m"
export function formatMinutesToHuman(minutes) {
  if (!minutes || minutes <= 0) return '0m';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

// Format hours into clean human string: e.g. 6.5 -> "6.5h", 8 -> "8h"
export function formatHoursToHuman(hours) {
  if (hours === null || hours === undefined || isNaN(hours) || hours <= 0) {
    return 'Not Recorded';
  }
  const num = Number(hours);
  return num % 1 === 0 ? `${num}h` : `${num.toFixed(1)}h`;
}

// Evaluate recommendation based on threshold (default 6 hours)
// Compares strictly against manual fragrance longevity
export function evaluateRecommendation(longevityHours, thresholdHours = 6, hasCompletedObservations = true) {
  if (longevityHours === null || longevityHours === undefined || isNaN(longevityHours) || longevityHours <= 0) {
    return 'PENDING_DATA';
  }
  // If passed as minutes (> 120 e.g. 360), normalize to hours
  let hours = Number(longevityHours);
  if (hours > 120) {
    hours = hours / 60;
  }
  return hours <= thresholdHours
    ? 'RECOMMENDED_FOR_REJECTION'
    : 'LONGEVITY_PASSED';
}

// Calculate longevity metrics strictly from manually entered fragrance longevity
export function calculateManualLongevityMetrics(envs = [], manualSlotHours = null) {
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

  // Average is calculated strictly across environments that have a recorded manual longevity!
  let avgHours = null;
  if (envsWithLongevity.length > 0) {
    const sumHours = envsWithLongevity.reduce((sum, e) => sum + Number(e.actualLongevityHours), 0);
    avgHours = Number((sumHours / envsWithLongevity.length).toFixed(1));
  }

  // Slot-level overall fragrance longevity:
  // If explicitly specified by owner in slot, use it. Otherwise, default to calculated average of recorded environments!
  let overallHours = null;
  if (manualSlotHours !== null && manualSlotHours !== undefined && !isNaN(manualSlotHours) && Number(manualSlotHours) > 0) {
    overallHours = Number(Number(manualSlotHours).toFixed(1));
  } else if (avgHours !== null) {
    overallHours = avgHours;
  }

  const hasManualLongevity = overallHours !== null && overallHours > 0;

  return {
    acHours,
    roomHours,
    outdoorHours,
    avgHours,
    overallHours,
    acMinutes: acHours !== null ? Math.round(acHours * 60) : 0,
    roomMinutes: roomHours !== null ? Math.round(roomHours * 60) : 0,
    outdoorMinutes: outdoorHours !== null ? Math.round(outdoorHours * 60) : 0,
    avgMinutes: avgHours !== null ? Math.round(avgHours * 60) : 0,
    overallMinutes: overallHours !== null ? Math.round(overallHours * 60) : 0,
    hasManualLongevity,
    recordedEnvCount: envsWithLongevity.length,
    finalObservedLongevity: hasManualLongevity ? formatHoursToHuman(overallHours) : 'Not Recorded',
  };
}

// Backward-compatible alias for calculateCompletedLongevityMetrics
export function calculateCompletedLongevityMetrics(envs = [], manualOverallMinutes = 0) {
  // If manual longevity is present, calculate using manual longevity
  const manualMetrics = calculateManualLongevityMetrics(
    envs,
    manualOverallMinutes > 0 ? manualOverallMinutes / 60 : null
  );

  // If no manual longevity entered yet, compute observation record durations for fallback
  const completedEnvs = (envs || []).filter((e) => e.endTime && (e.durationMinutes || 0) > 0);
  const totalMinutesFromEnvs = completedEnvs.reduce((sum, e) => sum + (e.durationMinutes || 0), 0);
  const totalMinutes = manualMetrics.hasManualLongevity
    ? manualMetrics.overallMinutes
    : manualOverallMinutes > 0
    ? manualOverallMinutes
    : totalMinutesFromEnvs;

  return {
    totalMinutes,
    acMinutes: manualMetrics.acMinutes || completedEnvs.filter((e) => e.type === 'AC').reduce((sum, e) => sum + (e.durationMinutes || 0), 0),
    roomMinutes: manualMetrics.roomMinutes || completedEnvs.filter((e) => e.type === 'NORMAL_ROOM').reduce((sum, e) => sum + (e.durationMinutes || 0), 0),
    outdoorMinutes: manualMetrics.outdoorMinutes || completedEnvs.filter((e) => e.type === 'OUTDOOR').reduce((sum, e) => sum + (e.durationMinutes || 0), 0),
    avgMinutes: manualMetrics.avgMinutes || (completedEnvs.length > 0 ? Math.round(totalMinutesFromEnvs / completedEnvs.length) : 0),
    completedCount: completedEnvs.length,
    activeCount: (envs || []).length - completedEnvs.length,
    hasCompleted: manualMetrics.hasManualLongevity || completedEnvs.length > 0 || totalMinutes > 0,
    ...manualMetrics,
  };
}

// Map minutes to bracket
export function getLongevityBracket(minutes) {
  if (!minutes || minutes <= 0) return '';
  const hrs = minutes / 60;
  if (hrs < 3) return '< 3 hours';
  if (hrs <= 6) return '3–6 hours';
  if (hrs <= 8) return '6–8 hours';
  if (hrs <= 12) return '8–12 hours';
  return '12+ hours';
}

// Compute aggregate session summary from individual sample decisions
export function getTrialSessionAggregate(trial) {
  const apps = trial.applications || [];
  const total = apps.length;
  const passed = apps.filter(
    (a) => a.ownerDecision === 'PASS' || a.decisionStatus === 'PASSED'
  ).length;
  const rejected = apps.filter(
    (a) => a.ownerDecision === 'REJECT' || a.decisionStatus === 'REJECTED'
  ).length;
  const pending = total - (passed + rejected);

  let aggregateStatus = 'TESTING';
  let label = 'TESTING';

  if (total === 0) {
    aggregateStatus = 'TESTING';
    label = 'TESTING';
  } else if (pending === 0) {
    if (rejected === 0) {
      aggregateStatus = 'COMPLETED';
      label = 'COMPLETED — ALL PASSED';
    } else if (passed === 0) {
      aggregateStatus = 'REJECTED';
      label = 'COMPLETED — ALL REJECTED';
    } else {
      aggregateStatus = 'COMPLETED_MIXED';
      label = 'COMPLETED — MIXED DECISION';
    }
  } else if (passed > 0 || rejected > 0) {
    aggregateStatus = 'MIXED_IN_PROGRESS';
    label = 'MIXED / IN PROGRESS';
  } else {
    aggregateStatus = 'TESTING';
    label = 'TESTING';
  }

  return {
    total,
    passed,
    rejected,
    pending,
    aggregateStatus,
    label,
  };
}

// 1. GET /api/trials — List trials with filtering, pagination and KPI stats
export async function getAllTrials(req, res, next) {
  try {
    const { status, position, supplier, q, page = 1, limit = 20 } = req.query;
    const filter = {};

    if (status && status !== 'All') {
      filter.status = status;
    }
    if (position && position !== 'All') {
      filter['applications.position'] = position;
    }
    if (supplier) {
      filter['applications.sampleSnapshot.supplierName'] = new RegExp(supplier, 'i');
    }
    if (q) {
      const qReg = new RegExp(q, 'i');
      filter.$or = [
        { trialSerial: qReg },
        { 'applications.sampleSnapshot.cnoSerial': qReg },
        { 'applications.sampleSnapshot.parentBatchSerial': qReg },
        { 'applications.sampleSnapshot.supplierName': qReg },
        { 'applications.sampleSnapshot.code': qReg },
        { 'applications.sampleSnapshot.inspiration': qReg },
        { 'applications.sampleSnapshot.usedInProduct': qReg },
        { notes: qReg },
      ];
    }

    const skip = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));

    const [trials, totalCount] = await Promise.all([
      Trial.find(filter)
        .sort({ startedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Trial.countDocuments(filter),
    ]);

    // Attach aggregateSummary to every trial session
    const trialsWithSummary = trials.map((tr) => ({
      ...tr,
      aggregateSummary: getTrialSessionAggregate(tr),
    }));

    // Compute KPI Dashboard Statistics
    const allTrials = await Trial.find({}).lean();
    const now = new Date();

    let pendingCount = 0;
    let currentlyTestingCount = 0;
    let completedCount = 0;
    let rejectedCount = 0;
    let dueForResultCount = 0;
    let totalSamplesTested = 0;

    allTrials.forEach((tr) => {
      if (tr.status === 'DRAFT') pendingCount++;

      (tr.applications || []).forEach((app) => {
        totalSamplesTested++;
        if (app.ownerDecision === 'REJECT' || app.decisionStatus === 'REJECTED') {
          rejectedCount++;
        } else if (app.ownerDecision === 'PASS' || app.decisionStatus === 'PASSED') {
          completedCount++;
        } else {
          // Check if exactly 24 hours have elapsed using sample-level instant in Asia/Kolkata
          const appliedInstant = getSampleAppliedInstant(app);
          const appliedTimeMs = appliedInstant.getTime();
          const dueTimeMs = appliedTimeMs + 24 * 60 * 60 * 1000;

          if (now.getTime() >= dueTimeMs) {
            dueForResultCount++;
          } else {
            currentlyTestingCount++;
          }
        }
      });
    });

    res.json({
      success: true,
      trials: trialsWithSummary,
      pagination: {
        page: parseInt(page, 10),
        limit: limitNum,
        total: totalCount,
        totalPages: Math.ceil(totalCount / limitNum) || 1,
      },
      stats: {
        pendingTrials: pendingCount,
        currentlyTesting: currentlyTestingCount,
        completed: completedCount,
        rejected: rejectedCount,
        dueForResult: dueForResultCount,
        totalTrialSamples: totalSamplesTested,
      },
    });
  } catch (err) {
    next(err);
  }
}

// 2. POST /api/trials — Create a new Trial Session with 1 to 4 application slots
export async function createTrial(req, res, next) {
  try {
    const {
      title,
      applications = [],
      rejectionRuleThresholdHours = 6,
      evaluator = 'Hamza Mansuri',
      notes = '',
    } = req.body;

    if (!Array.isArray(applications) || applications.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one application slot (Left/Right Arm) is required to start a trial.',
      });
    }

    if (applications.length > 4) {
      return res.status(400).json({
        success: false,
        message: 'A trial session can contain a maximum of 4 application positions.',
      });
    }

    // Check for duplicate positions
    const usedPositions = new Set();
    for (const app of applications) {
      if (!app.position) {
        return res.status(400).json({ success: false, message: 'Position is required for all applications.' });
      }
      if (usedPositions.has(app.position)) {
        return res.status(400).json({
          success: false,
          message: `Duplicate application position detected: ${app.position}. Each position must be unique.`,
        });
      }
      usedPositions.add(app.position);
    }

    // Generate authoritative trial serial
    const trialSerial = await generateNextTrialSerial();
    const now = new Date();

    // Process each application slot and populate sample snapshot
    const processedApplications = [];
    for (const app of applications) {
      const cnoSample = await CnoSample.findById(app.cnoSampleId).lean();
      if (!cnoSample) {
        return res.status(404).json({
          success: false,
          message: `Referenced CNO stock sample ${app.cnoSampleId} not found in database.`,
        });
      }

      // Authoritative applied date and time in Asia/Kolkata
      const appliedInstant = getSampleAppliedInstant(app);
      const appliedAt = appliedInstant;
      const appliedDate =
        app.appliedDate || appliedAt.toISOString().slice(0, 10);
      const appliedTime =
        app.appliedTime ||
        appliedAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

      // 24 hours reminder due time
      const resultDueAt = new Date(appliedAt.getTime() + 24 * 60 * 60 * 1000);

      // Environment observations with duration calculations, temperature validation, and manual longevity
      const envs = [];
      for (const env of app.environments || []) {
        const tempCheck = validateTrialEnvTemperature(env.temperature);
        if (!tempCheck.valid) {
          return res.status(400).json({ success: false, message: tempCheck.message });
        }

        const durationMins =
          calculateMultiDayDuration(env.startDate, env.startTime, env.endDate, env.endTime) ||
          calculateDurationMinutes(env.startTime, env.endTime) ||
          env.durationMinutes ||
          0;

        const manualHours =
          env.actualLongevityHours !== undefined && env.actualLongevityHours !== null && env.actualLongevityHours !== ''
            ? parseFloat(env.actualLongevityHours)
            : null;

        envs.push({
          type: env.type || env.environmentType || 'NORMAL_ROOM',
          temperature: tempCheck.provided ? tempCheck.normalized : '',
          temperatureSource: env.temperatureSource || 'Manual Entry',
          startDate: env.startDate || '',
          startTime: env.startTime || '',
          endDate: env.endDate || '',
          endTime: env.endTime || '',
          durationMinutes: durationMins,
          actualLongevityHours: manualHours,
          actualLongevityMinutes: manualHours !== null ? Math.round(manualHours * 60) : 0,
          observation: env.observation || env.observations || '',
        });
      }

      const slotManualHours =
        app.actualFragranceLongevityHours !== undefined && app.actualFragranceLongevityHours !== null && app.actualFragranceLongevityHours !== ''
          ? parseFloat(app.actualFragranceLongevityHours)
          : null;

      const metrics = calculateManualLongevityMetrics(envs, slotManualHours);
      const totalMinutes = metrics.overallMinutes;
      const acMinutes = metrics.acMinutes;
      const roomMinutes = metrics.roomMinutes;
      const outdoorMinutes = metrics.outdoorMinutes;
      const avgMinutes = metrics.avgMinutes;

      // Resolve specific child formulation if referenced (strictly prioritize formulationId)
      let childItem = null;
      if (Array.isArray(cnoSample.items) && cnoSample.items.length > 0) {
        if (app.formulationId) {
          childItem = cnoSample.items.find(
            (it) => it.formulationId === app.formulationId || it.serialNo === app.formulationId
          );
        }
        if (!childItem && app.stageId) {
          childItem = cnoSample.items.find((it) => it.stageId === app.stageId);
        }
        if (!childItem && (app.cnoSerial || app.code)) {
          childItem = cnoSample.items.find((it) => {
            if (app.cnoSerial && app.code) {
              return (
                (it.formulationId === app.cnoSerial || it.serialNo === app.cnoSerial) &&
                String(it.code).trim() === String(app.code).trim()
              );
            }
            if (app.cnoSerial) {
              return it.formulationId === app.cnoSerial || it.serialNo === app.cnoSerial;
            }
            if (app.code) {
              return String(it.code).trim() === String(app.code).trim();
            }
            return false;
          });
        }
      }

      const targetFormulationId = childItem?.formulationId || app.formulationId || childItem?.serialNo || '';
      const targetSerial = targetFormulationId || childItem?.serialNo || app.cnoSerial || cnoSample.serialNo;
      const targetCode = childItem?.code || app.code || cnoSample.code;
      const targetSupplier = childItem?.supplierName || app.supplierName || cnoSample.supplierName;
      const targetInspiration = childItem?.inspiration || childItem?.usedInProduct || app.inspiration || cnoSample.inspiration || '';
      const targetUsedInProduct = childItem?.usedInProduct || app.usedInProduct || cnoSample.usedInProduct || '';
      const targetProfile = childItem?.profile || app.profile || cnoSample.profile || '';
      const targetTopNotes = (Array.isArray(childItem?.topNotes) && childItem.topNotes.length > 0) ? childItem.topNotes : (app.topNotes || cnoSample.topNotes || []);
      const targetHeartNotes = (Array.isArray(childItem?.heartNotes) && childItem.heartNotes.length > 0) ? childItem.heartNotes : (app.heartNotes || cnoSample.heartNotes || []);
      const targetBaseNotes = (Array.isArray(childItem?.baseNotes) && childItem.baseNotes.length > 0) ? childItem.baseNotes : (app.baseNotes || cnoSample.baseNotes || []);
      const targetAccords = (Array.isArray(childItem?.accords) && childItem.accords.length > 0) ? childItem.accords : (app.accords || cnoSample.accords || []);
      const targetQty = (childItem?.sampleQuantity !== undefined && childItem?.sampleQuantity !== null)
        ? childItem.sampleQuantity
        : (app.sampleQuantity !== undefined && app.sampleQuantity !== null ? app.sampleQuantity : (cnoSample.sampleQuantity || 0));
      const targetUnit = childItem?.quantityUnit || app.quantityUnit || cnoSample.quantityUnit || 'ml';
      const targetPackageCount = childItem?.packageCount || app.packageCount || cnoSample.packageCount || 1;
      const targetPrice = childItem?.price || app.price || cnoSample.price || 0;
      const targetLocation = childItem?.location?.formatted ||
        [childItem?.location?.zone, childItem?.location?.rackNo, childItem?.location?.shelfNo, childItem?.location?.boxNo].filter(Boolean).join(' / ') ||
        app.warehouseLocation ||
        cnoSample.location?.formatted || '';

      const autoRec = evaluateRecommendation(metrics.overallHours, rejectionRuleThresholdHours);
      const bracket = getLongevityBracket(totalMinutes);
      const finalObserved = formatHoursToHuman(metrics.overallHours);

      processedApplications.push({
        position: app.position,
        cnoSampleId: cnoSample._id,
        sampleSnapshot: {
          cnoSerial: targetSerial,
          formulationId: targetFormulationId,
          parentBatchSerial: cnoSample.serialNo,
          parentBatchId: cnoSample.batchId || '',
          stageId: childItem?.stageId || app.stageId || '',
          supplierName: targetSupplier,
          code: targetCode,
          inspiration: targetInspiration,
          usedInProduct: targetUsedInProduct,
          sampleDate: childItem?.sampleDate ? new Date(childItem.sampleDate) : (cnoSample.sampleDate || null),
          expiryDate: childItem?.expiryDate ? new Date(childItem.expiryDate) : (cnoSample.expiryDate || null),
          warehouseLocation: targetLocation,
          sampleQuantity: targetQty,
          quantityUnit: targetUnit,
          packageCount: targetPackageCount,
          price: targetPrice,
          profile: targetProfile,
          topNotes: targetTopNotes,
          heartNotes: targetHeartNotes,
          baseNotes: targetBaseNotes,
          accords: targetAccords,
        },
        appliedAt,
        appliedDate,
        appliedTime,
        environments: envs,
        actualFragranceLongevityHours: metrics.overallHours,
        calculatedAverageHours: metrics.avgHours,
        acLongevityHours: metrics.acHours,
        normalRoomLongevityHours: metrics.roomHours,
        outdoorLongevityHours: metrics.outdoorHours,
        overallLongevityMinutes: totalMinutes,
        calculatedAverageMinutes: avgMinutes,
        acLongevityMinutes: acMinutes,
        normalRoomLongevityMinutes: roomMinutes,
        outdoorLongevityMinutes: outdoorMinutes,
        ownerAssessment: app.ownerAssessment || '',
        finalLongevityBracket: bracket,
        finalObservedLongevity: finalObserved,
        automaticRecommendation: autoRec,
        ownerDecision: 'PENDING',
        rejectionReason: '',
        resultUpdatedAt: null,
        reminderState: {
          resultDueAt,
          lastReminderAt: null,
          reminderCount: 0,
          isAlertActive: false,
        },
      });
    }

    const trialDoc = new Trial({
      trialSerial,
      title: title || `Trial Session ${trialSerial}`,
      status: 'TESTING',
      rejectionRuleThresholdHours,
      applications: processedApplications,
      evaluator,
      notes,
      startedAt: now,
    });

    const saved = await trialDoc.save();

    res.status(201).json({
      success: true,
      trial: saved,
      message: `Trial session ${trialSerial} created successfully with ${processedApplications.length} application positions.`,
    });
  } catch (err) {
    next(err);
  }
}

// 3. GET /api/trials/:id — Fetch trial details with populated references
export async function getTrialById(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid Trial ID format.' });
    }

    const trial = await Trial.findById(id).populate('applications.cnoSampleId').lean();
    if (!trial) {
      return res.status(404).json({ success: false, message: 'Trial session not found.' });
    }

    // Attach dynamic 24-hour reminder calculation
    const now = new Date();
    trial.applications = (trial.applications || []).map((app) => {
      const dueTime = app.reminderState?.resultDueAt
        ? new Date(app.reminderState.resultDueAt)
        : new Date(new Date(app.appliedAt).getTime() + 24 * 60 * 60 * 1000);

      const isOverdue = now >= dueTime && app.ownerDecision === 'PENDING';
      const hoursElapsed = Math.floor((now - new Date(app.appliedAt).getTime()) / (1000 * 60 * 60));

      return {
        ...app,
        isOverdue,
        hoursSinceApplication: hoursElapsed,
        reminderAlertText: isOverdue
          ? `${app.sampleSnapshot?.cnoSerial || 'Sample'} was applied ${hoursElapsed} hours ago. Please update the trial result.`
          : null,
      };
    });

    res.json({ success: true, trial });
  } catch (err) {
    next(err);
  }
}

// 4. PUT /api/trials/:id — Update environments, observations, or trial details
export async function updateTrial(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid Trial ID format.' });
    }

    const trial = await Trial.findById(id);
    if (!trial) {
      return res.status(404).json({ success: false, message: 'Trial session not found.' });
    }

    const {
      title,
      status,
      rejectionRuleThresholdHours,
      applications,
      evaluator,
      notes,
    } = req.body;

    if (title !== undefined) trial.title = title;
    if (status !== undefined) trial.status = status;
    if (rejectionRuleThresholdHours !== undefined) {
      trial.rejectionRuleThresholdHours = rejectionRuleThresholdHours;
    }
    if (evaluator !== undefined) trial.evaluator = evaluator;
    if (notes !== undefined) trial.notes = notes;

    const threshold = trial.rejectionRuleThresholdHours || 6;

    // If applications array is supplied, update observations and recalculate longevity metrics
    if (Array.isArray(applications)) {
      const nextApplications = [];
      for (const app of applications) {
        const envs = [];
        for (const env of app.environments || []) {
          const tempCheck = validateTrialEnvTemperature(env.temperature);
          if (!tempCheck.valid) {
            return res.status(400).json({ success: false, message: tempCheck.message });
          }

          const durationMins =
            calculateMultiDayDuration(env.startDate, env.startTime, env.endDate, env.endTime) ||
            calculateDurationMinutes(env.startTime, env.endTime) ||
            env.durationMinutes ||
            0;

          const manualHours =
            env.actualLongevityHours !== undefined && env.actualLongevityHours !== null && env.actualLongevityHours !== ''
              ? parseFloat(env.actualLongevityHours)
              : null;

          envs.push({
            type: env.type || env.environmentType || 'NORMAL_ROOM',
            temperature: tempCheck.provided ? tempCheck.normalized : '',
            temperatureSource: env.temperatureSource || 'Manual Entry',
            startDate: env.startDate || '',
            startTime: env.startTime || '',
            endDate: env.endDate || '',
            endTime: env.endTime || '',
            durationMinutes: durationMins,
            actualLongevityHours: manualHours,
            actualLongevityMinutes: manualHours !== null ? Math.round(manualHours * 60) : 0,
            observation: env.observation || env.observations || '',
          });
        }

        const slotManualHours =
          app.actualFragranceLongevityHours !== undefined && app.actualFragranceLongevityHours !== null && app.actualFragranceLongevityHours !== ''
            ? parseFloat(app.actualFragranceLongevityHours)
            : null;

        const metrics = calculateManualLongevityMetrics(envs, slotManualHours);
        const totalMinutes = metrics.overallMinutes;
        const acMinutes = metrics.acMinutes;
        const roomMinutes = metrics.roomMinutes;
        const outdoorMinutes = metrics.outdoorMinutes;
        const avgMinutes = metrics.avgMinutes;

        const autoRec = evaluateRecommendation(metrics.overallHours, threshold);
        const bracket = getLongevityBracket(totalMinutes);
        const finalObserved = formatHoursToHuman(metrics.overallHours);

        nextApplications.push({
          ...app,
          environments: envs,
          actualFragranceLongevityHours: metrics.overallHours,
          calculatedAverageHours: metrics.avgHours,
          acLongevityHours: metrics.acHours,
          normalRoomLongevityHours: metrics.roomHours,
          outdoorLongevityHours: metrics.outdoorHours,
          overallLongevityMinutes: totalMinutes,
          calculatedAverageMinutes: avgMinutes,
          acLongevityMinutes: acMinutes,
          normalRoomLongevityMinutes: roomMinutes,
          outdoorLongevityMinutes: outdoorMinutes,
          finalLongevityBracket: bracket,
          finalObservedLongevity: finalObserved,
          automaticRecommendation: autoRec,
        });
      }
      trial.applications = nextApplications;
    }

    const saved = await trial.save();
    res.json({ success: true, trial: saved, message: 'Trial session updated successfully.' });
  } catch (err) {
    next(err);
  }
}

// 5. POST /api/trials/:id/result — Record Final Pass / Reject Decision (Stops 24-hr Alerts)
export async function recordTrialResult(req, res, next) {
  try {
    const { id } = req.params;
    const {
      slotIndex = 0,
      position,
      ownerDecision, // 'PASS' or 'REJECT'
      ownerAssessment,
      rejectionReason,
      actualFragranceLongevityHours,
      finalLongevity,
    } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid Trial ID format.' });
    }

    if (!['PASS', 'REJECT', 'PENDING'].includes(ownerDecision)) {
      return res.status(400).json({
        success: false,
        message: 'Owner decision must be PASS, REJECT, or PENDING.',
      });
    }

    const trial = await Trial.findById(id);
    if (!trial) {
      return res.status(404).json({ success: false, message: 'Trial session not found.' });
    }

    // Locate the slot by position or index
    let slot = null;
    if (position) {
      slot = trial.applications.find((a) => a.position === position);
    }
    if (!slot && trial.applications[slotIndex]) {
      slot = trial.applications[slotIndex];
    }
    if (!slot) {
      return res.status(404).json({ success: false, message: 'Application slot not found in this trial.' });
    }

    // Update Decision & Assessment strictly on the target slot
    slot.ownerDecision = ownerDecision;
    slot.decisionStatus =
      ownerDecision === 'PASS'
        ? 'PASSED'
        : ownerDecision === 'REJECT'
        ? 'REJECTED'
        : 'TESTING';
    slot.decisionDate = new Date();
    slot.decisionBy = req.body.evaluator || trial.evaluator || 'Hamza Mansuri';
    if (ownerAssessment !== undefined) {
      slot.ownerAssessment = ownerAssessment;
      slot.decisionNotes = ownerAssessment;
    }
    if (rejectionReason !== undefined) slot.rejectionReason = rejectionReason;

    // Handle manual actual fragrance longevity
    if (
      actualFragranceLongevityHours !== undefined &&
      actualFragranceLongevityHours !== null &&
      actualFragranceLongevityHours !== ''
    ) {
      const numHours = parseFloat(actualFragranceLongevityHours);
      if (!isNaN(numHours) && numHours >= 0) {
        slot.actualFragranceLongevityHours = numHours;
        slot.overallLongevityMinutes = Math.round(numHours * 60);
        slot.finalObservedLongevity = formatHoursToHuman(numHours);
        slot.automaticRecommendation = evaluateRecommendation(
          numHours,
          trial.rejectionRuleThresholdHours || 6
        );
      }
    } else if (finalLongevity !== undefined && finalLongevity !== '') {
      slot.finalObservedLongevity = finalLongevity;
      const match = String(finalLongevity).match(/^([\d.]+)/);
      if (match) {
        const numHours = parseFloat(match[1]);
        if (!isNaN(numHours) && numHours >= 0) {
          slot.actualFragranceLongevityHours = numHours;
          slot.overallLongevityMinutes = Math.round(numHours * 60);
          slot.automaticRecommendation = evaluateRecommendation(
            numHours,
            trial.rejectionRuleThresholdHours || 6
          );
        }
      }
    }
    slot.resultUpdatedAt = new Date();

    // CRITICAL REQUIREMENT: Stop hourly 24-hour reminder alert once result is recorded
    if (slot.reminderState) {
      slot.reminderState.isAlertActive = false;
    }

    // Update overall trial session aggregate status:
    // Trial session is a grouping entity; individual CNO sample is the decision entity.
    const agg = getTrialSessionAggregate(trial);
    trial.status = agg.aggregateStatus;
    if (agg.pending === 0) {
      trial.completedAt = new Date();
    } else {
      trial.completedAt = null;
    }

    // Update individual CNO stock sample lifecycle ONLY for this slot's sample
    if (slot.cnoSampleId) {
      await CnoSample.findByIdAndUpdate(slot.cnoSampleId, {
        lifecycleStatus:
          ownerDecision === 'REJECT'
            ? 'REJECTED'
            : ownerDecision === 'PASS'
            ? 'APPROVED'
            : 'UNDER_EVALUATION',
      }).catch(() => {});
    }

    const saved = await trial.save();

    res.json({
      success: true,
      trial: {
        ...saved.toObject(),
        aggregateSummary: getTrialSessionAggregate(saved),
      },
      message: `Trial result recorded as ${ownerDecision} for slot ${slot.position}. 24-hour reminder alert deactivated.`,
    });
  } catch (err) {
    next(err);
  }
}

// 6. POST /api/trials/:id/reject — Move sample slot directly to Rejected
export async function moveToRejected(req, res, next) {
  try {
    const { id } = req.params;
    const { slotIndex = 0, position, reason = 'Poor longevity' } = req.body;

    req.body.ownerDecision = 'REJECT';
    req.body.rejectionReason = reason;
    return recordTrialResult(req, res, next);
  } catch (err) {
    next(err);
  }
}

// 7. GET /api/trials/rejected — List all individually rejected samples with complete historical traceability
export async function getRejectedTrials(req, res, next) {
  try {
    const { q, supplier, page = 1, limit = 20 } = req.query;

    // Filter trials containing at least one rejected application slot (individual sample decision)
    // Sibling passed or testing samples in the same session remain independent!
    const filter = {
      'applications.ownerDecision': 'REJECT',
    };

    if (supplier) {
      filter['applications.sampleSnapshot.supplierName'] = new RegExp(supplier, 'i');
    }
    if (q) {
      const qReg = new RegExp(q, 'i');
      filter.$or = [
        { trialSerial: qReg },
        { 'applications.sampleSnapshot.cnoSerial': qReg },
        { 'applications.sampleSnapshot.supplierName': qReg },
        { 'applications.sampleSnapshot.code': qReg },
        { 'applications.sampleSnapshot.inspiration': qReg },
        { 'applications.rejectionReason': qReg },
      ];
    }

    const skip = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));

    const trials = await Trial.find(filter)
      .sort({ updatedAt: -1, createdAt: -1 })
      .lean();

    // Flatten application slots specifically for the Rejected Samples ledger
    const rejectedItems = [];
    trials.forEach((tr) => {
      (tr.applications || []).forEach((app, idx) => {
        if (app.ownerDecision === 'REJECT' || app.decisionStatus === 'REJECTED') {
          // If search term or supplier filter is provided, check slot-level match
          if (
            supplier &&
            app.sampleSnapshot?.supplierName &&
            !new RegExp(supplier, 'i').test(app.sampleSnapshot.supplierName)
          ) {
            return;
          }
          if (q) {
            const qLower = q.toLowerCase();
            const matchSlot =
              (tr.trialSerial || '').toLowerCase().includes(qLower) ||
              (app.sampleSnapshot?.cnoSerial || '').toLowerCase().includes(qLower) ||
              (app.sampleSnapshot?.code || '').toLowerCase().includes(qLower) ||
              (app.sampleSnapshot?.supplierName || '').toLowerCase().includes(qLower) ||
              (app.sampleSnapshot?.inspiration || '').toLowerCase().includes(qLower) ||
              (app.rejectionReason || '').toLowerCase().includes(qLower);
            if (!matchSlot) return;
          }

          rejectedItems.push({
            trialId: tr._id,
            trialSerial: tr.trialSerial,
            sessionStatus: tr.status,
            aggregateSummary: getTrialSessionAggregate(tr),
            slotIndex: idx,
            position: app.position,
            appliedAt: app.appliedAt,
            appliedDate: app.appliedDate,
            appliedTime: app.appliedTime,
            sampleSnapshot: app.sampleSnapshot,
            environments: app.environments,
            overallLongevityMinutes: app.overallLongevityMinutes,
            actualFragranceLongevityHours: app.actualFragranceLongevityHours,
            finalObservedLongevity:
              app.finalObservedLongevity ||
              (app.actualFragranceLongevityHours
                ? `${app.actualFragranceLongevityHours}h`
                : formatMinutesToHuman(app.overallLongevityMinutes)),
            acLongevityHours: app.acLongevityHours,
            normalRoomLongevityHours: app.normalRoomLongevityHours,
            outdoorLongevityHours: app.outdoorLongevityHours,
            calculatedAverageHours: app.calculatedAverageHours,
            acLongevityMinutes: app.acLongevityMinutes,
            normalRoomLongevityMinutes: app.normalRoomLongevityMinutes,
            outdoorLongevityMinutes: app.outdoorLongevityMinutes,
            automaticRecommendation: app.automaticRecommendation,
            ownerDecision: app.ownerDecision,
            decisionStatus: app.decisionStatus || 'REJECTED',
            decisionDate: app.decisionDate || app.resultUpdatedAt || tr.updatedAt,
            decisionBy: app.decisionBy || tr.evaluator,
            decisionNotes: app.decisionNotes || app.ownerAssessment,
            rejectionReason: app.rejectionReason || 'Unsuitable longevity / performance',
            ownerAssessment: app.ownerAssessment,
            resultUpdatedAt: app.resultUpdatedAt || tr.updatedAt,
            evaluator: tr.evaluator,
          });
        }
      });
    });

    const paginatedItems = rejectedItems.slice(skip, skip + limitNum);

    res.json({
      success: true,
      rejectedItems: paginatedItems,
      total: rejectedItems.length,
      pagination: {
        page: parseInt(page, 10),
        limit: limitNum,
        totalPages: Math.ceil(rejectedItems.length / limitNum) || 1,
      },
    });
  } catch (err) {
    next(err);
  }
}

// 8. GET /api/trials/decisions — List all individually decided fragrance samples
export async function getDecidedSamples(req, res, next) {
  try {
    const { decision, supplier, q, page = 1, limit = 20 } = req.query;

    const filter = {
      'applications.ownerDecision': { $in: ['PASS', 'REJECT'] },
    };

    if (supplier) {
      filter['applications.sampleSnapshot.supplierName'] = new RegExp(supplier, 'i');
    }

    const trials = await Trial.find(filter)
      .sort({ updatedAt: -1, createdAt: -1 })
      .lean();

    const decidedItems = [];
    let passedCount = 0;
    let rejectedCount = 0;

    trials.forEach((tr) => {
      (tr.applications || []).forEach((app, idx) => {
        const isDecided =
          app.ownerDecision === 'PASS' ||
          app.ownerDecision === 'REJECT' ||
          app.decisionStatus === 'PASSED' ||
          app.decisionStatus === 'REJECTED';
        if (!isDecided) return;

        const isPass = app.ownerDecision === 'PASS' || app.decisionStatus === 'PASSED';
        if (isPass) passedCount++;
        else rejectedCount++;

        // Filter by decision if specified
        if (decision && decision !== 'All') {
          if (decision === 'PASS' || decision === 'PASSED') {
            if (!isPass) return;
          } else if (decision === 'REJECT' || decision === 'REJECTED') {
            if (isPass) return;
          }
        }

        // Filter by supplier if specified
        if (
          supplier &&
          app.sampleSnapshot?.supplierName &&
          !new RegExp(supplier, 'i').test(app.sampleSnapshot.supplierName)
        ) {
          return;
        }

        // Search query filter
        if (q) {
          const qLower = q.toLowerCase();
          const match =
            (tr.trialSerial || '').toLowerCase().includes(qLower) ||
            (app.sampleSnapshot?.cnoSerial || '').toLowerCase().includes(qLower) ||
            (app.sampleSnapshot?.code || '').toLowerCase().includes(qLower) ||
            (app.sampleSnapshot?.supplierName || '').toLowerCase().includes(qLower) ||
            (app.sampleSnapshot?.inspiration || '').toLowerCase().includes(qLower) ||
            (app.position || '').toLowerCase().includes(qLower) ||
            (app.rejectionReason || '').toLowerCase().includes(qLower);
          if (!match) return;
        }

        decidedItems.push({
          trialId: tr._id,
          trialSerial: tr.trialSerial,
          sessionStatus: tr.status,
          aggregateSummary: getTrialSessionAggregate(tr),
          slotIndex: idx,
          position: app.position,
          appliedAt: app.appliedAt,
          appliedDate: app.appliedDate,
          appliedTime: app.appliedTime,
          sampleSnapshot: app.sampleSnapshot,
          environments: app.environments,
          overallLongevityMinutes: app.overallLongevityMinutes,
          actualFragranceLongevityHours: app.actualFragranceLongevityHours,
          finalObservedLongevity:
            app.finalObservedLongevity ||
            (app.actualFragranceLongevityHours
              ? `${app.actualFragranceLongevityHours}h`
              : formatMinutesToHuman(app.overallLongevityMinutes)),
          acLongevityHours: app.acLongevityHours,
          normalRoomLongevityHours: app.normalRoomLongevityHours,
          outdoorLongevityHours: app.outdoorLongevityHours,
          calculatedAverageHours: app.calculatedAverageHours,
          acLongevityMinutes: app.acLongevityMinutes,
          normalRoomLongevityMinutes: app.normalRoomLongevityMinutes,
          outdoorLongevityMinutes: app.outdoorLongevityMinutes,
          automaticRecommendation: app.automaticRecommendation,
          ownerDecision: app.ownerDecision,
          decisionStatus: isPass ? 'PASSED' : 'REJECTED',
          decisionDate: app.decisionDate || app.resultUpdatedAt || tr.updatedAt,
          decisionBy: app.decisionBy || tr.evaluator,
          decisionNotes: app.decisionNotes || app.ownerAssessment,
          rejectionReason: app.rejectionReason || '',
          resultUpdatedAt: app.resultUpdatedAt || tr.updatedAt,
          evaluator: tr.evaluator,
        });
      });
    });

    const skip = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const paginatedItems = decidedItems.slice(skip, skip + limitNum);

    res.json({
      success: true,
      decidedSamples: paginatedItems,
      total: decidedItems.length,
      stats: {
        totalDecided: passedCount + rejectedCount,
        passedCount,
        rejectedCount,
      },
      pagination: {
        page: parseInt(page, 10),
        limit: limitNum,
        totalPages: Math.ceil(decidedItems.length / limitNum) || 1,
      },
    });
  } catch (err) {
    next(err);
  }
}

// 9. GET /api/trials/alerts — Active 24-hour & hourly reminders
export async function getTrialAlerts(req, res, next) {
  try {
    const now = new Date();
    const nowMs = now.getTime();

    // Find all trials with active testing status
    const activeTrials = await Trial.find({
      status: { $in: ['TESTING', 'RESULT_DUE', 'DRAFT', 'MIXED_IN_PROGRESS'] },
    }).lean();

    const alerts = [];

    activeTrials.forEach((tr) => {
      (tr.applications || []).forEach((app, idx) => {
        // Individual formulation decision check: if decided, NEVER alert!
        const isDecided =
          app.ownerDecision === 'PASS' ||
          app.ownerDecision === 'REJECT' ||
          app.decisionStatus === 'PASSED' ||
          app.decisionStatus === 'REJECTED';

        if (isDecided) return;

        // Compute sample-level applied timestamp in Asia/Kolkata
        const appliedInstant = getSampleAppliedInstant(app);
        const appliedTimeMs = appliedInstant.getTime();
        const dueTimeMs = appliedTimeMs + 24 * 60 * 60 * 1000;

        if (nowMs >= dueTimeMs) {
          const elapsedMs = nowMs - appliedTimeMs;
          const hoursSince = Math.floor(elapsedMs / (1000 * 60 * 60));
          const hoursOverdue = Math.max(0, hoursSince - 24);

          const cno = app.sampleSnapshot?.cnoSerial || 'Sample';
          const sup = app.sampleSnapshot?.supplierName || 'Supplier';
          const code = app.sampleSnapshot?.code ? `Code ${app.sampleSnapshot.code}` : '';
          const pos = app.position ? app.position.replace(/_/g, ' ') : `Slot #${idx + 1}`;

          alerts.push({
            trialId: tr._id,
            trialSerial: tr.trialSerial,
            slotIndex: idx,
            position: app.position,
            positionLabel: pos,
            cnoSerial: cno,
            supplierName: sup,
            code: app.sampleSnapshot?.code || '',
            appliedAt: new Date(appliedTimeMs),
            appliedDate: app.appliedDate,
            appliedTime: app.appliedTime,
            dueAt: new Date(dueTimeMs),
            hoursSinceApplication: hoursSince,
            hoursOverdue,
            alertHeadline:
              hoursOverdue === 0
                ? '24 HOURS COMPLETED — RESULT REQUIRED'
                : `+${hoursOverdue} HOUR${hoursOverdue > 1 ? 'S' : ''} OVERDUE — RESULT REQUIRED`,
            alertMessage:
              hoursOverdue === 0
                ? `24 HOURS COMPLETED: ${cno} (${sup}${code ? ` · ${code}` : ''}) was applied 24 hours ago on ${pos}. Please record final result.`
                : `+${hoursOverdue} HOUR${hoursOverdue > 1 ? 'S' : ''} OVERDUE: ${cno} (${sup}${code ? ` · ${code}` : ''}) was applied ${hoursSince} hours ago on ${pos}. Result still pending.`,
          });
        }
      });
    });

    res.json({
      success: true,
      alertCount: alerts.length,
      alerts,
    });
  } catch (err) {
    next(err);
  }
}

// 9. DELETE /api/trials/:id — Delete trial record safely without touching CNO stock
export async function deleteTrial(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid Trial ID format.' });
    }

    const trial = await Trial.findByIdAndDelete(id);
    if (!trial) {
      return res.status(404).json({ success: false, message: 'Trial session not found.' });
    }

    res.json({
      success: true,
      message: `Trial session ${trial.trialSerial} deleted successfully. Original stock records remain untouched.`,
    });
  } catch (err) {
    next(err);
  }
}

// 10. GET /api/trials/weather — Current outdoor weather for Surat
export async function getOutdoorWeather(req, res, next) {
  try {
    const lat = MOTIWALA_WAREHOUSE_COORDINATES.latitude;
    const lon = MOTIWALA_WAREHOUSE_COORDINATES.longitude;
    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m&timezone=Asia%2FKolkata`;

    let temperature = '31°C';
    let humidity = '58%';
    let source = 'Open-Meteo API';

    try {
      const resp = await fetch(forecastUrl, { signal: AbortSignal.timeout(5000) });
      if (resp.ok) {
        const data = await resp.json();
        if (data.current?.temperature_2m !== undefined) {
          temperature = `${Math.round(data.current.temperature_2m)}°C`;
        }
        if (data.current?.relative_humidity_2m !== undefined) {
          humidity = `${Math.round(data.current.relative_humidity_2m)}%`;
        }
      }
    } catch {
      source = 'Open-Meteo API (Fallback)';
    }

    res.json({
      success: true,
      temperature,
      humidity,
      source,
      coordinates: MOTIWALA_WAREHOUSE_COORDINATES,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

// 11. GET /api/trials/stock-formulations — List individual testable formulations for Trial application slots
export async function getTrialStockFormulations(req, res, next) {
  try {
    const { q } = req.query;
    const samples = await CnoSample.find({}).sort({ createdAt: -1 }).lean();

    const formulations = [];

    for (const sample of samples) {
      const locStr = sample.location?.formatted ||
        [sample.location?.zone, sample.location?.rackNo, sample.location?.shelfNo, sample.location?.boxNo]
          .filter(Boolean).join(' / ') || '';

      if (Array.isArray(sample.items) && sample.items.length > 0) {
        for (let idx = 0; idx < sample.items.length; idx++) {
          const it = sample.items[idx];
          const itemLocStr = it.location?.formatted ||
            [it.location?.zone, it.location?.rackNo, it.location?.shelfNo, it.location?.boxNo]
              .filter(Boolean).join(' / ') || locStr;

          const canonicalFormId = it.formulationId || it.serialNo || `${sample.serialNo}-F${String(idx + 1).padStart(2, '0')}`;
          const formSerial = it.formulationId || it.serialNo || canonicalFormId;
          const formCode = it.code ? String(it.code).trim() : '';

          formulations.push({
            formulationId: canonicalFormId,
            cnoSampleId: sample._id,
            serialNo: formSerial,
            parentBatchSerial: sample.serialNo,
            parentBatchId: sample.batchId || '',
            stageId: it.stageId || canonicalFormId,
            supplierName: it.supplierName || sample.supplierName,
            code: formCode,
            inspiration: it.inspiration || it.usedInProduct || sample.inspiration || '',
            usedInProduct: it.usedInProduct || sample.usedInProduct || '',
            idealFor: it.idealFor || sample.idealFor || 'Unisex',
            suitableFor: it.suitableFor || sample.suitableFor || [],
            packageCount: it.packageCount || 1,
            sampleQuantity: it.sampleQuantity !== undefined && it.sampleQuantity !== null ? it.sampleQuantity : (sample.sampleQuantity || 0),
            quantityUnit: it.quantityUnit || sample.quantityUnit || 'ml',
            price: it.price || 0,
            profile: it.profile || sample.profile || '',
            topNotes: Array.isArray(it.topNotes) ? it.topNotes : (sample.items.length === 1 ? (sample.topNotes || []) : []),
            heartNotes: Array.isArray(it.heartNotes) ? it.heartNotes : (sample.items.length === 1 ? (sample.heartNotes || []) : []),
            baseNotes: Array.isArray(it.baseNotes) ? it.baseNotes : (sample.items.length === 1 ? (sample.baseNotes || []) : []),
            accords: Array.isArray(it.accords) ? it.accords : (sample.items.length === 1 ? (sample.accords || []) : []),
            location: it.location || sample.location || {},
            warehouseLocation: itemLocStr,
            expiryDate: it.expiryDate || sample.expiryDate || null,
            totalBatchItems: sample.items.length,
          });
        }
      } else {
        formulations.push({
          formulationId: `${sample._id}_${sample.serialNo}`,
          cnoSampleId: sample._id,
          serialNo: sample.serialNo,
          parentBatchSerial: sample.serialNo,
          parentBatchId: sample.batchId || '',
          stageId: '',
          supplierName: sample.supplierName,
          code: sample.code ? String(sample.code).trim() : '',
          inspiration: sample.inspiration || sample.usedInProduct || '',
          usedInProduct: sample.usedInProduct || '',
          idealFor: sample.idealFor || 'Unisex',
          suitableFor: sample.suitableFor || [],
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
          warehouseLocation: locStr,
          expiryDate: sample.expiryDate || null,
          totalBatchItems: 1,
        });
      }
    }

    let filtered = formulations;
    if (q && q.trim()) {
      const qLower = q.toLowerCase().trim();
      filtered = formulations.filter((f) => {
        const matchSerial = (f.serialNo || '').toLowerCase().includes(qLower);
        const matchSupplier = (f.supplierName || '').toLowerCase().includes(qLower);
        const matchCode = (f.code || '').toLowerCase().includes(qLower);
        const matchInspiration = (f.inspiration || '').toLowerCase().includes(qLower);
        const matchProduct = (f.usedInProduct || '').toLowerCase().includes(qLower);
        const matchProfile = (f.profile || '').toLowerCase().includes(qLower);
        const matchParent = (f.parentBatchSerial || '').toLowerCase().includes(qLower);
        const notesStr = [...(f.topNotes || []), ...(f.heartNotes || []), ...(f.baseNotes || []), ...(f.accords || [])]
          .join(' ')
          .toLowerCase();
        const matchNotes = notesStr.includes(qLower);

        return (
          matchSerial ||
          matchSupplier ||
          matchCode ||
          matchInspiration ||
          matchProduct ||
          matchProfile ||
          matchParent ||
          matchNotes
        );
      });
    }

    res.json({
      success: true,
      count: filtered.length,
      formulations: filtered,
    });
  } catch (err) {
    next(err);
  }
}
