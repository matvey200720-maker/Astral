/*
 * «Интерьеры серверов»: листы, на которые блеск не ложится ни в одну модель. Их называет сухой план (`skipped` вида `glossModelKind`, лист
 * словом «лист <имя>», интерьер названием). Помнится, пока открыт интерьер (редактор закрылся — забыто). Пока лист не пробовали, о нём
 * ничего не известно — орган блеска как прежде.
 */

import { useCallback, useSyncExternalStore } from "react";

const SHEET_PREFIX = "лист ";
const NONE = Object.freeze(new Set());

/* «ключ:<ключ интерьера>» и «имя:<название>» → набор имён листов строчными. Набор не меняется на месте: подписчик видит новый только при пополнении. */
let refused = new Map();
const listeners = new Set();

const labelParts = (label) => {
  const name = String(label || "");
  return name ? [...new Set([name, ...name.split(" / ")])] : [];
};

/* Записи ответа с названием интерьера: общий список (сухой план) и списки по интерьерам (итог установки). */
function recordsOf(answer) {
  const interiors = Array.isArray(answer?.interiors) ? answer.interiors : [];
  const records = (answer?.skipped || []).map((item) => ({
    item,
    label: item?.interior,
    key: "",
  }));
  for (const report of interiors)
    for (const item of report.skipped || [])
      records.push({ item, label: report.label, key: report.key });
  return { records, interiors };
}

/** Что назвал ответ: `Map(место → Set(имя листа))`, где место — «ключ:…» или «имя:…». Записи о вещах (не о листах) не берутся. */
export function glossRefusalsOf(answer) {
  const found = new Map();
  const put = (place, name) => {
    if (!found.has(place)) found.set(place, new Set());
    found.get(place).add(name);
  };
  const { records, interiors } = recordsOf(answer);
  for (const { item, label, key } of records) {
    if (item?.kind !== "glossModelKind") continue;
    if (item.entity !== `${SHEET_PREFIX}${item.name}`) continue;
    const name = String(item.name).toLowerCase();
    if (key) put(`ключ:${key}`, name);
    for (const part of labelParts(label)) {
      put(`имя:${part}`, name);
      for (const report of interiors)
        if (report.key && labelParts(report.label).includes(part))
          put(`ключ:${report.key}`, name);
    }
  }
  return found;
}

export function rememberGlossRefusals(answer) {
  let grown = false;
  const next = new Map(refused);
  for (const [place, names] of glossRefusalsOf(answer)) {
    const known = next.get(place) || NONE;
    if ([...names].every((name) => known.has(name))) continue;
    next.set(place, new Set([...known, ...names]));
    grown = true;
  }
  if (!grown) return;
  refused = next;
  for (const listener of listeners) listener();
}

export function forgetGlossRefusals() {
  refused = new Map();
  for (const listener of listeners) listener();
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/* Набор интерьера: по его ключу и по названию. Один и тот же объект, пока ни один из двух не пополнился. */
const joined = new WeakMap();
export function glossRefusedFor(key, title = "") {
  const byKey = refused.get(`ключ:${key}`) || NONE;
  const byTitle = refused.get(`имя:${title}`) || NONE;
  if (!byTitle.size || byKey === byTitle) return byKey;
  if (!byKey.size) return byTitle;
  const cached = joined.get(byKey);
  if (cached?.byTitle === byTitle) return cached.all;
  const all = new Set([...byKey, ...byTitle]);
  joined.set(byKey, { byTitle, all });
  return all;
}

/** Листы интерьера, на которые блеск не ложится (имена строчными). */
export function useGlossRefused(key, title) {
  const read = useCallback(() => glossRefusedFor(key, title), [key, title]);
  return useSyncExternalStore(subscribe, read, read);
}
