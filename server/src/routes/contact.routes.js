import { Router } from 'express';
import { validateObjectId } from '../middlewares/validateObjectId.js';
import { createContact, getContact, updateContact } from '../controllers/contact.controller.js';
import { bulkUpdateContacts, listContacts } from '../controllers/contactList.controller.js';
import {
  deleteContactPermanently, deleteManyPermanently, emptyTrash, listTrash, restoreContact, restoreMany, softDeleteContact,
} from '../controllers/trash.controller.js';

// Người 2 (contactList.controller.js): danh sách, tìm kiếm, lọc, sắp xếp
//   GET    /api/contacts                ?q=&groupId=&favorite=true  (chỉ deletedAt = null, sắp xếp nameSearch A-Z)
//   POST   /api/contacts/bulk           body { ids, action, groupId? } -> thao tác hàng loạt
// Người 3 (contact.controller.js): xem chi tiết, thêm, sửa, kiểm tra dữ liệu nhập
//   GET    /api/contacts/:id
//   POST   /api/contacts
//   PUT    /api/contacts/:id
// Người 1 (trash.controller.js): xóa mềm, thùng rác, khôi phục, xóa vĩnh viễn
//   GET    /api/contacts/trash          ?page=1&limit=10 -> { items (kèm purgeAt), pagination, retentionDays }
//   POST   /api/contacts/trash/restore  body { ids } -> khôi phục nhiều liên lạc
//   POST   /api/contacts/trash/delete   body { ids } -> xóa vĩnh viễn nhiều liên lạc (kèm lịch sử)
//   DELETE /api/contacts/trash          dọn sạch thùng rác
//   DELETE /api/contacts/:id            xóa mềm: deletedAt = now
//   PATCH  /api/contacts/:id/restore    deletedAt = null
//   DELETE /api/contacts/:id/permanent  xóa contact_history của liên lạc rồi xóa liên lạc
// Liên lạc ở thùng rác quá 30 ngày tự bị xóa vĩnh viễn (services/trash.service.js).
const router = Router();
router.param('id', validateObjectId);

// Các route /trash phải đứng trước /:id
router.get('/', listContacts);
router.post('/bulk', bulkUpdateContacts);
router.get('/trash', listTrash);
router.post('/trash/restore', restoreMany);
router.post('/trash/delete', deleteManyPermanently);
router.delete('/trash', emptyTrash);
router.get('/:id', getContact);
router.post('/', createContact);
router.put('/:id', updateContact);
router.delete('/:id', softDeleteContact);
router.patch('/:id/restore', restoreContact);
router.delete('/:id/permanent', deleteContactPermanently);

export default router;
