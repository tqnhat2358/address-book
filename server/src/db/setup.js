// Tạo 3 collection kèm validator, rồi tạo index (tên khớp DB gốc).
// An toàn khi chạy lại: không xóa gì, collection đã có thì giữ nguyên validator của nó.
// Dùng cho npm run db:setup và cho DB test.
import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { Group } from '../models/Group.js';
import { ContactHistory } from '../models/ContactHistory.js';
import { validators } from './validators.js';

export async function setupDatabase({ log = console.log } = {}) {
  const db = mongoose.connection.db;
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));

  for (const [name, validator] of Object.entries(validators)) {
    if (existing.has(name)) {
      log(`Collection ${name}: đã có, giữ nguyên`);
    } else {
      await db.createCollection(name, { validator, validationAction: 'error' });
      log(`Collection ${name}: đã tạo kèm validator`);
    }
  }

  for (const model of [Contact, Group, ContactHistory]) {
    try {
      await model.createIndexes();
      log(`Index ${model.collection.name}: OK`);
    } catch (err) {
      // Ví dụ index cùng khóa nhưng khác tên đã tồn tại -> không đụng vào, chỉ báo
      console.warn(`Index ${model.collection.name}: bỏ qua (${err.message})`);
    }
  }
}
