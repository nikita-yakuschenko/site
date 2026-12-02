"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { LeadDialogButton } from "../../components/lead-dialog";
import { PageHero } from "../../components/page-hero";
import styles from "./personal-loan.module.css";

export function PersonalLoanHero({
  image,
  applicationButton,
}: {
  image: ComponentProps<typeof PageHero>["image"];
  applicationButton: ComponentProps<typeof LeadDialogButton>;
}) {
  return (
    <PageHero
      headingId="personal-loan-title"
      className={styles.hero}
      sectionClassName="mortgage-page mortgage-page--hero"
      title={
        <>
          Кредит на&nbsp;дом<br />
          <em>до&nbsp;5&nbsp;млн, ставка&nbsp;от&nbsp;10%</em>
        </>
      }
      description={
        <>Для клиентов Авангард Строй. <span className={styles.underlined}>Потребительский кредит</span> на строительство дома до 5 млн рублей, ставка от 10%.</>
      }
      image={image}
      variant="family"
      actions={
        <>
          <LeadDialogButton {...applicationButton} />
          <Link className="page-hero__more" href="/catalog">Выбрать проект</Link>
        </>
      }
    />
  );
}
