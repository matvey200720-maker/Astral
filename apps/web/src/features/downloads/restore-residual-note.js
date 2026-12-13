/*
 * Остаток после «Вернуть GTA V без модов» (решение ведущей 04.12.2026): копия «до Astral» была заражена записями самого Astral, лечение
 * сняло доказанное, а изменённые файлы по путям, куда пишут функции Astral, которые доказать нечем, остались. Движок присылает в итоге
 * возврата `residual: { status, count, groups }` (`packages/install-engine/restore-residual.js`, группы — реестр целей записи
 * `packages/install-engine/astral-write-targets.js`); окно добавляет к уведомлению одну строку: число и группы в скобках.
 * Нет поля или остатка нет — строки нет. `unchecked` — сравнить было не с чем: так и говорится.
 * Подключается из `DesktopShell.jsx` по `import()`, только когда `residual` есть: в главный кусок окна модуль не входит.
 * Число — через форму по языку (`Intl.PluralRules`), как `features/reshade/reshade-copy.js`; группы — через словарь по языку (`GROUPS`).
 */

const LANGUAGES = ["ru", "uk", "en", "de", "pl", "fr"];
/* Неразрывный пробел: во французском стоит перед «:». */
const NBSP = String.fromCharCode(0xa0);

const STORES = {
  ru: "Steam, Rockstar Games Launcher или Epic Games",
  uk: "Steam, Rockstar Games Launcher або Epic Games",
  en: "Steam, Rockstar Games Launcher or Epic Games",
  de: "Steam, im Rockstar Games Launcher oder in Epic Games",
  pl: "Steam, Rockstar Games Launcher lub Epic Games",
  fr: "Steam, le Rockstar Games Launcher ou Epic Games",
};

/*
 * Группы остатка (`ASTRAL_WRITE_GROUPS` движка) в порядке показа и «другое» последним. Группа, которой здесь нет (новая в движке), идёт в
 * «другое»: сумма в скобках всегда равна числу. Сторож — `src/test/restore-residual-note.test.js`: у каждой группы движка есть подпись.
 */
const GROUPS = {
  ru: {
    map: "карта",
    minimap: "мини-карта",
    island: "остров",
    weather: "небо и погода",
    hud: "прицел и интерфейс",
    weapons: "оружие",
    effects: "эффекты",
    vehicles: "машины",
    water: "вода",
    vegetation: "растительность",
    lights: "фонари",
    sound: "звук",
    tattoos: "тату",
    animations: "анимации",
    npc: "NPC",
    text: "тексты",
    other: "другое",
  },
  uk: {
    map: "карта",
    minimap: "мінікарта",
    island: "острів",
    weather: "небо й погода",
    hud: "приціл та інтерфейс",
    weapons: "зброя",
    effects: "ефекти",
    vehicles: "машини",
    water: "вода",
    vegetation: "рослинність",
    lights: "ліхтарі",
    sound: "звук",
    tattoos: "тату",
    animations: "анімації",
    npc: "NPC",
    text: "тексти",
    other: "інше",
  },
  en: {
    map: "map",
    minimap: "minimap",
    island: "island",
    weather: "sky and weather",
    hud: "crosshair and HUD",
    weapons: "weapons",
    effects: "effects",
    vehicles: "vehicles",
    water: "water",
    vegetation: "vegetation",
    lights: "street lights",
    sound: "sound",
    tattoos: "tattoos",
    animations: "animations",
    npc: "NPCs",
    text: "texts",
    other: "other",
  },
  de: {
    map: "Karte",
    minimap: "Minikarte",
    island: "Insel",
    weather: "Himmel und Wetter",
    hud: "Fadenkreuz und HUD",
    weapons: "Waffen",
    effects: "Effekte",
    vehicles: "Fahrzeuge",
    water: "Wasser",
    vegetation: "Vegetation",
    lights: "Straßenlaternen",
    sound: "Sound",
    tattoos: "Tattoos",
    animations: "Animationen",
    npc: "NPCs",
    text: "Texte",
    other: "Sonstiges",
  },
  pl: {
    map: "mapa",
    minimap: "minimapa",
    island: "wyspa",
    weather: "niebo i pogoda",
    hud: "celownik i HUD",
    weapons: "broń",
    effects: "efekty",
    vehicles: "pojazdy",
    water: "woda",
    vegetation: "roślinność",
    lights: "latarnie",
    sound: "dźwięk",
    tattoos: "tatuaże",
    animations: "animacje",
    npc: "NPC",
    text: "teksty",
    other: "inne",
  },
  fr: {
    map: "carte",
    minimap: "minicarte",
    island: "île",
    weather: "ciel et météo",
    hud: "réticule et HUD",
    weapons: "armes",
    effects: "effets",
    vehicles: "véhicules",
    water: "eau",
    vegetation: "végétation",
    lights: "lampadaires",
    sound: "son",
    tattoos: "tatouages",
    animations: "animations",
    npc: "PNJ",
    text: "textes",
    other: "autres",
  },
};

