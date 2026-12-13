import mongoose from 'mongoose';

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    nameSearch: { type: String, required: true },
  },
  { collection: 'groups', timestamps: true, versionKey: false },
);

groupSchema.index({ nameSearch: 1 }, { unique: true, name: 'uniq_group_name' });

export const Group = mongoose.model('Group', groupSchema);
