import { randomUUID } from "node:crypto";

/*
 * Адвент-календарь: клиент облака в главном процессе.
 *
 * Договор — `GET /api/v1/app/advent` и `POST /api/v1/app/advent/claim` (ТЗ новогоднего оформления, п. 3; ручек у сайта
 * нет). Окно получает ответ только после строгой сверки ключей, как у проекции избранного: лишний ключ, пропавший ключ,
 * приз у закрытого дня — отказ, а не «кое-как показали». «Сегодня» определяет сервер по Москве, часам ПК он не верит.
 */

export const ADVENT_DAYS = 31;
const LANGUAGES = ["ru", "uk", "en", "de", "pl", "fr"];
const STATES = ["claimed", "missed", "today", "future"];
const OPEN_STATES = ["claimed", "today"];
const TEXT_LIMIT = 2000;

const exactKeys = (value, expected) =>
  Boolean(value) &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).sort().join(",") === [...expected].sort().join(",");

const invalid = (what) =>
  new Error(`Astral cloud returned an invalid advent ${what}.`);

// Текст приза на шести языках: ровно шесть непустых строк, лишнего языка нет.
function projectText(value, what) {
  if (!exactKeys(value, LANGUAGES)) throw invalid(what);
  const text = {};
  for (const language of LANGUAGES) {
    const line = value[language];
    if (typeof line !== "string" || !line.trim() || line.length > TEXT_LIMIT)
      throw invalid(what);
    text[language] = line;
  }
  return text;
}

