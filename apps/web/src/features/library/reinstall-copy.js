/*
 * Слова «Переустановить» у строки библиотеки и «Вернуть» на плашке (16.12.2026): итог по каждой вещи —
 * что встало, что нет и почему, одним уведомлением. Таблица по языкам прямо здесь, как у
 * `features/reshade/reshade-copy.js`: итог собирается из частей и склоняется по числу. Французский на «vous»,
 * неразрывный пробел перед `: ; ! ?` и внутри « … » — escape `\u00a0`, не символом.
 */

const WORDS = {
  ru: {
    done: (count) => `Вернули в игру: ${count}.`,
    doneOne: (name) => `«${name}» снова в игре.`,
    notBack: (list) => `Не встало: ${list}.`,
    more: (count) => `и ещё ${count}`,
    reason: {
      files: "файлов работы нет в кэше Astral",
      lost: "файлов мода нет в хранилище",
      failed: "установка не удалась",
    },
    hint: "Откройте работу карандашом и нажмите «Применить».",
    nothing: "Возвращать нечего — всё уже в игре.",
    unsure:
      "Astral не видит, что здесь слетело. Если работы нет в игре, откройте её карандашом и нажмите «Применить».",
    already: (name) =>
      name
        ? `«${name}» уже в игре — переустанавливать нечего.`
        : "Уже в игре — переустанавливать нечего.",
    retrying: (names) => `Ставим из каталога заново: ${names}.`,
    thing: "вещь",
    quote: (name) => `«${name}»`,
  },
  uk: {
    done: (count) => `Повернули в гру: ${count}.`,
    doneOne: (name) => `«${name}» знову в грі.`,
    notBack: (list) => `Не встановлено: ${list}.`,
    more: (count) => `і ще ${count}`,
    reason: {
      files: "файлів роботи немає в кеші Astral",
      lost: "файлів мода немає в сховищі",
      failed: "встановлення не вдалося",
    },
    hint: "Відкрийте роботу олівцем і натисніть «Застосувати».",
    nothing: "Повертати нічого — все вже в грі.",
    unsure:
      "Astral не бачить, що тут злетіло. Якщо роботи немає в грі, відкрийте її олівцем і натисніть «Застосувати».",
    already: (name) =>
      name
        ? `«${name}» уже в грі — перевстановлювати нічого.`
        : "Уже в грі — перевстановлювати нічого.",
    retrying: (names) => `Встановлюємо з каталогу заново: ${names}.`,
    thing: "річ",
    quote: (name) => `«${name}»`,
  },
  en: {
    done: (count) => `Back in the game: ${count}.`,
    doneOne: (name) => `“${name}” is back in the game.`,
    notBack: (list) => `Not installed: ${list}.`,
    more: (count) => `and ${count} more`,
    reason: {
      files: "its files are gone from the Astral cache",
      lost: "the mod files are gone from storage",
      failed: "the install failed",
    },
    hint: "Open the work with the pencil and press “Apply”.",
    nothing: "Nothing to bring back — everything is in the game.",
    unsure:
      "Astral can’t see what was lost here. If the work is not in the game, open it with the pencil and press “Apply”.",
    already: (name) =>
      name
        ? `“${name}” is already in the game — nothing to reinstall.`
        : "Already in the game — nothing to reinstall.",
    retrying: (names) => `Installing from the catalog again: ${names}.`,
    thing: "item",
    quote: (name) => `“${name}”`,
  },
  de: {
    done: (count) => `Wieder im Spiel: ${count}.`,
    doneOne: (name) => `„${name}“ ist wieder im Spiel.`,
    notBack: (list) => `Nicht installiert: ${list}.`,
    more: (count) => `und ${count} weitere`,
    reason: {
      files: "die Dateien der Arbeit fehlen im Astral-Cache",
      lost: "die Mod-Dateien fehlen im Speicher",
      failed: "die Installation ist fehlgeschlagen",
    },
    hint: "Öffne die Arbeit mit dem Stift und drücke „Anwenden“.",
    nothing: "Nichts zurückzuholen — alles ist im Spiel.",
    unsure:
      "Astral sieht nicht, was hier verloren ging. Fehlt die Arbeit im Spiel, öffne sie mit dem Stift und drücke „Anwenden“.",
    already: (name) =>
      name
        ? `„${name}“ ist schon im Spiel — nichts neu zu installieren.`
        : "Schon im Spiel — nichts neu zu installieren.",
    retrying: (names) => `Wird aus dem Katalog neu installiert: ${names}.`,
    thing: "Eintrag",
    quote: (name) => `„${name}“`,
  },
  pl: {
    done: (count) => `Wróciło do gry: ${count}.`,
    doneOne: (name) => `„${name}” jest znowu w grze.`,
    notBack: (list) => `Nie weszło: ${list}.`,
    more: (count) => `i jeszcze ${count}`,
    reason: {
      files: "plików pracy nie ma w pamięci podręcznej Astral",
      lost: "plików moda nie ma w magazynie",
      failed: "instalacja się nie udała",
    },
    hint: "Otwórz pracę ołówkiem i naciśnij „Zastosuj”.",
    nothing: "Nie ma czego przywracać — wszystko jest w grze.",
    unsure:
      "Astral nie widzi, co tu zniknęło. Jeśli pracy nie ma w grze, otwórz ją ołówkiem i naciśnij „Zastosuj”.",
    already: (name) =>
      name
        ? `„${name}” już jest w grze — nie ma czego instalować ponownie.`
        : "Już jest w grze — nie ma czego instalować ponownie.",
    retrying: (names) => `Instalujemy z katalogu od nowa: ${names}.`,
    thing: "pozycja",
    quote: (name) => `„${name}”`,
  },
  fr: {
    done: (count) => `Remis dans le jeu\u00a0: ${count}.`,
    doneOne: (name) => `«\u00a0${name}\u00a0» est de retour dans le jeu.`,
    notBack: (list) => `Non installé\u00a0: ${list}.`,
    more: (count) => `et ${count} de plus`,
    reason: {
      files: "les fichiers de la création ne sont plus dans le cache d’Astral",
      lost: "les fichiers du mod ne sont plus dans le stockage",
      failed: "l’installation a échoué",
    },
    hint: "Ouvrez la création avec le crayon et cliquez sur «\u00a0Appliquer\u00a0».",
    nothing: "Rien à restaurer — tout est déjà dans le jeu.",
    unsure:
      "Astral ne voit pas ce qui a disparu ici. Si la création n’est pas dans le jeu, ouvrez-la avec le crayon et cliquez sur «\u00a0Appliquer\u00a0».",
    already: (name) =>
      name
        ? `«\u00a0${name}\u00a0» est déjà dans le jeu — rien à réinstaller.`
        : "Déjà dans le jeu — rien à réinstaller.",
    retrying: (names) => `Réinstallation depuis le catalogue\u00a0: ${names}.`,
    thing: "élément",
    quote: (name) => `«\u00a0${name}\u00a0»`,
  },
};

