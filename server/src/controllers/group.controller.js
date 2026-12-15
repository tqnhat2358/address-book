import { Contact } from '../models/Contact.js';
import { Group, GROUP_NAME_MAX_LENGTH } from '../models/Group.js';
import { AppError } from '../utils/AppError.js';
import { toNameSearch } from '../utils/normalize.js';

// Kiểm tra tên nhóm (dùng cho cả thêm và sửa): bắt buộc, tối đa 50 ký tự, không trùng (so theo nameSearch)
async function parseGroupName(body, excludeId) {
  const name = typeof body?.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  const fail = (status, code, message) => {
    throw new AppError(status, code, status === 409 ? message : 'Dữ liệu không hợp lệ', [{ field: 'name', message }]);
  };
  if (!name) fail(400, 'VALIDATION_ERROR', 'Tên nhóm không được để trống');
  if (name.length > GROUP_NAME_MAX_LENGTH) {
    fail(400, 'VALIDATION_ERROR', `Tên nhóm tối đa ${GROUP_NAME_MAX_LENGTH} ký tự`);
  }
  // File Excel ngăn cách các nhóm bằng ';' -> tên có ';' thì xuất xong không nhập lại được
  if (name.includes(';')) fail(400, 'VALIDATION_ERROR', 'Tên nhóm không được chứa dấu ;');

  // "Gia đình" và "gia dinh" coi là trùng
  const nameSearch = toNameSearch(name);
  const duplicateFilter = excludeId ? { nameSearch, _id: { $ne: excludeId } } : { nameSearch };
  if (await Group.exists(duplicateFilter)) fail(409, 'GROUP_DUPLICATE', 'Tên nhóm đã tồn tại');

  return { name, nameSearch };
}

// GET /api/groups -> danh sách nhóm A-Z, kèm contactCount = số liên lạc đang dùng (không tính thùng rác)
export async function listGroups(req, res) {
  const [groups, counts] = await Promise.all([
    Group.find().sort({ nameSearch: 1 }).lean(),
    Contact.aggregate([
      { $match: { deletedAt: null } },
      { $unwind: '$groupIds' },
      { $group: { _id: '$groupIds', count: { $sum: 1 } } },
    ]),
  ]);
  const countById = new Map(counts.map((item) => [String(item._id), item.count]));
  res.json({
    success: true,
    data: groups.map((group) => ({ ...group, contactCount: countById.get(String(group._id)) || 0 })),
  });
}

// POST /api/groups  body: { name }
export async function createGroup(req, res) {
  const data = await parseGroupName(req.body);
  const group = await Group.create(data);
  res.status(201).json({ success: true, data: group });
}

// PUT /api/groups/:id  body: { name }
export async function updateGroup(req, res) {
  // Kiểm tra nhóm có tồn tại trước, không thì nhóm đã xóa có thể bị báo trùng tên (409) thay vì 404
  const group = await Group.findById(req.params.id);
  if (!group) throw new AppError(404, 'GROUP_NOT_FOUND', 'Không tìm thấy nhóm');

  group.set(await parseGroupName(req.body, group._id));
  await group.save();
  res.json({ success: true, data: group });
}

// DELETE /api/groups/:id -> gỡ nhóm khỏi mọi liên lạc (kể cả ở thùng rác), liên lạc vẫn giữ nguyên, rồi xóa nhóm
export async function deleteGroup(req, res) {
  const group = await Group.findById(req.params.id);
  if (!group) throw new AppError(404, 'GROUP_NOT_FOUND', 'Không tìm thấy nhóm');

  // Xóa nhóm TRƯỚC rồi mới gỡ khỏi liên lạc: nhóm mất rồi thì lần lưu liên lạc sau đó bị parseGroupIds chặn.
  // Làm ngược lại thì một lần lưu chen vào giữa dễ ghi lại id nhóm sau khi đã gỡ, để lại id "mồ côi" trên liên lạc.
  // Không có transaction nên vẫn còn khe rất hẹp; form sửa liên lạc tự bỏ id nhóm không còn tồn tại.
  await group.deleteOne();
  const { modifiedCount } = await Contact.updateMany(
    { groupIds: group._id },
    { $pull: { groupIds: group._id } },
  );
  res.json({ success: true, data: { _id: group._id, removedFromContacts: modifiedCount } });
}
