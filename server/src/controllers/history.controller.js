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

// GET /api/history?limit=5 -> các lần liên hệ mới nhất của mọi liên lạc (bỏ liên lạc ở thùng rác), kèm tên
export async function listRecentHistory(req, res) {
  const limitText = req.query.limit ?? '5';
  const limit = Number(limitText);
  if (!/^\d+$/.test(limitText) || limit < 1 || limit > 50) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'limit', message: 'limit phải là số nguyên từ 1 đến 50' },
    ]);
  }

  const history = await ContactHistory.aggregate([
    { $sort: { occurredAt: -1, _id: -1 } },
    {
      $lookup: {
        from: 'contacts',
        localField: 'contactId',
        foreignField: '_id',
        pipeline: [{ $match: { deletedAt: null } }, { $project: { name: 1 } }],
        as: 'contact',
      },
    },
    { $unwind: '$contact' }, // liên lạc ở thùng rác không khớp -> bị bỏ
    { $limit: limit },
    { $project: { contactId: 1, occurredAt: 1, type: 1, note: 1, contactName: '$contact.name' } },
  ]);
  res.json({ success: true, data: history });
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
