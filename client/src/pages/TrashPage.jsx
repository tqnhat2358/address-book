<<<<<<< Updated upstream
// Giao diện thùng rác: CHƯA PHÂN CÔNG (backend do người 1).
export default function TrashPage() {
  return <h2>Thùng rác</h2>;
=======
// Người 1: giao diện thùng rác (xem có phân trang, khôi phục, xóa vĩnh viễn, thao tác hàng loạt, dọn sạch).
// API: GET /contacts/trash?page=&limit=, PATCH /contacts/:id/restore, DELETE /contacts/:id/permanent,
//      POST /contacts/trash/restore, POST /contacts/trash/delete, DELETE /contacts/trash
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { http } from '../api/http.js';
import './TrashPage.css';

const PAGE_SIZE = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

function getPrimaryValue(items) {
  if (!items?.length) return '';
  return (items.find((item) => item.isPrimary) || items[0]).value;
}

function formatDateTime(value) {
  return new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
}

// Số ngày còn lại trước khi bị tự xóa (làm tròn lên)
function daysLeft(purgeAt) {
  return Math.ceil((new Date(purgeAt).getTime() - Date.now()) / DAY_MS);
}

export default function TrashPage() {
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [retentionDays, setRetentionDays] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { type: 'success' | 'error', text, restoredId? }

  useEffect(() => {
    let active = true;

    async function loadTrash() {
      setLoading(true);
      setError('');
      try {
        const data = await http(`/contacts/trash?page=${page}&limit=${PAGE_SIZE}`);
        if (!active) return;
        // Trang hiện tại không còn (vd vừa xóa hết liên lạc ở trang cuối) -> lùi về trang cuối
        if (data.items.length === 0 && page > data.pagination.totalPages) {
          setPage(data.pagination.totalPages);
          return;
        }
        setItems(data.items);
        setPagination(data.pagination);
        setRetentionDays(data.retentionDays);
      } catch (requestError) {
        if (active) setError(requestError?.message || 'Không thể tải thùng rác.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadTrash();
    return () => {
      active = false;
    };
  }, [page, reloadKey]);

  function goToPage(nextPage) {
    setSelectedIds(new Set());
    setPage(nextPage);
  }

  // Chạy một thao tác, hiện kết quả, bỏ chọn và tải lại trang hiện tại
  async function runAction(request, describeSuccess) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await request();
      setMessage({ type: 'success', ...describeSuccess(result) });
    } catch (requestError) {
      setMessage({ type: 'error', text: requestError?.message || 'Lỗi không xác định' });
    } finally {
      setSelectedIds(new Set());
      setReloadKey((key) => key + 1);
      setBusy(false);
    }
  }

  function restoreOne(contact) {
    runAction(
      () => http(`/contacts/${contact._id}/restore`, { method: 'PATCH' }),
      () => ({ text: `Đã khôi phục "${contact.name}".`, restoredId: contact._id }),
    );
  }

  function deleteOne(contact) {
    const confirmed = window.confirm(
      `Xóa vĩnh viễn "${contact.name}"?\nToàn bộ lịch sử liên hệ của liên lạc này cũng bị xóa và không thể khôi phục.`,
    );
    if (!confirmed) return;
    runAction(
      () => http(`/contacts/${contact._id}/permanent`, { method: 'DELETE' }),
      () => ({ text: `Đã xóa vĩnh viễn "${contact.name}".` }),
    );
  }

  // Một số liên lạc có thể đã bị khôi phục/xóa ở tab khác -> báo số bị bỏ qua
  function skippedText(requested, done) {
    return done < requested ? ` ${requested - done} liên lạc không còn trong thùng rác nên được bỏ qua.` : '';
  }

  function restoreSelected() {
    const ids = [...selectedIds];
    runAction(
      () => http('/contacts/trash/restore', { method: 'POST', body: { ids } }),
      (result) => ({ text: `Đã khôi phục ${result.count} liên lạc.${skippedText(ids.length, result.count)}` }),
    );
  }

  function deleteSelected() {
    const ids = [...selectedIds];
    const confirmed = window.confirm(
      `Xóa vĩnh viễn ${ids.length} liên lạc đã chọn?\nLịch sử liên hệ của chúng cũng bị xóa và không thể khôi phục.`,
    );
    if (!confirmed) return;
    runAction(
      () => http('/contacts/trash/delete', { method: 'POST', body: { ids } }),
      (result) => ({ text: `Đã xóa vĩnh viễn ${result.count} liên lạc.${skippedText(ids.length, result.count)}` }),
    );
  }

  function emptyTrash() {
    const confirmed = window.confirm(
      `Dọn sạch thùng rác (${pagination.total} liên lạc)?\nTất cả sẽ bị xóa vĩnh viễn cùng lịch sử liên hệ và không thể khôi phục.`,
    );
    if (!confirmed) return;
    runAction(
      () => http('/contacts/trash', { method: 'DELETE' }),
      (result) => ({ text: `Đã dọn sạch thùng rác (${result.count} liên lạc).` }),
    );
  }

  function toggleOne(id, checked) {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  const allSelected = items.length > 0 && items.every((contact) => selectedIds.has(contact._id));
  const total = pagination?.total ?? 0;

  return (
    <main className="trash">
      <header className="trash__header">
        <div>
          <h1>Thùng rác</h1>
          {pagination && <p>{total} liên lạc</p>}
        </div>
        <button type="button" className="trash__delete" disabled={busy || total === 0} onClick={emptyTrash}>
          Dọn sạch thùng rác
        </button>
      </header>
      <p className="trash__hint">
        {retentionDays && `Liên lạc nằm trong thùng rác quá ${retentionDays} ngày sẽ tự bị xóa vĩnh viễn, kèm lịch sử liên hệ. `}
        Số điện thoại của liên lạc trong thùng rác vẫn được giữ, nên không thể dùng cho liên lạc khác
        cho đến khi xóa vĩnh viễn.
      </p>

      {message && (
        <p className={`trash__message trash__message--${message.type}`} role={message.type === 'error' ? 'alert' : 'status'}>
          {message.text}
          {message.restoredId && (
            <>
              {' '}
              <Link to={`/contacts/${message.restoredId}`}>Xem liên lạc</Link>
            </>
          )}
        </p>
      )}

      {selectedIds.size > 0 && (
        <section className="trash__bulk" aria-label="Thao tác với liên lạc đã chọn">
          <span>Đã chọn {selectedIds.size} liên lạc</span>
          <button type="button" disabled={busy} onClick={restoreSelected}>Khôi phục</button>
          <button type="button" className="trash__delete" disabled={busy} onClick={deleteSelected}>
            Xóa vĩnh viễn
          </button>
          <button type="button" disabled={busy} onClick={() => setSelectedIds(new Set())}>Bỏ chọn</button>
        </section>
      )}

      {busy && <p role="status">Đang xử lý...</p>}
      {loading && !pagination && <p role="status">Đang tải thùng rác...</p>}

      {!loading && error && (
        <div className="trash__message trash__message--error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadKey((key) => key + 1)}>Thử lại</button>
        </div>
      )}

      {!error && pagination && total === 0 && <p className="trash__empty">Thùng rác trống.</p>}

      {!error && items.length > 0 && (
        <>
          <div className="trash__table-wrap">
            <table className="trash__table">
              <thead>
                <tr>
                  <th scope="col">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả liên lạc trong trang"
                      checked={allSelected}
                      disabled={busy}
                      onChange={(event) => setSelectedIds(
                        event.target.checked ? new Set(items.map((contact) => contact._id)) : new Set(),
                      )}
                    />
                  </th>
                  <th scope="col">Tên</th>
                  <th scope="col">Điện thoại</th>
                  <th scope="col">Email</th>
                  <th scope="col">Ngày xóa</th>
                  <th scope="col">Tự xóa sau</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map((contact) => {
                  const left = daysLeft(contact.purgeAt);
                  return (
                    <tr key={contact._id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Chọn ${contact.name}`}
                          checked={selectedIds.has(contact._id)}
                          disabled={busy}
                          onChange={(event) => toggleOne(contact._id, event.target.checked)}
                        />
                      </td>
                      <td><Link to={`/contacts/${contact._id}`}>{contact.name}</Link></td>
                      <td>{getPrimaryValue(contact.phones) || '—'}</td>
                      <td>{getPrimaryValue(contact.emails) || '—'}</td>
                      <td>{formatDateTime(contact.deletedAt)}</td>
                      <td
                        className={left <= 3 ? 'trash__expiring' : undefined}
                        title={`Tự xóa lúc ${formatDateTime(contact.purgeAt)}`}
                      >
                        {left > 0 ? `${left} ngày` : 'Sắp xóa'}
                      </td>
                      <td className="trash__actions">
                        <button type="button" disabled={busy} onClick={() => restoreOne(contact)}>Khôi phục</button>
                        <button type="button" className="trash__delete" disabled={busy} onClick={() => deleteOne(contact)}>
                          Xóa vĩnh viễn
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 && (
            <nav className="trash__pagination" aria-label="Phân trang thùng rác">
              <button type="button" disabled={busy || loading || page <= 1} onClick={() => goToPage(page - 1)}>
                ← Trước
              </button>
              <span>Trang {pagination.page} / {pagination.totalPages}</span>
              <button
                type="button"
                disabled={busy || loading || page >= pagination.totalPages}
                onClick={() => goToPage(page + 1)}
              >
                Sau →
              </button>
            </nav>
          )}
        </>
      )}
    </main>
  );
>>>>>>> Stashed changes
}
