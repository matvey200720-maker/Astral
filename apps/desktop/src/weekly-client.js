/*
 * «Витрина недели» (владелец 05.12.2026): клиент облака в главном процессе.
 *
 * Договор — `GET /api/v1/app/weekly`. Каждую неделю по 3 мода бустерам сервера Discord и 3 мода поддержавшим проект. Недели
 * идут по номерам 1, 2, 3… (не ISO, решение 05.12.2026), у каждой — начало: неделя 1 — с запуска витрины, дальше по
 * понедельникам 00:00 по Москве; нет записи на новый понедельник — длится прежняя. До запуска неделя 0: ни даты, ни карт, ни
 * истории. Статус (буст, роль Supporter) сервер узнаёт у Discord сам, неделю выбирает сам: часам ПК он не верит. Окно получает ответ только после строгой сверки ключей, как у календаря (`advent-client.js`): лишний ключ, пропавший
 * ключ, моды у закрытой стороны — отказ, а не «кое-как показали».
 */

export const WEEKLY_PATH = "/api/v1/app/weekly";
/* Страница каталога v2 из открытых модов витрины и модов истории (договор, как `advent/gifts`). */
export const WEEKLY_MODS_PATH = "/api/v1/app/weekly/mods";
export const WEEKLY_SIDES = Object.freeze(["boost", "support"]);
const CARDS = 3;
const HISTORY_LIMIT = 104;
const CATALOG_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DAY = /^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;

const exactKeys = (value, expected) =>
  Boolean(value) &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).sort().join(",") === [...expected].sort().join(",");

const invalid = (what) =>
  new Error(`Astral cloud returned an invalid weekly ${what}.`);

// Номер недели витрины по порядку: 1 — первая; 0 — витрина ещё не запущена.
const WEEK_LIMIT = 1_000_000;
const isWeek = (value) =>
  Number.isInteger(value) && value >= 1 && value <= WEEK_LIMIT;

// Дата `ГГГГ-ММ-ДД`, которая и правда есть в календаре (не 31 февраля).
function isDay(value) {
  if (typeof value !== "string" || !DAY.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

// Полночь даты по Москве (UTC+3 без перехода на летнее время).
const moscowMidnight = (value) => Date.parse(`${value}T00:00:00+03:00`);

function projectMods(value, limit, what) {
  if (!Array.isArray(value) || value.length > limit) throw invalid(what);
  const seen = new Set();
  for (const id of value) {
    if (typeof id !== "string" || !CATALOG_ID.test(id) || seen.has(id))
      throw invalid(what);
    seen.add(id);
  }
  return [...value];
}

function projectStatus(value) {
  if (!exactKeys(value, ["linked", "boost", "support"]))
    throw invalid("status");
  if (
    ![value.linked, value.boost, value.support].every(
      (flag) => typeof flag === "boolean",
    )
  )
    throw invalid("status");
  // Без привязки Discord статуса быть не может.
  if (!value.linked && (value.boost || value.support)) throw invalid("status");
  return { linked: value.linked, boost: value.boost, support: value.support };
}

function projectLastSeen(value) {
  if (!exactKeys(value, WEEKLY_SIDES)) throw invalid("last seen");
  for (const side of WEEKLY_SIDES)
    if (value[side] !== "" && !isDay(value[side])) throw invalid("last seen");
  return { boost: value.boost, support: value.support };
}

// Текущая неделя стороны: сколько карт задано и моды — только если сторона открыта (закрытые карты не выдают, что под ними).
function projectCurrent(value, status) {
  if (!exactKeys(value, WEEKLY_SIDES)) throw invalid("current");
  const current = {};
  for (const side of WEEKLY_SIDES) {
    const item = value[side];
    if (!exactKeys(item, ["count", "mods"])) throw invalid("current");
    const { count } = item;
    if (!Number.isInteger(count) || count < 0 || count > CARDS)
      throw invalid("current");
    const mods = projectMods(item.mods, count, "current mods");
    if (!status[side] && mods.length) throw invalid("current mods");
    current[side] = { count, mods };
  }
  return current;
}

// Прошлые недели: номер меньше текущего, начало не позже её начала, одна запись на сторону недели.
function projectHistory(value, week, weekStart) {
  if (!Array.isArray(value) || value.length > HISTORY_LIMIT)
    throw invalid("history");
  const seen = new Set();
  return value.map((item) => {
    if (!exactKeys(item, ["week", "weekStart", "side", "mods"]))
      throw invalid("history");
    if (
      !isWeek(item.week) ||
      item.week >= week ||
      !isDay(item.weekStart) ||
      item.weekStart > weekStart ||
      !WEEKLY_SIDES.includes(item.side) ||
      seen.has(`${item.side}:${item.week}`)
    )
      throw invalid("history");
    seen.add(`${item.side}:${item.week}`);
    const mods = projectMods(item.mods, CARDS, "history mods");
    if (!mods.length) throw invalid("history mods");
    return {
      week: item.week,
      weekStart: item.weekStart,
      side: item.side,
      mods,
    };
  });
}

/** Состояние витрины: неделя, когда сменится, статус, что видно сейчас и что собрано в историю. */
export function projectWeeklyState(payload) {
  if (
    !exactKeys(payload, [
      "week",
      "weekStart",
      "nextChangeAt",
      "status",
      "lastSeen",
      "current",
      "history",
    ])
  )
    throw invalid("state");
  const { week, weekStart, nextChangeAt } = payload;
  const change =
    typeof nextChangeAt === "string" ? Date.parse(nextChangeAt) : NaN;
  if (!Number.isFinite(change)) throw invalid("week");
  const status = projectStatus(payload.status);
  const current = projectCurrent(payload.current, status);
  if (week === 0) {
    // Витрина ещё не запущена: смена — момент запуска, карт и истории нет.
    if (
      weekStart !== "" ||
      current.boost.count ||
      current.support.count ||
      !Array.isArray(payload.history) ||
      payload.history.length
    )
      throw invalid("week");
  } else if (
    !isWeek(week) ||
    !isDay(weekStart) ||
    change <= moscowMidnight(weekStart)
  ) {
    // Смена — позже начала недели; длина недели не ограничена (нет записи на новый понедельник — длится прежняя).
    throw invalid("week");
  }
  return {
    week,
    weekStart,
    nextChangeAt: new Date(change).toISOString(),
    status,
    lastSeen: projectLastSeen(payload.lastSeen),
    current,
    history: projectHistory(payload.history, week, weekStart),
  };
}

export function createWeeklyClient({ authenticatedJSON, onState = null }) {
  /*
   * Облако без витрины — edge до выкладки сервера витрины: маршрута нет, ответ 404. Это не сбой, а «витрины нет»: `null`, окно
   * прячет значок и в журнал не пишет ошибку. Edge с витриной 404 на этот адрес не отвечает (до запуска — неделя 0).
   */
  async function state() {
    let payload;
    try {
      payload = await authenticatedJSON("GET", WEEKLY_PATH);
    } catch (error) {
      if (error?.status === 404) return null;
      throw error;
    }
    const projected = projectWeeklyState(payload);
    // Открылась сторона или пришла новая неделя — моды витрины в каталоге окна нужно спросить заново.
    onState?.(projected);
    return projected;
  }
  return { state };
}
