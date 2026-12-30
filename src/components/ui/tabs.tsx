"use client";

import { useRef, type ComponentProps } from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { trackMetricaAction } from "../../lib/metrica-form-goals";
import "./tabs.css";

// shadcn/ui default Radix Tabs, with utility styles expressed in CSS
// because this project does not use Tailwind.
export function Tabs({ className = "", onValueChange, value, defaultValue, ...props }: ComponentProps<typeof TabsPrimitive.Root>) {
  // Radix зовёт обработчик и на mousedown, и на фокусе — одна смена вкладки
  // даёт два вызова; цель отправляем только на настоящей смене значения.
  const last = useRef(value ?? defaultValue);
  return <TabsPrimitive.Root
    data-slot="tabs"
    className={`ui-tabs ${className}`}
    {...props}
    value={value}
    defaultValue={defaultValue}
    onValueChange={(next) => {
      if (next !== last.current) {
        last.current = next;
        trackMetricaAction("tab_switch");
      }
      onValueChange?.(next);
    }}
  />;
}

export function TabsList({ className = "", ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List data-slot="tabs-list" className={`ui-tabs-list ${className}`} {...props} />;
}

export function TabsTrigger({ className = "", ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return <TabsPrimitive.Trigger data-slot="tabs-trigger" className={`ui-tabs-trigger ${className}`} {...props} />;
}

export function TabsContent({ className = "", ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content data-slot="tabs-content" className={`ui-tabs-content ${className}`} {...props} />;
}
