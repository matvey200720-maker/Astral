/*
 * Тела строк слоёв прицела в виде V1 (10.12.2026, только альфа): что лежит под раскрытой строкой «Линии», «Точка», «Кольцо», «Обводка»…
 * Основное — сразу под строкой, мелкие пункты — в «Тонкой настройке». Поля, пределы и подсказки — те же, что у прежней панели
 * (`reticle/ReticleInspector.jsx`); новых полей проекта нет.
 *
 * `set(name, value)` — правка одного поля (`useFieldPatch`), `patch(values, label, property)` — правка нескольких.
 */
import {
  DOT_SHAPES,
  HOLDOVER_SHAPES,
  RETICLE_PIXELS_1080P,
  TICK_STYLES,
  ordinaryGameColours,
} from "@modovik/reticle-contract";
import { tr, useTr, useUiLanguage } from "../../../../locales/ui.js";
import { pixelsAt1080 } from "../reticle-lang.js";
import { reticleReach } from "../reticle/ReticleArt.jsx";
import {
  ArmsField,
  Colour,
  Fine,
  Hint,
  Num,
  OUTLINE_SWATCHES,
  Pick,
  Pair,
  alphaOf,
} from "./ReticleV1Kit.jsx";

const RING_PARTS = [1, 2, 3, 4, 6, 8];

/** Кольцо: диаметр, толщина и части; промежуток и поворот видны, когда частей больше одной. */
function RingBody({ kind, config, set }) {
  useTr();
  const segments = Math.round(config.ringSegments);
  return (
    <>
      <Num
        kind={kind}
        name="circleSize"
        value={config.circleSize}
        onSet={set}
        label={tr("Диаметр")}
      />
      <Num
        kind={kind}
        name="ringThickness"
        value={config.ringThickness}
        onSet={set}
        label={tr("Толщина")}
      />
      <Pick
        label={tr("Части")}
        aria={tr("Из скольких частей кольцо")}
        value={String(segments)}
        onChange={(value) => set("ringSegments", Number(value))}
        options={RING_PARTS.map((count) => ({
          value: String(count),
          label: count === 1 ? tr("Целое") : String(count),
        }))}
      />
      <Fine count={segments > 1 ? 2 : 1}>
        {segments > 1 ? (
          <>
            <Num
              kind={kind}
              name="ringGap"
              value={config.ringGap}
              onSet={set}
              label={tr("Промежуток")}
            />
            <Num
              kind={kind}
              name="ringRotation"
              value={config.ringRotation}
              onSet={set}
              label={tr("Поворот частей")}
            />
          </>
        ) : null}
        <Hint>
          {tr("Промежуток и поворот видны, когда частей больше одной.")}
        </Hint>
      </Fine>
    </>
  );
}

