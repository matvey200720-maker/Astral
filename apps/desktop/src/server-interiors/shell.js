/*
 * «Интерьеры серверов»: оболочка помещения — стены, пол и потолок (второй замок установки, 29.11.2026, int-install).
 *
 * «Спрятать вещь» у интерьера ставится правкой `.ytyp` (`lodDist` сущности уводится в ноль). Если так «спрятать» оболочку, в игре у человека
 * не останется комнаты: сухой план на gta5rp_casino показал, что `casino_shell` (номер 0) получает `lodDist` 0,01, а `summary.skipped` пуст.
 * Окно прячет оболочку и само (отдельная правка окна), а установка не полагается на окно: оболочка не прячется никогда, запись работы
 * уходит в отчёт видом `shellHide`.
 *
 * Оболочку узнаём тем же правилом, что окно (`project-interiors/scene.js`, «Оболочка — крупные сущности (от доли самой крупной) или с
 * `shell` в имени»): сущность — оболочка, если её рамка не меньше `SHELL_SHARE` от самой крупной среди сущностей, что игра рисует в кадре,
 * или в имени её модели есть `shell`; нет такой — крупнейшая. Отличия от окна — только в сторону «оболочка»:
 *   — меряется по сущностям, чья модель лежит в самом паке (окно берёт ещё и модели игры: их хеши имён в типах не читаются, а порог от них
 *     только выше, то есть оболочкой станет не меньше сущностей, чем у окна);
 *   — сущности слоя «добавлено Astral» (в кадре окна они идут после своих) в меру не входят: их номеров в работе нет.
 */

import { isShadowProxy } from "@modovik/climb-contract/recolor/placement";
import { entityDrawnInView } from "../recolor-shops-scene.js";

/* Сущность крупнее этой доли самой крупной — оболочка помещения. Та же, что `SHELL_SHARE` в `project-interiors/scene.js` (сторож — `tests/server-interiors-shell.test.js`). */
const SHELL_SHARE = 0.15;
/* Прокси света: игра в кадре его не рисует (как в `scene.js`). */
const PROXY_MODEL = /(?:^|_)proxy(?:_|$)/i;

const volume = (min, max) =>
  Math.max(0, (max?.[0] ?? 0) - (min?.[0] ?? 0)) *
  Math.max(0, (max?.[1] ?? 0) - (min?.[1] ?? 0)) *
  Math.max(0, (max?.[2] ?? 0) - (min?.[2] ?? 0));
const stemOf = (file) =>
  String(file)
    .slice(String(file).lastIndexOf("/") + 1)
    .replace(/\.[^.]+$/, "");

/**
 * Номера сущностей помещения, что считаются оболочкой.
 *   `entities` — `mloEntities(помещение)`: свои сущности, затем наборы; номер в списке — номер вещи в работе;
 *   `archetypeOf(хеш)` — запись архетипа из типов пака (`bbMin`, `bbMax`, `flags`) или `null`;
 *   `modelOf(хеш)` — имя файла модели из пака для архетипа или пусто, если модели в паке нет.
 * Ответ — `Set` номеров.
 */
export function shellEntityIndexes({ entities, archetypeOf, modelOf }) {
  const sizes = [];
  for (const [index, entity] of (entities || []).entries()) {
    const file = modelOf(entity.archetype);
    if (!file) continue;
    const def = archetypeOf(entity.archetype);
    if (isShadowProxy(def) || !entityDrawnInView(entity.flags)) continue;
    const stem = stemOf(file);
    if (PROXY_MODEL.test(stem)) continue;
    sizes.push([index, def ? volume(def.bbMin, def.bbMax) : 0, stem]);
  }
  const biggest = Math.max(0, ...sizes.map(([, size]) => size));
  const shell = new Set(
    sizes
      .filter(
        ([, size, stem]) =>
          (biggest > 0 && size >= biggest * SHELL_SHARE) || /shell/i.test(stem),
      )
      .map(([index]) => index),
  );
  if (!shell.size && sizes.length)
    shell.add(sizes.slice().sort((a, b) => b[1] - a[1])[0][0]);
  return shell;
}
