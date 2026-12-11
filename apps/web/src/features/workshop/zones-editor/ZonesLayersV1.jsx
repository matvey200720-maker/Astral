/*
 * Зоны в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/zones/V1*.png`). Прежняя панель (`ZonesInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `ZonesStudio`.
 *
 * Слои: «Всё сразу» (один цвет на все зоны, готовый вид на все пять видов, прозрачность всех зон) и пять видов зон строками —
 * зелёные, запретные, бизвар, ВЗХ и порт. Открытая строка — вид в кадре: переключатель над кадром и щелчок по зоне раскрывают
 * свою строку. В строке — готовый вид картинками (только для этого вида), цвет с обликом, тонкая настройка: прозрачность,
 * ширина линии, высота стенки, неон, свечение вверх. Зелёных и запретных зон много — «Все зоны ×N / Выбранная зона»: у
 * выбранной свой цвет, поиск и районы (прежние разделы «Зон»), в кадре она обведена тонким контуром. У бизвара, ВЗХ и порта —
 * две линии обвода, у каждой свой цвет. «⋯» вида — «Вернуть как было» (облик мода этого вида) и «Скрыть» (зоны вида невидимы).
 * Шаблонов нет: готовые виды — плитками в строках. Состояние и правки — прежние (`onGroup`, `onZoneOwn`, `onZoneLook`).
 */

import { useEffect, useMemo, useState } from "react";
import { normalizeColourEffect } from "@modovik/climb-contract/recolor/colour-effects";
import {
  ZONES_INVENTORY,
  ZONES_LIMITS,
  ZONES_MOD_LOOKS,
  ZONES_NEON_GLOW,
  ZONES_PRESETS,
  ZONES_RISE_LIMITS,
  ZONE_KINDS,
  applyZonesPreset,
  matchingZonesPreset,
  placedZonesOfKind,
  zoneEffect,
  zoneKindHasRise,
  zoneKindHasWidth,
  zonesProjectIsHidden,
  zonesProjectSignature,
  zonesShapeChanged,
} from "@modovik/climb-contract/recolor/zones";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import ColourRow from "../../../components/ui/ColourRow.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  EyeSlash,
  Hexagon,
  Prohibit,
  ShieldCheck,
  Swatches,
} from "../../../components/ui/icons.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Fine,
  V1Gallery,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import EffectSegmentField from "../effect-segment-field.jsx";
import { paintSceneParts } from "../model-stage/mesh-painter.js";
import { loadSceneAsset } from "../model-stage/scene-asset.js";
import { tileCanvas, usePresetTiles } from "../preset-tiles.js";
import { ZonesPanes } from "./ZonesInspector.jsx";
import {
  ZONES_SWATCHES,
  ZONE_DISTRICTS_BY_KIND,
  findZoneItem,
  glowText,
  inDistrictsText,
  isWarKind,
  kindLabel,
  metresText,
  opacityOf,
  percentText,
  transparencyHint,
  transparencyOf,
  wallHeightText,
  zoneFrameLook,
  zoneItemsOf,
  zoneLabel,
  zoneOfMaterial,
  zonesCountText,
} from "./zones-text.js";
import { tr, useTr } from "../../../locales/ui.js";

/* ---------- плитки готовых видов: тот же рисователь и та же зона, что у прежней полки «Шаблонов» ---------- */

const TILE_ZONE = "gucci_ss1_02_building03";
const TILE = Object.freeze({ width: 200, height: 96 });
const VIEW = Object.freeze({ yaw: -0.55, pitch: 0.5 });
/* Готовый вид без зон («Невидимые»): рисовать нечего — плитка со значком. */
const HIDDEN_PRESETS = new Set(
  ZONES_PRESETS.filter((preset) =>
    zonesProjectIsHidden(applyZonesPreset({}, preset.id)),
  ).map((preset) => preset.id),
);
const PICTURED = ZONES_PRESETS.filter(
  (preset) => !HIDDEN_PRESETS.has(preset.id),
).map((preset) => preset.id);
/* Готовые плитки: зона|вид|готовый вид → адрес картинки (сцена набора одна на окно). */
const tileCache = new Map();

function zonesTile(asset, presetId, zoneId, kind) {
  const project = applyZonesPreset({}, presetId);
  const zone = findZoneItem(zoneId, kind);
  return tileCanvas(TILE.width, TILE.height, (context) =>
    paintSceneParts(context, asset, {
      parts: [zone.part],
      /* Облик — по материалу: у обвода в одной части две линии. */
      look: (index, info) => {
        const owner = zoneOfMaterial(info);
        return owner ? zoneFrameLook(project, owner) : { visible: false };
      },
      width: TILE.width,
      height: TILE.height,
      view: VIEW,
      margin: 0.08,
      grid: 3,
    }),
  );
}

