import type { CollectionConfig } from 'payload'

// Одна запись — пара токенов приложения Битрикс24 для событий Авито. Значения запечатаны
// (automation/crypto): в панели не читаются и не правятся, их меняет только REST-клиент.
export const B24Auth: CollectionConfig = {
  slug: 'b24-auth',
  admin: { hidden: true },
  timestamps: false,
  lockDocuments: false,
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: 'key', type: 'text', required: true, unique: true },
    { name: 'accessToken', type: 'text' },
    { name: 'refreshToken', type: 'text' },
    { name: 'expiresAt', type: 'date' },
  ],
}
