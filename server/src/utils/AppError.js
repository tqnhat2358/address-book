// Lỗi nghiệp vụ: throw new AppError(409, 'PHONE_DUPLICATE', 'Số điện thoại đã tồn tại', [{ field: 'phones' }])
export class AppError extends Error {
  constructor(status, code, message, errors = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}
