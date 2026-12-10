/*
 * Слова самостоятельной докачки (02.12.2026, `auto-resume.js`): строка «Загрузок», остановленная сетью, называет, что продолжит сама и когда.
 * Русские строки — ключи словаря (`locales/ui-text/zone-download-autoresume-0212.js` и `fr/…`), на язык окна их переводит `trIn`;
 * вставки именованные; «секунд» склоняется по правилам языка (`Intl.PluralRules`), формы — в словаре одной строкой «категория:слово|…».
 * Модуль едет вместе со страницей загрузок по `import()`, в стартовом куске его нет.
 */

import { fillNamed } from "../../locales/tr-fill.js";
import { trIn } from "../../locales/ui.js";

const rules = new Map();
function formOf(language, count, forms) {
  if (!rules.has(language)) rules.set(language, new Intl.PluralRules(language));
  return forms[rules.get(language).select(count)] || forms.other;
}

const SECONDS = "one:секунду|few:секунды|many:секунд|other:секунды";

/** Слова докачки на языке `language`: перевод этого языка должен быть подгружен окном. */
export function autoResumeCopyFor(language) {
  const say = (text) => trIn(language, text);
  const fill = (text, values) => fillNamed(say(text), values);
  const seconds = (count) => {
    const forms = Object.fromEntries(
      say(SECONDS)
        .split("|")
        .map((form) => form.split(":")),
    );
    return `${count} ${formOf(language, count, forms)}`;
  };
  return {
    pill: say("Нет связи — продолжу сам"),
    /** Заголовок карточки, пока расписание идёт: не «Не удалось скачать», чтобы загрузка не казалась потерянной. */
    title: say("Связь прервалась"),
    advice: say(
      "Загрузка продолжится сама с того места, где оборвалась, как только вернётся связь.",
    ),
    /** Строка о следующей попытке; ноль секунд — попытка уже идёт. */
    next: (left) =>
      left > 0
        ? fill("Следующая попытка через {time}", { time: seconds(left) })
        : say("Пробую снова…"),
    retryNow: say("Повторить сейчас"),
    retryNowFor: (name) => fill("Повторить сейчас: {name}", { name }),
    notice: (name) =>
      fill("{name}: нет связи — продолжу сам, когда она вернётся", { name }),
  };
}

/** Заголовок отказа: пока строка повторяется сама (`waitSeconds` не `null`) — «Связь прервалась», иначе прежний `fallback`. */
export function autoResumeTitle(waitSeconds, copy, fallback) {
  return waitSeconds === null || !copy ? fallback : copy.title;
}
