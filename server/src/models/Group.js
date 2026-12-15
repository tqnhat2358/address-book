import mongoose from 'mongoose';

export const MAX_GROUPS_PER_CONTACT = 3; // một liên lạc thuộc tối đa 3 nhóm
export const GROUP_NAME_MAX_LENGTH = 50;

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    nameSearch: { type: String, required: true },
  },
  { collection: 'groups', timestamps: true, versionKey: false },
);

groupSchema.index({ nameSearch: 1 }, { unique: true, name: 'uniq_group_name' });

export const Group = mongoose.model('Group', groupSchema);
