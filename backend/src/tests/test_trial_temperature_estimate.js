import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import app from '../app.js';
import CnoSample from '../models/CnoSample.js';
import Trial from '../models/Trial.js';
import {
  parseCelsiusTemperature,
  estimateTemperatureLongevity,
} from '../../../frontend/src/utils/trialTemperatureEstimate.js';
import { validateTrialEnvTemperature } from '../controllers/trialController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '../../../frontend/src');

async function runTrialTemperatureTests() {
  console.log('========================================================================');
  console.log('   TRIAL & TESTING — TEMPERATURE VALIDATION & AI LONGEVITY ESTIMATE SUITE');
  console.log('========================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`[PASS] ${message}`);
      passed++;
    } else {
      console.error(`[FAIL] ${message}`);
      failed++;
    }
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  let createdTrialId = null;

  async function reqJson(method, pathname, body) {
    const res = await fetch(`${baseUrl}${pathname}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  try {
    console.log('--- 1–3. Temperature Mandatory & Celsius Input Validation ---');
    const emptyCheck = parseCelsiusTemperature('');
    const spaceCheck = parseCelsiusTemperature('   ');
    const apiEmptyCheck = validateTrialEnvTemperature('');
    assert(
      !emptyCheck.valid && emptyCheck.reason === 'EMPTY' && !spaceCheck.valid && !apiEmptyCheck.valid,
      '1. Empty / whitespace temperature rejected cleanly as mandatory'
    );

    const numBare = parseCelsiusTemperature('28');
    const numUnit = parseCelsiusTemperature('33 °C');
    const numDecimal = parseCelsiusTemperature('22.5°c');
    const numNeg = parseCelsiusTemperature('-5');
    assert(
      numBare.valid &&
        numBare.valueC === 28 &&
        numBare.normalized === '28°C' &&
        numUnit.valid &&
        numUnit.normalized === '33°C' &&
        numDecimal.valid &&
        numDecimal.valueC === 22.5 &&
        numNeg.valid &&
        numNeg.valueC === -5,
      '2. Accepts manual numeric input with or without °C unit (28, 33 °C, 22.5°c, -5)'
    );

    const badAlpha = parseCelsiusTemperature('abc');
    const badText = parseCelsiusTemperature('28 degrees');
    const badTooHigh = parseCelsiusTemperature('150');
    const badTooLow = parseCelsiusTemperature('-50');
    const badFahrenheit = parseCelsiusTemperature('75°F');
    assert(
      !badAlpha.valid && !badText.valid && !badTooHigh.valid && !badTooLow.valid && !badFahrenheit.valid,
      '3. Rejects malformed text ("abc", "28 degrees", "75°F") and out-of-range Celsius temperatures ("150", "-50")'
    );

    console.log('\n--- 4–9. Environment + Temperature Deterministic Estimation Model ---');
    const estOutdoor33 = estimateTemperatureLongevity('OUTDOOR', '33');
    const estOutdoor30 = estimateTemperatureLongevity('OUTDOOR', '30°C');
    const estRoom28 = estimateTemperatureLongevity('NORMAL_ROOM', '28');
    const estAc22 = estimateTemperatureLongevity('AC', '22°C');
    const estCleared = estimateTemperatureLongevity('OUTDOOR', '');

    assert(
      estOutdoor33.valid && estOutdoor33.minHours >= 3.5 && estOutdoor33.maxHours <= 6.5 && estOutdoor33.isEstimateOnly,
      `4. Outdoor + 33°C produces crisp guidance estimate (${estOutdoor33.rangeLabel})`
    );
    assert(
      estRoom28.valid && estRoom28.midHours > estOutdoor33.midHours && estRoom28.minHours >= 4.5,
      `5. Normal Room + 28°C produces moderate baseline estimate (${estRoom28.rangeLabel})`
    );
    assert(
      estAc22.valid && estAc22.midHours > estRoom28.midHours && estAc22.maxHours >= 8,
      `6. AC + 22°C produces longer controlled estimate (${estAc22.rangeLabel})`
    );
    assert(
      estOutdoor30.valid && estOutdoor30.midHours > estOutdoor33.midHours && estOutdoor30.normalizedTemperature === '30°C',
      `7. Changing temperature (33 -> 30) recalculates estimate cleanly (${estOutdoor33.midHours}h -> ${estOutdoor30.midHours}h)`
    );
    const estRoom33 = estimateTemperatureLongevity('NORMAL_ROOM', '33°C');
    const estAc33 = estimateTemperatureLongevity('AC', '33°C');
    assert(
      estAc33.midHours > estRoom33.midHours && estRoom33.midHours > estOutdoor33.midHours,
      `8. Changing environment at constant 33°C recalculates estimate cleanly (AC ${estAc33.midHours}h > Room ${estRoom33.midHours}h > Outdoor ${estOutdoor33.midHours}h)`
    );
    assert(
      !estCleared.valid && estCleared.isEmpty && estCleared.emptyMessage === 'Enter temperature to see estimate.',
      '9. Clearing temperature hides estimate cleanly and displays "Enter temperature to see estimate."'
    );

    console.log('\n--- 10–13. Live API Validation, Separation from Actual Longevity & Formulation Isolation ---');
    const sample = await CnoSample.findOne().lean();
    assert(Boolean(sample), 'Located live CnoSample for isolated trial verification');

    // Reject empty/invalid temperature on POST /api/trials
    const badPostInvalid = await reqJson('POST', '/trials', {
      title: 'Temp Validation Test',
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: sample._id,
          environments: [{ type: 'OUTDOOR', temperature: 'abc', startTime: '02:00 PM' }],
        },
      ],
    });
    const badPostEmpty = await reqJson('POST', '/trials', {
      title: 'Temp Empty Test',
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: sample._id,
          environments: [{ type: 'OUTDOOR', temperature: '', startTime: '02:00 PM' }],
        },
      ],
    });
    assert(
      badPostInvalid.status === 400 && badPostEmpty.status === 400,
      '3b. Backend API rejects explicitly empty or invalid temperature values with HTTP 400'
    );

    // Create live trial with 2 independent formulations & 3 environments
    const createRes = await reqJson('POST', '/trials', {
      title: 'AI Estimate & Actual Longevity Separation Test',
      evaluator: 'Hamza Mansuri',
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: sample._id,
          appliedDate: '2026-11-25',
          appliedTime: '10:00 AM',
          environments: [
            { type: 'OUTDOOR', temperature: '33', temperatureSource: 'Manual Entry', startDate: '2026-11-25', startTime: '10:00 AM', endDate: '2026-11-25', endTime: '03:30 PM', actualLongevityHours: 5.5 },
            { type: 'NORMAL_ROOM', temperature: '28°C', temperatureSource: 'Manual Entry', startDate: '2026-11-25', startTime: '03:30 PM', endDate: '', endTime: '', actualLongevityHours: null },
            { type: 'AC', temperature: '22 °C', temperatureSource: 'Manual Entry', startDate: '2026-11-25', startTime: '04:00 PM', endDate: '', endTime: '', actualLongevityHours: null },
          ],
        },
        {
          position: 'LEFT_ARM_LOWER',
          cnoSampleId: sample._id,
          appliedDate: '2026-11-25',
          appliedTime: '10:00 AM',
          environments: [
            { type: 'AC', temperature: '19', temperatureSource: 'Manual Entry', startDate: '2026-11-25', startTime: '10:00 AM', actualLongevityHours: null },
          ],
        },
      ],
    });
    assert(createRes.status === 201 && createRes.data.success === true, 'Created multi-slot trial with normalized temperatures cleanly');
    createdTrialId = createRes.data.trial._id;

    const slot0 = createRes.data.trial.applications[0];
    const slot1 = createRes.data.trial.applications[1];

    assert(
      slot0.environments[1].actualLongevityHours === null &&
        slot0.environments[2].actualLongevityHours === null &&
        slot1.environments[0].actualLongevityHours === null,
      '10. AI estimate never auto-populates actualLongevityHours in MongoDB'
    );

    assert(
      slot0.outdoorLongevityHours === 5.5 &&
        slot0.calculatedAverageHours === 5.5 &&
        slot0.actualFragranceLongevityHours === 5.5 &&
        slot0.acLongevityHours === null &&
        slot0.normalRoomLongevityHours === null,
      '11. AI estimate never alters actualLongevityHours, averageHours, or overall observed longevity calculations'
    );

    assert(
      slot0.environments[0].temperature === '33°C' &&
        slot0.environments[1].temperature === '28°C' &&
        slot0.environments[2].temperature === '22°C' &&
        estimateTemperatureLongevity(slot0.environments[0].type, slot0.environments[0].temperature).rangeLabel !==
          estimateTemperatureLongevity(slot0.environments[2].type, slot0.environments[2].temperature).rangeLabel,
      '12. Multiple environment observations (Outdoor 33°C, Room 28°C, AC 22°C) store & compute independent estimates'
    );

    assert(
      slot1.environments[0].temperature === '19°C' &&
        slot1.actualFragranceLongevityHours === null &&
        estimateTemperatureLongevity(slot1.environments[0].type, slot1.environments[0].temperature).midHours !==
          estimateTemperatureLongevity(slot0.environments[0].type, slot0.environments[0].temperature).midHours,
      '13. Multiple formulations remain completely isolated per slot'
    );

    // Reject explicit invalid update on PUT
    const badPut = await reqJson('PUT', `/trials/${createdTrialId}`, {
      applications: [
        {
          ...slot0,
          environments: [{ ...slot0.environments[0], temperature: 'not-a-number' }],
        },
      ],
    });
    assert(badPut.status === 400, 'Backend PUT /trials/:id rejects invalid non-numeric temperature with HTTP 400');

    console.log('\n--- Frontend UI Contracts ---');
    const timelineSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'components/ar/TrialTimelineModal.jsx'), 'utf8');
    const newTrialSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'components/ar/NewTrialModal.jsx'), 'utf8');
    const boxSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'components/ar/AiTemperatureEstimateBox.jsx'), 'utf8');

    assert(
      timelineSrc.includes('AiTemperatureEstimateBox') &&
        newTrialSrc.includes('AiTemperatureEstimateBox') &&
        timelineSrc.includes('parseCelsiusTemperature') &&
        newTrialSrc.includes('parseCelsiusTemperature') &&
        boxSrc.includes('AI Longevity Estimate') &&
        boxSrc.includes('est.disclaimer') &&
        estAc22.disclaimer === 'Estimated from temperature + environment; actual performance may vary.',
      'UI components mount AiTemperatureEstimateBox alongside editable Temperature inputs with clear disclaimer & validation'
    );
  } catch (err) {
    console.error('Fatal test suite error:', err);
    failed++;
  } finally {
    if (createdTrialId) {
      await Trial.findByIdAndDelete(createdTrialId).catch(() => {});
    }
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }

  console.log('\n========================================================================');
  console.log(`   SUMMARY: ${passed} Passed | ${failed} Failed`);
  console.log('========================================================================');

  process.exit(failed > 0 ? 1 : 0);
}

runTrialTemperatureTests();
