import { tr } from "../../../../locales/ui.js";
import { trFill } from "../../../../locales/tr-fill.js";

/*
 * Слова режима «часть работы в update.rpf» (GTA 5 RP, 20.11.2026): дороги и растительность через контейнеры (`ASTRAL_ROADS_VIA_UPDATE`, `ASTRAL_VEGETATION_VIA_UPDATE`).
 * Показываются только когда режим включён: главный процесс присылает в ответе плана `viaUpdate`, а отказ режима приходит ошибкой со словом «отказ <код>». Без режима этих
 * полей нет и окно молчит. Шесть языков: записи в `locales/ui-text/zone-rp-update-parts-2011.js` и `fr/`.
 */
const SET_PARTS = Object.freeze({ roads: "дорог", vegetation: "растительности" });

/** Строка о том, что поставится часть работы, или `null` (всё влезло или режим выключен). */
export function viaUpdateNote(set, via) {
  if (!via || typeof via !== "object" || !SET_PARTS[set]) return null;
  const chosen = Array.isArray(via.chosen) ? via.chosen.length : 0;
  const refused = Array.isArray(via.refused) ? via.refused.length : 0;
  const dropped = Array.isArray(via.droppedParts) ? via.droppedParts.length : 0;
  if (!refused && !dropped) return null;
  const key = set === "roads" ? "На GTA 5 RP ставится часть дорог: влезло {0} из {1}, остальное остаётся как в игре." : "На GTA 5 RP ставится часть растительности: влезло {0} из {1}, остальное остаётся как в игре.";
  const text = tr(key).replace("{0}", String(chosen)).replace("{1}", String(chosen + refused));
  return dropped ? `${text} ${tr("Части работы вне цвета пород и групп разметки в этом режиме не помещаются.")}` : text;
}

/**
 * Дальние деревья и пальмы остались штатными из-за места (09.12.2026, `vegetation-container-build.js`): общий цвет деревьев встал, а его набор вместе с дальними листами в update.rpf не влез. Одна строка,
 * без чисел: числа и причина — в журнале `[astral]`. Словарь — `locales/ui-text/zone-far-trees-0912.js` и `fr/`.
 */
export function farCardsNote(via) {
  return via && typeof via === "object" && via.farCardsDropped === true ? tr("Дальние деревья не перекрашены: мало места в архиве игры.") : null;
}

/*
 * Дороги или растительность уже стоят прежним способом (код `packs-standing`): одна строка на отказ режима и на запасной путь. Как их снять, человеку сказано местом и кнопками, имена берутся из словаря окна:
 * Мастерская → «Дороги» или «Растительность» → кнопка «Ещё» → «Снять из игры» (`useRecolorEditor.jsx`, пункт `rollback`; кнопка `EditorActions.jsx`). Своих переводов кнопок здесь нет.
 */
const STANDING_PACKS = "Дороги или растительность Astral уже установлены прежним способом, поэтому на GTA 5 RP их не видно. Чтобы они там появились, снимите их: {0} → {1} или {2} → «{3}» → «{4}», затем примените заново.";
const standingPacksWords = () => trFill(STANDING_PACKS, tr("Мастерская"), tr("Дороги"), tr("Растительность"), tr("Ещё"), tr("Снять из игры"));
/*
 * Слова «уже стоит прежним способом» называют то, что стоит (20.12.2026, правка текста: набор мест, например «Остановки», подпись называла «Дороги или растительность»): дороги и растительность — с путём к кнопке,
 * набор мест — по имени из словаря окна. Что именно стоит, окно узнаёт из набора записи (`record.set`) или из начала строки отказа («Дороги|Растительность|Места через update.rpf, отказ…» и «набор <id>»). Не знаем —
 * прежняя общая строка. Названия наборов — слова мастерской, уже переведённые в словаре; наборы без своего названия (зоны, Ашан и Икея и др.) — «этот набор».
 */
