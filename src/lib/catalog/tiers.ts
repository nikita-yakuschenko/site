import { FRAME_TIERS } from './frame-tiers';
import type { CatalogTechnology, CatalogProject } from "./types";
import { configurationKeys } from './configuration-rules';

/**
 * Комплектации: три уровня, а не набор галочек.
 *
 * Дом продаётся готовыми наборами — «каркас», «каркас с кровлей, окнами и
 * фасадом», «дом по проекту». Состав материалов у всех проектов один и
 * тот же: его задаёт производство, а не конкретный дом. Поэтому описания
 * лежат здесь общим списком, а от проекта берётся только цена.
 *
 * Цены пока считаются от базовой цены проекта коэффициентами, снятыми с
 * «Барнхауса 73», где известны все три: 2 422 000 / 3 683 000 / 5 214 000
 * при базовой 3 650 000. Это заглушка до настоящего прайса — числа
 * правдоподобны, но не точны.
 */
/**
 * Пункт состава.
 *
 * Состав конструкции — это перечисление слоёв, а сплошным абзацем оно не
 * читается: в «Силовом каркасе» три узла, у каждого по пять материалов с
 * размерами. Поэтому пункт разложен: короткая мысль абзацем, узлы —
 * подзаголовками, материалы — списком.
 */
export type TierDetail = {
  title: string;
  /** Одна фраза о сути пункта. */
  lead?: string;
  /** Плоский список — когда узел один. */
  items?: readonly string[];
  /** Узлы со своими списками — когда их несколько. */
  groups?: readonly { title: string; items: readonly string[] }[];
};

export type ProjectTier = {
  id: string;
  name: string;
  /** Название в винительном падеже: «что входит в стандартную». */
  nameAcc: string;
  lead: string;
  /** Множитель к базовой цене проекта. */
  factor: number;
  /** Доступна ли комплектация в ипотеку. У стартовой дома нет — банк
   *  кредитует дом, а не каркас, — и платёж для неё не показывается. */
  mortgage: boolean;
  includesTitle?: string;
  includes: readonly string[];
  /** Пункты, которые идут подарком: перечисляются последними и помечены
   *  отдельно — иначе теряются в общем списке галочек. */
  gifts?: readonly string[];
  details: readonly TierDetail[];
};

export const PROJECT_TIERS: readonly ProjectTier[] = [
  {
    id: "low",
    name: "Стартовая",
    nameAcc: "стартовую",
    lead: "Основа дома. Силовой каркас с утеплением из сухой строганой доски. Изготавливаем на своём производстве.",
    factor: 0.663,
    mortgage: false,
    includes: ["Силовой каркас", "Доставка и сборка"],
    details: [
      {
        title: "Силовой каркас",
        lead: "Панели изготавливаются на производстве и приходят на участок готовыми.",
        groups: [
          {
            title: "Стеновые панели",
            items: [
              "Стойки 45×140 мм",
              "Утеплитель 150 мм",
              "Лист GTS 12,5 мм снаружи - жёсткость и ветрозащита",
              "Контрбрус 45 мм - вентиляция фасада",
            ],
          },
          {
            title: "Кровельные панели и фермы",
            items: [
              "Стропильная доска 190 мм",
              "Утепление 200 мм",
              "Пароизоляция изнутри, ветрозащита снаружи",
              "Контробрешётка 45 мм и обрешётка 20 мм - вентиляционный зазор",
            ],
          },
          {
            title: "Цокольные панели",
            items: [
              "Доска 190 мм, утеплитель 200 мм",
              "Ветрозащитная плёнка снизу",
              "Пароизоляция 200 мкм",
              "ОСП 22 мм сверху - основание под любое напольное покрытие",
            ],
          },
        ],
      },
      {
        title: "Доставка и сборка",
        lead: "Включены в стоимость дома. Все работы на участке выполняют специалисты Авангард Строй.",
        items: [
          "Нижний Новгород и область - в радиусе 50 км от города",
          "Москва и область - в радиусе 50 км от города",
          "За пределами этих зон доставка считается отдельно",
        ],
      },
    ],
  },
  {
    id: "middle",
    name: "Стандартная",
    nameAcc: "стандартную",
    lead: "Завершённый образ дома. Силовой каркас, кровля, окна и входные двери, наружная отделка.",
    factor: 1,
    mortgage: true,
    includes: [
      "Силовой каркас",
      "Кровля",
      "Окна 1×1,2 м",
      "Технические входные двери",
      "Доставка и сборка",
    ],
    gifts: ["Наружная отделка"],
    details: [
      {
        title: "Кровля",
        lead: "Покрытие по проекту.",
        items: [
          "Профилированный лист или металлочерепица",
          "Металл 0,45 мм с заводским покрытием",
        ],
      },
      {
        title: "Окна и входные двери",
        groups: [
          {
            title: "Окна",
            items: [
              "Размер 1×1,2 м",
              "Профиль Rehau 70 мм",
              "Двухкамерный мультифункциональный стеклопакет",
            ],
          },
          {
            title: "Входная дверь",
            items: [
              "Металлическая, с терморазрывом",
              "Не промерзает и не собирает конденсат в мороз",
            ],
          },
        ],
      },
      {
        title: "Наружная отделка",
        lead: "Материал зависит от проекта.",
        items: [
          "Планкен, имитация бруса или профилированный лист",
          "Дерево окрашивается на окрасочных станках - без подтёков и пропусков",
        ],
      },
    ],
  },
  {
    id: "high",
    name: "Проектная",
    nameAcc: "проектную",
    lead: "Архитектура дома выполнена согласно проекту: большие окна, терраса и внутренняя отделка стен.",
    factor: 1.416,
    mortgage: true,
    includes: [
      "Силовой каркас",
      "Кровля",
      "Окна по проекту",
      "Входные двери по проекту",
      "Отделка стен гипсокартоном",
      "Доставка и сборка",
    ],
    gifts: ["Наружная отделка", "Терраса"],
    details: [
      {
        title: "Окна по проекту",
        lead: "Остекление такое, как нарисовано на фасадах, а не типового размера.",
        items: [
          "Размеры согласно проекту",
          "Профиль Rehau 70 мм",
          "Мультифункциональный стеклопакет",
        ],
      },
      {
        title: "Внутренняя отделка стен",
        items: [
          "Гипсокартон 15 мм - база под обои или покраску",
          "Перегородки утепляются в толщину каркаса",
          "Межэтажные перекрытия утепляются в толщину каркаса",
        ],
      },
      {
        title: "Терраса",
        lead: "Выполняется согласно проекту и продолжает архитектуру дома.",
        items: [
          "Настил - палубная доска",
          "Все элементы окрашены на станках",
        ],
      },
    ],
  },
];

