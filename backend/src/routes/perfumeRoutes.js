import { Router } from 'express';
import {
  listPerfumes,
  getPerfumeFilters,
  getImageGovernanceSummary,
  getPerfume,
  reportPerfumeImageStatus,
  searchWikimediaForPerfume,
  curatePerfumeImageGovernance,
} from '../controllers/perfumeController.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

// Filter facets for UI controls
router.get('/filters', getPerfumeFilters);

// Admin/governance metadata summary
router.get('/image-governance/summary', getImageGovernanceSummary);

// Admin-only Wikimedia Commons official API search
router.get('/curation/wikimedia-search', requireAuth, requireAdmin, searchWikimediaForPerfume);

// Paginated listing, search & filtering
router.get('/', listPerfumes);

// Passive browser broken-image telemetry (strictly UNVERIFIED_LEGACY -> BROKEN)
router.post('/:id/image-status', reportPerfumeImageStatus);

// Admin-only image curation (PREVIEW, APPROVE, REJECT, REMOVE_VERIFIED_IMAGE)
router.put('/:id/image-governance', requireAuth, requireAdmin, curatePerfumeImageGovernance);

// Individual perfume details by slug or ID
router.get('/:identifier', getPerfume);

export default router;
