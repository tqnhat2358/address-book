import { Router } from 'express';
import { validateObjectId } from '../middlewares/validateObjectId.js';

// Người 4: lưu/lấy/xóa lịch sử liên hệ (contact_history). Người 3 làm giao diện.
// Đề xuất:
//   GET    /api/contacts/:contactId/history   (sắp xếp occurredAt giảm dần)
//   POST   /api/contacts/:contactId/history   (kiểm tra contactId tồn tại; type: call | meeting | message)
//   DELETE /api/history/:id
const router = Router();
router.param('contactId', validateObjectId);
router.param('id', validateObjectId);

// TODO(người 4)

export default router;
