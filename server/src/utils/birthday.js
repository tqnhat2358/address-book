const DAY_MS = 24 * 60 * 60 * 1000;

// Số ngày từ hôm nay đến sinh nhật kế tiếp (0 = hôm nay), null nếu không có ngày sinh.
// birthDate dạng "YYYY-MM-DD". Tách bằng split, không dùng new Date("YYYY-MM-DD")
// vì chuỗi đó được hiểu là giờ UTC nên dễ lệch một ngày.
export function daysUntilBirthday(birthDate, now = new Date()) {
  if (!birthDate) return null;
  const [, month, day] = birthDate.split('-').map(Number);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()); // bỏ giờ phút

  // Sinh ngày 29/02: năm không nhuận tính là 28/02 (new Date(năm, 1, 29) sẽ tự nhảy sang 01/03)
  const birthdayIn = (year) => {
    const isLeap = new Date(year, 1, 29).getMonth() === 1;
    return new Date(year, month - 1, month === 2 && day === 29 && !isLeap ? 28 : day);
  };

  let next = birthdayIn(today.getFullYear());
  // Sinh nhật năm nay đã qua -> tính sang năm sau
  if (next < today) next = birthdayIn(today.getFullYear() + 1);

  return Math.round((next - today) / DAY_MS);
}