/** Группы, которые окно называет своим словом (порядок показа). */
export const RESIDUAL_NOTE_GROUPS = Object.freeze(Object.keys(GROUPS.ru));

const positive = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 0;
};

/* «карта 12, мини-карта 130»: группы с числом больше нуля в порядке `GROUPS`, незнакомые — одной «другое». */
function groupList(lang, groups) {
  const counts = new Map();
  for (const [group, value] of Object.entries(groups || {})) {
    const n = positive(value);
    if (!n) continue;
    const key = Object.hasOwn(GROUPS[lang], group) ? group : "other";
    counts.set(key, (counts.get(key) || 0) + n);
  }
  return RESIDUAL_NOTE_GROUPS.filter((group) => counts.has(group))
    .map((group) => `${GROUPS[lang][group]} ${counts.get(group)}`)
    .join(", ");
}

/* Остаток есть: `form` — форма числа по `Intl.PluralRules` языка, `list` — группы («карта 12, мини-карта 130»). */
const LEFT = {
  ru: (n, form, list) =>
    form === "one"
      ? `В игре остался ${n} изменённый файл игры (${list}): Astral не смог подтвердить, что он его, и не тронул его. Штатный вид вернёт проверка целостности файлов в ${STORES.ru}.`
      : `В игре ${form === "few" ? `остались ${n} изменённых файла` : `осталось ${n} изменённых файлов`} игры (${list}): Astral не смог подтвердить, что они его, и не тронул их. Штатный вид вернёт проверка целостности файлов в ${STORES.ru}.`,
  uk: (n, form, list) =>
    form === "one"
      ? `У грі залишився ${n} змінений файл гри (${list}): Astral не зміг підтвердити, що він його, і не чіпав його. Штатний вигляд поверне перевірка цілісності файлів у ${STORES.uk}.`
      : `У грі ${form === "few" ? `залишилися ${n} змінені файли` : `залишилося ${n} змінених файлів`} гри (${list}): Astral не зміг підтвердити, що вони його, і не чіпав їх. Штатний вигляд поверне перевірка цілісності файлів у ${STORES.uk}.`,
  en: (n, form, list) =>
    form === "one"
      ? `${n} changed game file is still in place (${list}): Astral couldn't confirm it was its own and left it alone. A file integrity check in ${STORES.en} restores the original.`
      : `${n} changed game files are still in place (${list}): Astral couldn't confirm they were its own and left them alone. A file integrity check in ${STORES.en} restores the originals.`,
  de: (n, form, list) =>
    form === "one"
      ? `Im Spiel ist noch ${n} geänderte Spieldatei (${list}): Astral konnte nicht bestätigen, dass sie von Astral stammt, und hat sie nicht angerührt. Das Original stellt die Überprüfung der Spieldateien in ${STORES.de} wieder her.`
      : `Im Spiel sind noch ${n} geänderte Spieldateien (${list}): Astral konnte nicht bestätigen, dass sie von Astral stammen, und hat sie nicht angerührt. Die Originale stellt die Überprüfung der Spieldateien in ${STORES.de} wieder her.`,
  pl: (n, form, list) =>
    form === "one"
      ? `W grze został ${n} zmieniony plik gry (${list}): Astral nie mógł potwierdzić, że to jego plik, i go nie ruszał. Oryginał przywróci weryfikacja integralności plików w ${STORES.pl}.`
      : `W grze ${form === "few" ? `zostały ${n} zmienione pliki` : `zostało ${n} zmienionych plików`} gry (${list}): Astral nie mógł potwierdzić, że to jego pliki, i ich nie ruszał. Oryginały przywróci weryfikacja integralności plików w ${STORES.pl}.`,
  fr: (n, form, list) =>
    form === "one"
      ? `${n} fichier du jeu modifié reste en place (${list})${NBSP}: Astral n'a pas pu confirmer qu'il venait d'Astral et n'y a pas touché. La vérification de l'intégrité des fichiers dans ${STORES.fr} rétablit l'original.`
      : `${n} fichiers du jeu modifiés restent en place (${list})${NBSP}: Astral n'a pas pu confirmer qu'ils venaient d'Astral et n'y a pas touché. La vérification de l'intégrité des fichiers dans ${STORES.fr} rétablit les originaux.`,
};