const STANDING_ROADS = "Дороги Astral уже установлены прежним способом, поэтому на GTA 5 RP их не видно. Чтобы они там появились, снимите их: {0} → {1} → «{2}» → «{3}», затем примените заново.";
const STANDING_VEGETATION = "Растительность Astral уже установлена прежним способом, поэтому на GTA 5 RP её не видно. Чтобы она там появилась, снимите её: {0} → {1} → «{2}» → «{3}», затем примените заново.";
const STANDING_SET = "Набор «{0}» Astral уже установлен прежним способом, поэтому на GTA 5 RP его не видно. Чтобы он там появился, снимите его из игры и примените заново.";
const STANDING_SET_ANY = "Этот набор Astral уже установлен прежним способом, поэтому на GTA 5 RP его не видно. Чтобы он там появился, снимите его из игры и примените заново.";
const PLACES_SET_NAMES = Object.freeze({
  factory: "Завод",
  hangar: "Ангар",
  mapping: "Маппинг",
  arenas: "Арены",
  megamall: "Мегамолл",
  vinewood: "Вайнвуд",
  busstops: "Остановки",
  airships: "Дирижабли",
  shops: "Интерьеры",
  billboards: "Билборды",
  captzones: "Зоны каптов",
  schedule: "Расписание",
  flags: "Флаги",
  atms: "Банкоматы",
});
/** Слова «уже стоит прежним способом» для того, что стоит: `roads`, `vegetation`, id набора мест, `places` (набор не назван) или пусто (не знаем — общая строка про дороги и растительность). */
function standingWords(what = "") {
  if (what === "roads") return trFill(STANDING_ROADS, tr("Мастерская"), tr("Дороги"), tr("Ещё"), tr("Снять из игры"));
  if (what === "vegetation") return trFill(STANDING_VEGETATION, tr("Мастерская"), tr("Растительность"), tr("Ещё"), tr("Снять из игры"));
  if (Object.hasOwn(PLACES_SET_NAMES, what)) return trFill(STANDING_SET, tr(PLACES_SET_NAMES[what]));
  return what ? tr(STANDING_SET_ANY) : standingPacksWords();
}
/** Что стоит, по строке отказа маршрута: «Дороги» и «Растительность» называют себя, у «Места» — набор («набор <id> уже стоит…»). */
function standingOf(text) {
  const route = /(Дороги|Растительность|Места) через update2?\.rpf, отказ/.exec(text)?.[1];
  if (route === "Дороги") return "roads";
  if (route === "Растительность") return "vegetation";
  return route === "Места" ? /набор ([a-z0-9]+) /.exec(text)?.[1] ?? "places" : "";
}
/* Слова строки: ключ словаря или функция, которой нужны имена кнопок и то, что стоит (`what`). */
const said = (words, what = "") => (typeof words === "function" ? words(what) : tr(words));

/*
 * Majestic (15.12.2026): клиент Majestic пропускает пакеты Astral `astral_audio` и `astral_places` (журнал игрока: «Skipping game DLC … not whitelisted»). Главный процесс отказывает до записи в игру строкой с кодом
 * `majestic-pack-skipped` (`apps/desktop/src/majestic-skipped-packs.js`); здесь она становится словами на языке окна. Слова называют кнопки по словарю окна: «Настройки → GTA V → Где играю → Только сюжет».
 */
const MAJESTIC_SKIP = /отказ majestic-pack-skipped \((astral_audio|astral_places)\)/;
const MAJESTIC_STORY = "Для сюжетной игры выберите «{0}» в разделе «{1} → {2} → {3}» и примените снова.";
const majesticStoryWords = () => trFill(MAJESTIC_STORY, tr("Только сюжет"), tr("Настройки"), tr("GTA V"), tr("Где играю"));
const MAJESTIC_AUDIO = "Звук из студии не поставить для Majestic: клиент Majestic не загружает файлы Astral, в которые он ложится, и на сервере его не было бы слышно. Ничего не установлено.";
const majesticAudioWords = () => `${tr(MAJESTIC_AUDIO)} ${majesticStoryWords()}`;
const MAJESTIC_PLACES = "Прежним способом эту работу для Majestic тоже не поставить: клиент Majestic не загружает файлы, в которые она тогда легла бы. Ничего не установлено.";
/** Отказ студии звука на Majestic словами на языке окна: до подготовки звука, без записи в игру (`sound-kit-apply.js`). */
export const majesticAudioRefusal = () => majesticAudioWords();

