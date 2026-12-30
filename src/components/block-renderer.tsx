import { Suspense, type ReactNode } from "react";
import {
  IconArrowUpRight,
  IconHourglass,
  IconMedal,
  IconStar,
  IconUsers,
} from "@tabler/icons-react";
import Image from "next/image";
import Link from "next/link";
import { isRegisteredBlock } from "../blocks/registry";
import { copy, nbspText } from "../lib/copy";
import { mediaUrl, optimizedSrc } from "../lib/media";
import { isMortgageProgramHidden } from "../lib/mortgage";
import { telHref } from "../lib/phone";
import type { CatalogProject } from "../lib/catalog/types";
import type { PublicStory } from "../lib/stories";
import { BankStrip } from "./bank-strip";
import { ContactsPlace } from "./contacts-place";
import { ContactsRegionAddressLabel, ContactsRegionHeading } from "./contacts-region-heading";
import { CopyButton } from "./copy-button";
import { FactoryVideo, FACTORY_VIDEO_EMBED } from "./factory-video";
import {
  HeroCarousel,
  type HeroMessage,
  type HeroPromo,
} from "./hero-carousel";
import { IndependentReview } from "./independent-review";
import { LeadDialogButton } from "./lead-dialog";
import { MetricaLink } from "./metrica-link";
import { LeadForm } from "./lead-form";
import { PopularProjects } from "./popular-projects";
import { QuizBlockLazy } from "./quiz-block-lazy";
import { ReferralProgram } from "./referral-program";
import { VideoTestimonials } from "./video-testimonials";
import { SeriesBento } from "./series-bento";

const ADVANTAGE_ICONS = [IconHourglass, IconUsers, IconMedal, IconStar];

/**
 * Преимущество в полосе. Мобильный вариант есть не у каждого, поэтому без
 * явного типа TypeScript сужает объединение литералов и теряет поле mobile
 * у тех элементов, где его нет.
 */
type HeroAdvantage = {
  label: readonly string[];
  value: string;
  mobile?: { label: readonly string[]; value: string };
};

type MediaLike = { url?: string | null } | number | string | null | undefined;

export type LayoutBlock = { blockType: string } & Record<string, unknown>;

/** Форма заявки карточки программы: ею квиз подменяет переход на страницу. */
type MortgageLeadForm = { heading: string; body?: string; formId: string };

export type SiteContacts = {
  phone?: string | null;
  email?: string | null;
  address?: string | null;
};

/**
 * Баннер первого экрана.
 *
 * Сообщение и медиа-слоты приходят из раскладки, а не берутся компонентом
 * из copy напрямую: на Payload это поля блока, и редактор должен уметь их
 * менять. Блок без сообщения не выводится, пустой список слотов законен.
 */
function Hero({ block }: { block: LayoutBlock }) {
  const message = block.message as HeroMessage | undefined;
  if (!message?.heading) return null;
  const promos = Array.isArray(block.promos)
    ? (block.promos as HeroPromo[])
    : [];
  return <HeroCarousel message={message} promos={promos} />;
}

/**
 * Полоса преимуществ компании. Раньше жила внутри баннера, хотя со сменой
 * кадра не менялась и говорит о компании, а не о слайде.
 */
