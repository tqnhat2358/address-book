// Người 1: giao diện thùng rác (xem, khôi phục, xóa vĩnh viễn).
// API: GET /contacts/trash, PATCH /contacts/:id/restore, DELETE /contacts/:id/permanent
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { http } from '../api/http.js';
import './TrashPage.css';

function getPrimaryValue(items) {
  if (!items?.length) return '';
  return (items.find((item) => item.isPrimary) || items[0]).value;
}

function formatDeletedAt(value) {
  return new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
}

export default function TrashPage() {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState(null); // { type: 'success' | 'error', text, restoredId? }

  useEffect(() => {
    let active = true;

    async function loadTrash() {
      setLoading(true);
      setError('');
      try {
        const data = await http('/contacts/trash');
        if (active) setContacts(data);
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
  }, [reloadKey]);

  async function runAction(contact, request, successText, restoredId) {
    setBusyId(contact._id);
    setMessage(null);
    try {
      await request();
      // Bỏ khỏi danh sách ngay, không cần tải lại
      setContacts((previous) => previous.filter((item) => item._id !== contact._id));
      setMessage({ type: 'success', text: successText, restoredId });
    } catch (requestError) {
      setMessage({ type: 'error', text: `${contact.name}: ${requestError?.message || 'Lỗi không xác định'}` });
      // 404 = liên lạc đã bị khôi phục/xóa ở tab khác -> tải lại cho khớp
      if (requestError?.status === 404) setReloadKey((key) => key + 1);
    } finally {
      setBusyId(null);
    }
  }

  function restore(contact) {
    runAction(
      contact,
      () => http(`/contacts/${contact._id}/restore`, { method: 'PATCH' }),
      `Đã khôi phục "${contact.name}".`,
      contact._id,
    );
  }

  function deletePermanently(contact) {
    const confirmed = window.confirm(
      `Xóa vĩnh viễn "${contact.name}"?\nToàn bộ lịch sử liên hệ của liên lạc này cũng bị xóa và không thể khôi phục.`,
    );
    if (!confirmed) return;
    runAction(
      contact,
      () => http(`/contacts/${contact._id}/permanent`, { method: 'DELETE' }),
      `Đã xóa vĩnh viễn "${contact.name}".`,
    );
  }

  return (
    <main className="trash">
      <header className="trash__header">
        <h1>Thùng rác</h1>
        {!loading && !error && <p>{contacts.length} liên lạc</p>}
      </header>
      <p className="trash__hint">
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

      {loading && <p role="status">Đang tải thùng rác...</p>}

      {!loading && error && (
        <div className="trash__message trash__message--error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadKey((key) => key + 1)}>Thử lại</button>
        </div>
      )}

      {!loading && !error && contacts.length === 0 && (
        <p className="trash__empty">Thùng rác trống.</p>
      )}

      {!loading && !error && contacts.length > 0 && (
        <div className="trash__table-wrap">
          <table className="trash__table">
            <thead>
              <tr>
                <th scope="col">Tên</th>
                <th scope="col">Điện thoại</th>
                <th scope="col">Email</th>
                <th scope="col">Ngày xóa</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {contacts.map((contact) => {
                const busy = busyId === contact._id;
                return (
                  <tr key={contact._id}>
                    <td>{contact.name}</td>
                    <td>{getPrimaryValue(contact.phones) || '—'}</td>
                    <td>{getPrimaryValue(contact.emails) || '—'}</td>
                    <td>{formatDeletedAt(contact.deletedAt)}</td>
                    <td className="trash__actions">
                      <button type="button" disabled={busyId !== null} onClick={() => restore(contact)}>
                        {busy ? 'Đang xử lý...' : 'Khôi phục'}
                      </button>
                      <button
                        type="button"
                        className="trash__delete"
                        disabled={busyId !== null}
                        onClick={() => deletePermanently(contact)}
                      >
                        Xóa vĩnh viễn
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
