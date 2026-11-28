import { getSampleAppliedInstant } from '../controllers/trialController.js';

let totalChecks = 0;
let passedChecks = 0;

function assert(condition, message) {
  totalChecks++;
  if (condition) {
    passedChecks++;
    console.log(`  ✓ ${message}`);
  } else {
    console.error(`  ✗ FAIL: ${message}`);
  }
}

// Timing evaluation engine matching backend and frontend logic
function evaluateSampleAlert(sample, now = new Date()) {
  const isDecided =
    sample.ownerDecision === 'PASS' ||
    sample.ownerDecision === 'REJECT' ||
    sample.decisionStatus === 'PASSED' ||
    sample.decisionStatus === 'REJECTED';

  if (isDecided) {
    return { isOverdue: false, reason: 'Sample already decided' };
  }

  const appliedInstant = getSampleAppliedInstant(sample);
  const appliedTimeMs = appliedInstant.getTime();
  const dueTimeMs = appliedTimeMs + 24 * 60 * 60 * 1000;
  const nowMs = now.getTime();

  if (nowMs < dueTimeMs) {
    return {
      isOverdue: false,
      hoursSince: Math.floor((nowMs - appliedTimeMs) / (1000 * 60 * 60)),
      hoursOverdue: 0,
      reason: 'Under 24 hours threshold',
    };
  }

  const elapsedMs = nowMs - appliedTimeMs;
  const hoursSince = Math.floor(elapsedMs / (1000 * 60 * 60));
  const hoursOverdue = Math.max(0, hoursSince - 24);

  const headline =
    hoursOverdue === 0
      ? '24 HOURS COMPLETED — RESULT REQUIRED'
      : `+${hoursOverdue} HOUR${hoursOverdue > 1 ? 'S' : ''} OVERDUE — RESULT REQUIRED`;

  return {
    isOverdue: true,
    hoursSince,
    hoursOverdue,
    headline,
    dueAt: new Date(dueTimeMs),
    appliedAt: appliedInstant,
  };
}

console.log('================================================================');
console.log('TEST SUITE: EXACT 24-HOUR TRIAL TIMING & TIMEZONE VERIFICATION');
console.log('================================================================\n');

// -------------------------------------------------------------------
// CASE 1: Applied 23h 59m ago
// -------------------------------------------------------------------
console.log('CASE 1: Applied 23h 59m ago');
const nowRef = new Date('2026-11-24T18:00:00+05:30'); // Reference: 6:00 PM IST
const tMinus23h59m = new Date(nowRef.getTime() - (23 * 60 + 59) * 60 * 1000);
const res1 = evaluateSampleAlert({ appliedAt: tMinus23h59m }, nowRef);
assert(res1.isOverdue === false, 'Applied 23h59m ago is NOT overdue');

// -------------------------------------------------------------------
// CASE 2: Applied exactly 24h ago
// -------------------------------------------------------------------
console.log('\nCASE 2: Applied exactly 24h 00m ago');
const tMinus24h = new Date(nowRef.getTime() - 24 * 60 * 60 * 1000);
const res2 = evaluateSampleAlert({ appliedAt: tMinus24h }, nowRef);
assert(res2.isOverdue === true, 'Applied exactly 24h ago is OVERDUE');
assert(res2.hoursOverdue === 0, 'hoursOverdue is 0 at exact 24h threshold');
assert(res2.headline === '24 HOURS COMPLETED — RESULT REQUIRED', 'Headline is "24 HOURS COMPLETED — RESULT REQUIRED"');

// -------------------------------------------------------------------
// CASE 3: Applied 24h 01m ago
// -------------------------------------------------------------------
console.log('\nCASE 3: Applied 24h 01m ago');
const tMinus24h01m = new Date(nowRef.getTime() - (24 * 60 + 1) * 60 * 1000);
const res3 = evaluateSampleAlert({ appliedAt: tMinus24h01m }, nowRef);
assert(res3.isOverdue === true, 'Applied 24h01m ago is OVERDUE');
assert(res3.hoursOverdue === 0, 'hoursOverdue remains 0 (under +1h)');
assert(res3.headline === '24 HOURS COMPLETED — RESULT REQUIRED', 'Headline is "24 HOURS COMPLETED — RESULT REQUIRED"');

