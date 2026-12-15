// Chạy trước `npm run dev`: nếu cổng API còn bị server cũ của app này giữ (vd terminal đã đóng nhưng tiến trình
// vẫn chạy ngầm) thì tắt nó. Chương trình khác đang dùng cổng thì không đụng vào, chỉ báo lỗi.
import { execSync } from 'node:child_process';
import { env } from '../config/env.js';

const isWindows = process.platform === 'win32';

function run(command) {
  try {
    return execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return ''; // lệnh không tìm thấy gì cũng trả mã lỗi -> coi như rỗng
  }
}

function listeningPids(port) {
  if (isWindows) {
    const lines = run('netstat -ano -p tcp').split('\n');
    const pids = lines
      .map((line) => line.trim().split(/\s+/))
      .filter((cols) => cols[3] === 'LISTENING' && cols[1]?.endsWith(`:${port}`))
      .map((cols) => Number(cols[4]));
    return [...new Set(pids)];
  }
  return run(`lsof -nP -iTCP:${port} -sTCP:LISTEN -t`).split('\n').filter(Boolean).map(Number);
}

function commandLine(pid) {
  return isWindows
    ? run(`powershell -NoProfile -Command "(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine"`)
    : run(`ps -o command= -p ${pid}`);
}

const port = env.port;
for (const pid of listeningPids(port)) {
  const command = commandLine(pid).trim();
  if (/node/i.test(command) && command.includes('src/server.js')) {
    process.kill(pid);
    console.log(`Đã tắt server cũ đang giữ cổng ${port} (PID ${pid}).`);
  } else {
    console.error(`Cổng ${port} đang bị chương trình khác dùng (PID ${pid}: ${command || 'không rõ'}).`);
    console.error('Tắt chương trình đó hoặc đổi PORT trong .env rồi chạy lại.');
    process.exit(1);
  }
}
