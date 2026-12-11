/*
 * Корзинка своей картинки флага (V1, правило владельца: на своём — корзинка, без подтверждения; ведущая 11.12).
 *
 * Корзинка у места (у «Всех флагов» или у вида) убирает картинку из работы: облик места забывает её, выбранная — встаёт
 * «Как в игре». Сам файл лежит в хранилище окна под отпечатком (`hangar-emblem:<sha256>`) и не трогается: его может держать
 * другое место (другой вид, «Все флаги», другая мастерская, «Мои работы»), а «Отменить» должно вернуть картинку. В игру
 * уходят только картинки, на которые ссылается работа (`flagsImageAssets`).
 *
 * Вид, чей облик после корзинки совпал с «Всеми флагами», снова «как у всех»: правок у него не осталось, и «Вернуть всё»
 * гаснет, если их не осталось нигде.
 */

import {
  clearFlagLook,
  flagIsOwn,
  flagLookOf,
  normalizeFlagsProject,
  updateFlagLook,
} from "@modovik/climb-contract/recolor/flags";
import { ALL_FLAGS } from "./flags-text.js";

const NO_IMAGE = Object.freeze({ asset: "", name: "", width: 0, height: 0 });

/** Работа без своей картинки у места `target` (`ALL_FLAGS` или вид). */
export function dropFlagImage(input, target) {
  const project = normalizeFlagsProject(input);
  const look = target === ALL_FLAGS ? project.all : flagLookOf(project, target);
  if (!look.image.asset) return project;
  const next = updateFlagLook(project, target, {
    image: NO_IMAGE,
    ...(look.mode === "image" ? { mode: "standard" } : {}),
  });
  if (target === ALL_FLAGS || !flagIsOwn(next, target)) return next;
  return JSON.stringify(flagLookOf(next, target)) === JSON.stringify(next.all)
    ? clearFlagLook(next, target)
    : next;
}
