import mongoose from 'mongoose';

export const HISTORY_TYPES = ['call', 'meeting', 'message'];

const contactHistorySchema = new mongoose.Schema(
  {
    contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
    occurredAt: { type: Date, required: true },
    type: { type: String, enum: HISTORY_TYPES, required: true },
    note: { type: String, default: '' },
  },
  {
    collection: 'contact_history',
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  },
);

contactHistorySchema.index({ contactId: 1, occurredAt: -1 }, { name: 'contact_recent_history' });

export const ContactHistory = mongoose.model('ContactHistory', contactHistorySchema);
