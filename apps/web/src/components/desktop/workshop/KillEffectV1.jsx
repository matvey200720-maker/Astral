/*
 * Килл-эффект, вариант 1 «на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/gear/kill-effects/V1*.png`).
 *
 * Вместо колонки инструментов («Вспышка», «Экран», «Камера», «Шаблоны» и вкладок внутри) — список. Сверху «Всё сразу»: 14 готовых
 * эффектов плитками (их кадр пика — тем же проходом, что большой кадр) и первой плиткой «+ Свой из игры», один цвет, интенсивность и
 * длительность. Ниже по отдельности: «Знак на килле» (свой: «⋯ → Удалить» — снова крестик игры), «Вспышка», «Рамка по краям», «Кадр»,
 * «Градиент по экрану», «Даль», «Оптика», «Плёнка» (штатные: «⋯ → Скрыть», где их можно выключить). Строка раскрывается на месте: цвет
 * и главная ручка сразу, остальное — в «Тонкой настройке». «+ Эффект экрана» включает выключенный канал и раскрывает его строку.
 *
 * Правка та же, что у прежних панелей (`KillEffectCustomizer.jsx`, `KillMarkerSection.jsx`): проект, история и знак — у редактора.
 *
 * Альфа 155 (замечания к альфе 154): каналы экрана, тон игры и крестик поверх знака показываются и прячутся глазом у заголовка части
 * (`V1Part`, п. 3); свой файл знака — по эталону «Лого» (п. 5): «+ Своя картинка» первой, потом «Как в игре» (крестик игры),
 * сразу за ним загруженная картинка с её именем, дальше готовые знаки; новая картинка заменяет прежнюю, корзинка возвращает
 * крестик игры. Выбора стволов у килла нет — п. 13 его не касается.
 */
import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CircleHalf,
  Clock,
  CloudFog,
  Crosshair,
  FilmStrip,
  ImageSquare,
  Lightning,
  Plus,
  Rows,
  Skull,
  Smiley,
  Sparkle,
  Square,
  TextT,
} from "../../ui/icons.jsx";
import {
  KILL_DURATION_RANGE,
  KILL_EFFECT_CHANNEL_MAP,
  KILL_EFFECT_TEMPLATES,
  KILL_MARKER_EMOJI,
  KILL_MARKER_ENTERS,
  KILL_MARKER_EXITS,
  KILL_MARKER_ICONS,
  KILL_MARKER_LIMITS,
  KILL_MARKER_PRESETS,
  applyKillMarkerPreset,
  createKillMarker,
  instantiateKillEffectTemplate,
  killEffectOverridesTone,
  parseKillEffectProject,
} from "@modovik/kill-effects";
import Button from "../../ui/Button.jsx";
import ColorField from "../../ui/ColorField.jsx";
import FilterChips from "../../ui/FilterChips.jsx";
import SegmentedControl from "../../ui/SegmentedControl.jsx";
import Select from "../../ui/Select.jsx";
import Slider from "../../ui/Slider.jsx";
import TextField from "../../ui/TextField.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Gallery,
  V1Layers,
  V1ResetBar,
  V1Part,
  V1Row,
} from "../../ui/v1/index.js";
import {
  FLASH_SWATCHES,
  SWATCHES_BY_CHANNEL,
  detailSections,
  durationPresets,
  fieldFormat,
  fieldLabel,
  formatMs,
} from "./KillEffectCustomizer.jsx";
import {
  MARKER_SWATCHES,
  OUTLINE_SWATCHES,
  RHYTHM_MOTIONS,
  amountLabel,
  directions,
  iconSource,
  milliseconds,
  percent,
  points,
  shift,
  turns,
} from "./KillMarkerSection.jsx";
import KillEffectThumb from "./KillEffectThumb.jsx";
import { KILL_MARKER_FILE_TYPES } from "./kill-marker-frames.js";
import { describeKillEffectFor, killCopyFor } from "./kill-lang.js";
import { count, trKey } from "./gun/gun-copy.js";
import { tr, useTr, useUiLanguage } from "../../../locales/ui.js";
import "./fx-v1.css";

/* Ванильный килл — «Вернуть как было» у штатных строк и запас «Показать» у рамки. */
const VANILLA = instantiateKillEffectTemplate("vanilla");
const VIGNETTE_SHOWN = 60;
const CLOSED_ROW = <></>;

/* Ключи знака, правка которых — уже не готовое движение (как у `KillMarkerSection`). */
const MOTION_KEYS = Object.freeze([
  "enter",
  "motion",
  "exit",
  "duration",
  "spinTurns",
  "spinDirection",
  "motionAmount",
  "motionSpeed",
]);

/* Строки экрана: раздел прежней панели — строка списка, у каждой свой значок. */
const SECTION_ICON = Object.freeze({
  screen: <CircleHalf aria-hidden="true" />,
  gradient: <Rows aria-hidden="true" />,
  distance: <CloudFog aria-hidden="true" />,
  optics: <Camera aria-hidden="true" />,
  film: <FilmStrip aria-hidden="true" />,
});

