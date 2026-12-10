import { STUB_MOD_TITLES, STUB_PRIZE_TEXTS } from "./advent-stub-prizes.js";
import { qaDay } from "./season.js";

// Заглушка календаря для песочницы: `?xmas=<день>` ставит «сегодня», 4 и 9 декабря пропущены, остальные до сегодня забраны.
// Сервера нет, а ответы устроены, как у сервера с заданиями (контракт 19.11.2026): у дня есть `task`, приз сегодняшнего дня
// лежит рядом, забор до задания отказывает (`pending`), событие зачёта двигает задание сегодняшнего дня.
//   ?xmas-task=done    — задание сегодняшнего дня уже выполнено (иначе ждёт);
//   ?xmas-task=legacy  — ответ без заданий, как у сервера до заданий;
//   ?xmas-prize=1|2    — приз-ганпак: один мод или два варианта (`prize.mods`); без параметра приз — заглушка;
//   ?xmas-groups=1|2|3 — несколько ганпаков в день (`prize.groups`, договор 25.11): наш с двумя вариантами, чужой с одним и
//                        ещё наш; обложки — адреса мода, как их отдаёт настоящий главный процесс;
//   ?xmas-card=b       — вид открытки «раскрытая открытка» (без параметра — панель);
//   ?xmas-grant=closed|denied|offline — отказы права на скачивание мода приза.
// Для проверок из консоли: `window.__xmasStub.event({ type, … })`, `.discord()` (бот Discord засчитал день 31), `.reset()`.
const MISSED = [4, 9];
const TITLE = {
  ru: "[Название приза]",
  uk: "[Назва призу]",
  en: "[Prize name]",
  de: "[Name des Preises]",
  pl: "[Nazwa nagrody]",
  fr: "[Nom du prix]",
};
const NOTE = {
  ru: "[Что это и где его найти]",
  uk: "[Що це і де його знайти]",
  en: "[What it is and where to find it]",
  de: "[Was es ist und wo man es findet]",
  pl: "[Co to jest i gdzie to znaleźć]",
  fr: "[De quoi il s’agit et où le trouver]",
};

const query = (name) => {
  try {
    return new URLSearchParams(globalThis.location?.search).get(name);
  } catch {
    return null;
  }
};

// ── призы ──

// Приз-ганпак (один в день, владелец 19.11): два мода — «Без глушителя» первым (основной, контракт 20.11) и «С глушителем»; у
// чужого ганпака один. Названия модов и тексты приза — настоящие (`advent-stub-prizes.js`, дни 1–25). Обложки песочницы —
// городские кадры игры из поставки: настоящих обложек пака здесь нет.
const COVERS = ["gta-pursuit", "gta-night-drive"];
const modOf = (cover, index) => ({
  id: `5a5f0000-0000-4000-8000-00000000000${index + 1}`,
  title: STUB_MOD_TITLES[index],
  cover: `/media/${cover}.jpg`,
});
export const stubPrizeMods = (count) =>
  count === 1 || count === 2 ? COVERS.slice(0, count).map(modOf) : [];
const prizeParam = () => Number(query("xmas-prize"));

// Несколько ганпаков в день: наш (два варианта), чужой (один) и ещё наш (два). Суммы обложек — рендеры ганпаков песочницы.
const sameWords = (text) =>
  Object.fromEntries(["ru", "uk", "en", "de", "pl", "fr"].map((l) => [l, text]));
const STUB_PACKS = [
  {
    title: () => STUB_PRIZE_TEXTS[0].title,
    covers: [
      "86029aa34b58edbe890cfe0de4ac4ae8ce692b9ef9348d4286a4776efe3dc534",
      "4fd385360416f2887e7a1c973d23e6b5a1e409242ca3c2586288f6e1b82ce78a",
    ],
  },
  {
    title: () => sameWords("BLACK LOWPOLLY KAI GUNPACK"),
    covers: ["9c4a27766198141397a734e604e5f5cc17157fa605cdfc79b75fbaa828b9a787"],
  },
  {
    title: () => STUB_PRIZE_TEXTS[1].title,
    covers: [
      "4a806203e4593a6374d8cc284a934806bb329bb9e0a59f74ae8cb7626574659c",
      "b7503783c1e0b83b39401b82be069ef637de2c95358a08f217574aaf26492283",
    ],
  },
];
const DAY_OF_PACKS = {
  ru: ["Ганпак дня", "Два ганпака в подарок", "Три ганпака в подарок"],
  uk: ["Ганпак дня", "Два ганпаки в подарунок", "Три ганпаки в подарунок"],
  en: ["Gunpack of the day", "Two gunpacks as a gift", "Three gunpacks as a gift"],
  de: ["Gunpack des Tages", "Zwei Gunpacks als Geschenk", "Drei Gunpacks als Geschenk"],
  pl: ["Gunpack dnia", "Dwa gunpacki w prezencie", "Trzy gunpacki w prezencie"],
  fr: ["Gunpack du jour", "Deux gunpacks en cadeau", "Trois gunpacks en cadeau"],
};

