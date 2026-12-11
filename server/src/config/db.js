import mongoose from 'mongoose';
import { env } from './env.js';

// Index đã được tạo sẵn trong Compass -> tắt autoIndex để Mongoose không tự tạo/đè index.
// Máy mới (DB trống) thì chạy: npm run db:indexes
mongoose.set('autoIndex', false);
mongoose.set('strictQuery', true);

export async function connectDB() {
  await mongoose.connect(env.mongodbUri);
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
}