const KIND_LABEL = Object.freeze({
  icon: "Значок",
  emoji: "Эмодзи",
  text: "Надпись",
  image: "Файл",
});

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const vanillaOf = (ids) =>
  Object.fromEntries(ids.map((id) => [id, VANILLA.channels[id]]));

function useColourReveal(asked) {
  const ref = useRef(null);
  useEffect(() => {
    if (asked) ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [asked]);
  return ref;
}

/* Поле канала: цвет — общим полем с быстрыми цветами, число — ползунком (как `ChannelFields` прежней панели). */
function Field({ channel, item, value, onField }) {
  useTr();
  return item.kind === "color" ? (
    <ColorField
      label={fieldLabel(channel, item)}
      value={value[item.key]}
      swatches={SWATCHES_BY_CHANNEL[channel.id] || []}
      onChange={(next) => onField(item.key, next)}
      ariaLabel={`${tr(channel.label)}: ${tr(item.label)}`}
    />
  ) : (
    <Slider
      label={fieldLabel(channel, item)}
      hint={item.hint ? tr(item.hint) : item.hint}
      value={value[item.key]}
      min={item.min}
      max={item.max}
      step={item.step}
      unit={item.unit ? tr(item.unit) : item.unit}
      format={fieldFormat(item)}
      onChange={(next) => onField(item.key, next)}
    />
  );
}

/* Главное у канала — цвета и первая ручка; остальные ручки уходят в «Тонкую настройку». */
function splitFields(channel) {
  const numbers = channel.fields.filter((item) => item.kind !== "color");
  return {
    main: [
      ...channel.fields.filter((item) => item.kind === "color"),
      ...numbers.slice(0, 1),
    ],
    fine: numbers.slice(1),
  };
}

/* Строка раздела экрана: необязательный канал — частью с глазом у имени (п. 3), цвет и главная ручка сразу, остальное — в «Тонкой настройке». */
function ChannelsBody({
  ids,
  project,
  colourAsked,
  onChannelField,
  onToggleChannel,
  extraFine = null,
  extraCount = 0,
}) {
  useTr();
  const colourRef = useColourReveal(colourAsked);
  const single = ids.length === 1;
  const fine = [];
  const main = ids.map((id) => {
    const channel = KILL_EFFECT_CHANNEL_MAP[id];
    const value = project.channels[id];
    const on = !channel.optional || value.enabled;
    const parts = splitFields(channel);
    const onField = (key, next) => onChannelField(id, key, next);
    if (on && parts.fine.length)
      fine.push(
        <div className="kill-channel" key={id}>
          {single ? null : (
            <div className="kill-channel-head">
              <b>{tr(channel.label)}</b>
            </div>
          )}
          {parts.fine.map((item) => (
            <Field
              key={item.key}
              channel={channel}
              item={item}
              value={value}
              onField={onField}
            />
          ))}
        </div>,
      );
    const fields = on
      ? parts.main.map((item) => (
          <Field
            key={item.key}
            channel={channel}
            item={item}
            value={value}
            onField={onField}
          />
        ))
      : null;
    if (channel.optional)
      return (
        <V1Part
          key={id}
          className="kill-channel"
          title={tr(channel.label)}
          visible={on}
          onVisibleChange={(next) => onToggleChannel(id, next)}
        >
          {fields}
        </V1Part>
      );
    if (!single)
      return (
        <V1Part key={id} className="kill-channel" title={tr(channel.label)}>
          {fields}
        </V1Part>
      );
    return (
      <div className="kill-channel" key={id}>
        {fields}
      </div>
    );
  });
  const fineCount =
    ids.reduce((sum, id) => {
      const channel = KILL_EFFECT_CHANNEL_MAP[id];
      const on = !channel.optional || project.channels[id].enabled;
      return sum + (on ? splitFields(channel).fine.length : 0);
    }, 0) + extraCount;
  return (
    <>
      <div ref={colourRef} className="fx-v1-colour">
        {main}
      </div>
      {fineCount ? (
        <V1Fine count={fineCount}>
          {fine}
          {extraFine}
        </V1Fine>
      ) : null}
    </>
  );
}

/* «Тон игры на время килла» — в «Тонкой настройке» строки «Кадр»: глаз у заголовка, а не выключатель (п. 3); что он делает — в «?». */
function ToneField({ project, onTone }) {
  useTr();
  const on = killEffectOverridesTone(project);
  return (
    <V1Part
      className="kill-channel"
      title={tr("Тон игры на время килла")}
      help={
        on
          ? tr(
              "Вспышка на миг ставит плёночный тон игры. Со своим таймциклом или редуксом кадр прыгнет по яркости — тогда выключите.",
            )
          : tr(
              "Вспышка ложится поверх тона вашего таймцикла: цвет есть, скачка яркости нет.",
            )
      }
      visible={on}
      onVisibleChange={onTone}
    />
  );
}

/* «Вспышка»: длительность плитками, цвет и сила; точная длительность и интенсивность — в «Тонкой настройке». */
function FlashBody({ project, colourAsked, onProjectField, onChannelField }) {
  useTr();
  const colourRef = useColourReveal(colourAsked);
  const tint = project.channels.tint;
  const presets = durationPresets();
  return (
    <>
      <V1Gallery
        label={tr("Готовая длительность")}
        items={presets.map((preset) => ({
          id: preset.id,
          label: preset.label,
          title: formatMs(preset.value),
          badge: formatMs(preset.value),
          icon: <Clock aria-hidden="true" />,
        }))}
        value={
          presets.find((preset) => preset.value === project.duration)?.id ||
          null
        }
        onChange={(id) =>
          onProjectField(
            "duration",
            presets.find((preset) => preset.id === id).value,
          )
        }
      />
      <div ref={colourRef} className="fx-v1-colour">
        <ColorField
          label={tr("Цвет")}
          value={tint.color}
          swatches={FLASH_SWATCHES}
          onChange={(next) => onChannelField("tint", "color", next)}
          ariaLabel={tr("Оттенок килла: Цвет")}
        />
        <Slider
          label={tr("Сила")}
          value={tint.amount}
          min={0}
          max={200}
          step={1}
          unit=" %"
          onChange={(next) => onChannelField("tint", "amount", next)}
        />
      </div>
      <V1Fine count={2}>
        <Slider
          label={tr("Длительность")}
          value={project.duration}
          min={KILL_DURATION_RANGE.min}
          max={KILL_DURATION_RANGE.max}
          step={10}
          unit={tr(" мс")}
          onChange={(value) => onProjectField("duration", value)}
        />
        <Slider
          label={tr("Интенсивность")}
          hint={tr("Все каналы разом; 0 % — без эффекта")}
          value={project.intensity}
          min={0}
          max={200}
          step={5}
          unit=" %"
          onChange={(value) => onProjectField("intensity", value)}
        />
      </V1Fine>
    </>
  );
}

/* Плитка «Как в игре» — без своего знака: крестик игры. */
const GAME_TILE = "game";
/* Своя картинка знака — плиткой после готовых (п. 5). */
const OWN_TILE = "image";

/* Плитка знака: «Как в игре» первой, значок — та же картинка, что уедет в игру; эмодзи и надпись — сами знаки. */
function markerTiles(source) {
  const colour =
    source.kind === "icon" || source.kind === "text"
      ? source.colour
      : "#ffffff";
  return [
    {
      id: GAME_TILE,
      kind: GAME_TILE,
      label: tr("Как в игре"),
      title: `${tr("Как в игре")}: ${tr("крестик игры")}`,
      icon: <Crosshair aria-hidden="true" />,
    },
    ...KILL_MARKER_ICONS.map((item) => ({
      id: `icon:${item.id}`,
      kind: "icon",
      label: tr(item.label),
      image: iconSource(item.id, colour),
      icon: <Skull aria-hidden="true" />,
    })),
    ...KILL_MARKER_EMOJI.map((item) => ({
      id: `emoji:${item.emoji}`,
      kind: "emoji",
      label: tr(item.label),
      image: <span className="kill-marker-glyph">{item.emoji}</span>,
      icon: <Smiley aria-hidden="true" />,
    })),
    {
      id: "text",
      kind: "text",
      label: tr("Надпись"),
      title: tr("До 12 знаков: -1, EZ, GG, свой ник"),
      image:
        source.kind === "text" && source.text ? (
          <span className="kill-marker-glyph" style={{ color: source.colour }}>
            {source.text}
          </span>
        ) : null,
      icon: <TextT aria-hidden="true" />,
    },
  ];
}

const markerTileId = (source) =>
  source.kind === "icon"
    ? `icon:${source.icon}`
    : source.kind === "emoji"
      ? `emoji:${source.emoji}`
      : source.kind === "text"
        ? "text"
        : source.kind === "image"
          ? OWN_TILE
          : null;

/*
 * «Знак на килле»: знак плитками (первая — «+ Своя картинка», за ней «Как в игре»), движение плитками, цвет; появление, уход,
 * темп, размер, место — в «Тонкой настройке». `ownImage` — своя картинка (`{ source, image }`): плиткой сразу за «Как в игре»,
 * пока её не убрали.
 */
function MarkerBody({
  marker,
  colourAsked,
  missing,
  busy,
  hidden,
  ownImage,
  onMarker,
  onPickFile,
  onForgetImage,
}) {
  useTr();
  const copy = killCopyFor(useUiLanguage());
  const colourRef = useColourReveal(colourAsked);
  const source = marker.source;
  /* Сначала все знаки разом: значки, эмодзи и надпись; фильтр сужает. */
  const [filter, setFilter] = useState("all");
  const change = (patch) =>
    onMarker(
      createKillMarker({
        ...marker,
        ...patch,
        ...(patch.preset === undefined &&
        MOTION_KEYS.some((key) => key in patch)
          ? { preset: null }
          : {}),
      }),
    );
  const tiles = markerTiles(source);
  /* «Как в игре» — при любом фильтре: к нему возвращает корзинка своей картинки. */
  const shown =
    filter === "all"
      ? tiles
      : tiles.filter((item) => item.kind === filter || item.kind === GAME_TILE);
  const pickTile = (id) => {
    if (id === GAME_TILE) return change({ enabled: false });
    if (id === OWN_TILE)
      return ownImage
        ? change({ enabled: true, source: ownImage.source })
        : undefined;
    const [kind, value] = [id.split(":")[0], id.slice(id.indexOf(":") + 1)];
    const colour =
      source.kind === "icon" || source.kind === "text"
        ? source.colour
        : "#ffffff";
    if (kind === "icon")
      change({ enabled: true, source: { kind: "icon", icon: value, colour } });
    else if (kind === "emoji")
      change({ enabled: true, source: { kind: "emoji", emoji: value } });
    else
      change({
        enabled: true,
        source:
          source.kind === "text"
            ? source
            : { kind: "text", text: "-1", colour, outline: "#000000" },
      });
  };
  const fineCount =
    6 +
    (marker.motion === "spin" ? 2 : 0) +
    (amountLabel(marker.motion) ? 1 : 0) +
    (RHYTHM_MOTIONS.has(marker.motion) ? 1 : 0) +
    (source.kind === "text" ? 1 : 0) +
    (source.kind === "image" && source.animated ? 2 : 0);
  return (
    <>
      <FilterChips
        className="fx-v1-chips"
        label={tr("Что показать")}
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: tr("Все") },
          { value: "icon", label: tr("Значок") },
          { value: "emoji", label: tr("Эмодзи") },
          { value: "text", label: tr("Надпись") },
        ]}
      />
      <V1Gallery
        label={tr("Знак")}
        note={count(tiles.length - 1, trKey("знак|знака|знаков"))}
        /* Загрузка сама включает знак со своей картинкой; картинка одна — новая заменяет прежнюю. */
        upload={{
          label: busy ? tr("Читаем…") : tr("Своя картинка"),
          title: tr("PNG или GIF с прозрачным фоном, WebP, JPG. До 32 кадров"),
          accept: KILL_MARKER_FILE_TYPES.join(","),
          multiple: false,
          disabled: busy,
          onFiles: (files) => onPickFile(files[0]),
        }}
        items={shown}
        mine={
          ownImage
            ? [
                {
                  id: OWN_TILE,
                  label: ownImage.source.name || tr("Своя картинка"),
                  title: ownImage.source.animated
                    ? copy.gifHint(ownImage.source.frames)
                    : tr("Картинка уедет в игру как есть, со своими цветами"),
                  image: ownImage.image,
                  icon: <ImageSquare aria-hidden="true" />,
                },
              ]
            : []
        }
        /* Корзинка забывает свою картинку; была выбрана — галерея ставит «Как в игре» (крестик игры). */
        onRemove={onForgetImage}
        stockId={GAME_TILE}
        value={marker.enabled ? markerTileId(source) : GAME_TILE}
        onChange={pickTile}
      />
      {marker.enabled && source.kind === "emoji" ? (
        <TextField
          label={tr("Своё эмодзи")}
          value={source.emoji}
          maxLength={16}
          hint={tr("Вставь любое или открой набор клавишами Win + .")}
          onChange={(value) =>
            change({ source: { kind: "emoji", emoji: value } })
          }
        />
      ) : null}
      {marker.enabled && source.kind === "text" ? (
        <TextField
          label={tr("Надпись")}
          value={source.text}
          maxLength={12}
          hint={tr("До 12 знаков: -1, EZ, GG, свой ник")}
          onChange={(value) => change({ source: { ...source, text: value } })}
        />
      ) : null}
      {marker.enabled && source.kind === "image" && missing ? (
        <p className="fx-stamp-warning" role="note">
          {source.asset
            ? tr(
                "Картинки этой работы нет на этом компьютере — выбери её заново.",
              )
            : tr("Картинки пока нет — до неё знак в игру не уедет.")}
        </p>
      ) : null}
      {marker.enabled && (source.kind === "icon" || source.kind === "text") ? (
        <div ref={colourRef} className="fx-v1-colour">
          <ColorField
            label={tr("Цвет")}
            value={source.colour}
            swatches={MARKER_SWATCHES}
            onChange={(colour) => change({ source: { ...source, colour } })}
            ariaLabel={
              source.kind === "text"
                ? tr("Надпись знака: цвет")
                : tr("Значок знака: цвет")
            }
          />
        </div>
      ) : null}
      {marker.enabled ? (
        <>
          <V1Gallery
            label={tr("Движение")}
            note={count(
              KILL_MARKER_PRESETS.length,
              trKey("движение|движения|движений"),
            )}
            items={KILL_MARKER_PRESETS.map((preset) => ({
              id: preset.id,
              label: tr(preset.label),
              title: tr(preset.description),
              icon: <Sparkle aria-hidden="true" />,
            }))}
            value={marker.preset}
            onChange={(id) => onMarker(applyKillMarkerPreset(marker, id))}
          />
          <V1Fine count={fineCount}>
            {marker.motion === "spin" ? (
              <>
                <Slider
                  label={tr("Скорость вращения")}
                  value={marker.spinTurns}
                  min={KILL_MARKER_LIMITS.spinTurns.min}
                  max={KILL_MARKER_LIMITS.spinTurns.max}
                  step={KILL_MARKER_LIMITS.spinTurns.step}
                  format={turns}
                  onChange={(spinTurns) => change({ spinTurns })}
                />
                <SegmentedControl
                  options={directions()}
                  value={marker.spinDirection}
                  label={tr("Куда крутится")}
                  size="sm"
                  onChange={(spinDirection) => change({ spinDirection })}
                />
              </>
            ) : null}
            {amountLabel(marker.motion) ? (
              <Slider
                label={amountLabel(marker.motion)}
                value={marker.motionAmount}
                min={KILL_MARKER_LIMITS.motionAmount.min}
                max={KILL_MARKER_LIMITS.motionAmount.max}
                step={KILL_MARKER_LIMITS.motionAmount.step}
                format={percent}
                onChange={(motionAmount) => change({ motionAmount })}
              />
            ) : null}
            {RHYTHM_MOTIONS.has(marker.motion) ? (
              <Slider
                label={tr("Темп")}
                value={marker.motionSpeed}
                min={KILL_MARKER_LIMITS.motionSpeed.min}
                max={KILL_MARKER_LIMITS.motionSpeed.max}
                step={KILL_MARKER_LIMITS.motionSpeed.step}
                format={percent}
                onChange={(motionSpeed) => change({ motionSpeed })}
              />
            ) : null}
            <Select
              label={tr("Появление")}
              value={marker.enter}
              options={KILL_MARKER_ENTERS.map((item) => [
                item.id,
                tr(item.label),
              ])}
              onChange={(enter) => change({ enter })}
            />
            <Select
              label={tr("Уход")}
              value={marker.exit}
              options={KILL_MARKER_EXITS.map((item) => [
                item.id,
                tr(item.label),
              ])}
              onChange={(exit) => change({ exit })}
            />
            <Slider
              label={tr("Длительность")}
              value={marker.duration}
              min={KILL_MARKER_LIMITS.duration.min}
              max={KILL_MARKER_LIMITS.duration.max}
              step={KILL_MARKER_LIMITS.duration.step}
              format={milliseconds}
              onChange={(duration) => change({ duration })}
            />
            <Slider
              label={tr("Размер")}
              hint={tr("Точки прицела; в скобках — пиксели на экране 1080p")}
              value={marker.size}
              min={KILL_MARKER_LIMITS.size.min}
              max={KILL_MARKER_LIMITS.size.max}
              step={KILL_MARKER_LIMITS.size.step}
              format={points}
              onChange={(size) => change({ size })}
            />
            <Slider
              label={tr("Выше или ниже прицела")}
              value={-marker.offsetY}
              min={-KILL_MARKER_LIMITS.offsetY.max}
              max={-KILL_MARKER_LIMITS.offsetY.min}
              step={KILL_MARKER_LIMITS.offsetY.step}
              format={shift}
              onChange={(value) => change({ offsetY: -value })}
            />
            <Slider
              label={tr("Левее или правее")}
              value={marker.offsetX}
              min={KILL_MARKER_LIMITS.offsetX.min}
              max={KILL_MARKER_LIMITS.offsetX.max}
              step={KILL_MARKER_LIMITS.offsetX.step}
              format={shift}
              onChange={(offsetX) => change({ offsetX })}
            />
            <Slider
              label={tr("Непрозрачность")}
              value={marker.opacity}
              min={KILL_MARKER_LIMITS.opacity.min}
              max={KILL_MARKER_LIMITS.opacity.max}
              step={KILL_MARKER_LIMITS.opacity.step}
              format={percent}
              onChange={(opacity) => change({ opacity })}
            />
            <V1Part
              title={tr("Крестик игры поверх знака")}
              visible={marker.keepCross === true}
              onVisibleChange={(keepCross) => change({ keepCross })}
            />
            {source.kind === "text" ? (
              <ColorField
                label={tr("Обводка")}
                value={source.outline}
                swatches={OUTLINE_SWATCHES}
                onChange={(outline) =>
                  change({ source: { ...source, outline } })
                }
                ariaLabel={tr("Надпись знака: обводка")}
              />
            ) : null}
            {source.kind === "image" && source.animated ? (
              <>
                <Slider
                  label={tr("Скорость гифки")}
                  value={marker.playback}
                  min={KILL_MARKER_LIMITS.playback.min}
                  max={KILL_MARKER_LIMITS.playback.max}
                  step={KILL_MARKER_LIMITS.playback.step}
                  format={percent}
                  onChange={(playback) => change({ playback })}
                />
                {/* По кругу или один раз — настоящий выбор, а не «Да / Нет» (п. 3). */}
                <SegmentedControl
                  label={tr("Как играет гифка")}
                  size="sm"
                  value={marker.loop ? "loop" : "once"}
                  onChange={(value) => change({ loop: value === "loop" })}
                  options={[
                    { value: "loop", label: tr("По кругу") },
                    { value: "once", label: tr("Один раз") },
                  ]}
                />
              </>
            ) : null}
          </V1Fine>
          {hidden ? (
            <p className="fx-stamp-warning" role="note">
              {tr(
                "В прицеле Astral выключена «Отметка попадания» — на её месте пустой клип, и знак в игре не появится. Включи её в редакторе прицела.",
              )}
            </p>
          ) : null}
        </>
      ) : (
        <p className="fx-hint">
          {tr("Своя картинка вместо крестика над прицелом")}
        </p>
      )}
      <p className="fx-hint">
        {tr(
          "Знак виден вместе с прицелом — пока целишься; в снайперской оптике у игры свои отметки, и знака там не будет.",
        )}
      </p>
    </>
  );
}

