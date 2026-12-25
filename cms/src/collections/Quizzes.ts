import type { CollectionConfig } from 'payload'
import { authenticated, contentManager, contentWriter } from '../access/staff'
import { editorDraftsOnly, recordDraftWrite } from '../access/draft-publication'
import { projectSlugFromName } from '../config/project-slug'
import { notifySiteRevalidate } from '../config/revalidate'
import { quizzesFeedEndpoint } from './quizzes-feed-endpoint'

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const ctaFields = [
  { name: 'label', label: 'Надпись кнопки', type: 'text' as const },
  { name: 'href', label: 'Ссылка', type: 'text' as const },
]

// Квиз живёт в CMS целиком: вопросы, баллы, правила результата и текст экрана контактов.
// Сайт читает только опубликованную версию через GET /api/quizzes/feed.
export const Quizzes: CollectionConfig = {
  slug: 'quizzes',
  labels: { singular: 'Квиз', plural: 'Квизы' },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'slug', '_status', 'updatedAt'] },
  versions: { drafts: true, maxPerDoc: 20 },
  access: { read: authenticated, create: contentWriter, update: contentWriter, delete: contentManager },
  endpoints: [quizzesFeedEndpoint],
  hooks: {
    beforeOperation: [recordDraftWrite],
    beforeChange: [editorDraftsOnly],
    afterChange: [() => { notifySiteRevalidate(['quizzes']) }],
    afterDelete: [() => { notifySiteRevalidate(['quizzes']) }],
    beforeValidate: [({ data }) => {
      if (!data) return data
      if (typeof data.title === 'string' && (!data.slug || typeof data.slug !== 'string')) data.slug = projectSlugFromName(data.title)
      return data
    }],
  },
  fields: [
    { name: 'title', label: 'Название', type: 'text', required: true },
    { name: 'slug', label: 'Адрес', type: 'text', required: true, unique: true, index: true, validate: (value: unknown) => typeof value === 'string' && slugPattern.test(value) ? true : 'Используйте латинские буквы, цифры и дефисы' },
    {
      name: 'intro', label: 'Вступление', type: 'group',
      admin: { description: 'Первый экран квиза. Заголовок — короткий вопрос или обещание результата, текст — что получит посетитель.' },
      fields: [
        { name: 'heading', label: 'Заголовок', type: 'text' },
        { name: 'text', label: 'Текст', type: 'textarea' },
      ],
    },
    {
      name: 'questions', label: 'Вопросы', type: 'array', labels: { singular: 'вопрос', plural: 'вопросы' }, minRows: 1,
      admin: { initCollapsed: true },
      fields: [
        { name: 'key', label: 'Ключ', type: 'text', required: true, admin: { description: 'Латиницей, без пробелов: term, area, plot. По нему ответ попадает в заявку.' } },
        { name: 'title', label: 'Вопрос', type: 'text', required: true },
        { name: 'message', label: 'Пояснение', type: 'textarea', admin: { description: 'Показывается под вопросом: зачем он и что вы подберёте по ответу.' } },
        { name: 'allowBack', label: 'Разрешить вернуться', type: 'checkbox', defaultValue: true },
        {
          name: 'options', label: 'Варианты', type: 'array', labels: { singular: 'вариант', plural: 'варианты' }, minRows: 2,
          fields: [
            { name: 'label', label: 'Надпись', type: 'text', required: true },
            { name: 'value', label: 'Значение', type: 'text', admin: { description: 'Если пусто, берётся надпись. Значение уходит в заявку.' } },
            { name: 'tags', label: 'Теги', type: 'text', hasMany: true, admin: { description: 'Метки для правил результата: modular, family, budget.' } },
            { name: 'weight', label: 'Балл', type: 'number', defaultValue: 1, admin: { step: 1 } },
          ],
        },
      ],
    },
    {
      name: 'result', label: 'Результат', type: 'group',
      fields: [
        {
          name: 'rules', label: 'Правила', type: 'array', labels: { singular: 'правило', plural: 'правила' },
          admin: { description: 'Правило срабатывает, когда сумма баллов по его тегам не меньше порога. Правило без тегов считает общий балл.' },
          fields: [
            { name: 'tags', label: 'Теги', type: 'text', hasMany: true },
            { name: 'minScore', label: 'Минимальный балл', type: 'number', defaultValue: 1, admin: { step: 1 } },
            { name: 'title', label: 'Заголовок результата', type: 'text', required: true },
            { name: 'text', label: 'Текст результата', type: 'textarea' },
            { name: 'cta', label: 'Кнопка', type: 'group', fields: ctaFields },
            { name: 'priority', label: 'Приоритет', type: 'number', defaultValue: 0, admin: { step: 1, description: 'Из сработавших правил побеждает старшее.' } },
          ],
        },
        {
          name: 'fallback', label: 'Если правила не сработали', type: 'group',
          fields: [
            { name: 'title', label: 'Заголовок', type: 'text' },
            { name: 'text', label: 'Текст', type: 'textarea' },
            { name: 'cta', label: 'Кнопка', type: 'group', fields: ctaFields },
          ],
        },
      ],
    },
    {
      name: 'contact', label: 'Контакты', type: 'group',
      fields: [
        {
          name: 'mode', label: 'Когда просить контакты', type: 'select', defaultValue: 'onResult', required: true,
          options: [
            { label: 'После результата', value: 'onResult' },
            { label: 'Перед вопросами', value: 'always' },
            { label: 'Никогда', value: 'never' },
          ],
        },
        { name: 'heading', label: 'Заголовок экрана', type: 'text' },
        { name: 'text', label: 'Текст экрана', type: 'textarea' },
      ],
    },
    {
      name: 'manager', label: 'Менеджер', type: 'group',
      admin: { description: 'Показывается рядом с квизом: имя, роль и сообщение на экране контактов.' },
      fields: [
        { name: 'name', label: 'Имя', type: 'text' },
        { name: 'role', label: 'Роль', type: 'text' },
        { name: 'text', label: 'Сообщение', type: 'textarea' },
      ],
    },
    {
      name: 'final', label: 'Финальный экран', type: 'group',
      admin: { description: 'Экран после принятой заявки. Заголовок, текст и кнопка.' },
      fields: [
        { name: 'title', label: 'Заголовок', type: 'text' },
        { name: 'text', label: 'Текст', type: 'textarea' },
        { name: 'cta', label: 'Кнопка', type: 'group', fields: ctaFields },
      ],
    },
    {
      name: 'analytics', label: 'Аналитика', type: 'group',
      fields: [{ name: 'goal', label: 'Цель Метрики', type: 'text', admin: { description: 'Идентификатор цели, которая отправляется после сохранённой заявки.' } }],
    },
  ],
}
