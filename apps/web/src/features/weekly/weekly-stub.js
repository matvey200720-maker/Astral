// Заглушка «Витрины недели» для песочницы: сервера нет, ответ устроен, как у `GET /api/v1/app/weekly` после главного процесса
// (`apps/desktop/src/weekly-client.js`, договор 05.12.2026). Моды берутся из каталога песочницы — первые с обложками.
//   ?weekly=none      — ни буста, ни поддержки (карты закрыты, истории нет);
//   ?weekly=boost     — только буст (история — две прошлые недели буста);
//   ?weekly=support   — только поддержка;
//   ?weekly=both      — оба статуса, вкладки переключаются;
//   ?weekly=ended     — буст закончился: история «Недоступно», моды в каталоге не ставятся;
//   ?weekly=empty     — буст есть, а карты недели ещё не записаны (сервер раньше подборки);
//   ?weekly=soon      — витрина ещё не запущена: неделя 0, без номера, карт и истории, отсчёт до запуска;
//   ?weekly=offline   — нет связи с облаком;
//   ?weekly=signedout — человек не вошёл;
//   ?weekly=absent    — облако без витрины (edge до выкладки её сервера): значка в рейке нет.
// Без параметра — как `none`. Перевёрнутые карты помнит окно (`localStorage astral-weekly-flipped`), как в приложении.
// Карты — по одной на группу вариантов, как у сервера; первая карта буста — с цветами. В каталоге песочницы групп нет, поэтому
// у неё два цвета-копии (та же обложка, подписи недели 1): только чтобы был виден переключатель на карте и его перевод.

import { listedCatalogMods, variantSiblings } from "../../catalog-utils.js";
import { isHudColour } from "../catalog/hud-colour-hidden.js";

const SCENARIOS = [
  "none",
  "boost",
  "support",
  "both",
  "ended",
  "empty",
  "soon",
  "offline",
  "signedout",
  "absent",
];
const DAY_MS = 86_400_000;
const MSK_MS = 3 * 3_600_000;

function scenario() {
  try {
    const value = new URLSearchParams(globalThis.location?.search).get(
      "weekly",
    );
    return SCENARIOS.includes(value) ? value : null;
  } catch {
    return null;
  }
}

const day = (time) => new Date(time).toISOString().slice(0, 10);

// Неделя 2 витрины — с понедельника 14.12.2026 00:00 по Москве (неделя 1 — с запуска, 06.12), дальше по понедельникам.
const WEEK_TWO = Date.UTC(2026, 11, 14);

/**
 * Начало недели витрины: понедельник 00:00 по Москве, номер — по порядку от недели 2. В песочнице номер не меньше 3, чтобы у
 * истории были две прошлые недели.
 */
function weekOf(now = Date.now()) {
  const moscow = new Date(now + MSK_MS);
  const sinceMonday = (moscow.getUTCDay() + 6) % 7;
  const start = Date.UTC(
    moscow.getUTCFullYear(),
    moscow.getUTCMonth(),
    moscow.getUTCDate() - sinceMonday,
  );
  const week = Math.max(3, 2 + Math.floor((start - WEEK_TWO) / (7 * DAY_MS)));
  return { start, week };
}

const hasCover = (mod) => Boolean(mod?.id && (mod.cover || mod.image));

/** Двенадцать модов витрины из каталога: три буста, три поддержки и шесть в историю. */
function picksOf(catalog) {
  const all = catalog?.mods || [];
  const listed = listedCatalogMods(all).filter(
    (mod) => hasCover(mod) && !isHudColour(mod),
  );
  if (!listed.length) return null;
  const grouped = listed.find((mod) => variantSiblings(mod, all).length > 1);
  const mods = grouped
    ? [grouped, ...listed.filter((mod) => mod !== grouped)]
    : listed;
  const at = (index) => mods[index % mods.length].id;
  const ids = Array.from({ length: 12 }, (_, index) => at(index));
  return {
    boost: ids.slice(0, 3),
    support: ids.slice(3, 6),
    older: ids.slice(6, 9),
    oldest: ids.slice(9, 12),
  };
}