/* «Всё сразу»: готовые эффекты (первая плитка — «+ Свой из игры»), один цвет, интенсивность и длительность. */
function AllKill({
  project,
  gameState,
  onTemplate,
  onOpenInstalled,
  onChannels,
  onProjectField,
}) {
  useTr();
  const copy = killCopyFor(useUiLanguage());
  const installed =
    gameState?.available && !gameState.cleared && gameState.project
      ? parseKillEffectProject(gameState.project)
      : null;
  return (
    <>
      <V1Gallery
        label={tr("Готовые эффекты")}
        note={count(
          KILL_EFFECT_TEMPLATES.length,
          trKey("эффект|эффекта|эффектов"),
        )}
        /* «Сейчас в игре» → «Открыть в редакторе» прежней панели: первая плитка; эффекта из игры нет — плитка гаснет и говорит почему. */
        own={{
          label: tr("Свой из игры"),
          disabled: !installed,
          title: installed
            ? `${tr("Сейчас в игре")}: ${describeKillEffectFor(copy, installed)}`
            : gameState?.cleared
              ? tr("В вашей GTA V килл-эффект отключён: модификатор пуст")
              : gameState?.reason ||
                tr(
                  "GTA V не подключена — правки применятся к файлу игры при установке",
                ),
          onClick: onOpenInstalled,
        }}
        items={KILL_EFFECT_TEMPLATES.map((template) => ({
          id: template.id,
          label: tr(template.label),
          title: `${tr(template.description)} · ${formatMs(template.project.duration)}`,
          image: <KillEffectThumb project={template.project} />,
          icon: <Lightning aria-hidden="true" />,
        }))}
        value={project.template}
        onChange={onTemplate}
      />
      <p className="fx-hint">
        {tr("Готовый эффект меняет вспышку целиком — знак на килле остаётся")}
      </p>
      <ColorField
        label={tr("Один цвет на всё")}
        value={project.channels.tint.color}
        swatches={FLASH_SWATCHES}
        onChange={(color) =>
          onChannels({ tint: { color }, vignette: { color } })
        }
        ariaLabel={tr("Один цвет на всё")}
      />
      <Slider
        label={tr("Интенсивность")}
        hint={tr("Все каналы разом; 0 % — без эффекта")}
        value={project.intensity}
        min={0}
        max={200}
        step={5}
        unit=" %"
        onChange={(value) => onProjectField("intensity", value)}
      />
      <Slider
        label={tr("Длительность")}
        value={project.duration}
        min={KILL_DURATION_RANGE.min}
        max={KILL_DURATION_RANGE.max}
        step={10}
        unit={tr(" мс")}
        onChange={(value) => onProjectField("duration", value)}
      />
    </>
  );
}

