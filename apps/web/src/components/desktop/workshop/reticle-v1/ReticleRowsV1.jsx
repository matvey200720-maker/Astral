/*
 * Строки слоёв прицела в виде V1 (10.12.2026, только альфа): части (линии, точка, кольцо, уголки, шеврон; у оптики ещё края, деления,
 * шкала поправок), «Общее» (обводка, цвет, размер и поворот), галереи «Вид» и «Готовые». Общие для вкладок «Прицел» и «Оптика».
 *
 * Строка = слой (`reticle-layers.js`): «⋯» — цвет, вернуть как было, у частей «Удалить» (часть уходит в «Добавить»), у обводки «Скрыть».
 * Мини-рисунки плиток рисуются только у раскрытой строки: галерея — отдельный компонент внутри тела строки.
 */
import { useDeferredValue } from "react";
import {
  ORDINARY_PRESETS,
  ORDINARY_STYLES,
  SNIPER_PRESETS,
  SNIPER_STYLES,
  reticlePresetConfig,
  withReticleStyle,
} from "@modovik/reticle-contract";
import {
  ArrowUp,
  ArrowsOut,
  ArrowsOutCardinal,
  Circle,
  CirclesThree,
  Disc,
  Palette,
  Plus,
  Rows,
  Scan,
  Square,
  SquaresFour,
  Swatches,
} from "../../../ui/icons.jsx";
import { V1AddRow, V1Gallery, V1Row } from "../../../ui/v1/index.js";
import { tr, useTr, useUiLanguage } from "../../../../locales/ui.js";
import { lowerFor } from "../reticle-lang.js";
import { OrdinaryBody, SniperBody } from "./ReticleBodies.jsx";
import { PLATES, ReticleMini, compact } from "./ReticleV1Kit.jsx";
import {
  RETICLE_PARTS,
  reticleAddableParts,
  reticlePartAddPatch,
  reticlePartOn,
  reticlePartRemovePatch,
  reticleV1Changed,
  reticleV1Visible,
} from "./reticle-layers.js";

const px = () => tr(" px");

/** Имя, значок и вторая строка части. Строки — переводятся при отрисовке, не при загрузке модуля. */
function partInfo(kind, id, c) {
  if (kind === "sniper") {
    if (id === "lines")
      return {
        title: tr("Перекрестие"),
        icon: <Plus aria-hidden="true" />,
        meta: `${compact(c.horizontalLength)}% · ${compact(c.verticalLength)}%`,
      };
    if (id === "posts")
      return {
        title: tr("Толстые края"),
        icon: <ArrowsOutCardinal aria-hidden="true" />,
        meta: `${compact(c.postThickness)}${px()}`,
      };
    if (id === "divisions")
      return {
        title: tr("Деления"),
        icon: <CirclesThree aria-hidden="true" />,
        meta: `${compact(c.divisions)} · ${tr(c.tickStyle === "dot" ? "Точки" : "Риски")}`,
      };
    if (id === "dot")
      return {
        title: tr("Точка"),
        icon: <Disc aria-hidden="true" />,
        meta: `${compact(c.dotSize)}${px()}`,
      };
    if (id === "ring")
      return {
        title: tr("Кольцо"),
        icon: <Circle aria-hidden="true" />,
        meta: `${compact(c.circleSize)}${px()}`,
      };
    if (id === "chevron")
      return {
        title: tr("Шеврон"),
        icon: <ArrowUp aria-hidden="true" />,
        meta: `${compact(c.chevronWidth)} × ${compact(c.chevronHeight)}${px()}`,
      };
    return {
      title: tr("Шкала поправок"),
      icon: <Rows aria-hidden="true" />,
      meta: `${compact(c.holdoverCount)} · ${compact(c.holdoverSpacing)}${px()}`,
    };
  }
  if (id === "lines")
    return {
      title: tr("Линии"),
      icon: <Plus aria-hidden="true" />,
      meta: `${compact(c.length)} · ${compact(c.thickness)}${px()}`,
    };
  if (id === "dot")
    return {
      title: tr("Точка"),
      icon: <Disc aria-hidden="true" />,
      meta: `${compact(c.dotSize)}${px()}`,
    };
  if (id === "ring")
    return {
      title: tr("Кольцо"),
      icon: <Circle aria-hidden="true" />,
      meta: `${compact(c.circleSize)}${px()} · ${c.ringSegments > 1 ? c.ringSegments : tr("Целое")}`,
    };
  if (id === "brackets")
    return {
      title: tr("Уголки"),
      icon: <Scan aria-hidden="true" />,
      meta: `${compact(c.bracketSize)}${px()}`,
    };
  return {
    title: tr("Шеврон"),
    icon: <ArrowUp aria-hidden="true" />,
    meta: `${compact(c.chevronWidth)} × ${compact(c.chevronHeight)}${px()}`,
  };
}

