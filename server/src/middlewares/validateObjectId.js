import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';

// Dùng với router.param('id', validateObjectId)
export function validateObjectId(req, res, next, value) {
  if (!mongoose.isValidObjectId(value)) {
    return next(new AppError(400, 'INVALID_ID', 'ID không hợp lệ'));
  }
  next();
}
