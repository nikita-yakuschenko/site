import { RequestLimits } from './collections/RequestLimits'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { ru } from '@payloadcms/translations/languages/ru'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { Users } from './collections/Users'
import { B24Auth } from './collections/B24Auth'
import { Pages, Blocks, Forms } from './collections/Structure'
import { Projects } from './collections/Projects'
import { Stories } from './collections/Stories'
import { Quizzes } from './collections/Quizzes'
import { ProjectPrices } from './collections/ProjectPrices'
import { LeadDelivery, LeadSubmissions } from './collections/LeadSubmissions'
import { AutomationImports, AutomationJobs, AutomationSettings, EventRegistrations, Events, ReferralParticipants } from './collections/Automation'
import { JournalReactions } from './collections/JournalReactions'
import { createMedia } from './collections/Media'
import { startBlockContentCacheInvalidation } from './collections/block-content-cache'
import { withNumericIdGuard } from './collections/numeric-id'
import { b24BindEndpoint, b24EventEndpoint, b24EventGetEndpoint, b24OauthEndpoint } from './b24/endpoints'
import { readEnvironment } from './config/environment'
import { migrations } from './migrations'
import { shouldSeedSite } from './seed/standard-site'

const root = path.dirname(fileURLToPath(import.meta.url))
const environment = readEnvironment()

