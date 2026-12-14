import { Router } from 'express';
import express from 'express';
import { exportContacts, importContacts } from '../controllers/excel.controller.js';

const router = Router();

router.get('/export', exportContacts);
router.post(
  '/import',
  express.raw({
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    limit: '5mb',
  }),
  importContacts,
);

export default router;
