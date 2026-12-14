import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { startTrashPurgeJob } from './services/trash.service.js';

try {
  await connectDB();
  createApp().listen(env.port, () => {
    console.log(`API: http://localhost:${env.port}/api`);
  });
  startTrashPurgeJob();
} catch (err) {
  console.error('Không khởi động được server:', err.message);
  process.exit(1);
}