/** Слова причины контейнера («на GTA 5 RP …») с именем сервера Majestic и честным итогом. */
const majesticPlacesWords = (reason) => `${String(reason).replaceAll("GTA 5 RP", "Majestic")} ${tr(MAJESTIC_PLACES)} ${majesticStoryWords()}`;

/* Откат на прежний пакет при включённом само режиме RP (`apps/desktop/src/rp-fallback.js`): причина → слова, потом общая строка «в сюжете есть, на GTA 5 RP не видно». */
const FALLBACK_REASONS = Object.freeze({
  budget: "Этот готовый вариант пока не помещается в файл игры.",
  global: "Общий цвет, яркость или износ касаются всего сразу, и на GTA 5 RP такая правка пока не помещается.",
  part: "В этой работе есть части, которые на GTA 5 RP пока не ставятся.",
  "packs-standing": standingWords,
  places: "Эта работа переделывает саму карту игры, а такую переделку Astral на GTA 5 RP пока не ставит.",
  "no-visible": "Ни один щит этой работы на GTA 5 RP не виден: текстуры этих щитов лежат в файлах игры, которые Astral для GTA 5 RP пока не меняет.",
  other: "Эту работу пока нельзя поставить для GTA 5 RP.",
});

/** Строка о том, что работа ушла в прежний пакет и на GTA 5 RP не видна; `null` — признака нет (режим выключен, контейнер встал). */
export function rpFallbackNote(info, set = "") {
  if (!info || typeof info !== "object" || info.container !== false) return null;
  const reason = FALLBACK_REASONS[info.reason] ?? FALLBACK_REASONS.other;
  /* Что стоит прежним способом: набор записи, а без него — вид работы из признака (`kind`: дороги, растительность, места). */
  const what = String(set || info.kind || "");
  /* У мест — словами про само место: что видно, что нет (19.12.2026, прежнюю подпись не понял ни игрок, ни владелец). */
  if (info.reason === "places") return `${said(reason)} ${tr("Она поставлена только для сюжетной игры: на сервере это место останется обычным.")}`;
  return `${said(reason, what)} ${tr("Установлено прежним способом: в сюжетной игре работа есть, на GTA 5 RP её не видно.")}`;
}

/**
 * Ангар, поставленный носителем сетевой карты (`via.carried`): для каких серверов он и что делать, если там его не видно.
 * Оба сервера названы прямо — имя сервера записи (`withRpServer`) сюда не подставляется.
 */
export function rpCarriedNote(set, via) {
  if (set !== "hangar" || via?.carried !== true) return "";
  return tr("Ангар поставлен для сюжетной игры и на пробу для Majestic и GTA 5 RP: будет ли он виден на сервере, ещё не проверено. Если там обычный ангар, напишите в поддержку.");
}

/* Код отказа режима → слова человеку (те же коды, что у `apps/desktop/src/rp-fallback.js` и строк журнала дорог, растительности и мест): код, имя файла и числа остаются в журнале `[astral]`, окно их не показывает. */
const REFUSAL_WORDS = [
  [["packs-standing", "carrier-packs-standing"], FALLBACK_REASONS["packs-standing"]],
  [["global-trees", "global-markings"], "Общий цвет, яркость или износ касаются всего сразу и на GTA 5 RP не помещаются: оставьте цвет только отдельным породам или группам."],
  [["parts-unavailable", "part-unavailable"], "На GTA 5 RP ставятся только цвета пород деревьев и групп разметки: такой работы в этом режиме нет."],
  [["over-budget", "nothing-fits", "container-too-big", "carrier-over-budget", "carrier-container-full"], "На GTA 5 RP это не влезает в файлы игры: уберите часть работы или ставьте на обычную GTA."],
  [["overrides", "map-set"], FALLBACK_REASONS.places],
  [["no-visible"], FALLBACK_REASONS["no-visible"]],
];

