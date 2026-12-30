import type { CollectionConfig } from 'payload'

// Журнал отправленных офлайн-конверсий: одна строка на сделку, поэтому повторный перевод
// стадии или повторный запуск выгрузки не отправляет конверсию второй раз.
export const MetricaOfflineConversions: CollectionConfig = {
  slug: 'metrica-offline-conversions',
  admin: { hidden: true },
  timestamps: false,
  lockDocuments: false,
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: 'dealId', type: 'text', required: true, unique: true },
    { name: 'counterId', type: 'text', required: true },
    { name: 'goal', type: 'text', required: true },
    { name: 'identifier', type: 'text', required: true },
    { name: 'sentAt', type: 'date', required: true },
    { name: 'status', type: 'text', required: true, defaultValue: 'sent' },
    { name: 'error', type: 'text' },
  ],
}
