import { copy, nbspText } from "../copy";

/**
 * Смысловые поля страницы семейной ипотеки для CMS.
 *
 * Ключ поля — путь внутри блока, а не полный ключ части: полный ключ
 * собирается из фактического ключа блока (`<компонент>-page-<id>`), потому
 * что id страницы в каждой базе свой. Значения совпадают с тем, что
 * компоненты показывают по умолчанию, включая неразрывные пробелы: иначе
 * первая же сохранённая часть меняла бы переносы в заголовках.
 *
 * Формы и калькулятор сюда не входят: их подписи — часть механики заявки,
 * а не редакционный текст страницы.
 */
export type MortgageCmsField = {
  key: string;
  title: string;
  /** Текст. У изображения — публичный путь в `textMore`, без загрузки в медиа. */
  text?: string;
  href?: string;
  image?: string;
};

const fm = copy.familyMortgage;
const n = nbspText;

const pageHero: MortgageCmsField[] = [
  { key: "heroTitle", title: "Заголовок: первая строка", text: n(fm.headingLine) },
  { key: "heroTitleSecond", title: "Заголовок: вторая строка", text: n(fm.headingBefore) },
  { key: "heroRate", title: "Ставка в заголовке", text: fm.headingRate },
  { key: "heroRateSuffix", title: "Срок после ставки", text: n(fm.headingRateSuffix ?? "") },
  { key: "heroLead", title: "Подзаголовок", text: n(fm.lead) },
  { key: "heroPrimaryCta", title: "Кнопка «Рассчитать ипотеку»", text: copy.mortgageCalcCta },
  { key: "heroCatalogLink", title: "Кнопка «Выбрать проект»", text: copy.mortgageChooseProject },
  { key: "heroCatalogLink.href", title: "Ссылка кнопки «Выбрать проект»", href: "/catalog" },
  { key: "heroImage.image", title: "Фотография первого экрана", image: fm.heroImage },
];

const program: MortgageCmsField[] = [
  { key: "stepsHeading", title: "Заголовок блока «Как это работает»", text: fm.stepsHeading },
  ...fm.steps.flatMap((step, index): MortgageCmsField[] => [
    { key: `step${index + 1}Title`, title: `Шаг ${index + 1}: название`, text: step.title },
    { key: `step${index + 1}Text`, title: `Шаг ${index + 1}: текст`, text: n(step.text) },
  ]),
  { key: "financeHeading", title: "Заголовок блока «Что можно оформить»", text: fm.financeHeading },
  ...fm.finance.flatMap((item, index): MortgageCmsField[] => item.form ? [] : [
    { key: `finance${index + 1}Title`, title: `Карточка ${index + 1}: название`, text: item.title },
    { key: `finance${index + 1}Text`, title: `Карточка ${index + 1}: описание`, text: n(item.text) },
    { key: `finance${index + 1}Cta`, title: `Карточка ${index + 1}: кнопка`, text: item.cta },
    { key: `finance${index + 1}Link.href`, title: `Карточка ${index + 1}: ссылка`, href: item.href },
    { key: `finance${index + 1}Image.image`, title: `Карточка ${index + 1}: изображение`, image: item.image },
  ]),
  { key: "conditionsHeading", title: "Заголовок блока «Общие правила программы»", text: fm.conditionsHeading },
  ...fm.conditions.flatMap((item, index): MortgageCmsField[] => [
    ...('mark' in item && item.mark ? [] : [
      { key: `condition${index + 1}Value`, title: `Условие ${index + 1}: значение`, text: item.value },
    ]),
    { key: `condition${index + 1}Title`, title: `Условие ${index + 1}: название`, text: n(item.title) },
    ...(item.text ? [
      { key: `condition${index + 1}Text`, title: `Условие ${index + 1}: текст`, text: n(item.text) },
    ] : []),
    ...item.points.map((point, pointIndex): MortgageCmsField => ({
      key: `condition${index + 1}Point${pointIndex + 1}`,
      title: `Условие ${index + 1}: пункт ${pointIndex + 1}`,
      text: n(point),
    })),
  ]),
  ...fm.conditionsNote.map((line, index): MortgageCmsField => ({
    key: `conditionsNote${index + 1}`,
    title: `Сноска ${index + 1} под условиями`,
    text: n(line),
  })),
  { key: "midCtaImage.image", title: "Изображение блока консультации", image: fm.midCtaImage },
];

