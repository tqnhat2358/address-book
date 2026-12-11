import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';

try {
  await connectDB();
  createApp().listen(env.port, () => {
    console.log(`API: http://localhost:${env.port}/api`);
  });
} catch (err) {
  console.error('Không khởi động được server:', err.message);
  process.exit(1);
}
