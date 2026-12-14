// npm run db:setup -> dựng database cho máy mới (xem src/db/setup.js)
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { setupDatabase } from '../db/setup.js';

await connectDB();
try {
  await setupDatabase();
} finally {
  await mongoose.disconnect();
}