const whoFits: MortgageCmsField[] = [
  { key: "whoHeading", title: "Заголовок блока «Кому подходит программа»", text: fm.whoHeading },
  { key: "whoLead", title: "Описание под заголовком", text: n(fm.whoLead) },
  ...(fm.whoFits ?? []).flatMap((item, index): MortgageCmsField[] => [
    { key: `whoCard${index + 1}Label`, title: `Плашка ${index + 1}: надпись`, text: n(item.label) },
    { key: `whoCard${index + 1}Title`, title: `Плашка ${index + 1}: название`, text: n(item.title) },
    { key: `whoCard${index + 1}Note`, title: `Плашка ${index + 1}: пояснение`, text: n(item.note) },
    { key: `whoCard${index + 1}Image.image`, title: `Плашка ${index + 1}: изображение`, image: item.image },
  ]),
  { key: "whoJoiner", title: "Слово между условиями", text: fm.whoJoiner },
  { key: "whoRulesHeading", title: "Заголовок правил", text: fm.rulesHeading },
  ...fm.rules.flatMap((rule, index): MortgageCmsField[] => [
    { key: `whoRule${index + 1}Title`, title: `Правило ${index + 1}: название`, text: rule.title },
    // RuleText сам расставляет неразрывные пробелы, поэтому поле хранит исходный текст.
    { key: `whoRule${index + 1}Text`, title: `Правило ${index + 1}: текст`, text: rule.text },
  ]),
];

const faq: MortgageCmsField[] = [
  { key: "faqHeading", title: "Заголовок блока «Частые вопросы»", text: fm.faqHeading },
  ...fm.faq.flatMap((item, index): MortgageCmsField[] => [
    { key: `faqQuestion${index + 1}`, title: `Вопрос ${index + 1}`, text: item.question },
    { key: `faqAnswer${index + 1}`, title: `Ответ ${index + 1}`, text: n(item.answer) },
  ]),
];

const consultation: MortgageCmsField[] = [
  { key: "midCtaHeading", title: "Заголовок блока консультации", text: n(fm.midCtaHeading) },
  { key: "midCtaLead", title: "Текст блока консультации", text: n(fm.midCtaLead) },
];

/**
 * Плашка с формой — отдельный клиентский компонент со своим CMS-блоком:
 * извне его поля не видны. Ключ блока привязан к номеру карточки.
 */
const formCardIndex = fm.finance.findIndex(item => item.form);
const formCard = formCardIndex >= 0 ? fm.finance[formCardIndex] : null;
const formCardFields: MortgageCmsField[] = formCard ? [
  { key: `finance${formCardIndex + 1}Title`, title: "Название карточки", text: formCard.title },
  { key: `finance${formCardIndex + 1}Text`, title: "Описание карточки", text: n(formCard.text) },
  { key: `finance${formCardIndex + 1}Cta`, title: "Кнопка карточки", text: formCard.cta },
  { key: `finance${formCardIndex + 1}Image.image`, title: "Изображение карточки", image: formCard.image },
] : [];

/** Блоки страницы по компонентам; ключи частей собираются в seed-скрипте. */
export const familyMortgageContent = {
  PageHero: pageHero,
  MortgageWhoFits: whoFits,
  MortgageFaq: faq,
  MortgageProgramPage: program,
  "LeadReveal-instance-mortgage-consultation": consultation,
  ...(formCardFields.length ? { [`FinanceLeadCard-finance${formCardIndex + 1}`]: formCardFields } : {}),
};