/** Слова итога на языке окна. */
export const reinstallWords = (language) => WORDS[language] || WORDS.en;

const SHOWN = 3;
const MESSAGE_LIMIT = 90;

const clip = (message) => {
  const line = String(message || "")
    .replace(/\s+/g, " ")
    .trim();
  return line.length > MESSAGE_LIMIT
    ? `${line.slice(0, MESSAGE_LIMIT - 1)}…`
    : line;
};

/**
 * Итог одной фразой: что вернулось, что нет (с причиной), что ставится из каталога заново.
 *
 * @param {{ restored: object[], failed: object[], skipped: object[] }} outcome `reinstallOutcome`
 * @param {string} language язык окна
 * @param {{ retrying?: string[] }} [extra] имена модов каталога, которые ставятся заново (`retrying`)
 * @returns {{ text: string, tone: "success"|"error"|"info" }}
 */
export function reinstallSummary(outcome, language, { retrying = [] } = {}) {
  const words = reinstallWords(language);
  const { restored = [], failed = [], skipped = [] } = outcome || {};
  const tail = retrying.length ? words.retrying(retrying.join(", ")) : "";
  const join = (...parts) => parts.filter(Boolean).join(" ");
  if (!restored.length && !failed.length && !retrying.length) {
    if (skipped.length === 1 && skipped[0].name)
      return { text: words.already(skipped[0].name), tone: "info" };
    return {
      text: skipped.length > 1 ? words.nothing : words.already(""),
      tone: "info",
    };
  }
  if (!failed.length) {
    const lead =
      restored.length === 1 && restored[0].name
        ? words.doneOne(restored[0].name)
        : restored.length
          ? words.done(restored.length)
          : "";
    return { text: join(lead, tail), tone: "success" };
  }
  const line = failed.slice(0, SHOWN).map((item) => {
    const reason =
      item.reason === "failed" && item.message
        ? clip(item.message)
        : words.reason[item.reason] || words.reason.failed;
    return `${words.quote(item.name || item.key || words.thing)} — ${reason}`;
  });
  if (failed.length > SHOWN) line.push(words.more(failed.length - SHOWN));
  /* Совет про карандаш — только если среди не вставших есть работа мастерской: у мода каталога редактора нет. */
  return {
    text: join(
      restored.length ? words.done(restored.length) : "",
      words.notBack(line.join("; ")),
      tail,
      failed.some((item) => item.work) ? words.hint : "",
    ),
    tone: "error",
  };
}
