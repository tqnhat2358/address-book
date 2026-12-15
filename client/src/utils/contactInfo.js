// Hàm dùng chung cho trang danh bạ và trang chi tiết: sinh nhật, loại lịch sử liên hệ

// Số ngày đến sinh nhật kế tiếp (0 = hôm nay), null nếu không có ngày sinh
export function daysUntilBirthday(birthDate) {
  if (!birthDate) return null;
  const [, month, day] = birthDate.split('-').map(Number);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // Sinh ngày 29/02: năm không nhuận tính là 28/02 (new Date(năm, 1, 29) sẽ tự nhảy sang 01/03)
  const birthdayIn = (year) => {
    const isLeap = new Date(year, 1, 29).getMonth() === 1;
    return new Date(year, month - 1, month === 2 && day === 29 && !isLeap ? 28 : day);
  };

  let next = birthdayIn(now.getFullYear());
  if (next < today) next = birthdayIn(now.getFullYear() + 1);

  return Math.round((next - today) / (24 * 60 * 60 * 1000));
}

export function isSoon(days) {
  return days !== null && days <= 30;
}

export function birthdayText(days) {
  return days === 0 ? 'Sinh nhật hôm nay' : `Còn ${days} ngày đến sinh nhật`;
}

// "1999-05-20" -> "20/05"
export function birthdayDayMonth(birthDate) {
  const [, month, day] = birthDate.split('-');
  return `${day}/${month}`;
}

export const HISTORY_TYPES = { call: 'Gọi điện', meeting: 'Gặp mặt', message: 'Nhắn tin' };
export const HISTORY_ICONS = { call: '📞', meeting: '🤝', message: '💬' };
