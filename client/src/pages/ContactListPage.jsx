import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { http } from '../api/http.js';
import GroupManagerDialog from '../components/GroupManagerDialog.jsx';
import {
  HISTORY_ICONS, HISTORY_TYPES, birthdayDayMonth, birthdayText,
} from '../utils/contactInfo.js';

function getPrimaryValue(items) {
  if (!items?.length) return '';
  return (items.find((item) => item.isPrimary) || items[0]).value;
}

const MAX_GROUPS = 3; // khớp với giới hạn ở server

function getContactUpdateBody(contact, { groupIds = contact.groupIds || [], isFavorite = contact.isFavorite } = {}) {
  return {
    name: contact.name,
    phones: contact.phones,
    emails: contact.emails || [],
    address: contact.address,
    birthDate: contact.birthDate,
    groupIds,
    isFavorite,
    note: contact.note,
  };
}

export default function ContactListPage() {
  const [contacts, setContacts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [groupId, setGroupId] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState('asc');
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [targetGroupId, setTargetGroupId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkMessage, setBulkMessage] = useState('');
  const [bulkHasError, setBulkHasError] = useState(false);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupsError, setGroupsError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [reloadGroupsKey, setReloadGroupsKey] = useState(0);
  const [groupManagerOpen, setGroupManagerOpen] = useState(false);
  const [upcoming, setUpcoming] = useState(null); // sinh nhật trong 30 ngày tới (không phụ thuộc bộ lọc)
  const [upcomingError, setUpcomingError] = useState('');
  const [recentHistory, setRecentHistory] = useState(null); // các lần liên hệ gần đây
  const [recentHistoryError, setRecentHistoryError] = useState('');
  const [favoriteBusyIds, setFavoriteBusyIds] = useState(() => new Set()); // liên lạc đang đổi yêu thích bằng nút sao
  const sortedContacts = [...contacts].sort((first, second) => {
    const firstName = first.nameSearch || first.name;
    const secondName = second.nameSearch || second.name;
    const comparison = firstName.localeCompare(secondName, 'vi');
    return sortOrder === 'asc' ? comparison : -comparison;
  });
  const allVisibleSelected = sortedContacts.length > 0
    && sortedContacts.every((contact) => selectedIds.has(contact._id));
  // id -> số ngày đến sinh nhật, chỉ gồm người có sinh nhật trong 30 ngày tới (để hiện 🎂 ở từng dòng)
  const birthdayDays = new Map((upcoming || []).map((contact) => [contact._id, contact.daysUntil]));
  const groupNames = new Map(groups.map((group) => [group._id, group.name]));

  async function performBulkAction(action, actionLabel) {
    const targets = contacts.filter((contact) => selectedIds.has(contact._id));
    if (targets.length === 0) return;

    setBulkLoading(true);
    setBulkMessage('');

    try {
      const results = await Promise.allSettled(
        targets.map((contact) => Promise.resolve().then(() => action(contact))),
      );
      const failures = results.flatMap((result, index) => (
        result.status === 'rejected'
          ? [{ contact: targets[index], reason: result.reason }]
          : []
      ));
      const succeededCount = results.length - failures.length;
      const resultMessage = `${succeededCount} / ${results.length} liên lạc ${actionLabel}.`;
      const failureDetails = failures.map(({ contact, reason }) => (
        `${contact.name}: ${reason?.message || 'Lỗi không xác định'}`
      ));

      setSelectedIds(new Set(failures.map(({ contact }) => contact._id)));
      setBulkHasError(failures.length > 0);
      setBulkMessage(
        failures.length > 0
          ? `${resultMessage} Thất bại: ${failureDetails.join('; ')}`
          : resultMessage,
      );
      setReloadKey((key) => key + 1);
    } finally {
      setBulkLoading(false);
    }
  }

  // Bấm sao ở một dòng: bật/tắt yêu thích, cập nhật dòng đó tại chỗ (không tải lại cả bảng)
  async function toggleFavorite(contact) {
    setFavoriteBusyIds((previous) => new Set(previous).add(contact._id));
    setBulkMessage('');
    try {
      const updated = await http(`/contacts/${contact._id}`, {
        method: 'PUT',
        body: getContactUpdateBody(contact, { isFavorite: !contact.isFavorite }),
      });
      setContacts((previous) => previous
        .map((item) => (item._id === updated._id ? updated : item))
        .filter((item) => !favoritesOnly || item.isFavorite)); // đang lọc "chỉ yêu thích" thì bỏ dòng vừa tắt sao
    } catch (requestError) {
      setBulkHasError(true);
      setBulkMessage(`${contact.name}: ${requestError?.message || 'Không thể đổi yêu thích.'}`);
    } finally {
      setFavoriteBusyIds((previous) => {
        const next = new Set(previous);
        next.delete(contact._id);
        return next;
      });
    }
  }

  function openGroupManager() {
    setReloadGroupsKey((key) => key + 1); // tải lại để số liên lạc của từng nhóm là mới nhất
    setGroupManagerOpen(true);
  }

  // Sau khi tạo/đổi tên/xóa nhóm trong popup
  function handleGroupsChanged(change) {
    setReloadGroupsKey((key) => key + 1);
    if (change.type === 'delete') {
      if (groupId === change.groupId) setGroupId('');
      if (targetGroupId === change.groupId) setTargetGroupId('');
      setReloadKey((key) => key + 1); // nhóm đã bị gỡ khỏi các liên lạc -> tải lại bảng
    }
  }

  // Thêm/bỏ một nhóm cho các liên lạc đã chọn; liên lạc đã đủ 3 nhóm thì báo lỗi riêng liên lạc đó
  function bulkChangeGroup(adding) {
    const target = groups.find((group) => group._id === targetGroupId);
    if (!target) return;
    performBulkAction((contact) => {
      const current = contact.groupIds || [];
      const has = current.includes(target._id);
      if (adding && has) return contact;
      if (!adding && !has) return contact;
      if (adding && current.length >= MAX_GROUPS) {
        throw new Error(`đã đủ ${MAX_GROUPS} nhóm`);
      }
      return http(`/contacts/${contact._id}`, {
        method: 'PUT',
        body: getContactUpdateBody(contact, {
          groupIds: adding ? [...current, target._id] : current.filter((id) => id !== target._id),
        }),
      });
    }, adding ? `đã được thêm vào nhóm "${target.name}"` : `đã được bỏ khỏi nhóm "${target.name}"`);
  }

  useEffect(() => {
    const timeoutId = setTimeout(() => setSearchQuery(searchTerm.trim()), 300);
    return () => clearTimeout(timeoutId);
  }, [searchTerm]);

  useEffect(() => {
    let active = true;

    async function loadGroups() {
      setGroupsLoading(true);
      setGroupsError('');

      try {
        const data = await http('/groups');
        if (active) setGroups(data);
      } catch (requestError) {
        if (active) {
          setGroupsError(requestError?.message || 'Không thể tải danh sách nhóm.');
        }
      } finally {
        if (active) setGroupsLoading(false);
      }
    }

    loadGroups();
    return () => {
      active = false;
    };
  }, [reloadGroupsKey]);

  useEffect(() => {
    let active = true;

    async function loadContacts() {
      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams();
        if (searchQuery) params.set('q', searchQuery);
        if (groupId) params.set('groupId', groupId);
        if (favoritesOnly) params.set('favorite', 'true');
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
  }, [reloadKey, searchQuery, groupId, favoritesOnly]);

  // Sinh nhật sắp tới và liên hệ gần đây: tải lại khi danh sách thay đổi (vd vừa chuyển vào thùng rác)
  useEffect(() => {
    let active = true;

    async function loadHighlights() {
      const [contactsResult, historyResult] = await Promise.allSettled([
        http('/contacts/birthdays?days=30'), // server đã lọc và sắp xếp, mỗi người kèm daysUntil
        http('/history?limit=5'),
      ]);
      if (!active) return;

      if (contactsResult.status === 'fulfilled') {
        setUpcomingError('');
        setUpcoming(contactsResult.value);
      } else {
        setUpcomingError(contactsResult.reason?.message || 'Không thể tải sinh nhật sắp tới.');
      }

      if (historyResult.status === 'fulfilled') {
        setRecentHistoryError('');
        setRecentHistory(historyResult.value);
      } else {
        setRecentHistoryError(historyResult.reason?.message || 'Không thể tải lịch sử liên hệ.');
      }
    }

    loadHighlights();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  return (
    <main className="contact-list">
      <header className="contact-list__header">
        <div>
          <h1>Danh sách liên lạc</h1>
          {!loading && !error && <p>{contacts.length} liên lạc</p>}
        </div>
        <Link className="contact-list__add" to="/contacts/new">Thêm liên lạc</Link>
      </header>

      <div className="contact-list__highlights">
        <section className="card contact-list__birthdays" aria-labelledby="upcoming-title">
          <h2 id="upcoming-title">🎂 Sinh nhật sắp tới</h2>
          {upcomingError && <p className="text-error" role="alert">{upcomingError}</p>}
          {!upcomingError && !upcoming && <p className="text-muted" role="status">Đang tải...</p>}
          {upcoming?.length === 0 && <p className="text-muted">Không có sinh nhật nào trong 30 ngày tới.</p>}
          {upcoming?.length > 0 && (
            <ul className="highlight-list">
              {upcoming.map((contact) => (
                <li key={contact._id}>
                  <Link to={`/contacts/${contact._id}`}>{contact.name}</Link>
                  <span className={contact.daysUntil <= 7 ? 'badge badge--warm' : 'badge'}>
                    {birthdayDayMonth(contact.birthDate)} · {contact.daysUntil === 0 ? 'Hôm nay' : `còn ${contact.daysUntil} ngày`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card contact-list__recent" aria-labelledby="recent-title">
          <h2 id="recent-title">🕘 Liên hệ gần đây</h2>
          {recentHistoryError && <p className="text-error" role="alert">{recentHistoryError}</p>}
          {!recentHistoryError && !recentHistory && <p className="text-muted" role="status">Đang tải...</p>}
          {recentHistory?.length === 0 && <p className="text-muted">Chưa có lịch sử liên hệ.</p>}
          {recentHistory?.length > 0 && (
            <ul className="highlight-list">
              {recentHistory.map((item) => (
                <li key={item._id}>
                  <div className="highlight-list__main">
                    <span title={HISTORY_TYPES[item.type]}>{HISTORY_ICONS[item.type]}</span>
                    <Link to={`/contacts/${item.contactId}`}>{item.contactName}</Link>
                    <span className="highlight-list__note">{item.note}</span>
                  </div>
                  <time className="text-muted" dateTime={item.occurredAt}>
                    {new Date(item.occurredAt).toLocaleDateString('vi-VN')}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card contact-list__toolbar" aria-label="Tìm kiếm và bộ lọc">
        <div className="contact-list__search">
          <input
            id="contact-search"
            type="search"
            aria-label="Tìm theo tên hoặc số điện thoại"
            value={searchTerm}
            disabled={bulkLoading}
            onChange={(event) => {
              setSelectedIds(new Set());
              setBulkMessage('');
              setSearchTerm(event.target.value);
            }}
            placeholder="🔍 Tìm theo tên hoặc số điện thoại"
          />
        </div>

        <select
          id="contact-group-filter"
          aria-label="Lọc theo nhóm"
          value={groupId}
          onChange={(event) => {
            setSelectedIds(new Set());
            setBulkMessage('');
            setGroupId(event.target.value);
          }}
          disabled={groupsLoading || Boolean(groupsError) || bulkLoading}
        >
          <option value="">Tất cả nhóm</option>
          {groups.map((group) => (
            <option key={group._id} value={group._id}>{group.name}</option>
          ))}
        </select>

        <select
          id="contact-sort"
          aria-label="Sắp xếp theo tên"
          value={sortOrder}
          onChange={(event) => setSortOrder(event.target.value)}
        >
          <option value="asc">Tên A → Z</option>
          <option value="desc">Tên Z → A</option>
        </select>

        <label className={favoritesOnly ? 'filter-chip filter-chip--on' : 'filter-chip'}>
          <input
            type="checkbox"
            checked={favoritesOnly}
            disabled={bulkLoading}
            onChange={(event) => {
              setSelectedIds(new Set());
              setBulkMessage('');
              setFavoritesOnly(event.target.checked);
            }}
          />
          ★ Chỉ yêu thích
        </label>

        <button type="button" className="contact-list__new-group-button" onClick={openGroupManager}>
          ⚙ Quản lý nhóm
        </button>
      </section>

      <GroupManagerDialog
        open={groupManagerOpen}
        groups={groups}
        loading={groupsLoading}
        onClose={() => setGroupManagerOpen(false)}
        onChanged={handleGroupsChanged}
      />

      {groupsError && (
        <div className="contact-list__message contact-list__message--error" role="alert">
          <p>{groupsError}</p>
          <button type="button" onClick={() => setReloadGroupsKey((key) => key + 1)}>
            Tải lại nhóm
          </button>
        </div>
      )}

      {selectedIds.size > 0 && (
        <section className="contact-list__bulk-actions" aria-label="Thao tác với liên lạc đã chọn">
          <p>Thao tác với {selectedIds.size} liên lạc đã chọn</p>
          <div className="contact-list__bulk-controls">
            <button
              type="button"
              disabled={bulkLoading}
              onClick={() => performBulkAction(
                (contact) => http(`/contacts/${contact._id}`, {
                  method: 'PUT',
                  body: getContactUpdateBody(contact, { isFavorite: true }),
                }),
                'đã đánh dấu yêu thích',
              )}
            >
              <span className="star-icon star-icon--on" aria-hidden="true">★</span> Đánh dấu yêu thích
            </button>
            <button
              type="button"
              disabled={bulkLoading}
              onClick={() => performBulkAction(
                (contact) => http(`/contacts/${contact._id}`, {
                  method: 'PUT',
                  body: getContactUpdateBody(contact, { isFavorite: false }),
                }),
                'đã bỏ yêu thích',
              )}
            >
              <span className="star-icon" aria-hidden="true">☆</span> Bỏ yêu thích
            </button>
            <span className="contact-list__bulk-divider" aria-hidden="true" />
            <div className="contact-list__bulk-group">
              <label htmlFor="bulk-contact-group">Nhóm</label>
              <select
                id="bulk-contact-group"
                value={targetGroupId}
                onChange={(event) => setTargetGroupId(event.target.value)}
                disabled={bulkLoading || groupsLoading || Boolean(groupsError)}
              >
                <option value="">Chọn nhóm...</option>
                {groups.map((group) => (
                  <option key={group._id} value={group._id}>{group.name}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={!targetGroupId || bulkLoading || groupsLoading || Boolean(groupsError)}
                onClick={() => bulkChangeGroup(true)}
              >
                ＋ Thêm vào nhóm
              </button>
              <button
                type="button"
                disabled={!targetGroupId || bulkLoading || groupsLoading || Boolean(groupsError)}
                onClick={() => bulkChangeGroup(false)}
              >
                − Bỏ khỏi nhóm
              </button>
            </div>
            <span className="contact-list__bulk-divider" aria-hidden="true" />
            <button
              type="button"
              className="contact-list__delete-selected"
              disabled={bulkLoading}
              onClick={() => {
                if (window.confirm(`Chuyển ${selectedIds.size} liên lạc vào thùng rác?`)) {
                  performBulkAction(
                    (contact) => http(`/contacts/${contact._id}`, { method: 'DELETE' }),
                    'đã chuyển vào thùng rác',
                  );
                }
              }}
            >
              Chuyển vào thùng rác
            </button>
          </div>
        </section>
      )}

      {bulkLoading && <p role="status">Đang xử lý liên lạc đã chọn...</p>}
      {bulkMessage && (
        <p className={bulkHasError ? 'contact-list__bulk-result--error' : 'contact-list__bulk-result'} role={bulkHasError ? 'alert' : 'status'}>
          {bulkMessage}
        </p>
      )}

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
          {searchQuery || groupId || favoritesOnly
            ? 'Không tìm thấy liên lạc phù hợp với bộ lọc.'
            : 'Chưa có liên lạc nào.'}
        </p>
      )}

      {!loading && !error && contacts.length > 0 && (
        <>
          <div className="contact-list__selection-summary" aria-live="polite">
            Đã chọn {selectedIds.size} liên lạc
          </div>
          <div className="contact-list__table-wrap">
            <table className="contact-list__table">
              <thead>
                <tr>
                  <th scope="col">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả liên lạc đang hiển thị"
                      checked={allVisibleSelected}
                      disabled={bulkLoading}
                      onChange={(event) => {
                        setBulkMessage('');
                        const visibleIds = sortedContacts.map((contact) => contact._id);
                        setSelectedIds((previous) => {
                          const next = new Set(previous);
                          if (event.target.checked) {
                            visibleIds.forEach((id) => next.add(id));
                          } else {
                            visibleIds.forEach((id) => next.delete(id));
                          }
                          return next;
                        });
                      }}
                    />
                  </th>
                  <th scope="col">Tên</th>
                  <th scope="col">Điện thoại</th>
                  <th scope="col">Email</th>
                  <th scope="col">Nhóm</th>
                  <th scope="col">Yêu thích</th>
                </tr>
              </thead>
              <tbody>
                {sortedContacts.map((contact) => (
                  <tr key={contact._id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${contact.name}`}
                        checked={selectedIds.has(contact._id)}
                        disabled={bulkLoading}
                        onChange={(event) => {
                          setBulkMessage('');
                          setSelectedIds((previous) => {
                            const next = new Set(previous);
                            if (event.target.checked) next.add(contact._id);
                            else next.delete(contact._id);
                            return next;
                          });
                        }}
                      />
                    </td>
                    <td>
                      <Link to={`/contacts/${contact._id}`}>{contact.name}</Link>
                      {birthdayDays.has(contact._id) && (
                        <span className="contact-list__cake" title={birthdayText(birthdayDays.get(contact._id))}>🎂</span>
                      )}
                    </td>
                    <td>{getPrimaryValue(contact.phones) || '—'}</td>
                    <td>{getPrimaryValue(contact.emails) || '—'}</td>
                    <td>
                      {(contact.groupIds || []).length === 0 ? '—' : (
                        <div className="badge-list">
                          {contact.groupIds.map((id) => groupNames.has(id) && (
                            <span key={id} className="badge">{groupNames.get(id)}</span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className={contact.isFavorite ? 'star-toggle star-toggle--on' : 'star-toggle'}
                        aria-pressed={contact.isFavorite}
                        aria-label={contact.isFavorite ? `Bỏ yêu thích ${contact.name}` : `Đánh dấu yêu thích ${contact.name}`}
                        title={contact.isFavorite ? 'Bỏ yêu thích' : 'Đánh dấu yêu thích'}
                        disabled={bulkLoading || favoriteBusyIds.has(contact._id)}
                        onClick={() => toggleFavorite(contact)}
                      >
                        {contact.isFavorite ? '★' : '☆'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