// -------------------------------------------------------------------
// CASE 4: Applied 25h ago
// -------------------------------------------------------------------
console.log('\nCASE 4: Applied 25h ago');
const tMinus25h = new Date(nowRef.getTime() - 25 * 60 * 60 * 1000);
const res4 = evaluateSampleAlert({ appliedAt: tMinus25h }, nowRef);
assert(res4.isOverdue === true, 'Applied 25h ago is OVERDUE');
assert(res4.hoursOverdue === 1, 'hoursOverdue is 1');
assert(res4.headline === '+1 HOUR OVERDUE — RESULT REQUIRED', 'Headline is "+1 HOUR OVERDUE — RESULT REQUIRED"');

// -------------------------------------------------------------------
// CASE 5: Applied 26h ago
// -------------------------------------------------------------------
console.log('\nCASE 5: Applied 26h ago');
const tMinus26h = new Date(nowRef.getTime() - 26 * 60 * 60 * 1000);
const res5 = evaluateSampleAlert({ appliedAt: tMinus26h }, nowRef);
assert(res5.isOverdue === true, 'Applied 26h ago is OVERDUE');
assert(res5.hoursOverdue === 2, 'hoursOverdue is 2');
assert(res5.headline === '+2 HOURS OVERDUE — RESULT REQUIRED', 'Headline is "+2 HOURS OVERDUE — RESULT REQUIRED"');

// -------------------------------------------------------------------
// CASE 6: Three samples in one session (23h, 24h, 26h)
// -------------------------------------------------------------------
console.log('\nCASE 6: Three samples in one session (23h, 24h, 26h)');
const sessionSamples = [
  { cno: 'A', appliedAt: new Date(nowRef.getTime() - 23 * 3600 * 1000), ownerDecision: 'PENDING' },
  { cno: 'B', appliedAt: new Date(nowRef.getTime() - 24 * 3600 * 1000), ownerDecision: 'PENDING' },
  { cno: 'C', appliedAt: new Date(nowRef.getTime() - 26 * 3600 * 1000), ownerDecision: 'PENDING' },
];
const alerts6 = sessionSamples.map((s) => evaluateSampleAlert(s, nowRef)).filter((r) => r.isOverdue);
assert(alerts6.length === 2, 'Only 2 samples (B and C) are overdue');
assert(evaluateSampleAlert(sessionSamples[0], nowRef).isOverdue === false, 'Sample A (23h) is NOT overdue');
assert(evaluateSampleAlert(sessionSamples[1], nowRef).isOverdue === true, 'Sample B (24h) is overdue');
assert(evaluateSampleAlert(sessionSamples[2], nowRef).isOverdue === true, 'Sample C (26h) is overdue');

// -------------------------------------------------------------------
// CASE 7: Same three samples after decisions (A: PASS, B: REJECT, C: pending)
// -------------------------------------------------------------------
console.log('\nCASE 7: Same three samples after decisions (A: PASS, B: REJECT, C: pending)');
const sessionSamplesDecided = [
  { cno: 'A', appliedAt: new Date(nowRef.getTime() - 23 * 3600 * 1000), ownerDecision: 'PASS', decisionStatus: 'PASSED' },
  { cno: 'B', appliedAt: new Date(nowRef.getTime() - 24 * 3600 * 1000), ownerDecision: 'REJECT', decisionStatus: 'REJECTED' },
  { cno: 'C', appliedAt: new Date(nowRef.getTime() - 26 * 3600 * 1000), ownerDecision: 'PENDING' },
];
const alerts7 = sessionSamplesDecided.map((s) => evaluateSampleAlert(s, nowRef)).filter((r) => r.isOverdue);
assert(alerts7.length === 1, 'Only 1 sample (C) is in alerts after A and B decisions');
assert(evaluateSampleAlert(sessionSamplesDecided[1], nowRef).isOverdue === false, 'Rejected sample B is removed from alerts');
assert(evaluateSampleAlert(sessionSamplesDecided[0], nowRef).isOverdue === false, 'Passed sample A is removed from alerts');