/** Обычный прицел: тело строки по слою. */
export function OrdinaryBody({ id, config, set, patch }) {
  useTr();
  const language = useUiLanguage();
  const dotShapes = DOT_SHAPES.map((item) => ({
    value: item.id,
    label: tr(item.label),
  }));
  if (id === "lines")
    return (
      <>
        <Num
          kind="ordinary"
          name="length"
          value={config.length}
          onSet={set}
          label={tr("Длина")}
          min={0.5}
        />
        <Num
          kind="ordinary"
          name="thickness"
          value={config.thickness}
          onSet={set}
          label={tr("Толщина")}
          min={0.5}
        />
        <ArmsField config={config} patch={patch} />
        <Fine count={1}>
          <Num kind="ordinary" name="gap" value={config.gap} onSet={set} />
        </Fine>
      </>
    );
  if (id === "dot")
    return (
      <>
        <Num
          kind="ordinary"
          name="dotSize"
          value={config.dotSize}
          onSet={set}
          label={tr("Размер")}
          min={0.5}
        />
        <Pick
          label={tr("Форма")}
          aria={tr("Форма точки")}
          value={config.dotShape}
          onChange={(value) => set("dotShape", value)}
          options={dotShapes}
        />
      </>
    );
  if (id === "ring")
    return <RingBody kind="ordinary" config={config} set={set} />;
  if (id === "brackets")
    return (
      <>
        <Num
          kind="ordinary"
          name="bracketSize"
          value={config.bracketSize}
          onSet={set}
          label={tr("Размер рамки")}
        />
        <Num
          kind="ordinary"
          name="bracketLength"
          value={config.bracketLength}
          onSet={set}
          label={tr("Длина уголка")}
        />
        <Fine count={2}>
          <Num
            kind="ordinary"
            name="bracketThickness"
            value={config.bracketThickness}
            onSet={set}
            label={tr("Толщина")}
          />
          <Hint>
            {tr("Длина от двух размеров рамки смыкает уголки в квадрат.")}
          </Hint>
        </Fine>
      </>
    );
  if (id === "chevron")
    return (
      <>
        <Num
          kind="ordinary"
          name="chevronWidth"
          value={config.chevronWidth}
          onSet={set}
          label={tr("Ширина")}
        />
        <Num
          kind="ordinary"
          name="chevronHeight"
          value={config.chevronHeight}
          onSet={set}
          label={tr("Высота")}
        />
        <Fine count={3}>
          <Num
            kind="ordinary"
            name="chevronThickness"
            value={config.chevronThickness}
            onSet={set}
            label={tr("Толщина")}
          />
          <Num
            kind="ordinary"
            name="chevronOffset"
            value={config.chevronOffset}
            onSet={set}
            label={tr("Сдвиг вниз")}
          />
          <Hint>{tr("Вершина галочки — точка прицеливания.")}</Hint>
        </Fine>
      </>
    );
  if (id === "outline") {
    const colours = ordinaryGameColours(config);
    return (
      <>
        <Colour
          label={tr("Цвет обводки")}
          value={config.outlineColor}
          swatches={OUTLINE_SWATCHES}
          onChange={(value) => set("outlineColor", value)}
        />
        <Num
          kind="ordinary"
          name="outlineWidth"
          value={config.outlineWidth}
          onSet={set}
          label={tr("Толщина")}
          min={0.5}
        />
        {/* Игра красит прицел одним сдвигом цвета, и обводка не бывает светлее прицела. Не скрываем: говорим, какой она выйдет. */}
        {!colours.outlineExact ? (
          <p className="ui-v1-field-note reticle-outline-note">
            {tr("В игре обводка выйдет")}{" "}
            <i
              style={{ background: colours.plainOutline }}
              aria-hidden="true"
            />
            <code>{colours.plainOutline.toUpperCase()}</code>
            {": "}
            {tr(
              "GTA красит прицел одной краской, и обводка не бывает светлее него.",
            )}
          </p>
        ) : null}
        <Fine count={1}>
          <Num
            kind="ordinary"
            name="outlineOpacity"
            value={config.outlineOpacity}
            onSet={set}
            label={tr("Непрозрачность")}
          />
        </Fine>
      </>
    );
  }
  if (id === "colour")
    return (
      <>
        <Colour
          label={tr("Основной цвет")}
          value={config.color}
          onChange={(value) => set("color", value)}
          {...alphaOf("ordinary", config.opacity, set)}
        />
        <Num
          kind="ordinary"
          name="opacity"
          value={config.opacity}
          onSet={set}
        />
        <Pair
          label={tr("Цвет на цели")}
          value={config.targetColorEnabled}
          onChange={(on) => set("targetColorEnabled", on)}
          options={[
            [false, tr("Как в игре")],
            [true, tr("Свой цвет")],
          ]}
        />
        {config.targetColorEnabled ? (
          <Colour
            label={tr("Цвет цели")}
            value={config.targetColor}
            onChange={(value) => set("targetColor", value)}
          />
        ) : null}
      </>
    );
  if (id === "size")
    return (
      <>
        <Num kind="ordinary" name="scale" value={config.scale} onSet={set} />
        <Num
          kind="ordinary"
          name="rotation"
          value={config.rotation}
          onSet={set}
        />
        <Hint>
          {pixelsAt1080(
            language,
            Math.round(
              reticleReach("ordinary", config) * 2 * RETICLE_PIXELS_1080P,
            ),
          )}
        </Hint>
        <Fine count={1}>
          <Hint>
            {tr(
              "Размеры — в точках интерфейса GTA: на 1920×1080 точка — полтора пикселя, на 2560×1440 — два.",
            )}
          </Hint>
        </Fine>
      </>
    );
  return null;
}

