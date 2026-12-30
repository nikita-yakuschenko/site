"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { IconArrowUpRight } from "@tabler/icons-react";
import type { LeadDialogProps } from "./lead-dialog-core";
import { trackMetricaAction } from "../lib/metrica-form-goals";

// Radix-подобное окно и форма нужны только после нажатия. Держим их отдельным
// чанком: страница подгружает его по первому открытию, а не в стартовом бандле.
const LazyLeadDialog = dynamic(() => import("./lead-dialog-core").then(module => module.LeadDialog), { ssr: false });

export function LeadDialog(props: LeadDialogProps) {
  return <LazyLeadDialog {...props} />;
}

/**
 * Кнопка, открывающая эту форму.
 *
 * Нужна затем, что страницы у нас серверные, а состояние «открыто» —
 * клиентское. Без неё каждая страница заводила бы свой «use client»
 * ради одного useState, и способы вызвать форму снова разошлись бы.
 */
export function LeadDialogButton({
  label,
  children,
  className = "btn btn-yellow",
  withArrow = true,
  metricaEvent,
  ...dialog
}: {
  label?: string;
  /** Содержимое кнопки вместо подписи: так карточка целиком становится кнопкой. */
  children?: ReactNode;
  className?: string;
  withArrow?: boolean;
  /** Цель Метрики на нажатие: ипотека, расчёт стоимости и т.п. */
  metricaEvent?: string;
  heading?: string;
  body?: string | null;
  submitLabel?: string;
  pageId?: string;
  formId?: string;
  withMessage?: boolean;
  meta?: Record<string, unknown>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className={className} onClick={() => {
        if (metricaEvent) trackMetricaAction(metricaEvent);
        setOpen(true);
      }}>
        {children ?? label}
        {withArrow ? (
          <IconArrowUpRight size={18} stroke={2} aria-hidden="true" />
        ) : null}
      </button>
      {open ? <LeadDialog {...dialog} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
