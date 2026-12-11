"use client";
import './mortgage-calculator.css';
import { useRegionCode } from "./region-bootstrap";

import Link from "next/link";
import { IconPencil } from "@tabler/icons-react";
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { trackEvent } from "../consent/analytics";
import type { CatalogProject, CatalogTechnology } from "../lib/catalog/types";
import { tiersForRegion, type PricedTier } from "../lib/catalog/tiers";
import {
  defaultTierForTechnology,
  DEFAULT_TIER,
  readTier,
  subscribeTier,
  writeTier,
} from "../lib/catalog/tier-selection";
import { MortgageRegionPicker } from "./mortgage-region-picker";
import { isItMortgageRegionEligible, mortgageRegionGroup } from "./mortgage-regions";
import { RangeSlider } from "./range-slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { formatRub } from "../lib/locale";
import { SITE } from "../lib/site";
import { copy, projectsInSeries } from "../lib/copy";
import {
  calculateMaxPropertyPrice,
  calculateMortgage,
  catalogHrefWithMaxPrice,
  getEligibleProjects,
  getMortgageProgram,
  isClassicFamily,
  isFamilyProgram,
  MORTGAGE_PROGRAMS,
  type MortgageProgramId,
} from "../lib/mortgage";
import { IconArrowUpRight } from "@tabler/icons-react";
import { LeadReveal } from "./lead-reveal";
import { ProjectCard } from "./project-card";
import "./mortgage-family.css";

const t = copy.mortgageCalc;

type Mode = "payment" | "budget";

const PRICE_MIN = 2_500_000;
const PRICE_MAX = 30_000_000;
const PAY_MIN = 15_000;
const PAY_MAX = 250_000;
/* Стартовая стоимость на ипотечных страницах: ориентир по ходовым домам. */
const DEFAULT_PROPERTY_PRICE = 4_700_000;

const DOWN_PERCENT_PILLS = [20, 30, 50] as const;
const TERM_YEAR_PILLS = [10, 15, 20, 25, 30] as const;

type FieldPill = { value: number; label: string; active?: boolean };

/** Доля → строка для поля: 0.163 → «16,3». Без знака процента: он стоит
 *  в разметке отдельно и не попадает под редактирование. */
function formatRateValue(rate: number): string {
  const pct = rate * 100;
  return Number.isInteger(pct)
    ? String(pct)
    : pct.toFixed(2).replace(/0$/, "").replace(".", ",");
}

/** Строка поля → доля. Пустая или бессмысленная строка даёт undefined, и
 *  расчёт идёт по ставке программы: обнулять платёж на полпути к числу
 *  незачем. Потолок — 99: три знака в поле фиксируют его ширину. */
function parseRate(value: string): number | undefined {
  const pct = Number(value.replace(",", "."));
  if (!Number.isFinite(pct) || pct <= 0 || pct > 99) return undefined;
  return pct / 100;
}

/** Оставляет только цифры и одну запятую, не больше двух знаков после
 *  неё: банки объявляют и сотые — 15,99 встречается не реже 16,3. */
function cleanRateInput(value: string): string {
  const digits = value.replace(/[^\d,.]/g, "").replace(".", ",");
  const [whole = "", fraction] = digits.split(",");
  const head = whole.slice(0, 2);
  if (fraction === undefined) return head;
  return `${head},${fraction.slice(0, 2)}`;
}

