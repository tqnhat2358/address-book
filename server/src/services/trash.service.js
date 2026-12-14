// Xóa vĩnh viễn liên lạc trong thùng rác (kèm lịch sử liên hệ) và việc tự dọn sau 30 ngày.
import { Contact } from '../models/Contact.js';
import { ContactHistory } from '../models/ContactHistory.js';

export const TRASH_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const PURGE_INTERVAL_MS = 60 * 60 * 1000; // kiểm tra mỗi giờ

// Ngày liên lạc sẽ bị tự xóa
export function purgeDateOf(deletedAt) {
  return new Date(new Date(deletedAt).getTime() + TRASH_RETENTION_DAYS * DAY_MS);
}

// Xóa vĩnh viễn các liên lạc khớp filter VÀ đang ở thùng rác, rồi xóa lịch sử của chúng.
// Trả về danh sách _id đã xóa.
// MongoDB chạy đơn lẻ không có transaction, nên:
// - deleteMany luôn kèm điều kiện deletedAt != null (liên lạc vừa được khôi phục không bị xóa nhầm)
// - chỉ xóa lịch sử của liên lạc đã thật sự bị xóa
export async function purgeTrashed(filter) {
  const inTrash = { ...filter, deletedAt: filter.deletedAt ?? { $ne: null } };
  const ids = (await Contact.find(inTrash).select('_id').lean()).map((c) => c._id);
  if (ids.length === 0) return [];

  await Contact.deleteMany({ _id: { $in: ids }, deletedAt: { $ne: null } });
  const survivors = new Set(
    (await Contact.find({ _id: { $in: ids } }).select('_id').lean()).map((c) => String(c._id)),
  );
  const deletedIds = ids.filter((id) => !survivors.has(String(id)));
  if (deletedIds.length > 0) await ContactHistory.deleteMany({ contactId: { $in: deletedIds } });
  return deletedIds;
}

// Xóa liên lạc đã nằm trong thùng rác từ TRASH_RETENTION_DAYS ngày trở lên
export function purgeExpiredTrash(now = new Date()) {
  const cutoff = new Date(now.getTime() - TRASH_RETENTION_DAYS * DAY_MS);
  return purgeTrashed({ deletedAt: { $ne: null, $lte: cutoff } });
}

// Chạy ngay khi server khởi động, sau đó mỗi giờ một lần
export function startTrashPurgeJob() {
  const run = async () => {
    try {
      const deleted = await purgeExpiredTrash();
      if (deleted.length > 0) console.log(`Trash purge: deleted ${deleted.length} contact(s) older than ${TRASH_RETENTION_DAYS} days`);
    } catch (err) {
      console.error('Trash purge failed:', err.message);
    }
  };
  run();
  const timer = setInterval(run, PURGE_INTERVAL_MS);
  timer.unref(); // không giữ tiến trình sống chỉ vì job này
  return timer;
}