/** Строка отказа маршрута: «Дороги|Растительность|Места через update.rpf (update2.rpf), отказ <код>: …». */
const ROUTE_REFUSAL = /через update2?.rpf, отказ ([a-z0-9-]+)/;
/** Ошибки чтения файлов игры и пустой сборки того же маршрута (обычные `Error`, без кода отказа). */
const ROUTE_READ_FAILED = /(?:Не прочитана длина|Длина) update2?.rpf/;
const ROUTE_EMPTY_BUILD = /через update2?.rpf: сборка не дала/;
/** Файл другой работы Astral (дорожная копия общего словаря), поверх которой ложится растительность, не читается (`readComposedFile`, `recolor-vegetation.js`): обычная `Error` без кода отказа, в тексте имя файла и метка архива. */
const ROUTE_SHARED_UNREADABLE = /Файл «[^»]*» поставлен другой работой Astral \([^)]*\), но не читается/;

/** Текст ошибки сборки для человека: строка отказа режима RP (код, имя файла, числа) — словами, любая другая — как есть. Для мест, где причина вставляется внутрь предложения («…не собралась заново поверх: …»). */
export const humanRouteMessage = (message) => viaUpdateRefusalText(message) ?? String(message ?? "");

/**
 * Слова человеку вместо журнальной строки отказа режима; `null` — это не ошибка режима. Любой код маршрута получает слова (неизвестный — общие «нельзя поставить для GTA 5 RP»): строка
 * с кодом, именем файла и английскими именами пород до окна не доходит.
 */
export function viaUpdateRefusalText(message) {
  const text = String(message || "");
  /* Majestic пропускает пакеты `astral_audio` и `astral_places` (15.12.2026, `majestic-skipped-packs.js`): отказ вместо тихого «установлено» при пустой игре. */
  const skipped = MAJESTIC_SKIP.exec(text);
  if (skipped?.[1] === "astral_audio") return majesticAudioWords();
  if (ROUTE_READ_FAILED.test(text)) return tr("Не удалось прочитать файлы игры для GTA 5 RP: закройте игру, проверьте папку и попробуйте ещё раз.");
  if (ROUTE_EMPTY_BUILD.test(text)) return tr(FALLBACK_REASONS.other);
  if (ROUTE_SHARED_UNREADABLE.test(text) && /: дороги не могут лечь поверх/.test(text)) return tr("Дороги не могут лечь поверх другой работы Astral: её файл в игре не читается. Закройте игру, проверьте папку и попробуйте ещё раз.");
  if (ROUTE_SHARED_UNREADABLE.test(text) && /: эта работа не может лечь поверх/.test(text)) return tr("Эта работа не может лечь поверх другой работы Astral: её файл в игре не читается. Закройте игру, проверьте папку и попробуйте ещё раз.");
  if (ROUTE_SHARED_UNREADABLE.test(text)) return tr("Растительность не может лечь поверх другой работы Astral: её файл в игре не читается. Закройте игру, проверьте папку и попробуйте ещё раз.");
  const hit = ROUTE_REFUSAL.exec(text);
  if (!hit) return null;
  const found = REFUSAL_WORDS.find(([codes]) => codes.includes(hit[1]));
  /* Выбран Majestic: слова причины про Majestic и честный итог — прежним пакетом работу не поставить, ничего не записано. «Уже стоит» говорит про дороги и растительность, к местам не подходит: берём общую причину. */
  if (skipped?.[1] === "astral_places") return majesticPlacesWords(hit[1] === "packs-standing" ? tr(FALLBACK_REASONS.other) : said(found ? found[1] : FALLBACK_REASONS.other));
  return said(found ? found[1] : FALLBACK_REASONS.other, standingOf(text));
}
