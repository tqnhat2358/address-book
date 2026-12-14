import mongoose from 'mongoose';
import { env } from './env.js';

// Index đã được tạo sẵn trong Compass -> tắt autoIndex để Mongoose không tự tạo/đè index.
// Máy mới (DB trống) thì chạy: npm run db:indexes
mongoose.set('autoIndex', false);
mongoose.set('strictQuery', true);

<<<<<<< Updated upstream
export async function connectDB() {
  await mongoose.connect(env.mongodbUri);
=======
mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));
mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected'));
mongoose.connection.on('error', (err) => console.error('MongoDB error:', err.message));

// uri chỉ truyền khi test (DB riêng), bình thường lấy từ .env
export async function connectDB(uri = env.mongodbUri) {
  // Báo lỗi sau 5 giây nếu MongoDB chưa chạy (mặc định phải chờ 30 giây)
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
>>>>>>> Stashed changes
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
}
