import type { Metadata } from "next";
import Link from "next/link";
import { IconChevronRight } from "@tabler/icons-react";
import { BlockRenderer } from "../../components/block-renderer";
import { LeadDialogButton } from "../../components/lead-dialog";
import { MortgageOtherPrograms } from "../../components/mortgage-other-programs";
import { MortgageBanner, MortgageSteps } from "../../components/mortgage-page";
import { PersonalLoanHero } from "./personal-loan-hero";
import { PopularProjects } from "../../components/popular-projects";
import { SiteChrome } from "../../components/site-chrome";
import { copy, footerAboutFor, nbspText } from "../../lib/copy";
import { SITE } from "../../lib/site";
import { CmsCatalogProvider } from "../../lib/catalog/cms-provider";
import { HOME_LAYOUT } from "../../lib/home-layout";
import { applyPopularProjects } from "../../lib/popular-content";
import { isCMSUnavailable } from "../../server/cms-request";
import { siteContacts } from "../../server/site-contacts";
import styles from "./personal-loan.module.css";

const applicationButton = {
  label: "Оставить заявку",
  formId: "personal-loan",
  heading: nbspText("Получите до 5\u00a0млн на строительство дома"),
  body: nbspText("Оставьте заявку и получите одобрение кредита на строительство дома"),
  submitLabel: "Оставить заявку",
};
const homeBlocks = HOME_LAYOUT.filter(
  block => block.blockType === "independentReview" || block.blockType === "referralProgram",
);
const contactBlocks = HOME_LAYOUT.filter(
  block => block.blockType === "contactsSection" || block.blockType === "leadForm",
).map(block => {
  if (block.blockType === "leadForm") {
    return {
      ...block,
      body: "Оставьте телефон — расскажем условия потребительского кредита до 5 млн, ставка от 10%.",
    };
  }
  return block;
});

export const metadata: Metadata = {
  title: "Потребительский кредит на строительство дома",
  robots: { index: false },
};

export default async function PersonalLoanPage() {
  const contacts = await siteContacts();
  const { blocks: [popularBlock], projects } = await applyPopularProjects(
    HOME_LAYOUT.filter(block => block.blockType === "popularProjects"),
    new CmsCatalogProvider(),
    SITE.code,
  ).catch(error => {
    if (!isCMSUnavailable(error)) throw error;
    return { blocks: [], projects: [] };
  });

  return (
    <SiteChrome
      name={SITE.name}
      email={SITE.contacts.email}
      address={SITE.contacts.address}
      navigation={[...SITE.navigation]}
      overlay={false}
      footer={SITE.footer.legal}
      about={footerAboutFor(SITE.name)}
      subrow={
        <nav className="project-hero__crumbs" aria-label={copy.crumbsAria}>
          <Link href="/">{copy.breadcrumbsHome}</Link>
          <IconChevronRight size={14} stroke={2} aria-hidden="true" />
          <span aria-current="page">Потребительский кредит</span>
        </nav>
      }
    >
      <main className={styles.page}>
        <PersonalLoanHero image={copy.familyMortgage.heroImage} applicationButton={applicationButton} />
        <MortgageSteps content={{
          ...copy.familyMortgage,
          steps: copy.familyMortgage.steps.map(step => step.title === "Строительство дома"
            ? { ...step, text: "Производим и строим дом согласно графику." }
            : step),
        }} />
        {popularBlock && <PopularProjects id="projects" block={{ ...popularBlock, muted: false }} projects={projects} highlightCards />}
        <MortgageBanner headingId="personal-loan-banner-title" image={copy.familyMortgage.midCtaImage} reversed>
          <h2 id="personal-loan-banner-title" className={styles.bannerTitle}>
            Решение{" "}<br className={styles.bannerMobileBreak} />
            <span className={styles.bannerPhrase}>для крупных планов</span><br />
            <span className={styles.bannerPhrase}>Кредит <em>до&nbsp;5&nbsp;млн&nbsp;₽</em></span><br />
            <span className={styles.bannerPhrase}>по ставке <em>от&nbsp;10%</em></span>
          </h2>
          <p>Оставьте заявку, и мы расскажем об условиях потребительского кредита на строительство дома.</p>
          <div className={styles.bannerActions}>
            <LeadDialogButton {...applicationButton} />
            <Link className={styles.bannerLink} href="/catalog">Выбрать проект</Link>
          </div>
        </MortgageBanner>
        <BlockRenderer blocks={homeBlocks} projects={projects} siteId={SITE.id} />
        <MortgageOtherPrograms
          heading="Другие кредитные продукты"
          lead="Посмотрите другие банковские, кредитные и ипотечные программы"
        />
        <BlockRenderer blocks={contactBlocks} projects={projects} contacts={contacts} siteId={SITE.id} />
      </main>
    </SiteChrome>
  );
}
