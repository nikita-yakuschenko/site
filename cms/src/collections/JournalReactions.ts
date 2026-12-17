import type { CollectionConfig } from 'payload'
import { journalReactionsEndpoints } from './journal-reactions-endpoint'

// Счётчики анонимных реакций статьи. Редактировать их в панели нельзя: числа меняет только
// эндпоинт. Лайки хранятся отметками визитёров, поэтому повторный клик не задваивает число.
export const JournalReactions: CollectionConfig = {
  slug: 'journal-reactions',
  admin: { hidden: true },
  timestamps: false,
  lockDocuments: false,
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: 'slug', type: 'text', required: true, unique: true },
    { name: 'shares', type: 'number', defaultValue: 0 },
    // shortcut: массив отметок растёт вместе с лайками; отдельная таблица отметок — если строка станет тяжёлой.
    { name: 'voters', type: 'json', defaultValue: [] },
  ],
  endpoints: journalReactionsEndpoints,
}
