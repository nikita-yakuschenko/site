import { CMSStaticBlock } from '../../components/cms-static-content'
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { SiteChrome } from "../../components/site-chrome";
import { copy, footerAboutFor } from "../../lib/copy";
import { renderMdDoc } from "../../lib/md-doc";
import { SITE } from "../../lib/site";

export const metadata: Metadata = {
  title: copy.personalData,
  description: copy.personalDataLead,
  alternates: { canonical: '/privacy' },
};

/** Политика обработки персональных данных. */
export default function PrivacyPage() {
  const source = readFileSync(
    join(process.cwd(), "docs/politika_obrabotki_personalnyh_dannyh_final.md"),
    "utf8",
  );

  return (
    <SiteChrome
      name={SITE.name}
      phone={SITE.contacts.phone}
      email={SITE.contacts.email}
      address={SITE.contacts.address}
      navigation={[...SITE.navigation]}
      overlay={false}
      footer={SITE.footer.legal}
      about={footerAboutFor(SITE.name)}
    >
      <main>
        <CMSStaticBlock cmsBlockKey="PageprivacySection0" scope={"/privacy"}><section className="section legal-doc">
          <div className="section__inner legal-doc__inner">
            {renderMdDoc(source, {
              backHref: "/#footer",
              backLabel: "Вернуться на главную",
            })}
          </div>
        </section></CMSStaticBlock>
      </main>
    </SiteChrome>
  );
}
