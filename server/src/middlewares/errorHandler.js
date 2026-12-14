import { AppError } from '../utils/AppError.js';

export function notFound(req, res, next) {
  next(new AppError(404, 'NOT_FOUND', `Không có route ${req.method} ${req.originalUrl}`));
}

// Định dạng lỗi chung: { success: false, code, message, errors }
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      success: false, code: err.code, message: err.message, errors: err.errors,
    });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, code: 'INVALID_JSON', message: 'Body JSON không hợp lệ', errors: [] });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, code: 'PAYLOAD_TOO_LARGE', message: 'File tải lên vượt quá giới hạn 5 MB', errors: [] });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ success: false, code: 'INVALID_ID', message: 'ID không hợp lệ', errors: [] });
  }
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ', errors });
  }
  if (err.code === 11000) {
    // Vi phạm unique index. Thường đã kiểm tra trước trong controller; tới đây là do 2 request ghi cùng lúc.
    const key = Object.keys(err.keyPattern || {})[0];
    if (key === 'phones.normalized') {
      return res.status(409).json({
        success: false, code: 'PHONE_DUPLICATE', message: 'Số điện thoại đã thuộc một liên lạc khác',
        errors: [{ field: 'phones', message: 'Số điện thoại đã tồn tại' }],
      });
    }
    if (key === 'nameSearch') {
      return res.status(409).json({
        success: false, code: 'GROUP_DUPLICATE', message: 'Tên nhóm đã tồn tại',
        errors: [{ field: 'name', message: 'Tên nhóm đã tồn tại' }],
      });
    }
    return res.status(409).json({ success: false, code: 'DUPLICATE_KEY', message: 'Dữ liệu bị trùng', errors: [{ field: key || 'unknown' }] });
  }
  if (err.code === 121) {
    // Bị validator ($jsonSchema) của collection trong MongoDB từ chối
    console.error('MongoDB validator rejected document:', JSON.stringify(err.errInfo?.details));
    return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Dữ liệu không đúng cấu trúc database', errors: [] });
  }
  console.error(err);
  res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: 'Lỗi máy chủ', errors: [] });
}
