import { useState } from 'react';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function responseError(response) {
  const result = await response.json().catch(() => null);
  return new Error(result?.message || 'Không thể hoàn thành yêu cầu.');
}

export default function ImportExportPage() {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);

  async function handleImport(event) {
    event.preventDefault();
    if (!file) {
      setError('Vui lòng chọn file Excel .xlsx.');
      return;
    }

    setBusy(true);
    setError('');
    setReport(null);
    try {
      const response = await fetch('/api/excel/import', {
        method: 'POST',
        headers: { 'Content-Type': XLSX_MIME },
        body: file,
      });
      if (!response.ok) throw await responseError(response);
      const result = await response.json();
      setReport(result.data);
    } catch (requestError) {
      setError(requestError.message || 'Không thể nhập file Excel.');
    } finally {
      setBusy(false);
    }
  }

  async function handleExport() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/excel/export');
      if (!response.ok) throw await responseError(response);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'contacts.xlsx';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (requestError) {
      setError(requestError.message || 'Không thể xuất file Excel.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="excel-page">
      <h1>Nhập / Xuất Excel</h1>
      <p>
        File .xlsx dùng các cột: Tên*, Số điện thoại*, Email, Địa chỉ, Ngày sinh,
        Nhóm, Yêu thích, Ghi chú. Các số điện thoại và email cách nhau bằng dấu ;
        và dùng dấu * để đánh dấu mục chính. Cột Nhóm ghi tối đa 3 nhóm đã có, cách nhau bằng dấu ;
      </p>

      <section className="excel-page__section">
        <h2>Nhập liên lạc</h2>
        <form className="excel-page__form" onSubmit={handleImport}>
          <label htmlFor="excel-file">Chọn file Excel (.xlsx, tối đa 5 MB)</label>
          <input
            id="excel-file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disabled={busy}
            onChange={(event) => {
              setFile(event.target.files?.[0] || null);
              setReport(null);
              setError('');
            }}
          />
          <button type="submit" disabled={busy || !file}>
            {busy ? 'Đang xử lý...' : 'Nhập dữ liệu'}
          </button>
        </form>
      </section>

      <section className="excel-page__section">
        <h2>Xuất liên lạc</h2>
        <p>Chỉ xuất các liên lạc đang sử dụng, không bao gồm thùng rác.</p>
        <button type="button" disabled={busy} onClick={handleExport}>
          Xuất file .xlsx
        </button>
      </section>

      {error && <p className="excel-page__error" role="alert">{error}</p>}

      {report && (
        <section className="excel-page__report" aria-live="polite">
          <h2>Kết quả nhập</h2>
          <p>Đã nhập {report.importedCount} liên lạc; có {report.errors.length} lỗi.</p>
          {report.errors.length > 0 && (
            <ul>
              {report.errors.map((item, index) => (
                <li key={`${item.row}-${item.field}-${index}`}>
                  Dòng {item.row} ({item.field}): {item.message}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}
