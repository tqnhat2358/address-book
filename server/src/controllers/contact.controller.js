import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { ContactHistory } from '../models/ContactHistory.js';
import { Group, MAX_GROUPS_PER_CONTACT } from '../models/Group.js';
import { AppError } from '../utils/AppError.js';
import { normalizeEmail, normalizePhone, toNameSearch } from '../utils/normalize.js';
import { purgeDateOf, purgeTrashed, TRASH_RETENTION_DAYS } from '../services/trash.service.js';

const PHONE_REGEX = /^\+?\d{8,15}$/; // kiểm tra sau khi đã chuẩn hóa
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function optionalString(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

// Ngày hôm nay theo giờ máy chủ (không dùng toISOString vì đó là giờ UTC, ở VN lệch 7 tiếng)
function todayYmd() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function isValidDate(text) {
  if (!DATE_REGEX.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

// Kiểm tra và chuẩn hóa danh sách phones/emails. Ghi lỗi vào errors.
function parseItems(list, field, { normalize, regex, formatMessage }, errors) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) {
    errors.push({ field, message: 'Phải là một danh sách' });
    return [];
  }

  const items = [];
  const seen = new Set();
  list.forEach((raw, i) => {
    const value = typeof raw?.value === 'string' ? raw.value.trim() : '';
    if (!value) {
      errors.push({ field: `${field}[${i}].value`, message: 'Không được để trống' });
      return;
    }
    const normalized = normalize(value);
    if (!regex.test(normalized)) {
      errors.push({ field: `${field}[${i}].value`, message: formatMessage });
      return;
    }
    // Unique index không chặn trùng trong cùng 1 liên lạc -> tự kiểm tra
    if (seen.has(normalized)) {
      errors.push({ field: `${field}[${i}].value`, message: 'Bị trùng trong cùng liên lạc' });
      return;
    }
    seen.add(normalized);
    items.push({
      value,
      normalized,
      label: typeof raw.label === 'string' ? raw.label.trim() : '',
      isPrimary: raw.isPrimary === true,
    });
  });

  const primaryCount = items.filter((item) => item.isPrimary).length;
  if (primaryCount > 1) {
    errors.push({ field, message: 'Chỉ được chọn 1 mục chính' });
  } else if (primaryCount === 0 && items.length > 0) {
    items[0].isPrimary = true; // chưa chọn mục chính -> lấy mục đầu tiên
  }
  return items;
}

// groupIds: mảng id nhóm (thiếu = []), tối đa MAX_GROUPS_PER_CONTACT, không trùng, nhóm phải tồn tại
async function parseGroupIds(raw, errors) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    errors.push({ field: 'groupIds', message: 'Danh sách nhóm không hợp lệ' });
    return [];
  }
  // Viết thường để cùng một id viết hoa/thường bị bắt là trùng
  const ids = raw.map((id) => String(id).trim().toLowerCase());
  if (ids.some((id) => !mongoose.isValidObjectId(id))) {
    errors.push({ field: 'groupIds', message: 'Nhóm không hợp lệ' });
  } else if (new Set(ids).size !== ids.length) {
    errors.push({ field: 'groupIds', message: 'Một nhóm bị chọn nhiều lần' });
  } else if (ids.length > MAX_GROUPS_PER_CONTACT) {
    errors.push({ field: 'groupIds', message: `Mỗi liên lạc chỉ thuộc tối đa ${MAX_GROUPS_PER_CONTACT} nhóm` });
  } else if (ids.length && (await Group.countDocuments({ _id: { $in: ids } })) !== ids.length) {
    errors.push({ field: 'groupIds', message: 'Nhóm không tồn tại' });
  } else {
    return ids;
  }
  return [];
}

