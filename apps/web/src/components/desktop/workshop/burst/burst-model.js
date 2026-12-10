/*
 * Вылет при выстреле в окне: что правит панель «Вылет» (`BurstInspector.jsx`) и
 * что видит кадр вспышек. Чистые функции над проектом — без React и без
 * холстов, поэтому проверяются тестами без окна.
 *
 * Модель окна проще модели проекта: у человека ОДНИ настройки вылета — набор,
 * режим, куда, сколько, размер, скорость, жизнь, цвет — и список стволов, на
 * которых они стоят. В проекте это запись на ствол (`muzzle.bursts`), записи
 * одного набора настроек установщик собирает в один клон (стволы с одинаковым
 * вылетом делят правило). Правка в панели ложится на все отмеченные стволы
 * разом; пока стволов нет, настройки живут черновиком окна и показываются в
 * кадре как есть.
 */

import {
  MUZZLE_BURST_ALIVE_CAP,
  MUZZLE_BURST_DEFAULT_RATE,
  burstAlive,
  burstCountFor,
  burstFitsFlash,
  burstPictureKey,
  defaultMuzzleBurst,
  findBurstSet,
  findMuzzleShape,
  muzzleLoad,
  serializeProject,
  settleMuzzleLoad,
  withMuzzleBurst,
} from "@modovik/ptfx-studio";
import { WEAPON_SOUND_MAP } from "@modovik/sound-studio";
import { STUDIO_MUZZLE_STOCK } from "@modovik/tracer-contract/muzzle-stock.js";

/** Ствол кадра вспышек: на него смотрит предпросмотр, когда своих стволов нет. */
export const BURST_PREVIEW_WEAPON = "WEAPON_CARBINERIFLE";

/* Поля настроек вылета — всё, кроме ствола. */
const CONFIG_KEYS = Object.freeze([
  "set",
  "mode",
  "direction",
  "count",
  "size",
  "speed",
  "life",
  "spread",
  "colour",
  "colourMode",
  "colour2",
]);

const configOf = (entry) =>
  Object.fromEntries(CONFIG_KEYS.map((key) => [key, entry[key]]));

/** Настройки по умолчанию для набора (без ствола). */
export const defaultBurstConfig = (set = "bubbles") =>
  configOf(defaultMuzzleBurst(BURST_PREVIEW_WEAPON, set));

/** Стволы, у которых в проекте есть вылет. */
export const burstWeapons = (project) =>
  (project?.muzzle?.bursts || []).map((entry) => entry.weapon);

/**
 * Настройки, которые показывает панель: у первого ствола с вылетом, иначе —
 * черновик окна (`draft`) или умолчания.
 */
export function burstConfig(project, draft = null) {
  const first = (project?.muzzle?.bursts || [])[0];
  if (first) return configOf(first);
  return draft
    ? { ...defaultBurstConfig(draft.set), ...draft }
    : defaultBurstConfig();
}

/**
 * Настройки после правки — то же, что делает с записью ствола `withMuzzleBurst`:
 * смена набора берёт умолчания нового (кроме режима «вместе/вместо»).
 */
export function mergeBurstConfig(config, patch) {
  if (patch.set && patch.set !== config.set)
    return { ...defaultBurstConfig(patch.set), mode: config.mode, ...patch };
  return { ...config, ...patch };
}

/** Запись для предпросмотра: настройки панели на предпросмотровом стволе. */
export function previewBurst(project, draft = null) {
  const first = (project?.muzzle?.bursts || [])[0];
  return (
    first || { weapon: BURST_PREVIEW_WEAPON, ...burstConfig(project, draft) }
  );
}

/**
 * Правка настроек на всех отмеченных стволах. Смена набора берёт умолчания
 * нового набора (`withMuzzleBurst`), остальное дописывается к нынешнему.
 */
export function patchBursts(project, patch) {
  let next = serializeProject(project);
  for (const weapon of burstWeapons(next))
    next = withMuzzleBurst(next, weapon, patch);
  return next;
}

/**
 * Отметить или снять стволы: отмеченный получает настройки панели, снятый —
 * штатную вспышку (запись снимается).
 */
export function setBurstWeapons(project, weapons, on, config) {
  let next = serializeProject(project);
  for (const weapon of weapons) {
    if (on) {
      const held = (next.muzzle?.bursts || []).some(
        (entry) => entry.weapon === weapon,
      );
      if (!held) next = withMuzzleBurst(next, weapon, { ...config });
    } else next = withMuzzleBurst(next, weapon, null);
  }
  return next;
}

/** Снять вылет со всех стволов. */
export const clearBursts = (project) =>
  setBurstWeapons(project, burstWeapons(project), false, {});

/**
 * Темп ствола, выстрелов в секунду: по таблице студии (`TimeBetweenShots` из
 * weapons.meta); у ствола без записи — `null` (установка возьмёт темп из файла
 * игры, а окно ориентируется на `MUZZLE_BURST_DEFAULT_RATE`).
 */
export function weaponRate(weapon) {
  const rpm = Number(WEAPON_SOUND_MAP[weapon]?.rpm);
  return Number.isFinite(rpm) && rpm > 0
    ? Math.round((rpm / 60) * 100) / 100
    : null;
}

/** Самый частый темп среди отмеченных стволов — по нему ужимается вылет. */
export function fastestRate(weapons) {
  const rates = weapons.map(weaponRate).filter((rate) => rate !== null);
  return rates.length ? Math.max(...rates) : null;
}

/**
 * Что скажет панель про нагрузку: сколько частиц в воздухе при заданных
 * настройках и темпе, ужмёт ли их установка. `known` — темп взят из таблицы
 * студии, а не умолчанием.
 */
