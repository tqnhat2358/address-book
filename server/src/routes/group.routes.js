import { Router } from 'express';
import { validateObjectId } from '../middlewares/validateObjectId.js';
import { createGroup, deleteGroup, listGroups, updateGroup } from '../controllers/group.controller.js';

// Backend nhóm liên lạc (người 2 làm giao diện nhóm).
//   GET    /api/groups       danh sách nhóm A-Z, mỗi nhóm có contactCount (liên lạc đang dùng)
//   POST   /api/groups       body { name } -> 201; tên trống/quá 50 ký tự -> 400; trùng (so theo nameSearch) -> 409 GROUP_DUPLICATE
//   PUT    /api/groups/:id   body { name } -> đổi tên, kiểm tra như POST; không có -> 404
//   DELETE /api/groups/:id   gỡ nhóm khỏi mọi liên lạc rồi xóa nhóm -> { _id, removedFromContacts }
const router = Router();
router.param('id', validateObjectId);

router.get('/', listGroups);
router.post('/', createGroup);
router.put('/:id', updateGroup);
router.delete('/:id', deleteGroup);

export default router;
