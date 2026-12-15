import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { Contact } from '../src/models/Contact.js';
import { Group } from '../src/models/Group.js';
import { createContact, startTestServer } from './helpers.js';

let api;
let apiRaw;
let clear;
let stop;

before(async () => {
  ({ api, apiRaw, clear, stop } = await startTestServer());
});
after(() => stop());
beforeEach(() => clear());

const createGroup = async (name) => (await api('POST', '/groups', { name })).data;

test('nhóm: thêm chuẩn hóa khoảng trắng; trống, quá 50 ký tự -> 400; trùng không dấu -> 409', async () => {
  const created = await api('POST', '/groups', { name: '  Bạn   thân ' });
  assert.equal(created.status, 201);
  assert.equal(created.data.name, 'Bạn thân');

  for (const name of ['', '   ', 123, 'a'.repeat(51), 'Bạn; đồng nghiệp']) {
    const res = await api('POST', '/groups', { name });
    assert.equal(res.status, 400, JSON.stringify(name));
    assert.equal(res.errors[0].field, 'name');
  }
  assert.equal((await api('POST', '/groups', { name: 'a'.repeat(50) })).status, 201);

  const duplicate = await api('POST', '/groups', { name: 'ban THAN' });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.code, 'GROUP_DUPLICATE');
});

test('nhóm: sửa tên; giữ nguyên tên của chính nó được; trùng nhóm khác -> 409; không có -> 404, id sai -> 400', async () => {
  const family = await createGroup('Gia đình');
  await createGroup('Bạn bè');

  const renamed = await api('PUT', `/groups/${family._id}`, { name: 'Gia  đình lớn' });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.data.name, 'Gia đình lớn');
  assert.equal(renamed.data.nameSearch, 'gia dinh lon');

  assert.equal((await api('PUT', `/groups/${family._id}`, { name: 'GIA ĐÌNH LỚN' })).status, 200);
  assert.equal((await api('PUT', `/groups/${family._id}`, { name: 'ban be' })).status, 409);
  assert.equal((await api('PUT', `/groups/${family._id}`, { name: '' })).status, 400);
  assert.equal((await api('PUT', '/groups/6650f0f0f0f0f0f0f0f0f0f0', { name: 'Mới' })).status, 404);
  // nhóm không tồn tại mà tên trùng nhóm khác vẫn phải là 404, không phải 409
  assert.equal((await api('PUT', '/groups/6650f0f0f0f0f0f0f0f0f0f0', { name: 'Bạn bè' })).status, 404);
  assert.equal((await api('PUT', '/groups/abc', { name: 'Mới' })).status, 400);
});

test('nhóm: danh sách có contactCount, không tính liên lạc ở thùng rác', async () => {
  const friends = await createGroup('Bạn bè');
  const work = await createGroup('Công việc');
  await createContact(api, 'An', '0900000001', { groupIds: [friends._id, work._id] });
  await createContact(api, 'Bình', '0900000002', { groupIds: [friends._id] });
  const trashed = await createContact(api, 'Chi', '0900000003', { groupIds: [friends._id] });
  await api('DELETE', `/contacts/${trashed._id}`);

  const res = await api('GET', '/groups');
  assert.deepEqual(res.data.map((group) => [group.name, group.contactCount]), [['Bạn bè', 2], ['Công việc', 1]]);
});

test('nhóm: xóa -> gỡ khỏi mọi liên lạc (kể cả thùng rác), giữ liên lạc và nhóm khác; không có -> 404', async () => {
  const friends = await createGroup('Bạn bè');
  const work = await createGroup('Công việc');
  const an = await createContact(api, 'An', '0900000001', { groupIds: [friends._id, work._id] });
  const binh = await createContact(api, 'Bình', '0900000002', { groupIds: [friends._id] });
  await api('DELETE', `/contacts/${binh._id}`); // ở thùng rác vẫn được gỡ nhóm
  const chi = await createContact(api, 'Chi', '0900000003', { groupIds: [work._id] });

  const res = await api('DELETE', `/groups/${friends._id}`);
  assert.equal(res.status, 200);
  assert.equal(res.data.removedFromContacts, 2);
  assert.equal(await Group.exists({ _id: friends._id }), null);
  assert.equal(await Contact.countDocuments(), 3);

  const groupsOf = async (contact) => (await Contact.findById(contact._id).lean()).groupIds.map(String);
  assert.deepEqual(await groupsOf(an), [work._id]);
  assert.deepEqual(await groupsOf(binh), []);
  assert.deepEqual(await groupsOf(chi), [work._id]);

  assert.equal((await api('DELETE', `/groups/${friends._id}`)).status, 404);
});

test('liên lạc: tối đa 3 nhóm, không lặp nhóm, nhóm phải tồn tại, groupIds phải là mảng', async () => {
  const groups = await Promise.all(['A', 'B', 'C', 'D'].map(createGroup));
  const ids = groups.map((group) => group._id);
  const body = (groupIds) => ({ name: 'Test', phones: [{ value: '0900000009' }], groupIds });

  const tooMany = await api('POST', '/contacts', body(ids));
  assert.equal(tooMany.status, 400);
  assert.match(tooMany.errors[0].message, /tối đa 3 nhóm/);

  // cùng một id viết hoa/thường vẫn là chọn trùng
  const sameIdUpper = await api('POST', '/contacts', body([ids[0], ids[0].toUpperCase()]));
  assert.equal(sameIdUpper.errors[0].message, 'Một nhóm bị chọn nhiều lần');

  for (const groupIds of [[ids[0], ids[0]], ['6650f0f0f0f0f0f0f0f0f0f0'], ['abc'], ids[0]]) {
    const res = await api('POST', '/contacts', body(groupIds));
    assert.equal(res.status, 400, JSON.stringify(groupIds));
    assert.equal(res.errors[0].field, 'groupIds');
  }

  const ok = await api('POST', '/contacts', body(ids.slice(0, 3)));
  assert.equal(ok.status, 201);
  assert.deepEqual(ok.data.groupIds, ids.slice(0, 3));

  const filtered = await api('GET', `/contacts?groupId=${ids[1]}`);
  assert.deepEqual(filtered.data.map((contact) => contact.name), ['Test']);
});

test('Excel: cột Nhóm nhận nhiều nhóm cách nhau bằng ;, tối đa 3; xuất ra cũng nối bằng ;', async () => {
  await Promise.all(['Gia đình', 'Bạn bè', 'Công việc', 'Hàng xóm'].map(createGroup));
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Danh bạ');
  sheet.addRow(['Tên*', 'Số điện thoại*', 'Nhóm']);
  sheet.addRow(['An', '0900000001', 'gia dinh; Bạn bè']);
  sheet.addRow(['Bình', '0900000002', 'Gia đình; Bạn bè; Công việc; Hàng xóm']);
  sheet.addRow(['Chi', '0900000003', 'Bạn bè; ban be']);

  const result = await apiRaw('POST', '/excel/import', Buffer.from(await workbook.xlsx.writeBuffer()));
  assert.equal(result.data.importedCount, 1);
  assert.deepEqual(result.data.errors.map((error) => [error.row, error.field]), [[3, 'group'], [4, 'group']]);

  const exported = await apiRaw('GET', '/excel/export');
  const back = new ExcelJS.Workbook();
  await back.xlsx.load(exported.body);
  assert.equal(back.worksheets[0].getRow(2).getCell(6).value, 'Gia đình; Bạn bè');
});
