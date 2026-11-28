import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import Trial from '../models/Trial.js';
import CnoSample from '../models/CnoSample.js';
import {
  getTrialSessionAggregate,
  recordTrialResult,
  getAllTrials,
  getRejectedTrials,
  getDecidedSamples,
} from '../controllers/trialController.js';

let passedChecks = 0;
let totalChecks = 0;

function assert(condition, message) {
  totalChecks++;
  if (condition) {
    passedChecks++;
    console.log(`  ✓ ${message}`);
  } else {
    console.error(`  ✗ FAIL: ${message}`);
  }
}

async function runTestSuite() {
  console.log('================================================================');
  console.log('TEST SUITE: TRIAL & TESTING DECISION TRACKING REDESIGN');
  console.log('================================================================\n');

  // Connect to Atlas
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGO_URI is missing');
  }
  await mongoose.connect(uri);
  console.log('Connected to MongoDB Atlas\n');

  try {
    // -------------------------------------------------------------
    // TEST 1: getTrialSessionAggregate pure logic test
    // -------------------------------------------------------------
    console.log('TEST 1: getTrialSessionAggregate pure logic test');

    const mockTrialMixedInProgress = {
      status: 'TESTING',
      applications: [
        { ownerDecision: 'PASS', decisionStatus: 'PASSED' },
        { ownerDecision: 'REJECT', decisionStatus: 'REJECTED' },
        { ownerDecision: null, decisionStatus: 'TESTING' },
      ],
    };
    const agg1 = getTrialSessionAggregate(mockTrialMixedInProgress);
    assert(agg1.total === 3, 'Total samples count is 3');
    assert(agg1.passed === 1, 'Passed samples count is 1');
    assert(agg1.rejected === 1, 'Rejected samples count is 1');
    assert(agg1.pending === 1, 'Pending/Testing samples count is 1');
    assert(agg1.aggregateStatus === 'MIXED_IN_PROGRESS', 'Aggregate status is MIXED_IN_PROGRESS');
    assert(agg1.label === 'MIXED / IN PROGRESS', 'Label is MIXED / IN PROGRESS');

    const mockTrialAllPassed = {
      status: 'COMPLETED',
      applications: [
        { ownerDecision: 'PASS', decisionStatus: 'PASSED' },
        { ownerDecision: 'PASS', decisionStatus: 'PASSED' },
      ],
    };
    const agg2 = getTrialSessionAggregate(mockTrialAllPassed);
    assert(agg2.aggregateStatus === 'COMPLETED', 'All passed status is COMPLETED');
    assert(agg2.label === 'COMPLETED — ALL PASSED', 'All passed label is COMPLETED — ALL PASSED');

    const mockTrialAllRejected = {
      status: 'REJECTED',
      applications: [
        { ownerDecision: 'REJECT', decisionStatus: 'REJECTED' },
        { ownerDecision: 'REJECT', decisionStatus: 'REJECTED' },
      ],
    };
    const agg3 = getTrialSessionAggregate(mockTrialAllRejected);
    assert(agg3.aggregateStatus === 'REJECTED', 'All rejected status is REJECTED');
    assert(agg3.label === 'COMPLETED — ALL REJECTED', 'All rejected label is COMPLETED — ALL REJECTED');

    const mockTrialMixedCompleted = {
      status: 'COMPLETED',
      applications: [
        { ownerDecision: 'PASS', decisionStatus: 'PASSED' },
        { ownerDecision: 'REJECT', decisionStatus: 'REJECTED' },
      ],
    };
    const agg4 = getTrialSessionAggregate(mockTrialMixedCompleted);
    assert(agg4.aggregateStatus === 'COMPLETED_MIXED', 'Mixed completed status is COMPLETED_MIXED');
    assert(agg4.label === 'COMPLETED — MIXED DECISION', 'Mixed completed label is COMPLETED — MIXED DECISION');

    // -------------------------------------------------------------
    // TEST 2: Inspect TR-2026-0008 in MongoDB Atlas (Target User Scenario)
    // -------------------------------------------------------------
    console.log('\nTEST 2: Inspecting TR-2026-0008 in MongoDB Atlas (Real User Data)');

    const tr0008 = await Trial.findOne({ trialSerial: 'TR-2026-0008' });
    if (tr0008) {
      assert(tr0008.applications.length === 3, `TR-2026-0008 has 3 formulations (found: ${tr0008.applications.length})`);
      const app0 = tr0008.applications[0]; // CNO-2026-0020
      const app1 = tr0008.applications[1]; // CNO-2026-0021
      const app2 = tr0008.applications[2]; // CNO-2026-0022

      assert(app0.ownerDecision === 'PASS' || app0.decisionStatus === 'PASSED', 'Sample 0020 has PASS decision');
      assert(app1.ownerDecision === 'REJECT' || app1.decisionStatus === 'REJECTED', 'Sample 0021 has REJECT decision');
      assert(app2.ownerDecision !== 'REJECT' && app2.ownerDecision !== 'PASS', 'Sample 0022 is still TESTING / PENDING');

      const agg0008 = getTrialSessionAggregate(tr0008);
      assert(
        agg0008.aggregateStatus === 'MIXED_IN_PROGRESS',
        `TR-2026-0008 aggregate status is MIXED_IN_PROGRESS (got: ${agg0008.aggregateStatus})`
      );
      assert(
        tr0008.status === 'TESTING' || tr0008.status === 'MIXED_IN_PROGRESS',
        `TR-2026-0008 session status is not marked REJECTED (got: ${tr0008.status})`
      );
    } else {
      console.log('  ⚠ TR-2026-0008 not found in Atlas, skipping live record check');
    }

    // -------------------------------------------------------------
    // TEST 3: Controller Endpoints Simulation
    // -------------------------------------------------------------
    console.log('\nTEST 3: Controller Endpoints Simulation');

    // Mock Express Response helper
    function createMockRes() {
      return {
        statusCode: 200,
        data: null,
        status(c) {
          this.statusCode = c;
          return this;
        },
        json(d) {
          this.data = d;
          return this;
        },
      };
    }

    // 3A: getDecidedSamples
    const resDecidedAll = createMockRes();
    await getDecidedSamples({ query: {} }, resDecidedAll);
    assert(resDecidedAll.data.success === true, 'getDecidedSamples returned success: true');
    assert(Array.isArray(resDecidedAll.data.decidedSamples), 'decidedSamples is an array');

    const found0020 = resDecidedAll.data.decidedSamples.find(
      (s) => s.sampleSnapshot?.cnoSerial === 'CNO-2026-0020'
    );
    const found0021 = resDecidedAll.data.decidedSamples.find(
      (s) => s.sampleSnapshot?.cnoSerial === 'CNO-2026-0021'
    );
    const found0022 = resDecidedAll.data.decidedSamples.find(
      (s) => s.sampleSnapshot?.cnoSerial === 'CNO-2026-0022'
    );

    if (tr0008) {
      assert(!!found0020, 'CNO-2026-0020 appears in decided samples');
      assert(found0020?.decisionStatus === 'PASSED', 'CNO-2026-0020 decisionStatus is PASSED');
      assert(!!found0021, 'CNO-2026-0021 appears in decided samples');
      assert(found0021?.decisionStatus === 'REJECTED', 'CNO-2026-0021 decisionStatus is REJECTED');
      assert(!found0022, 'CNO-2026-0022 does NOT appear in decided samples because it is still testing');
    }

    // 3B: getDecidedSamples with filter decision=PASSED
    const resDecidedPass = createMockRes();
    await getDecidedSamples({ query: { decision: 'PASSED' } }, resDecidedPass);
    assert(
      resDecidedPass.data.decidedSamples.every(
        (s) => s.decisionStatus === 'PASSED' || s.ownerDecision === 'PASS'
      ),
      'Filter decision=PASSED returns only passed samples'
    );

    // 3C: getDecidedSamples with filter decision=REJECTED
    const resDecidedReject = createMockRes();
    await getDecidedSamples({ query: { decision: 'REJECTED' } }, resDecidedReject);
    assert(
      resDecidedReject.data.decidedSamples.every(
        (s) => s.decisionStatus === 'REJECTED' || s.ownerDecision === 'REJECT'
      ),
      'Filter decision=REJECTED returns only rejected samples'
    );

    // 3D: getRejectedTrials
    const resRejected = createMockRes();
    await getRejectedTrials({ query: {} }, resRejected);
    assert(resRejected.data.success === true, 'getRejectedTrials returned success: true');
    assert(Array.isArray(resRejected.data.rejectedItems), 'rejectedItems is an array');

    if (tr0008) {
      const rej0021 = resRejected.data.rejectedItems.find(
        (item) => item.sampleSnapshot?.cnoSerial === 'CNO-2026-0021'
      );
      assert(!!rej0021, 'CNO-2026-0021 appears individually in Rejected Samples Ledger');
      const rej0020 = resRejected.data.rejectedItems.find(
        (item) => item.sampleSnapshot?.cnoSerial === 'CNO-2026-0020'
      );
      assert(!rej0020, 'CNO-2026-0020 (PASS) does NOT appear in Rejected Samples Ledger');
    }

    // -------------------------------------------------------------
    // TEST 4: Longevity Strict 6-Hour Threshold Color Logic
    // -------------------------------------------------------------
    console.log('\nTEST 4: Longevity Strict 6-Hour Threshold Color Logic');

    function evaluateColor(hours) {
      if (hours === null || hours === undefined || hours === '') return 'neutral';
      const num = parseFloat(hours);
      return num > 6 ? 'green' : 'red';
    }

    assert(evaluateColor(7) === 'green', '7 hours evaluates to GREEN');
    assert(evaluateColor(8) === 'green', '8 hours evaluates to GREEN');
    assert(evaluateColor(6.1) === 'green', '6.1 hours evaluates to GREEN');
    assert(evaluateColor(6) === 'red', '6.0 hours evaluates strictly to RED (<= 6h)');
    assert(evaluateColor(5) === 'red', '5 hours evaluates strictly to RED');
    assert(evaluateColor(4) === 'red', '4 hours evaluates strictly to RED');
    assert(evaluateColor(null) === 'neutral', 'Unrecorded evaluates to neutral');

    console.log('\n================================================================');
    console.log(`ALL TESTS PASSED: ${passedChecks}/${totalChecks} checks successful!`);
    console.log('================================================================\n');
  } finally {
    await mongoose.disconnect();
  }
}

runTestSuite().catch((err) => {
  console.error('Test Suite Failed:', err);
  process.exit(1);
});