function formatRate(rate: number): string {
  const pct = rate * 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1).replace(".", ",")}%`;
}

function displayMoney(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  return Math.round(value).toLocaleString("ru-RU");
}


function maxDigits(max: number): number {
  return String(Math.floor(Math.max(0, max))).length;
}

/** Знаков в самом длинном значении поля: цифры плюс пробелы между разрядами. */
function fieldWidthInChars(max: number): number {
  const digits = maxDigits(max);
  return digits + Math.floor((digits - 1) / 3);
}

export function MortgageCalculator({
  projects,
  initialPropertyPrice,
  initialProgramId = "family39",
  showMatches = true,
  projectTiers,
  showEyebrow = true,
  project,
}: {
  projects: CatalogProject[];
  initialPropertyPrice?: number;
  initialProgramId?: MortgageProgramId;
  /** На карточке конкретного дома бюджет уже задан его ценой: подбор
   *  других проектов там не нужен, остаётся только сам расчёт. */
  showMatches?: boolean;
  /** На странице проекта калькулятор привязан к ипотечным комплектациям. */
  projectTiers?: readonly PricedTier[];
  /** На страницах ипотечных программ заголовок уже сам называет блок. */
  showEyebrow?: boolean;
  /** Дом, к которому относится расчёт. Нужен заявке с мобильной кнопки. */
  project?: { id: string; name: string; technology?: CatalogTechnology };
}) {
  const siteRegion = useRegionCode();
  const [constructionRegion, setConstructionRegion] = useState<string | null>(null);
  const constructionRegionName = constructionRegion ?? (siteRegion === "msk" ? "Московская область" : "Нижегородская область");
  const region = mortgageRegionGroup(constructionRegionName);
  const [childrenCount, setChildrenCount] = useState(1);
  const tierLabelId = useId();
  const lead = showMatches
    ? t.lead
    : "Настройте условия и узнайте ежемесячный платёж.";
  const fromTier = project?.technology ? defaultTierForTechnology(project.technology) : DEFAULT_TIER;
  const selectedTierId = useSyncExternalStore(
    subscribeTier,
    readTier,
    () => fromTier,
  );
  const mortgageTiers = projectTiers ? tiersForRegion(projectTiers, siteRegion).filter((tier) => tier.mortgage) : undefined;
  const selectedTier = mortgageTiers?.find((tier) => tier.id === selectedTierId)
    ?? mortgageTiers?.[0];
  /* Форма заявки проявляется на месте карточки результата. */
  const fm = copy.familyMortgage;
  const [mode, setMode] = useState<Mode>("payment");
  const [programId, setProgramId] =
    useState<MortgageProgramId>(initialProgramId);
  const program = getMortgageProgram(programId);
  const itRegionUnavailable = programId === "it" && !isItMortgageRegionEligible(constructionRegionName);
  /* Семейная страница: и 3,9%, и государственная 6% — один контекст UI. */
  const showFamilyDetails = isFamilyProgram(initialProgramId);
  const isFamily39 = programId === "family39";
  const resultCtaLabel = isFamily39 ? t.approvalCta : t.resultCta;

  const [propertyPrice, setPropertyPrice] = useState(
    () => (selectedTier && selectedTier.price > 0 ? selectedTier.price : initialPropertyPrice) ?? DEFAULT_PROPERTY_PRICE,
  );
  const [comfortPayment, setComfortPayment] = useState(60_000);
  const [downPayment, setDownPayment] = useState(() => {
    const price = (selectedTier && selectedTier.price > 0 ? selectedTier.price : initialPropertyPrice) ?? DEFAULT_PROPERTY_PRICE;
    return Math.round(price * program.minDownPaymentPercent);
  });
  const [termYears, setTermYears] = useState(program.maxTermYears);
  const tierSnapshot = selectedTier ? `${siteRegion}:${selectedTier.id}:${selectedTier.price}` : '';
  const [seenTierId, setSeenTierId] = useState(tierSnapshot);
  if (selectedTier && seenTierId !== tierSnapshot) {
    setSeenTierId(tierSnapshot);
    if (selectedTier.price > 0) {
      setPropertyPrice(selectedTier.price);
      setDownPayment(Math.round(selectedTier.price * 0.2));
    }
  }
  /* Своя ставка — только у рыночной: государственной ставки там нет, её
     называет банк, и человек приходит с конкретным предложением на руках.
     У льготных программ ставка задана программой, и менять её нельзя.

     Хранится строкой, а не числом: в ней набирают «16,3», и промежуточные
     «16,» при вводе — нормальное состояние, которое число не выражает. */
  const [rateInput, setRateInput] = useState(() =>
    formatRateValue(program.rate),
  );

  /* Программа сменилась — поле ставки берёт её значение. Сверка идёт в
     рендере, а не эффектом: setState внутри эффекта тянет лишний проход
     отрисовки, и React об этом предупреждает. */
  const [seenRate, setSeenRate] = useState(program.rate);
  if (seenRate !== program.rate) {
    setSeenRate(program.rate);
    setRateInput(formatRateValue(program.rate));
  }

  const editableRate = programId === "market";
  const rateOverride = editableRate ? parseRate(rateInput) : undefined;
  const isProjectCalculator = Boolean(projectTiers);
  /* В карточке проекта рыночная часть комбо считается по ставке, которая
     показана в переключателе «Рыночная». Основной калькулятор сохраняет
     собственные банковские параметры программы. */
  const projectCombinedMarketRate = isProjectCalculator
    ? getMortgageProgram("market").rate
    : undefined;

  const opened = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onOpen = useEffectEvent(() => {
    if (opened.current) return;
    opened.current = true;
    trackEvent({ type: "mortgage_calculator_open", program: programId });
  });

  useEffect(() => {
    onOpen();
  }, [onOpen]);

  /* Взнос и срок подтягиваются к границам программы прямо в рендере.
     Эффектом это давало лишний проход отрисовки: сначала показывалось
     значение вне границ, и только потом исправленное. Проверка сходится с
     первого раза, потому что после поправки условие уже ложно. */
  const minDownPayment = Math.round(propertyPrice * program.minDownPaymentPercent);
  if (downPayment < minDownPayment && (mode === "payment" || !isClassicFamily(programId))) {
    setDownPayment(minDownPayment);
  }

  const boundedTerm = Math.min(
    program.maxTermYears,
    Math.max(program.minTermYears, termYears),
  );
  if (boundedTerm !== termYears) setTermYears(boundedTerm);

  const paymentResult = useMemo(
    () =>
      calculateMortgage({
        programId,
        region,
        propertyPrice,
        downPayment,
        termYears,
        rateOverride,
        combinedMarketRateOverride: projectCombinedMarketRate,
        childrenCount,
      }),
    [
      programId,
      region,
      propertyPrice,
      downPayment,
      termYears,
      rateOverride,
      projectCombinedMarketRate,
      childrenCount,
    ],
  );

  const budgetPack = useMemo(
    () =>
      calculateMaxPropertyPrice({
        programId,
        region,
        rateOverride,
        monthlyPayment: comfortPayment,
        downPayment,
        termYears,
        combinedMarketRateOverride: projectCombinedMarketRate,
        childrenCount,
      }),
    [
      programId,
      region,
      comfortPayment,
      downPayment,
      termYears,
      rateOverride,
      projectCombinedMarketRate,
      childrenCount,
    ],
  );

  const activeResult =
    mode === "payment" ? paymentResult : budgetPack.result;
  const budgetPrice =
    mode === "budget" ? budgetPack.maxPropertyPrice : propertyPrice;

  /* Снимок расчёта уходит вместе с заявкой: что человек накрутил и на чём
     остановился. Разговор начинается не с «а что вы там считали?». */
  const leadMeta = useMemo(
    () => ({
      calc_mode: mode,
      program: programId,
      property_price: Math.round(budgetPrice),
      down_payment: Math.round(downPayment),
      term_years: termYears,
      monthly_payment: Math.round(activeResult.monthlyPayment),
      loan_amount: Math.round(activeResult.loanAmount),
      is_combined: activeResult.isCombined,
      construction_region: constructionRegionName,
      children_count: isClassicFamily(programId) ? childrenCount : undefined,
      subsidy_months: activeResult.subsidyMonths,
      remaining_after_subsidy: activeResult.remainingAfterSubsidy,
      parts: activeResult.parts.map((part) => ({
        kind: part.kind,
        principal: Math.round(part.principal),
        rate: part.annualRate,
      })),
    }),
    [mode, programId, budgetPrice, downPayment, termYears, activeResult, constructionRegionName, childrenCount],
  );

  const eligible = useMemo(
    () => getEligibleProjects(projects, budgetPrice, 3),
    [projects, budgetPrice],
  );

  /* Обычные функции, а не useEffectEvent: зовут их из обработчика события
     через отложенный таймер, а не из эффекта, и правило хуков такой вызов
     запрещает. Поведение при этом то же: таймер сбрасывается на каждое
     изменение, и срабатывает замыкание последней отрисовки, то есть с
     самыми свежими значениями. */
  const trackParamsChanged = () => {
    trackEvent({
      type: "mortgage_parameters_changed",
      program: programId,
      property_price: Math.round(
        mode === "payment" ? propertyPrice : budgetPack.maxPropertyPrice,
      ),
      down_payment: Math.round(downPayment),
      term: termYears,
      monthly_payment: Math.round(
        mode === "payment"
          ? paymentResult.monthlyPayment
          : comfortPayment,
      ),
      available_budget: Math.round(budgetPack.maxPropertyPrice),
      mode,
    });
  };

  const trackCompleted = () => {
    trackEvent({
      type: "mortgage_calculation_completed",
      program: programId,
      property_price: Math.round(
        mode === "payment" ? propertyPrice : budgetPack.maxPropertyPrice,
      ),
      down_payment: Math.round(downPayment),
      term: termYears,
      monthly_payment: Math.round(activeResult.monthlyPayment),
      available_budget: Math.round(budgetPack.maxPropertyPrice),
      mode,
    });
  };

  function scheduleAnalytics(nextProgram = programId, nextRegion = constructionRegionName) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (itRegionUnavailable || (nextProgram === "it" && !isItMortgageRegionEligible(nextRegion))) return;
    debounceRef.current = setTimeout(() => {
      trackParamsChanged();
      trackCompleted();
    }, 450);
  }

  function selectProgram(id: MortgageProgramId) {
    setProgramId(id);
    /* Субсидированная 3,9% считается на полный срок — сразу ставим 30 лет. */
    if (id === "family39") setTermYears(30);
    trackEvent({ type: "mortgage_program_selected", program: id });
    scheduleAnalytics(id);
  }

  const downPercent =
    propertyPrice > 0 ? (downPayment / propertyPrice) * 100 : 0;
  const minDown = Math.round(propertyPrice * program.minDownPaymentPercent);
  const minDownPct = Math.round(program.minDownPaymentPercent * 1000) / 10;

  const downPills: FieldPill[] =
    mode === "payment"
      ? DOWN_PERCENT_PILLS.filter((pct) => pct >= minDownPct).map((pct) => ({
          value: Math.round((propertyPrice * pct) / 100),
          label: `${pct}%`,
          active: Math.abs(downPercent - pct) < 0.6,
        }))
      : [];

  const termPills: FieldPill[] = TERM_YEAR_PILLS.filter(
    (y) => y >= program.minTermYears && y <= program.maxTermYears,
  ).map((y) => ({
    value: y,
    label: `${y} ${t.years}`,
    active: termYears === y,
  }));

  const displayRate = formatRate(
    activeResult.isCombined
      ? program.rate
      : (activeResult.parts[0]?.annualRate ?? program.rate),
  );
  const tierSelector = mortgageTiers ? (
    <div className="mortgage-calc__tier-picker" style={{ '--mortgage-tier-count': mortgageTiers.length } as React.CSSProperties}>
      <span id={tierLabelId} className="mortgage-calc__tier-label">Комплектация:</span>
      <div className="mortgage-calc__modes mortgage-calc__modes--tiers" role="tablist" aria-labelledby={tierLabelId}>
        {mortgageTiers.map(tier => (
          <button key={tier.id} type="button" role="tab" aria-selected={tier.id === selectedTier?.id}
            className={tier.id === selectedTier?.id ? 'mortgage-calc__mode is-active' : 'mortgage-calc__mode'}
            onClick={() => { writeTier(tier.id); if (tier.price > 0) scheduleAnalytics(); }}>
            {tier.name}
          </button>
        ))}
      </div>
    </div>
  ) : null;
  if (projectTiers && (!selectedTier || selectedTier.price <= 0)) return (
    <section className="section section--muted mortgage-calc mortgage-calc--project" data-cms-block="MortgageCalculator" id="mortgage-calc" aria-labelledby="mortgage-calc-title">
      <div className="section__inner">
        <header className="mortgage-calc__head"><h2 id="mortgage-calc-title">Расчёт ипотеки</h2><p className="mortgage-calc__lead">{lead}</p></header>
        <div className="mortgage-calc__panel"><div className="mortgage-calc__controls">
          {tierSelector}
          <p role="status">{selectedTier ? `Комплектация «${selectedTier.name}»: цена для выбранного региона уточняется.` : 'Для выбранного региона стоимость дома уточняется.'} Расчёт станет доступен после определения цены.</p>
        </div></div>
      </div>
    </section>
  );
  return (
    <section
      className={
        isProjectCalculator
          ? "section section--muted mortgage-calc mortgage-calc--project"
          : "section section--muted mortgage-calc"
      }
      id="mortgage-calc"
      data-cms-block="MortgageCalculator"
      aria-labelledby="mortgage-calc-title"
    >
      <div className="section__inner">
        {/* Заголовок вынесен из панели в шапку секции. Колонкой он забирал
            треть ширины у полей и результата, а сам стоял почти пустым. */}
        <header className="mortgage-calc__head">
          {showEyebrow ? <p className="eyebrow">{t.eyebrow}</p> : null}
          <h2 id="mortgage-calc-title">
            {projectTiers ? "Расчёт ипотеки" : t.heading}
          </h2>
          <p className="mortgage-calc__lead">{lead}</p>
        </header>

        <div className="mortgage-calc__panel">
          <div className="mortgage-calc__controls">
            <div className={`mortgage-calc__toolbar${showFamilyDetails ? " mortgage-calc__toolbar--family" : ""}`}>
            {mortgageTiers ? (
              tierSelector
            ) : (
              <div
                className="mortgage-calc__modes"
                role="tablist"
                aria-label={t.heading}
              >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "payment"}
                className={
                  mode === "payment"
                    ? "mortgage-calc__mode is-active"
                    : "mortgage-calc__mode"
                }
                onClick={() => {
                  setMode("payment");
                  scheduleAnalytics();
                }}
              >
                {t.modePayment}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "budget"}
                disabled
                className="mortgage-calc__mode mortgage-calc__mode--soon"
              >
                {t.modeBudget}
                <span className="mortgage-calc__soon">Скоро</span>
              </button>
              </div>
            )}

            {showFamilyDetails ? <div className="mortgage-calc__family-options">
              <span className={`mortgage-calc__select-slot mortgage-calc__select-slot--children${!isClassicFamily(programId) ? " is-hidden" : ""}`}>
                <Select value={String(childrenCount)} disabled={!isClassicFamily(programId)} onValueChange={(value) => { setChildrenCount(Number(value)); scheduleAnalytics(); }}>
                  <SelectTrigger aria-label="Количество детей"><SelectValue>{childrenCount === 1 ? '1 ребёнок' : childrenCount === 2 ? '2 ребёнка' : '3+ детей'}</SelectValue></SelectTrigger>
                  <SelectContent className="mortgage-calc__select-content">
                    <SelectItem value="1">1 ребёнок</SelectItem>
                    <SelectItem value="2">2 ребёнка</SelectItem>
                    <SelectItem value="3">3 и более детей</SelectItem>
                  </SelectContent>
                </Select>
              </span>
              <span className={`mortgage-calc__select-slot mortgage-calc__select-slot--region${programId === "market" || programId === "rural" ? " is-hidden" : ""}`}>
                <MortgageRegionPicker value={constructionRegionName} onChange={value => { setConstructionRegion(value); scheduleAnalytics(programId, value); }} />
              </span>
            </div> : null}
            </div>

            <fieldset className="mortgage-calc__programs" aria-label={t.programLabel}>
              <div className="mortgage-calc__program-list">
                {MORTGAGE_PROGRAMS.filter((p) => p.id !== "rural").map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={
                      p.id === programId
                        ? "mortgage-calc__program is-active"
                        : "mortgage-calc__program"
                    }
                    onClick={() => selectProgram(p.id)}
                  >
                    <span>{p.id === "family39" ? "Семейная" : p.label}</span>
                    <strong>
                      {p.id === "family39" ? formatRate(p.rate) : `от ${formatRate(p.rate)}`}
                    </strong>
                  </button>
                ))}
              </div>
            </fieldset>

            {mode === "payment" ? (
              <CalcField
                label={t.propertyPrice}
                suffix="руб."
                value={propertyPrice}
                min={PRICE_MIN}
                max={PRICE_MAX}
                step={50_000}
                onChange={(v) => {
                  setPropertyPrice(v);
                  scheduleAnalytics();
                }}
                /* Пустая строка пилюль резервируется и здесь. Соседняя
                   плитка в ряду их имеет, и без резерва содержимое двух
                   плиток распределялось по высоте по-разному: бегунки
                   вставали на разных уровнях. */
                pillsSlot
              />
            ) : (
              <CalcField
                label={t.comfortPayment}
                suffix={t.perMonth}
                value={comfortPayment}
                min={PAY_MIN}
                max={PAY_MAX}
                step={1_000}
                onChange={(v) => {
                  setComfortPayment(v);
                  scheduleAnalytics();
                }}
                pillsSlot
              />
            )}

            <CalcField
              label={t.downPayment}
              suffix="руб."
              value={downPayment}
              min={mode === "payment" ? minDown : Math.round(500_000)}
              max={
                mode === "payment"
                  ? Math.max(minDown, propertyPrice - 50_000)
                  : 12_000_000
              }
              step={10_000}
              widthFrom={PRICE_MAX}
              onChange={(v) => {
                setDownPayment(v);
                scheduleAnalytics();
              }}
              /* Доля идёт перед суммой: она отвечает на вопрос «сколько
                 вносим», а рубли уточняют. В обратном порядке глаз читал
                 число и возвращался к проценту. */
              leading={
                <span className="mortgage-calc__tile-pct">
                  {mode === "payment" && Number.isFinite(downPercent)
                    ? `${Math.round(downPercent * 10) / 10}%`
                    : "\u00a0"}
                </span>
              }
              pills={downPills}
              pillsSlot
            />

            <CalcField
              label={t.term}
              suffix={t.years}
              value={termYears}
              min={program.minTermYears}
              max={program.maxTermYears}
              step={1}
              onChange={(v) => {
                setTermYears(v);
                scheduleAnalytics();
              }}
              pills={termPills}
            />
          </div>

          <aside
            className={
              isProjectCalculator
                ? "mortgage-calc__result mortgage-calc__result--project"
                : "mortgage-calc__result"
            }
          >
            {itRegionUnavailable ? (
              <p className="mortgage-calc__disclaimer" role="status">
                ИТ-ипотека недоступна для строительства в Москве и Санкт-Петербурге. Если участок в Московской или Ленинградской области, выберите область.
              </p>
            ) : isProjectCalculator ? (
              <LeadReveal variant="panel" data-cms-content-connected formId="mortgage-calculator" siteId={SITE.id}
                label={resultCtaLabel} heading={resultCtaLabel} submitLabel={resultCtaLabel}
                projectExternalId={project?.id}
                meta={{ ...leadMeta, ...(project ? { project: project.name } : {}), ...(selectedTier ? { tier: selectedTier.name } : {}) }}
                classes={{ root: 'mortgage-calc__reveal mortgage-calc__reveal--project', copy: 'mortgage-calc__reveal-copy', slot: 'mortgage-calc__reveal-slot', card: 'mortgage-calc__reveal-card' }}
                formIntro={<div className="mortgage-calc__quote-summary">
                  {project?.name ? <p className="mortgage-calc__quote-name">{project.name}</p> : null}
                  <p className="mortgage-calc__quote-rate">
                    {isFamily39
                      ? `Семейная ипотека под ${displayRate}`
                      : `${program.label} ипотека под ${displayRate}`}
                  </p>
                  <p className="mortgage-calc__quote-pay">Платёж от {formatRub(Math.round(paymentResult.monthlyPayment))}/мес</p>
                </div>}>
                <div className="mortgage-calc__project-payment">
                  <p className="mortgage-calc__hero-num">
                    {formatRub(Math.round(paymentResult.monthlyPayment))}
                  </p>
                  <p className="mortgage-calc__hero-label">{isClassicFamily(programId) && termYears > 15 ? "Платёж в первые 15 лет" : t.paymentSub}</p>
                </div>
                <dl className="mortgage-calc__receipt">
                  <div>
                    <dt>Стоимость дома</dt>
                    <span aria-hidden="true" />
                    <dd>{formatRub(Math.round(propertyPrice))}</dd>
                  </div>
                  <div>
                    <dt>Первый взнос</dt>
                    <span aria-hidden="true" />
                    <dd>{formatRub(Math.round(downPayment))}</dd>
                  </div>
                </dl>
                {isFamily39 ? (
                  <div
                    className="mortgage-calc__approval mortgage-calc__approval--project"
                    aria-label={`${t.approvalLabel} ${t.approvalRate}`}
                  >
                    <strong className="mortgage-calc__approval-rate">{t.approvalRate}</strong>
                    <span className="mortgage-calc__approval-label">{t.approvalLabel}</span>
                  </div>
                ) : null}
              </LeadReveal>
            ) : (
              <>
            {/* Форма раскрывается по своей высоте тем же блоком, что и в комплектациях. */}
            <LeadReveal variant="panel" data-cms-content-connected
              formId="mortgage-calculator"
              siteId={SITE.id}
              label={resultCtaLabel}
              heading={fm.formHeading}
              submitLabel={resultCtaLabel}
              meta={leadMeta}
              buttonClassName="btn btn-yellow mortgage-calc__result-cta"
              formIntro={<div className="mortgage-calc__quote-summary">
                <p className="mortgage-calc__quote-rate">
                  {isFamily39
                    ? `Семейная ипотека под ${displayRate}`
                    : `${program.label} ипотека под ${displayRate}`}
                </p>
                <p className="mortgage-calc__quote-pay">{mode === 'payment' ? `Платёж от ${formatRub(Math.round(activeResult.monthlyPayment))}/мес` : `Стоимость дома до ${formatRub(Math.round(budgetPack.maxPropertyPrice))}`}</p>
              </div>}
              classes={{
                root: "mortgage-calc__reveal",
                copy: "mortgage-calc__reveal-copy",
                slot: "mortgage-calc__reveal-slot",
                card: "mortgage-calc__reveal-card",
              }}
            >
            <p className="mortgage-calc__hero-num">
              {mode === "payment"
                ? formatRub(Math.round(activeResult.monthlyPayment))
                : formatRub(Math.round(budgetPack.maxPropertyPrice))}
            </p>
            <p className="mortgage-calc__hero-label">
              {mode === "payment"
                ? isClassicFamily(programId) && termYears > 15 ? "Платёж в первые 15 лет" : t.paymentSub
                : `${t.about} · ${t.budgetSub}`}
            </p>

            <div className="mortgage-calc__result-metrics">
              <div>
                <strong>
                  {formatRub(Math.round(activeResult.loanAmount))}
                </strong>
                <span>{t.loanSub}</span>
              </div>
              <div>
                {/* У рыночной ставку набирают прямо здесь — в том месте,
                    где она и показана. Отдельного поля в панели нет
                    намеренно: строка уже есть, и новое поле сдвинуло бы
                    всё остальное ради программы, которая одна из
                    четырёх. */}
                {editableRate ? (
                  <strong className="mortgage-calc__rate-edit">
                    {/* Плашка обводит только число: знак процента к правке
                        не относится и стоит за ней, как единица измерения
                        у денежных полей. */}
                    <span className="mortgage-calc__rate-chip">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={rateInput}
                        aria-label={t.rateAria}
                        onChange={(event) =>
                          setRateInput(cleanRateInput(event.target.value))
                        }
                        onBlur={() =>
                          setRateInput(
                            formatRateValue(
                              parseRate(rateInput) ?? program.rate,
                            ),
                          )
                        }
                      />
                      {/* Карандаш — единственное, что отличает ставку от
                          соседней суммы кредита, которая только читается.
                          Без него поле выглядит такой же строкой отчёта. */}
                      <IconPencil
                        className="mortgage-calc__rate-pen"
                        size={13}
                        stroke={2}
                        aria-hidden="true"
                      />
                    </span>
                    <span aria-hidden="true">%</span>
                  </strong>
                ) : (
                  <strong>
                    {activeResult.isCombined
                      ? `от ${displayRate}`
                      : displayRate}
                  </strong>
                )}
                <span>{t.rateSub}</span>
              </div>
            </div>

            {/* Бокс под разбивкой кредита. У программ без комбинирования
                разбивки нет, и место пустовало — туда встало предупреждение
                о предварительности расчёта. Раньше оно шло отдельной строкой
                под всей панелью, где к расчёту не относилось ни визуально,
                ни по месту. Высота бокса задана, поэтому появление разбивки
                не дёргает карточку. */}
            <div className="mortgage-calc__parts-slot">
              {isFamily39 ? (
                <div className="mortgage-calc__approval" aria-label={`${t.approvalLabel} ${t.approvalRate}`}>
                  <strong className="mortgage-calc__approval-rate">{t.approvalRate}</strong>
                  <span className="mortgage-calc__approval-label">{t.approvalLabel}</span>
                </div>
              ) : activeResult.isCombined ? (
                <div className="mortgage-calc__parts">
                  {activeResult.parts.map((part) => (
                    <p key={part.kind}>
                      {/* Ставка стоит при названии части, а не при сумме:
                          она характеризует часть кредита, а справа тогда
                          остаются только суммы — и колонка цифр читается
                          сверху вниз одним столбцом. */}
                      <span>
                        {part.kind === "subsidized"
                          ? t.subsidizedPart
                          : t.marketPart}
                        <em className="mortgage-calc__part-rate">
                          {part.kind === "market" ? "от " : ""}{formatRate(part.annualRate)}
                        </em>
                      </span>
                      <strong>{formatRub(Math.round(part.principal))}</strong>
                    </p>
                  ))}
                </div>
              ) : (
                <p className="mortgage-calc__disclaimer">{t.disclaimer}</p>
              )}
            </div>

            </LeadReveal>
              </>
            )}
          </aside>

          {/* На ипотечной странице подбор проектов — часть калькулятора. На
              карточке конкретного дома он выключен: цену уже задал проект. */}
          {showMatches && !itRegionUnavailable ? (
            <section
              className="mortgage-calc__matches"
              id="mortgage-calc-projects"
              aria-live="polite"
            >
              <div className="mortgage-calc__matches-head">
                <h3>
                  {t.suitable} <strong>{projectsInSeries(eligible.total)}</strong>
                </h3>
                {eligible.total > 0 ? (
                  <Link
                    className="mortgage-calc__matches-all"
                    href={catalogHrefWithMaxPrice(budgetPrice)}
                    onClick={() =>
                      trackEvent({
                        type: "mortgage_catalog_clicked",
                        program: programId,
                        available_budget: Math.round(budgetPrice),
                      })
                    }
                  >
                    {t.viewAll}
                    <IconArrowUpRight size={16} stroke={2} aria-hidden="true" />
                  </Link>
                ) : null}
              </div>

              {eligible.items.length ? (
                <div className="mortgage-calc__matches-grid">
                  {eligible.items.map((project) => (
                    <div
                      key={project.id}
                      onClickCapture={() =>
                        trackEvent({
                          type: "mortgage_project_clicked",
                          program: programId,
                          projectId: project.id,
                        })
                      }
                    >
                      <ProjectCard project={project} />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mortgage-calc__matches-empty">{t.projectsEmpty}</p>
              )}
            </section>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function CalcField({
  label,
  suffix,
  value,
  min,
  max,
  step,
  onChange,
  widthFrom,
  leading,
  trailing,
  pills,
  pillsSlot = false,
}: {
  label: string;
  suffix: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  widthFrom?: number;
  leading?: ReactNode;
  trailing?: ReactNode;
  pills?: FieldPill[];
  pillsSlot?: boolean;
}) {
  /* Ширина считается от потолка поля, а не от текущего предела: у первого
     взноса предел зависит от стоимости дома, и без этого поле меняло бы
     ширину при движении соседнего ползунка. */
  const widthInChars = fieldWidthInChars(widthFrom ?? max);
  const [text, setText] = useState(displayMoney(value));
  /* Значение пришло снаружи (ползунок, сброс, смена программы) — поле
     подтягивается за ним. Сверка в рендере, а не эффектом: иначе один
     кадр поле показывает прежнее число. */
  const [seenValue, setSeenValue] = useState(value);
  if (seenValue !== value) {
    setSeenValue(value);
    setText(displayMoney(value));
  }

  const commit = (raw: string, soft: boolean) => {
    const digits = raw.replace(/[^\d]/g, "").slice(0, maxDigits(max));
    if (!digits) {
      setText("");
      if (!soft) {
        onChange(min);
        setText(displayMoney(min));
      }
      return;
    }
    const next = Number(digits);
    if (!Number.isFinite(next) || next > max) {
      onChange(max);
      setText(displayMoney(max));
      return;
    }
    setText(soft ? digits : displayMoney(Math.min(max, Math.max(min, next))));
    if (!soft || next >= min) {
      onChange(Math.min(max, Math.max(min, next)));
    }
  };

  return (
    <div className="mortgage-calc__tile">
      <div className="mortgage-calc__tile-head">
        <span className="mortgage-calc__tile-label">{label}</span>
        <div className="mortgage-calc__tile-value">
          {leading}
          {/* Ширина считается от предельного значения поля, а не от текущего
              текста. По тексту она дышала на каждом символе — набор выглядел
              сломанным. По умолчанию же браузер держит ширину под два десятка
              знаков и рисует пустую коробку под миллиарды, которых в этих
              полях не бывает: потолок — 30 млн. */}
          <input
            type="text"
            inputMode="numeric"
            aria-label={label}
            size={widthInChars}
            maxLength={maxDigits(max) + Math.floor(maxDigits(max) / 3)}
            value={text}
            onChange={(e) => commit(e.target.value, true)}
            onBlur={() => commit(text, false)}
          />
          {trailing ?? (
            <span
              className={
                suffix === "руб."
                  ? "mortgage-calc__tile-suffix is-currency"
                  : "mortgage-calc__tile-suffix"
              }
            >
              {suffix}
            </span>
          )}
        </div>
      </div>
      {/* Тот же ползунок, что в отборе каталога. Раньше здесь стоял нативный
          input[type=range] с accent-color, то есть вид операционной системы,
          и рядом с каталогом это читалось как два разных сайта. */}
      <RangeSlider
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        label={label}
        onChange={(next) => onChange(next[0] ?? min)}
      />
      {pills?.length || pillsSlot ? (
        <div
          className="mortgage-calc__pills"
          role={pills?.length ? "group" : undefined}
          aria-label={pills?.length ? label : undefined}
          aria-hidden={pills?.length ? undefined : true}
        >
          {pills?.map((pill) => (
            <button
              key={pill.label}
              type="button"
              className={
                pill.active
                  ? "mortgage-calc__pill is-active"
                  : "mortgage-calc__pill"
              }
              onClick={() => onChange(pill.value)}
            >
              {pill.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
