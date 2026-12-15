import { Router } from 'express';
import birthdayRoutes from './birthday.routes.js';
import contactRoutes from './contact.routes.js';
import groupRoutes from './group.routes.js';
import historyRoutes from './history.routes.js';
import excelRoutes from './excel.routes.js';

const router = Router();

router.get('/health', (req, res) => res.json({ success: true, data: { status: 'ok' } }));

// historyRoutes gắn ở gốc /api vì có cả /contacts/:contactId/history và /history/:id.
// Đặt trước contactRoutes để không bị route /contacts/:id chặn mất.
router.use('/', historyRoutes);
// /contacts/birthdays cũng phải đứng trước contactRoutes, nếu không "birthdays" bị hiểu là :id
router.use('/contacts/birthdays', birthdayRoutes);
router.use('/contacts', contactRoutes);
router.use('/groups', groupRoutes);
router.use('/excel', excelRoutes);

export default router;