// Записка дня с одним паком называет фильтр каталога сама. У дня с двумя и тремя паками про фильтр говорит строка окна под
// паками, поэтому записка о другом: без повтора.
const PACK_NOTE = {
  ru: "После «Забрать» ганпак дня лежит в Каталоге → Ганпаки, фильтр «Уникальные».",
  uk: "Після «Забрати» ганпак дня лежить у Каталозі → Ганпаки, фільтр «Унікальні».",
  en: "Once claimed, the gunpack of the day is in Catalogue → Gunpacks, under the “Unique” filter.",
  de: "Nach „Abholen“ liegt das Gunpack des Tages im Katalog → Gunpacks, Filter „Einzigartige“.",
  pl: "Po „Odbierz” gunpack dnia jest w Katalogu → Gunpacki, filtr „Unikalne”.",
  fr: "Après «\u00a0Récupérer\u00a0», le gunpack du jour est dans Catalogue → Gunpacks, filtre «\u00a0Uniques\u00a0».",
};
const PACKS_NOTE = {
  ru: "Каждый ганпак дня ставится в игру своей кнопкой.",
  uk: "Кожен ганпак дня ставиться в гру своєю кнопкою.",
  en: "Each gunpack of the day goes into the game with its own button.",
  de: "Jedes Gunpack des Tages kommt mit einer eigenen Taste ins Spiel.",
  pl: "Każdy gunpack dnia trafia do gry własnym przyciskiem.",
  fr: "Chaque gunpack du jour s’installe dans le jeu avec son propre bouton.",
};

/** Приз из `count` ганпаков: общий список модов по порядку показа и группы по договору; вне 1…3 — `null`. */
export function stubPrizeGroups(count) {
  if (![1, 2, 3].includes(count)) return null;
  const mods = [];
  const groups = STUB_PACKS.slice(0, count).map((pack) => ({
    title: pack.title(),
    mods: pack.covers.map((sha, index) => {
      const id = `5a5f0000-0000-4000-8000-0000000001${String(mods.length + 1).padStart(2, "0")}`;
      mods.push({
        id,
        title: pack.covers.length > 1 ? STUB_MOD_TITLES[index] : pack.title(),
        cover: `/api/media/cloud/${sha}`,
      });
      return id;
    }),
  }));
  const title = Object.fromEntries(
    Object.entries(DAY_OF_PACKS).map(([language, names]) => [language, names[count - 1]]),
  );
  return { title, note: count === 1 ? PACK_NOTE : PACKS_NOTE, mods, groups };
}
const groupsParam = () => Number(query("xmas-groups"));

const prizeOf = (day) => {
  const packs = stubPrizeGroups(groupsParam());
  const mods = packs?.mods ?? stubPrizeMods(prizeParam());
  const real = STUB_PRIZE_TEXTS[day - 1];
  return {
    id: `2026-${String(day).padStart(2, "0")}`,
    title: packs?.title ?? real?.title ?? TITLE,
    note: packs?.note ?? real?.note ?? NOTE,
    ...(mods.length ? { mods } : {}),
    ...(packs ? { groups: packs.groups } : {}),
  };
};

// ── задания (TASKS-1911 с заменами дней 12 и 18; target — куда ведёт кнопка) ──

