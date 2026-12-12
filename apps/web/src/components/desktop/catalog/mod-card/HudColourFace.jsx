import { createElement as h } from "react";
import { tr, useTr } from "../../../../locales/ui.js";
import { hexOfRgb, hudFaceModel } from "../../../../features/catalog/hud-colour-face/hud-colour-model.js";
import { hudCardCopy } from "../../../../features/catalog/hud-colour-face/hud-colour-copy.js";

/*
 * Лицо плитки «Цвета интерфейса» (12.12.2026): что в игре станет другого цвета — словами игрока, крупно, по данным самого пака (`hud-colour-model.js`).
 * Рисунок лежит во всю плитку, имя — снизу на подложке, поэтому лицо оставляет нижнюю часть свободной (`.hud-face { padding-bottom }`).
 * Строка — цвет автора квадратом и название места, где игрок увидит его в игре. Не больше четырёх строк, остальное — «ещё N цветов»: полный список — на странице мода.
 * Цвета на плитке — цвета автора, ничего не нарисовано вместо кадра игры; «было» не показывается: оно всегда штатный цвет игры.
 */

const ROWS_MAX = 4;

export default function HudColourFace({ changes, language }) {
  useTr();
  const copy = hudCardCopy(language);
  const model = hudFaceModel(changes);
  const shown = model.items.slice(0, ROWS_MAX);
  /* Цвета игроков идут отдельной строкой, остальное без названия по месту — счётчиком. */
  const hidden = Math.max(0, model.total - shown.reduce((sum, item) => sum + item.tones.length, 0));
  const rows = shown.map((item) => h("li", { key: item.id, className: "hud-row" }, h("span", { className: "hud-chip", style: { background: hexOfRgb(item.to) } }), h("span", { className: "hud-row-name" }, tr(item.label))));
  if (hidden > 0) rows.push(h("li", { key: "rest", className: "hud-row is-rest" }, copy.more(hidden)));
  return h("span", { className: `ui-media-card-frame astral-store-art is-hud-face hud-face${shown.length <= 2 ? " is-few" : ""}`, "aria-hidden": "true" }, h("ul", { className: "hud-rows" }, rows));
}
