// Người 3: xem chi tiết, thêm, sửa liên lạc và kiểm tra dữ liệu nhập.
import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { Group, MAX_GROUPS_PER_CONTACT } from '../models/Group.js';
import { AppError } from '../utils/AppError.js';
import { normalizeEmail, normalizePhone, toNameSearch } from '../utils/normalize.js';

const PHONE_REGEX = /^\+?\d{8,15}$/; // kiểm tra sau khi đã chuẩn hóa
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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
