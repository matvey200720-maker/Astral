/*
 * Полка «Интерьеры серверов»: чтение реестра — чистые функции без React.
 * Подписи здесь русские (модульные данные), переводятся в месте отрисовки через `tr()`.
 */

import { SERVER_INTERIOR_PROJECTS } from "@modovik/climb-contract/recolor/server-interiors/registry";
import { showHiddenInteriors } from "./enabled.js";
import { isCardTail } from "./server-interiors-cards.js";
import { isReadyInterior } from "./server-interiors-ready.js";

export const PROJECT_TITLES = Object.freeze({
  majestic: "Интерьеры Majestic",
  gta5rp: "Интерьеры GTA 5 RP",
  novarp: "Интерьеры Nova RP",
});

export const projectOf = (id) =>
  SERVER_INTERIOR_PROJECTS.find((project) => project.id === id) || null;

/**
 * Интерьеры проекта для полки: готовые (`server-interiors-ready.js`), которые реестр разрешает показывать (`display` не `hide`); остальные — только в песочнице. Порядок — как в реестре.
 * Карточка из нескольких записей (`server-interiors-cards.js`) — одна плитка: её главная запись; остальные открываются из ленты карточки.
 */
export const interiorsOf = (id) =>
  (projectOf(id)?.interiors || []).filter(
    (interior) =>
      !isCardTail(interior) &&
      ((isReadyInterior(interior) && interior.display !== "hide") ||
        showHiddenInteriors()),
  );

export const interiorByKey = (key) => {
  for (const project of SERVER_INTERIOR_PROJECTS)
    for (const interior of project.interiors)
      if (interior.key === key) return interior;
  return null;
};
