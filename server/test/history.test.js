import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { ContactHistory } from '../src/models/ContactHistory.js';
import { createContact, startTestServer } from './helpers.js';

let api;
let clear;
let stop;

before(async () => {
  ({ api, clear, stop } = await startTestServer());
});
after(() => stop());
beforeEach(() => clear());

test('lịch sử: thêm và liệt kê theo occurredAt giảm dần', async () => {
  const contact = await createContact(api, 'An', '0900000011');
  const older = await api('POST', `/contacts/${contact._id}/history`, {
    occurredAt: '2025-01-01T10:00:00.000Z',
    type: 'call',
    note: 'Gọi hỏi thăm',
  });
  const newer = await api('POST', `/contacts/${contact._id}/history`, {
    occurredAt: '2025-02-01T10:00:00.000Z',
    type: 'meeting',
    note: 'Gặp mặt',
  });
  assert.equal(older.status, 201);
  assert.equal(newer.status, 201);

  const result = await api('GET', `/contacts/${contact._id}/history`);
  assert.equal(result.status, 200);
  assert.deepEqual(result.data.map((item) => item._id), [newer.data._id, older.data._id]);
});

test('lịch sử: từ chối ngày giờ, loại và ghi chú không hợp lệ', async () => {
  const contact = await createContact(api, 'Bình', '0900000012');
  const result = await api('POST', `/contacts/${contact._id}/history`, {
    occurredAt: 'không phải ngày',
    type: 'email',
    note: '   ',
  });

  assert.equal(result.status, 400);
  assert.equal(result.code, 'VALIDATION_ERROR');
  assert.deepEqual(result.errors.map((error) => error.field), ['occurredAt', 'type', 'note']);
  assert.equal(await ContactHistory.countDocuments(), 0);
});

test('lịch sử: liên lạc không tồn tại trả 404; ID sai trả 400', async () => {
  const missingId = '6650f0f0f0f0f0f0f0f0f0f0';
  assert.equal((await api('GET', `/contacts/${missingId}/history`)).status, 404);
  assert.equal((await api('POST', `/contacts/${missingId}/history`, {
    occurredAt: '2025-01-01T10:00:00.000Z',
    type: 'call',
    note: 'Ghi chú',
  })).status, 404);
  assert.equal((await api('GET', '/contacts/abc/history')).status, 400);
});

test('lịch sử: xóa mục tồn tại, mục không có trả 404', async () => {
  const contact = await createContact(api, 'Chi', '0900000013');
  const created = await api('POST', `/contacts/${contact._id}/history`, {
    occurredAt: '2025-01-01T10:00:00.000Z',
    type: 'message',
    note: 'Nhắn tin',
  });

  const deleted = await api('DELETE', `/history/${created.data._id}`);
  assert.equal(deleted.status, 200);
  assert.equal(await ContactHistory.countDocuments(), 0);
  assert.equal((await api('DELETE', `/history/${created.data._id}`)).status, 404);
  assert.equal((await api('DELETE', '/history/abc')).status, 400);
});

test('lịch sử gần đây: mới nhất trước, kèm tên, bỏ liên lạc ở thùng rác, giới hạn theo limit', async () => {
  const an = await createContact(api, 'An', '0900000014');
  const binh = await createContact(api, 'Bình', '0900000015');
  const add = (contact, occurredAt, note) => api('POST', `/contacts/${contact._id}/history`, { occurredAt, type: 'call', note });
  await add(an, '2025-01-01T10:00:00.000Z', 'cũ nhất');
  await add(binh, '2025-03-01T10:00:00.000Z', 'mới nhất');
  await add(an, '2025-02-01T10:00:00.000Z', 'giữa');

  const all = await api('GET', '/history');
  assert.equal(all.status, 200);
  assert.deepEqual(all.data.map((item) => [item.contactName, item.note]), [
    ['Bình', 'mới nhất'], ['An', 'giữa'], ['An', 'cũ nhất'],
  ]);
  assert.equal(all.data[0].contactId, binh._id);

  assert.deepEqual((await api('GET', '/history?limit=2')).data.map((item) => item.note), ['mới nhất', 'giữa']);

  await api('DELETE', `/contacts/${binh._id}`);
  assert.deepEqual((await api('GET', '/history')).data.map((item) => item.note), ['giữa', 'cũ nhất']);
});

test('lịch sử gần đây: limit sai -> 400', async () => {
  for (const limit of ['0', '51', 'abc', '1.5']) {
    assert.equal((await api('GET', `/history?limit=${limit}`)).status, 400, limit);
  }
});
