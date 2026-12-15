import { Contact } from '../models/Contact.js';
import { AppError } from '../utils/AppError.js';
import { daysUntilBirthday } from '../utils/birthday.js';

const DEFAULT_DAYS = 30;
const MAX_DAYS = 365;

// GET /api/contacts/birthdays?days=30
// Liên lạc đang dùng (không ở thùng rác) có sinh nhật trong 0..days ngày tới, gần nhất trước.
export async function listUpcomingBirthdays(req, res) {
  const daysText = req.query.days ?? String(DEFAULT_DAYS);
  const days = Number(daysText);
  if (typeof daysText !== 'string' || !/^\d+$/.test(daysText) || days < 1 || days > MAX_DAYS) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'days', message: `days phải là số nguyên từ 1 đến ${MAX_DAYS}` },
    ]);
  }

  const contacts = await Contact.find({ deletedAt: null, birthDate: { $ne: null } })
    .select('name nameSearch birthDate')
    .lean();

  const upcoming = contacts
    .map((contact) => ({ ...contact, daysUntil: daysUntilBirthday(contact.birthDate) }))
    .filter((contact) => contact.daysUntil <= days)
    .sort((first, second) => first.daysUntil - second.daysUntil
      || first.nameSearch.localeCompare(second.nameSearch, 'vi'));

  res.json({
    success: true,
    data: upcoming.map(({ _id, name, birthDate, daysUntil }) => ({ _id, name, birthDate, daysUntil })),
  });
}
