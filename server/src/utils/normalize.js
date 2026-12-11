// Quy ước chuẩn hóa DÙNG CHUNG cho cả nhóm (API thêm/sửa và nhập Excel phải gọi cùng hàm này),
// nếu không unique index trên phones.normalized sẽ không bắt được số trùng.

// "Nguyễn Văn  Đức" -> "nguyen van duc"
export function toNameSearch(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// "+84 901.234-567" -> "0901234567"
export function normalizePhone(value) {
  let phone = String(value).trim().replace(/[\s.\-()]/g, '');
  if (phone.startsWith('+84')) phone = `0${phone.slice(3)}`;
  return phone;
}

export function normalizeEmail(value) {
  return String(value).trim().toLowerCase();
}