const GUNPACK = ["catalog_install:gunpack", "catalog:gunpack"];
const CLOTHING = ["catalog_install:clothing", "catalog:clothing"];
const SOUNDS = ["catalog_install:sounds", "catalog:sounds"];
const RETICLE_WORK = ["workshop_apply:reticle", "workshop:reticle"];
const ANY_WORK = ["workshop_apply:any", "workshop"];
const TASKS = [
  GUNPACK,
  ["workshop_apply:minimap", "workshop:minimap"],
  ["any_install:reticle", "catalog:reticle"],
  SOUNDS,
  CLOTHING,
  ["any_install:kill-effect", "catalog:kill-effect"],
  ["any_install:tracers", "catalog:tracers"],
  ["workshop_apply:timecycle", "workshop:timecycle"],
  ["any_install:hit-effect", "catalog:hit-effect"],
  ["workshop_apply:gun-studio", "workshop:gun-studio"],
  ["catalog_install:any", "catalog"],
  RETICLE_WORK,
  ["catalog_install:fonts", "catalog:fonts"],
  ["workshop_apply:worldmap", "workshop:worldmap"],
  GUNPACK,
  ["workshop_apply:clothing", "workshop:clothing"],
  RETICLE_WORK,
  ["catalog_install:selective", "catalog:selective"],
  CLOTHING,
  ANY_WORK,
  ["catalog_install:minimap", "catalog:minimap"],
  ["workshop_apply:kill-effect", "workshop:kill-effect"],
  ["install_count:2", "catalog"],
  ["workshop_apply:tracers", "workshop:tracers"],
  ["catalog_install:timecycle", "catalog:timecycle"],
  CLOTHING,
  SOUNDS,
  GUNPACK,
  ANY_WORK,
  ["any_install", "catalog"],
  ["discord_greeting", "discord"],
];

// Названия мест на шести языках: ru, uk, en, de, pl, fr.
const SECTIONS = {
  gunpack: [
    "Ганпаки",
    "Ганпаки",
    "Gunpacks",
    "Gunpacks",
    "Gunpacki",
    "Gunpacks",
  ],
  selective: [
    "Выборочные",
    "Вибіркові",
    "Selective",
    "Einzelne Waffen",
    "Wybiórcze",
    "Sélectifs",
  ],
  sounds: ["Звуки", "Звуки", "Sounds", "Sounds", "Dźwięki", "Sons"],
  clothing: ["Одежда", "Одяг", "Clothing", "Kleidung", "Odzież", "Vêtements"],
  minimap: [
    "Миникарта",
    "Мінікарта",
    "Minimap",
    "Minimap",
    "Minimapa",
    "Minicarte",
  ],
  timecycle: [
    "Таймциклы",
    "Таймцикли",
    "Timecycles",
    "Timecycles",
    "Timecykle",
    "Timecycles",
  ],
  fonts: [
    "Шрифты и HUD",
    "Шрифти й HUD",
    "Fonts and HUD",
    "Schriften und HUD",
    "Czcionki i HUD",
    "Polices et HUD",
  ],
  reticle: ["Прицелы", "Приціли", "Scopes", "Visiere", "Celowniki", "Viseurs"],
  "kill-effect": [
    "Килл-эффекты",
    "Кіл-ефекти",
    "Kill effects",
    "Kill-Effekte",
    "Efekty zabójstwa",
    "Effets de kill",
  ],
  tracers: [
    "Трейсеры",
    "Трасери",
    "Tracers",
    "Leuchtspuren",
    "Smugi",
    "Traceurs",
  ],
  "hit-effect": [
    "Хит-эффекты",
    "Хіт-ефекти",
    "Hit effects",
    "Treffer-Effekte",
    "Efekty trafień",
    "Effets d’impact",
  ],
};
const TOOLS = {
  minimap: [
    "Мини-карта",
    "Міні-карта",
    "Minimap",
    "Minikarte",
    "Minimapa",
    "Minicarte",
  ],
  timecycle: [
    "Таймциклы",
    "Таймцикли",
    "Timecycles",
    "Timecycles",
    "Timecykle",
    "Timecycles",
  ],
  "gun-studio": ["Оружие", "Зброя", "Weapons", "Waffen", "Broń", "Armes"],
  worldmap: [
    "Большая карта",
    "Велика карта",
    "Big map",
    "Große Karte",
    "Duża mapa",
    "Grande carte",
  ],
  clothing: ["Одежда", "Одяг", "Clothing", "Kleidung", "Odzież", "Vêtements"],
  reticle: [
    "Прицел",
    "Приціл",
    "Crosshair",
    "Fadenkreuz",
    "Celownik",
    "Réticule",
  ],
  "kill-effect": [
    "Килл-эффект",
    "Кілл-ефект",
    "Kill effect",
    "Kill-Effekt",
    "Efekt zabójstwa",
    "Effet de kill",
  ],
  tracers: [
    "Трейсеры",
    "Трасери",
    "Tracers",
    "Leuchtspuren",
    "Smugi",
    "Traceurs",
  ],
};
const LANGS = ["ru", "uk", "en", "de", "pl", "fr"];
const NB = " ";
const said = (rows) =>
  Object.fromEntries(LANGS.map((language, index) => [language, rows[index]]));

