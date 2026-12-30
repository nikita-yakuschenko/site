import type { RegionCode } from "../regions";

/** Идентификаторы программ — расширение без переписывания UI. */
export type MortgageProgramId = "family39" | "family" | "it" | "rural" | "market";

export type MortgageProgram = {
  id: MortgageProgramId;
  label: string;
  /** Годовая ставка льготной части, доля (0.06 = 6%). */
  rate: number;
  /** Минимальный ПВ, доля от стоимости. */
  minDownPaymentPercent: number;
  minTermYears: number;
  maxTermYears: number;
  /** Льготный лимит по региону (₽). null — без льготного потолка. */
  subsidizedLimitByRegion: Record<RegionCode, number> | null;
  /** Максимальная сумма кредита (весь кредит) по региону. */
  maxLoanByRegion: Record<RegionCode, number>;
  /** Ставка сверх льготного лимита. */
  marketRate: number;
  allowCombined: boolean;
};

/** Государственная семейная 6% с лимитом и льготным периодом 15 лет. */
export function isClassicFamily(id: MortgageProgramId): boolean {
  return id === "family";
}

/** Семейные программы в калькуляторе на странице семейной ипотеки. */
export function isFamilyProgram(id: MortgageProgramId): boolean {
  return id === "family" || id === "family39";
}

/**
 * Программы, скрытые с публичных страниц. Карточки и калькулятор их не
 * показывают, прямые адреса остаются рабочими. Вернуть программу — убрать
 * id из списка.
 */
export const HIDDEN_MORTGAGE_PROGRAMS: readonly MortgageProgramId[] = ["it"];

export function isMortgageProgramHidden(id: string): boolean {
  return HIDDEN_MORTGAGE_PROGRAMS.some((hidden) => hidden === id);
}

/** Программа для калькулятора: скрытую заменяем семейной 3,9%. */
export function visibleMortgageProgramId(id: MortgageProgramId): MortgageProgramId {
  return isMortgageProgramHidden(id) ? "family39" : id;
}

/**
 * Числовая модель программ.
 * Маркетинговые тексты остаются в copy.familyMortgage;
 * ставки/лимиты для формул — здесь (единый источник для калькулятора и CTA проектов).
 */
export const MORTGAGE_PROGRAMS: readonly MortgageProgram[] = [
  {
    /* Субсидированная ставка застройщика на весь срок: без лимита льготной
       части и без перелома через 15 лет, как у государственной семейной. */
    id: "family39",
    label: "Семейная 3,9%",
    rate: 0.039,
    minDownPaymentPercent: 0.2,
    minTermYears: 1,
    maxTermYears: 30,
    subsidizedLimitByRegion: null,
    maxLoanByRegion: { nn: 15_000_000, msk: 30_000_000 },
    marketRate: 0.16,
    allowCombined: false,
  },
  {
    id: "family",
    label: "Семейная",
    rate: 0.06,
    minDownPaymentPercent: 0.2,
    minTermYears: 1,
    maxTermYears: 30,
    subsidizedLimitByRegion: { nn: 6_000_000, msk: 12_000_000 },
    maxLoanByRegion: { nn: 15_000_000, msk: 30_000_000 },
    marketRate: 0.16,
    allowCombined: true,
  },
  {
    id: "it",
    label: "IT",
    rate: 0.039,
    minDownPaymentPercent: 0.2,
    minTermYears: 1,
    maxTermYears: 30,
    /* Лимит один на всю страну: в отличие от семейной, где столица и
       область считаются отдельно, у IT льготная часть 9 млн и в Нижнем, и
       в Подмосковье. Здесь стояли семейные цифры — 6 и 12 млн. */
    subsidizedLimitByRegion: { nn: 9_000_000, msk: 9_000_000 },
    maxLoanByRegion: { nn: 18_000_000, msk: 18_000_000 },
    marketRate: 0.16,
    allowCombined: true,
  },
  {
    id: "rural",
    label: "Сельская",
    rate: 0.03,
    minDownPaymentPercent: 0.2,
    minTermYears: 1,
    /* Двадцать пять лет, а не тридцать: у сельской свой потолок срока, и
       общий тридцатилетний давал платёж, которого по программе не бывает. */
    maxTermYears: 25,
    subsidizedLimitByRegion: { nn: 6_000_000, msk: 6_000_000 },
    maxLoanByRegion: { nn: 6_000_000, msk: 6_000_000 },
    marketRate: 0.16,
    allowCombined: false,
  },
  {
    id: "market",
    label: "Рыночная",
    rate: 0.16,
    minDownPaymentPercent: 0.2,
    minTermYears: 1,
    maxTermYears: 30,
    subsidizedLimitByRegion: null,
    maxLoanByRegion: { nn: 30_000_000, msk: 50_000_000 },
    marketRate: 0.16,
    allowCombined: false,
  },
] as const;

export function getMortgageProgram(
  id: MortgageProgramId,
): MortgageProgram {
  const found = MORTGAGE_PROGRAMS.find((p) => p.id === id);
  if (!found) return MORTGAGE_PROGRAMS[0]!;
  return found;
}

export function subsidizedLimit(
  program: MortgageProgram,
  region: RegionCode,
  childrenCount = 1,
): number | null {
  if (!program.subsidizedLimitByRegion) return null;
  if (program.id === "family") {
    const count = Math.min(3, Math.max(1, Math.floor(childrenCount)));
    return (region === "msk" ? [12, 15, 18] : [6, 8, 10])[count - 1]! * 1_000_000;
  }
  return program.subsidizedLimitByRegion[region];
}

export function maxLoanAmount(
  program: MortgageProgram,
  region: RegionCode,
): number {
  return program.maxLoanByRegion[region];
}
