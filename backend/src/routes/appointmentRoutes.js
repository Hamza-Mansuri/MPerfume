import { Router } from 'express';
import {
  getAppointments,
  getActiveMeeting,
  getSupplierSuggestions,
  getAppointmentById,
  createAppointment,
  updateAppointment,
  startMeeting,
  extendMeeting,
  snoozeMeeting,
  endMeeting,
  cancelAppointment,
  updateStatus,
  deleteAppointment,
} from '../controllers/appointmentController.js';

const router = Router();

// Specialized lookup endpoints
router.get('/active-meeting', getActiveMeeting);
router.get('/suppliers', getSupplierSuggestions);

// Core CRUD endpoints
router.get('/', getAppointments);
router.post('/', createAppointment);
router.get('/:id', getAppointmentById);
router.put('/:id', updateAppointment);
router.delete('/:id', deleteAppointment);

// Meeting live lifecycle endpoints
router.post('/:id/start-meeting', startMeeting);
router.post('/:id/extend-meeting', extendMeeting);
router.post('/:id/snooze-meeting', snoozeMeeting);
router.post('/:id/end-meeting', endMeeting);
router.post('/:id/cancel', cancelAppointment);
router.patch('/:id/status', updateStatus);

export default router;
