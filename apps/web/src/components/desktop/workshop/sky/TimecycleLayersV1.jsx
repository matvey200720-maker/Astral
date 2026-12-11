/*
 * Таймциклы в новом виде мастерской «Вариант 1 — на месте строки» (только альфа, слово владельца 10.12.2026; эталон —
 * `.local/design-1031/world/timecycle/V1*.png`). Прежняя панель (`SkyInspector` с рейкой инструментов) не тронута: этот вид
 * включает `workshopV1Enabled()` у входа в `TimecycleCustomizer`.
 *
 * Слои — по одному объекту неба на строку; строка раскрывается вниз, её настройки — под ней (эталон владельца: «ночной свет
 * раскрываешь — ниже раскрываются настройки»). Открытая строка выбирает прежний инструмент (`SKY_ROW_TOOL`): поворот камеры на
 * луну, полдень для солнца и облака «на все сутки» работают как раньше. Правки владельца: небо в кадре не поднимается и не
 * подсвечивается (`selection="none"`, без затемнения остального), «Все такие / Только выбранный» нет, часы выбирают один раз —
 * в шапке окна (`TimecycleScopeTabs`), и только у строк, которые правятся по часам.
 */

import { memo, useMemo } from "react";
import {
  AURORA_AVAILABLE,
  createLook,
  normalizeLook,
} from "@modovik/timecycle";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import {
  Cloud,
  CloudFog,
  CloudRain,
  Lightbulb,
  Moon,
  PaintBucket,
  Rainbow,
  Snowflake,
  Sparkle,
  Star,
  Sun,
} from "../../../ui/icons.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import { SkyLayerBody } from "./SkyInspector.jsx";
import { tr, useTr } from "../../../../locales/ui.js";

/* Строка → прежний инструмент таймциклов. «Всё сразу» — прежние «Шаблоны» (сутки, небо из игры, готовые виды). */
export const SKY_ROW_TOOL = Object.freeze({
  all: "templates",
  sky: "sky",
  light: "sky",
  sun: "sun",
  moon: "moon",
  stars: "moon",
  aurora: "moon",
  night: "moon",
  clouds: "clouds",
  picture: "picture",
  weather: "weather",
  rainbow: "rainbow",
  snow: "snow",
  atmosphere: "atmosphere",
});

/* Строки, которые правятся по часам: только у них в шапке окна стоит «Этот час · Часть суток · Все часы». */
const HOURLY = new Set(["sky", "light", "sun", "moon", "night", "picture"]);

/** Какую строку открыть при входе: первая строка прежнего инструмента. */
export function skyRowOfTool(tool) {
  return (
    Object.keys(SKY_ROW_TOOL).find((row) => SKY_ROW_TOOL[row] === tool) || "sky"
  );
}

/** Правятся ли часы у открытой строки. */
export const skyRowIsHourly = (row) => HOURLY.has(row);

/* Строки неба: id, подпись, что внутри, значок, какие поля среза часа и какие части вида они правят (для «изменено»). */
const ROWS = Object.freeze({
  sky: {
    title: "Небо",
    meta: "Цвет неба · яркость · свои цвета",
    icon: PaintBucket,
    slot: ["sky", "skyBrightness"],
  },
  light: {
    title: "Свет мира",
    meta: "Яркость света мира",
    icon: Lightbulb,
    slot: ["light"],
  },
  sun: {
    title: "Солнце",
    meta: "Цвет · размер · яркость · блики",
    icon: Sun,
    slot: ["sun"],
    weather: ["flares"],
  },
  moon: {
    title: "Луна",
    meta: "Цвет · размер · вместо луны",
    icon: Moon,
    slot: ["moon"],
    look: ["moonBody", "comet"],
  },
  stars: {
    title: "Звёзды",
    meta: "Лист звёзд · яркость · плотность",
    icon: Star,
    slot: ["stars"],
    look: ["starSheet"],
    weather: ["noStars"],
  },
  aurora: {
    title: "Северное сияние",
    meta: "Цвет · яркость сияния",
    icon: Sparkle,
    look: ["aurora"],
  },
  night: {
    title: "Ночной свет",
    meta: "Свет луны на городе · зарево · свечение",
    icon: Moon,
    slot: ["night"],
  },
  clouds: {
    title: "Облака",
    meta: "Какие бывают · сколько · цвет · размер",
    icon: Cloud,
    slot: ["clouds"],
    look: ["clouds", "cloudSize"],
  },
  picture: {
    title: "Свет и картинка",
    meta: "Яркость · насыщенность · дымка · тени · ветер",
    icon: Sun,
    slot: ["haze", "exposure", "saturation"],
    look: ["light"],
  },
  weather: {
    title: "Погода",
    meta: "Какая бывает · вечная · смена погоды",
    icon: CloudRain,
    weather: [
      "fog",
      "overcast",
      "rain",
      "thunder",
      "snow",
      "blizzard",
      "eternal",
      "chameleon",
    ],
  },
  rainbow: {
    title: "Радуга",
    meta: "Когда видна · яркость",
    icon: Rainbow,
    look: ["rainbow"],
    weather: ["rainbow"],
  },
  snow: {
    title: "Снег",
    meta: "Хлопья · метель · на земле",
    icon: Snowflake,
    look: ["snowfall", "snowGround", "snowGroundColour"],
  },
  atmosphere: {
    title: "Атмосфера",
    meta: "Готовые атмосферы · видимость · туман",
    icon: CloudFog,
    look: ["atmosphere"],
  },
});