/* Плитки рисуются, только пока галерея на виду (раскрыта её строка), по одной за таймер (`usePresetTiles`). */
function useZonesTiles(kind, zoneId) {
  const [asset, setAsset] = useState(null);
  useEffect(() => {
    let cancelled = false;
    loadSceneAsset(ZONES_INVENTORY.scene.url)
      .then((loaded) => {
        if (!cancelled) setAsset(loaded);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  /* У запретных — двор в Западном Вайнвуде, у остальных — зона в кадре (у обводов — угол с обеими линиями). */
  const tileZone =
    kind === "forbidden" ? TILE_ZONE : findZoneItem(zoneId, kind).id;
  const key = asset ? `${tileZone}|${kind}` : "";
  return usePresetTiles(
    PICTURED,
    key,
    (id) => zonesTile(asset, id, tileZone, kind),
    tileCache,
  );
}

/* Галерея готовых видов: картинка — зона вида в облике готового вида; «Невидимые» — значком. */
function ZonesGallery({ label, kind, zoneId, value, onChange, own = null }) {
  useTr();
  const tiles = useZonesTiles(kind, zoneId);
  const items = ZONES_PRESETS.map((preset) => ({
    id: preset.id,
    label: tr(preset.label),
    title: tr(preset.description),
    image: tiles.get(preset.id) || null,
    icon: HIDDEN_PRESETS.has(preset.id) ? (
      <EyeSlash aria-hidden="true" />
    ) : (
      <Swatches aria-hidden="true" />
    ),
  }));
  return (
    <V1Gallery
      label={label}
      own={own}
      items={items}
      value={value || null}
      onChange={onChange}
    />
  );
}

/* ---------- состояние видов ---------- */

const sameJson = (left, right) =>
  JSON.stringify(left) === JSON.stringify(right);
const signatureOf = (project) => JSON.parse(zonesProjectSignature(project));

/** Готовый вид, с которым совпадает каждый вид зон по отдельности; невидимый вид — «Невидимые» при любом цвете. */
function kindPresets(project) {
  const own = signatureOf(project);
  const result = Object.fromEntries(
    ZONE_KINDS.map((kind) => [
      kind,
      zonesProjectIsHidden(project, kind) ? "hidden" : null,
    ]),
  );
  for (const preset of ZONES_PRESETS) {
    const ready = signatureOf(applyZonesPreset(project, preset.id));
    for (const kind of ZONE_KINDS)
      if (!result[kind] && sameJson(ready[kind], own[kind]))
        result[kind] = preset.id;
  }
  return result;
}

/** Какие виды не как у мода (облик, прозрачность, форма, свечение вверх). */
function changedKinds(project) {
  const own = signatureOf(project);
  const mod = signatureOf(applyZonesPreset(project, "mod"));
  return Object.fromEntries(
    ZONE_KINDS.map((kind) => [kind, !sameJson(own[kind], mod[kind])]),
  );
}

/** Один ровный цвет у всех видов (без своих цветов у зон) — его образец отмечен в «Всё сразу». */
function commonColour(project) {
  const looks = ZONE_KINDS.map((kind) => project[kind]);
  if (looks.some((group) => group.perZone || group.look.mode !== "solid"))
    return null;
  const colour = looks[0].look.colour;
  return looks.every((group) => group.look.colour === colour) ? colour : null;
}

const KIND_ICONS = Object.freeze({
  green: <ShieldCheck aria-hidden="true" />,
  forbidden: <Prohibit aria-hidden="true" />,
});
const kindIcon = (kind) => KIND_ICONS[kind] || <Hexagon aria-hidden="true" />;

/* Подпись вида: сколько зон и в скольких районах; у обвода — две линии. */
function kindMeta(kind) {
  if (isWarKind(kind))
    return zoneItemsOf(kind)
      .map((line) => zoneLabel(line))
      .join(" · ");
  return [
    zonesCountText(placedZonesOfKind(kind).length),
    inDistrictsText(ZONE_DISTRICTS_BY_KIND[kind].length),
  ].join(" · ");
}

/* Выключено и включено — сегментом словами, без выключателя (круг 2: «без выключателей»). */
const onOff = () => [
  { value: "off", label: tr("Выкл.") },
  { value: "on", label: tr("Вкл.") },
];

function OnOff({ label, value, onChange }) {
  return (
    <V1Field wide label={label}>
      <SegmentedControl
        label={label}
        size="sm"
        options={onOff()}
        value={value ? "on" : "off"}
        onChange={(next) => onChange(next === "on")}
      />
    </V1Field>
  );
}

/* ---------- тела строк ---------- */

/* Цвет одной линии обвода: «Как у всех зон» или свой; свой — с обликом (эффектом), как у прежней «Своей зоны». */
function LineColour({ project, kind, line, onZoneOwn, onZoneLook }) {
  const group = project[kind];
  const own = group.perZone && Boolean(group.zones?.[line.id]);
  const effect = zoneEffect(project, line);
  const name = zoneLabel(line);
  return (
    <ColourRow
      group
      title={name}
      label={name}
      value={own ? effect.colour : null}
      caption={own ? null : tr("Как у всех зон")}
      auto="Как у всех зон"
      colours={ZONES_SWATCHES}
      onChange={(colour) =>
        onZoneOwn(
          kind,
          line,
          true,
          normalizeColourEffect({ ...effect, mode: "solid", colour }),
        )
      }
      onClear={() => onZoneOwn(kind, line, false)}
      clearLabel={tr("как у всех зон")}
    >
      {own ? (
        <EffectSegmentField
          label={name}
          value={effect}
          swatches={ZONES_SWATCHES}
          onChange={(look, step) => onZoneLook(kind, line.id, look, step)}
        />
      ) : undefined}
    </ColourRow>
  );
}

/* Тонкая настройка вида: прозрачность, форма (ширина, стенка, неон) и свечение вверх — прежние правки «Облика» и «Формы». */
function KindFine({ project, kind, onGroup }) {
  const group = project[kind];
  const send = (patch, step) => onGroup(kind, patch, step);
  const transparency = transparencyOf(project, kind);
  const hint = transparencyHint(transparency);
  const width = zoneKindHasWidth(kind);
  const rise = zoneKindHasRise(kind) ? group.rise : null;
  const sendRise = (patch, step) => send({ rise: { ...rise, ...patch } }, step);
  const neon = (value) => {
    const patch = { neon: value };
    if (value && !group.glow) patch.glow = ZONES_NEON_GLOW;
    send(patch, value ? tr("Неон включён") : tr("Неон выключен"));
  };
  const sliders = [
    <Slider
      key="opacity"
      label={tr("Прозрачность")}
      value={transparency}
      min={0}
      max={100}
      step={1}
      format={percentText}
      editable
      onChange={(value) =>
        send({ opacity: opacityOf(value) }, "Прозрачность зон")
      }
    />,
    width ? (
      <Slider
        key="width"
        label={tr("Ширина линии")}
        value={group.width}
        min={ZONES_LIMITS.width[0]}
        max={ZONES_LIMITS.width[1]}
        step={0.01}
        format={metresText}
        editable
        onChange={(value) => send({ width: value }, "Ширина линии зон")}
      />
    ) : null,
    <Slider
      key="height"
      label={tr("Высота стенки")}
      value={group.height}
      min={ZONES_LIMITS.height[0]}
      max={ZONES_LIMITS.height[1]}
      step={0.5}
      format={wallHeightText}
      editable
      onChange={(value) => send({ height: value }, "Высота стенки зон")}
    />,
    group.neon ? (
      <Slider
        key="glow"
        label={tr("Свечение")}
        value={group.glow}
        min={ZONES_LIMITS.glow[0]}
        max={ZONES_LIMITS.glow[1]}
        step={0.5}
        format={glowText}
        editable
        onChange={(value) => send({ glow: value }, "Свечение неона")}
      />
    ) : null,
    rise?.enabled ? (
      <Slider
        key="rise-height"
        label={tr("Высота свечения")}
        value={rise.height}
        min={ZONES_RISE_LIMITS.height[0]}
        max={ZONES_RISE_LIMITS.height[1]}
        step={0.1}
        format={metresText}
        editable
        onChange={(height) => sendRise({ height }, "Высота свечения")}
      />
    ) : null,
    rise?.enabled ? (
      <Slider
        key="rise-brightness"
        label={tr("Яркость свечения")}
        value={rise.brightness}
        min={ZONES_RISE_LIMITS.brightness[0]}
        max={ZONES_RISE_LIMITS.brightness[1]}
        step={1}
        format={percentText}
        editable
        onChange={(brightness) => sendRise({ brightness }, "Яркость свечения")}
      />
    ) : null,
  ].filter(Boolean);
  const count = sliders.length + 1 + (rise ? (rise.enabled ? 3 : 1) : 0);
  return (
    <V1Fine count={count} columns={2} defaultOpen>
      {sliders}
      {hint.warning ? (
        <V1Field wide>
          <p className="fx-hint is-warning">{hint.text}</p>
        </V1Field>
      ) : null}
      <OnOff label={tr("Неон")} value={group.neon} onChange={neon} />
      {rise ? (
        <OnOff
          label={tr("Свечение вверх")}
          value={rise.enabled}
          onChange={(value) =>
            sendRise(
              { enabled: value },
              value
                ? tr("Свечение вверх включено")
                : tr("Свечение вверх выключено"),
            )
          }
        />
      ) : null}
      {rise?.enabled ? (
        <V1Field wide>
          <ColourRow
            group
            title={tr("Цвет свечения")}
            value={rise.colour}
            auto="Как у зоны"
            colours={ZONES_SWATCHES}
            onChange={(colour) => sendRise({ colour }, tr("Цвет свечения"))}
            onClear={() =>
              sendRise({ colour: null }, tr("Цвет свечения как у зоны"))
            }
            clearLabel={tr("как у зоны")}
          />
        </V1Field>
      ) : null}
      {rise?.enabled ? (
        <OnOff
          label={tr("Движение вверх")}
          value={rise.motion}
          onChange={(value) =>
            sendRise(
              { motion: value },
              value
                ? tr("Движение вверх включено")
                : tr("Движение вверх выключено"),
            )
          }
        />
      ) : null}
      {width ? null : (
        <V1Field wide>
          <p className="fx-hint">
            {tr(
              "У запретных зон сплошная заливка участка — ширины у неё нет. Есть высота (коробка участка) и неон.",
            )}
          </p>
        </V1Field>
      )}
      {/* «Форма как у мода» — прежней строкой, только пока форма не как у мода. */}
      {zonesShapeChanged(project, kind) ? (
        <V1Field wide>
          <ZonesPanes.Stock project={project} kind={kind} onGroup={onGroup} />
        </V1Field>
      ) : null}
    </V1Fine>
  );
}

/* Тело строки вида: «Все зоны ×N / Выбранная зона» (у зелёных и запретных), готовый вид, цвет и тонкая настройка. */
function KindBody({
  project,
  kind,
  zoneId,
  preset,
  scope,
  onScope,
  onSelect,
  onGroup,
  onZoneOwn,
  onZoneLook,
  onKindPreset,
}) {
  const group = project[kind];
  const war = isWarKind(kind);
  const lines = war ? zoneItemsOf(kind) : [];
  const many = !war;
  const one = many && scope === "one";
  /* «+ Свой цвет»: ровный цвет вида без готового облика и без своих цветов у зон. */
  const ownColour = () =>
    onGroup(
      kind,
      {
        look: normalizeColourEffect({ ...group.look, mode: "solid" }),
        perZone: false,
      },
      tr("Свой цвет"),
    );
  /* У обвода общий цвет вида виден, пока хоть одна линия без своего. */
  const common =
    !war || lines.some((line) => !(group.perZone && group.zones?.[line.id]));
  return (
    <>
      {many ? (
        <SegmentedControl
          label={tr("Что править")}
          size="sm"
          options={[
            {
              value: "all",
              label: `${tr("Все зоны")} ×${placedZonesOfKind(kind).length}`,
            },
            { value: "one", label: tr("Выбранная зона") },
          ]}
          value={one ? "one" : "all"}
          onChange={onScope}
        />
      ) : null}
      {one ? (
        <>
          <ZonesPanes.Zone
            project={project}
            kind={kind}
            zoneId={zoneId}
            onZoneOwn={onZoneOwn}
            onZoneLook={onZoneLook}
          />
          <ZonesPanes.Rows kind={kind} zoneId={zoneId} onSelect={onSelect} />
        </>
      ) : (
        <>
          <ZonesGallery
            label={tr("Вид зон")}
            kind={kind}
            zoneId={zoneId}
            value={preset}
            own={{ label: tr("Свой цвет"), onClick: ownColour }}
            onChange={(id) => onKindPreset(kind, id)}
          />
          {lines.map((line) => (
            <LineColour
              key={line.id}
              project={project}
              kind={kind}
              line={line}
              onZoneOwn={onZoneOwn}
              onZoneLook={onZoneLook}
            />
          ))}
          {common ? (
            <EffectSegmentField
              label={tr("Цвет зон")}
              value={group.look}
              swatches={ZONES_SWATCHES}
              onChange={(look, step) => onGroup(kind, { look }, step)}
            />
          ) : null}
          <KindFine project={project} kind={kind} onGroup={onGroup} />
        </>
      )}
    </>
  );
}

/**
 * `project` — работа, `presetProject` — она же, когда рука остановилась (отметка готовых видов); `kind`, `zoneId` — вид и зона в
 * кадре; `open`, `onOpenChange` — открытая строка («all» или вид); `scope`, `onScope` — «all» или «one» у зелёных и запретных;
 * `onSelect` — зона из списка; `onGroup`, `onZoneOwn`, `onZoneLook`, `onPreset` — прежние правки редактора; `onKindPreset(вид, id)` —
 * готовый вид одному виду, `onAllColour`, `onAllTransparency` — «Всё сразу», `onStock` — «Вернуть всё» (облик мода).
 */
export default function ZonesLayersV1({
  project,
  presetProject = project,
  kind,
  zoneId,
  open,
  onOpenChange,
  scope = "all",
  onScope,
  onSelect,
  onGroup,
  onZoneOwn,
  onZoneLook,
  onPreset,
  onKindPreset,
  onAllColour,
  onAllTransparency,
  onStock,
}) {
  useTr();
  const presets = useMemo(() => kindPresets(presetProject), [presetProject]);
  const allPreset = useMemo(
    () => matchingZonesPreset(presetProject),
    [presetProject],
  );
  const changed = useMemo(() => changedKinds(project), [project]);
  const changedCount = ZONE_KINDS.filter((item) => changed[item]).length;
  const colour = commonColour(project);
  const transparencies = ZONE_KINDS.map((item) =>
    transparencyOf(project, item),
  );
  const allTransparency = transparencies.every(
    (value) => value === transparencies[0],
  )
    ? transparencies[0]
    : transparencyOf(project, kind);

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpenChange}
      footer={
        <V1ResetBar
          changed={changedCount}
          onResetAll={changedCount > 0 ? onStock : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={[
          tr("Один цвет на все зоны"),
          tr("Готовые зоны"),
          tr("Прозрачность всех зон"),
        ].join(" · ")}
        applied={Boolean(colour) || Boolean(allPreset && allPreset !== "mod")}
      >
        <V1Field label={tr("Один цвет на все зоны")}>
          <ColorSwatches
            label={tr("Цвет всех зон")}
            colours={ZONES_SWATCHES}
            value={colour}
            onChange={(next) => next && onAllColour(next)}
          />
        </V1Field>
        <ZonesGallery
          label={tr("Готовые зоны")}
          kind={kind}
          zoneId={zoneId}
          value={allPreset}
          onChange={(id) => {
            const preset = ZONES_PRESETS.find((item) => item.id === id);
            if (preset) onPreset(preset);
          }}
        />
        <Slider
          label={tr("Прозрачность всех зон")}
          value={allTransparency}
          min={0}
          max={100}
          step={1}
          format={percentText}
          editable
          onChange={onAllTransparency}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Виды зон")}>
        {ZONE_KINDS.map((item) => {
          const hidden = zonesProjectIsHidden(project, item);
          const look = project[item].look;
          const name = kindLabel(item);
          return (
            <V1Row
              key={item}
              id={item}
              title={name}
              meta={kindMeta(item)}
              thumb={kindIcon(item)}
              count={isWarKind(item) ? null : placedZonesOfKind(item).length}
              swatch={
                hidden ||
                isWarKind(item) ||
                project[item].perZone ||
                look.mode !== "solid"
                  ? null
                  : look.colour
              }
              state={hidden ? "hidden" : null}
              changed={changed[item]}
              menu={{
                onColor: () => onOpenChange(item),
                onReset: changed[item]
                  ? () => onKindPreset(item, "mod")
                  : undefined,
                stock: true,
                hidden,
                onHide: () =>
                  onGroup(item, { opacity: 0 }, `${name}: ${tr("Скрыть")}`),
                onShow: () =>
                  onGroup(
                    item,
                    { opacity: ZONES_MOD_LOOKS[item].opacity },
                    `${name}: ${tr("Показать")}`,
                  ),
              }}
            >
              {item === kind ? (
                <KindBody
                  project={project}
                  kind={item}
                  zoneId={zoneId}
                  preset={presets[item]}
                  scope={scope}
                  onScope={onScope}
                  onSelect={onSelect}
                  onGroup={onGroup}
                  onZoneOwn={onZoneOwn}
                  onZoneLook={onZoneLook}
                  onKindPreset={onKindPreset}
                />
              ) : (
                /* Строка другого вида: тело появится, когда её откроют (вид в кадре сменится тем же нажатием). */
                <span hidden />
              )}
            </V1Row>
          );
        })}
      </V1Group>
    </V1Layers>
  );
}
