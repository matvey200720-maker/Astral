import { useLayoutEffect } from "react";

// Украшение лежит внутри хозяина абсолютным узлом, поэтому хозяину нужна позиция. Если у него её нет (static), ставим relative на время
// украшения и снимаем при уходе: раскладка от этого не меняется, а узел не уезжает к ближайшему предку с позицией.
//
// Чтение `getComputedStyle` после записи в DOM заставляет браузер пересчитать стили сразу, а у карточки украшений несколько (шапка,
// иней, сугроб), и каждое стояло между чужими записями. Поэтому: (1) хозяин, который уже держит другое украшение, не читается
// вовсе, позиция уже наша; (2) сканер украшений читает позиции всех новых хозяев одним проходом ДО монтажа (`primeAnchors`),
// а украшение берёт готовый ответ. Ответ помнится на элемент и теряется при смене класса или инлайн-стиля, а также через секунду:
// позиция от размера не зависит, поэтому наблюдатель за размером не нужен.
const FRESH_MS = 1000;
const known = new WeakMap(); // хозяин -> { sig, at, isStatic }: позиция, прочитанная до нашей записи
const holders = new WeakMap(); // хозяин -> { users, forced }: сколько украшений держат хозяина и ставили ли мы relative

const now = () => globalThis.performance?.now?.() ?? Date.now();
const signature = (host) =>
  `${host.getAttribute?.("class") ?? ""}|${host.getAttribute?.("style") ?? ""}`;

function readsStatic(host) {
  const sig = signature(host);
  const hit = known.get(host);
  if (hit && hit.sig === sig && now() - hit.at < FRESH_MS) return hit.isStatic;
  const position = globalThis.getComputedStyle?.(host)?.position;
  const isStatic = !position || position === "static";
  known.set(host, { sig, at: now(), isStatic });
  return isStatic;
}

/** Один проход чтения позиций: звать до монтажа украшений, пока в DOM нет наших записей. */
export function primeAnchors(hosts) {
  for (const host of hosts) if (host && !holders.has(host)) readsStatic(host);
}

export function useAnchored(host) {
  useLayoutEffect(() => {
    if (!host) return undefined;
    let held = holders.get(host);
    if (held) {
      held.users += 1;
    } else {
      held = { users: 1, forced: readsStatic(host) };
      if (held.forced) host.style.position = "relative";
      holders.set(host, held);
    }
    return () => {
      held.users -= 1;
      if (held.users > 0) return;
      if (holders.get(host) === held) holders.delete(host);
      if (held.forced) host.style.removeProperty("position");
    };
  }, [host]);
}
