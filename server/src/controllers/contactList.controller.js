// Người 2: danh sách liên lạc, tìm kiếm, lọc theo nhóm và yêu thích, sắp xếp.
import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { AppError } from '../utils/AppError.js';
import { normalizePhone, toNameSearch } from '../utils/normalize.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
