// Người 2: danh sách liên lạc, tìm kiếm, lọc theo nhóm và yêu thích, sắp xếp.
import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { Group, MAX_GROUPS_PER_CONTACT } from '../models/Group.js';
import { AppError } from '../utils/AppError.js';
import { normalizePhone, toNameSearch } from '../utils/normalize.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BULK_MAX_IDS = 100;

// GET /api/contacts?q=&groupId=&favorite=true
export async function listContacts(req, res) {
  const filter = { deletedAt: null };
  const { q, groupId, favorite } = req.query;

  if (typeof q === 'string' && q.trim()) {
    const or = [{ nameSearch: { $regex: escapeRegex(toNameSearch(q)) } }];
    const phone = normalizePhone(q);
    if (/^\+?\d+$/.test(phone)) or.push({ 'phones.normalized': { $regex: escapeRegex(phone) } });
    filter.$or = or;
  }
  if (groupId) {
    if (!mongoose.isValidObjectId(groupId)) throw new AppError(400, 'INVALID_ID', 'groupId không hợp lệ');
    filter.groupIds = groupId; // khớp nếu mảng groupIds có chứa nhóm này
  }
  if (favorite === 'true') filter.isFavorite = true;

  const contacts = await Contact.find(filter).sort({ nameSearch: 1 });
  res.json({ success: true, data: contacts });
}

function parseContactIds(body) {
  const ids = body?.ids;
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'ids', message: 'Cần chọn ít nhất 1 liên lạc' },
    ]);
  }
  if (ids.length > BULK_MAX_IDS) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'ids', message: `Tối đa ${BULK_MAX_IDS} liên lạc mỗi lần` },
    ]);
  }
  if (!ids.every((id) => typeof id === 'string' && mongoose.isValidObjectId(id))) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'ids', message: 'Có ID không hợp lệ' },
    ]);
  }
  return [...new Set(ids.map((id) => id.toLowerCase()))];
}

// POST /api/contacts/bulk
// { ids, action: favorite|unfavorite|addGroup|removeGroup|trash, groupId? }
export async function bulkUpdateContacts(req, res) {
  const ids = parseContactIds(req.body);
  const { action } = req.body || {};
  const allowedActions = ['favorite', 'unfavorite', 'addGroup', 'removeGroup', 'trash'];
  if (!allowedActions.includes(action)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Thao tác không hợp lệ', [
      { field: 'action', message: 'Action phải là favorite, unfavorite, addGroup, removeGroup hoặc trash' },
    ]);
  }

  let group = null;
  if (action === 'addGroup' || action === 'removeGroup') {
    if (typeof req.body.groupId !== 'string' || !mongoose.isValidObjectId(req.body.groupId)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
        { field: 'groupId', message: 'Nhóm không hợp lệ' },
      ]);
    }
    group = await Group.findById(req.body.groupId);
    if (!group) throw new AppError(404, 'GROUP_NOT_FOUND', 'Không tìm thấy nhóm');
  }

  const contacts = await Contact.find({ _id: { $in: ids }, deletedAt: null });
  const foundIds = new Set(contacts.map((contact) => String(contact._id)));
  const results = [];

  for (const contact of contacts) {
    try {
      if (action === 'favorite' || action === 'unfavorite') {
        contact.isFavorite = action === 'favorite';
      } else if (action === 'trash') {
        contact.deletedAt = new Date();
      } else {
        const currentGroupIds = (contact.groupIds || []).map((id) => String(id));
        const groupId = String(group._id);

        if (action === 'addGroup') {
          if (currentGroupIds.includes(groupId)) {
            results.push({ id: String(contact._id), status: 'succeeded', changed: false });
            continue;
          }
          if (currentGroupIds.length >= MAX_GROUPS_PER_CONTACT) {
            results.push({
              id: String(contact._id),
              status: 'failed',
              message: `Đã đủ ${MAX_GROUPS_PER_CONTACT} nhóm`,
            });
            continue;
          }
          contact.groupIds = [...currentGroupIds, groupId];
        } else if (!currentGroupIds.includes(groupId)) {
          results.push({ id: String(contact._id), status: 'succeeded', changed: false });
          continue;
        } else {
          contact.groupIds = currentGroupIds.filter((id) => id !== groupId);
        }
      }

      await contact.save();
      results.push({ id: String(contact._id), status: 'succeeded', changed: true });
    } catch (error) {
      results.push({
        id: String(contact._id),
        status: 'failed',
        message: error?.message || 'Không thể cập nhật liên lạc',
      });
    }
  }

  for (const id of ids) {
    if (!foundIds.has(id)) {
      results.push({ id, status: 'failed', message: 'Liên lạc không tồn tại hoặc đang ở thùng rác' });
    }
  }

  const succeededCount = results.filter((item) => item.status === 'succeeded').length;
  res.json({
    success: true,
    data: {
      results,
      succeededCount,
      failedCount: results.length - succeededCount,
    },
  });
}