const GROUPS = Object.freeze([
  {
    title: "Небо",
    rows: [
      "sky",
      "light",
      "sun",
      "moon",
      "stars",
      ...(AURORA_AVAILABLE ? ["aurora"] : []),
      "night",
      "clouds",
    ],
  },
  { title: "Свет", rows: ["picture"] },
  { title: "Погода", rows: ["weather", "rainbow", "snow"] },
  { title: "Атмосфера", rows: ["atmosphere"] },
]);

const DEFAULT_LOOK = normalizeLook(createLook());
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Какие строки правлены относительно неба игры: поля срезов часов, части вида и погоды. */
export function skyLayerChanges(look) {
  const changed = new Set();
  for (const [id, row] of Object.entries(ROWS)) {
    const slotChanged = (row.slot || []).some((field) =>
      look.slots.some(
        (slot, index) => !same(slot[field], DEFAULT_LOOK.slots[index]?.[field]),
      ),
    );
    const lookChanged = (row.look || []).some(
      (key) => !same(look[key], DEFAULT_LOOK[key]),
    );
    const weatherChanged = (row.weather || []).some(
      (key) => !same(look.weather[key], DEFAULT_LOOK.weather[key]),
    );
    if (slotChanged || lookChanged || weatherChanged) changed.add(id);
  }
  if (!same(look.cycle, DEFAULT_LOOK.cycle)) changed.add("all");
  return changed;
}

/** Часы правки — в шапке окна, один раз (правка 3 владельца); у строк «на все сутки» их нет. */
export function TimecycleScopeTabs({ scope, onScope, hourLabel, group }) {
  useTr();
  return (
    <SegmentedControl
      size="sm"
      label={tr("Какие часы править")}
      value={scope}
      onChange={onScope}
      options={[
        { value: "hour", label: hourLabel },
        { value: "part", label: tr(group.label.ru) },
        { value: "all", label: tr("Все часы") },
      ]}
    />
  );
}

function TimecycleLayersV1({
  open,
  onOpen,
  allAtOnce,
  onResetHours,
  hoursNeutral,
  onResetAll,
  empty,
  ...body
}) {
  useTr();
  const changed = useMemo(() => skyLayerChanges(body.look), [body.look]);
  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={empty ? 0 : changed.size}
          onResetAll={empty ? undefined : onResetAll}
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Сутки · всё небо одним видом")}
        applied={changed.has("all")}
      >
        {allAtOnce}
      </V1AllAtOnce>
      <V1Divider />
      {GROUPS.map((group) => (
        <V1Group key={group.title} title={tr(group.title)}>
          {group.rows.map((id) => {
            const row = ROWS[id];
            const Icon = row.icon;
            return (
              <V1Row
                key={id}
                id={id}
                title={tr(row.title)}
                meta={tr(row.meta)}
                thumb={<Icon aria-hidden="true" />}
                changed={changed.has(id)}
                menu={
                  id === "sky" && !hoursNeutral
                    ? { onReset: onResetHours }
                    : null
                }
              >
                {/* Тело монтируется только у открытой строки (`V1Row`): закрытые не считают своих плиток. */}
                <SkyLayerBody part={id} {...body} />
              </V1Row>
            );
          })}
        </V1Group>
      ))}
    </V1Layers>
  );
}

export default memo(TimecycleLayersV1);