/**
 * Часть прицела — строка списка. `s` — всё, что даёт вкладка: `kind`, `config`, `state`, `set`, `patch`, `resetLayer`, `setOpen`.
 */
function PartRow({ id, s }) {
  useTr();
  const language = useUiLanguage();
  const { kind, config } = s;
  const info = partInfo(kind, id, config);
  const Body = kind === "sniper" ? SniperBody : OrdinaryBody;
  const swatch = kind === "sniper" ? config.reticle : config.color;
  return (
    <V1Row
      id={id}
      title={info.title}
      meta={info.meta}
      thumb={info.icon}
      swatch={swatch}
      changed={reticleV1Changed(kind, id, s.state)}
      menu={{
        onColor: () => s.setOpen("colour"),
        onReset: () =>
          s.resetLayer(id, `${tr("Вернуть как было")}: ${info.title}`),
        onRemove: () =>
          s.patch(
            reticlePartRemovePatch(kind, id),
            `${tr("Убрано")}: ${lowerFor(language, info.title)}`,
            id,
          ),
      }}
    >
      <Body id={id} config={config} set={s.set} patch={s.patch} />
    </V1Row>
  );
}

/** Части в прицеле — строки; те, которых нет, — «+ Добавить: …» под ними. */
export function PartRows({ s }) {
  useTr();
  const language = useUiLanguage();
  const { kind, config } = s;
  const addable = reticleAddableParts(kind, config);
  return (
    <>
      {RETICLE_PARTS[kind]
        .filter(
          (id) =>
            reticleV1Visible(kind, id, { config }) &&
            reticlePartOn(kind, id, config),
        )
        .map((id) => (
          <PartRow key={id} id={id} s={s} />
        ))}
      {addable.map((id) => {
        const info = partInfo(kind, id, config);
        return (
          <V1AddRow
            key={id}
            label={`${tr("Добавить")}: ${info.title}`}
            onClick={() => {
              s.patch(
                reticlePartAddPatch(kind, id, config),
                `${tr("Добавлено")}: ${lowerFor(language, info.title)}`,
                id,
              );
              s.setOpen(id);
            }}
          />
        );
      })}
    </>
  );
}

/* ------------------------------ Общее ------------------------------ */

/** Строка «Обводка»: у обычного — флаг и толщина, у оптики — только толщина (ноль — обводки нет). Скрыть и показать — как у штатных вещей. */
export function OutlineRow({ s }) {
  useTr();
  const { kind, config } = s;
  const sniper = kind === "sniper";
  const width = sniper ? config.glowWidth : config.outlineWidth;
  const colour = sniper ? config.glowColor : config.outlineColor;
  const on = sniper ? width > 0 : config.outlineEnabled && width > 0;
  return (
    <V1Row
      id="outline"
      title={tr("Обводка")}
      meta={`${compact(width)}${px()} · ${colour}`}
      thumb={<Square aria-hidden="true" />}
      swatch={on ? colour : null}
      state={on ? null : "hidden"}
      changed={reticleV1Changed(kind, "outline", s.state)}
      menu={{
        onColor: () => s.setOpen("outline"),
        onReset: () =>
          s.resetLayer(
            "outline",
            `${tr("Вернуть как было")}: ${tr("Обводка")}`,
          ),
        stock: true,
        hidden: !on,
        onHide: () =>
          s.patch(
            sniper ? { glowWidth: 0 } : { outlineEnabled: false },
            `${tr("Убрано")}: ${tr("обводка")}`,
            "outline",
          ),
        onShow: () =>
          s.patch(
            sniper
              ? { glowWidth: 1 }
              : {
                  outlineEnabled: true,
                  ...(width > 0 ? {} : { outlineWidth: 1 }),
                },
            `${tr("Добавлено")}: ${tr("обводка")}`,
            "outline",
          ),
      }}
    >
      <PartBody id="outline" s={s} />
    </V1Row>
  );
}

function PartBody({ id, s }) {
  const Body = s.kind === "sniper" ? SniperBody : OrdinaryBody;
  return <Body id={id} config={s.config} set={s.set} patch={s.patch} />;
}

/** Строка «Цвет прицела» / «Цвет сетки». */
export function ColourRow({ s }) {
  useTr();
  const { kind, config } = s;
  const colour = kind === "sniper" ? config.reticle : config.color;
  return (
    <V1Row
      id="colour"
      title={kind === "sniper" ? tr("Цвет сетки") : tr("Цвет прицела")}
      meta={`${colour} · ${config.opacity}%`}
      thumb={<Palette aria-hidden="true" />}
      swatch={colour}
      changed={reticleV1Changed(kind, "colour", s.state)}
      menu={{
        onColor: () => s.setOpen("colour"),
        onReset: () =>
          s.resetLayer(
            "colour",
            `${tr("Вернуть как было")}: ${kind === "sniper" ? tr("Цвет сетки") : tr("Цвет прицела")}`,
          ),
      }}
    >
      <PartBody id="colour" s={s} />
    </V1Row>
  );
}

