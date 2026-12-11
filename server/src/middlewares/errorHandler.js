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
  if (err.name === 'CastError') {
    return res.status(400).json({ success: false, code: 'INVALID_ID', message: 'ID không hợp lệ', errors: [] });
  }
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ', errors });
  }
  if (err.code === 11000) {
    // Vi phạm unique index (phones.normalized hoặc groups.nameSearch)
    const field = Object.keys(err.keyPattern || {})[0] || 'unknown';
    return res.status(409).json({ success: false, code: 'DUPLICATE_KEY', message: 'Dữ liệu bị trùng', errors: [{ field }] });
  }
  console.error(err);
  res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: 'Lỗi máy chủ', errors: [] });
}
