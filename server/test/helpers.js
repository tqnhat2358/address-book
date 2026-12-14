// Dựng server test trên một DB riêng (personal_address_book_test_<ngẫu nhiên>), chạy xong thì xóa DB đó.
// DB test nằm cùng MongoDB server với MONGODB_URI trong .env, nhưng không bao giờ đụng vào DB thật.
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { setupDatabase } from '../src/db/setup.js';
import { Contact } from '../src/models/Contact.js';
import { Group } from '../src/models/Group.js';
import { ContactHistory } from '../src/models/ContactHistory.js';

function testDbUri() {
  const url = new URL(env.mongodbUri);
  url.pathname = `/personal_address_book_test_${randomBytes(4).toString('hex')}`;
  return url.toString();
}

export async function startTestServer() {
  await connectDB(testDbUri());
  await setupDatabase({ log: () => {} });

  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  // Gọi API, trả về { status, success, code, data, errors, ... }
  async function api(method, path, body) {
    const res = await fetch(baseUrl + path, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, ...(await res.json()) };
  }

  async function apiRaw(method, path, body, contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    const res = await fetch(baseUrl + path, {
      method,
      headers: body !== undefined ? { 'Content-Type': contentType } : undefined,
      body,
    });
    const responseType = res.headers.get('content-type') || '';
    if (responseType.includes('application/json')) {
      return { status: res.status, ...(await res.json()) };
    }
    return { status: res.status, headers: res.headers, body: Buffer.from(await res.arrayBuffer()) };
  }

  // Xóa dữ liệu giữa các test (giữ collection, validator, index)
  async function clear() {
    await Promise.all([Contact.deleteMany({}), Group.deleteMany({}), ContactHistory.deleteMany({})]);
  }

  async function stop() {
    server.close();
    const { name } = mongoose.connection;
    if (!name.startsWith('personal_address_book_test_')) throw new Error(`Không xóa DB ${name}`);
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }

  return { api, apiRaw, clear, stop };
}

// Tạo nhanh 1 liên lạc qua API
export async function createContact(api, name, phone, extra = {}) {
  const res = await api('POST', '/contacts', { name, phones: [{ value: phone }], ...extra });
  if (res.status !== 201) throw new Error(`Tạo liên lạc thất bại: ${JSON.stringify(res)}`);
  return res.data;
}
