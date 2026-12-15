// npm run db:migrate-groups -> chuyển DB cũ (mỗi liên lạc 1 groupId) sang groupIds (tối đa 3 nhóm).
// An toàn khi chạy lại: liên lạc đã chuyển thì bỏ qua.
//   1. groupId: X -> groupIds: [X]; groupId: null hoặc thiếu -> groupIds: []
//   2. Cập nhật validator của contacts và groups theo src/db/validators.js
//   3. Xóa index cũ active_group_name (theo groupId), tạo index mới active_groups_name
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Contact } from '../models/Contact.js';
import { validators } from '../db/validators.js';

await connectDB();
try {
  const db = mongoose.connection.db;
  const contacts = db.collection('contacts');

  const { modifiedCount } = await contacts.updateMany(
    { groupIds: { $exists: false } },
    [{ $set: { groupIds: { $cond: [{ $eq: [{ $ifNull: ['$groupId', null] }, null] }, [], ['$groupId']] } } },
      { $unset: 'groupId' }],
  );
  console.log(`Đã chuyển ${modifiedCount} liên lạc sang groupIds.`);

  for (const name of ['contacts', 'groups']) {
    await db.command({ collMod: name, validator: validators[name], validationAction: 'error' });
    console.log(`Validator ${name}: đã cập nhật`);
  }

  const indexNames = (await contacts.indexes()).map((index) => index.name);
  if (indexNames.includes('active_group_name')) {
    await contacts.dropIndex('active_group_name');
    console.log('Đã xóa index cũ active_group_name');
  }
  await Contact.createIndexes();
  console.log('Index contacts: OK');
} finally {
  await mongoose.disconnect();
}
