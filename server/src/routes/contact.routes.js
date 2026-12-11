import { Router } from 'express';
import { validateObjectId } from '../middlewares/validateObjectId.js';

// Người 1: thêm/đọc/sửa liên lạc, xóa mềm, thùng rác, khôi phục, xóa vĩnh viễn.
// Đề xuất endpoint (chốt với người 2, 3 trước khi code):
//   GET    /api/contacts                ?q=&groupId=&favorite=true  (chỉ deletedAt = null, sắp xếp nameSearch A-Z)
//   GET    /api/contacts/trash          (deletedAt != null)
//   GET    /api/contacts/:id
//   POST   /api/contacts
//   PUT    /api/contacts/:id
//   DELETE /api/contacts/:id            xóa mềm: deletedAt = now
//   PATCH  /api/contacts/:id/restore    deletedAt = null
//   DELETE /api/contacts/:id/permanent  xóa contact_history của liên lạc rồi xóa liên lạc
// Chưa phân công (cần nhóm chốt): thao tác hàng loạt, sinh nhật 30 ngày tới.
const router = Router();
router.param('id', validateObjectId);

// TODO(người 1)

export default router;