const MODS_LIMIT = 12;
const MOD_TITLE_LIMIT = 200;
const CATALOG_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
// Обложка приза — путь или адрес, который кончается sha256 (`/sha256/<hex>` на раздаче). Окно берёт из него только sha256 и
// строит свой адрес `/api/media/cloud/<hex>`: чужой хост в картинку не попадает.
const COVER_SHA = /(?:^|\/)([0-9a-f]{64})(?:[/?#].*)?$/i;

function projectCover(value) {
  if (typeof value !== "string") throw invalid("prize mod cover");
  if (value === "") return "";
  const sha = COVER_SHA.exec(value)?.[1];
  if (!sha) throw invalid("prize mod cover");
  return `/api/media/cloud/${sha.toLowerCase()}`;
}

// Название мода приза: строка (одинакова на всех языках) или ровно шесть языков, как у названия самого приза.
function projectModTitle(value) {
  if (typeof value === "string") {
    if (!value.trim() || value.length > MOD_TITLE_LIMIT)
      throw invalid("prize mod title");
    return value;
  }
  const text = projectText(value, "prize mod title");
  for (const line of Object.values(text))
    if (line.length > MOD_TITLE_LIMIT) throw invalid("prize mod title");
  return text;
}

// Моды приза — необязательный упорядоченный список `{ id, title, cover }`. Нет ключа или пустой список — приз-заглушка
// как раньше: ключа `mods` у проекции тогда нет совсем.
function projectPrizeMods(value) {
  if (!Array.isArray(value) || value.length > MODS_LIMIT)
    throw invalid("prize mods");
  const seen = new Set();
  return value.map((item) => {
    if (!exactKeys(item, ["id", "title", "cover"])) throw invalid("prize mod");
    if (
      typeof item.id !== "string" ||
      !CATALOG_ID.test(item.id) ||
      seen.has(item.id)
    )
      throw invalid("prize mod");
    seen.add(item.id);
    return {
      id: item.id,
      title: projectModTitle(item.title),
      cover: projectCover(item.cover),
    };
  });
}

// Группы подарка дня (договор 25.11.2026): 0–3 ганпака по порядку показа. У группы название на шести языках (1–120 знаков) и
// 1–2 мода из общего списка приза («без глушителя» первым); каждый мод приза стоит ровно в одной группе. Других ключей нет.
// Пустой список — «групп нет»: окно показывает один блок со всеми модами дня.
const GROUPS_LIMIT = 3;
const GROUP_MODS_LIMIT = 2;
const GROUP_TITLE_LIMIT = 120;

function projectPrizeGroups(value, mods) {
  if (!Array.isArray(value) || value.length > GROUPS_LIMIT)
    throw invalid("prize groups");
  if (!value.length) return [];
  const listed = new Set(mods.map((mod) => mod.id));
  const placed = new Set();
  const groups = value.map((group) => {
    if (!exactKeys(group, ["title", "mods"])) throw invalid("prize group");
    const title = projectText(group.title, "prize group title");
    if (Object.values(title).some((line) => line.length > GROUP_TITLE_LIMIT))
      throw invalid("prize group title");
    if (
      !Array.isArray(group.mods) ||
      group.mods.length < 1 ||
      group.mods.length > GROUP_MODS_LIMIT
    )
      throw invalid("prize group mods");
    return {
      title,
      mods: group.mods.map((id) => {
        if (typeof id !== "string" || !listed.has(id) || placed.has(id))
          throw invalid("prize group mods");
        placed.add(id);
        return id;
      }),
    };
  });
  if (placed.size !== listed.size) throw invalid("prize groups");
  return groups;
}

function projectPrize(value) {
  const extra = ["mods", "groups"].filter(
    (key) => Boolean(value) && typeof value === "object" && key in value,
  );
  if (!exactKeys(value, ["id", "title", "note", ...extra]))
    throw invalid("prize");
  if (typeof value.id !== "string" || !/^[\w.-]{1,64}$/.test(value.id))
    throw invalid("prize");
  const prize = {
    id: value.id,
    title: projectText(value.title, "prize title"),
    note: projectText(value.note, "prize note"),
  };
  const mods = extra.includes("mods") ? projectPrizeMods(value.mods) : [];
  const groups = extra.includes("groups")
    ? projectPrizeGroups(value.groups, mods)
    : [];
  return {
    ...prize,
    ...(mods.length ? { mods } : {}),
    ...(groups.length ? { groups } : {}),
  };
}

// Задание дня (ТЗ 19.11.2026, раздел 0): что сделать, сколько надо и сколько есть. `target` — слово из словаря сервера и окна
// (раздел каталога или инструмент мастерской), `text` — слова задания на шести языках.
// Задание дня (контракт «Календарь с заданиями», 19.11.2026): что сделать, сколько надо и куда ведёт кнопка.
//   accept  — от 1 до 8 принятых пар `{ type, id }`: действие подходит, если у какой-нибудь пары тот же `type` и `id` пустой
//             (любой) или тот же раздел каталога / инструмент мастерской; `discord_greeting` — единственная пара с пустым `id`;
//   need    — сколько РАЗНЫХ подходящих действий нужно за день (1…9), `have` — сколько сделано, `done === (have === need)`;
//   target  — `catalog[:<раздел>]` | `workshop[:<инструмент>]` | `discord`;
//   done_at и done_by (чем закрыто: `catalog_install:<раздел>` | `workshop_apply:<инструмент>` | `discord_greeting`) — при `done`,
//             иначе оба `null`.
const SLUG = "[a-z0-9][a-z0-9-]{0,39}";
const ACCEPT_TYPES = ["catalog_install", "workshop_apply", "discord_greeting"];
const ACCEPT_LIMIT = 8;
const TASK_TARGET = new RegExp(
  `^(?:(?:catalog|workshop)(?::${SLUG})?|discord)$`,
);
const TASK_DONE_BY = new RegExp(
  `^(?:catalog_install:${SLUG}|workshop_apply:${SLUG}|discord_greeting)$`,
);
const SLUG_ONLY = new RegExp(`^${SLUG}$`);
const TASK_TEXT_LIMIT = 200;

// Время сервера: RFC3339, которое разбирается; длинные строки — отказ.
const projectInstant = (value, what) => {
  if (
    typeof value !== "string" ||
    value.length > 40 ||
    !Number.isFinite(Date.parse(value))
  )
    throw invalid(what);
  return value;
};

function projectAccept(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > ACCEPT_LIMIT)
    throw invalid("task accept");
  return value.map((pair) => {
    if (
      !exactKeys(pair, ["type", "id"]) ||
      !ACCEPT_TYPES.includes(pair.type) ||
      typeof pair.id !== "string" ||
      (pair.id !== "" && !SLUG_ONLY.test(pair.id)) ||
      (pair.type === "discord_greeting" &&
        (pair.id !== "" || value.length !== 1))
    )
      throw invalid("task accept");
    return { type: pair.type, id: pair.id };
  });
}

function projectTask(value, state) {
  if (
    !exactKeys(value, [
      "text",
      "target",
      "accept",
      "need",
      "have",
      "done",
      "done_at",
      "done_by",
    ])
  )
    throw invalid("task");
  if (
    typeof value.target !== "string" ||
    !TASK_TARGET.test(value.target) ||
    !Number.isInteger(value.need) ||
    value.need < 1 ||
    value.need > 9 ||
    !Number.isInteger(value.have) ||
    value.have < 0 ||
    value.have > value.need ||
    typeof value.done !== "boolean" ||
    value.done !== (value.have === value.need)
  )
    throw invalid("task");
  const text = projectText(value.text, "task text");
  for (const line of Object.values(text))
    if (line.length > TASK_TEXT_LIMIT) throw invalid("task text");
  const accept = projectAccept(value.accept);
  let doneAt = null;
  let doneBy = null;
  if (value.done) {
    doneAt = projectInstant(value.done_at, "task done_at");
    if (typeof value.done_by !== "string" || !TASK_DONE_BY.test(value.done_by))
      throw invalid("task done_by");
    doneBy = value.done_by;
  } else if (value.done_at !== null || value.done_by !== null) {
    throw invalid("task done");
  }
  // Забранный день — день с выполненным заданием.
  if (state === "claimed" && !value.done) throw invalid("task");
  return {
    text,
    target: value.target,
    accept,
    need: value.need,
    have: value.have,
    done: value.done,
    done_at: doneAt,
    done_by: doneBy,
  };
}

// Задание дня: у будущего дня его нет (наружу не выходит), у остальных есть.
function taskOf(value) {
  if (value.state === "future") {
    if (value.task !== null) throw invalid("day task");
    return null;
  }
  return projectTask(value.task, value.state);
}

// `modern` — ответ с заданиями (у дней есть `task`); без них — прежний ответ.
function projectDay(value, index, today, modern) {
  if (
    !exactKeys(
      value,
      modern ? ["day", "state", "prize", "task"] : ["day", "state", "prize"],
    ) ||
    value.day !== index + 1 ||
    !STATES.includes(value.state)
  )
    throw invalid("day");
  const task = modern ? taskOf(value) : undefined;
  const open = OPEN_STATES.includes(value.state);
  // Приз отдаётся только у забранного и сегодняшнего дня; у пропущенного и будущего его нет даже в ответе.
  if (open !== (value.prize !== null)) throw invalid("day prize");
  if (value.state === "today" && value.day !== today)
    throw invalid("day state");
  return {
    day: value.day,
    state: value.state,
    prize: open ? projectPrize(value.prize) : null,
    ...(modern ? { task } : {}),
  };
}

/** Состояние календаря: `{ season, today, days }`, где `days` — всегда 31 запись по порядку. */
export function projectAdventState(payload) {
  if (!exactKeys(payload, ["season", "today", "days"])) throw invalid("state");
  const { season, today, days } = payload;
  if (!Number.isInteger(season) || season < 2000 || season > 2200)
    throw invalid("season");
  if (
    today !== null &&
    !(Number.isInteger(today) && today >= 1 && today <= ADVENT_DAYS)
  )
    throw invalid("today");
  if (!Array.isArray(days) || days.length !== ADVENT_DAYS)
    throw invalid("days");
  // Ответ с заданиями или прежний — целиком: смесь дней двух форм не принимается.
  const modern =
    Boolean(days[0]) && typeof days[0] === "object" && "task" in days[0];
  return {
    season,
    today,
    days: days.map((day, index) => projectDay(day, index, today, modern)),
  };
}

/** Ответ на событие зачёта: сегодняшний день и свежее задание; вне календаря оба `null`. */
export function projectAdventEvent(payload) {
  if (!exactKeys(payload, ["today", "task"])) throw invalid("event");
  const { today, task } = payload;
  if (today === null) {
    if (task !== null) throw invalid("event");
    return { today: null, task: null };
  }
  if (!Number.isInteger(today) || today < 1 || today > ADVENT_DAYS)
    throw invalid("event");
  return { today, task: task === null ? null : projectTask(task, "today") };
}

/** Ответ на забор: тот же день, он `claimed`, приз на месте (и задание, если сервер отдаёт задания). */
export function projectAdventClaim(payload, day) {
  const modern =
    Boolean(payload) && typeof payload === "object" && "task" in payload;
  if (
    !exactKeys(
      payload,
      modern ? ["day", "state", "prize", "task"] : ["day", "state", "prize"],
    ) ||
    payload.day !== day ||
    payload.state !== "claimed" ||
    payload.prize === null
  ) {
    throw invalid("claim");
  }
  return {
    day,
    state: "claimed",
    prize: projectPrize(payload.prize),
    ...(modern ? { task: projectTask(payload.task, "claimed") } : {}),
  };
}

// Событие зачёта — одно из двух тел; раздел и инструмент — слова словаря окна и сервера, мод — UUID мода каталога.
function eventBody(input) {
  if (
    exactKeys(input, ["type", "section", "mod_id"]) &&
    input.type === "catalog_install" &&
    typeof input.section === "string" &&
    SLUG_ONLY.test(input.section) &&
    typeof input.mod_id === "string" &&
    CATALOG_ID.test(input.mod_id)
  )
    return {
      type: "catalog_install",
      section: input.section,
      mod_id: input.mod_id,
    };
  if (
    exactKeys(input, ["type", "tool"]) &&
    input.type === "workshop_apply" &&
    typeof input.tool === "string" &&
    SLUG_ONLY.test(input.tool)
  )
    return { type: "workshop_apply", tool: input.tool };
  return null;
}

export function createAdventClient({ authenticatedJSON, onClaimed = null }) {
  async function state() {
    return projectAdventState(
      await authenticatedJSON("GET", "/api/v1/app/advent"),
    );
  }

  async function claim(input) {
    if (
      !exactKeys(input, ["day"]) ||
      !Number.isInteger(input.day) ||
      input.day < 1 ||
      input.day > ADVENT_DAYS
    ) {
      throw new Error("Invalid Astral advent claim.");
    }
    try {
      const payload = await authenticatedJSON(
        "POST",
        "/api/v1/app/advent/claim",
        {
          body: { day: input.day },
          idempotencyKey: `desktop-advent-${randomUUID()}`,
          problems: true,
        },
      );
      const claimed = projectAdventClaim(payload, input.day);
      // Забранный приз — это и «мои подарки» в каталоге: окно узнаёт о новых без перезапуска.
      onClaimed?.(claimed);
      return { result: "claimed", ...claimed };
    } catch (error) {
      // Три ожидаемых отказа — не сбой связи: окно просто обновит календарь и скажет человеку, что случилось.
      if (error?.status === 409 && error.code === "ADVENT_ALREADY_CLAIMED")
        return { result: "already" };
      if (error?.status === 409 && error.code === "ADVENT_DAY_CLOSED")
        return { result: "closed" };
      if (error?.status === 409 && error.code === "ADVENT_TASK_PENDING")
        return { result: "pending" };
      throw error;
    }
  }

  // Событие зачёта: окно сообщает, что человек поставил мод каталога (раздел) или применил работу мастерской (инструмент).
  // Время ставит сервер; повтор того же действия за день не плодит записей. Ключ идемпотентности серверу не нужен.
  async function event(input) {
    const body = eventBody(input);
    if (!body) throw new Error("Invalid Astral advent event.");
    try {
      const payload = await authenticatedJSON(
        "POST",
        "/api/v1/app/advent/event",
        { body, problems: true },
      );
      return { result: "counted", ...projectAdventEvent(payload) };
    } catch (error) {
      // Мусор сервер не берёт — событие выбрасывается, повторять нечего.
      if (error?.status === 400) return { result: "rejected" };
      throw error;
    }
  }

  return { state, claim, event };
}

export { registerAdventIpc } from "./advent-lazy.js";