export function burstLoad(config, rate = null) {
  const used = rate ?? MUZZLE_BURST_DEFAULT_RATE;
  const burst = { weapon: BURST_PREVIEW_WEAPON, ...config };
  const settled = burstCountFor(burst, used);
  return {
    rate: used,
    known: rate !== null,
    alive: burstAlive(burst, used),
    cap: MUZZLE_BURST_ALIVE_CAP,
    clamped: settled.clamped,
    count: settled.count,
    life: settled.life,
    floor: settled.floor,
  };
}

/** Правило вспышки ствола: выбранная форма, а у «Своя ствола» — штатная вспышка ствола. */
export const flashRuleOf = (weapon, shape) =>
  findMuzzleShape(shape).rule || STUDIO_MUZZLE_STOCK[weapon]?.flashFx || "";

/**
 * Нагрузка стволов с вылетом или вспышкой — тем же расчётом, что у установки
 * (`settleMuzzleLoad`): вспышка и вылет вместе против одного потолка.
 * `burst` и `flash` — настройки панели для предпросмотра, пока стволов с записью
 * нет (ствол кадра). Возвращает:
 *  • `worst` — самый нагруженный ствол: `{ weapon, rate, known, load, settled }`
 *    (`load` — как есть, `settled` — после ужатия установкой);
 *  • `squeezed` — стволы, у которых установка что-то ужмёт;
 *  • `refused` — стволы, чья пара «форма + ствол» не помещается и в минимуме.
 */
export function muzzleLoads(project, { burst = null, flash = null } = {}) {
  const bursts = new Map(
    (project?.muzzle?.bursts || []).map((entry) => [entry.weapon, entry]),
  );
  const flashes = new Map(
    (project?.muzzle?.flashes || []).map((entry) => [entry.weapon, entry]),
  );
  const held = [...new Set([...bursts.keys(), ...flashes.keys()])];
  const preview = held.length === 0;
  const items = (preview ? [BURST_PREVIEW_WEAPON] : held).map((weapon) => {
    const own = preview ? burst : (bursts.get(weapon) ?? null);
    const look = preview ? flash : (flashes.get(weapon) ?? null);
    /* Пока стволов нет, темп — умолчание панели: ствол кадра ничего не говорит о том, на какие встанет. */
    const rate = preview ? null : weaponRate(weapon);
    const input = {
      rule: flashRuleOf(weapon, look?.shape),
      count: look?.count ?? 1,
      burst: own ? { weapon, ...own } : null,
      rate: rate ?? undefined,
    };
    return {
      weapon,
      rate: rate ?? MUZZLE_BURST_DEFAULT_RATE,
      known: rate !== null,
      load: muzzleLoad(input),
      settled: settleMuzzleLoad(input),
    };
  });
  const worst = items.reduce(
    (top, item) => (item.load.alive > top.load.alive ? item : top),
    items[0],
  );
  return {
    worst,
    squeezed: items.filter(
      (item) => item.settled.burst?.clamped || item.settled.flashClamped,
    ),
    refused: items.filter((item) => item.settled.floor),
    unknown: items.filter((item) => item.settled.unknown),
  };
}

/**
 * Стволы, у которых вылет «вместе со вспышкой» не встанет: вспышка ствола —
 * выбранная форма (`project.muzzle.flashes`), а без неё штатная — уже занимает
 * все семь событий правила игры (снайперские стволы, форма «Звезда»). Установка
 * такие стволы ставит без вылета и говорит словами; панель — заранее. Число
 * событий окно берёт из таблицы, а у вспышки, которой в ней нет, считает, что
 * места хватает: настоящее число установка читает из ядра игрока.
 */
export function burstConflicts(config, weapons, project = null) {
  const shapes = new Map(
    (project?.muzzle?.flashes || []).map((entry) => [
      entry.weapon,
      entry.shape,
    ]),
  );
  return weapons.filter(
    (weapon) =>
      !burstFitsFlash(
        { ...config, weapon },
        flashRuleOf(weapon, shapes.get(weapon)),
      ),
  );
}

/** Нужна ли настройкам картинка человека и есть ли она. */
export function burstNeedsUpload(config) {
  return findBurstSet(config?.set)?.source.kind === "upload";
}

/** Стволы с «своей картинкой» — им нужны байты картинки в установке. */
export const burstUploadWeapons = (project) =>
  (project?.muzzle?.bursts || [])
    .filter((entry) => burstNeedsUpload(entry))
    .map((entry) => entry.weapon);

/** Ключ картинки вылета ствола в хранилище картинок окна. */
export const burstUploadKey = burstPictureKey;

/*
 * Картинка «своей картинки» у вылета одна на все стволы: лежит под ключом
 * предпросмотрового ствола (она есть, пока стволов ещё нет) и копируется на
 * каждый отмеченный ствол — установщик ждёт её по имени ствола.
 */
export const burstPictureAt = (pictures, weapons = []) =>
  [BURST_PREVIEW_WEAPON, ...weapons]
    .map((weapon) => pictures?.[burstPictureKey(weapon)])
    .find(Boolean) || null;

/** Картинки с общей картинкой вылета, положенной на `weapons` (и на предпросмотровый ствол). */
export function shareBurstPicture(pictures, weapons, picture = null) {
  const source = picture || burstPictureAt(pictures, weapons);
  if (!source) return pictures;
  const next = { ...pictures, [burstPictureKey(BURST_PREVIEW_WEAPON)]: source };
  for (const weapon of weapons) next[burstPictureKey(weapon)] = source;
  return next;
}