/** Строка «Размер и поворот» — только у обычного прицела. */
export function SizeRow({ s }) {
  useTr();
  const { kind, config } = s;
  return (
    <V1Row
      id="size"
      title={tr("Размер и поворот")}
      meta={`${config.scale}% · ${config.rotation}°`}
      thumb={<ArrowsOut aria-hidden="true" />}
      changed={reticleV1Changed(kind, "size", s.state)}
      menu={{
        onReset: () =>
          s.resetLayer(
            "size",
            `${tr("Вернуть как было")}: ${tr("Размер и поворот")}`,
          ),
      }}
    >
      <PartBody id="size" s={s} />
    </V1Row>
  );
}

/* ------------------------------ галереи ------------------------------ */

/** Плитки «Вид» (13 у обычного, 12 у оптики): цвета — из прицела человека, размеры ставит сам вид. Рисуется, только пока строка раскрыта. */
function StylesGallery({ s }) {
  useTr();
  const { kind } = s;
  const look = useDeferredValue(s.config);
  const styles = kind === "sniper" ? SNIPER_STYLES : ORDINARY_STYLES;
  return (
    <V1Gallery
      label={kind === "sniper" ? tr("Вид оптики") : tr("Вид прицела")}
      note={`${styles.length}`}
      size="lg"
      items={styles.map((item) => ({
        id: item.id,
        label: tr(item.label),
        title: tr(item.description),
        image: (
          <ReticleMini
            kind={kind}
            config={withReticleStyle(look, item)}
            plate={PLATES.style}
          />
        ),
      }))}
      value={s.styleId}
      onChange={(id) => s.applyStyle(styles.find((item) => item.id === id))}
    />
  );
}

/** Плитки «Готовые»: выбранной нет — готовый прицел отправная точка, а не состояние. */
function PresetsGallery({ s }) {
  useTr();
  const { kind } = s;
  const presets = kind === "sniper" ? SNIPER_PRESETS : ORDINARY_PRESETS;
  return (
    <V1Gallery
      label={kind === "sniper" ? tr("Готовая оптика") : tr("Готовые прицелы")}
      note={`${presets.length}`}
      size="lg"
      items={presets.map((item) => ({
        id: item.id,
        label: tr(item.label),
        title: tr(item.description),
        image: (
          <ReticleMini
            kind={kind}
            config={reticlePresetConfig(kind, item)}
            plate={PLATES[kind]}
            screen={kind === "sniper"}
            zoom={0.8}
          />
        ),
      }))}
      onChange={(id) => s.applyPreset(presets.find((item) => item.id === id))}
    />
  );
}

/** Строка «Вид прицела»: набор частей одним щелчком; вид узнаётся по частям, поэтому «правлено» у неё не бывает. */
export function StylesRow({ s }) {
  useTr();
  const { kind } = s;
  const styles = kind === "sniper" ? SNIPER_STYLES : ORDINARY_STYLES;
  const current = styles.find((item) => item.id === s.styleId);
  return (
    <V1Row
      id="styles"
      title={kind === "sniper" ? tr("Вид оптики") : tr("Вид прицела")}
      meta={current ? tr(current.label) : tr("Свой")}
      thumb={<SquaresFour aria-hidden="true" />}
    >
      <StylesGallery s={s} />
      <p className="ui-v1-field-note">
        {tr(
          "Вид выводится из включённых частей: выбрали — части встали, цвета остались.",
        )}
      </p>
    </V1Row>
  );
}

/** Строка «Готовые прицелы»: прицел целиком, дальше любую часть можно поправить. */
export function PresetsRow({ s }) {
  useTr();
  const { kind } = s;
  const presets = kind === "sniper" ? SNIPER_PRESETS : ORDINARY_PRESETS;
  const title =
    kind === "sniper" ? tr("Готовая оптика") : tr("Готовые прицелы");
  return (
    <V1Row
      id="presets"
      title={title}
      meta={`${presets.length}`}
      thumb={<Swatches aria-hidden="true" />}
    >
      <PresetsGallery s={s} />
      <p className="ui-v1-field-note">
        {kind === "sniper"
          ? tr("Готовая оптика — отправная точка: дальше всё правится выше.")
          : tr("Готовый прицел — отправная точка: потом всё правится выше.")}
      </p>
    </V1Row>
  );
}
