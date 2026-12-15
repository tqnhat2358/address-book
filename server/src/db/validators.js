// Validator ($jsonSchema) của 3 collection, chép nguyên từ DB gốc trong Compass.
// src/db/setup.js dùng file này để máy khác (và DB test) có database giống hệt.

import { MAX_GROUPS_PER_CONTACT } from '../models/Group.js';

const item = {
  bsonType: 'object',
  required: ['value', 'normalized', 'label', 'isPrimary'],
  properties: {
    value: { bsonType: 'string', minLength: 1 },
    normalized: { bsonType: 'string', minLength: 1 },
    label: { bsonType: 'string' },
    isPrimary: { bsonType: 'bool' },
  },
};

export const validators = {
  contacts: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['name', 'nameSearch', 'phones', 'emails', 'isFavorite', 'deletedAt', 'createdAt', 'updatedAt'],
      properties: {
        name: { bsonType: 'string', minLength: 1 },
        nameSearch: { bsonType: 'string', minLength: 1 },
        phones: { bsonType: 'array', minItems: 1, items: item },
        emails: { bsonType: 'array', items: item },
        address: { bsonType: ['string', 'null'] },
        birthDate: { bsonType: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
        groupIds: { bsonType: 'array', maxItems: MAX_GROUPS_PER_CONTACT, uniqueItems: true, items: { bsonType: 'objectId' } },
        isFavorite: { bsonType: 'bool' },
        note: { bsonType: ['string', 'null'] },
        deletedAt: { bsonType: ['date', 'null'] },
        createdAt: { bsonType: 'date' },
        updatedAt: { bsonType: 'date' },
      },
    },
  },
  groups: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['name', 'nameSearch', 'createdAt', 'updatedAt'],
      properties: {
        name: { bsonType: 'string', minLength: 1, maxLength: 50 },
        nameSearch: { bsonType: 'string', minLength: 1 },
        createdAt: { bsonType: 'date' },
        updatedAt: { bsonType: 'date' },
      },
    },
  },
  contact_history: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['contactId', 'occurredAt', 'type', 'note', 'createdAt'],
      properties: {
        contactId: { bsonType: 'objectId' },
        occurredAt: { bsonType: 'date' },
        type: { enum: ['call', 'meeting', 'message'] },
        note: { bsonType: 'string', minLength: 1 },
        createdAt: { bsonType: 'date' },
      },
    },
  },
};
