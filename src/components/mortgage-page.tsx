import { CMSStaticBlock } from './cms-static-content'
import './mortgage-page.css'
import { IconArrowUpRight } from "@tabler/icons-react";
import { Fragment, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  hasConditions,
  hasFaq,
  hasWho,
  mortgageContent,
  type MortgageContent,
  type WithConditions,
} from "../lib/mortgage/content";
import { copy, nbspText } from "../lib/copy";
import { telHref } from "../lib/phone";
import { SITE } from "../lib/site";
import { ContactsPlace } from "./contacts-place";
import { CopyButton } from "./copy-button";
import { FinanceLeadCard } from "./finance-lead-card";
import { LeadReveal } from "./lead-reveal";
import { LeadForm } from "./lead-form";
import { MortgageCalculator } from "./mortgage-calculator";
import { MortgageFaq } from "./mortgage-faq";
import { MortgageWhoFits } from "./mortgage-who-fits";
import { ScrollTo } from "./scroll-to";
import { MortgageOtherPrograms } from "./mortgage-other-programs";
import { PageHero } from "./page-hero";
import type { CatalogProject } from "../lib/catalog/types";
import type { MortgageProgramId } from "../lib/mortgage";

const fm = copy.familyMortgage;

/** Боевая страница /mortgage — семейная ипотека. */
export function MortgagePageContent({
  projects,
  programId = "family",
}: {
  projects: CatalogProject[];
  programId?: MortgageProgramId;
}) {
  const content = mortgageContent(programId);

  /* Разделы, описывающие саму программу, показываются только там, где для
     них есть текст. У семейной он написан, у остальных трёх пока нет, и
     сочинять правила государственных программ вместо заказчика нельзя. */
  return (<CMSStaticBlock cmsBlockKey="MortgageProgramPage" scope={`/${programId === "market" ? "basic" : programId === "rural" ? "agro" : programId}-mortgage`}>{(
    <>
      <MortgageHero content={content} programId={programId} />
      <MortgageCalculator
        projects={projects}
        initialProgramId={programId === "family" ? "family39" : programId}
        showEyebrow={false}
      />
      {hasWho(content) ? <MortgageWhoFits data-cms-content-connected content={content} /> : null}
      <MortgageSteps content={content} />
      <MortgageFinance content={content} projectCount={projects.length} programId={programId} />
      {hasConditions(content) ? <MortgageConditions content={content} /> : null}
      <MortgageMidCta content={content} programId={programId} />
      {hasFaq(content) ? <MortgageFaq data-cms-content-connected content={content} /> : null}
      <MortgageOtherPrograms current={programId} />
      <MortgageContacts programId={programId} />
    </>
  )}</CMSStaticBlock>);
}

function MortgageHero({ content, programId }: { content: MortgageContent; programId: MortgageProgramId }) {
    const isItMortgage = programId === "it";
    return (
      <PageHero data-cms-content-connected
        headingId="mortgage-hero-title"
        sectionClassName="mortgage-page mortgage-page--hero"
        title={
          <>
            <span data-cms-content-field="heroTitle" data-cms-content-label="Заголовок">
              {nbspText(content.headingLine)}
            </span>
            <br />
            <span data-cms-content-field="heroTitleSecond" data-cms-content-label="Заголовок: вторая строка">
              {nbspText(content.headingBefore)}
            </span>
            <em data-cms-content-field="heroRate" data-cms-content-label="Ставка">
              {content.headingRate}
            </em>
            {content.headingRateSuffix ? (
              <span data-cms-content-field="heroRateSuffix" data-cms-content-label="Срок после ставки">
                {nbspText(content.headingRateSuffix)}
              </span>
            ) : null}
          </>
        }
        description={
          content.lead.includes("\n")
            ? content.lead.split("\n").map((line, index, lines) => (
                <Fragment key={index}>
                  {nbspText(line)}
                  {index < lines.length - 1 ? <br /> : null}
                </Fragment>
              ))
            : <span data-cms-content-field="heroLead" data-cms-content-label="Подзаголовок">{nbspText(content.lead)}</span>
        }
        image={content.heroImage}
        imageField="heroImage"
        variant={content.heroCutout ? "cutout" : "family"}
        actions={
          <>
            <ScrollTo className="btn btn-yellow" target={isItMortgage ? "contacts" : "mortgage-calc"}>
              <span data-cms-content-field="heroPrimaryCta" data-cms-content-label="Надпись кнопки">
                {isItMortgage ? "Оставить заявку" : copy.mortgageCalcCta}
              </span>
              <IconArrowUpRight size={18} stroke={2} aria-hidden="true" />
            </ScrollTo>
            <Link
              className="page-hero__more"
              href="/catalog"
              data-cms-content-field="heroCatalogLink"
              data-cms-content-label="Кнопка «Выбрать проект»"
            >
              {copy.mortgageChooseProject}
            </Link>
          </>
        }
      />
    );
}