// Dùng chung cho thêm (POST) và sửa (PUT). PUT gửi đầy đủ dữ liệu như form.
async function buildContactData(body = {}) {
  const errors = [];

  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  if (!name) errors.push({ field: 'name', message: 'Tên không được để trống' });

  const phones = parseItems(body.phones, 'phones', {
    normalize: normalizePhone, regex: PHONE_REGEX, formatMessage: 'Số điện thoại không hợp lệ',
  }, errors);
  if (phones.length === 0 && !errors.some((e) => e.field.startsWith('phones'))) {
    errors.push({ field: 'phones', message: 'Cần ít nhất 1 số điện thoại' });
  }

  const emails = parseItems(body.emails, 'emails', {
    normalize: normalizeEmail, regex: EMAIL_REGEX, formatMessage: 'Email không hợp lệ',
  }, errors);

  const birthDate = optionalString(body.birthDate);
  if (birthDate && !isValidDate(birthDate)) {
    errors.push({ field: 'birthDate', message: 'Ngày sinh phải có dạng YYYY-MM-DD' });
  } else if (birthDate && birthDate > todayYmd()) {
    errors.push({ field: 'birthDate', message: 'Ngày sinh không được ở tương lai' });
  }

  const groupIds = await parseGroupIds(body.groupIds, errors);

  if (body.isFavorite !== undefined && typeof body.isFavorite !== 'boolean') {
    errors.push({ field: 'isFavorite', message: 'Phải là true hoặc false' });
  }

  if (errors.length) throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', errors);

  return {
    name,
    nameSearch: toNameSearch(name),
    phones,
    emails,
    address: optionalString(body.address),
    birthDate,
    groupIds,
    isFavorite: body.isFavorite === true,
    note: optionalString(body.note),
  };
}

// Một số chỉ thuộc 1 liên lạc, kể cả liên lạc trong thùng rác
async function assertPhonesNotTaken(phones, excludeId) {
  const numbers = phones.map((p) => p.normalized);
  const filter = { 'phones.normalized': { $in: numbers } };
  if (excludeId) filter._id = { $ne: excludeId };

  const owner = await Contact.findOne(filter).select('name phones deletedAt');
  if (!owner) return;

  const taken = owner.phones.find((p) => numbers.includes(p.normalized));
  const where = owner.deletedAt ? ' (đang ở thùng rác)' : '';
  throw new AppError(409, 'PHONE_DUPLICATE', `Số ${taken.value} đã thuộc liên lạc "${owner.name}"${where}`, [
    { field: 'phones', message: 'Số điện thoại đã tồn tại', contactId: owner._id, inTrash: Boolean(owner.deletedAt) },
  ]);
}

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
  return [...new Set(ids.map((id) => id.toLowerCase()))];
}

// POST /api/contacts/bulk
// { ids, action: favorite|unfavorite|addGroup|removeGroup|trash, groupId? }
export async function bulkUpdateContacts(req, res) {
  const ids = parseIds(req.body);
  const action = req.body?.action;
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
    if (!group) {
      throw new AppError(404, 'GROUP_NOT_FOUND', 'Không tìm thấy nhóm');
    }
  }

  const contacts = await Contact.find({ _id: { $in: ids }, deletedAt: null });
  const foundIds = new Set(contacts.map((contact) => String(contact._id)));
  const results = [];

  for (const contact of contacts) {
    try {
      if (action === 'favorite' || action === 'unfavorite') {
        contact.isFavorite = action === 'favorite';
        await contact.save();
      } else if (action === 'trash') {
        contact.deletedAt = new Date();
        await contact.save();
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
        await contact.save();
      }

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

// GET /api/contacts/:id (trả cả liên lạc trong thùng rác, xem deletedAt)
export async function getContact(req, res) {
  const contact = await Contact.findById(req.params.id);
  if (!contact) throw new AppError(404, 'CONTACT_NOT_FOUND', 'Không tìm thấy liên lạc');
  res.json({ success: true, data: contact });
}

// POST /api/contacts
export async function createContact(req, res) {
  const data = await buildContactData(req.body);
  await assertPhonesNotTaken(data.phones);
  const contact = await Contact.create(data);
  res.status(201).json({ success: true, data: contact });
}

// PUT /api/contacts/:id (không sửa liên lạc đang ở thùng rác)
export async function updateContact(req, res) {
  const data = await buildContactData(req.body);
  await assertPhonesNotTaken(data.phones, req.params.id);
  const contact = await Contact.findOneAndUpdate(
    { _id: req.params.id, deletedAt: null },
    data,
    { returnDocument: 'after', runValidators: true },
  );
  if (!contact) throw new AppError(404, 'CONTACT_NOT_FOUND', 'Không tìm thấy liên lạc');
  res.json({ success: true, data: contact });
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
