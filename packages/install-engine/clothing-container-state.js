import {
  CLOTHING_CONTAINER,
  CLOTHING_UPDATE_TARGET,
} from "./clothing-update-route.js";

/*
 * Лежит ли в состоянии цели одежда режима RP: вещи в контейнере `astral_rp_clothing.rpf` внутри `update.rpf` (пакет `astral_clothing` им не нужен).
 * Грузится по вызову стража регистрации (`clothingRegistrationStatus`), не при старте: бюджет исходников старта (`tests/main-startup-imports.test.js`).
 */
export const hasClothingContainer = (target) =>
  (target?.installed || []).some((item) =>
    (item?.archiveEntries || []).some(
      (entry) =>
        entry.target === CLOTHING_UPDATE_TARGET &&
        String(entry.entry).startsWith(`${CLOTHING_CONTAINER}/`),
    ),
  );