// Слова задания на шести языках (на сервере их пишет человек; здесь — по шаблону из вида и места).
function taskText(kind) {
  const [head, id = ""] = kind.split(":");
  if (head === "discord_greeting")
    return said([
      "Напиши «С Новым годом» в общий чат Discord",
      "Напиши «З Новим роком» у загальний чат Discord",
      "Write “Happy New Year” in the Discord general chat",
      "Schreibe „Frohes neues Jahr“ in den allgemeinen Discord-Chat",
      "Napisz „Szczęśliwego Nowego Roku” na ogólnym czacie Discord",
      "Écrivez « Bonne année » dans le chat général Discord",
    ]);
  if (head === "install_count")
    return said([
      "Поставь два мода за день",
      "Постав два моди за день",
      "Install two mods in one day",
      "Installiere zwei Mods an einem Tag",
      "Zainstaluj dwa mody w jeden dzień",
      "Installez deux mods dans la journée",
    ]);
  if (head === "any_install" && !id)
    return said([
      "Поставь любой мод — последний в этом году",
      "Постав будь-який мод — останній цього року",
      "Install any mod — the last one this year",
      "Installiere einen beliebigen Mod – den letzten in diesem Jahr",
      "Zainstaluj dowolny mod — ostatni w tym roku",
      "Installez n’importe quel mod — le dernier de l’année",
    ]);
  if (id === "any")
    return head === "workshop_apply"
      ? said([
          "Поставь любую работу из мастерской",
          "Постав будь-яку роботу з майстерні",
          "Apply any Workshop work",
          "Wende eine beliebige Werkstatt-Arbeit an",
          "Zastosuj dowolną pracę z warsztatu",
          "Appliquez n’importe quelle création de l’atelier",
        ])
      : said([
          "Поставь любой мод из каталога",
          "Постав будь-який мод із каталогу",
          "Install any mod from the catalog",
          "Installiere einen beliebigen Mod aus dem Katalog",
          "Zainstaluj dowolny mod z katalogu",
          "Installez n’importe quel mod du catalogue",
        ]);
  if (head === "workshop_apply") {
    const [ru, uk, en, de, pl, fr] = TOOLS[id] ?? TOOLS.minimap;
    return said([
      `Примени работу в мастерской: «${ru}»`,
      `Застосуй роботу в майстерні: «${uk}»`,
      `Apply a Workshop work: “${en}”`,
      `Wende eine Werkstatt-Arbeit an: „${de}“`,
      `Zastosuj pracę w warsztacie: „${pl}”`,
      `Appliquez une création de l’atelier${NB}: «${NB}${fr}${NB}»`,
    ]);
  }
  const [ru, uk, en, de, pl, fr] = SECTIONS[id] ?? SECTIONS.gunpack;
  return said([
    `Поставь мод из раздела «${ru}»`,
    `Постав мод із розділу «${uk}»`,
    `Install a mod from the “${en}” section`,
    `Installiere einen Mod aus dem Bereich „${de}“`,
    `Zainstaluj mod z działu „${pl}”`,
    `Installez un mod de la rubrique «${NB}${fr}${NB}»`,
  ]);
}

// ── состояние песочницы ──

// Вид задания → принятые пары и счёт, как их отдаёт сервер: `any` — любой раздел или инструмент (пустой id), `any_install:T` —
// раздел каталога или инструмент мастерской T, `install_count:N` — N разных действий любого вида.
function acceptOf(kind) {
  const [head, id = ""] = kind.split(":");
  const word = id === "any" || head === "install_count" ? "" : id;
  if (head === "catalog_install" || head === "workshop_apply")
    return [{ type: head, id: word }];
  if (head === "any_install" || head === "install_count")
    return [
      { type: "catalog_install", id: word },
      { type: "workshop_apply", id: word },
    ];
  return [{ type: "discord_greeting", id: "" }];
}
const needOf = (kind) =>
  kind.startsWith("install_count") ? Number(kind.split(":")[1]) : 1;

const claimed = new Set();
const progress = new Map(); // день → { actions: Set, at, by }
const legacy = () => query("xmas-task") === "legacy";

const haveOf = (day, kind) => {
  const mark = progress.get(day);
  const need = needOf(kind);
  if (day === qaDay() && query("xmas-task") === "done") return need;
  return Math.min(need, mark?.actions.size ?? 0);
};

