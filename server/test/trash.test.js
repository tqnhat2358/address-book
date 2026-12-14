// Test thùng rác: phân trang, khôi phục/xóa vĩnh viễn hàng loạt, dọn sạch, tự xóa sau 30 ngày.
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createContact, startTestServer } from './helpers.js';
import { Contact } from '../src/models/Contact.js';
import { ContactHistory } from '../src/models/ContactHistory.js';
import { purgeExpiredTrash, TRASH_RETENTION_DAYS } from '../src/services/trash.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
let api;
let clear;
let stop;

before(async () => {
  ({ api, clear, stop } = await startTestServer());
});
after(() => stop());
beforeEach(() => clear());

// Tạo liên lạc rồi đưa vào thùng rác với ngày xóa cụ thể
async function trashed(name, phone, deletedAt) {
  const contact = await createContact(api, name, phone);
  await Contact.updateOne({ _id: contact._id }, { deletedAt });
  return contact;
}

function addHistory(contactId) {
  return ContactHistory.create({ contactId, occurredAt: new Date(), type: 'call', note: 'Gọi điện' });
}

test('danh sách thùng rác: phân trang, mới xóa trước, có purgeAt = ngày xóa + 30 ngày', async () => {
  const base = new Date('2026-12-01T00:00:00Z').getTime();
  for (let i = 1; i <= 12; i++) {
    await trashed(`Liên lạc ${i}`, `09000000${String(i).padStart(2, '0')}`, new Date(base + i * 60_000));
  }
  await createContact(api, 'Đang dùng', '0911111111');

  let res = await api('GET', '/contacts/trash?page=1&limit=5');
  assert.equal(res.status, 200);
  assert.deepEqual(res.data.pagination, { page: 1, limit: 5, total: 12, totalPages: 3 });
  assert.equal(res.data.retentionDays, TRASH_RETENTION_DAYS);
  assert.deepEqual(res.data.items.map((c) => c.name), ['Liên lạc 12', 'Liên lạc 11', 'Liên lạc 10', 'Liên lạc 9', 'Liên lạc 8']);
  const first = res.data.items[0];
  assert.equal(new Date(first.purgeAt).getTime() - new Date(first.deletedAt).getTime(), TRASH_RETENTION_DAYS * DAY_MS);

  res = await api('GET', '/contacts/trash?page=3&limit=5');
  assert.deepEqual(res.data.items.map((c) => c.name), ['Liên lạc 2', 'Liên lạc 1']);

  res = await api('GET', '/contacts/trash');
  assert.equal(res.data.pagination.limit, 10);
  assert.equal(res.data.items.length, 10);
});

test('danh sách thùng rác: thùng rác trống vẫn có totalPages = 1; page/limit sai -> 400', async () => {
  let res = await api('GET', '/contacts/trash');
  assert.deepEqual(res.data.pagination, { page: 1, limit: 10, total: 0, totalPages: 1 });
  assert.deepEqual(res.data.items, []);

  for (const query of ['page=0', 'page=abc', 'limit=0', 'limit=51', 'page=1.5']) {
    res = await api('GET', `/contacts/trash?${query}`);
    assert.equal(res.status, 400, query);
  }
});

