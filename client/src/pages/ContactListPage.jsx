import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { http } from '../api/http.js';

function getPrimaryValue(items) {
  if (!items?.length) return '';
  return (items.find((item) => item.isPrimary) || items[0]).value;
}

export default function ContactListPage() {
  const [contacts, setContacts] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timeoutId = setTimeout(() => setSearchQuery(searchTerm.trim()), 300);
    return () => clearTimeout(timeoutId);
  }, [searchTerm]);

  useEffect(() => {
    let active = true;

    async function loadContacts() {
      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams();
        if (searchQuery) params.set('q', searchQuery);
        const queryString = params.toString();
        const data = await http(queryString ? `/contacts?${queryString}` : '/contacts');
        if (active) setContacts(data);
      } catch (requestError) {
        if (active) {
          setError(requestError?.message || 'Không thể tải danh sách liên lạc.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadContacts();
    return () => {
      active = false;
    };
  }, [reloadKey, searchQuery]);

  return (
    <main className="contact-list">
      <header className="contact-list__header">
        <div>
          <h1>Danh sách liên lạc</h1>
          {!loading && !error && <p>{contacts.length} liên lạc</p>}
        </div>
        <Link className="contact-list__add" to="/contacts/new">Thêm liên lạc</Link>
      </header>

      <div className="contact-list__search">
        <label htmlFor="contact-search">Tìm theo tên hoặc số điện thoại</label>
        <div className="contact-list__search-controls">
          <input
            id="contact-search"
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Nhập tên hoặc số điện thoại"
          />
          {searchTerm && (
            <button type="button" onClick={() => setSearchTerm('')}>
              Xóa tìm kiếm
            </button>
          )}
        </div>
      </div>

      {loading && <p role="status">Đang tải danh sách...</p>}

      {!loading && error && (
        <div className="contact-list__message contact-list__message--error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadKey((key) => key + 1)}>
            Thử lại
          </button>
        </div>
      )}

      {!loading && !error && contacts.length === 0 && (
        <p className="contact-list__message">
          {searchQuery ? 'Không tìm thấy liên lạc phù hợp.' : 'Chưa có liên lạc nào.'}
        </p>
      )}

      {!loading && !error && contacts.length > 0 && (
        <div className="contact-list__table-wrap">
          <table className="contact-list__table">
            <thead>
              <tr>
                <th scope="col">Tên</th>
                <th scope="col">Điện thoại</th>
                <th scope="col">Email</th>
                <th scope="col">Yêu thích</th>
              </tr>
            </thead>
            <tbody>
              {contacts.map((contact) => (
                <tr key={contact._id}>
                  <td>
                    <Link to={`/contacts/${contact._id}`}>{contact.name}</Link>
                  </td>
                  <td>{getPrimaryValue(contact.phones) || '—'}</td>
                  <td>{getPrimaryValue(contact.emails) || '—'}</td>
                  <td>{contact.isFavorite ? 'Có' : 'Không'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