export function MortgageSteps({ content }: { content: MortgageContent }) {
  /* Свои шаги, если программа их описала: у IT и сельской в процессе
     появляются эскроу, проверка территории и регистрация в доме. */
  const steps = content.steps ?? fm.steps;
  return (
    <section className="section section--muted" aria-labelledby="mortgage-steps-title">
      <div className="section__inner">
        <h2 id="mortgage-steps-title">
          <span data-cms-content-field="stepsHeading" data-cms-content-label="Заголовок">
            {content.stepsHeading ?? fm.stepsHeading}
          </span>
        </h2>
        {/* Шесть шагов в ряду по четыре разваливаются: два последних
            остаются сиротами в пустой строке. Бенто раскладывает их на
            четыре колонки, где первый и последний занимают по две — обе
            строки заполнены целиком. */}
        <ol
          className={
            steps.length === 6
              ? "mortgage-steps mortgage-steps--bento"
              : "mortgage-steps"
          }
        >
          {steps.map((step, index) => (
            <li key={step.title}>
              {/* Номер шага — водяной знак. Мелкая подпись «01» занимала строку
                  над названием и вела счёт, но ничего не держала. */}
              <span className="mortgage-steps__num" aria-hidden="true">
                {index + 1}
              </span>
              <strong>
                <span data-cms-content-field={`step${index + 1}Title`} data-cms-content-label={`Шаг ${index + 1}: название`}>
                  {step.title}
                </span>
              </strong>
              <p>
                <span data-cms-content-field={`step${index + 1}Text`} data-cms-content-label={`Шаг ${index + 1}: текст`}>
                  {nbspText(step.text)}
                </span>
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/**
 * Что можно оформить.
 *
 * Плашка устроена как плитка серии на главной: кадр во всю ширину, знак
 * перехода в правом верхнем углу, счётчик доступного — в левом. Под
 * курсором кадр наезжает, а знак желтеет.
 *
 * Счётчик показывается только там, где число берётся из данных: писать
 * «столько-то домов» на глаз нельзя, а пустая плашка честнее выдуманной.
 */
function MortgageFinance({
  content,
  projectCount,
  programId,
}: {
  content: MortgageContent;
  projectCount: number;
  programId: MortgageProgramId;
}) {
  const items = content.finance ?? fm.finance;
  const counts: Partial<Record<string, string>> = {
    "/catalog": plural(projectCount, ["проект", "проекта", "проектов"]),
  };

  return (
    <section className="section" aria-labelledby="mortgage-finance-title">
      <div className="section__inner">
        <h2 id="mortgage-finance-title">
          <span data-cms-content-field="financeHeading" data-cms-content-label="Заголовок">
            {content.financeHeading ?? fm.financeHeading}
          </span>
        </h2>
        <ul className="mortgage-finance">
          {items.map((item, index) => {
            const count = counts[item.href];
            const name = `finance${index + 1}`;
            if (item.form) {
              /* У участка нет своей страницы: вместо перехода плашка
                 раскрывает форму внутри себя. */
              return (
                <li key={item.title}>
                  <FinanceLeadCard
                    contentName={name}
                    data-cms-content-connected
                    siteId={SITE.id}
                    title={item.title}
                    text={item.text}
                    cta={item.cta}
                    image={item.image}
                    formLead={item.formLead}
                    programId={programId}
                    heading={fm.formHeading}
                    body={fm.formBody}
                  />
                </li>
              );
            }
            return (
              <li key={item.title}>
                <Link
                  className="mortgage-finance__card"
                  href={item.href}
                  data-cms-content-field={`${name}Link`}
                  data-cms-content-label={`Карточка ${index + 1}: ссылка`}
                >
                  <span className="mortgage-finance__media">
                    <Image
                      src={item.image}
                      alt=""
                      fill
                      sizes="(min-width: 900px) 30vw, 100vw"
                      data-cms-content-field={`${name}Image`}
                      data-cms-content-label={`Карточка ${index + 1}: изображение`}
                    />
                    {count ? (
                      <span className="mortgage-finance__count">{count}</span>
                    ) : null}
                    <span className="series-bento__go" aria-hidden="true">
                      <IconArrowUpRight size={18} stroke={2} />
                    </span>
                  </span>
                  <span className="mortgage-finance__body">
                    <strong>
                      <span data-cms-content-field={`${name}Title`} data-cms-content-label={`Карточка ${index + 1}: название`}>
                        {item.title}
                      </span>
                    </strong>
                    <span className="mortgage-finance__text">
                      <span data-cms-content-field={`${name}Text`} data-cms-content-label={`Карточка ${index + 1}: описание`}>
                        {nbspText(item.text)}
                      </span>
                    </span>
                    {/* Кнопка прижата к низу плашки: описания разной длины,
                        и без этого кнопки стояли на разной высоте. Разницу
                        забирает просвет над кнопкой, а не сама кнопка. */}
                    <span className="btn btn-yellow mortgage-finance__cta">
                      <span data-cms-content-field={`${name}Cta`} data-cms-content-label={`Карточка ${index + 1}: кнопка`}>
                        {item.cta}
                      </span>
                      <IconArrowUpRight size={16} stroke={2} aria-hidden="true" />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/** Число со словом в нужном падеже: 1 проект, 2 проекта, 37 проектов. */
function plural(value: number, forms: [string, string, string]): string {
  const mod100 = value % 100;
  const mod10 = value % 10;
  const form =
    mod100 >= 11 && mod100 <= 14
      ? forms[2]
      : mod10 === 1
        ? forms[0]
        : mod10 >= 2 && mod10 <= 4
          ? forms[1]
          : forms[2];
  return `${value} ${form}`;
}

function MortgageConditions({ content }: { content: WithConditions }) {
  return (
    <section
      className="section section--muted"
      aria-labelledby="mortgage-conditions-title"
    >
      <div className="section__inner">
        {/* Астериск в заголовке и сноска под списком — одна пара: правила
            выше общие для программы, а банк поверх них ставит свои. */}
        <h2 id="mortgage-conditions-title">
          <span data-cms-content-field="conditionsHeading" data-cms-content-label="Заголовок">
            {content.conditionsHeading}
          </span>
          <span className="mortgage-conditions__ref" aria-hidden="true">
            *
          </span>
        </h2>
        {/* Спецификация, а не сетка карточек. Пунктов пять, и в сетке из трёх
            колонок последний оставался сиротой в пустом ряду; здесь он просто
            последняя строка. Значения вынесены в свой столбец: цифры условий —
            самое читаемое на странице, а в заголовках карточек они тонули.
            Пункт без значения (эскроу — режим расчётов, а не число) получает
            вместо цифры знак: он единственный такой, и знак его различает. */}
        {/* Сетка живёт на самом списке, а не на отдельных строках: колонка
            значений берётся по самому длинному из них и потому общая для
            всех — иначе цифры разъезжались бы по строкам. */}
        {/* Обёртка держит сетку, а сам dl раскрыт через display: contents:
            так dt/dd и сноска стоят в одних колонках, и сноска попадает под
            текст, а не под колонку значений. */}
        <div className="mortgage-conditions">
          <dl className="mortgage-conditions__list">
          {content.conditions.map((item, index) => (
            <Fragment key={item.title}>
              <dt className="mortgage-conditions__value">
                {!item.mark ? (
                  <span data-cms-content-field={`condition${index + 1}Value`} data-cms-content-label={`Условие ${index + 1}: значение`}>
                    {item.value}
                  </span>
                ) : (
                  /* Эскроу — единственный пункт без числа: вместо величины
                     предметный знак, он же и различает строку. */
                  <Image
                    className="mortgage-conditions__mark"
                    src="/persons/escrow.png"
                    alt=""
                    width={1254}
                    height={1254}
                    sizes="64px"
                    quality={90}
                  />
                )}
              </dt>
              <dd className="mortgage-conditions__body">
                <strong>
                  <span data-cms-content-field={`condition${index + 1}Title`} data-cms-content-label={`Условие ${index + 1}: название`}>
                    {nbspText(item.title)}
                  </span>
                </strong>
                {item.text ? (
                  <p>
                    <span data-cms-content-field={`condition${index + 1}Text`} data-cms-content-label={`Условие ${index + 1}: текст`}>
                      {nbspText(item.text)}
                    </span>
                  </p>
                ) : null}
                {item.points.length ? (
                  <ul className="mortgage-conditions__points">
                    {item.points.map((point, pointIndex) => (
                      <li key={point}>
                        <span data-cms-content-field={`condition${index + 1}Point${pointIndex + 1}`} data-cms-content-label={`Условие ${index + 1}: пункт ${pointIndex + 1}`}>
                          {nbspText(point)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </dd>
            </Fragment>
          ))}
          </dl>
          <div className="mortgage-conditions__note">
            {content.conditionsNote.map((line, index) => (
              <p key={line}>
                {/* Звёздочка только у первой строки: она отсылает к
                    заголовку раздела, а не открывает каждый абзац. */}
                {index === 0 ? <span aria-hidden="true">*&nbsp;</span> : null}
                <span data-cms-content-field={`conditionsNote${index + 1}`} data-cms-content-label={`Сноска ${index + 1}`}>
                  {nbspText(line)}
                </span>
              </p>
            ))}
            {content === fm ? <p>
              Условия новых договоров с 1 октября 2026 года: <a href="https://minfin.gov.ru/ru/document?id_4=309881-reshenie_ot_22.09.2026__25-67381-01850-r_o_poryadke_predostavleniya_subsidii" target="_blank" rel="noopener noreferrer">решение Минфина № 25-67381-01850-Р, версия 11</a> и <a href="https://www.cbr.ru/press/event/?id=32901" target="_blank" rel="noopener noreferrer">разъяснение Банка России</a>.
            </p> : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function MortgageMidCta({ content, programId }: { content: MortgageContent; programId: MortgageProgramId }) {
  return (
    <MortgageBanner headingId="mortgage-mid-cta-title" image={content.midCtaImage} imageField="midCtaImage" cutout={content.midCtaCutout}>
      <LeadReveal data-cms-content-connected
        siteId={SITE.id}
        formId="mortgage-consultation"
        meta={{ program: programId }}
        label={fm.formHeading}
        heading={fm.formHeading}
        body={fm.formBody}
        submitLabel={fm.formHeading}
        formIntro={<h3 className="mortgage-mid-cta__form-title">Консультация по ипотеке</h3>}
      >
        <h2 id="mortgage-mid-cta-title">
          <span data-cms-content-field="midCtaHeading" data-cms-content-label="Заголовок">
            {nbspText(content.midCtaHeading)}
          </span>
        </h2>
        <p>
          <span data-cms-content-field="midCtaLead" data-cms-content-label="Текст">
            {nbspText(content.midCtaLead)}
          </span>
        </p>
      </LeadReveal>
    </MortgageBanner>
  );
}

export function MortgageBanner({ headingId, image, cutout, reversed, imageField, children }: {
  headingId: string;
  image: string;
  cutout?: boolean;
  reversed?: boolean;
  /** CMS-поле кадра, если баннер стоит в редактируемом блоке. */
  imageField?: string;
  children: ReactNode;
}) {
  return (
    <section className="section mortgage-mid-cta" aria-labelledby={headingId}>
      <div
        className={[
          "section__inner mortgage-mid-cta__inner",
          cutout && "mortgage-mid-cta__inner--cutout",
          reversed && "mortgage-mid-cta__inner--reversed",
        ].filter(Boolean).join(" ")}
      >
        <div
          className={
            cutout
              ? "mortgage-mid-cta__media mortgage-mid-cta__media--cutout"
              : "mortgage-mid-cta__media"
          }
          aria-hidden="true"
        >
          <Image
            src={image}
            alt=""
            fill
            sizes="(min-width: 900px) 40vw, 100vw"
            data-cms-content-field={imageField}
            data-cms-content-label={imageField ? 'Изображение блока' : undefined}
          />
        </div>
        <div className="mortgage-mid-cta__body">{children}</div>
      </div>
    </section>
  );
}

function MortgageContacts({ programId }: { programId: MortgageProgramId }) {
  const phone = SITE.contacts.phone;
  const email = SITE.contacts.email;
  return (
    <section className="section section--muted" id="contacts">
      <div className="section__inner contacts">
        <div className="contacts__col">
          <div className="contacts__intro">
            <h2>{fm.formHeading}</h2>
            <p className="contacts__lead">{nbspText(fm.formBody)}</p>
            <div className="contact-list">
              {phone ? (
                <div>
                  <p>{copy.phoneLabel}</p>
                  <div className="contact-list__value">
                    <a href={telHref(phone)}>{phone}</a>
                    <CopyButton value={phone} />
                  </div>
                </div>
              ) : null}
              {email ? (
                <div>
                  <p>{copy.emailLabel}</p>
                  <div className="contact-list__value">
                    <a href={`mailto:${email}`}>{email}</a>
                    <CopyButton value={email} />
                  </div>
                </div>
              ) : null}
              <div>
                <p>{copy.addressLabel}</p>
                <div className="contact-list__value">
                  <span>{nbspText(copy.officeAddressLine)}</span>
                  <CopyButton value={copy.officeAddressLine} />
                </div>
              </div>
            </div>
          </div>

          <ContactsPlace />
        </div>
        <LeadForm
          siteId={SITE.id}
          variant="card"
          withMessage
          formId="mortgage-consultation"
          meta={{ program: programId }}
          heading={fm.formHeading}
          body={fm.formBody}
          submitLabel={fm.formSubmit}
        />
      </div>
    </section>
  );
}