/* Сравнить было не с чем (нет свежей защищённой копии игры, помощник не прочитал архив). */
const UNCHECKED = {
  ru: `Astral не смог проверить, остались ли изменённые файлы игры. Если что-то в игре выглядит не как обычно, штатный вид вернёт проверка целостности файлов в ${STORES.ru}.`,
  uk: `Astral не зміг перевірити, чи залишилися змінені файли гри. Якщо щось у грі виглядає не як зазвичай, штатний вигляд поверне перевірка цілісності файлів у ${STORES.uk}.`,
  en: `Astral couldn't check whether changed game files are still in place. If something in the game doesn't look as usual, a file integrity check in ${STORES.en} restores the originals.`,
  de: `Astral konnte nicht prüfen, ob noch geänderte Spieldateien vorhanden sind. Wenn im Spiel etwas anders aussieht als sonst, stellt die Überprüfung der Spieldateien in ${STORES.de} die Originale wieder her.`,
  pl: `Astral nie mógł sprawdzić, czy zostały zmienione pliki gry. Jeśli coś w grze wygląda inaczej niż zwykle, oryginały przywróci weryfikacja integralności plików w ${STORES.pl}.`,
  fr: `Astral n'a pas pu vérifier s'il reste des fichiers du jeu modifiés. Si quelque chose dans le jeu n'a pas son aspect habituel, la vérification de l'intégrité des fichiers dans ${STORES.fr} rétablit les originaux.`,
};

const languageOf = (language) =>
  LANGUAGES.includes(language) ? language : "ru";

/** Строка к уведомлению о возврате: `residual` из итога «Вернуть GTA V без модов»; пусто — строки нет. */
export function restoreResidualNote(residual, language = "ru") {
  const lang = languageOf(language);
  if (residual?.status === "unchecked") return UNCHECKED[lang];
  const count = Number(residual?.count);
  if (residual?.status !== "checked" || !Number.isInteger(count) || count <= 0)
    return "";
  /* Группы не пришли или не сходятся с числом — всё число идёт в «другое»: скобки не врут. */
  const named = Object.values(residual.groups || {}).reduce(
    (sum, value) => sum + positive(value),
    0,
  );
  const list = groupList(
    lang,
    named === count ? residual.groups : { other: count },
  );
  const form = new Intl.PluralRules(lang).select(count);
  return LEFT[lang](count, form, list);
}
