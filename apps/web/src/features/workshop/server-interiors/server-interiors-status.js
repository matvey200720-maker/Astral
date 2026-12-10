/*
 * «Интерьеры серверов»: строка состояния шапки редактора (28.11.2026). Место и имя единственного помещения, что уже названы в названии интерьера, не
 * повторяются: «Армия — Форт Занкудо», а не «Армия — Форт Занкудо · Форт Занкудо». Сравнение — по переведённым строкам, без регистра и лишних пробелов,
 * целыми словами.
 */

const plain = (text) =>
  String(text || "")
    .toLocaleLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const WORD = /[\p{L}\p{N}]/u;

function named(heading, part) {
  for (
    let at = heading.indexOf(part);
    at >= 0;
    at = heading.indexOf(part, at + 1)
  ) {
    const before = heading[at - 1] || "";
    const after = heading[at + part.length] || "";
    if (!WORD.test(before) && !WORD.test(after)) return true;
  }
  return false;
}

/** Части строки состояния через «·»: без пустых, без повторов и без того, что уже есть в названии. */
export function statusLine(title, parts) {
  const heading = plain(title);
  const seen = new Set();
  return parts
    .filter((part) => {
      const key = plain(part);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return !named(heading, key);
    })
    .join(" · ");
}
