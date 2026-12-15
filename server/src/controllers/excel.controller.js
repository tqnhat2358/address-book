import ExcelJS from 'exceljs';
import { Contact } from '../models/Contact.js';
import { Group, MAX_GROUPS_PER_CONTACT } from '../models/Group.js';
import { AppError } from '../utils/AppError.js';
import { normalizeEmail, normalizePhone, toNameSearch } from '../utils/normalize.js';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const HEADERS = ['Tên*', 'Số điện thoại*', 'Email', 'Địa chỉ', 'Ngày sinh', 'Nhóm', 'Yêu thích', 'Ghi chú'];
const PHONE_REGEX = /^\+?\d{8,15}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
// Cột Yêu thích (không phân biệt hoa thường). Ô TRUE/FALSE của Excel đọc ra "true"/"false".
const FAVORITE_YES = new Set(['x', 'có', 'co', 'yes', 'y', '1', 'true']);
const FAVORITE_NO = new Set(['', 'không', 'khong', 'no', 'n', '0', 'false']);
const HEADER_FIELDS = new Map([
  ['tên*', 'name'],
  ['số điện thoại*', 'phones'],
  ['email', 'emails'],
  ['địa chỉ', 'address'],
  ['ngày sinh', 'birthDate'],
  ['nhóm', 'group'],
  ['yêu thích', 'favorite'],
  ['ghi chú', 'note'],
]);

function cellText(cell) {
  const value = cell?.value;
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if (value.text !== undefined) return String(value.text).trim();
    if (Array.isArray(value.richText)) return value.richText.map((part) => part.text).join('').trim();
    if (value.result !== undefined) return String(value.result).trim();
    return '';
  }
  return String(value).trim();
}

