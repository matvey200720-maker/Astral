import { tr } from "../../locales/ui.js";

// Задания открытки: куда ведёт кнопка и какие слова называют место; какой раздел каталога и какой инструмент мастерской
// называет событие зачёта. Слова задания и самого дня приходят с сервера на шести языках; здесь только названия мест — они
// берутся из словаря окна (русские ключи, `tr`), те же, что в меню каталога и на плитках мастерской.
//
// Слова `target` — общий словарь окна и сервера (ТЗ 19.11.2026): их шлёт окно, по ним сервер сверяет задание дня.

const CATALOG_PLACES = Object.freeze({
  gunpack: { link: { category: "skins" }, path: ["Ганпаки"] },
  selective: { link: { category: "selective" }, path: ["Выборочные"] },
  sounds: { link: { category: "sounds" }, path: ["Звуки"] },
  clothing: { link: { category: "clothing" }, path: ["Одежда"] },
  minimap: {
    link: { category: "for-redux", editor: "minimap" },
    path: ["Миникарта"],
  },
  timecycle: {
    link: { category: "for-redux", editor: "timecycle" },
    path: ["Таймциклы"],
  },
  fonts: {
    link: { category: "for-redux", editor: "fonts" },
    path: ["Шрифты и HUD"],
  },
  reticle: {
    link: { category: "for-redux", editor: "crosshair" },
    path: ["Прицелы"],
  },
  "kill-effect": {
    link: { category: "for-redux", editor: "kill-effects" },
    path: ["Килл-эффекты"],
  },
  tracers: {
    link: { category: "for-redux", editor: "tracers" },
    path: ["Трейсеры"],
  },
  "hit-effect": {
    link: { category: "for-redux", editor: "hit-effects" },
    path: ["Хит-эффекты"],
  },
  effects: {
    link: { category: "for-redux", editor: "fire-explosions" },
    path: ["Эффекты"],
  },
});

const WORKSHOP_PLACES = Object.freeze({
  minimap: { group: { slot: "minimap" }, path: ["Мини-карта"] },
  timecycle: { group: { slot: "timecycle" }, path: ["Таймциклы"] },
  "gun-studio": { group: { section: "gunpacks" }, path: ["Оружие"] },
  worldmap: { group: { slot: "large-map" }, path: ["Большая карта"] },
  clothing: { group: { section: "clothing" }, path: ["Одежда"] },
  reticle: { group: { slot: "crosshair" }, path: ["Прицел"] },
  "kill-effect": { group: { slot: "kill-effects" }, path: ["Килл-эффект"] },
  tracers: { group: { slot: "tracers" }, path: ["Трейсеры"] },
  "hit-effect": {
    group: { slot: "hit-effects" },
    path: ["Эффекты попадания"],
  },
  effects: { group: { slot: "fire-explosions" }, path: ["Огонь и взрывы"] },
  /* «Полоски HP» здесь нет: редактор спрятан и закрыт (владелец, 09.12.2026, `features/workshop/hidden-editors.js`) — задание с ней открыло бы мастерскую без группы. */
});

/**
 * Куда ведёт кнопка задания: `{ page, group, path }`; `path` — русские ключи словаря, `page` — страница оболочки
 * (`catalog`, `workshop`) или `discord` (внешняя ссылка). Место называет сервер в `task.target`:
 * `catalog[:<раздел>]` | `workshop[:<инструмент>]` | `discord`; слова раздела и инструмента — те же, что в событиях зачёта.
 * Слова, которых окно не знает, открывают страницу без группы.
 */
export function taskPlace(task) {
  const [page, id = ""] = String(task?.target ?? "catalog").split(":");
  if (page === "discord") return { page: "discord", group: null, path: [] };
  const known = page === "workshop" ? WORKSHOP_PLACES : CATALOG_PLACES;
  const place = known[id];
  return {
    page: page === "workshop" ? "workshop" : "catalog",
    group: (page === "workshop" ? place?.group : place?.link) ?? null,
    path: place?.path ?? [],
  };
}

const sameWords = (label, key) => label === key || label === tr(key);

const first = (...values) =>
  values.map((value) => String(value ?? "").toLowerCase()).join(" ");

/**
 * Раздел каталога у установленного мода (`catalog_install`): слово из словаря сервера и окна. Определяется по полям мода
 * (`catalogSlot` — редактор, `catalogSection`/`category` — раздел). Не узнали — `other`, он засчитывается только заданиям «любой».
 */
