/*
 * Маппинг в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/mapping/V1*.png`). Прежняя панель (`MappingInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `MappingStudio`.
 *
 * Место (ферма, база байкеров, самолёт, парковка, хлам) — переключатель в шапке окна (`EditorShell`, `scene`). Слои: «Всё сразу»
 * (один облик на все места — готовые виды снимками, весь маппинг одним цветом, «этот облик — всем местам»), ниже — строка места
 * (облик галереей: как в игре и модели мода — снимками места, свой цвет; у парковки — общая отделка), «Рисунки и модели» (эмблемы,
 * надписи, узоры, свои модели) и «Предметы» — вещи места по одной. Раскрытая строка — прежний инструмент (`tool`, `decal`), поэтому
 * кадр, эмблемы в руке, узоры и предметы работают как раньше.
 *
 * Тяжёлого при каждой отрисовке нет: снимки и сверка с готовыми видами — только в раскрытой строке и на устоявшейся работе.
 */

import { useMemo } from "react";
import {
  MAPPING_EMBLEM_SIZE,
  MAPPING_FINISH_MODES,
  MAPPING_LOCATIONS,
  MAPPING_PRESETS,
  applyMappingPreset,
  findMappingLocation,
  findMappingPreset,
  mappingDefaultDecal,
  matchingMappingPreset,
  normalizeMappingProject,
} from "@modovik/climb-contract/recolor/mapping";
import Button from "../../../components/ui/Button.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import Select from "../../../components/ui/Select.jsx";
import {
  Copy,
  Cube,
  CursorClick,
  GameController,
  MapPin,
  Shapes,
  Sticker,
  TextT,
} from "../../../components/ui/icons.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Gallery,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import { V1HelpRow } from "../v1-world/row-parts-v1.jsx";
import useSettledValue from "../../../hooks/useSettledValue.js";
import EmblemSection from "../emblem/EmblemSection.jsx";
import FinishLayerV1, {
  ColourChip,
  finishRowLook,
} from "../factory-editor/FinishLayerV1.jsx";
import { MappingArt } from "./MappingPresets.jsx";
import {
  MAPPING_EMBLEM_OPTIONS,
  MAPPING_MODE_OPTIONS,
  MAPPING_SWATCHES,
  mappingFinishOptions,
  mappingModeLabel,
} from "./mapping-text.js";
import { tr, useTr } from "../../../locales/ui.js";

const icon = (Icon) => <Icon aria-hidden="true" />;

/* Исходные виды — словами п. 15 `design-qa.md`, как у прежних готовых видов. */
const PRESET_TITLES = Object.freeze({
  stock: "Как в игре",
  mod: "Модели мода",
});

/** Строка, что раскрыта при инструменте `tool` и виде «Рисунков» `decal`. */
export const mappingV1Row = (tool, decal) =>
  tool === "templates"
    ? "all"
    : tool === "look"
      ? "place"
      : tool === "decals"
        ? decal
        : tool;

/** Инструмент и вид «Рисунков» для строки `id`. */
export function mappingV1Target(id) {
  if (id === "all") return { tool: "templates" };
  if (id === "place") return { tool: "look" };
  if (id === "emblem" || id === "text" || id === "patterns")
    return { tool: "decals", decal: id };
  return { tool: id };
}

/* Готовые виды — снимки настоящих мест: облик каждого считается один раз. */
let PRESET_LOOKS = null;
const presetLook = (id) => {
  PRESET_LOOKS ||= new Map(
    MAPPING_PRESETS.map((preset) => [
      preset.id,
      applyMappingPreset({}, preset.id),
    ]),
  );
  return PRESET_LOOKS.get(id);
};
/* Место как в игре и моделями мода — снимок места в этом облике, один на место и облик. */
const PLACE_LOOKS = new Map();
const placeLook = (id, mode) => {
  const key = `${id}:${mode}`;
  if (!PLACE_LOOKS.has(key))
    PLACE_LOOKS.set(
      key,
      normalizeMappingProject({ locations: { [id]: { mode } } }),
    );
  return PLACE_LOOKS.get(key);
};