function validDate(value) {
  if (!DATE_REGEX.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function todayYmd() {
  const now = new Date();
  const pad = (number) => String(number).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function parseItems(text, { row, field, normalize, regex, formatMessage, errors }) {
  if (!text) return [];

  const items = [];
  const seen = new Set();
  let primaryCount = 0;
  for (const [index, rawItem] of text.split(';').entries()) {
    let value = rawItem.trim();
    if (!value) {
      errors.push({ row, field, message: `Mục ${index + 1} không được để trống` });
      continue;
    }

    const isPrimary = value.endsWith('*');
    if (isPrimary) {
      primaryCount += 1;
      value = value.slice(0, -1).trim();
    }

    let label = '';
    const labelMatch = value.match(/\s*\(([^()]*)\)\s*$/);
    if (labelMatch) {
      label = labelMatch[1].trim();
      value = value.slice(0, labelMatch.index).trim();
    }
    const normalized = normalize(value);
    if (!value || !regex.test(normalized)) {
      errors.push({ row, field, message: formatMessage });
      continue;
    }
    if (seen.has(normalized)) {
      errors.push({ row, field, message: 'Bị trùng trong cùng một liên lạc' });
      continue;
    }

    seen.add(normalized);
    items.push({ value, normalized, label, isPrimary });
  }

  if (primaryCount > 1) {
    errors.push({ row, field, message: 'Chỉ được đánh dấu một mục chính (*)' });
  } else if (primaryCount === 0 && items.length > 0) {
    items[0].isPrimary = true;
  }
  return items;
}

function hasData(row, headerMap) {
  return [...headerMap.keys()].some((index) => cellText(row.getCell(index)));
}

function formatItems(items = []) {
  return items.map(({ value, label, isPrimary }) => (
    `${value}${label ? ` (${label})` : ''}${isPrimary ? '*' : ''}`
  )).join('; ');
}

function rowToContact(row, rowNumber, headerMap, groups, seenFilePhones) {
  const errors = [];
  const read = (field) => {
    const index = [...headerMap.entries()].find(([, mappedField]) => mappedField === field)?.[0];
    return index === undefined ? '' : cellText(row.getCell(index));
  };
  const name = read('name').replace(/\s+/g, ' ').trim();
  if (!name) errors.push({ row: rowNumber, field: 'name', message: 'Thiếu tên liên lạc' });

  const phones = parseItems(read('phones'), {
    row: rowNumber,
    field: 'phones',
    normalize: normalizePhone,
    regex: PHONE_REGEX,
    formatMessage: 'Số điện thoại không hợp lệ',
    errors,
  });
  if (phones.length === 0 && !errors.some((error) => error.field === 'phones')) {
    errors.push({ row: rowNumber, field: 'phones', message: 'Cần ít nhất một số điện thoại' });
  }

  const emails = parseItems(read('emails'), {
    row: rowNumber,
    field: 'emails',
    normalize: normalizeEmail,
    regex: EMAIL_REGEX,
    formatMessage: 'Email không hợp lệ',
    errors,
  });

  const birthDate = read('birthDate');
  if (birthDate && !validDate(birthDate)) {
    errors.push({ row: rowNumber, field: 'birthDate', message: 'Ngày sinh phải có dạng YYYY-MM-DD hợp lệ' });
  } else if (birthDate && birthDate > todayYmd()) {
    errors.push({ row: rowNumber, field: 'birthDate', message: 'Ngày sinh không được ở tương lai' });
  }

  // Cột Nhóm: nhiều nhóm cách nhau bằng ; (tối đa MAX_GROUPS_PER_CONTACT), nhóm phải có sẵn
  const groupNames = read('group').split(';').map((text) => text.trim()).filter(Boolean);
  const groupIds = [];
  for (const groupName of groupNames) {
    const group = groups.get(toNameSearch(groupName));
    if (!group) {
      errors.push({ row: rowNumber, field: 'group', message: `Không tìm thấy nhóm "${groupName}"` });
    } else if (groupIds.some((id) => String(id) === String(group._id))) {
      errors.push({ row: rowNumber, field: 'group', message: `Nhóm "${groupName}" bị ghi lặp` });
    } else {
      groupIds.push(group._id);
    }
  }
  if (groupNames.length > MAX_GROUPS_PER_CONTACT) {
    errors.push({ row: rowNumber, field: 'group', message: `Tối đa ${MAX_GROUPS_PER_CONTACT} nhóm` });
  }

  const favoriteText = read('favorite').toLowerCase();
  if (!FAVORITE_YES.has(favoriteText) && !FAVORITE_NO.has(favoriteText)) {
    errors.push({
      row: rowNumber,
      field: 'favorite',
      message: 'Yêu thích chỉ nhận x/có/yes/1 (có) hoặc không/no/0/để trống (không)',
    });
  }

  for (const phone of phones) {
    if (seenFilePhones.has(phone.normalized)) {
      errors.push({ row: rowNumber, field: 'phones', message: `Số ${phone.value} bị trùng trong file` });
    } else {
      seenFilePhones.add(phone.normalized);
    }
  }

  return {
    data: {
      name,
      nameSearch: toNameSearch(name),
      phones,
      emails,
      address: read('address') || null,
      birthDate: birthDate || null,
      groupIds,
      isFavorite: FAVORITE_YES.has(favoriteText),
      note: read('note') || null,
    },
    errors,
  };
}

export async function exportContacts(req, res) {
  const [contacts, groups] = await Promise.all([
    Contact.find({ deletedAt: null }).sort({ nameSearch: 1 }).lean(),
    Group.find().select('name').lean(),
  ]);
  const groupNames = new Map(groups.map((group) => [String(group._id), group.name]));
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Danh bạ');
  sheet.addRow(HEADERS);
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = { from: 'A1', to: 'H1' };
  sheet.columns = [
    { width: 24 }, { width: 38 }, { width: 38 }, { width: 32 },
    { width: 14 }, { width: 20 }, { width: 12 }, { width: 36 },
  ];

  for (const contact of contacts) {
    sheet.addRow([
      contact.name,
      formatItems(contact.phones),
      formatItems(contact.emails),
      contact.address || '',
      contact.birthDate || '',
      (contact.groupIds || []).map((id) => groupNames.get(String(id))).filter(Boolean).join('; '),
      contact.isFavorite ? 'x' : '',
      contact.note || '',
    ]);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  res.setHeader('Content-Type', XLSX_MIME);
  res.setHeader('Content-Disposition', 'attachment; filename="contacts.xlsx"');
  res.send(Buffer.from(buffer));
}

export async function importContacts(req, res) {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new AppError(400, 'INVALID_EXCEL', 'Vui lòng chọn một file Excel .xlsx');
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(req.body);
  } catch {
    throw new AppError(400, 'INVALID_EXCEL', 'Không đọc được file Excel .xlsx');
  }

  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 1) {
    throw new AppError(400, 'INVALID_EXCEL', 'File Excel không có trang tính hoặc dòng tiêu đề');
  }

  const headerMap = new Map();
  const headerErrors = [];
  sheet.getRow(1).eachCell((cell, index) => {
    const key = cellText(cell).toLowerCase();
    const field = HEADER_FIELDS.get(key);
    if (!field) return;
    if ([...headerMap.values()].includes(field)) {
      headerErrors.push({ row: 1, field, message: 'Tiêu đề cột bị lặp' });
    } else {
      headerMap.set(index, field);
    }
  });
  for (const requiredField of ['name', 'phones']) {
    if (![...headerMap.values()].includes(requiredField)) {
      headerErrors.push({ row: 1, field: requiredField, message: 'Thiếu cột tiêu đề bắt buộc' });
    }
  }
  if (headerErrors.length) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_EXCEL_HEADERS',
      message: 'Dòng tiêu đề không hợp lệ',
      errors: headerErrors,
    });
  }

  const allGroups = await Group.find().select('_id nameSearch').lean();
  const groups = new Map(allGroups.map((group) => [group.nameSearch, group]));

  const seenFilePhones = new Set();
  const candidates = [];
  const errors = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    if (!hasData(row, headerMap)) continue;
    const parsed = rowToContact(row, rowNumber, headerMap, groups, seenFilePhones);
    errors.push(...parsed.errors);
    if (parsed.errors.length === 0) candidates.push({ row: rowNumber, data: parsed.data });
  }

  const candidatePhones = candidates.flatMap(({ data }) => data.phones.map((phone) => phone.normalized));
  const existingContacts = candidatePhones.length
    ? await Contact.find({ 'phones.normalized': { $in: candidatePhones } })
      .select('phones.normalized name deletedAt')
      .lean()
    : [];
  const existingPhones = new Map();
  for (const contact of existingContacts) {
    for (const phone of contact.phones) {
      existingPhones.set(phone.normalized, contact);
    }
  }

  const readyToCreate = [];
  for (const candidate of candidates) {
    const duplicate = candidate.data.phones.find((phone) => existingPhones.has(phone.normalized));
    if (duplicate) {
      const owner = existingPhones.get(duplicate.normalized);
      errors.push({
        row: candidate.row,
        field: 'phones',
        message: `Số ${duplicate.value} đã thuộc liên lạc "${owner.name}"${owner.deletedAt ? ' trong thùng rác' : ''}`,
      });
    } else {
      readyToCreate.push(candidate);
    }
  }

  let importedCount = 0;
  for (const candidate of readyToCreate) {
    try {
      await Contact.create(candidate.data);
      importedCount += 1;
    } catch (error) {
      if (error.code !== 11000 || error.keyPattern?.['phones.normalized'] === undefined) throw error;
      errors.push({
        row: candidate.row,
        field: 'phones',
        message: 'Số điện thoại vừa được thêm bởi một yêu cầu khác',
      });
    }
  }

  res.json({ success: true, data: { importedCount, errors } });
}
