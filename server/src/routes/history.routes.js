import { Router } from 'express';
import { validateObjectId } from '../middlewares/validateObjectId.js';
import {
  createContactHistory, deleteContactHistory, listContactHistory, listRecentHistory,
} from '../controllers/history.controller.js';

const router = Router();
router.param('contactId', validateObjectId);
router.param('id', validateObjectId);

router.get('/history', listRecentHistory);
router.get('/contacts/:contactId/history', listContactHistory);
router.post('/contacts/:contactId/history', createContactHistory);
router.delete('/history/:id', deleteContactHistory);

export default router;
