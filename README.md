# Website quản lý sổ địa chỉ cá nhân

- Backend: Node.js 20+, Express 5, Mongoose (MongoDB). Thư mục `server/`
- Frontend: React + Vite + React Router. Thư mục `client/`
- Database: `personal_address_book` (collection `contacts`, `groups`, `contact_history`)

## Cài đặt và chạy

```bash
# Backend
cd server
npm install
cp .env.example .env        # sửa MONGODB_URI nếu cần
npm run db:setup            # máy chưa có DB: tạo collection + validator + index (chạy lại không sao)
npm run db:seed             # thêm dữ liệu mẫu, chỉ chạy khi DB còn trống
npm run dev                 # http://localhost:5000/api/health
npm test                    # test API (tự tạo rồi xóa DB personal_address_book_test_*, cần MongoDB đang chạy)

# Frontend (terminal khác)
cd client
npm install
npm run dev                 # http://localhost:5173 (đã proxy /api sang cổng 5000)
```

## Cấu trúc

```
server/src/
  config/        env.js, db.js (kết nối MongoDB, tắt autoIndex)
  models/        Contact, Group, ContactHistory (khớp schema đã chốt)
  routes/        mỗi module một file, đã gắn sẵn trong routes/index.js
  controllers/   xử lý request (mỗi module một file)
  middlewares/   errorHandler (định dạng lỗi chung), validateObjectId
  utils/         normalize.js (chuẩn hóa tên/số/email, DÙNG CHUNG), AppError.js
  db/            setup.js (tạo collection + validator + index), validators.js
  services/      trash.service.js (xóa vĩnh viễn kèm lịch sử, tự dọn thùng rác sau 30 ngày)
  scripts/       setup-db.js, seed.js
server/test/     test API bằng node:test (npm test)
client/src/
  api/http.js    hàm gọi API chung
  pages/         mỗi trang một file, ghi rõ người phụ trách
  components/    component dùng chung
```

## Phân công

| Người | Phụ trách | File chính |
|---|---|---|
| 1 | MongoDB, kết nối DB, backend liên lạc, xóa mềm, thùng rác (cả giao diện), khôi phục, xóa vĩnh viễn | `server/src/routes/contact.routes.js`, `controllers/contact.controller.js`, `client/src/pages/TrashPage.jsx` |
| 2 | Giao diện danh sách, tìm kiếm, sắp xếp, nhóm, yêu thích, thao tác hàng loạt | `client/src/pages/ContactListPage.jsx` |
| 3 | Trang chi tiết, form thêm/sửa, kiểm tra nhập, sinh nhật, tel:/mailto:, giao diện lịch sử | `ContactDetailPage.jsx`, `ContactFormPage.jsx` |
| 4 | Nhập/xuất Excel, backend lịch sử liên hệ | `server/src/routes/excel.routes.js`, `history.routes.js`, `ImportExportPage.jsx` |

**Chưa có người nhận (nhóm cần chốt):** backend nhóm liên lạc (`group.routes.js`), backend thao tác hàng loạt, backend sinh nhật 30 ngày tới.

Endpoint đề xuất cho từng module được ghi ở đầu mỗi file trong `server/src/routes/`. Ai đổi endpoint thì cập nhật comment đó.

## Quy ước chung

- **Response thành công:** `{ "success": true, "data": ... }`
- **Response lỗi:** `{ "success": false, "code": "PHONE_DUPLICATE", "message": "...", "errors": [{ "field": "phones", "message": "..." }] }`. Trong controller, `throw new AppError(status, code, message, errors)` (Express 5 tự bắt lỗi async).
- **Chuẩn hóa dữ liệu:** dùng `server/src/utils/normalize.js` cho `nameSearch`, `phones[].normalized`, `emails[].normalized`, ở cả API và nhập Excel. Nếu mỗi chỗ chuẩn hóa một kiểu, unique index sẽ không phát hiện được số trùng.
- **Danh sách thường** chỉ lấy `deletedAt: null`. Thùng rác lấy `deletedAt: { $ne: null }`. Liên lạc ở thùng rác quá 30 ngày được server tự xóa vĩnh viễn (kiểm tra mỗi giờ), kèm lịch sử liên hệ.
- **Index và validator:** `autoIndex` đã tắt. Tên và khóa index khai báo trong `models/` khớp với DB gốc; validator nằm ở `src/db/validators.js`. Muốn đổi cấu trúc DB thì báo người 1. Không dùng `syncIndexes()` vì lệnh này xóa index không khai báo trong model.
- **Git:** mỗi người làm trên nhánh riêng (`feature/contacts`, `feature/contact-list`...), tạo Pull Request vào `main`, không push thẳng lên `main`. Không commit file `.env`.

## Lịch sử liên hệ

- `GET /api/contacts/:contactId/history` trả về danh sách theo `occurredAt` giảm dần.
- `POST /api/contacts/:contactId/history` nhận `{ "occurredAt": "...", "type": "call | meeting | message", "note": "..." }`. Liên lạc phải tồn tại; ngày giờ hợp lệ và ghi chú không được để trống.
- `DELETE /api/history/:id` xóa mục lịch sử; trả lỗi 404 nếu không tìm thấy mục.

## Định dạng Excel (đề xuất, người 4 chốt)

Mỗi liên lạc nằm trên một dòng. Dòng 1 là tiêu đề:

| Tên* | Số điện thoại* | Email | Địa chỉ | Ngày sinh | Nhóm | Yêu thích | Ghi chú |
|---|---|---|---|---|---|---|---|
| Nguyễn Văn A | 0901234567 (Di động)*; 0283123456 (Nhà) | a@mail.com (Công việc)* | Q1, HCM | 1999-05-20 | Gia đình | x | |

- Các số/email cách nhau bằng `;`. Nhãn đặt trong `( )`, có thể bỏ trống. Dấu `*` ở cuối đánh dấu mục chính, mỗi ô tối đa một dấu `*`.
- Ngày sinh theo dạng `YYYY-MM-DD`. Nhóm ghi theo tên (so khớp bằng `nameSearch`). Yêu thích ghi `x` hoặc để trống.
- Khi nhập, báo lỗi theo số dòng: thiếu tên/số, sai định dạng, trùng số trong file hoặc trùng với DB (kể cả liên lạc trong thùng rác).
- Khi xuất, chỉ lấy liên lạc có `deletedAt: null`.
- API: `GET /api/excel/export` tải file `.xlsx`; `POST /api/excel/import` nhận nội dung `.xlsx` (tối đa 5 MB). Các dòng hợp lệ được nhập, dòng lỗi trả về trong `data.errors` cùng số dòng; nhóm chưa tồn tại được báo lỗi.
