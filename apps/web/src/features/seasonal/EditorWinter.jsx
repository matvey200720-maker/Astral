import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAnchored } from "./anchor.js";
import Snow from "./Snow.jsx";
import SnowDrift from "./SnowDrift.jsx";

// Зима редактора мастерской (владелец 25.11: «во всех вкладках проработай снег: где-то он заходит, где-то его мало»). Одна
// схема на все редакторы:
//   — сверху ничего: шапка с «Применить», отменой и «…» и заголовки панелей чистые;
//   — под каждой боковой колонкой (инструменты, список, панель правок) одинаковый сугроб в отведённой ему полосе
//     (`--xw-zone-drift`, `winter.css`): колонка кончается над ним, поэтому снег не ложится ни на кнопку, ни на подпись;
//   — в боковых колонках редкий мелкий снег;
//   — на сцене предпросмотра ничего: она один в один с игрой.
const ZONES = ".ui-editor-tools, .ui-editor-rail, .ui-editor-inspector";
const DRIFT_HEIGHT = 10; // высота холмов; вместе с кромкой рисунок укладывается в полосу под колонкой
const FLAKES = ["far", "mid"];
const DENSITY = 0.45;

// Места колонок в теле редактора: от верха колонки до низа тела. Колонка, уехавшая под сцену (узкое окно), без украшений.
export function zoneBoxes(body) {
  const stage = body.querySelector(":scope > .ui-editor-canvas");
  return [...body.children]
    .filter((child) => child.matches(ZONES) && child.offsetWidth > 40)
    .filter(
      (zone) =>
        !stage ||
        zone.offsetLeft + zone.offsetWidth <= stage.offsetLeft + 1 ||
        zone.offsetLeft >= stage.offsetLeft + stage.offsetWidth - 1,
    )
    .map((zone) => ({
      key: ["ui-editor-tools", "ui-editor-rail", "ui-editor-inspector"].find(
        (name) => zone.classList.contains(name),
      ),
      left: zone.offsetLeft,
      top: zone.offsetTop,
      width: zone.offsetWidth,
      height: body.clientHeight - zone.offsetTop,
    }));
}

function useZones(body) {
  const [zones, setZones] = useState([]);
  useLayoutEffect(() => {
    if (!body) return undefined;
    const measure = () => {
      const next = zoneBoxes(body);
      setZones((prev) =>
        JSON.stringify(prev) === JSON.stringify(next) ? prev : next,
      );
    };
    const sizes =
      typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    const watch = () => {
      sizes?.disconnect();
      sizes?.observe(body);
      for (const child of body.children)
        if (child.matches(`${ZONES}, .ui-editor-canvas`)) sizes?.observe(child);
      measure();
    };
    watch();
    // колонки появляются и меняются без пересборки тела: инструмент сменил панель, список приехал с сервера
    const children = new MutationObserver(watch);
    children.observe(body, { childList: true });
    return () => {
      sizes?.disconnect();
      children.disconnect();
    };
  }, [body]);
  return zones;
}

export default function EditorWinter({ body }) {
  useAnchored(body);
  const zones = useZones(body);
  if (!body) return null;
  return createPortal(
    zones.map(({ key, ...box }) => (
      <div className="xw-editor-zone" style={box} aria-hidden="true" key={key}>
        <Snow
          className="xw-zone-snow"
          single
          density={DENSITY}
          layers={FLAKES}
        />
        <SnowDrift seed={`editor-${key}`} height={DRIFT_HEIGHT} clip />
      </div>
    )),
    body,
  );
}
