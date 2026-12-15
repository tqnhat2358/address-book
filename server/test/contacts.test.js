// Test API liên lạc: thêm, đọc, sửa, xóa mềm, khôi phục, xóa vĩnh viễn từng liên lạc.
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createContact, startTestServer } from './helpers.js';
import { ContactHistory } from '../src/models/ContactHistory.js';

let api;
let clear;
let stop;

before(async () => {
  ({ api, clear, stop } = await startTestServer());
});
after(() => stop());
beforeEach(() => clear());

function todayYmd() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

test('thêm liên lạc: chuẩn hóa tên/số/email, mục đầu tiên thành mục chính', async () => {
  const group = (await api('POST', '/groups', { name: 'Gia đình' })).data;
  const res = await api('POST', '/contacts', {
    name: 'Võ  Thị  Ánh',
    phones: [{ value: '0912 345 678', label: 'Di động' }, { value: '+84 987.654-321' }],
    emails: [{ value: 'Anh@Example.com' }],
    birthDate: todayYmd(),
    groupIds: [group._id],
    address: '   ',
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.name, 'Võ Thị Ánh');
  assert.equal(res.data.nameSearch, 'vo thi anh');
  assert.deepEqual(res.data.phones.map((p) => p.normalized), ['0912345678', '0987654321']);
  assert.deepEqual(res.data.phones.map((p) => p.isPrimary), [true, false]);
  assert.equal(res.data.emails[0].normalized, 'anh@example.com');
  assert.deepEqual(res.data.groupIds, [group._id]);
  assert.equal(res.data.address, null);
  assert.equal(res.data.deletedAt, null);
});

test('thêm liên lạc: báo đủ lỗi thiếu tên/số, sai định dạng, ngày tương lai, nhóm không tồn tại', async () => {
  let res = await api('POST', '/contacts', { birthDate: '2020-02-30', groupIds: ['6650f0f0f0f0f0f0f0f0f0f0'] });
  assert.equal(res.status, 400);
  assert.deepEqual(res.errors.map((e) => e.field), ['name', 'phones', 'birthDate', 'groupIds']);

  res = await api('POST', '/contacts', {
    name: 'X', phones: [{ value: '0911' }, { value: 'abc' }], emails: [{ value: 'sai' }], birthDate: '2099-01-01',
  });
  assert.equal(res.status, 400);
  assert.deepEqual(res.errors.map((e) => e.field), ['phones[0].value', 'phones[1].value', 'emails[0].value', 'birthDate']);
});

test('thêm liên lạc: chặn trùng số trong cùng liên lạc và hơn 1 mục chính', async () => {
  let res = await api('POST', '/contacts', { name: 'X', phones: [{ value: '0911111111' }, { value: '091 111 1111' }] });
  assert.equal(res.status, 400);
  assert.equal(res.errors[0].field, 'phones[1].value');

  res = await api('POST', '/contacts', {
    name: 'X', phones: [{ value: '0911111111', isPrimary: true }, { value: '0922222222', isPrimary: true }],
  });
  assert.equal(res.status, 400);
  assert.equal(res.errors[0].field, 'phones');
});

test('thêm liên lạc: báo trùng số với liên lạc khác, kể cả liên lạc trong thùng rác', async () => {
  const an = await createContact(api, 'An', '0900000001');
  let res = await api('POST', '/contacts', { name: 'Bình', phones: [{ value: '+84 900 000 001' }] });
  assert.equal(res.status, 409);
  assert.equal(res.code, 'PHONE_DUPLICATE');
  assert.equal(res.errors[0].inTrash, false);

  await api('DELETE', `/contacts/${an._id}`);
  res = await api('POST', '/contacts', { name: 'Bình', phones: [{ value: '0900000001' }] });
  assert.equal(res.status, 409);
  assert.equal(res.errors[0].inTrash, true);
});

test('thêm liên lạc: 2 request cùng lúc cùng số -> 1 thành công, 1 bị 409 PHONE_DUPLICATE', async () => {
  const results = await Promise.all([1, 2].map((i) => api('POST', '/contacts', { name: `R${i}`, phones: [{ value: '0955555555' }] })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal(results.find((r) => r.status === 409).code, 'PHONE_DUPLICATE');
});

test('danh sách: chỉ liên lạc đang dùng, A-Z, tìm theo tên không dấu / số, lọc nhóm và yêu thích', async () => {
  const group = (await api('POST', '/groups', { name: 'Bạn bè' })).data;
  await createContact(api, 'Trần Thị Bình', '0900000002');
  await createContact(api, 'Lê Minh Cường', '0280000000003', { groupIds: [group._id], isFavorite: true });
  const dung = await createContact(api, 'Phạm Dung', '0900000004', { groupIds: [group._id] });
  await api('DELETE', `/contacts/${dung._id}`);

  let res = await api('GET', '/contacts');
  assert.deepEqual(res.data.map((c) => c.name), ['Lê Minh Cường', 'Trần Thị Bình']);
  res = await api('GET', `/contacts?q=${encodeURIComponent('BÌNH')}`);
  assert.deepEqual(res.data.map((c) => c.name), ['Trần Thị Bình']);
  res = await api('GET', '/contacts?q=02800');
  assert.deepEqual(res.data.map((c) => c.name), ['Lê Minh Cường']);
  res = await api('GET', `/contacts?groupId=${group._id}`);
  assert.deepEqual(res.data.map((c) => c.name), ['Lê Minh Cường']);
  res = await api('GET', '/contacts?favorite=true');
  assert.deepEqual(res.data.map((c) => c.name), ['Lê Minh Cường']);
});

test('hàng loạt: yêu thích, bỏ yêu thích, thêm/bỏ nhóm và chuyển thùng rác', async () => {
  const friends = (await api('POST', '/groups', { name: 'Bạn bè' })).data;
  const work = (await api('POST', '/groups', { name: 'Công việc' })).data;
  const an = await createContact(api, 'An', '0900000011');
  const binh = await createContact(api, 'Bình', '0900000012', { groupIds: [friends._id] });

  let res = await api('POST', '/contacts/bulk', {
    ids: [an._id.toUpperCase(), binh._id],
    action: 'favorite',
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.succeededCount, 2);
  assert.equal((await api('GET', '/contacts?favorite=true')).data.length, 2);

  res = await api('POST', '/contacts/bulk', {
    ids: [an._id, binh._id],
    action: 'addGroup',
    groupId: work._id,
  });
  assert.equal(res.data.succeededCount, 2);

  res = await api('POST', '/contacts/bulk', {
    ids: [binh._id],
    action: 'removeGroup',
    groupId: friends._id,
  });
  assert.equal(res.data.succeededCount, 1);

  res = await api('POST', '/contacts/bulk', {
    ids: [an._id, binh._id],
    action: 'unfavorite',
  });
  assert.equal(res.data.succeededCount, 2);
  assert.equal((await api('GET', '/contacts?favorite=true')).data.length, 0);

  res = await api('POST', '/contacts/bulk', {
    ids: [an._id],
    action: 'trash',
  });
  assert.equal(res.data.succeededCount, 1);
  assert.equal((await api('GET', '/contacts')).data.length, 1);
});

test('hàng loạt: validation, giới hạn 3 nhóm và liên lạc đã xóa', async () => {
  const groups = await Promise.all(['A', 'B', 'C', 'D'].map(async (name) => {
    const res = await api('POST', '/groups', { name });
    return res.data;
  }));
  const an = await createContact(api, 'An', '0900000021', {
    groupIds: groups.slice(0, 3).map((group) => group._id),
  });

  assert.equal((await api('POST', '/contacts/bulk', { ids: [], action: 'favorite' })).status, 400);
  assert.equal((await api('POST', '/contacts/bulk', { ids: [an._id], action: 'unknown' })).status, 400);
  assert.equal((await api('POST', '/contacts/bulk', { ids: [an._id], action: 'addGroup', groupId: 'abc' })).status, 400);
  assert.equal((await api('POST', '/contacts/bulk', { ids: [an._id], action: 'addGroup', groupId: '6650f0f0f0f0f0f0f0f0f0f0' })).status, 404);

  const res = await api('POST', '/contacts/bulk', {
    ids: [an._id],
    action: 'addGroup',
    groupId: groups[3]._id,
  });
  assert.equal(res.data.failedCount, 1);
  assert.match(res.data.results[0].message, /đủ 3 nhóm/);

  await api('DELETE', `/contacts/${an._id}`);
  const trashed = await api('POST', '/contacts/bulk', {
    ids: [an._id],
    action: 'favorite',
  });
  assert.equal(trashed.data.failedCount, 1);
});

test('chi tiết: xem được cả liên lạc trong thùng rác; id sai -> 400, không có -> 404', async () => {
  const an = await createContact(api, 'An', '0900000001');
  await api('DELETE', `/contacts/${an._id}`);
  let res = await api('GET', `/contacts/${an._id}`);
  assert.equal(res.status, 200);
  assert.ok(res.data.deletedAt);

  res = await api('GET', '/contacts/abc');
  assert.equal(res.status, 400);
  assert.equal(res.code, 'INVALID_ID');
  res = await api('GET', '/contacts/6650f0f0f0f0f0f0f0f0f0f0');
  assert.equal(res.status, 404);
});

test('sửa: cập nhật đầy đủ; không xóa hết số; không sửa liên lạc trong thùng rác', async () => {
  const an = await createContact(api, 'An', '0900000001');
  let res = await api('PUT', `/contacts/${an._id}`, {
    name: 'Nguyễn Văn An', phones: [{ value: '0900000009' }], isFavorite: true,
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.nameSearch, 'nguyen van an');
  assert.equal(res.data.phones[0].normalized, '0900000009');
  assert.equal(res.data.isFavorite, true);

  res = await api('PUT', `/contacts/${an._id}`, { name: 'An', phones: [] });
  assert.equal(res.status, 400);

  await api('DELETE', `/contacts/${an._id}`);
  res = await api('PUT', `/contacts/${an._id}`, { name: 'An', phones: [{ value: '0900000009' }] });
  assert.equal(res.status, 404);
});

test('xóa mềm và khôi phục: đổi deletedAt, làm 2 lần thì lần 2 báo 404', async () => {
  const an = await createContact(api, 'An', '0900000001');
  let res = await api('DELETE', `/contacts/${an._id}`);
  assert.equal(res.status, 200);
  assert.ok(res.data.deletedAt);
  assert.equal((await api('DELETE', `/contacts/${an._id}`)).status, 404);
  assert.equal((await api('GET', '/contacts')).data.length, 0);

  res = await api('PATCH', `/contacts/${an._id}/restore`);
  assert.equal(res.status, 200);
  assert.equal(res.data.deletedAt, null);
  assert.equal((await api('PATCH', `/contacts/${an._id}/restore`)).status, 404);
});

test('xóa vĩnh viễn: chỉ liên lạc trong thùng rác, xóa luôn lịch sử, số được dùng lại', async () => {
  const an = await createContact(api, 'An', '0900000001');
  await ContactHistory.create([
    { contactId: an._id, occurredAt: new Date(), type: 'call', note: 'Gọi hỏi bài' },
    { contactId: an._id, occurredAt: new Date(), type: 'meeting', note: 'Gặp ở trường' },
  ]);

  assert.equal((await api('DELETE', `/contacts/${an._id}/permanent`)).status, 404);

  await api('DELETE', `/contacts/${an._id}`);
  const res = await api('DELETE', `/contacts/${an._id}/permanent`);
  assert.equal(res.status, 200);
  assert.equal(res.data.deletedHistoryCount, 2);
  assert.equal((await api('GET', `/contacts/${an._id}`)).status, 404);
  assert.equal(await ContactHistory.countDocuments(), 0);
  assert.equal((await api('POST', '/contacts', { name: 'An mới', phones: [{ value: '0900000001' }] })).status, 201);
});