/** Снайперская оптика: тело строки по слою. */
export function SniperBody({ id, config, set, patch }) {
  useTr();
  if (id === "lines")
    return (
      <>
        <Num
          kind="sniper"
          name="horizontalLength"
          value={config.horizontalLength}
          onSet={set}
          label={tr("По горизонтали")}
        />
        <Num
          kind="sniper"
          name="verticalLength"
          value={config.verticalLength}
          onSet={set}
          label={tr("По вертикали")}
        />
        <Num
          kind="sniper"
          name="thickness"
          value={config.thickness}
          onSet={set}
          label={tr("Толщина")}
        />
        <ArmsField config={config} patch={patch} label={tr("Стороны")} />
        <Fine count={2}>
          <Num
            kind="sniper"
            name="centerGap"
            value={config.centerGap}
            onSet={set}
          />
          <Hint>
            {tr(
              "Длина — доля пути до края экрана; горизонталь за 85 % уходит под край линзы.",
            )}
          </Hint>
        </Fine>
      </>
    );
  if (id === "posts")
    return (
      <>
        <Num
          kind="sniper"
          name="postThickness"
          value={config.postThickness}
          onSet={set}
          label={tr("Толщина")}
        />
        <Num
          kind="sniper"
          name="postStart"
          value={config.postStart}
          onSet={set}
          label={tr("Начало от центра")}
        />
        <Hint>
          {tr("Зависит от перекрестия: убрали его — края и деления пропадают.")}
        </Hint>
        <Fine count={1}>
          <Hint>
            {tr(
              "Как у дуплекса: толстые столбики у краёв ведут взгляд к центру.",
            )}
          </Hint>
        </Fine>
      </>
    );
  if (id === "divisions")
    return (
      <>
        <Num
          kind="sniper"
          name="divisions"
          value={config.divisions}
          onSet={set}
          label={tr("Количество")}
          min={1}
        />
        <Num
          kind="sniper"
          name="tickSize"
          value={config.tickSize}
          onSet={set}
          label={tr("Размер")}
        />
        <Pick
          label={tr("Вид")}
          aria={tr("Вид делений")}
          value={config.tickStyle}
          onChange={(value) => set("tickStyle", value)}
          options={TICK_STYLES.map((item) => ({
            value: item.id,
            label: tr(item.label),
          }))}
        />
      </>
    );
  if (id === "dot")
    return (
      <Num
        kind="sniper"
        name="dotSize"
        value={config.dotSize}
        onSet={set}
        label={tr("Размер")}
        min={0.5}
      />
    );
  if (id === "ring")
    return <RingBody kind="sniper" config={config} set={set} />;
  if (id === "chevron")
    return (
      <>
        <Num
          kind="sniper"
          name="chevronWidth"
          value={config.chevronWidth}
          onSet={set}
          label={tr("Ширина")}
        />
        <Num
          kind="sniper"
          name="chevronHeight"
          value={config.chevronHeight}
          onSet={set}
          label={tr("Высота")}
        />
        <Fine count={2}>
          <Num
            kind="sniper"
            name="chevronThickness"
            value={config.chevronThickness}
            onSet={set}
            label={tr("Толщина")}
          />
          <Hint>{tr("Галочка под центром, как у ACOG и ПСО.")}</Hint>
        </Fine>
      </>
    );
  if (id === "holdover")
    return (
      <>
        <Num
          kind="sniper"
          name="holdoverCount"
          value={config.holdoverCount}
          onSet={set}
          label={tr("Отметок")}
        />
        <Num
          kind="sniper"
          name="holdoverSpacing"
          value={config.holdoverSpacing}
          onSet={set}
          label={tr("Шаг")}
        />
        <Num
          kind="sniper"
          name="holdoverWidth"
          value={config.holdoverWidth}
          onSet={set}
          label={tr("Ширина")}
        />
        <Pick
          label={tr("Вид")}
          aria={tr("Вид отметок шкалы")}
          value={config.holdoverShape}
          onChange={(value) => set("holdoverShape", value)}
          options={HOLDOVER_SHAPES.map((item) => ({
            value: item.id,
            label: tr(item.label),
          }))}
        />
        <Fine count={2}>
          <Num
            kind="sniper"
            name="holdoverGrowth"
            value={config.holdoverGrowth}
            onSet={set}
            label={tr("Прирост ширины")}
          />
          <Hint>
            {tr("Отметки под центром — куда целиться на дальней дистанции.")}
          </Hint>
        </Fine>
      </>
    );
  if (id === "outline")
    return (
      <>
        <Colour
          label={tr("Цвет обводки")}
          value={config.glowColor}
          swatches={OUTLINE_SWATCHES}
          onChange={(value) => set("glowColor", value)}
        />
        <Num
          kind="sniper"
          name="glowWidth"
          value={config.glowWidth}
          onSet={set}
          label={tr("Толщина")}
          min={0.5}
        />
        <Fine count={1}>
          <Num
            kind="sniper"
            name="glowOpacity"
            value={config.glowOpacity}
            onSet={set}
            label={tr("Непрозрачность")}
          />
        </Fine>
      </>
    );
  if (id === "colour")
    return (
      <>
        <Colour
          label={tr("Цвет сетки")}
          value={config.reticle}
          onChange={(value) => set("reticle", value)}
          {...alphaOf("sniper", config.opacity, set)}
        />
        <Num kind="sniper" name="opacity" value={config.opacity} onSet={set} />
        <Pair
          label={tr("Цвет центра")}
          value={config.centerColorEnabled}
          onChange={(on) => set("centerColorEnabled", on)}
          options={[
            [false, tr("Как в игре")],
            [true, tr("Свой цвет")],
          ]}
        />
        {config.centerColorEnabled ? (
          <Colour
            label={tr("Цвет")}
            value={config.centerColor}
            onChange={(value) => set("centerColor", value)}
            note={tr("Цвет центра — у точки, кольца и шевронов.")}
          />
        ) : null}
      </>
    );
  return null;
}