export default buildConfig({
  secret: environment.secret,
  serverURL: environment.publicURL,
  routes: { admin: '/', api: '/api' },
  admin: {
    user: 'users',
    autoRefresh: true,
    dateFormat: 'dd.MM.yyyy, HH:mm',
    meta: {
      title: 'Панель управления | avgst.ru',
      titleSuffix: '',
      icons: [
        { rel: 'icon', type: 'image/svg+xml', url: '/favicon.svg' },
        { rel: 'shortcut icon', url: '/favicon.svg' },
      ],
    },
    importMap: { baseDir: root, importMapFile: path.resolve(root, 'app/(payload)/importMap.js') },
    components: {
      graphics: { Logo: './components/Brand#Brand', Icon: './components/Brand#BrandIcon' },
      providers: ['./components/admin/AdminShellRoot#AdminShellRoot', './components/admin/AdminToasts#AdminToasts'],
      Nav: './components/admin/AdminShell#EmptyNav',
      views: {
        account: { Component: './components/admin/AutomationView#AccountSettingsView' },
        referral: { Component: './components/admin/AutomationView#ReferralView', path: '/referral', exact: true },
        events: { Component: './components/admin/AutomationView#EventsView', path: '/events', exact: true },
        eventRegistrations: { Component: './components/admin/AutomationView#RegistrationsView', path: '/event-registrations', exact: true },
        cmsSettings: { Component: './components/admin/AutomationView#CMSSettingsView', path: '/settings', exact: true },
        site: { Component: './components/admin/StructureView#SiteView', path: '/site', exact: true },
        pages: { Component: './components/admin/StructureView#PagesView', path: '/pages', exact: true },
        redirects: { Component: './components/admin/RedirectsView#RedirectsView', path: '/catalog/redirects', exact: true },
        catalog: { Component: './components/admin/StructureView#CatalogView', path: '/catalog', exact: true },
        stories: { Component: './components/admin/StructureView#StoriesView', path: '/stories', exact: true },
        prices: { Component: './components/admin/StructureView#PricesView', path: '/prices', exact: true },
        registers: { Component: './components/admin/StructureView#RegistersView', path: '/registers', exact: true },
        sampling: { Component: './components/admin/StructureView#SamplingView', path: '/sampling', exact: true },
        sections: { Component: './components/admin/StructureView#SectionsView', path: '/sections', exact: true },
        integrations: { Component: './components/admin/StructureView#IntegrationsView', path: '/integrations', exact: true },
        leads: { Component: './components/admin/LeadsView#LeadsView', path: '/leads', exact: true },
        legacyBlocks: { Component: './components/admin/StructureView#BlocksView', path: '/structure/blocks', exact: true },
        legacyForms: { Component: './components/admin/StructureView#FormsView', path: '/structure/forms', exact: true },
        legacySiteView: { Component: './components/admin/LegacyRoutes#LegacySite', path: '/structure/site', exact: true },
        legacyPages: { Component: './components/admin/LegacyRoutes#LegacyPages', path: '/structure/pages', exact: true },
        legacyCatalog: { Component: './components/admin/LegacyRoutes#LegacyCatalog', path: '/structure/catalog', exact: true },
        legacyPrices: { Component: './components/admin/LegacyRoutes#LegacyPrices', path: '/structure/prices', exact: true },
        legacyRegisters: { Component: './components/admin/LegacyRoutes#LegacyRegisters', path: '/structure/registers', exact: true },
        legacySampling: { Component: './components/admin/LegacyRoutes#LegacySampling', path: '/structure/sampling', exact: true },
        legacySections: { Component: './components/admin/LegacyRoutes#LegacySections', path: '/structure/sections', exact: true },
        legacyIntegrations: { Component: './components/admin/LegacyRoutes#LegacyIntegrations', path: '/structure/integrations', exact: true },
        dashboard: { Component: './components/admin/Dashboard#Dashboard' },
        login: { Component: './components/admin/LoginView#LoginView', path: '/login', exact: true },
        createFirstUser: { Component: './components/admin/LoginView#LoginView' },
      },
    },
    timezones: { defaultTimezone: 'Europe/Moscow', supportedTimezones: [{ label: 'Москва', value: 'Europe/Moscow' }] },
  },
  i18n: {
    supportedLanguages: { ru },
    fallbackLanguage: 'ru',
    translations: { ru: { version: { saveDraft: 'Сохранить', publish: 'Опубликовать', publishChanges: 'Опубликовать' } } },
  },
  cors: [environment.publicURL],
  csrf: [environment.publicURL],
  endpoints: [b24OauthEndpoint, b24EventGetEndpoint, b24EventEndpoint, b24BindEndpoint],
  cookiePrefix: 'avgst-cms',
  graphQL: { disable: true },
  telemetry: false,
  debug: false,
  defaultDepth: 0,
  maxDepth: 3,
  collections: [RequestLimits, JournalReactions, B24Auth, Users, Pages, Blocks, Forms, Projects, Stories, Quizzes, ProjectPrices, LeadSubmissions, ReferralParticipants, Events, EventRegistrations, AutomationJobs, AutomationImports, createMedia({ directory: path.resolve(environment.mediaDir), uploadsEnabled: environment.uploadsEnabled })].map(withNumericIdGuard),
  globals: [LeadDelivery, AutomationSettings],
  editor: lexicalEditor(),
  sharp,
  upload: { limits: { fileSize: 100 * 1024 * 1024 } },
  db: postgresAdapter({
    pool: {
      connectionString: environment.databaseURL,
      // 10 с по умолчанию: 30 с ожидания слота в пуле при перегрузке копит медленные запросы и 499 вместо быстрого отказа, а сайт умеет обрабатывать CMSUnavailableError. 30 с — только через CMS_DB_POOL_CONNECT_TIMEOUT_MS.
      connectionTimeoutMillis: environment.dbPoolConnectTimeoutMs,
      max: environment.dbPoolMax,
      idleTimeoutMillis: environment.dbPoolIdleTimeoutMs,
      keepAlive: true,
      // Первый keepalive-пробинг через 10 с простоя, иначе ОС ждёт два часа и тихо оборванное NAT соединение успевает умереть.
      keepAliveInitialDelayMillis: 10000,
    },
    push: !environment.production && process.env.PAYLOAD_DB_PUSH === 'true',
    disableCreateDatabase: true,
    migrationDir: path.resolve(root, 'migrations'),
    prodMigrations: migrations,
  }),
  typescript: { outputFile: path.resolve(root, 'payload-types.ts') },
  logger: { options: { level: 'warn', redact: ['password', 'token', 'secret', 'connectionString', 'req.headers.authorization', 'req.headers.cookie'] } },
  onInit: async (payload) => {
    payload.db.pool.on('error', (error) => payload.logger.error({ err: error }, 'Ошибка простаивающего соединения БД'))
    if (process.env.CMS_MAINTENANCE === '1') return
    // CMS_ROLE: у реплик одна база, поэтому без роли каждая из трёх копий запускает
    // воркер рассылок и сиды трижды; фоновая работа остаётся только на primary.
    const role = process.env.CMS_ROLE ?? 'primary'
    const knownRole = role === 'primary' || role === 'web'
    if (!knownRole) payload.logger.warn(`Неизвестное значение CMS_ROLE «${role}», фоновые задачи работают как при primary`)
    const backgroundTasks = !knownRole || role === 'primary'
    if (!backgroundTasks) payload.logger.warn('CMS_ROLE=web: фоновые задачи выключены этой ролью')
    const prepareContent = process.env.NEXT_PHASE !== 'phase-production-build' && process.env.npm_lifecycle_event !== 'build' && !process.env.DATABASE_URL?.includes('://build:build@')
    // Кэш blocks/content у каждой реплики свой: подписка на NOTIFY сбрасывает соседние
    // копии после правки. Во время сборки базы нет, поэтому подписка только в runtime.
    if (prepareContent) startBlockContentCacheInvalidation(payload.db.pool)
    if (backgroundTasks && prepareContent) {
      try {
        const { ensureOpenDayContent } = await import('./seed/ensure-open-day-content')
        await ensureOpenDayContent(payload)
      } catch (error) {
        payload.logger.error({ err: error }, 'Не удалось подготовить поля страницы Дня открытых дверей')
      }
      try {
        const { ensureFamilyMortgageContent } = await import('./seed/ensure-family-mortgage-content')
        await ensureFamilyMortgageContent(payload)
      } catch (error) {
        payload.logger.error({ err: error }, 'Не удалось подготовить поля страницы семейной ипотеки')
      }
      const { startAutomationWorker } = await import('./automation/worker')
      startAutomationWorker(payload)
      if (process.env.CMS_RESTORE_MESSENGER_SESSIONS === '1') {
        void import('./messengers/gateway').then(gateway => gateway.restoreCompanyNumbers(payload)).catch(error => payload.logger.error({ err: error }, 'Не удалось восстановить рабочие номера мессенджеров'))
      }
      try {
        const { ensureManufacturePerson } = await import('./seed/ensure-manufacture-person')
        await ensureManufacturePerson(payload)
      } catch (error) {
        payload.logger.error({ err: error }, 'Не удалось подготовить блок «Персона» на странице производства')
      }
    }
    if (backgroundTasks && shouldSeedSite()) {
      try {
        const { ensureSiteStructure } = await import('./seed/ensure-site-structure')
        await ensureSiteStructure(payload)
      } catch (error) {
        payload.logger.error({ err: error }, 'Не удалось досоздать структуру сайта')
      }
    }
    if (backgroundTasks && prepareContent) {
      try {
        const { ensureIndependentReviewCovers } = await import('./seed/ensure-independent-review-covers')
        await ensureIndependentReviewCovers(payload)
      } catch (error) {
        payload.logger.error({ err: error }, 'Не удалось подготовить обложки независимого обзора')
      }
    }
  },
})
