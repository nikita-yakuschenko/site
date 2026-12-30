"use client";

import Image from "next/image";
import { optimizedSrc } from '../lib/media';
import { useEffect, useState } from "react";
import { PhotoLightbox } from "./photo-lightbox";
import { trackMetricaAction } from "../lib/metrica-form-goals";
import { PlanChangePrompt } from "./plan-change-prompt";
import { copy } from "../lib/copy";
import { isPlanVariants, planFloorImages } from '../lib/catalog/project-plans-data';
import type { CatalogProject, PlanFloor, PlanVariant } from "../lib/catalog/types";

/**
 * Планировка.
 *
 * Планы одного дома — это чаще не этажи, а варианты расстановки: коробка
 * та же, состав комнат разный. Поэтому они не выкладываются рядом, а
 * переключаются: сравнивать варианты имеет смысл на одном месте, глядя на
 * одну и ту же коробку.
 *
 * Рядом с чертежом — экспликация. Чертёж отвечает на вопрос «как
 * устроено», список — «сколько чего»; на самом чертеже подписи мелкие, и
 * читать по ним площади неудобно.
 *
 * Чертёж открывается во весь экран: подписи на нём мелкие, и на ширине
 * колонки их не прочитать.
 *
 * В подключённых к CMS вариантах изображение и экспликация обязательны
 * для каждого этажа. Старый список картинок остаётся только запасным
 * представлением для ещё не перенесённых проектов.
 */
