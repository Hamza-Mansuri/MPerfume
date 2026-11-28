/**
 * Deterministic Temperature Validation & Ambient Longevity Estimation Engine
 * for Trial & Testing environment observations.
 *
 * IMPORTANT:
 * - Provides lightweight guidance ("AI Estimate") from Environment + Temperature only.
 * - Strictly separate from Actual Fragrance Longevity; never overrides observed values or calculations.
 */

export const MIN_TRIAL_TEMP_C = -20;
export const MAX_TRIAL_TEMP_C = 65;

const ENV_META = {
  AC: {
    key: 'AC',
    label: 'AC',
    baseHours: 7.0,
    note: 'Cooler controlled conditions may support longer persistence.',
  },
  NORMAL_ROOM: {
    key: 'NORMAL_ROOM',
    label: 'Normal Room',
    baseHours: 6.2,
    note: 'Moderate indoor room baseline.',
  },
  OUTDOOR: {
    key: 'OUTDOOR',
    label: 'Outdoor',
    baseHours: 5.5,
    note: 'Airflow and exposure can shorten persistence vs indoor rooms.',
  },
};

export function normalizeEnvType(type = 'NORMAL_ROOM') {
  const clean = String(type || 'NORMAL_ROOM').trim().toUpperCase();
  if (clean === 'AC') return 'AC';
  if (clean === 'OUTDOOR') return 'OUTDOOR';
  return 'NORMAL_ROOM';
}

/**
 * Parses and validates manual or auto-fetched Celsius temperatures such as "28", "28°C", "28 °C", "28.5".
 */
export function parseCelsiusTemperature(rawInput) {
  if (rawInput === null || rawInput === undefined) {
    return {
      valid: false,
      reason: 'EMPTY',
      valueC: null,
      normalized: '',
      message: 'Temperature is mandatory for an environment observation.',
    };
  }

  const trimmed = String(rawInput).trim();
  if (!trimmed) {
    return {
      valid: false,
      reason: 'EMPTY',
      valueC: null,
      normalized: '',
      message: 'Temperature is mandatory for an environment observation.',
    };
  }

  const match = trimmed.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(?:°\s*[cC]|[cC])?$/);
  if (!match) {
    return {
      valid: false,
      reason: 'INVALID',
      valueC: null,
      normalized: '',
      message: 'Enter a valid numeric Celsius temperature (e.g. 28 or 28°C).',
    };
  }

  const num = Number(match[1]);
  if (!Number.isFinite(num)) {
    return {
      valid: false,
      reason: 'INVALID',
      valueC: null,
      normalized: '',
      message: 'Enter a valid numeric Celsius temperature (e.g. 28 or 28°C).',
    };
  }

  if (num < MIN_TRIAL_TEMP_C || num > MAX_TRIAL_TEMP_C) {
    return {
      valid: false,
      reason: 'RANGE',
      valueC: null,
      normalized: '',
      message: `Temperature must be between ${MIN_TRIAL_TEMP_C}°C and ${MAX_TRIAL_TEMP_C}°C.`,
    };
  }

  const rounded = Math.round(num * 10) / 10;
  return {
    valid: true,
    reason: null,
    valueC: rounded,
    normalized: `${rounded}°C`,
    message: '',
  };
}

function roundToHalfHour(val) {
  return Math.round(val * 2) / 2;
}

function formatRangeNum(val) {
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

/**
 * Deterministic estimation model adjusting baseline hours by environment & temperature.
 * Does NOT make external API calls and never modifies Actual Fragrance Longevity.
 */
export function estimateTemperatureLongevity(environmentType = 'NORMAL_ROOM', rawTemperature = '') {
  const envKey = normalizeEnvType(environmentType);
  const meta = ENV_META[envKey];
  const parsed = parseCelsiusTemperature(rawTemperature);

  if (!parsed.valid) {
    return {
      valid: false,
      isEmpty: parsed.reason === 'EMPTY',
      errorMessage: parsed.reason === 'EMPTY' ? '' : parsed.message,
      validationMessage: parsed.message,
      emptyMessage: 'Enter temperature to see estimate.',
      environment: envKey,
      environmentLabel: meta.label,
      temperatureC: null,
      normalizedTemperature: '',
      minHours: null,
      maxHours: null,
      midHours: null,
      rangeLabel: '',
      summary: '',
      disclaimer: 'Estimated from temperature + environment; actual performance may vary.',
    };
  }

  const tempC = parsed.valueC;
  // Warmer temperatures speed up evaporation (-0.11h per °C above 25°C); cooler temperatures slow evaporation (+0.06h per °C below 25°C).
  const tempAdjustment = tempC >= 25 ? -(tempC - 25) * 0.11 : (25 - tempC) * 0.06;
  const rawMid = meta.baseHours + tempAdjustment;
  const midHours = Math.round(Math.min(12.5, Math.max(2.0, rawMid)) * 10) / 10;

  const minHours = Math.max(1.5, roundToHalfHour(midHours - 0.75));
  const maxHours = Math.min(14.0, Math.max(minHours + 1.5, roundToHalfHour(midHours + 1.15)));
  const rangeLabel = `${formatRangeNum(minHours)}–${formatRangeNum(maxHours)} hours`;

  const projectionBehavior =
    tempC >= 30 || (envKey === 'OUTDOOR' && tempC >= 28)
      ? 'Stronger initial projection, faster evaporation'
      : tempC <= 21
        ? 'Softer projection, slower evaporation'
        : 'Balanced projection & dry-down pace';

  return {
    valid: true,
    isEmpty: false,
    errorMessage: '',
    validationMessage: '',
    environment: envKey,
    environmentLabel: meta.label,
    temperatureC: tempC,
    normalizedTemperature: parsed.normalized,
    minHours,
    maxHours,
    midHours,
    rangeLabel,
    projectionBehavior,
    summary: `Based on ${meta.label} + ${parsed.normalized}. ${projectionBehavior}.`,
    disclaimer: 'Estimated from temperature + environment; actual performance may vary.',
    isEstimateOnly: true,
  };
}