test('khôi phục hàng loạt: chỉ khôi phục liên lạc đang ở thùng rác, bỏ qua id khác', async () => {
  const a = await trashed('A', '0900000001', new Date());
  const b = await trashed('B', '0900000002', new Date());
  const active = await createContact(api, 'Đang dùng', '0900000003');

  const res = await api('POST', '/contacts/trash/restore', {
    ids: [a._id, b._id, a._id, active._id, '6650f0f0f0f0f0f0f0f0f0f0'],
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.count, 2);
  assert.deepEqual(res.data.restoredIds.map(String).sort(), [a._id, b._id].sort());
  assert.equal((await api('GET', '/contacts')).data.length, 3);
  assert.equal((await api('GET', '/contacts/trash')).data.pagination.total, 0);
});

test('xóa vĩnh viễn hàng loạt: xóa liên lạc trong thùng rác kèm lịch sử, không đụng liên lạc đang dùng', async () => {
  const a = await trashed('A', '0900000001', new Date());
  const b = await trashed('B', '0900000002', new Date());
  const active = await createContact(api, 'Đang dùng', '0900000003');
  await Promise.all([addHistory(a._id), addHistory(b._id), addHistory(active._id)]);

  const res = await api('POST', '/contacts/trash/delete', { ids: [a._id, active._id] });
  assert.equal(res.status, 200);
  assert.deepEqual(res.data.deletedIds.map(String), [a._id]);
  assert.equal(await Contact.countDocuments(), 2);
  assert.deepEqual((await ContactHistory.find().lean()).map((h) => String(h.contactId)).sort(), [b._id, active._id].sort());
});

test('thao tác hàng loạt: ids rỗng, sai định dạng hoặc quá 100 -> 400', async () => {
  const tooMany = Array.from({ length: 101 }, (_, i) => `6650f0f0f0f0f0f0f0f0${String(i).padStart(4, '0')}`);
  for (const body of [{}, { ids: [] }, { ids: 'abc' }, { ids: ['abc'] }, { ids: [123] }, { ids: tooMany }]) {
    for (const path of ['/contacts/trash/restore', '/contacts/trash/delete']) {
      const res = await api('POST', path, body);
      assert.equal(res.status, 400, `${path} ${JSON.stringify(body).slice(0, 40)}`);
      assert.equal(res.errors[0].field, 'ids');
    }
  }
});

test('dọn sạch thùng rác: xóa mọi liên lạc trong thùng rác và lịch sử của chúng', async () => {
  const a = await trashed('A', '0900000001', new Date());
  await trashed('B', '0900000002', new Date());
  const active = await createContact(api, 'Đang dùng', '0900000003');
  await Promise.all([addHistory(a._id), addHistory(active._id)]);

  let res = await api('DELETE', '/contacts/trash');
  assert.equal(res.status, 200);
  assert.equal(res.data.count, 2);
  assert.deepEqual((await Contact.find().lean()).map((c) => c.name), ['Đang dùng']);
  assert.equal(await ContactHistory.countDocuments({ contactId: active._id }), 1);
  assert.equal(await ContactHistory.countDocuments(), 1);

  res = await api('DELETE', '/contacts/trash');
  assert.equal(res.data.count, 0);
});

test('tự xóa sau 30 ngày: chỉ xóa liên lạc ở thùng rác từ đủ 30 ngày, kèm lịch sử', async () => {
  const now = new Date('2026-12-14T10:00:00Z');
  const old = await trashed('Quá 30 ngày', '0900000001', new Date(now - 31 * DAY_MS));
  const exactly = await trashed('Đúng 30 ngày', '0900000002', new Date(now - 30 * DAY_MS));
  const recent = await trashed('29 ngày', '0900000003', new Date(now - 29 * DAY_MS));
  const active = await createContact(api, 'Đang dùng', '0900000004');
  await Promise.all([old, exactly, recent, active].map((c) => addHistory(c._id)));

  const deleted = await purgeExpiredTrash(now);
  assert.deepEqual(deleted.map(String).sort(), [old._id, exactly._id].sort());
  assert.deepEqual((await Contact.find().sort({ nameSearch: 1 }).lean()).map((c) => c.name), ['29 ngày', 'Đang dùng']);
  assert.deepEqual((await ContactHistory.find().lean()).map((h) => String(h.contactId)).sort(), [recent._id, active._id].sort());

  assert.deepEqual(await purgeExpiredTrash(now), []);
});

test('tự xóa: liên lạc vừa được khôi phục thì không bị xóa và giữ lịch sử', async () => {
  const now = new Date('2026-12-14T10:00:00Z');
  const contact = await trashed('A', '0900000001', new Date(now - 40 * DAY_MS));
  await addHistory(contact._id);
  await api('PATCH', `/contacts/${contact._id}/restore`);

  assert.deepEqual(await purgeExpiredTrash(now), []);
  assert.equal(await Contact.countDocuments(), 1);
  assert.equal(await ContactHistory.countDocuments(), 1);
});
