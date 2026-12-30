import { IconArrowUpRight } from "@tabler/icons-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { copy, nbspText } from "../lib/copy";
import { mortgageHref, isMortgageProgramHidden, type MortgageProgramId } from "../lib/mortgage";

/**
 * Карточки программ.
 *
 * Страница показывает программы, на которых человек
 * сейчас не находится. Раньше карточек было три и они были вписаны в
 * разметку вручную — семейной среди них не было вовсе, потому что страница
 * была одна и посвящена ей.
 *
 * Картинка у каждой своя и та же, что на главной: ноутбук у IT, колосья у
 * сельской, здание банка у базовых. Семейной в этом ряду достаётся family2 —
 * кадр под квадратную карточку, а не под широкий первый экран.
 */
/* Заявленная ширина кадра не меньше нарисованной: у сельской стояло
   110px при рисуемых 173px — браузер брал вариант в 128 пикселей и
   растягивал его, отчего колосья и мылили. */
const PROGRAM_CARDS: readonly {
  id: MortgageProgramId | "personal-loan";
  className: string;
  title: string;
  rate: string;
  image: string;
  imageW: number;
  imageH: number;
  sizes: string;
  note: ReactNode;
}[] = [
  {
    id: "family",
    className: "mortgage-program--family",
    title: "Семейная ипотека",
    rate: copy.familyMortgage.headingRate,
    image: "/persons/family2.png",
    imageW: 1024,
    imageH: 1024,
    sizes: "190px",
    note: nbspText("Для семей с детьми"),
  },
  {
    id: "it",
    className: "mortgage-program--it",
    title: "IT-ипотека",
    rate: copy.itMortgage.headingRate,
    image: "/persons/it.png",
    imageW: 904,
    imageH: 975,
    sizes: "190px",
    note: (
      <>
        Для специалистов <span>IT-компаний</span>
      </>
    ),
  },
  {
    id: "rural",
    className: "mortgage-program--agro",
    title: "Сельская ипотека",
    rate: "от 3%",
    image: "/img/cards/wheat.png",
    imageW: 919,
    imageH: 1100,
    sizes: "190px",
    note: (
      <>
        {nbspText("Для работников АПК")}
        <br />
        {nbspText("и соц. сферы на селе")}
      </>
    ),
  },
  {
    id: "market",
    className: "mortgage-program--bank",
    title: "Базовые программы",
    rate: "от 16%",
    image: "/persons/bank.png",
    imageW: 1052,
    imageH: 958,
    sizes: "190px",
    note: (
      <>
        {nbspText("Лучшие условия")}
        <br />
        {nbspText("от ведущих банков")}
      </>
    ),
  },
  {
    id: "personal-loan",
    className: "mortgage-program--personal-loan",
    title: "Потребительский кредит",
    rate: nbspText("от 10%"),
    image: "/img/cards/cash.png",
    imageW: 919,
    imageH: 978,
    sizes: "190px",
    note: nbspText("До 5\u00a0млн\u00a0₽"),
  },
];

/** Другие программы — между банками и контактами на странице программы. */
export function MortgageOtherPrograms({
  current,
  heading = "Другие кредитные продукты",
  lead = "Посмотрите другие банковские, кредитные и ипотечные программы",
}: {
  current?: MortgageProgramId;
  heading?: string;
  lead?: string;
}) {
  const cards = PROGRAM_CARDS.filter((card) => card.id !== "rural" && card.id !== (current ?? "personal-loan"));

  return (
    <section
      className="section mortgage-other-programs"
      aria-labelledby="mortgage-other-programs-title"
    >
      <div className="section__inner">
        <h2 id="mortgage-other-programs-title">
          {heading}
        </h2>
        <p className="mortgage-page__lead">{lead}</p>
        <div className="mortgage-showcase__programs">
          {/* Скрытая карточка остаётся null-слотом: ключи CMS привязаны к позициям. */}
          {cards.map((card) => isMortgageProgramHidden(card.id) ? null : (
            <Link
              key={card.id}
              className={`mortgage-program ${card.className}`}
              href={card.id === "personal-loan" ? "/personal-loan" : mortgageHref(card.id)}
            >
              <span>{card.title}</span>
              {/* data-cms-content-connected: в CMS может лежать старая ставка 6%. */}
              <strong data-cms-content-connected>{card.rate}</strong>
              <small>{card.note}</small>
              <Image
                className="mortgage-program__art"
                src={card.image}
                alt=""
                width={card.imageW}
                height={card.imageH}
                sizes={card.sizes}
                quality={90}
              />
              <span className="series-bento__go" aria-hidden="true">
                <IconArrowUpRight size={18} stroke={2} />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
