/*
 * Слой «добавлено Astral» для интерьеров серверов (27.11.2026): штатное, чего нет в файлах сервера, но что видно на проекте.
 * `SERVER_INTERIOR_ADDITIONS` — слои по `id` (поле `additions` реестра); `serverInteriorAdditions(id)` — слой или `null`.
 * Позиция — в осях MLO; поворот записан так, как его писать в ytyp (знак обратный: для угла θ — (0, 0, −sin θ/2, cos θ/2)).
 */
import {
  ADDITIONS_GTA5RP_CASINO_V1,
  ADDITIONS_GTA5RP_CASINO_V1_ROOMS,
} from "./gta5rp-casino-v1.js";
import {
  ADDITIONS_MAJESTIC_CASINO_NEW_V1,
  ADDITIONS_MAJESTIC_CASINO_NEW_V1_ROOMS,
} from "./majestic-casino-new-v1.js";

export const SERVER_INTERIOR_ADDITIONS = Object.freeze([
  Object.freeze({
    id: "majestic-casino-new-v1",
    pack: "majestic/mj_cazino_new",
    /* Только показ: на сервере эти вещи ставит скрипт — установка их в типы не пишет никогда. */
    previewOnly: true,
    rooms: ADDITIONS_MAJESTIC_CASINO_NEW_V1_ROOMS,
    items: ADDITIONS_MAJESTIC_CASINO_NEW_V1,
  }),
  Object.freeze({
    id: "gta5rp-casino-v1",
    pack: "gta5rp/gta5rp_casino",
    rooms: ADDITIONS_GTA5RP_CASINO_V1_ROOMS,
    items: ADDITIONS_GTA5RP_CASINO_V1,
  }),
]);

export function serverInteriorAdditions(id) {
  return SERVER_INTERIOR_ADDITIONS.find((layer) => layer.id === id) || null;
}