/* Каналы, которые «+ Эффект экрана» может включить: выключенные необязательные. */
const OPTIONAL_CHANNELS = Object.values(KILL_EFFECT_CHANNEL_MAP).filter(
  (channel) => channel.optional,
);

/**
 * Список килл-эффекта V1. Проект, история, знак и установка — у `KillEffectCustomizer`; здесь только раскладка и вызовы тех же правок.
 */
export default function KillEffectV1({
  project,
  gameState = null,
  markerMissing = false,
  markerBusy = false,
  onProjectField,
  onChannelField,
  onToggleChannel,
  onChannels,
  onTone,
  onMarker,
  onPickMarkerFile,
  onTemplate,
  onOpenInstalled,
  markerPreview = null,
  onResetAll,
}) {
  useTr();
  const [open, setOpen] = useState(null);
  /* Своя картинка знака помнится, пока её не убрали корзинкой, даже если выбран другой знак: к ней можно вернуться плиткой. */
  const [ownImage, setOwnImage] = useState(null);
  const imageKey =
    project.marker.enabled &&
    project.marker.source.kind === "image" &&
    project.marker.source.asset
      ? JSON.stringify(project.marker.source)
      : "";
  useEffect(() => {
    if (!imageKey) return;
    setOwnImage((current) => ({
      key: imageKey,
      source: JSON.parse(imageKey),
      image:
        markerPreview || (current?.key === imageKey ? current.image : null),
    }));
  }, [imageKey, markerPreview]);
  const [colourFor, setColourFor] = useState(null);
  const [adding, setAdding] = useState(false);
  /* «Показать» у рамки возвращает силу, что была до «Скрыть». */
  const vignetteBack = useRef(VIGNETTE_SHOWN);
  const marker = project.marker;
  const channels = project.channels;
  const sections = detailSections();
  const sectionOf = (channelId) =>
    sections.find((section) => section.channels.includes(channelId));

  const onOpenChange = (id) => {
    setColourFor(null);
    setOpen(id);
  };
  const colourMenu = (id) => () => {
    setOpen(id);
    setColourFor(id);
  };

  const flashIds = ["tint"];
  const flashChanged =
    !same(channels.tint, VANILLA.channels.tint) ||
    project.duration !== VANILLA.duration ||
    project.intensity !== VANILLA.intensity;
  const vignette = channels.vignette;
  const vignetteHidden = vignette.intensity === 0;
  const markerColour =
    marker.source.kind === "icon" || marker.source.kind === "text"
      ? marker.source.colour
      : null;
  const disabled = OPTIONAL_CHANNELS.filter(
    (channel) => !channels[channel.id].enabled,
  );
  const changedRows =
    (marker.enabled ? 1 : 0) +
    (flashChanged ? 1 : 0) +
    (same(vignette, VANILLA.channels.vignette) ? 0 : 1) +
    sections.filter(
      (section) =>
        !same(
          vanillaOf(section.channels),
          Object.fromEntries(section.channels.map((id) => [id, channels[id]])),
        ),
    ).length;

  return (
    <V1Layers
      title={tr("Килл-эффект")}
      count={count(changedRows, trKey("правка|правки|правок"))}
      open={open}
      onOpenChange={onOpenChange}
      footer={<V1ResetBar changed={changedRows} onResetAll={onResetAll} />}
    >
      <V1AllAtOnce
        summary={tr("Готовые эффекты, один цвет, интенсивность и длительность")}
        applied={Boolean(project.template) && project.template !== "vanilla"}
      >
        <AllKill
          project={project}
          gameState={gameState}
          onTemplate={onTemplate}
          onOpenInstalled={onOpenInstalled}
          onChannels={onChannels}
          onProjectField={onProjectField}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Row
        id="marker"
        title={tr("Знак на килле")}
        meta={
          marker.enabled
            ? [
                tr(KIND_LABEL[marker.source.kind]),
                tr(
                  KILL_MARKER_PRESETS.find(
                    (preset) => preset.id === marker.preset,
                  )?.label || "Своё движение",
                ),
                milliseconds(marker.duration),
              ].join(" · ")
            : tr("крестик игры")
        }
        thumb={
          marker.enabled && marker.source.kind === "icon" ? (
            iconSource(marker.source.icon, marker.source.colour)
          ) : marker.enabled && marker.source.kind === "emoji" ? (
            <span className="kill-marker-glyph">{marker.source.emoji}</span>
          ) : marker.enabled && marker.source.kind === "image" ? (
            <ImageSquare aria-hidden="true" />
          ) : marker.enabled && marker.source.kind === "text" ? (
            <TextT aria-hidden="true" />
          ) : (
            <Skull aria-hidden="true" />
          )
        }
        swatch={marker.enabled ? markerColour : null}
        changed={marker.enabled}
        menu={{
          onColor: marker.enabled && markerColour ? colourMenu("marker") : null,
          onReset: marker.enabled
            ? () => onMarker(createKillMarker({ enabled: true }))
            : null,
          onRemove: marker.enabled
            ? () => onMarker(createKillMarker({ ...marker, enabled: false }))
            : null,
        }}
      >
        {open === "marker" ? (
          <MarkerBody
            marker={marker}
            colourAsked={colourFor === "marker"}
            missing={markerMissing}
            busy={markerBusy}
            hidden={Boolean(gameState?.marker?.hidden)}
            ownImage={ownImage}
            onMarker={onMarker}
            onPickFile={onPickMarkerFile}
            onForgetImage={() => setOwnImage(null)}
          />
        ) : (
          CLOSED_ROW
        )}
      </V1Row>
      <V1Row
        id="flash"
        title={tr("Вспышка")}
        meta={[
          formatMs(project.duration),
          `${tint(channels)} %`,
          `${project.intensity} %`,
        ].join(" · ")}
        thumb={<KillEffectThumb project={project} />}
        swatch={channels.tint.color}
        changed={flashChanged}
        menu={{
          stock: true,
          onColor: colourMenu("flash"),
          onReset: flashChanged
            ? () => {
                onChannels(vanillaOf(flashIds));
                onProjectField("duration", VANILLA.duration);
                onProjectField("intensity", VANILLA.intensity);
              }
            : null,
        }}
      >
        {open === "flash" ? (
          <FlashBody
            project={project}
            colourAsked={colourFor === "flash"}
            onProjectField={onProjectField}
            onChannelField={onChannelField}
          />
        ) : (
          CLOSED_ROW
        )}
      </V1Row>
      <V1Row
        id="vignette"
        title={tr("Рамка по краям")}
        meta={`${vignette.intensity} %`}
        thumb={<Square aria-hidden="true" />}
        swatch={vignetteHidden ? null : vignette.color}
        changed={!same(vignette, VANILLA.channels.vignette)}
        state={vignetteHidden ? "hidden" : null}
        menu={{
          stock: true,
          onColor: colourMenu("vignette"),
          onReset: same(vignette, VANILLA.channels.vignette)
            ? null
            : () => onChannels(vanillaOf(["vignette"])),
          hidden: vignetteHidden,
          onHide: () => {
            vignetteBack.current = vignette.intensity || VIGNETTE_SHOWN;
            onChannels({ vignette: { intensity: 0 } });
          },
          onShow: () =>
            onChannels({
              vignette: { intensity: vignetteBack.current || VIGNETTE_SHOWN },
            }),
        }}
      >
        {open === "vignette" ? (
          <ChannelsBody
            ids={["vignette"]}
            project={project}
            colourAsked={colourFor === "vignette"}
            onChannelField={onChannelField}
            onToggleChannel={onToggleChannel}
          />
        ) : (
          CLOSED_ROW
        )}
      </V1Row>
      {sections.map((section) => {
        const ids = section.channels;
        const current = Object.fromEntries(ids.map((id) => [id, channels[id]]));
        const changed = !same(current, vanillaOf(ids));
        const hidable = ids.every((id) => KILL_EFFECT_CHANNEL_MAP[id].optional);
        const hidden = hidable && ids.every((id) => !channels[id].enabled);
        const coloured = ids.some((id) =>
          KILL_EFFECT_CHANNEL_MAP[id].fields.some(
            (item) => item.kind === "color",
          ),
        );
        const on = ids.filter(
          (id) => !KILL_EFFECT_CHANNEL_MAP[id].optional || channels[id].enabled,
        );
        const toneChanged =
          section.id === "screen" &&
          killEffectOverridesTone(project) !== killEffectOverridesTone(VANILLA);
        return (
          <V1Row
            key={section.id}
            id={section.id}
            title={section.title}
            meta={(hidden ? ids : on)
              .map((id) => tr(KILL_EFFECT_CHANNEL_MAP[id].label))
              .join(" · ")}
            thumb={SECTION_ICON[section.id]}
            swatch={
              section.id === "gradient" && !hidden
                ? channels.gradient.top
                : null
            }
            changed={changed || toneChanged}
            state={hidden ? "hidden" : null}
            menu={{
              stock: true,
              onColor: coloured && !hidden ? colourMenu(section.id) : null,
              onReset:
                changed || toneChanged
                  ? () => {
                      onChannels(vanillaOf(ids));
                      if (toneChanged) onTone(killEffectOverridesTone(VANILLA));
                    }
                  : null,
              hidden,
              onHide: hidable
                ? () =>
                    onChannels(
                      Object.fromEntries(
                        ids.map((id) => [id, { enabled: false }]),
                      ),
                    )
                : null,
              onShow: hidable
                ? () =>
                    onChannels(
                      Object.fromEntries(
                        ids.map((id) => [id, { enabled: true }]),
                      ),
                    )
                : null,
            }}
          >
            {open === section.id ? (
              <ChannelsBody
                ids={ids}
                project={project}
                colourAsked={colourFor === section.id}
                onChannelField={onChannelField}
                onToggleChannel={onToggleChannel}
                extraFine={
                  section.id === "screen" ? (
                    <ToneField project={project} onTone={onTone} />
                  ) : null
                }
                extraCount={section.id === "screen" ? 1 : 0}
              />
            ) : (
              CLOSED_ROW
            )}
          </V1Row>
        );
      })}
      <V1AddRow
        label={tr("Эффект экрана")}
        icon={<Plus aria-hidden="true" />}
        disabled={disabled.length === 0}
        onClick={() => setAdding((value) => !value)}
      />
      {adding && disabled.length ? (
        <div
          className="fx-v1-add"
          role="group"
          aria-label={tr("Эффект экрана")}
        >
          <div className="fx-v1-kinds">
            {disabled.map((channel) => (
              <Button
                key={channel.id}
                variant="secondary"
                size="sm"
                onClick={() => {
                  onToggleChannel(channel.id, true);
                  setAdding(false);
                  setColourFor(null);
                  setOpen(sectionOf(channel.id)?.id || null);
                }}
              >
                {tr(channel.label)}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </V1Layers>
  );
}

const tint = (channels) => channels.tint.amount;
