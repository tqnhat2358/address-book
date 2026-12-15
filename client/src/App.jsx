import { NavLink, Route, Routes } from 'react-router-dom';
import ContactListPage from './pages/ContactListPage.jsx';
import ContactDetailPage from './pages/ContactDetailPage.jsx';
import ContactFormPage from './pages/ContactFormPage.jsx';
import TrashPage from './pages/TrashPage.jsx';
import ImportExportPage from './pages/ImportExportPage.jsx';

export default function App() {
  return (
    <div className="layout">
      <nav className="nav">
        <span className="nav__brand">📒 Sổ địa chỉ</span>
        <NavLink to="/" end>Danh bạ</NavLink>
        <NavLink to="/contacts/new">Thêm liên lạc</NavLink>
        <NavLink to="/trash">Thùng rác</NavLink>
        <NavLink to="/excel">Nhập/Xuất Excel</NavLink>
      </nav>
      <Routes>
        <Route path="/" element={<ContactListPage />} />
        <Route path="/contacts/new" element={<ContactFormPage />} />
        <Route path="/contacts/:id" element={<ContactDetailPage />} />
        <Route path="/contacts/:id/edit" element={<ContactFormPage />} />
        <Route path="/trash" element={<TrashPage />} />
        <Route path="/excel" element={<ImportExportPage />} />
      </Routes>
    </div>
  );
}
