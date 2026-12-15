import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { daysUntilBirthday } from '../src/utils/birthday.js';
import { createContact, startTestServer } from './helpers.js';

let api;
let clear;
let stop;

before(async () => {
  ({ api, clear, stop } = await startTestServer());
});
after(() => stop());
beforeEach(() => clear());

// Ngày sinh có tháng/ngày rơi vào "hôm nay + offset ngày". Dùng năm 2000 (nhuận) để 29/02 vẫn hợp lệ.
function birthdayInDays(offset) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const pad = (n) => String(n).padStart(2, '0');
  return `2000-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

test('daysUntilBirthday: hôm nay, vừa qua, sang năm, qua năm mới', () => {
  const today = new Date(2026, 11, 13, 23, 50); // 13/12/2026, gần nửa đêm
  assert.equal(daysUntilBirthday('1990-12-13', today), 0);
  assert.equal(daysUntilBirthday('1990-12-14', today), 1);
  assert.equal(daysUntilBirthday('1990-12-12', today), 364);
  assert.equal(daysUntilBirthday('1999-01-05', today), 23);
  assert.equal(daysUntilBirthday(null, today), null);
});

test('daysUntilBirthday: sinh ngày 29/02 tính là 28/02 ở năm không nhuận', () => {
  assert.equal(daysUntilBirthday('2000-02-29', new Date(2027, 1, 27)), 1); // 2027 không nhuận -> 28/02
  assert.equal(daysUntilBirthday('2000-02-29', new Date(2028, 1, 27)), 2); // 2028 nhuận -> 29/02
});

test('sinh nhật sắp tới: lọc trong 30 ngày, gần nhất trước, bỏ thùng rác và người không có ngày sinh', async () => {
  await createContact(api, 'Xa', '0900000021', { birthDate: birthdayInDays(31) });
  await createContact(api, 'Mười', '0900000022', { birthDate: birthdayInDays(10) });
  await createContact(api, 'Ba mươi', '0900000023', { birthDate: birthdayInDays(30) });
  await createContact(api, 'Hôm nay', '0900000024', { birthDate: birthdayInDays(0) });
  await createContact(api, 'Không ngày sinh', '0900000025');
  const trashed = await createContact(api, 'Thùng rác', '0900000026', { birthDate: birthdayInDays(5) });
  await api('DELETE', `/contacts/${trashed._id}`);

  const result = await api('GET', '/contacts/birthdays');
  assert.equal(result.status, 200);
  assert.deepEqual(result.data.map((item) => [item.name, item.daysUntil]), [
    ['Hôm nay', 0], ['Mười', 10], ['Ba mươi', 30],
  ]);
  assert.deepEqual(Object.keys(result.data[0]).sort(), ['_id', 'birthDate', 'daysUntil', 'name']);
});

test('sinh nhật sắp tới: tham số days đổi khoảng lọc', async () => {
  await createContact(api, 'Mười', '0900000027', { birthDate: birthdayInDays(10) });
  await createContact(api, 'Bốn mươi', '0900000028', { birthDate: birthdayInDays(40) });

  assert.deepEqual((await api('GET', '/contacts/birthdays?days=5')).data, []);
  assert.deepEqual((await api('GET', '/contacts/birthdays?days=60')).data.map((item) => item.name), ['Mười', 'Bốn mươi']);
});

test('sinh nhật sắp tới: days sai -> 400', async () => {
  for (const days of ['0', '366', 'abc', '1.5', '-3']) {
    const result = await api('GET', `/contacts/birthdays?days=${days}`);
    assert.equal(result.status, 400, days);
    assert.equal(result.errors[0].field, 'days');
  }
});
