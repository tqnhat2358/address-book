// Người 3: form thêm/sửa và kiểm tra dữ liệu nhập (dùng cho cả /contacts/new và /contacts/:id/edit).
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { http } from '../api/http.js';

const MAX_GROUPS = 3; // khớp với giới hạn ở server

const EMPTY_FORM = {
  name: '',
  phones: [{ value: '', label: '' }],
  emails: [],
  address: '',
  birthDate: '',
  groupIds: [],
  isFavorite: false,
  note: '',
};

// Ô ngày sinh hiển thị dd/mm/yyyy, server lưu YYYY-MM-DD
function ymdToDmy(ymd) {
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
}

// Trả về YYYY-MM-DD nếu là ngày có thật, ngược lại trả về null
function dmyToYmd(text) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [, d, m, y] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

function todayYmd() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export default function ContactFormPage() {
  const { id } = useParams();
  return <ContactForm key={id || 'new'} id={id} />;
}

function ContactForm({ id }) {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY_FORM);
  const [groups, setGroups] = useState([]);
  const [errors, setErrors] = useState({}); // lỗi theo từng ô: { field: message }
  const [message, setMessage] = useState(''); // lỗi chung ở đầu form
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [inTrash, setInTrash] = useState(false);
  const [saving, setSaving] = useState(false);
  const datePickerRef = useRef(null);

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const [groupList, contact] = await Promise.all([
          http('/groups'),
          id ? http(`/contacts/${id}`) : null,
        ]);
        if (!active) return;
        setGroups(groupList);
        if (contact) {
          setInTrash(Boolean(contact.deletedAt));
          setForm({
            name: contact.name,
            phones: contact.phones, // giữ nguyên cả isPrimary để không mất mục chính
            emails: contact.emails,
            address: contact.address || '',
            birthDate: contact.birthDate ? ymdToDmy(contact.birthDate) : '',
            // Bỏ id của nhóm đã bị xóa (nếu còn sót) để không bị tính vào giới hạn mà người dùng lại không thấy để bỏ chọn
            groupIds: (contact.groupIds || []).filter((groupId) => groupList.some((group) => group._id === groupId)),
            isFavorite: contact.isFavorite,
            note: contact.note || '',
          });
        }
      } catch (error) {
        if (active) setLoadError(error.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [id]);

  function setField(field, value) {
    setForm({ ...form, [field]: value });
  }

  function toggleGroup(groupId, checked) {
    setField('groupIds', checked ? [...form.groupIds, groupId] : form.groupIds.filter((item) => item !== groupId));
  }

  function setItem(list, index, key, value) {
    setField(list, form[list].map((item, i) => (i === index ? { ...item, [key]: value } : item)));
  }

  function addItem(list) {
    setField(list, [...form[list], { value: '', label: '' }]);
  }

  function removeItem(list, index) {
    setField(list, form[list].filter((item, i) => i !== index));
    setErrors({}); 
  }

  function validate() {
    const newErrors = {};
    if (!form.name.trim()) newErrors.name = 'Tên không được để trống';
    form.phones.forEach((phone, i) => {
      if (!phone.value.trim()) newErrors[`phones[${i}].value`] = 'Số điện thoại không được để trống';
    });
    if (form.birthDate.trim()) {
      const ymd = dmyToYmd(form.birthDate);
      if (!ymd) newErrors.birthDate = 'Ngày sinh phải có dạng dd/mm/yyyy và là ngày có thật';
      else if (ymd > todayYmd()) newErrors.birthDate = 'Ngày sinh không được ở tương lai';
    }
    if (form.groupIds.length > MAX_GROUPS) newErrors.groupIds = `Chỉ chọn tối đa ${MAX_GROUPS} nhóm`;
    return newErrors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const newErrors = validate();
    setErrors(newErrors);
    setMessage('');
    if (Object.keys(newErrors).length > 0) {
      setMessage('Vui lòng kiểm tra lại các ô bị lỗi');
      return;
    }

    setSaving(true);
    try {
      const body = { ...form, birthDate: dmyToYmd(form.birthDate) };
      const saved = await http(id ? `/contacts/${id}` : '/contacts', {
        method: id ? 'PUT' : 'POST',
        body,
      });
      navigate(`/contacts/${saved._id}`);
    } catch (error) {
      setMessage(error.message);
      setErrors(Object.fromEntries((error.errors || []).map((e) => [e.field, e.message])));
      setSaving(false);
    }
  }

  function showError(field) {
    return errors[field] && <p className="contact-form__error">{errors[field]}</p>;
  }

  function renderItems(list, title, inputType, minRows) {
    return (
      <fieldset className="contact-form__group">
        <legend>{title}</legend>
        {form[list].map((item, index) => (
          <div key={index}>
            <div className="contact-form__row">
              <input
                type={inputType}
                aria-label={`${title} ${index + 1}`}
                placeholder={title}
                value={item.value}
                onChange={(event) => setItem(list, index, 'value', event.target.value)}
              />
              <input
                className="contact-form__label-input"
                aria-label={`Nhãn ${index + 1}`}
                placeholder="Nhãn (Di động, Nhà...)"
                value={item.label}
                onChange={(event) => setItem(list, index, 'label', event.target.value)}
              />
              <button type="button" disabled={form[list].length <= minRows} onClick={() => removeItem(list, index)}>
                Xóa
              </button>
            </div>
            {showError(`${list}[${index}].value`)}
          </div>
        ))}
        {showError(list)}
        <button type="button" className="contact-form__add" onClick={() => addItem(list)}>
          + Thêm dòng
        </button>
      </fieldset>
    );
  }

  if (loading) return <p role="status">Đang tải...</p>;
  if (loadError) return <p className="contact-form__message" role="alert">{loadError}</p>;
  if (inTrash) {
    return (
      <main className="contact-form">
        <p className="contact-form__message" role="alert">
          Liên lạc này đang ở thùng rác nên không sửa được.
        </p>
        <Link to={`/contacts/${id}`}>Xem chi tiết</Link>
      </main>
    );
  }

  return (
    <main className="contact-form">
      <h1>{id ? 'Sửa liên lạc' : 'Thêm liên lạc'}</h1>
      {message && <p className="contact-form__message" role="alert">{message}</p>}

      <form onSubmit={handleSubmit} noValidate>
        <label className="contact-form__field">
          Tên *
          <input value={form.name} onChange={(event) => setField('name', event.target.value)} />
        </label>
        {showError('name')}

        {renderItems('phones', 'Số điện thoại', 'tel', 1)}
        {renderItems('emails', 'Email', 'email', 0)}

        <label className="contact-form__field">
          Địa chỉ
          <input value={form.address} onChange={(event) => setField('address', event.target.value)} />
        </label>

        <div className="contact-form__field">
          <label htmlFor="birthDate">Ngày sinh</label>
          <div className="contact-form__date">
            <input
              id="birthDate"
              placeholder="dd/mm/yyyy"
              value={form.birthDate}
              onChange={(event) => setField('birthDate', event.target.value)}
            />
            <button type="button" aria-label="Chọn ngày trên lịch" onClick={() => datePickerRef.current.showPicker()}>
              📅
            </button>
            {/* ô date ẩn, chỉ dùng để mở lịch của trình duyệt */}
            <input
              ref={datePickerRef}
              type="date"
              className="contact-form__date-picker"
              tabIndex={-1}
              aria-hidden="true"
              max={todayYmd()}
              value={dmyToYmd(form.birthDate) || ''}
              onChange={(event) => setField('birthDate', event.target.value ? ymdToDmy(event.target.value) : '')}
            />
          </div>
        </div>
        {showError('birthDate')}

        <fieldset className="contact-form__group">
          <legend>Nhóm ({form.groupIds.length}/{MAX_GROUPS})</legend>
          {groups.length === 0 && <p className="text-muted">Chưa có nhóm nào. Tạo nhóm ở trang Danh bạ.</p>}
          <div className="contact-form__groups">
            {groups.map((group) => {
              const checked = form.groupIds.includes(group._id);
              return (
                <label key={group._id} className={checked ? 'filter-chip filter-chip--on' : 'filter-chip'}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!checked && form.groupIds.length >= MAX_GROUPS}
                    onChange={(event) => toggleGroup(group._id, event.target.checked)}
                  />
                  {group.name}
                </label>
              );
            })}
          </div>
          {form.groupIds.length >= MAX_GROUPS && (
            <p className="text-muted contact-form__hint">Đã chọn đủ {MAX_GROUPS} nhóm. Bỏ chọn một nhóm để chọn nhóm khác.</p>
          )}
          {showError('groupIds')}
        </fieldset>

        <label className="contact-form__checkbox">
          <input
            type="checkbox"
            checked={form.isFavorite}
            onChange={(event) => setField('isFavorite', event.target.checked)}
          />
          Yêu thích
        </label>

        <label className="contact-form__field">
          Ghi chú
          <textarea rows="3" value={form.note} onChange={(event) => setField('note', event.target.value)} />
        </label>

        <div className="contact-form__actions">
          <button type="submit" className="contact-form__save" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
          <Link to={id ? `/contacts/${id}` : '/'}>Hủy</Link>
        </div>
      </form>
    </main>
  );
}
