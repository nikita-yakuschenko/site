// Офлайн-конверсия «ДСП подписан»: сделка дошла до подписания договора и до любой следующей
// рабочей стадии воронки 0. Провальные стадии (sem=F) в конверсию не входят.
export const offlineConversionStages = [
  'UC_L2ILFH', // 130 ДСП подписан
  'UC_PEXHGH', // 140 Проектирование
  'UC_03C2D5', // 160 В производстве
  'UC_G53OJ9', // 170 Загрузить документы
  'UC_KSYQA5', // 180 Документы загружены
  'UC_0C1YQY', // 190 Объект проверен
  'UC_WGYTXO', // 200 Оплата поступила
  'WON', // 210 Дом построен, ДС поступили
] as const

export const offlineConversionCategoryId = 0

// Цель в Метрике — идентификатор цели «JavaScript-событие» с условием «совпадает»
// (docs: offline-conv, шаг 1). Одно имя работает в обоих счётчиках, цель заводится в каждом.
export const offlineConversionGoalDefault = 'dsp_signed'
export const offlineConversionGoalEnv = 'METRICA_OFFLINE_GOAL'
// Реальная отправка только по флагу: без него выгрузка считает и печатает отчёт.
export const offlineConversionSendEnv = 'METRICA_OFFLINE_SEND'
// Основное имя токена уже заведено в прод-окружении CMS; старое имя читается как запасное.
export const offlineConversionTokenEnv = 'METRIKA_ACCESS_TOKEN'
export const offlineConversionTokenFallbackEnv = 'METRICA_OFFLINE_TOKEN'

// Поля сделки, которые портал уже ведёт: сюда пишет сайт (счётчик) и amoCRM (идентификаторы).
export const metricaDealField = {
  counter: 'UF_CRM_DEAL_AMO_NWITVQFVUSFJBKTY',
  ymUid: 'UF_CRM_DEAL_AMO_WHRFJKVPRXAQRYKJ',
  clientId: 'UF_CRM_DCT_UID',
  yclid: 'UF_CRM_DEAL_AMO_NNVTSYFZBQHMIKMU',
} as const

export function offlineConversionGoal() {
  const value = (process.env[offlineConversionGoalEnv] || '').trim()
  return value || offlineConversionGoalDefault
}

export function offlineConversionToken() {
  return (process.env[offlineConversionTokenEnv] || process.env[offlineConversionTokenFallbackEnv] || '').trim()
}

export function offlineConversionSendingEnabled() {
  return (process.env[offlineConversionSendEnv] || '').trim() === '1'
}