function AdvantagesBar({ block }: { block: LayoutBlock }) {
  const items = Array.isArray(block.items)
    ? (block.items as HeroAdvantage[])
    : [];
  if (!items.length) return null;
  return (
    <section className="advantages" data-cms-block="advantagesBar">
      <ul className="advantages__list" aria-label={copy.heroAdvantagesAria} data-cms-block="advantagesBar.items">
        {items.map((item, itemIndex) => {
          const Icon = ADVANTAGE_ICONS[itemIndex];
          return (
            <li key={item.value}>
              {Icon ? <Icon size={32} stroke={1.6} aria-hidden="true" /> : null}
              <div>
                <p>
                  {item.mobile ? (
                    <>
                      <span className="advantages__desk">
                        {item.label[0]}
                        <br />
                        {item.label[1]}
                      </span>
                      <span className="advantages__mob">
                        {item.mobile.label[0]}
                        <br />
                        {item.mobile.label[1]}
                      </span>
                    </>
                  ) : (
                    <>
                      {item.label[0]}
                      <br />
                      {item.label[1]}
                    </>
                  )}
                </p>
                <strong>
                  {item.mobile ? (
                    <>
                      <span className="advantages__desk">{item.value}</span>
                      <span className="advantages__mob">
                        {item.mobile.value}
                      </span>
                    </>
                  ) : (
                    item.value
                  )}
                </strong>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TextSection({ block }: { block: LayoutBlock }) {
  return (
    <section className="section">
      <div className="section__inner">
        {block.heading ? <h2>{String(block.heading)}</h2> : null}
        <p>{String(block.body)}</p>
      </div>
    </section>
  );
}

function MortgageShowcase({ block, pageId }: { block: LayoutBlock; pageId?: string }) {
  const offer = copy.familyMortgage;
  /* Лендинг может показать свой заголовок и лид, не меняя общий блок главной. */
  const heading = block.heading ? String(block.heading) : null;
  const lead = block.body ? String(block.body) : null;
  /* Квиз подменяет переходы карточек формой заявки: заголовок и текст у
     каждой программы свои. Остальные страницы поле не передают. */
  const leads = block.leadForms as
    | Partial<Record<"family" | "personalLoan" | "basic", MortgageLeadForm>>
    | undefined;
  const partners = [
    { name: "СберБанк", src: "/logos/banks/sber.svg" },
    { name: "ВТБ", src: "/logos/banks/vtb.svg" },
    { name: "ДОМ.РФ", src: "/logos/banks/domrf.svg" },
    { name: "Россельхозбанк", src: "/logos/banks/rshb.svg" },
    { name: "Примсоцбанк", src: "/logos/banks/primsoc.svg", inkSrc: "/logos/banks/primsoc-ink.svg" },
    { name: "Центр-инвест", src: "/logos/banks/centr-invest.svg" },
  ];
  return (
    <section className="section mortgage-showcase" data-cms-block="mortgageShowcase" aria-labelledby="mortgage-showcase-title">
      <div className="section__inner mortgage-showcase__grid">
        {/* Заголовок блока живёт внутри баннера: слева рассказ и действие,
            справа кадр. Отдельной строкой над баннером он повторял бы то,
            о чём баннер и так говорит. */}
        <div className="mortgage-family" data-cms-block="mortgageShowcase.banner">
          <div className="mortgage-family__media">
            <Image className="mortgage-family__image" src={optimizedSrc('/persons/family_1.png')} unoptimized alt="" fill sizes="(min-width: 961px) 60vw, 100vw" />
          </div>
          <div className="mortgage-family__body">
            {block.showEyebrow !== false ? (
              <p className="eyebrow">Семейная ипотека</p>
            ) : null}
            <h2 id="mortgage-showcase-title" data-cms-content-connected>
              {heading ? nbspText(heading) : <>
                {nbspText(offer.headingLine)}
                <span className="mortgage-family__heading-tail">
                  {nbspText(offer.headingBefore)}
                  <em>{offer.headingRate}</em>
                  {nbspText(offer.headingRateSuffix)}
                </span>
              </>}
            </h2>
            <p data-cms-content-connected>{nbspText(lead || offer.lead)}</p>
            <div className="mortgage-family__actions">
              {leads?.family ? (
                <LeadDialogButton
                  label={copy.mortgageCalcCta}
                  heading={leads.family.heading}
                  body={leads.family.body}
                  formId={leads.family.formId}
                  pageId={pageId}
                  metricaEvent="mortgage_click"
                />
              ) : (
                <MetricaLink className="btn btn-yellow" href="/family-mortgage" event="mortgage_click" data-cms-content-connected>
                  {copy.mortgageCalcCta}
                  <IconArrowUpRight size={18} stroke={2} aria-hidden="true" />
                </MetricaLink>
              )}
              {block.hideChooseProject === true ? null : (
                <Link className="mortgage-family__more" href="/catalog" data-cms-content-connected>
                  {copy.mortgageChooseProject}
                </Link>
              )}
            </div>
          </div>
        </div>
        {/* Семейной в ряду нет: ей посвящён баннер выше. IT на страницах без
            неё (квиз) выключается флагом block.hideIt, на остальных — тем же
            списком скрытых программ, что и карточки остальных страниц. Вернуть
            — убрать id из HIDDEN_MORTGAGE_PROGRAMS. */}
        <div className="mortgage-showcase__programs" data-cms-block="mortgageShowcase.programs">
          {block.hideIt === true || isMortgageProgramHidden("it") ? null : (
            <ProgramCard className="mortgage-program mortgage-program--it" href="/it-mortgage">
              <span>IT-ипотека</span><strong>{copy.itMortgage.headingRate}</strong><small>Для специалистов <span>IT-компаний</span></small>
              <Image className="mortgage-program__art" src={optimizedSrc('/persons/it.png')} unoptimized alt="" width={904} height={975} sizes="160px" quality={90} />
              <span className="series-bento__go" aria-hidden="true">
                <IconArrowUpRight size={18} stroke={2} />
              </span>
            </ProgramCard>
          )}
          <ProgramCard className="mortgage-program mortgage-program--personal-loan" href="/personal-loan" lead={leads?.personalLoan} pageId={pageId}>
            <span>Потребительский кредит</span>
            <strong>{nbspText("от 10%")}</strong>
            <small>{nbspText("До 5 млн ₽")}</small>
            <Image className="mortgage-program__art" src={optimizedSrc('/img/cards/cash.png')} unoptimized alt="" width={919} height={978} sizes="190px" quality={90} />
            <span className="series-bento__go" aria-hidden="true">
              <IconArrowUpRight size={18} stroke={2} />
            </span>
          </ProgramCard>
          <ProgramCard className="mortgage-program mortgage-program--bank" href="/basic-mortgage" lead={leads?.basic} pageId={pageId}>
            <span>Базовые программы</span><strong>от 16%</strong>
            <small>
              {nbspText("Лучшие условия")}
              <br />
              {nbspText("от ведущих банков")}
            </small>
            <Image className="mortgage-program__art" src={optimizedSrc('/persons/bank.png')} unoptimized alt="" width={1052} height={958} sizes="180px" quality={90} />
            <span className="series-bento__go" aria-hidden="true">
              <IconArrowUpRight size={18} stroke={2} />
            </span>
          </ProgramCard>
        </div>
        <div data-cms-block="mortgageShowcase.banks" style={{ display: 'contents' }}><BankStrip partners={partners} /></div>
      </div>
    </section>
  );
}

/** Карточка программы: переход на страницу или кнопка формы заявки. */
function ProgramCard({ className, href, lead, pageId, children }: {
  className: string;
  href: string;
  lead?: MortgageLeadForm;
  pageId?: string;
  children: ReactNode;
}) {
  if (lead) {
    return (
      <LeadDialogButton
        className={className}
        heading={lead.heading}
        body={lead.body}
        formId={lead.formId}
        pageId={pageId}
        withArrow={false}
      >
        {children}
      </LeadDialogButton>
    );
  }
  return <a className={className} href={href}>{children}</a>;
}

function Cta({ block }: { block: LayoutBlock }) {
  return (
    <section className="section">
      <div className="section__inner">
        <h2>{String(block.heading)}</h2>
        {block.body ? <p>{String(block.body)}</p> : null}
        <a className="btn btn-yellow" href={String(block.href)}>
          {String(block.label)}
        </a>
      </div>
    </section>
  );
}

function Production({ block, pageId }: { block: LayoutBlock; pageId?: string }) {
  const steps =
    (block.steps as Array<{ title?: string; text?: string }> | undefined) || [];
  const src = mediaUrl(block.media as MediaLike) || "/fixtures/factory.jpg";
  const srcMobile = mediaUrl(block.mediaMobile as MediaLike) || undefined;
  /* Первый абзац живёт в заголовочном блоке, остальные в текстовой колонке:
     на узком экране он должен стоять между заголовком и кадром, а не после
     кадра вместе с остальным текстом. На широком порядок тот же, что и был,
     — сразу под заголовком. */
  const paragraphs = (
    Array.isArray(block.body) ? block.body : [block.body]
  ).filter(Boolean);
  const [lead, ...rest] = paragraphs;
  return (
    <section className="section section--factory" data-cms-block="productionSection">
      <div className="section__inner production">
        {/* На узком экране обёртка прозрачна: заголовок, кадр, текст.
            На широком она собирает заголовок и текст в одну колонку, чтобы
            кадр мог остаться 4×3 и не рвать абзацы по разным строкам сетки. */}
        <div className="production__text">
          <div className="production__head" data-cms-block="productionSection.heading">
            {block.showEyebrow !== false ? (
              <p className="eyebrow">{String(block.eyebrow || copy.production)}</p>
            ) : null}
            <h2>
              {Array.isArray(block.headingLines)
                ? block.headingLines.map((line) => (
                    <span className="heading-line" key={String(line)}>
                      {nbspText(String(line))}
                    </span>
                  ))
                : nbspText(String(block.heading))}
            </h2>
            {lead ? <p>{nbspText(String(lead))}</p> : null}
          </div>
          <div className="production__copy" data-cms-block="productionSection.text">
            {rest.map((paragraph, index) => (
              <p key={index}>{nbspText(String(paragraph))}</p>
            ))}
          {/* Список без порядка: участки цеха равноправны, часть из них
              работает параллельно. Нумерация выдумывала бы цепочку. */}
          {/* Две кнопки разного веса. Жёлтая — главный выход блока, второй
              выход идёт контуром. Что из них главное, решает раскладка: у
              блока просто есть первое действие и второе. */}
          {block.ctaLabel || (block.moreHref && block.moreLabel) ? (
            <div className="production__actions" data-cms-block="productionSection.actions">
              {block.ctaLabel ? (
                <LeadDialogButton
                  label={String(block.ctaLabel)}
                  heading={String(block.ctaLabel)}
                  body="Оставьте контакты, мы свяжемся и согласуем удобное время."
                  submitLabel={String(block.ctaLabel)}
                  pageId={pageId}
                  formId="factory-tour"
                />
              ) : null}
              {block.moreHref && block.moreLabel ? (
                <a
                  className="btn btn-outline-dark"
                  href={String(block.moreHref)}
                >
                  <span className="production__more-wide">
                    {String(block.moreLabel)}
                  </span>
                  <span className="production__more-narrow">
                    {copy.factoryMoreMobile}
                  </span>
                </a>
              ) : null}
            </div>
          ) : null}
          </div>
        </div>
        <div className="production__media" data-cms-block="productionSection.media">
          <FactoryVideo src={src} srcMobile={srcMobile} alt={copy.factoryAlt} embedSrc={FACTORY_VIDEO_EMBED} />
        </div>

        {/* Подзаголовок связывает ряд с рассказом выше: без него четыре
            карточки читаются как новый блок, начавшийся сам по себе. */}
        {steps.length ? (
          <div className="production__shops-wrap" data-cms-block="productionSection.shops">
            <h3 className="production__shops-title">
              {nbspText(String(block.stepsTitle || copy.productionStepsTitle))}
            </h3>
            <ul className="production__shops">
              {steps.map((step, index) => (
                <li key={step.title}>
                  {/* Водяной знак участка, не шаг процедуры. */}
                  <span className="production__shops-digit" aria-hidden="true">
                    {index + 1}
                  </span>
                  <h4>{nbspText(String(step.title))}</h4>
                  {step.text ? <p>{nbspText(step.text)}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function ContactsSection({
  block,
  contacts,
  siteId,
  pageId,
  form,
  defaultPlace,
  project,
  headingTag,
}: {
  block: LayoutBlock;
  contacts?: SiteContacts | null;
  siteId: number | string;
  pageId?: number | string;
  form?: LayoutBlock | null;
  defaultPlace?: import('../lib/office').ContactPlaceId;
  project?: { id: string; cmsId?: string; slug: string; name: string };
  headingTag?: 'h1' | 'h2';
}) {
  const useSite = block.useSiteContacts !== false;
  const phone = useSite ? contacts?.phone : (block.phone as string | undefined);
  const email = useSite ? contacts?.email : (block.email as string | undefined);
  return (<CMSStaticBlock cmsBlockKey="contactsSection">{(
    <section
      className={
        block.muted === false ? "section" : "section section--muted"
      }
      id="contacts"
      data-cms-block="contactsSection"
    >
      <div className="section__inner contacts">
        <div className="contacts__col" data-cms-block="contactsSection.contacts">
          <div className="contacts__intro">
            {block.showEyebrow !== false ? (
              <p className="eyebrow">{copy.contactsEyebrow}</p>
            ) : null}
            {!block.heading || block.heading === copy.contacts ? (
              <ContactsRegionHeading as={headingTag} />
            ) : (
              <h2>{String(block.heading)}</h2>
            )}
            <p className="contacts__lead">
              {block.body ? String(block.body) : copy.contactsBody}
            </p>
            <div className="contact-list">
              {phone ? (
                <div>
                  <p>{copy.phoneLabel}</p>
                  <div className="contact-list__value">
                    <a href={telHref(phone)} suppressHydrationWarning>{phone}</a>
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
                <ContactsRegionAddressLabel />
                <div className="contact-list__value">
                  <span>{nbspText(copy.officeAddressLine)}</span>
                  <CopyButton value={copy.officeAddressLine} />
                </div>
              </div>
            </div>
          </div>

          <div data-cms-block="contactsSection.places" style={{ display: 'contents' }}><ContactsPlace defaultPlace={defaultPlace} /></div>
        </div>
        <LeadForm
          siteId={siteId}
          pageId={pageId}
          formId="contacts-question"
          projectId={project?.cmsId}
          projectExternalId={project?.id}
          meta={project ? { blockKey: 'contactsSection', projectSlug: project.slug, projectName: project.name } : { blockKey: 'contactsSection' }}
          variant="card"
          withMessage
          heading={form?.heading ? String(form.heading) : copy.haveQuestion}
          body={form?.body ? String(form.body) : copy.haveQuestionBody}
          submitLabel={
            form?.submitLabel ? String(form.submitLabel) : copy.askQuestion
          }
          successText={form?.successText ? String(form.successText) : null}
        />
      </div>
    </section>
  )}</CMSStaticBlock>);
}

function Faq({ block }: { block: LayoutBlock }) {
  const items =
    (block.items as
      Array<{ question?: string; answer?: string }> | undefined) || [];
  return (
    <section className="section">
      <div className="section__inner">
        <h2>{String(block.heading)}</h2>
        <dl className="faq">
          {items.map((item, index) => (
            <div key={index}>
              <dt>{item.question}</dt>
              <dd>{item.answer}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function UnknownBlock({ type }: { type: string }) {
  return (
    <section className="unknown-block" data-unknown-block={type}>
      {copy.unknownBlock}: {type}
    </section>
  );
}

export function BlockRenderer({
  blocks,
  projects,
  stories = [],
  contacts,
  siteId,
  pageId,
}: {
  blocks: LayoutBlock[] | null | undefined;
  projects: CatalogProject[];
  stories?: PublicStory[];
  contacts?: SiteContacts | null;
  siteId: number | string;
  pageId?: number | string;
}) {
  const list = blocks || [];
  const formBlock =
    list.find((block) => block.blockType === "leadForm") || null;
  const hasContacts = list.some(
    (block) => block.blockType === "contactsSection",
  );

  return (
    <>
      {list.map((block, index) => {
        const render = () => {
        if (!isRegisteredBlock(block.blockType)) {
          return (
            <UnknownBlock
              key={`${block.blockType}-${index}`}
              type={block.blockType}
            />
          );
        }
        if (block.blockType === "hero") {
          return <Hero key={index} block={block} />;
        }
        if (block.blockType === "advantagesBar") {
          return <AdvantagesBar key={index} block={block} />;
        }
        if (block.blockType === "popularProjects") {
          return (
            <PopularProjects key={index} block={block} projects={projects} />
          );
        }
        if (block.blockType === "seriesBento") {
          return <SeriesBento key={index} block={block} />;
        }
        if (block.blockType === "mortgageShowcase") return <MortgageShowcase key={index} block={block} pageId={pageId === undefined ? undefined : String(pageId)} />;
        if (block.blockType === "independentReview")
          return (
            <IndependentReview data-cms-content-connected
              key={index}
              showEyebrow={block.showEyebrow !== false}
              headingLines={
                Array.isArray(block.headingLines)
                  ? block.headingLines.map(String)
                  : undefined
              }
            />
          );
        if (block.blockType === "videoTestimonials")
          return (
            <VideoTestimonials data-cms-content-connected
              key={index}
              stories={stories}
              showEyebrow={block.showEyebrow !== false}
            />
          );
        if (block.blockType === "referralProgram")
          return (
            <ReferralProgram data-cms-content-connected key={index} siteId={siteId} pageId={pageId} />
          );
        if (block.blockType === "textSection")
          return <TextSection key={index} block={block} />;
        if (block.blockType === "cta") return <Cta key={index} block={block} />;
        if (block.blockType === "productionSection")
          return <Production key={index} block={block} pageId={pageId === undefined ? undefined : String(pageId)} />;
        if (block.blockType === "contactsSection") {
          return (
            <ContactsSection data-cms-content-connected
              key={index}
              block={block}
              contacts={contacts}
              siteId={siteId}
              pageId={pageId}
              form={formBlock}
            />
          );
        }
        if (block.blockType === "leadForm") {
          if (hasContacts) return null;
          return (
            <section key={index} className="section" id="lead">
              <div className="section__inner contacts">
                <LeadForm
                  siteId={siteId}
                  pageId={pageId}
                  variant="card"
                  heading={String(block.heading)}
                  body={block.body ? String(block.body) : null}
                  submitLabel={
                    block.submitLabel ? String(block.submitLabel) : null
                  }
                  successText={
                    block.successText ? String(block.successText) : null
                  }
                />
              </div>
            </section>
          );
        }
        if (block.blockType === "projectsCatalog") {
          return (
            <PopularProjects key={index} block={block} projects={projects} />
          );
        }
        if (block.blockType === "quiz") {
          // Нет данных или квиз невалиден — QuizBlockLazy вернёт null.
          return (
            <QuizBlockLazy
              key={index}
              quiz={block.quiz}
              heading={block.heading ? String(block.heading) : undefined}
              submitLabel={
                block.submitLabel ? String(block.submitLabel) : undefined
              }
            />
          );
        }
        if (block.blockType === "faq") return <Faq key={index} block={block} />;
        return <UnknownBlock key={index} type={block.blockType} />;
        };
        const content = ['hero', 'popularProjects', 'seriesBento', 'contactsSection', 'independentReview', 'referralProgram'].includes(block.blockType) ? render() : <CMSStaticBlock cmsBlockKey={block.blockType}>{render()}</CMSStaticBlock>;
        // Герой занимает первый экран. Нижние блоки уже в HTML, а их
        // интерактив React дорисовывает после него, не сдвигая вёрстку.
        const scheduled = block.blockType === 'hero' ? content : <Suspense fallback={null}>{content}</Suspense>;
        return <div key={`${block.blockType}-${index}`} data-cms-block={block.blockType} style={{ display: 'contents' }}>{scheduled}</div>;
      })}
    </>
  );
}
import { CMSStaticBlock } from './cms-static-content'
