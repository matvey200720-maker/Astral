/*
 * Вкладка «Снег на земле» (10.12.2026, слово владельца): снег, который лежит на земле, крышах и дорогах, — не погода и не
 * метель. Убрать его, ослабить или перекрасить; вернуть как в игре — в любой момент.
 *
 * Покров включает сервер или игра (команда скрипта), а рисует штатный `PS_snow` в `update2.rpf`: сила и цвет — его числа
 * (`@modovik/timecycle/snow-ground.js`). Это отдельный файл со своей точкой отката, поэтому «Поставить в игру» и «Снять из
 * игры» здесь работают сразу и не трогают остальное небо; «Применить» неба уносит снег на земле вместе с ним.
 */

import { useState } from "react";
import Button from "../../../ui/Button.jsx";
import ColorSwatches from "../../../ui/ColorSwatches.jsx";
import Slider from "../../../ui/Slider.jsx";
import Switch from "../../../ui/Switch.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import WeatherIcon from "../weather-icons.jsx";
import { SNOW_COLOURS } from "./sky-weather.js";

const percent = (value) => Math.round(value * 100);
const formatPercent = (value) => `${value} %`;

export default function GroundSnowSection({
  look,
  inGame = false,
  busy = false,
  canWrite = false,
  onSnowGround,
  onPut = null,
  onTake = null,
}) {
  useTr();
  const share = look.snowGround ?? 1;
  const lies = share > 0;
  /* Выключатель возвращает ту силу, что стояла до «убран»; поначалу — как в игре. */
  const [kept, setKept] = useState(lies ? share : 1);
  const stock = look.snowGround === null && look.snowGroundColour === null;
  const setShare = (next) => {
    if (next > 0) setKept(next);
    onSnowGround({ share: next });
  };
  return (
    <>
      <section className="ui-panel fx-section" aria-label={tr("Снег на земле")}>
        <h3>{tr("Снег на земле")}</h3>
        <div className="sky-weather-row">
          <WeatherIcon weather="XMAS" aria-hidden="true" />
          <span>
            <b>{tr("Снег на земле")}</b>
            <small>{tr("Земля, крыши и дороги")}</small>
          </span>
          <Switch
            checked={lies}
            label={`${tr("Снег на земле")}: ${lies ? tr("лежит") : tr("убран")}`}
            onChange={(next) => onSnowGround({ share: next ? kept : 0 })}
          />
        </div>
        <Slider
          label={tr("Сила покрова")}
          value={percent(share)}
          min={0}
          max={100}
          step={5}
          format={formatPercent}
          onChange={(value) => setShare(value / 100)}
        />
        <ColorSwatches
          label={tr("Цвет снега на земле")}
          colours={SNOW_COLOURS}
          auto="Как в игре"
          value={look.snowGroundColour}
          disabled={!lies}
          onChange={(colour) => onSnowGround({ colour })}
        />
        <p className="fx-hint">
          {tr("Работает, когда снег на земле включил сервер или игра.")}
        </p>
        <p className="fx-hint">
          {tr("100 % — как в игре, 0 % — без белой земли.")}
        </p>
        <p className="fx-hint">
          {tr(
            "Снег на машинах и людях и следы колёс игра рисует отдельно: эта вкладка их не меняет.",
          )}
        </p>
      </section>
      <section
        className="ui-panel fx-section"
        aria-label={tr("Снег на земле в игре")}
      >
        <h3>{tr("В игре")}</h3>
        <p className="fx-hint">
          {inGame
            ? tr("В игре стоит ваш снег на земле.")
            : tr("В игре снег на земле как в игре.")}
        </p>
        {onPut && (
          <Button
            variant="secondary"
            size="sm"
            disabled={busy || !canWrite || stock}
            onClick={onPut}
          >
            {tr("Поставить в игру")}
          </Button>
        )}
        {onTake && (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy || !canWrite || (!inGame && stock)}
            onClick={onTake}
          >
            {tr("Снять из игры")}
          </Button>
        )}
        <p className="fx-hint">
          {tr("Применяется дольше обычного: переписывается update2.rpf.")}{" "}
          {tr("Игра при этом должна быть закрыта.")}
        </p>
      </section>
    </>
  );
}
