// Popup quản lý nhóm ở trang danh bạ: tạo, đổi tên, xóa nhóm.
// Xóa nhóm: server gỡ nhóm khỏi mọi liên lạc (liên lạc vẫn giữ nguyên).
import { useEffect, useRef, useState } from 'react';
import { http } from '../api/http.js';

const NAME_MAX_LENGTH = 50; // khớp với server

// Kiểm tra nhanh ở trình duyệt; server vẫn kiểm tra lại (kể cả trùng tên)
function validateName(name) {
  if (!name) return 'Tên nhóm không được để trống';
  if (name.length > NAME_MAX_LENGTH) return `Tên nhóm tối đa ${NAME_MAX_LENGTH} ký tự`;
  return '';
}

const cleanName = (text) => text.trim().replace(/\s+/g, ' ');
const errorText = (error, fallback) => error?.errors?.[0]?.message || error?.message || fallback;

export default function GroupManagerDialog({ open, groups, loading, onClose, onChanged }) {
  const dialogRef = useRef(null);
  const [newName, setNewName] = useState('');
  const [newError, setNewError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null); // { type: 'success' | 'error', text }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog.open) {
      setNewName('');
      setNewError('');
      setEditingId(null);
      setStatus(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  async function run(request, successText, change) {
    setBusy(true);
    setStatus(null);
    try {
      await request();
      setStatus({ type: 'success', text: successText });
      onChanged(change);
      return true;
    } catch (error) {
      return error;
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(event) {
    event.preventDefault();
    const name = cleanName(newName);
    const message = validateName(name);
    if (message) {
      setNewError(message);
      return;
    }
    const result = await run(
      () => http('/groups', { method: 'POST', body: { name } }),
      `Đã tạo nhóm "${name}".`,
      { type: 'create' },
    );
    if (result === true) setNewName('');
    else setNewError(errorText(result, 'Không thể tạo nhóm.'));
  }

  function startEdit(group) {
    setEditingId(group._id);
    setEditName(group.name);
    setEditError('');
  }

  async function handleRename(event, group) {
    event.preventDefault();
    const name = cleanName(editName);
    const message = validateName(name);
    if (message) {
      setEditError(message);
      return;
    }
    if (name === group.name) {
      setEditingId(null);
      return;
    }
    const result = await run(
      () => http(`/groups/${group._id}`, { method: 'PUT', body: { name } }),
      `Đã đổi tên "${group.name}" thành "${name}".`,
      { type: 'rename' },
    );
    if (result === true) setEditingId(null);
    else setEditError(errorText(result, 'Không thể đổi tên nhóm.'));
  }

  async function handleDelete(group) {
    const affected = group.contactCount > 0
      ? `\n${group.contactCount} liên lạc đang thuộc nhóm này sẽ được gỡ khỏi nhóm (liên lạc vẫn giữ nguyên).`
      : '';
    if (!window.confirm(`Xóa nhóm "${group.name}"?${affected}`)) return;

    const result = await run(
      () => http(`/groups/${group._id}`, { method: 'DELETE' }),
      `Đã xóa nhóm "${group.name}".`,
      { type: 'delete', groupId: group._id },
    );
    if (result !== true) setStatus({ type: 'error', text: errorText(result, 'Không thể xóa nhóm.') });
  }

  return (
    <dialog ref={dialogRef} className="dialog dialog--wide" aria-labelledby="group-manager-title" onClose={onClose}>
      <div className="dialog__header">
        <h2 id="group-manager-title">Quản lý nhóm</h2>
        <button type="button" className="btn-link" aria-label="Đóng" onClick={onClose}>✕</button>
      </div>

      <form className="group-manager__create" onSubmit={handleCreate}>
        <input
          aria-label="Tên nhóm mới"
          value={newName}
          onChange={(event) => {
            setNewName(event.target.value);
            setNewError('');
          }}
          placeholder="Tên nhóm mới, ví dụ: Gia đình"
        />
        <button type="submit" className="btn-primary" disabled={busy}>＋ Thêm</button>
      </form>
      {newError && <p className="text-error group-manager__error" role="alert">{newError}</p>}

      {status && (
        <p className={status.type === 'error' ? 'text-error' : 'group-manager__success'} role="status">{status.text}</p>
      )}

      {loading && groups.length === 0 && <p className="text-muted">Đang tải...</p>}
      {!loading && groups.length === 0 && <p className="text-muted">Chưa có nhóm nào.</p>}
      {groups.length > 0 && (
        <ul className="group-manager__list">
          {groups.map((group) => (
            <li key={group._id}>
              {editingId === group._id ? (
                <form className="group-manager__edit" onSubmit={(event) => handleRename(event, group)}>
                  <input
                    aria-label={`Tên mới cho nhóm ${group.name}`}
                    value={editName}
                    autoFocus
                    onChange={(event) => {
                      setEditName(event.target.value);
                      setEditError('');
                    }}
                  />
                  <button type="submit" className="btn-primary" disabled={busy}>Lưu</button>
                  <button type="button" disabled={busy} onClick={() => setEditingId(null)}>Hủy</button>
                  {editError && <p className="text-error group-manager__error" role="alert">{editError}</p>}
                </form>
              ) : (
                <>
                  <span className="group-manager__name">{group.name}</span>
                  <span className="text-muted group-manager__count">{group.contactCount ?? 0} liên lạc</span>
                  <button type="button" className="btn-link" disabled={busy} onClick={() => startEdit(group)}>Sửa</button>
                  <button type="button" className="btn-link btn-link--danger" disabled={busy} onClick={() => handleDelete(group)}>
                    Xóa
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </dialog>
  );
}
