// Tạo index cho DB mới (máy thành viên chưa có DB). Không xóa index sẵn có.
// Nếu index đã tạo trong Compass với tên khác, MongoDB báo trùng -> bỏ qua là được.
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Contact } from '../models/Contact.js';
import { Group } from '../models/Group.js';
import { ContactHistory } from '../models/ContactHistory.js';

await connectDB();
for (const model of [Contact, Group, ContactHistory]) {
  try {
    await model.createIndexes();
    console.log(`OK: ${model.collection.name}`);
  } catch (err) {
    console.warn(`Bỏ qua ${model.collection.name}: ${err.message}`);
  }
}
await mongoose.disconnect();
