import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { http } from '../api/http.js';
import {
  HISTORY_ICONS, HISTORY_TYPES, birthdayDayMonth,
} from '../utils/contactInfo.js';

const EMPTY_HISTORY = { occurredAt: '', type: 'call', note: '' };

function ContactHistory({ id }) {
  const [items, setItems] = useState(null); 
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
        if (active) setError(requestError.message);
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
    // Lịch sử là việc đã xảy ra nên không nhận thời gian ở tương lai
    if (new Date(form.occurredAt) > new Date()) {
      setError('Thời gian liên hệ không được ở tương lai');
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
    <section className="card contact-detail__history">
      <h2>🕘 Lịch sử liên hệ</h2>

      {error && <p className="contact-detail__alert" role="alert">{error}</p>}
      {!items && !error && <p role="status">Đang tải...</p>}
      {items?.length === 0 && <p>Chưa có lịch sử liên hệ.</p>}
      {items?.length > 0 && (
        <ul className="contact-detail__history-list">
          {items.map((item) => (
            <li key={item._id}>
              <span className="contact-detail__history-icon" aria-hidden="true">{HISTORY_ICONS[item.type]}</span>
              <div className="contact-detail__history-body">
                <div>
                  <strong>{HISTORY_TYPES[item.type]}</strong>
                  <time className="text-muted" dateTime={item.occurredAt}>
                    {' · '}{new Date(item.occurredAt).toLocaleString('vi-VN')}
                  </time>
                </div>
                <div className="contact-detail__note">{item.note}</div>
              </div>
              <button type="button" className="btn-link btn-link--danger" onClick={() => handleDelete(item._id)}>Xóa</button>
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
        <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Đang thêm...' : 'Thêm lịch sử'}</button>
      </form>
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
  const [days, setDays] = useState(null); // số ngày đến sinh nhật, chỉ có khi còn 0-30 ngày
  const [birthdayReloadKey, setBirthdayReloadKey] = useState(0);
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
      setBirthdayReloadKey((key) => key + 1); // server chỉ tính liên lạc đang dùng -> hỏi lại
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

    async function loadBirthday() {
      try {
        const upcoming = await http('/contacts/birthdays?days=30');
        const found = upcoming.find((item) => item._id === id);
        if (active) setDays(found ? found.daysUntil : null);
      } catch {
      }
    }

    loadBirthday();
    return () => {
      active = false;
    };
  }, [id, birthdayReloadKey]);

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
  const contactGroups = groups.filter((item) => contact.groupIds?.includes(item._id));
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
      {!inTrash && days !== null && (
        <div className="contact-detail__birthday" role="status">
          <span className="contact-detail__birthday-icon" aria-hidden="true">🎂</span>
          <div>
            <strong>
              {days === 0 ? `Hôm nay là sinh nhật của ${contact.name}!` : `Sắp đến sinh nhật của ${contact.name}`}
            </strong>
            <div>
              Ngày {birthdayDayMonth(contact.birthDate)}
              {days > 0 && ` · còn ${days} ngày`} · nhớ gửi lời chúc nhé.
            </div>
          </div>
        </div>
      )}

      <dl className="card contact-detail__info">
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
        <dd>
          {contactGroups.length === 0 && 'Không nhóm'}
          <div className="badge-list">
            {contactGroups.map((item) => <span key={item._id} className="badge">{item.name}</span>)}
          </div>
        </dd>

        <dt>Yêu thích</dt>
        <dd>{contact.isFavorite ? '★ Có' : 'Không'}</dd>

        <dt>Ghi chú</dt>
        <dd className="contact-detail__note">{contact.note || '—'}</dd>
      </dl>

      <ContactHistory id={id} />

      <Link to="/">← Về danh bạ</Link>
    </main>
  );
}
