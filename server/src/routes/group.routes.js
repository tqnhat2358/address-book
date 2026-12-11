import { Router } from 'express';
import { validateObjectId } from '../middlewares/validateObjectId.js';
import { createGroup, listGroups } from '../controllers/group.controller.js';

// Backend nhóm liên lạc (người 2 làm giao diện nhóm).
//   GET  /api/groups   danh sách nhóm, sắp xếp A-Z
//   POST /api/groups   body { name } -> 201; trùng tên (so theo nameSearch) -> 409 GROUP_DUPLICATE
const router = Router();
router.param('id', validateObjectId);

router.get('/', listGroups);
router.post('/', createGroup);

export default router;
