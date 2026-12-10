/*
 * Вкладка «Снег» (3.12, временная): снег целиком — как в игре, выключен или всегда, — вид падающих хлопьев и метель.
 *
 * Второго состояния нет: «выключен», «всегда» и «метель» — те же выключатели и вечная погода, что во вкладке «Погода»
 * (`snowMode`/`setSnowMode` в `look.js`), а цвет, прозрачность, скорость, густота и видимость — `look.snowfall` (`snow.js`).
 * «Снег на земле» (`look.snowGround`) — правка шейдера игры: сколько белого покрова оставить. Включает покров сервер или
 * игра, и подпись под ползунком прямо это говорит.
 */

import {
  SNOWFALL_LIMITS,
  SNOW_ALWAYS_WEATHERS,
  createSnowfall,
  snowMode,
} from "@modovik/timecycle";
import Button from "../../../ui/Button.jsx";
import ColorSwatches from "../../../ui/ColorSwatches.jsx";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import Select from "../../../ui/Select.jsx";
import Slider from "../../../ui/Slider.jsx";
import Switch from "../../../ui/Switch.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import WeatherIcon from "../weather-icons.jsx";

const SNOW_COLOURS = Object.freeze([
  "#cfe3ff",
  "#9ec5ff",
  "#ffd6e8",
  "#e0d4ff",
  "#d4ffe6",
  "#ffe8b0",
]);

const KIND_LABELS = Object.freeze({
  XMAS: "Рождество",
  SNOWLIGHT: "Лёгкий снег",
  SNOW: "Снег",
  BLIZZARD: "Метель",
  SNOW_HALLOWEEN: "Хеллоуин: снег",
});

/* Ползунки — в процентах от игры: набранное с клавиатуры число и есть то, что видно. */
const percent = (value) => Math.round(value * 100);
const formatPercent = (value) => `${value} %`;

function ShareSlider({ label, name, snow, disabled, onSnowfall }) {
  return (
    <Slider
      label={label}
      value={percent(snow[name])}
      min={percent(SNOWFALL_LIMITS[name].min)}
      max={percent(SNOWFALL_LIMITS[name].max)}
      step={5}
      format={formatPercent}
      disabled={disabled}
      onChange={(value) => onSnowfall({ [name]: value / 100 }, `snow:${name}`)}
    />
  );
}

function modeHint(mode, chameleon) {
  if (mode === "off")
    return tr(
      "Снегопада и метели не будет: вместо них ясный день, даже если сервер ставит Рождество.",
    );
  if (mode === "partial")
    return tr("Обычный снегопад выключен, метель оставлена.");
  if (mode !== "always")
    return tr("Снег идёт тогда, когда его ставит игра или сервер.");
  return chameleon
    ? tr(
        "Снег идёт всегда: любая погода, в том числе серверная, выглядит выбранной.",
      )
    : tr(
        "Погода-хамелеон выключена: на серверах погоду по-прежнему ставит сервер.",
      );
}

export default function SnowSection({
  look,
  onSnowMode,
  onSnowfall,
  onSnowGround,
  onToggle,
}) {
  useTr();
  const mode = snowMode(look);
  const { weather } = look;
  const snow = look.snowfall || createSnowfall();
  /* Ни снегопада, ни метели — хлопьям нечего менять, и сборка их файлы не пишет. */
  const nothingFalls = weather.snow === false && weather.blizzard === false;
  const kinds =
    SNOW_ALWAYS_WEATHERS.includes(weather.eternal) || mode !== "always"
      ? SNOW_ALWAYS_WEATHERS
      : [...SNOW_ALWAYS_WEATHERS, weather.eternal];
  const kind = mode === "always" ? weather.eternal : SNOW_ALWAYS_WEATHERS[0];
  return (
    <>
      <section className="ui-panel fx-section" aria-label={tr("Снег")}>
        <h3>{tr("Снег")}</h3>
        <SegmentedControl
          label={tr("Снег")}
          value={mode}
          onChange={(next) => onSnowMode(next, kind)}
          options={[
            { value: "game", label: tr("Как в игре") },
            { value: "off", label: tr("Выключен") },
            { value: "always", label: tr("Всегда") },
          ]}
        />
        {mode === "always" && (
          <Select
            label={tr("Погода")}
            ariaLabel={tr("Какой снег идёт всегда")}
            value={kind}
            onChange={(next) => onSnowMode("always", next)}
            options={kinds.map((id) => [id, tr(KIND_LABELS[id])])}
          />
        )}
        <p className="fx-hint">{modeHint(mode, weather.chameleon === true)}</p>
      </section>
      <section className="ui-panel fx-section" aria-label={tr("Падающий снег")}>
        <h3>{tr("Падающий снег")}</h3>
        <ColorSwatches
          label={tr("Цвет снега")}
          colours={SNOW_COLOURS}
          auto="Как в игре"
          value={snow.colour}
          disabled={nothingFalls}
          onChange={(colour) => onSnowfall({ colour }, "snow:colour")}
        />
        <ShareSlider
          label={tr("Непрозрачность")}
          name="opacity"
          snow={snow}
          disabled={nothingFalls}
          onSnowfall={onSnowfall}
        />
        <ShareSlider
          label={tr("Скорость падения")}
          name="speed"
          snow={snow}
          disabled={nothingFalls}
          onSnowfall={onSnowfall}
        />
        <ShareSlider
          label={tr("Густота")}
          name="density"
          snow={snow}
          disabled={nothingFalls}
          onSnowfall={onSnowfall}
        />
        <p className="fx-hint">
          {tr(
            "100 % — как в игре. Действует на лёгкий снег, снегопад и метель.",
          )}
        </p>
      </section>
      <section className="ui-panel fx-section" aria-label={tr("Метель")}>
        <h3>{tr("Метель")}</h3>
        <div className="sky-weather-row">
          <WeatherIcon weather="BLIZZARD" aria-hidden="true" />
          <span>
            <b>{tr("Метель")}</b>
            <small>{tr("Сильный снег с ветром")}</small>
          </span>
          <Switch
            checked={weather.blizzard !== false}
            label={`${tr("Метель")}: ${weather.blizzard !== false ? tr("бывает") : tr("выключен")}`}
            onChange={(next) => onToggle("blizzard", next)}
          />
        </div>
        <ShareSlider
          label={tr("Видимость")}
          name="visibility"
          snow={snow}
          disabled={nothingFalls}
          onSnowfall={onSnowfall}
        />
        <p className="fx-hint">
          {tr("Как далеко видно в метель и в снегопад: больше — туман реже.")}
        </p>
      </section>
      <Button
        variant="ghost"
        size="sm"
        disabled={!look.snowfall}
        onClick={() => onSnowfall(null, "snow:reset")}
      >
        {tr("Хлопья и видимость как в игре")}
      </Button>
      <section className="ui-panel fx-section" aria-label={tr("Снег на земле")}>
        <h3>{tr("Снег на земле")}</h3>
        <Slider
          label={tr("Сколько снега")}
          value={percent(look.snowGround ?? 1)}
          min={0}
          max={100}
          step={5}
          format={formatPercent}
          onChange={(value) => onSnowGround(value / 100)}
        />
        <p className="fx-hint">
          {tr("Работает, когда снег на земле включил сервер или игра.")}
        </p>
        <p className="fx-hint">
          {tr("100 % — как в игре, 0 % — без белой земли.")}{" "}
          {tr("Применяется дольше обычного: переписывается update2.rpf.")}
        </p>
      </section>
    </>
  );
}
