import { Group } from '../models/Group.js';
import { AppError } from '../utils/AppError.js';
import { toNameSearch } from '../utils/normalize.js';

// GET /api/groups -> danh sách nhóm, sắp xếp A-Z
export async function listGroups(req, res) {
  const groups = await Group.find().sort({ nameSearch: 1 });
  res.json({ success: true, data: groups });
}

// POST /api/groups  body: { name }
export async function createGroup(req, res) {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().replace(/\s+/g, ' ') : '';
  if (!name) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [
      { field: 'name', message: 'Tên nhóm không được để trống' },
    ]);
  }

  // "Gia đình" và "gia dinh" coi là trùng (so theo nameSearch)
  const nameSearch = toNameSearch(name);
  if (await Group.exists({ nameSearch })) {
    throw new AppError(409, 'GROUP_DUPLICATE', 'Tên nhóm đã tồn tại', [
      { field: 'name', message: 'Tên nhóm đã tồn tại' },
    ]);
  }

  const group = await Group.create({ name, nameSearch });
  res.status(201).json({ success: true, data: group });
}