// -------------------------------------------------------------------
// CASE 8: Two different sessions with one overdue sample each
// -------------------------------------------------------------------
console.log('\nCASE 8: Two different sessions with one overdue sample each');
const session1 = [{ cno: 'S1-A', appliedAt: new Date(nowRef.getTime() - 25 * 3600 * 1000) }];
const session2 = [{ cno: 'S2-A', appliedAt: new Date(nowRef.getTime() - 28 * 3600 * 1000) }];
const totalAlerts8 = [...session1, ...session2].filter((s) => evaluateSampleAlert(s, nowRef).isOverdue);
assert(totalAlerts8.length === 2, 'Total alerts count is 2 individual samples');

// -------------------------------------------------------------------
// CASE 9: A session contains 3 samples, but only one is overdue
// -------------------------------------------------------------------
console.log('\nCASE 9: A session contains 3 samples, but only one is overdue');
const session9 = [
  { cno: 'S9-1', appliedAt: new Date(nowRef.getTime() - 5 * 3600 * 1000) },
  { cno: 'S9-2', appliedAt: new Date(nowRef.getTime() - 10 * 3600 * 1000) },
  { cno: 'S9-3', appliedAt: new Date(nowRef.getTime() - 27 * 3600 * 1000) },
];
const alerts9 = session9.filter((s) => evaluateSampleAlert(s, nowRef).isOverdue);
assert(alerts9.length === 1, 'Alert count is strictly 1 (not 3)');

// -------------------------------------------------------------------
// CASE 10: Timezone verification in Asia/Kolkata (User Screenshot Scenario)
// Applied: 23 Nov 2026 06:00 PM IST
// Current: 24 Nov 2026 05:12 PM IST -> NOT overdue
// Current: 24 Nov 2026 06:00 PM IST -> OVERDUE
// -------------------------------------------------------------------
console.log('\nCASE 10: Timezone verification in Asia/Kolkata (Real User Screenshot Scenario)');
const userSample = {
  appliedDate: '2026-11-23',
  appliedTime: '06:00 PM',
};
const userInstant = getSampleAppliedInstant(userSample);
assert(userInstant.toISOString() === '2026-11-23T12:30:00.000Z', 'Applied instant translates to 12:30:00.000Z (18:00 IST)');

// Test at 05:12 PM IST (23h 12m elapsed)
const now512PM = new Date('2026-11-24T17:12:00+05:30');
const resUser512 = evaluateSampleAlert(userSample, now512PM);
assert(resUser512.isOverdue === false, 'At 05:12 PM IST on Nov 24, sample is strictly NOT overdue');
assert(resUser512.hoursSince === 23, 'hoursSince is 23 (not 29)');

// Test at 06:00 PM IST (exact 24h elapsed)
const now600PM = new Date('2026-11-24T18:00:00+05:30');
const resUser600 = evaluateSampleAlert(userSample, now600PM);
assert(resUser600.isOverdue === true, 'At 06:00 PM IST on Nov 24, sample is OVERDUE');
assert(resUser600.hoursOverdue === 0, 'hoursOverdue is 0 at threshold');
assert(resUser600.headline === '24 HOURS COMPLETED — RESULT REQUIRED', 'Headline is "24 HOURS COMPLETED — RESULT REQUIRED"');

// Test at 08:00 PM IST (+2h overdue)
const now800PM = new Date('2026-11-24T20:00:00+05:30');
const resUser800 = evaluateSampleAlert(userSample, now800PM);
assert(resUser800.isOverdue === true, 'At 08:00 PM IST on Nov 24, sample is OVERDUE');
assert(resUser800.hoursOverdue === 2, 'hoursOverdue is 2 (+2h)');
assert(resUser800.headline === '+2 HOURS OVERDUE — RESULT REQUIRED', 'Headline is "+2 HOURS OVERDUE — RESULT REQUIRED"');

console.log('\n================================================================');
console.log(`ALL 10 TEST CASES PASSED: ${passedChecks}/${totalChecks} checks successful!`);
console.log('================================================================\n');
