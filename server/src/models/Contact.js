import mongoose from 'mongoose';

const { Schema } = mongoose;

// Dùng chung cho phones và emails
const itemSchema = new Schema(
  {
    value: { type: String, required: true },
    normalized: { type: String, required: true },
    label: { type: String, default: '' },
    isPrimary: { type: Boolean, default: false },
  },
  { _id: false },
);

const contactSchema = new Schema(
  {
    name: { type: String, required: true },
    nameSearch: { type: String, required: true },
    phones: {
      type: [itemSchema],
      validate: { validator: (v) => v.length > 0, message: 'Cần ít nhất 1 số điện thoại' },
    },
    emails: { type: [itemSchema], default: [] },
    address: { type: String, default: null },
    birthDate: { type: String, default: null }, // YYYY-MM-DD
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', default: null },
    isFavorite: { type: Boolean, default: false },
    note: { type: String, default: null },
    deletedAt: { type: Date, default: null }, // null = đang dùng, có ngày = ở thùng rác
  },
  { collection: 'contacts', timestamps: true, versionKey: false },
);

// Một số chỉ thuộc 1 liên lạc (kể cả liên lạc trong thùng rác).
// Lưu ý: unique index KHÔNG chặn trùng số trong cùng 1 liên lạc -> backend phải tự kiểm tra.
contactSchema.index({ 'phones.normalized': 1 }, { unique: true });
contactSchema.index({ deletedAt: 1, nameSearch: 1 });
contactSchema.index({ groupId: 1, deletedAt: 1, nameSearch: 1 });
contactSchema.index({ isFavorite: 1, deletedAt: 1, nameSearch: 1 });

export const Contact = mongoose.model('Contact', contactSchema);
