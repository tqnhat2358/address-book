import { Router } from 'express';

// Người 4: nhập/xuất .xlsx. Định dạng file: xem README mục "Định dạng Excel".
// Đề xuất:
//   GET  /api/excel/export   chỉ xuất liên lạc deletedAt = null
//   POST /api/excel/import   trả về danh sách dòng lỗi (thiếu dữ liệu, sai định dạng, trùng số)
// Chuẩn hóa số/tên phải dùng utils/normalize.js giống API liên lạc.
const router = Router();

// TODO(người 4)

export default router;