export function sectionOfCatalogMod(mod) {
  if (!mod || typeof mod !== "object") return "other";
  const slot = String(mod.catalogSlot ?? "").toLowerCase();
  const text = first(mod.catalogSection, mod.category, mod.catalogCategory);
  if (slot === "minimap" || slot === "minimap-zoom") return "minimap";
  if (slot === "timecycle") return "timecycle";
  /* Полка «Шрифты и HUD» держит и шрифты, и цвета HUD (`menu-editors.js`: `font`, `hudcolor` → `fonts`). Шрифтов в
     каталоге 13.12 нет, только цвета HUD: без них задание дня 13 «Поставь шрифт» выполнить было нельзя. */
  if (slot === "fonts" || slot === "font" || slot === "hudcolor")
    return "fonts";
  if (slot === "crosshair") return "reticle";
  if (slot === "kill-effects") return "kill-effect";
  if (slot === "tracers") return "tracers";
  if (slot === "hit-effects") return "hit-effect";
  if (slot === "fire-explosions" || slot === "wheel-smoke") return "effects";
  if (/\bselective\b/.test(text)) return "selective";
  if (/gunpack|\bskins\b/.test(text)) return "gunpack";
  if (/\bsounds?\b/.test(text)) return "sounds";
  if (/clothing/.test(text)) return "clothing";
  return "other";
}

/**
 * Инструмент мастерской у применённой работы (`workshop_apply`): по `coverSlotId` слота обложки, ключу работы очереди и
 * названию редактора. Не узнали — `other`, он засчитывается только заданиям «любую работу».
 */
export function toolOfWork(job) {
  if (!job || typeof job !== "object") return "other";
  const slot = String(job.coverSlotId ?? "").toLowerCase();
  if (
    slot === "minimap" ||
    slot === "minimap-zoom" ||
    slot === "minimap-position"
  )
    return "minimap";
  if (slot === "large-map" || slot === "large-map-zoom") return "worldmap";
  if (slot === "crosshair") return "reticle";
  if (slot === "kill-effects") return "kill-effect";
  if (slot === "tracers") return "tracers";
  if (slot === "hit-effects") return "hit-effect";
  if (slot === "timecycle") return "timecycle";
  if (slot === "target-hp") return "target-hp";
  if (slot === "fonts") return "fonts";
  if (slot === "fire-explosions" || slot === "wheel-smoke") return "effects";
  // Одна студия ставит и скин ствола, и покраску одежды; различает их подпись редактора (на языке окна).
  if (/gun-studio/.test(String(job.key ?? "").toLowerCase())) {
    return sameWords(job.editor, "Покраска одежды") ? "clothing" : "gun-studio";
  }
  const text = first(job.key, job.editor);
  if (/gunpack|weapon|ствол|оружи/.test(text)) return "gun-studio";
  if (/clothing|wear|одежд/.test(text)) return "clothing";
  if (/kill-?effect|килл/.test(text)) return "kill-effect";
  if (/tracer|трейсер/.test(text)) return "tracers";
  if (/timecycle|sky|таймцикл|небо/.test(text)) return "timecycle";
  if (/minimap|мини-?карт/.test(text)) return "minimap";
  if (/crosshair|reticle|прицел/.test(text)) return "reticle";
  return "other";
}

const MINUTE = 60_000;

/** Сколько осталось: `{ hours, minutes }` по целым минутам вверх; конец прошёл — нули. */
export function remainingParts(ms) {
  const minutes = Math.max(0, Math.ceil(ms / MINUTE));
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

const MSK_MS = 3 * 3_600_000;
const DAY_MS = 86_400_000;

/**
 * Конец сегодняшней двери по Москве (мс, UTC): ближайшие 00:00 МСК; у дня 31 — 03:00 МСК 1 января, чтобы успели поздравить
 * Киев, Варшава и Берлин. Считается по часам окна — это только подпись «осталось…», забор и зачёт решает сервер.
 */
export function dayDeadline(today, nowMs = Date.now()) {
  const moscow = nowMs + MSK_MS;
  const startToday = Math.floor(moscow / DAY_MS) * DAY_MS - MSK_MS;
  const midnight = startToday + DAY_MS;
  if (today !== 31) return midnight;
  const january = new Date(moscow).getUTCMonth() === 0;
  return (january ? startToday : midnight) + 3 * 3_600_000;
}