const taskOf = (day, state) => {
  const [kind, target] = TASKS[day - 1];
  const need = needOf(kind);
  const have = state === "claimed" ? need : haveOf(day, kind);
  const finished = have === need;
  const mark = progress.get(day);
  return {
    text: taskText(kind),
    target,
    accept: acceptOf(kind),
    need,
    have,
    done: finished,
    done_at: finished ? (mark?.at ?? "2026-12-14T08:00:00Z") : null,
    done_by: finished
      ? (mark?.by ??
        (kind === "discord_greeting"
          ? "discord_greeting"
          : `${acceptOf(kind)[0].type}:${acceptOf(kind)[0].id || "any"}`))
      : null,
  };
};

export async function stubState() {
  const today = qaDay();
  const days = Array.from({ length: 31 }, (_, index) => {
    const day = index + 1;
    let state = "future";
    if (day === today) state = claimed.has(day) ? "claimed" : "today";
    else if (day < today) state = MISSED.includes(day) ? "missed" : "claimed";
    const open = state === "claimed" || state === "today";
    return {
      day,
      state,
      prize: open ? prizeOf(day) : null,
      ...(legacy()
        ? {}
        : { task: state === "future" ? null : taskOf(day, state) }),
    };
  });
  return { season: 2026, today, days };
}

export async function stubClaim({ day }) {
  if (day !== qaDay()) return { result: "closed" };
  if (claimed.has(day)) return { result: "already" };
  if (!legacy() && !taskOf(day, "today").done) return { result: "pending" };
  claimed.add(day);
  return {
    result: "claimed",
    day,
    state: "claimed",
    prize: prizeOf(day),
    ...(legacy() ? {} : { task: taskOf(day, "claimed") }),
  };
}

// Правило сервера: действие подходит, если у какой-нибудь принятой пары тот же тип и пустой или тот же id.
const fits = (accept, body) =>
  accept.some(
    (pair) =>
      pair.type === body.type &&
      (pair.id === "" || pair.id === (body.section ?? body.tool)),
  );

/** Событие зачёта в песочнице: двигает задание сегодняшнего дня, как сервер (разные действия считаются по отдельности). */
export async function stubEvent(body) {
  const today = qaDay();
  if (!today) return { result: "counted", today: null, task: null };
  if (!claimed.has(today) && fits(acceptOf(TASKS[today - 1][0]), body)) {
    const mark = progress.get(today) ?? { actions: new Set(), at: "", by: "" };
    mark.actions.add(
      `${body.type}:${body.section ?? body.tool}:${body.mod_id ?? ""}`,
    );
    if (mark.actions.size >= needOf(TASKS[today - 1][0]) && !mark.at) {
      mark.at = new Date().toISOString();
      mark.by = `${body.type}:${body.section ?? body.tool}`;
    }
    progress.set(today, mark);
  }
  return {
    result: "counted",
    today,
    task: taskOf(today, claimed.has(today) ? "claimed" : "today"),
  };
}

export const resetStub = () => {
  claimed.clear();
  progress.clear();
};

// Право на скачивание мода приза в песочнице: `?xmas-grant=closed|denied|offline` — отказы (словами окна), иначе выдаётся
// пустой пакет: сама установка в песочнице идёт мимо настоящей игры.
export async function stubGrant(modId) {
  const kind = query("xmas-grant");
  if (kind === "closed")
    throw new Error(
      "Этот мод сейчас недоступен для установки (CATALOG_CLOSED).",
    );
  if (kind === "offline")
    throw new Error("Нет связи с облаком Astral. Проверьте интернет.");
  if (kind === "denied")
    throw new Error("Astral download grant is unavailable.");
  return {
    manifest: { id: modId, name: modId, files: [] },
    packageBaseUrl: "qa://xmas-prize/",
    bytes: 1,
    sha256: "0".repeat(64),
    signingKeyId: "qa",
  };
}

// Методы моста для песочницы; без `?xmas=` их нет, и календарь отвечает «нет сети», как без Astral Desktop.
export const adventHarness = () => {
  if (qaDay() === null) return {};
  globalThis.__xmasStub = {
    event: stubEvent,
    reset: resetStub,
    // Бот Discord засчитал сегодняшний день: задание дня 31 выполнено без события окна.
    discord: () => {
      const today = qaDay();
      if (today)
        progress.set(today, {
          actions: new Set(["discord_greeting"]),
          at: new Date().toISOString(),
          by: "discord_greeting",
        });
    },
  };
  return {
    getAdventState: stubState,
    claimAdventDay: stubClaim,
    reportAdventEvent: stubEvent,
    ...(prizeParam() || groupsParam()
      ? { getCloudDownloadGrant: stubGrant }
      : {}),
  };
};
