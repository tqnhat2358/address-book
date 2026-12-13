// Người 3: form thêm/sửa và kiểm tra dữ liệu nhập (dùng cho cả /contacts/new và /contacts/:id/edit).
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { http } from '../api/http.js';

const EMPTY_FORM = {
  name: '',
  phones: [{ value: '', label: '' }],
  emails: [],
  address: '',
  birthDate: '',
  groupId: '',
  isFavorite: false,
  note: '',
};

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
            birthDate: contact.birthDate || '',
            groupId: contact.groupId || '',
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
      const body = { ...form, birthDate: form.birthDate || null, groupId: form.groupId || null };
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

        <label className="contact-form__field">
          Ngày sinh
          <input
            type="date"
            value={form.birthDate}
            onChange={(event) => setField('birthDate', event.target.value)}
          />
        </label>
        {showError('birthDate')}

        <label className="contact-form__field">
          Nhóm
          <select value={form.groupId} onChange={(event) => setField('groupId', event.target.value)}>
            <option value="">Không nhóm</option>
            {groups.map((group) => (
              <option key={group._id} value={group._id}>{group.name}</option>
            ))}
          </select>
        </label>
        {showError('groupId')}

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
