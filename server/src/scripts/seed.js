// Thêm dữ liệu mẫu: 3 nhóm, 3 liên lạc đang dùng, 1 liên lạc trong thùng rác, 2 lịch sử.
// Chỉ chạy khi cả 3 collection đều trống, để không đè dữ liệu đang có.
// Chạy sau: npm run db:setup
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Contact } from '../models/Contact.js';
import { Group } from '../models/Group.js';
import { ContactHistory } from '../models/ContactHistory.js';
import { normalizeEmail, normalizePhone, toNameSearch } from '../utils/normalize.js';

const phone = (value, label, isPrimary = false) => ({ value, normalized: normalizePhone(value), label, isPrimary });
const email = (value, label, isPrimary = false) => ({ value, normalized: normalizeEmail(value), label, isPrimary });
const contact = (data) => ({
  address: null, birthDate: null, emails: [], isFavorite: false, note: null, deletedAt: null,
  ...data,
  nameSearch: toNameSearch(data.name),
});

await connectDB();
try {
  const counts = await Promise.all([Contact, Group, ContactHistory].map((m) => m.countDocuments()));
  if (counts.some((n) => n > 0)) {
    console.log('Database đã có dữ liệu -> không seed.');
  } else {
    const [family, friends, work] = await Group.insertMany(
      ['Gia đình', 'Bạn bè', 'Công việc'].map((name) => ({ name, nameSearch: toNameSearch(name) })),
    );

    const [an] = await Contact.insertMany([
      contact({
        name: 'Nguyễn Văn An',
        phones: [phone('0900 000 001', 'Cá nhân', true), phone('028 0000 0001', 'Công việc')],
        emails: [email('an@example.com', 'Cá nhân', true), email('an.work@example.com', 'Công việc')],
        address: 'TP. Hồ Chí Minh',
        birthDate: '2003-12-20',
        groupIds: [friends._id, work._id],
        isFavorite: true,
        note: 'Bạn học cùng lớp',
      }),
      contact({
        name: 'Trần Thị Bình',
        phones: [phone('0900 000 002', 'Cá nhân', true)],
        emails: [email('binh@example.com', 'Cá nhân', true)],
        address: 'Hà Nội',
        birthDate: '2004-01-03',
        groupIds: [family._id],
        note: 'Chị họ',
      }),
      contact({
        name: 'Lê Minh Cường',
        phones: [phone('0900 000 003', 'Công việc', true)],
        groupIds: [work._id],
        note: 'Đồng nghiệp',
      }),
      contact({
        name: 'Phạm Thu Dung',
        phones: [phone('0900 000 004', 'Cá nhân', true)],
        groupIds: [friends._id],
        note: 'Mẫu để thử thùng rác',
        deletedAt: new Date('2026-12-06T09:00:00Z'),
      }),
    ]);

    await ContactHistory.insertMany([
      { contactId: an._id, type: 'call', occurredAt: new Date('2026-12-05T09:30:00Z'), note: 'Hẹn gặp để làm bài tập nhóm' },
      { contactId: an._id, type: 'meeting', occurredAt: new Date('2026-12-06T14:00:00Z'), note: 'Đã trao đổi tài liệu' },
    ]);
    console.log('Đã thêm dữ liệu mẫu: 3 nhóm, 4 liên lạc (1 trong thùng rác), 2 lịch sử.');
  }
} finally {
  await mongoose.disconnect();
}
