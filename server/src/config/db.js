import mongoose from 'mongoose';
import { env } from './env.js';

// Collection, validator và index do Compass hoặc npm run db:setup tạo
// -> không để Mongoose tự tạo collection (sẽ thiếu validator) hay tự tạo/đè index.
mongoose.set('autoCreate', false);
mongoose.set('autoIndex', false);
mongoose.set('strictQuery', true);

mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));
mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected'));
mongoose.connection.on('error', (err) => console.error('MongoDB error:', err.message));

// uri chỉ truyền khi test (DB riêng), bình thường lấy từ .env
export async function connectDB(uri = env.mongodbUri) {
  // Báo lỗi sau 5 giây nếu MongoDB chưa chạy (mặc định phải chờ 30 giây)
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
}
