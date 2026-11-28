import { Router } from 'express';
import {
  createSample,
  getAllSamples,
  getSampleById,
  updateSample,
  deleteSample,
  getNextSerial,
  getProductSuggestions,
  getHistoricalWeather,
  addEvaluation,
  getEvaluationMatches,
  getPreviewMatches,
  getFormulationById,
} from '../controllers/cnoController.js';

const router = Router();

router.get('/next-serial', getNextSerial);
router.get('/suggestions', getProductSuggestions);
router.get('/weather', getHistoricalWeather);
router.get('/', getAllSamples);
router.post('/', createSample);

// Formulation-scoped endpoints (one parent CNO batch -> multiple independent formulations)
router.get('/:id/formulations/:formulationId', getFormulationById);
router.post('/:id/formulations/:formulationId/evaluate', addEvaluation);
router.post('/:id/formulations/:formulationId/matches/preview', getPreviewMatches);
router.get('/:id/formulations/:formulationId/evaluations/:evaluationId/matches', getEvaluationMatches);
router.get('/:id/formulations/:formulationId/evaluation/:evaluationId/matches', getEvaluationMatches);

// Legacy / single-formulation endpoints (also support formulationId in body/query)
router.post('/:id/evaluate', addEvaluation);
router.post('/:id/matches/preview', getPreviewMatches);
router.get('/:id/evaluations/:evaluationId/matches', getEvaluationMatches);

router.get('/:id', getSampleById);
router.put('/:id', updateSample);
router.delete('/:id', deleteSample);

export default router;
