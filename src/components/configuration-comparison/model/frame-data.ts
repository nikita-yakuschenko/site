import type { SpecificationValue, TechnicalElement, TechnicalMatrix } from './types'

// Источник: «Новые В2С Регламент КД (каркасные дома) Прекат».
// Описания по комплектациям живут в ячейках под «Входит», а не в иконке «i».
const yes = (displayValue = '', details: readonly string[] = []): SpecificationValue => ({
  status: 'included',
  completionLevel: null,
  displayValue,
  material: displayValue || null,
  technicalDetails: [...details],
  sourceStatus: 'confirmed',
  variant: null,
})
const no = (): SpecificationValue => ({ ...yes(), status: 'excluded' })
const row = (
  id: string,
  label: string,
  icon: string,
  values: [SpecificationValue, SpecificationValue, SpecificationValue],
): TechnicalElement => ({
  id,
  label,
  mobileLabel: label,
  icon,
  info: { title: label, summary: '', technicalFacts: [], qualifiers: [] },
  values: { low: values[0], middle: values[1], high: values[2] },
})

const startFrame = yes('', [
  'Пиломатериал естественной влажности.',
  'Обвязка: брус 150 × 200 мм.',
  'Лаги пола и перекрытий: доска 50 × 200 мм, шаг 600 мм.',
  'Каркас наружных стен и перегородок: доска 50 × 150 мм, шаг 600 мм.',
  'Высоты этажей по проекту.',
  'Для двухэтажных домов: временная строительная лестница.',
])
const warmFrame = yes('', [
  'Пиломатериал камерной сушки.',
  'Обвязка: пакет из 3 досок 50 × 200 мм.',
  'Лаги пола и перекрытий: доска 50 × 200 мм, шаг 600 мм.',
  'Каркас наружных стен и перегородок: доска 50 × 150 мм, шаг 600 мм.',
  'Высоты этажей по проекту.',
  'Для двухэтажных домов: временная строительная лестница.',
])

const startRoof = yes('', [
  'Стропильная система из доски естественной влажности 50 × 200 мм, шаг 600 мм или фермы на МЗП в зависимости от проекта.',
  'Обрешётка: доска 25 × 100 мм, шаг 450 мм.',
  'Контробрешётка: брус 50 × 50 мм, шаг 600 мм.',
  'Настил: крашеный профнастил 0,45 мм.',
  'Плёнка: Ондутис Smart SA115.',
])
const warmRoof = yes('', [
  'Стропильная система из доски камерной сушки 50 × 200 мм, шаг 600 мм или фермы на МЗП в зависимости от проекта.',
  'Обрешётка: доска 25 × 100 мм, шаг 450 мм.',
  'Контробрешётка: брус 50 × 50 мм, шаг 600 мм.',
  'Настил: крашеный профнастил 0,45 мм.',
  'Плёнка: Ондутис Smart SA115.',
])

const startFacade = yes('', [
  'Фасадная отделка: ОСБ 9 мм.',
  'В зависимости от проекта возможно комбинирование основного материала отделки с крашеным профнастилом 0,45 мм.',
  'Отделка карнизов и потолка крыльца: отсутствует.',
  'Настил пола крыльца: отсутствует.',
])
const warmFacade = yes('', [
  'Отделка фасадов и карнизов: имитация бруса, сорт АВ.',
  'В зависимости от проекта возможно комбинирование основного материала отделки с крашеным профнастилом 0,45 мм.',
  'Настил пола крыльца: палубная доска 35 мм.',
])

const startProtection = yes('', [
  'Ветрозащита стен: Ондутис PRO А120.',
  'Гидроизоляция фундамента: рубероид.',
  'Антисептирование: отсутствует.',
])
const warmProtection = yes('', [
  'Ветрозащита стен: Ондутис PRO А120.',
  'Гидроизоляция фундамента: рубероид.',
  'Антисептирование: лаги пола 1 этажа, обвязка и черновой пол.',
])

const insulation = yes('', [
  'Наружные стены: минеральная вата 150 мм.',
  'Пол, перекрытие и кровля: минеральная вата 200 мм.',
])
const windows = yes('Окна 1,0 × 1,2 м, количество по проекту.')
const doorWarm = yes('Металлическая входная дверь, неутеплённая.')
const doorLiving = yes('Металлическая входная дверь с терморазрывом.')
const terraceDoorWarm = yes('Деревянная филёнчатая дверь.')
const terraceDoorLiving = yes('Дверь ПВХ 0,8 × 2,0 м.')
const paintLiving = yes('2 слоя красками Текномикс (Текнос).')

const floorWarm = yes('', [
  'Черновой пол: доска 25 × 100 мм, шаг 150 мм.',
  'Настил этажей: доска 25 × 100 мм, шаг 100 мм.',
  'Материал камерной сушки.',
])
const floorLiving = yes('', [
  'ОСБ 12 мм по доске 20 × 90 мм, шаг 100 мм.',
  'Пиломатериал камерной сушки, строганый.',
  'Включает черновой пол тёплого контура.',
])

export const frameMatrix: TechnicalMatrix = {
  buildingTechnology: 'frame',
  label: 'Каркасный дом',
  packageIds: ['low', 'middle', 'high'],
  sections: [
    {
      id: 'structure',
      title: 'Конструкции дома',
      elements: [
        row('frame', 'Силовой каркас', 'wall', [startFrame, warmFrame, warmFrame]),
        row('roofing', 'Кровля', 'roof', [startRoof, warmRoof, warmRoof]),
        row('facade', 'Фасадная отделка', 'layers', [startFacade, warmFacade, warmFacade]),
        row('protection', 'Защита конструкций', 'layers', [startProtection, warmProtection, warmProtection]),
      ],
    },
    {
      id: 'thermal',
      title: 'Утепление, окна и двери',
      elements: [
        row('insulation', 'Утепление основных конструкций', 'layers', [no(), insulation, insulation]),
        row('windows', 'Окна', 'window', [no(), windows, windows]),
        row('doors', 'Входная дверь', 'door', [no(), doorWarm, doorLiving]),
        row('terraceDoors', 'Двери на террасу и балкон', 'door', [no(), terraceDoorWarm, terraceDoorLiving]),
        row('paint', 'Покраска фасадной деревянной отделки', 'layers', [no(), no(), paintLiving]),
      ],
    },
    {
      id: 'interior',
      title: 'Подготовка к внутренней отделке',
      elements: [
        row('floor', 'Основание пола', 'layers', [no(), floorWarm, floorLiving]),
        row('wallsFinish', 'Стены жилых помещений', 'wall', [no(), no(), yes('Гипрок Стронг 15 мм')]),
        row('bathroom', 'Стены санузлов', 'wall', [no(), no(), yes('Гипрок Стронг Аква 15 мм')]),
      ],
    },
  ],
}
