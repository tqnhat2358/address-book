import { Router } from 'express';
import { listUpcomingBirthdays } from '../controllers/birthday.controller.js';

// Người 3: sinh nhật sắp tới.
//   GET /api/contacts/birthdays?days=30  (days: 1-365, mặc định 30)
//   -> [{ _id, name, birthDate, daysUntil }], daysUntil = 0 là hôm nay, gần nhất trước
const router = Router();

router.get('/', listUpcomingBirthdays);

export default router;
