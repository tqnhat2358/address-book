import { writeFileSync } from 'node:fs';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { startTrashPurgeJob } from './services/trash.service.js';

try {
  await connectDB();
  // Express 5 gọi callback cả khi lỗi (vd cổng đang bị chiếm) -> phải kiểm tra err, không thì in nhầm là đã chạy
  createApp().listen(env.port, (err) => {
    if (err) {
      console.error(
        err.code === 'EADDRINUSE'
          ? `Cổng ${env.port} đang bị chương trình khác dùng (thường là server cũ chưa tắt). Tắt nó rồi chạy lại.`
          : `Không mở được cổng ${env.port}: ${err.message}`,
      );
      process.exit(1);
    }
    // Ghi PID vào server/.server.pid để scripts/free-port.js nhận ra server của repo này
    writeFileSync(new URL('../.server.pid', import.meta.url), String(process.pid));
    console.log(`API: http://localhost:${env.port}/api`);
  });
  startTrashPurgeJob();
} catch (err) {
  console.error('Không khởi động được server:', err.message);
  process.exit(1);
}
