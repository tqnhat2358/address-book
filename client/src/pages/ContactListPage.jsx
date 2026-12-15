import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { http } from '../api/http.js';

function getPrimaryValue(items) {
  if (!items?.length) return '';
  return (items.find((item) => item.isPrimary) || items[0]).value;
}

function getContactUpdateBody(contact, { groupId = contact.groupId ?? null, isFavorite = contact.isFavorite } = {}) {
  return {
    name: contact.name,
    phones: contact.phones,
    emails: contact.emails || [],
    address: contact.address,
    birthDate: contact.birthDate,
    groupId,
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
  const [newGroupName, setNewGroupName] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [newGroupError, setNewGroupError] = useState('');
  const sortedContacts = [...contacts].sort((first, second) => {
    const firstName = first.nameSearch || first.name;
    const secondName = second.nameSearch || second.name;
    const comparison = firstName.localeCompare(secondName, 'vi');
    return sortOrder === 'asc' ? comparison : -comparison;
  });
  const allVisibleSelected = sortedContacts.length > 0
    && sortedContacts.every((contact) => selectedIds.has(contact._id));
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

  // Tạo nhóm mới rồi tải lại danh sách nhóm
  async function handleCreateGroup(event) {
    event.preventDefault();
    const name = newGroupName.trim();
    if (!name) {
      setNewGroupError('Tên nhóm không được để trống');
      return;
    }

    setCreatingGroup(true);
    setNewGroupError('');
    try {
      await http('/groups', { method: 'POST', body: { name } });
      setNewGroupName('');
      setReloadGroupsKey((key) => key + 1);
    } catch (requestError) {
      // vd trùng tên nhóm
      setNewGroupError(requestError?.errors?.[0]?.message || requestError?.message || 'Không thể tạo nhóm.');
    } finally {
      setCreatingGroup(false);
    }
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
            disabled={bulkLoading}
            onChange={(event) => {
              setSelectedIds(new Set());
              setBulkMessage('');
              setSearchTerm(event.target.value);
            }}
            placeholder="Nhập tên hoặc số điện thoại"
          />
          {searchTerm && (
            <button type="button" disabled={bulkLoading} onClick={() => setSearchTerm('')}>
              Xóa tìm kiếm
            </button>
          )}
        </div>
      </div>

      <div className="contact-list__filters">
        <div className="contact-list__group-filter">
          <label htmlFor="contact-group-filter">Lọc theo nhóm</label>
          <select
            id="contact-group-filter"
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
        </div>
        <label className="contact-list__favorite-filter">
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
          Chỉ hiện liên lạc yêu thích
        </label>
        <div className="contact-list__sort-filter">
          <label htmlFor="contact-sort">Sắp xếp theo tên</label>
          <select
            id="contact-sort"
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
          >
            <option value="asc">A–Z</option>
            <option value="desc">Z–A</option>
          </select>
        </div>
      </div>

      <form className="contact-list__new-group" onSubmit={handleCreateGroup}>
        <label htmlFor="new-group-name">Tạo nhóm mới</label>
        <div className="contact-list__new-group-controls">
          <input
            id="new-group-name"
            value={newGroupName}
            onChange={(event) => {
              setNewGroupName(event.target.value);
              setNewGroupError('');
            }}
            placeholder="Ví dụ: Gia đình"
          />
          <button type="submit" disabled={creatingGroup}>
            {creatingGroup ? 'Đang thêm...' : 'Thêm nhóm'}
          </button>
        </div>
        {newGroupError && <p className="contact-list__new-group-error" role="alert">{newGroupError}</p>}
      </form>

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
              Đánh dấu yêu thích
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
              Bỏ yêu thích
            </button>
            <div className="contact-list__bulk-group">
              <label htmlFor="bulk-contact-group">Chuyển nhóm</label>
              <select
                id="bulk-contact-group"
                value={targetGroupId}
                onChange={(event) => setTargetGroupId(event.target.value)}
                disabled={bulkLoading || groupsLoading || Boolean(groupsError)}
              >
                <option value="">Không có nhóm</option>
                {groups.map((group) => (
                  <option key={group._id} value={group._id}>{group.name}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={bulkLoading || groupsLoading || Boolean(groupsError)}
                onClick={() => performBulkAction(
                  (contact) => http(`/contacts/${contact._id}`, {
                    method: 'PUT',
                    body: getContactUpdateBody(contact, {
                      groupId: targetGroupId || null,
                    }),
                  }),
                  'đã được chuyển nhóm',
                )}
              >
                Áp dụng
              </button>
            </div>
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
                    </td>
                    <td>{getPrimaryValue(contact.phones) || '—'}</td>
                    <td>{getPrimaryValue(contact.emails) || '—'}</td>
                    <td>{groupNames.get(contact.groupId) || '—'}</td>
                    <td>{contact.isFavorite ? 'Có' : 'Không'}</td>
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