/* Цвет, которым покрашены все места, или `null`. */
function oneColourOf(project) {
  const items = MAPPING_LOCATIONS.map(
    (location) => project.locations[location.id],
  ).filter(Boolean);
  const colour = items[0]?.colour;
  return items.length &&
    items.every((item) => item.mode === "colour" && item.colour === colour)
    ? colour
    : null;
}

/* Тело «Всё сразу»: живёт, только пока карточка раскрыта — готовые виды сверяются с работой здесь. */
function MappingAll({
  project,
  oneColour,
  onOneColour,
  onPreset,
  copyAll = null,
}) {
  useTr();
  const settled = useSettledValue(project);
  const current = useMemo(() => matchingMappingPreset(settled), [settled]);
  return (
    <>
      <V1Gallery
        label={tr("Один облик на все места")}
        size="lg"
        items={MAPPING_PRESETS.map((preset) => ({
          id: preset.id,
          label: tr(PRESET_TITLES[preset.id] || preset.label),
          title: tr(preset.description),
          image: (
            <MappingArt
              project={presetLook(preset.id)}
              location={preset.location || "farm"}
            />
          ),
        }))}
        value={current}
        onChange={(id) => {
          const preset = findMappingPreset(id);
          if (preset) onPreset(preset);
        }}
      />
      <V1Field label={tr("Весь маппинг одним цветом")}>
        <ColorSwatches
          label={tr("Весь маппинг одним цветом")}
          colours={MAPPING_SWATCHES}
          value={oneColour}
          onChange={(colour) => colour && onOneColour(colour)}
        />
      </V1Field>
      {copyAll ? (
        <Button
          size="sm"
          variant="secondary"
          icon={<Copy />}
          title={tr("Поставить облик этого места остальным местам мода")}
          onClick={copyAll}
        >
          {tr("Этот облик — всем местам")}
        </Button>
      ) : null}
    </>
  );
}

/* Облик обычного места (не парковки): как в игре и модели мода — снимками места, свой цвет — образцами. */
function PlaceLook({ location, settings, onLocation }) {
  useTr();
  const mode = settings.mode;
  const items = MAPPING_MODE_OPTIONS.filter(
    (item) => item.value !== "colour",
  ).map((item) => ({
    id: item.value,
    label: tr(item.label),
    image:
      item.value === "mod" || location.stockScene ? (
        <MappingArt
          project={placeLook(location.id, item.value)}
          location={location.id}
        />
      ) : undefined,
    icon: icon(item.value === "mod" ? Cube : GameController),
  }));
  return (
    <>
      <V1Gallery
        label={tr("Облик места")}
        items={items}
        value={mode === "colour" ? null : mode}
        onChange={(next) =>
          onLocation(
            location.id,
            { mode: next },
            `${location.title}: ${mappingModeLabel(next)}`,
          )
        }
      />
      <V1Field label={tr("Цвет")}>
        <ColorSwatches
          label={`${tr(location.title)}: ${tr("цвет")}`}
          colours={MAPPING_SWATCHES}
          value={mode === "colour" ? settings.colour : null}
          onChange={(colour) =>
            colour &&
            onLocation(
              location.id,
              mode === "colour" ? { colour } : { mode: "colour", colour },
              `${location.title}: цвет`,
            )
          }
        />
      </V1Field>
    </>
  );
}

/**
 * Слои маппинга.
 * - `project` — работа; `locationId` — место в кадре; `openId` / `onOpen(id | null)` — раскрытая строка (её держит студия: строка —
 *   это инструмент).
 * - `onLocation(место, поля, шаг)`, `onCopyAll(место)`, `onPreset(вид)`, `onOneColour(цвет)`, `onSelect(место)`, `onStock` — правки
 *   работы и выбор места, те же, что у прежней панели.
 * - `emblems` — эмблемы и надписи (`useEmblemEditor`); `patterns`, `models`, `items` — прежние панели узоров, своих моделей и предметов.
 */