const TURNKEY_TIER: ProjectTier = {
  id: 'high', name: 'Под ключ', nameAcc: 'комплектацию под ключ', factor: 0, mortgage: true,
  lead: 'Чистовая отделка стен, потолков и пола, в ванной — керамогранит, подключены инженерные коммуникации и электрика. Вам остаётся только выбрать мебель.',
  includes: ['Силовой каркас', 'Кровля', 'Окна по проекту; входные двери', 'Наружная отделка', 'Чистовая отделка стен и потолков: имитация бруса из доски камерной сушки', 'Чистовой настил пола — ламинат', 'Отделка стен и пола ванной комнаты керамогранитом', 'Электрика, водоснабжение, канализация, вентиляция и отопление', 'Терраса', 'Доставка и сборка'],
  details: [],
};

// Modular public ladder reuses panel middle/high content under low/middle keys, then turnkey as high.
export const MODULAR_TIERS: readonly ProjectTier[] = [
  { ...PROJECT_TIERS[1]!, id: 'low', name: 'Стандартная', nameAcc: 'стандартную', mortgage: true },
  { ...PROJECT_TIERS[2]!, id: 'middle', name: 'Проектная', nameAcc: 'проектную', mortgage: true },
  TURNKEY_TIER,
];

export const tierDefinitions = PROJECT_TIERS;
export const tierDefinitionsForTechnology = (technology: CatalogTechnology) =>
  technology === 'frame' ? FRAME_TIERS : technology === 'modular' ? MODULAR_TIERS : PROJECT_TIERS;

// price / regionalPrices = безнал (ипотека). specialPrice / regionalSpecialPrices = нал (экран комплектаций).
export type PricedTier = ProjectTier & { price: number; regionalPrices?: Partial<Record<'nn' | 'msk', number>>; specialPrice?: number; regionalSpecialPrices?: Partial<Record<'nn' | 'msk', number>> };

export const hasSpecialTierPrice = (_tier: PricedTier) => false;
export const mortgageTierPrice = (tier: PricedTier) => typeof tier.price === 'number' && Number.isFinite(tier.price) && tier.price > 0 ? tier.price : 0
export const displayedTierPrice = (tier: PricedTier) => {
  const cash = typeof tier.specialPrice === 'number' && Number.isFinite(tier.specialPrice) && tier.specialPrice > 0 ? tier.specialPrice : 0
  return cash > 0 ? cash : mortgageTierPrice(tier)
}

export function tiersForRegion(tiers: readonly PricedTier[], region: 'nn' | 'msk'): PricedTier[] {
  return tiers.map(tier => ({
    ...tier,
    price: tier.regionalPrices ? tier.regionalPrices[region] ?? 0 : tier.price,
    specialPrice: tier.regionalSpecialPrices ? tier.regionalSpecialPrices[region] : tier.specialPrice,
  }))
}

/** Цена комплектации округляется до тысяч: до рубля её всё равно считает
 *  инженер после выезда, а «2 419 950 ₽» обещает несуществующую точность. */
export function tiersForProject(project: CatalogProject): PricedTier[] | null {
  if (project.technology === 'frame') return FRAME_TIERS.map(tier => ({ ...tier, price: tier.id === 'middle' ? project.priceAmount ?? 0 : 0, ...(tier.id === 'middle' && project.regionalPrices ? { regionalPrices: project.regionalPrices } : {}) }));
  const base = project.priceAmount;
  if (!base) return null;
  return configurationKeys(project.technology === 'modular').map(key => tierDefinitionsForTechnology(project.technology).find(tier => tier.id === key)!).map((tier) => ({
    ...tier,
    price: Math.round((base * tier.factor) / 1000) * 1000,
  }));
}