export function ProjectPlans({ project, variants: savedVariants, connected = false }: { project: CatalogProject; variants?: PlanVariant[]; connected?: boolean }) {
  const [draft, setDraft] = useState<PlanVariant[] | null>(null);
  const database = connected || draft !== null;
  const variants = draft ?? savedVariants ?? project.plans ?? [];
  useEffect(() => {
    if (window.parent === window || !new URLSearchParams(window.location.search).has('cmsPreview')) return;
    const allowed = new Set(['http://localhost:3001', 'https://cms.avgst.ru']);
    const receive = (event: MessageEvent) => {
      if (event.source === window.parent && allowed.has(event.origin) && event.data?.type === 'avgst:preview-plans' && isPlanVariants(event.data.variants)) setDraft(event.data.variants);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);
  const [activeVariant, setActiveVariant] = useState(0);
  const [activeFloor, setActiveFloor] = useState(0);
  // Выбранное изображение этажа; null — порядок по умолчанию из CMS.
  const [sheetKind, setSheetKind] = useState<'plan' | 'cut3d' | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  if (!variants.length) {
    if (database || !project.floorPlans.length) return null;
    return (
      <section
        className="section section--muted"
        data-cms-block="ProjectPlans"
        data-content-source={database ? "database" : "mock"}
        aria-labelledby="project-plans-title"
      >
        <div className="section__inner">
          <h2 id="project-plans-title" data-cms-block="ProjectPlans.heading">
            {project.readyHome ? "Планировка дома" : copy.plansHeading}
          </h2>
          <div className="project-plans">
            {project.floorPlans.map((src, index) => (
              <button
                key={src}
                type="button"
                aria-label={copy.galleryOpen}
                onClick={() => { trackMetricaAction('plan_open'); setOpen(index); }}
              >
                <Image
                  src={optimizedSrc(src)}
                  unoptimized={src.startsWith('/')}
                  alt={copy.plansHeading}
                  width={1600}
                  height={1200}
                  sizes="(min-width: 900px) 50vw, 100vw"
                />
              </button>
            ))}
          </div>
          <PlanChangePrompt />
        </div>

        {open !== null ? (
          <PhotoLightbox
            images={project.floorPlans}
            index={open}
            onIndex={setOpen}
            onClose={() => setOpen(null)}
          />
        ) : null}
      </section>
    );
  }

  const selectedVariant = Math.min(activeVariant, variants.length - 1);
  const currentVariant = variants[selectedVariant]!;
  const currentFloors = currentVariant.floors?.length
    ? currentVariant.floors
    : currentVariant.image && currentVariant.rooms
      ? [{ label: "1 этаж", image: currentVariant.image, rooms: currentVariant.rooms }]
      : [];
  const selectedFloor = Math.min(activeFloor, currentFloors.length - 1);
  const current = currentFloors[selectedFloor];

  if (!current) return null;

  const floorImages = planFloorImages(current);
  // Переключатель меняет картинку этажа; без выбора в CMS показываем первую по порядку.
  const shownImage = floorImages.find((item) => item.kind === sheetKind) ?? floorImages[0]!;
  const shownFor = (floor: PlanFloor) => {
    const images = planFloorImages(floor);
    return (images.find((item) => item.kind === sheetKind) ?? images[0]!).image;
  };
  const lightboxShowsFloors = currentFloors.length > 1;
  const lightboxItems = lightboxShowsFloors
    ? currentFloors.map((floor) => ({ label: floor.label, image: shownFor(floor), rooms: floor.rooms }))
    : variants.flatMap((variant) => {
        if (variant.image && variant.rooms) {
          return [{ label: variant.label, image: variant.image, rooms: variant.rooms }];
        }
      const firstFloor = variant.floors?.[0];
      return firstFloor ? [{ label: variant.label, image: shownFor(firstFloor), rooms: firstFloor.rooms }] : [];
      });

  return (
    <section
      className="section section--muted"
      data-cms-block="ProjectPlans"
      data-content-source={database ? "database" : "mock"}
      aria-labelledby="project-plans-title"
    >
      <div className="section__inner">
        <h2 id="project-plans-title" data-cms-block="ProjectPlans.heading">
          {project.readyHome ? "Планировка дома" : copy.plansHeading}
        </h2>

        {variants.length > 1 ? (
          <div className="project-plans__tabs" data-cms-block="ProjectPlans.variants" role="tablist" aria-label="Варианты планировки">
            {variants.map((variant, index) => (
              <button
                key={`${variant.label}-${index}`}
                type="button"
                role="tab"
                aria-selected={index === selectedVariant}
                className={
                  index === selectedVariant
                    ? "project-plans__tab project-plans__tab--on"
                    : "project-plans__tab"
                }
                onClick={() => {
                  if (index !== selectedVariant) trackMetricaAction('plan_tab_switch');
                  setActiveVariant(index);
                  setActiveFloor(0);
                  setSheetKind(null);
                  setOpen(null);
                }}
              >
                {variant.label}
              </button>
            ))}
          </div>
        ) : null}

        <div className="project-plans__body">
          <div className="project-plans__view">
            {current.cut3d ? (
              <div className="project-plans__image-tabs" role="tablist" aria-label="Изображение этажа">
                {floorImages.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    role="tab"
                    aria-selected={item === shownImage}
                    className={item === shownImage ? "is-active" : undefined}
                    onClick={() => {
                      if (item !== shownImage) trackMetricaAction('plan_tab_switch');
                      setSheetKind(item.kind);
                      setOpen(null);
                    }}
                  >
                    {item.kind === "cut3d" ? "3D-разрез" : "План"}
                  </button>
                ))}
              </div>
            ) : null}
            <button
              type="button"
              className="project-plans__sheet"
              aria-label={copy.galleryOpen}
              onClick={() => { trackMetricaAction('plan_open'); setOpen(lightboxShowsFloors ? selectedFloor : selectedVariant); }}
            >
              <Image
                key={shownImage.image}
                src={shownImage.image}
                unoptimized
                alt={`${shownImage.kind === "cut3d" ? "3D-разрез" : copy.plansHeading}: ${currentVariant.label}, ${current.label}`}
                width={1680}
                height={1188}
                sizes="(min-width: 900px) 62vw, 100vw"
              />
            </button>
          </div>

          <div className="project-plans__side">
            <div className="project-plans__legend">
              <div className="project-plans__legend-head">
                <p className="project-plans__legend-title">{copy.plansLegend}</p>
              </div>
              {currentFloors.length > 1 ? (
                <div className="project-plans__floor-tabs" role="tablist" aria-label="Этаж дома">
                  {currentFloors.map((floor, index) => (
                    <button
                      key={`${floor.label}-${index}`}
                      type="button"
                      role="tab"
                      aria-selected={index === selectedFloor}
                      className={index === selectedFloor ? "is-active" : undefined}
                      onClick={() => {
                        setActiveFloor(index);
                        setSheetKind(null);
                        setOpen(null);
                      }}
                    >
                      {floor.label}
                    </button>
                  ))}
                </div>
              ) : null}
              <dl>
                {current.rooms.map((room, index) => (
                  <div key={`${room.name}-${index}`}>
                    <dt>{room.name}</dt>
                    <dd>{/[мm][²2]/.test(room.area) ? room.area : `${room.area} м²`}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <PlanChangePrompt planLabel={[currentVariant.label, currentFloors.length > 1 ? current.label : ""].filter(Boolean).join(", ")} />
          </div>
        </div>
      </div>

      {/* Листаем варианты того же дома: их и показывает просмотр. */}
      {open !== null ? (
        <PhotoLightbox
          images={lightboxItems.map((item) => item.image!)}
          labels={lightboxItems.map((item) => item.label)}
          variantLabels={lightboxItems.map((item) => item.label)}
          index={Math.min(open, lightboxItems.length - 1)}
          onIndex={(next) => {
            setOpen(next);
            if (lightboxShowsFloors) setActiveFloor(next);
            else {
              setActiveVariant(next);
              setActiveFloor(0);
            }
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </section>
  );
}
