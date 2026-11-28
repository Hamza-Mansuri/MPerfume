import { Router } from 'express';
import {
  addFragranceUsage,
  checkDuplicate,
  createFragrance,
  deleteFragrance,
  getFragranceById,
  getSuggestions,
  getSummary,
  listFragrances,
  removeFragranceUsage,
  toggleArchiveFragrance,
  updateFragrance,
} from '../controllers/fragranceIntelligenceController.js';

const router = Router();

// Direct AR portal endpoints (matching /api/cno, /api/trials, /api/appointments access model)

router.get('/summary', getSummary);
router.get('/suggestions', getSuggestions);
router.post('/check-duplicate', checkDuplicate);

router.get('/', listFragrances);
router.post('/', createFragrance);

router.get('/:id', getFragranceById);
router.put('/:id', updateFragrance);
router.patch('/:id/archive', toggleArchiveFragrance);
router.delete('/:id', deleteFragrance);

router.post('/:id/usage', addFragranceUsage);
router.delete('/:id/usage/:usageId', removeFragranceUsage);

export default router;
