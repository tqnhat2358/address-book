// Hàm dùng chung cho trang danh bạ và trang chi tiết: sinh nhật, loại lịch sử liên hệ

// Số ngày đến sinh nhật do server tính (GET /api/contacts/birthdays), ở đây chỉ hiển thị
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
