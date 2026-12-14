import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { http } from '../api/http.js';

function daysUntilBirthday(birthDate) {
  if (!birthDate) return null;
  const [, month, day] = birthDate.split('-').map(Number);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()); 

  let next = new Date(now.getFullYear(), month - 1, day);
  if (next < today) next = new Date(now.getFullYear() + 1, month - 1, day);

  return Math.round((next - today) / (24 * 60 * 60 * 1000));
}

function isSoon(days) {
  return days !== null && days <= 30;
}

function birthdayText(days) {
  return days === 0 ? 'Sinh nhật hôm nay' : `Còn ${days} ngày đến sinh nhật`;
}

const HISTORY_TYPES = { call: 'Gọi điện', meeting: 'Gặp mặt', message: 'Nhắn tin' };
const EMPTY_HISTORY = { occurredAt: '', type: 'call', note: '' };

function ContactHistory({ id }) {
  const [items, setItems] = useState(null); 
  const [noBackend, setNoBackend] = useState(false);
  const [form, setForm] = useState(EMPTY_HISTORY);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0); 

  useEffect(() => {
    let active = true;

    async function loadHistory() {
      try {
        const data = await http(`/contacts/${id}/history`);
        if (active) setItems(data);
      } catch (requestError) {
        if (!active) return;
        if (requestError.status === 404) setNoBackend(true); 
        else setError(requestError.message);
      }
    }

    loadHistory();
    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  function setField(field, value) {
    setForm({ ...form, [field]: value });
  }

  async function handleAdd(event) {
    event.preventDefault();
    if (!form.occurredAt || !form.note.trim()) {
      setError('Vui lòng nhập ngày giờ và ghi chú');
      return;
    }

    setError('');
    setSaving(true);
    try {
      await http(`/contacts/${id}/history`, {
        method: 'POST',
        body: {
          occurredAt: new Date(form.occurredAt).toISOString(), // đổi giờ máy sang giờ chuẩn
          type: form.type,
          note: form.note.trim(),
        },
      });
      setForm(EMPTY_HISTORY);
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setError(requestError.errors?.[0]?.message || requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(historyId) {
    if (!window.confirm('Xóa mục lịch sử này?')) return;

    setError('');
    try {
      await http(`/history/${historyId}`, { method: 'DELETE' });
      setReloadKey((key) => key + 1);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <section className="contact-detail__history">
      <h2>Lịch sử liên hệ</h2>

      {noBackend ? (
        <p>Chức năng lịch sử đang chờ backend</p>
      ) : (
        <>
          {error && <p className="contact-detail__alert" role="alert">{error}</p>}
          {!items && !error && <p role="status">Đang tải...</p>}
          {items?.length === 0 && <p>Chưa có lịch sử liên hệ.</p>}
          {items?.length > 0 && (
            <ul className="contact-detail__history-list">
              {items.map((item) => (
                <li key={item._id}>
                  <div>
                    <strong>{HISTORY_TYPES[item.type]}</strong>
                    {' - '}{new Date(item.occurredAt).toLocaleString('vi-VN')}
                    <div className="contact-detail__note">{item.note}</div>
                  </div>
                  <button type="button" onClick={() => handleDelete(item._id)}>Xóa</button>
                </li>
              ))}
            </ul>
          )}

          <form className="contact-detail__history-form" onSubmit={handleAdd}>
            <label>
              Ngày giờ
              <input
                type="datetime-local"
                value={form.occurredAt}
                onChange={(event) => setField('occurredAt', event.target.value)}
              />
            </label>
            <label>
              Hình thức
              <select value={form.type} onChange={(event) => setField('type', event.target.value)}>
                {Object.entries(HISTORY_TYPES).map(([value, text]) => (
                  <option key={value} value={value}>{text}</option>
                ))}
              </select>
            </label>
            <label className="contact-detail__history-note">
              Ghi chú *
              <textarea rows="2" value={form.note} onChange={(event) => setField('note', event.target.value)} />
            </label>
            <button type="submit" disabled={saving}>{saving ? 'Đang thêm...' : 'Thêm lịch sử'}</button>
          </form>
        </>
      )}
    </section>
  );
}

export default function ContactDetailPage() {
  const { id } = useParams();
  return <ContactDetail key={id} id={id} />;
}

function ContactDetail({ id }) {
  const [contact, setContact] = useState(null);
  const [groups, setGroups] = useState([]);
  const [error, setError] = useState('');
  const [upcoming, setUpcoming] = useState(null); 
  const [upcomingError, setUpcomingError] = useState('');
  const [upcomingReloadKey, setUpcomingReloadKey] = useState(0);
  const [trashBusy, setTrashBusy] = useState(false);
  const [trashMessage, setTrashMessage] = useState(null); // { type: 'success' | 'error', text }

  // Chuyển vào thùng rác (DELETE) hoặc khôi phục (PATCH restore), rồi cập nhật deletedAt tại chỗ
  async function changeTrashState(toTrash) {
    if (toTrash && !window.confirm(`Chuyển "${contact.name}" vào thùng rác?`)) return;

    setTrashBusy(true);
    setTrashMessage(null);
    try {
      const updated = toTrash
        ? await http(`/contacts/${id}`, { method: 'DELETE' })
        : await http(`/contacts/${id}/restore`, { method: 'PATCH' });
      setContact(updated);
      setUpcomingReloadKey((key) => key + 1); // danh sách sinh nhật chỉ gồm liên lạc đang dùng -> tải lại
      setTrashMessage({ type: 'success', text: toTrash ? 'Đã chuyển vào thùng rác.' : 'Đã khôi phục liên lạc.' });
    } catch (requestError) {
      setTrashMessage({ type: 'error', text: requestError.message });
    } finally {
      setTrashBusy(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const [contactData, groupList] = await Promise.all([
          http(`/contacts/${id}`),
          http('/groups'),
        ]);
        if (!active) return;
        setContact(contactData);
        setGroups(groupList);
      } catch (requestError) {
        if (active) setError(requestError.message);
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    let active = true;

    async function loadUpcoming() {
      try {
        const contacts = await http('/contacts');
        if (!active) return;
        setUpcomingError('');
        setUpcoming(
          contacts
            .map((item) => ({ ...item, days: daysUntilBirthday(item.birthDate) }))
            .filter((item) => isSoon(item.days))
            .sort((first, second) => first.days - second.days),
        );
      } catch (requestError) {
        if (active) setUpcomingError(requestError.message);
      }
    }

    loadUpcoming();
    return () => {
      active = false;
    };
  }, [upcomingReloadKey]);

  if (error) {
    return (
      <main className="contact-detail">
        <p className="contact-detail__alert" role="alert">{error}</p>
        <Link to="/">Về danh bạ</Link>
      </main>
    );
  }
  if (!contact) return <p role="status">Đang tải...</p>;

  const inTrash = Boolean(contact.deletedAt);
  const group = groups.find((item) => item._id === contact.groupId);
  const days = daysUntilBirthday(contact.birthDate);
  const birthDate = contact.birthDate?.split('-').reverse().join('/');

  return (
    <main className="contact-detail">
      {inTrash && (
        <p className="contact-detail__alert" role="alert">
          Liên lạc này đang ở thùng rác. <Link to="/trash">Mở thùng rác</Link>
        </p>
      )}
      {trashMessage && (
        <p
          className={trashMessage.type === 'error' ? 'contact-detail__alert' : 'contact-detail__success'}
          role={trashMessage.type === 'error' ? 'alert' : 'status'}
        >
          {trashMessage.text}
        </p>
      )}

      <header className="contact-detail__header">
        <h1>{contact.name}</h1>
        <div className="contact-detail__actions">
          {inTrash ? (
            <button type="button" disabled={trashBusy} onClick={() => changeTrashState(false)}>
              {trashBusy ? 'Đang xử lý...' : 'Khôi phục'}
            </button>
          ) : (
            <>
              <Link className="contact-detail__edit" to={`/contacts/${id}/edit`}>Sửa</Link>
              <button
                type="button"
                className="contact-detail__delete"
                disabled={trashBusy}
                onClick={() => changeTrashState(true)}
              >
                {trashBusy ? 'Đang xử lý...' : 'Chuyển vào thùng rác'}
              </button>
            </>
          )}
        </div>
      </header>
      {isSoon(days) && <p className="contact-detail__birthday">🎂 {birthdayText(days)}</p>}

      <dl className="contact-detail__info">
        <dt>Số điện thoại</dt>
        <dd>
          {contact.phones.map((phone) => (
            <div key={phone.value}>
              <a href={`tel:${phone.normalized}`}>{phone.value}</a>
              {phone.label && ` (${phone.label})`}
              {phone.isPrimary && <span className="contact-detail__primary">Chính</span>}
            </div>
          ))}
        </dd>

        <dt>Email</dt>
        <dd>
          {contact.emails.length === 0 && '—'}
          {contact.emails.map((email) => (
            <div key={email.value}>
              <a href={`mailto:${email.value}`}>{email.value}</a>
              {email.label && ` (${email.label})`}
              {email.isPrimary && <span className="contact-detail__primary">Chính</span>}
            </div>
          ))}
        </dd>

        <dt>Địa chỉ</dt>
        <dd>{contact.address || '—'}</dd>

        <dt>Ngày sinh</dt>
        <dd>{birthDate || '—'}</dd>

        <dt>Nhóm</dt>
        <dd>{group?.name || 'Không nhóm'}</dd>

        <dt>Yêu thích</dt>
        <dd>{contact.isFavorite ? '★ Có' : 'Không'}</dd>

        <dt>Ghi chú</dt>
        <dd className="contact-detail__note">{contact.note || '—'}</dd>
      </dl>

      <ContactHistory id={id} />

      <section className="contact-detail__upcoming">
        <h2>Sinh nhật sắp tới</h2>
        {upcomingError && <p role="alert">{upcomingError}</p>}
        {!upcomingError && !upcoming && <p role="status">Đang tải...</p>}
        {upcoming?.length === 0 && <p>Không có sinh nhật nào trong 30 ngày tới.</p>}
        {upcoming?.length > 0 && (
          <ul>
            {upcoming.map((item) => (
              <li key={item._id}>
                <Link to={`/contacts/${item._id}`}>{item.name}</Link>
                {' - '}{birthdayText(item.days)}
              </li>
            ))}
          </ul>
        )}
      </section>

      <Link to="/">← Về danh bạ</Link>
    </main>
  );
}
