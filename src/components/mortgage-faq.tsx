"use client";
import { CMSContentBlock } from './cms-content'

import { nbspText } from "../lib/copy";
import { BankStrip, type BankPartner } from "./bank-strip";
import type { WithFaq } from "../lib/mortgage/content";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./ui/accordion";


const PARTNERS: BankPartner[] = [
  { name: "СберБанк", src: "/logos/banks/sber.svg" },
  { name: "ВТБ", src: "/logos/banks/vtb.svg" },
  { name: "ДОМ.РФ", src: "/logos/banks/domrf.svg" },
  { name: "Россельхозбанк", src: "/logos/banks/rshb.svg" },
  {
    name: "Примсоцбанк",
    src: "/logos/banks/primsoc.svg",
    inkSrc: "/logos/banks/primsoc-ink.svg",
  },
  { name: "Центр-инвест", src: "/logos/banks/centr-invest.svg" },
];

/** FAQ семейной ипотеки + банки в одной секции (без ложной полосы между ними). */
export function MortgageFaq({ content }: { content: WithFaq }) {
  return (<CMSContentBlock cmsBlockKey="MortgageFaq">{(
    <section
      className="section section--muted"
      aria-labelledby="mortgage-faq-title"
    >
      <div className="section__inner">
        <h2 id="mortgage-faq-title">
          <span data-cms-content-field="faqHeading" data-cms-content-label="Заголовок">
            {content.faqHeading}
          </span>
        </h2>
        {/* Несколько ответов открытыми сразу: вопросы читают вразнобой и
            сверяют между собой, а не идут по одному. */}
        <Accordion type="multiple" className="ui-accordion mortgage-faq">
          {content.faq.map((item, index) => (
            <AccordionItem key={item.question} value={`faq-${index}`}>
              <AccordionTrigger>
                <span data-cms-content-field={`faqQuestion${index + 1}`} data-cms-content-label={`Вопрос ${index + 1}`}>
                  {item.question}
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <span data-cms-content-field={`faqAnswer${index + 1}`} data-cms-content-label={`Ответ ${index + 1}`}>
                  {nbspText(item.answer)}
                </span>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        <div className="mortgage-faq__partners">
          <BankStrip partners={PARTNERS} />
        </div>
      </div>
    </section>
  )}</CMSContentBlock>);
}
