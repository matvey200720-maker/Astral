// Упрощённая сверка двух продуктов для консоли браузера: сводка расхождений оформления.
// Скрипт хранится строкой в шаблонном литерале, поэтому каждая обратная косая черта в нём удвоена.
export const AUDIT = `(() => {
  // Общая память: ключ с префиксом блока; повтор второй раз не записывается
  const seen = new Set();
  const record = (list, key, item) => {
    if (seen.has(key)) return;
    seen.add(key);
    list.push(item);
  };
  const tally = (counts, key) => counts.set(key, (counts.get(key) || 0) + 1);
  const top = (counts, n) => [...counts].sort((a, b) => b[1] - a[1]).slice(0, n);

  const RGB = /rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/;
  const COLOR_PROPS = ["color", "backgroundColor", "borderColor"];

  const isLower = (ch) => ch.toLowerCase() === ch && ch.toUpperCase() !== ch;
  const shoutsOnly = (text) => {
    if (text.length <= 4 || text.length >= 44) return false;
    const letters = text.match(/\\p{L}/gu) || [];
    return letters.length > 4 && !letters.some(isLower);
  };

  // Все свойства цвета, где есть запись rgb(...) или rgba(...), в порядке COLOR_PROPS
  const rgbHits = (st) => COLOR_PROPS.map((prop) => ({ prop, m: st[prop].match(RGB) })).filter((hit) => hit.m);

  const caps = [];
  const thin = [];
  const own = [];
  const cold = [];
  const radii = new Map();
  const sizes = new Map();

  // Правила: каждое получает элемент, его вычисленный стиль и текст листа
  const rules = [
    ({ text }) => {
      if (shoutsOnly(text)) record(caps, "caps:" + text, text);
    },
    ({ st, text }) => {
      if (!text) return;
      const size = parseFloat(st.fontSize);
      const weight = parseInt(st.fontWeight, 10);
      if (size <= 11.5 && weight >= 650) {
        record(thin, "thin:" + text, { text: text.slice(0, 24), size: st.fontSize, weight });
      }
    },
    ({ el, st, text }) => {
      const buttonLike = el.tagName === "BUTTON" || el.getAttribute("role") === "button";
      if (!buttonLike || el.classList.contains("ui-button") || !text) return;
      record(own, "btn:" + text.slice(0, 20), {
        text: text.slice(0, 22),
        h: Math.round(el.getBoundingClientRect().height),
        r: st.borderRadius,
        w: st.fontWeight,
      });
    },
    ({ st }) => {
      if (st.borderRadius && st.borderRadius !== "0px") tally(radii, st.borderRadius);
    },
    ({ st, text }) => {
      if (text) tally(sizes, st.fontSize);
    },
    ({ st }) => {
      for (const { prop, m } of rgbHits(st)) {
        const [r, g, b] = m.slice(1).map(Number);
        if (b > 90 && b - Math.max(r, g) > 28) record(cold, "cold:" + prop + m[0], { prop, value: st[prop] });
      }
    },
  ];

  for (const el of document.querySelectorAll("body *")) {
    const ctx = {
      el,
      st: getComputedStyle(el),
      text: el.children.length ? "" : el.textContent.trim(),
    };
    for (const rule of rules) rule(ctx);
  }

  return JSON.stringify({
    капс: caps.slice(0, 10),
    жирнойМелочи: thin.length,
    примерыЖирного: thin.slice(0, 5),
    своихКнопок: own.length,
    примерыКнопок: own.slice(0, 6),
    радиусов: radii.size,
    частыеРадиусы: top(radii, 6),
    кеглей: sizes.size,
    частыеКегли: top(sizes, 8),
    холодных: cold.length,
    примерыХолодного: cold.slice(0, 4),
  }, null, 1);
})()`;
