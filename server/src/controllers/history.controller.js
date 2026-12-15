import { Contact } from '../models/Contact.js';
import { ContactHistory, HISTORY_TYPES } from '../models/ContactHistory.js';
import { AppError } from '../utils/AppError.js';

const HISTORY_TYPE_SET = new Set(HISTORY_TYPES);

function parseHistoryData(body = {}) {
  const errors = [];
  const occurredAtText = typeof body.occurredAt === 'string' ? body.occurredAt.trim() : '';
  const occurredAt = occurredAtText ? new Date(occurredAtText) : null;
  if (!occurredAt || Number.isNaN(occurredAt.getTime())) {
    errors.push({ field: 'occurredAt', message: 'Ngày giờ không hợp lệ' });
  } else if (occurredAt > new Date()) {
    errors.push({ field: 'occurredAt', message: 'Thời gian không được ở tương lai' });
  }

  const type = typeof body.type === 'string' ? body.type : '';
  if (!HISTORY_TYPE_SET.has(type)) {
    errors.push({ field: 'type', message: 'Hình thức phải là call, meeting hoặc message' });
  }

  const note = typeof body.note === 'string' ? body.note.trim() : '';
  if (!note) errors.push({ field: 'note', message: 'Ghi chú không được để trống' });

  if (errors.length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu lịch sử không hợp lệ', errors);
  }

  return { occurredAt, type, note };
}

export async function listContactHistory(req, res) {
  const contactExists = await Contact.exists({ _id: req.params.contactId });
  if (!contactExists) throw new AppError(404, 'CONTACT_NOT_FOUND', 'Không tìm thấy liên lạc');

  const history = await ContactHistory.find({ contactId: req.params.contactId })
    .sort({ occurredAt: -1, _id: -1 });
  res.json({ success: true, data: history });
}

export async function createContactHistory(req, res) {
  const contactExists = await Contact.exists({ _id: req.params.contactId });
  if (!contactExists) throw new AppError(404, 'CONTACT_NOT_FOUND', 'Không tìm thấy liên lạc');

  const data = parseHistoryData(req.body);
  const history = await ContactHistory.create({ ...data, contactId: req.params.contactId });
  res.status(201).json({ success: true, data: history });
}

export async function deleteContactHistory(req, res) {
  const history = await ContactHistory.findByIdAndDelete(req.params.id);
  if (!history) throw new AppError(404, 'HISTORY_NOT_FOUND', 'Không tìm thấy mục lịch sử');
  res.json({ success: true, data: { _id: history._id } });
}
