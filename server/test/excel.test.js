import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { Contact } from '../src/models/Contact.js';
import { createContact, startTestServer } from './helpers.js';

const HEADERS = ['Tên*', 'Số điện thoại*', 'Email', 'Địa chỉ', 'Ngày sinh', 'Nhóm', 'Yêu thích', 'Ghi chú'];

let api;
let apiRaw;
let clear;
let stop;

before(async () => {
  ({ api, apiRaw, clear, stop } = await startTestServer());
});
after(() => stop());
beforeEach(() => clear());

async function workbookBuffer(rows) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Danh bạ');
  sheet.addRow(HEADERS);
  rows.forEach((row) => sheet.addRow(row));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

test('nhập Excel: nhập dòng đúng và báo lỗi theo dòng cho dữ liệu sai/trùng trong file', async () => {
  const buffer = await workbookBuffer([
    ['An', '0900000001 (Di động)*', 'an@example.com (Công việc)*', 'Q1', '1999-05-20', '', 'x', 'Ghi chú'],
    ['Bình', '+84 900 000 001*', 'email-sai', '', '', '', '', ''],
    ['', 'abc', '', '', '', '', '', ''],
  ]);

  const result = await apiRaw('POST', '/excel/import', buffer);
  assert.equal(result.status, 200);
  assert.equal(result.data.importedCount, 1);
  assert.deepEqual([...new Set(result.data.errors.map((error) => error.row))], [3, 4]);
  const contact = await Contact.findOne({ name: 'An' }).lean();
  assert.equal(contact.phones[0].normalized, '0900000001');
  assert.equal(contact.emails[0].isPrimary, true);
  assert.equal(contact.isFavorite, true);
});

test('nhập Excel: từ chối số đã thuộc liên lạc trong thùng rác', async () => {
  const contact = await createContact(api, 'Đã xóa', '0900000002');
  await api('DELETE', `/contacts/${contact._id}`);
  const result = await apiRaw('POST', '/excel/import', await workbookBuffer([
    ['Người mới', '0900000002*', '', '', '', '', '', ''],
  ]));

  assert.equal(result.status, 200);
  assert.equal(result.data.importedCount, 0);
  assert.match(result.data.errors[0].message, /thùng rác/);
});

test('xuất Excel: chỉ xuất liên lạc đang dùng và giữ định dạng cột', async () => {
  const active = await createContact(api, 'Đang dùng', '0900000003', {
    emails: [{ value: 'active@example.com' }],
  });
  const trashed = await createContact(api, 'Đã xóa', '0900000004');
  await api('DELETE', `/contacts/${trashed._id}`);

  const response = await apiRaw('GET', '/excel/export');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /spreadsheetml/);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(response.body);
  const sheet = workbook.worksheets[0];
  assert.deepEqual(sheet.getRow(1).values.slice(1), HEADERS);
  assert.equal(sheet.rowCount, 2);
  assert.equal(sheet.getCell('A2').value, active.name);
  assert.match(sheet.getCell('B2').value, /0900000003\*/);
  assert.match(sheet.getCell('C2').value, /active@example.com\*/);
});

test('nhập Excel: cột Yêu thích nhận x/có/yes/1/TRUE và không/no/0/FALSE/trống, giá trị khác báo lỗi', async () => {
  const yes = ['x', 'X', 'Có', 'co', 'YES', 'y', '1', true];
  const no = ['', 'Không', 'khong', 'No', 'n', '0', false];
  const rows = [...yes, ...no].map((favorite, index) => (
    [`Người ${index}`, `09100000${String(index).padStart(2, '0')}`, '', '', '', '', favorite, '']
  ));
  rows.push(['Giá trị lạ', '0910000099', '', '', '', '', 'thích', '']);

  const result = await apiRaw('POST', '/excel/import', await workbookBuffer(rows));
  assert.equal(result.status, 200);
  assert.equal(result.data.importedCount, yes.length + no.length);
  assert.deepEqual(result.data.errors.map((error) => [error.row, error.field]), [[rows.length + 1, 'favorite']]);

  const contacts = await Contact.find().lean();
  const favoriteOf = (index) => contacts.find((contact) => contact.name === `Người ${index}`).isFavorite;
  yes.forEach((value, index) => assert.equal(favoriteOf(index), true, `"${value}" phải là có`));
  no.forEach((value, index) => assert.equal(favoriteOf(yes.length + index), false, `"${value}" phải là không`));
});
