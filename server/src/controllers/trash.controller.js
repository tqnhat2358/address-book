// Người 1: xóa mềm, thùng rác, khôi phục, xóa vĩnh viễn.
import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { ContactHistory } from '../models/ContactHistory.js';
import { AppError } from '../utils/AppError.js';
import { purgeDateOf, purgeTrashed, TRASH_RETENTION_DAYS } from '../services/trash.service.js';

const TRASH_DEFAULT_LIMIT = 10;
const TRASH_MAX_LIMIT = 50;
const BULK_MAX_IDS = 100;

// "2" -> 2; thiếu -> fallback; sai -> null
function parsePositiveInt(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return typeof value === 'string' && /^\d+$/.test(value) && Number(value) >= 1 ? Number(value) : null;
}

// GET /api/contacts/trash?page=1&limit=10 (mới xóa đứng trước)
export async function listTrash(req, res) {
  const page = parsePositiveInt(req.query.page, 1);
  const limit = parsePositiveInt(req.query.limit, TRASH_DEFAULT_LIMIT);
  const errors = [];
  if (page === null) errors.push({ field: 'page', message: 'page phải là số nguyên ≥ 1' });
  if (limit === null || limit > TRASH_MAX_LIMIT) errors.push({ field: 'limit', message: `limit phải từ 1 đến ${TRASH_MAX_LIMIT}` });
  if (errors.length) throw new AppError(400, 'VALIDATION_ERROR', 'Tham số không hợp lệ', errors);

  const filter = { deletedAt: { $ne: null } };
  const [total, contacts] = await Promise.all([
    Contact.countDocuments(filter),
    Contact.find(filter).sort({ deletedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
  ]);

  res.json({
    success: true,
    data: {
      items: contacts.map((c) => ({ ...c, purgeAt: purgeDateOf(c.deletedAt) })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      retentionDays: TRASH_RETENTION_DAYS,
    },
  });
}

// body { ids: [...] } -> danh sách ObjectId không trùng
function parseIds(body) {
  const ids = body?.ids;
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [{ field: 'ids', message: 'Cần chọn ít nhất 1 liên lạc' }]);
  }
  if (ids.length > BULK_MAX_IDS) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [{ field: 'ids', message: `Tối đa ${BULK_MAX_IDS} liên lạc mỗi lần` }]);
  }
  if (!ids.every((id) => typeof id === 'string' && mongoose.isValidObjectId(id))) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [{ field: 'ids', message: 'Có ID không hợp lệ' }]);
  }
  return [...new Set(ids)];
}

// POST /api/contacts/trash/restore  body { ids }
// Chỉ khôi phục liên lạc đang ở thùng rác; id không có trong thùng rác thì bỏ qua.
export async function restoreMany(req, res) {
  const ids = parseIds(req.body);
  const found = (await Contact.find({ _id: { $in: ids }, deletedAt: { $ne: null } }).select('_id').lean()).map((c) => c._id);
  if (found.length > 0) {
    await Contact.updateMany({ _id: { $in: found }, deletedAt: { $ne: null } }, { deletedAt: null });
  }
  res.json({ success: true, data: { restoredIds: found, count: found.length } });
}

// POST /api/contacts/trash/delete  body { ids } -> xóa vĩnh viễn (kèm lịch sử)
export async function deleteManyPermanently(req, res) {
  const ids = parseIds(req.body);
  const deletedIds = await purgeTrashed({ _id: { $in: ids } });
  res.json({ success: true, data: { deletedIds, count: deletedIds.length } });
}

// DELETE /api/contacts/trash -> dọn sạch thùng rác
export async function emptyTrash(req, res) {
  const deletedIds = await purgeTrashed({});
  res.json({ success: true, data: { count: deletedIds.length } });
}

// DELETE /api/contacts/:id -> xóa mềm, chuyển vào thùng rác
export async function softDeleteContact(req, res) {
  const contact = await Contact.findOneAndUpdate(
    { _id: req.params.id, deletedAt: null },
    { deletedAt: new Date() },
    { returnDocument: 'after' },
  );
  if (!contact) throw new AppError(404, 'CONTACT_NOT_FOUND', 'Không tìm thấy liên lạc');
  res.json({ success: true, data: contact });
}

// PATCH /api/contacts/:id/restore
export async function restoreContact(req, res) {
  const contact = await Contact.findOneAndUpdate(
    { _id: req.params.id, deletedAt: { $ne: null } },
    { deletedAt: null },
    { returnDocument: 'after' },
  );
  if (!contact) throw new AppError(404, 'CONTACT_NOT_FOUND', 'Không có liên lạc này trong thùng rác');
  res.json({ success: true, data: contact });
}

// DELETE /api/contacts/:id/permanent -> chỉ xóa được liên lạc đang ở thùng rác
export async function deleteContactPermanently(req, res) {
  // Xóa có điều kiện trong 1 lệnh: nếu liên lạc vừa được khôi phục thì không xóa nhầm
  const contact = await Contact.findOneAndDelete({ _id: req.params.id, deletedAt: { $ne: null } });
  if (!contact) throw new AppError(404, 'CONTACT_NOT_FOUND', 'Không có liên lạc này trong thùng rác');

  // MongoDB chạy đơn lẻ không có transaction -> xóa lịch sử sau khi đã chắc chắn xóa liên lạc
  const { deletedCount } = await ContactHistory.deleteMany({ contactId: contact._id });
  res.json({ success: true, data: { _id: contact._id, deletedHistoryCount: deletedCount } });
}