export default function MappingLayersV1({
  project,
  locationId,
  openId,
  onOpen,
  onLocation,
  onCopyAll,
  onPreset,
  onOneColour,
  onSelect,
  onStock = null,
  emblems = null,
  patterns = null,
  models = null,
  items = null,
  onNotice = null,
}) {
  useTr();
  const location = findMappingLocation(locationId) || MAPPING_LOCATIONS[0];
  const settings = project.locations[location.id];
  const mode = settings.mode;
  const own = mode !== "stock";
  const copyable =
    own && !(location.stockEdit && MAPPING_FINISH_MODES.includes(mode));
  const oneColour = oneColourOf(project);
  const placesChanged = MAPPING_LOCATIONS.filter(
    (item) => (project.locations[item.id]?.mode || "stock") !== "stock",
  ).length;
  const images = project.emblems.filter((item) => item.kind !== "text").length;
  const texts = project.emblems.length - images;
  const ownModels = project.models.length;
  const looks = project.items.length;
  const changed =
    placesChanged +
    (images ? 1 : 0) +
    (texts ? 1 : 0) +
    (ownModels ? 1 : 0) +
    (looks ? 1 : 0);

  const look = location.stockEdit
    ? finishRowLook({
        settings,
        modes: mappingFinishOptions(mode),
        base: "stock",
        icon: icon(MapPin),
      })
    : mode === "colour"
      ? {
          meta: tr("Свой цвет"),
          thumb: <ColourChip colour={settings.colour} />,
          swatch: settings.colour,
        }
      : {
          meta: tr(
            MAPPING_MODE_OPTIONS.find((item) => item.value === mode)?.label ||
              "Как в игре",
          ),
          thumb: icon(MapPin),
          swatch: null,
        };
  const extra = [
    mode === "colour" &&
      settings.brightness !== 100 && {
        value: "brightness",
        label: tr("Вернуть яркость как в игре"),
        onSelect: () =>
          onLocation(
            location.id,
            { brightness: 100 },
            `${location.title}: яркость как в игре`,
          ),
      },
    copyable && {
      value: "copy-all",
      label: tr("Этот облик — всем местам"),
      icon: <Copy aria-hidden="true" />,
      onSelect: () => onCopyAll(location.id),
    },
  ].filter(Boolean);

  /* Место эмблемы сменили — она встаёт на место по умолчанию у нового места, и кадр показывает его (как у прежней панели). */
  const moveTo = (id) => {
    emblems?.patch(
      { location: id, ...mappingDefaultDecal(id), angle: 0 },
      "Эмблема: другое место",
    );
    onSelect(id);
  };
  const emblemSection = (kind) =>
    emblems && MAPPING_EMBLEM_OPTIONS.length > 0 ? (
      <EmblemSection
        edit={emblems}
        kind={kind}
        sizeRange={MAPPING_EMBLEM_SIZE}
        resetLabel={tr("На место по умолчанию")}
        onReset={(item) =>
          emblems.patch(
            { ...mappingDefaultDecal(item.location), angle: 0 },
            "Эмблема: место по умолчанию",
          )
        }
        intro={
          kind === "text"
            ? tr(
                "Надписи — сколько нужно, каждая со своими словами, шрифтом (можно свой файл шрифта), высотой букв, цветом и прозрачностью. Можно поставить на ферму, базу байкеров или самолёт — на стену, крышу или землю: в игре она встанет плашкой на то же место.",
              )
            : tr("Свои картинки — сколько нужно, каждая на своё место.")
        }
        note={
          kind === "text"
            ? tr(
                "Надпись стоит прямо, как её видят перед поверхностью, с вашим поворотом; ширина — по словам. Надписи едут в код для друга словами.",
              )
            : tr(
                "Эмблема стоит прямо, как её видят перед поверхностью, с вашим поворотом; ширина — по пропорциям. Картинки остаются на этом компьютере: в код для друга они не едут.",
              )
        }
        extra={(item) => (
          <Select
            label={
              item.kind === "text" ? tr("Место надписи") : tr("Место эмблемы")
            }
            value={item.location}
            options={MAPPING_EMBLEM_OPTIONS}
            onChange={moveTo}
          />
        )}
        onNotice={onNotice}
      />
    ) : null;

  return (
    <V1Layers
      title={tr("Слои")}
      open={openId}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={onStock && changed ? onStock : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Один облик на все места")}
        applied={Boolean(oneColour)}
      >
        <MappingAll
          project={project}
          oneColour={oneColour}
          onOneColour={onOneColour}
          onPreset={onPreset}
          copyAll={copyable ? () => onCopyAll(location.id) : null}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Место")}>
        <V1Row
          id="place"
          title={tr(location.title)}
          meta={look.meta}
          thumb={look.thumb}
          swatch={look.swatch}
          tooltip={`${tr(location.description)}${location.districtLabel ? ` ${tr(location.districtLabel)}.` : ""}`}
          changed={own}
          menu={{
            onColor: () => onOpen("place"),
            onReset: own
              ? () =>
                  onLocation(
                    location.id,
                    { mode: "stock" },
                    `${location.title}: как в игре`,
                  )
              : undefined,
            extra,
          }}
        >
          {location.stockEdit ? (
            <FinishLayerV1
              label={location.title}
              settings={settings}
              modes={mappingFinishOptions(mode)}
              swatches={MAPPING_SWATCHES}
              base="stock"
              studio={{
                id: `mapping:${location.id}`,
                title: `${tr("Места")} · ${location.title}`,
                scene: location.stockScene,
                match: (info) =>
                  info.group === location.id && info.texture != null,
                path: ["locations", location.id],
              }}
              onNotice={onNotice}
              onChange={(patch, step) => onLocation(location.id, patch, step)}
            />
          ) : (
            <PlaceLook
              location={location}
              settings={settings}
              onLocation={onLocation}
            />
          )}
        </V1Row>
      </V1Group>
      <V1Group title={tr("Рисунки и модели")}>
        {emblems ? (
          <V1HelpRow
            id="emblem"
            title={tr("Эмблемы")}
            count={images || null}
            thumb={icon(Sticker)}
            changed={images > 0}
          >
            {emblemSection("image")}
          </V1HelpRow>
        ) : null}
        {emblems ? (
          <V1HelpRow
            id="text"
            title={tr("Надписи")}
            count={texts || null}
            thumb={icon(TextT)}
            changed={texts > 0}
          >
            {emblemSection("text")}
          </V1HelpRow>
        ) : null}
        {patterns ? (
          <V1HelpRow
            id="patterns"
            title={tr("Узоры")}
            meta={tr("Узор щелчком по части модели")}
            thumb={icon(Shapes)}
          >
            {patterns}
          </V1HelpRow>
        ) : null}
        {models ? (
          <V1HelpRow
            id="models"
            title={tr("Свои модели")}
            count={ownModels || null}
            thumb={icon(Cube)}
            changed={ownModels > 0}
          >
            {models}
          </V1HelpRow>
        ) : null}
      </V1Group>
      {items ? (
        <V1Group title={tr("Предметы")}>
          <V1HelpRow
            id="items"
            title={tr("Предметы")}
            meta={looks ? null : tr("Как в игре")}
            count={looks || null}
            thumb={icon(CursorClick)}
            changed={looks > 0}
          >
            {items}
          </V1HelpRow>
        </V1Group>
      ) : null}
    </V1Layers>
  );
}
