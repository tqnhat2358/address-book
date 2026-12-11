import { Router } from 'express';
import { validateObjectId } from '../middlewares/validateObjectId.js';

// Backend nhóm liên lạc: CHƯA PHÂN CÔNG (người 2 làm giao diện nhóm).
// Đề xuất: GET /api/groups, POST /api/groups (nameSearch unique -> 409 khi trùng)
const router = Router();
router.param('id', validateObjectId);

// TODO

export default router;
