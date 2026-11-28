import { Router } from 'express';
import {
  getAllTrials,
  createTrial,
  getTrialById,
  updateTrial,
  recordTrialResult,
  moveToRejected,
  getRejectedTrials,
  getDecidedSamples,
  getTrialAlerts,
  deleteTrial,
  getOutdoorWeather,
  getTrialStockFormulations,
} from '../controllers/trialController.js';

const router = Router();

router.get('/alerts', getTrialAlerts);
router.get('/rejected', getRejectedTrials);
router.get('/decisions', getDecidedSamples);
router.get('/weather', getOutdoorWeather);
router.get('/stock-formulations', getTrialStockFormulations);
router.get('/', getAllTrials);
router.post('/', createTrial);
router.get('/:id', getTrialById);
router.put('/:id', updateTrial);
router.post('/:id/result', recordTrialResult);
router.post('/:id/reject', moveToRejected);
router.delete('/:id', deleteTrial);

export default router;
