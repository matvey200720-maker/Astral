/*
 * Паки Astral, которые клиент Majestic пропускает (15.12.2026, журнал игрока Astral 1.0.38): в `client_*.log` Majestic на каждый запуск стоят строки
 * `Skipping game DLC: dlcpacks:/astral_audio/ (not whitelisted)` и то же для `astral_places`; сводка `majesticDlcDigest` (`app-log-sources.js`) называет их в журнале игрока.
 * Работа, которая встала в такой пакет, на Majestic не видна, а установка при этом отвечала «установлено» — игрок заходил на сервер и не находил ничего.
 *
 * Что делает Astral, когда выбран «Majestic» (или найден только он: `ASTRAL_RP_SERVER=majestic`, `rp-mode-channel.js`):
 *   • места идут контейнером `x64/astral/*.rpf` в `update.rpf`, который Majestic читает; отказ контейнера больше не откатывается тихо на `astral_places`, а доходит до человека словами;
 *   • звук ствола и попадания из студии складываются только в `astral_audio` (метаданные, деревья, личный банк) — контейнера для них нет, установка отказывает до записи в игру.
 * Другие пакеты (`astral_weapons`, `astral_clothing`, дороги, растительность) не затронуты: клиент Majestic их в этой сводке не называл.
 *
 * Модуль без чужих импортов, кроме имени переменной режима: его берут и места установки, и студия звука, и окно по ответу статуса.
 */

import { RP_SERVER_ENV } from "./rp-mode-channel.js";

/** Паки, которые клиент Majestic явно пропускает (факт журнала 15.12.2026). */
export const MAJESTIC_SKIPPED_PACKS = Object.freeze([
  "astral_audio",
  "astral_places",
]);

/** Код отказа в строке сообщения: окно (`rp-update-notes.js`) переводит по нему на язык интерфейса. */
export const MAJESTIC_SKIP_CODE = "majestic-pack-skipped";

/** Режим RP включён для Majestic (выбор человека «Majestic» или найден один Majestic). Пусто и «gta5rp» — не Majestic. */
export function isMajesticRoute(env = process.env) {
  return (
    String(env?.[RP_SERVER_ENV] ?? "")
      .trim()
      .toLowerCase() === "majestic"
  );
}

/** Хвост строки отказа: клиент пропускает пакет, прежним путём работа не была бы видна. Начинается с кода, по которому окно находит строку. */
export const majesticSkipTail = (pack) =>
  `Majestic: отказ ${MAJESTIC_SKIP_CODE} (${pack}): клиент Majestic пропускает пакет ${pack} («Skipping game DLC … not whitelisted», журнал игрока 15.12.2026), работа в нём на сервере не видна. Ничего не записано.`;

/** Ошибка отказа: ставить в пакет, который Majestic пропускает, нечем и незачем. `pack` — имя пакета, `what` — что ставилось (для журнала). */
export class MajesticPackSkipped extends Error {
  constructor(pack, what = "") {
    super(`${what ? `${what}: ` : ""}${majesticSkipTail(pack)}`);
    this.name = "MajesticPackSkipped";
    this.code = MAJESTIC_SKIP_CODE;
    this.pack = pack;
  }
}

/**
 * Отказывает, если выбран Majestic и работа ляжет в пакет из списка пропускаемых. Больше ничего не делает: вне режима Majestic ответ пустой, поведение прежнее.
 * @param {string} pack имя пакета (`astral_audio`, `astral_places`)
 * @param {{ env?: object, what?: string }} [options]
 */
export function assertPackVisibleOnMajestic(
  pack,
  { env = process.env, what = "" } = {},
) {
  if (!MAJESTIC_SKIPPED_PACKS.includes(pack)) return;
  if (isMajesticRoute(env)) throw new MajesticPackSkipped(pack, what);
}