function stateOf(kind, picks, now = Date.now()) {
  const { start, week } = weekOf(now);
  const weekStart = day(start);
  const previous = (count) => ({
    week: week - count,
    weekStart: day(start - count * 7 * DAY_MS),
  });
  if (kind === "soon")
    return {
      week: 0,
      weekStart: "",
      nextChangeAt: new Date(start + 7 * DAY_MS - MSK_MS).toISOString(),
      status: { linked: true, boost: true, support: false },
      lastSeen: { boost: "", support: "" },
      current: {
        boost: { count: 0, mods: [] },
        support: { count: 0, mods: [] },
      },
      history: [],
    };
  const boost = kind === "boost" || kind === "both" || kind === "empty";
  const count = kind === "empty" ? 0 : 3;
  const support = kind === "support" || kind === "both";
  const history = {
    none: [],
    empty: [],
    boost: [
      { ...previous(1), side: "boost", mods: picks.older },
      { ...previous(2), side: "boost", mods: picks.oldest },
    ],
    support: [
      { ...previous(1), side: "support", mods: picks.older },
      { ...previous(2), side: "support", mods: picks.oldest },
    ],
    both: [
      { ...previous(1), side: "boost", mods: picks.older },
      { ...previous(1), side: "support", mods: picks.oldest },
    ],
    ended: [
      { ...previous(1), side: "boost", mods: picks.older },
      { ...previous(2), side: "boost", mods: picks.oldest },
    ],
  }[kind];
  return {
    week,
    weekStart,
    nextChangeAt: new Date(start + 7 * DAY_MS - MSK_MS).toISOString(),
    status: { linked: true, boost, support },
    lastSeen: {
      boost: kind === "ended" ? day(start - 2 * DAY_MS) : "",
      support: "",
    },
    current: {
      boost: { count, mods: boost && count ? picks.boost : [] },
      support: { count, mods: support && count ? picks.support : [] },
    },
    history,
  };
}

const SANDBOX_COLOURS = ["Неоновый фиолет", "Пыльная сирень", "Маджента"];

/** Песочница без групп цветов: карта `id` получает два цвета-копии одной группы. */
function withSandboxColours(mods, id) {
  const card = mods.find((mod) => mod.id === id);
  if (!card || variantSiblings(card, mods).length > 1) return mods;
  const group = `sandbox-weekly/${id}`;
  const coloured = (label, order, colourId) => ({
    ...card,
    id: colourId,
    domain: {
      ...(card.domain || {}),
      variant: { group, label, order, default: order === 0 },
    },
  });
  const copies = SANDBOX_COLOURS.slice(1).map((label, index) =>
    coloured(label, index + 1, `${id}-colour-${index + 1}`),
  );
  return [
    ...mods.map((mod) =>
      mod.id === id ? coloured(SANDBOX_COLOURS[0], 0, id) : mod,
    ),
    ...copies,
  ];
}

/** Моды витрины, которые приложение подмешало бы в каталог (`weekly-lazy.js`): открытые карты недели и вся история. */
export function markWeeklyPicks(source) {
  const kind = scenario();
  if (!kind || ["offline", "signedout", "absent"].includes(kind)) return source;
  const first = picksOf(source);
  if (!first) return source;
  const catalog = {
    ...source,
    mods: withSandboxColours(source.mods, first.boost[0]),
  };
  const picks = picksOf(catalog);
  const state = stateOf(kind, picks);
  const delivered = new Set([
    ...state.current.boost.mods,
    ...state.current.support.mods,
    ...state.history.flatMap((entry) => entry.mods),
  ]);
  if (!delivered.size) return catalog;
  // Место открывает всю группу: цвета карт тоже приходят в каталог (сервер — `/app/weekly/mods`).
  for (const mod of catalog.mods)
    if (delivered.has(mod.id))
      for (const variant of variantSiblings(mod, catalog.mods))
        delivered.add(variant.id);
  return {
    ...catalog,
    mods: catalog.mods.map((mod) =>
      delivered.has(mod.id) ? { ...mod, weeklyPick: true, unique: true } : mod,
    ),
  };
}

/** Мост песочницы: `getWeeklyState` ждёт каталог песочницы (моды витрины — из него) не дольше 15 секунд. */
export function weeklyHarness(lastCatalog) {
  return {
    getWeeklyState: async () => {
      const kind = scenario() || "none";
      if (kind === "offline") throw new Error("Нет связи с облаком");
      if (kind === "signedout") throw new Error("Sign in to Astral first");
      if (kind === "absent") return null;
      for (let waited = 0; waited < 15_000; waited += 250) {
        const picks = picksOf(lastCatalog());
        if (picks) return stateOf(kind, picks);
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      throw new Error("Каталог песочницы не загрузился");
    },
  };
}
