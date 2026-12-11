/*
 * Банкоматы в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/atms/V1*.png`). Прежняя панель (`AtmsInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `AtmsStudio`.
 *
 * Слои: «Всё сразу» — один облик на все банкоматы (готовые виды плитками-снимками, бывшие «Шаблоны»), корпуса всех банкоматов
 * одним цветом; «Части банкомата» — корпус, рамка, металл, панель, клавиатура, экран, вывеска, полоса, лампа, стекло строками:
 * под строкой облик галереей («+ Своя картинка» первой, где картинка бывает), цвет, «Тонкая настройка», студия; «Модели» — все
 * банкоматы и четыре модели: открыть строку — эта модель в кадре и её части правятся, под строкой — где стоят и «как в игре».
 * Банкоматов в кадре несколько, часть выбирается и щелчком — у кадра тонкая обводка (`selection="outline"` у каркаса).
 */

import {
  ATM_GLASS_STRENGTH,
  ATM_GLOW,
  ATM_PICTURE_DEFAULTS,
  ATM_TYPES,
  ATMS_PRESETS,
  applyAtmsPreset,
  atmPlacementTotal,
  changedAtmTypes,
  createAtmsProject,
  findAtmType,
  matchingAtmsPreset,
} from "@modovik/climb-contract/recolor/atms";
import {
  EMBLEM_TEXT_FONT_LABELS,
  EMBLEM_TEXT_LIMIT,
} from "@modovik/climb-contract/recolor/emblems";
import {
  SLOT_LIMITS,
  normalizeSlotTransform,
} from "@modovik/climb-contract/recolor/arena-slots";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import ListGroup from "../../../components/ui/ListGroup.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Select from "../../../components/ui/Select.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import TextField from "../../../components/ui/TextField.jsx";
import {
  Bank,
  GameController,
  PaintBucket,
  Square,
  TextT,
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
import {
  AssetPicture,
  useFilePick,
} from "../building-editor/building-v1-bits.jsx";
import ColourEffectField from "../colour-effects/ColourEffectField.jsx";
import FontSources from "../emblem/FontSources.jsx";
import FinishLayerV1 from "../factory-editor/FinishLayerV1.jsx";
import {
  FINISH_IMAGE_ACCEPT,
  saveFinishImage,
} from "../finish/finish-assets.js";
import StudioEntry from "../texture-studio/StudioEntry.jsx";
import { AtmsArt } from "./AtmsPresets.jsx";
import { atmStudioSurface, placeAtmStudio } from "./atms-studio.js";
import {
  ATM_SWATCHES,
  ATMS_SCENE_URL,
  atmsChangeText,
  atmsCountText,
  editedLook,
  partLabel,
  partsOfTarget,
  percentText,
  surfaceModeOptions,
  targetFollowsAll,
  targetGlows,
  targetLabel,
} from "./atms-text.js";
import { tr, useTr } from "../../../locales/ui.js";

/* Порядок частей — как у прежней панели: «Корпус и панель», потом «Экран и вывеска». */
const PART_ORDER = Object.freeze([
  "body",
  "frame",
  "metal",
  "panel",
  "keyboard",
  "glass",
  "screen",
  "sign",
  "strip",
  "lamp",
]);
const SHEET_EFFECTS = Object.freeze([
  "solid",
  "gradient",
  "rainbow",
  "shimmer",
]);
const TEXT_FONTS = Object.freeze([
  "modern",
  "block",
  "wide",
  "serif",
  "stencil",
  "script",
  "mono",
]);
const TEXT_SWATCHES = Object.freeze([
  "#ffffff",
  "#f4f5f7",
  "#ffd400",
  "#3ae464",
  "#2f80ed",
  "#ea3c41",
  "#0a1c3a",
  "#000000",
]);
const FIT_OPTIONS = Object.freeze([
  ["cover", "Заполнить"],
  ["contain", "Вписать"],
  ["stretch", "Растянуть"],
]);
const BACKGROUND_OPTIONS = Object.freeze([
  ["colour", "Цвет"],
  ["keep", "Как было"],
]);
const IMAGE_HINT =
  "Любая картинка — логотип своего банка, заставка, фото. PNG, JPEG или WebP до 8 МБ. Картинка остаётся на этом компьютере: в код для друга она не едет.";
const MODE_ICONS = Object.freeze({
  standard: GameController,
  colour: PaintBucket,
  flat: Square,
  text: TextT,
});
/* Плитки готовых видов — снимки банкоматов в этом виде, как у прежней полки шаблонов. */
const PRESET_PROJECTS = Object.freeze(
  Object.fromEntries(
    ATMS_PRESETS.map((item) => [
      item.id,
      applyAtmsPreset(createAtmsProject(), item.id),
    ]),
  ),
);
const scaleText = (value) => `${Math.round(value * 100)}\u00a0%`;
const modeTile = ([mode, label]) => {
  const Icon = MODE_ICONS[mode] || PaintBucket;
  return {
    id: mode,
    label: mode === "standard" ? tr("Как в игре") : label,
    icon: <Icon aria-hidden="true" />,
  };
};

/* Что стоит у части — второй строкой строки; у штатной — «Как в игре». */
const partModeText = (id, settings) =>
  settings?.mode === "standard"
    ? tr("Как в игре")
    : surfaceModeOptions(id).find(([mode]) => mode === settings?.mode)?.[1] ||
      "";
/* Цвет части справа на строке: свой цвет и ровный цвет. */
const partSwatch = (settings) =>
  settings?.mode === "colour" || settings?.mode === "flat"
    ? settings.colour || settings.look?.colour || null
    : null;

/** Облик части галереей: режимы части плитками, «+ Своя картинка» первой, если картинка у части бывает. */
function ModeGallery({ id, settings, onChange, onPicture }) {
  const title = partLabel(id);
  const modes = surfaceModeOptions(id);
  const pictures = modes.some(([mode]) => mode === "image");
  const items = [
    ...modes.filter(([mode]) => mode !== "image").map(modeTile),
    ...(pictures && settings.image?.asset
      ? [
          {
            id: "image",
            label: settings.image.name || tr("Своя картинка"),
            image: <AssetPicture asset={settings.image.asset} />,
          },
        ]
      : []),
  ];
  return (
    <V1Gallery
      label={tr("Облик")}
      own={
        pictures
          ? {
              label: tr("Своя картинка"),
              title: tr(IMAGE_HINT),
              onClick: onPicture?.open,
              disabled: onPicture?.busy,
            }
          : null
      }
      items={items}
      value={settings.mode}
      onChange={(mode) => onChange({ mode }, `${title}: облик`)}
    />
  );
}

/** Картинка части: как вписать, размер, фон — тем же преобразованием, что у прежней панели. */
function PictureFine({ title, settings, onChange }) {
  const transform = settings.transform;
  const set = (values, label) =>
    onChange(
      {
        transform: normalizeSlotTransform(
          { ...transform, ...values },
          ATM_PICTURE_DEFAULTS,
        ),
      },
      label,
    );
  return (
    <>
      <V1Fine count={1} defaultOpen>
        <Slider
          label={tr("Размер картинки")}
          ariaLabel={`${title}: ${tr("размер картинки")}`}
          value={transform.scale}
          min={SLOT_LIMITS.scale[0]}
          max={SLOT_LIMITS.scale[1]}
          step={0.05}
          format={scaleText}
          onChange={(scale) => set({ scale }, `${title}: размер картинки`)}
        />
      </V1Fine>
      <V1Field label={tr("Подгонка")}>
        <SegmentedControl
          label={`${title}: ${tr("как вписать картинку")}`}
          size="sm"
          options={FIT_OPTIONS.map(([value, label]) => ({
            value,
            label: tr(label),
          }))}
          value={transform.fit}
          onChange={(fit) => set({ fit }, `${title}: как вписать`)}
        />
      </V1Field>
      <V1Field label={tr("Фон вокруг картинки")}>
        <SegmentedControl
          label={`${title}: ${tr("фон вокруг картинки")}`}
          size="sm"
          options={BACKGROUND_OPTIONS.map(([value, label]) => ({
            value,
            label: tr(label),
          }))}
          value={
            transform.background === "clear" ? "keep" : transform.background
          }
          onChange={(background) => set({ background }, `${title}: фон`)}
        />
      </V1Field>
      {transform.background === "colour" ? (
        <V1Field label={tr("Цвет фона")}>
          <ColorSwatches
            label={tr("Цвет фона")}
            colours={ATM_SWATCHES}
            value={transform.backgroundColour}
            onChange={(backgroundColour) =>
              backgroundColour &&
              set({ backgroundColour }, `${title}: цвет фона`)
            }
          />
        </V1Field>
      ) : null}
    </>
  );
}

/** Свой текст места: слова, шрифт, цвет букв и фон; картинку из слов рисует окно, как у прежней панели. */
function TextBits({ title, settings, onChange }) {
  const text = settings.text;
  const set = (patch, label) =>
    onChange({ text: { ...text, ...patch } }, `${title}: ${label}`);
  return (
    <>
      <TextField
        label={tr("Текст")}
        value={text.value}
        maxLength={EMBLEM_TEXT_LIMIT}
        placeholder={tr("Например, название своего банка")}
        onChange={(value) => set({ value }, "текст")}
      />
      <Select
        label={tr("Шрифт")}
        ariaLabel={`${title}: ${tr("шрифт")}`}
        value={text.font}
        options={[
          ...TEXT_FONTS.map((font) => [
            font,
            tr(EMBLEM_TEXT_FONT_LABELS[font]),
          ]),
          ...(text.fontAsset
            ? [
                [
                  "custom",
                  `${tr("Свой шрифт")}: ${text.fontName || tr("шрифт")}`,
                ],
              ]
            : []),
        ]}
        onChange={(font) => set({ font }, "шрифт")}
      />
      <FontSources
        onFont={(font) => set({ font: "custom", ...font }, "шрифт")}
      />
      <V1Field label={tr("Цвет букв")}>
        <ColorSwatches
          label={tr("Цвет букв")}
          colours={TEXT_SWATCHES}
          value={text.colour}
          onChange={(colour) => colour && set({ colour }, "цвет букв")}
        />
      </V1Field>
      <V1Field label={tr("Цвет фона")}>
        <ColorSwatches
          label={tr("Цвет фона")}
          colours={TEXT_SWATCHES}
          value={text.backdrop}
          onChange={(backdrop) => backdrop && set({ backdrop }, "цвет фона")}
        />
      </V1Field>
    </>
  );
}

/** Тело строки части: по роду части — цвет, облик галереей, картинка, текст, отделка панели, стекло. */
function PartBody({ id, target, project, settings, onChange, onNotice }) {
  useTr();
  const title = partLabel(id);
  const picture = useFilePick(
    FINISH_IMAGE_ACCEPT,
    async (file) => {
      try {
        const saved = await saveFinishImage(file);
        onChange(
          { mode: "image", image: { ...settings.image, ...saved } },
          `${title}: своя картинка`,
        );
      } catch (error) {
        onNotice?.(String(error?.message || error), "error");
      }
    },
    `${title}: ${tr("своя картинка")}`,
  );
  const colourRow = (label) => (
    <V1Field label={label}>
      <ColorSwatches
        label={`${title}: ${label.toLowerCase()}`}
        colours={ATM_SWATCHES}
        auto="Как в игре"
        value={settings.mode === "colour" ? settings.colour : null}
        onChange={(colour) =>
          colour
            ? onChange(
                { mode: "colour", colour },
                `${title}: ${label.toLowerCase()}`,
              )
            : onChange({ mode: "standard" }, `${title}: как в игре`)
        }
      />
    </V1Field>
  );
  if (id === "body" || id === "frame") return colourRow(tr("Цвет"));
  if (id === "glass")
    return (
      <>
        {colourRow(tr("Оттенок"))}
        {settings.mode === "colour" ? (
          <V1Fine count={1} defaultOpen>
            <Slider
              label={tr("Сила оттенка")}
              ariaLabel={`${title}: ${tr("сила оттенка")}`}
              value={settings.strength}
              min={ATM_GLASS_STRENGTH.min}
              max={ATM_GLASS_STRENGTH.max}
              step={5}
              format={percentText}
              onChange={(strength) =>
                onChange({ strength }, `${title}: сила оттенка`)
              }
            />
          </V1Fine>
        ) : null}
      </>
    );
  if (id === "panel")
    return (
      <FinishLayerV1
        label={title}
        settings={settings}
        modes={surfaceModeOptions("panel")}
        swatches={ATM_SWATCHES}
        baseLabel="Как в игре"
        studio={{
          id: `atms:${target}:panel:sheet`,
          title: `${tr("Банкоматы")} · ${title}`,
          scene: ATMS_SCENE_URL,
          match: (info) =>
            info.group === "panel" &&
            (target === "all" || info.type === target),
          path:
            target === "all"
              ? ["all", "parts", "panel"]
              : ["types", target, "parts", "panel"],
          prepare:
            target === "all"
              ? null
              : (current) => {
                  const type = current.types[target];
                  if (!type || type.own) return current;
                  return {
                    ...current,
                    types: {
                      ...current.types,
                      [target]: {
                        ...type,
                        own: true,
                        parts: current.all.parts,
                        glow: current.all.glow,
                      },
                    },
                  };
                },
          hint: { part: "panel" },
        }}
        shadeLabel="Светотень листа"
        onNotice={onNotice}
        onChange={onChange}
      >
        {settings.mode === "colour" || settings.mode === "flat" ? (
          <ColourEffectField
            label={tr("Цвет")}
            subject={title}
            value={settings.look}
            swatches={ATM_SWATCHES}
            modes={settings.mode === "flat" ? ["solid"] : SHEET_EFFECTS}
            directionLabels={{
              along: tr("Вдоль листа"),
              across: tr("Поперёк листа"),
              height: tr("Снизу вверх"),
            }}
            onChange={(look, label) => onChange({ look }, label)}
          />
        ) : null}
      </FinishLayerV1>
    );
  const pictures = surfaceModeOptions(id).some(([mode]) => mode === "image");
  return (
    <>
      {picture.node}
      <ModeGallery
        id={id}
        settings={settings}
        onChange={onChange}
        onPicture={pictures ? picture : null}
      />
      {settings.mode === "colour" || settings.mode === "flat" ? (
        <V1Field label={tr("Цвет")}>
          <ColorSwatches
            label={`${title}: ${tr("цвет")}`}
            colours={ATM_SWATCHES}
            value={settings.colour}
            onChange={(colour) =>
              colour && onChange({ colour }, `${title}: цвет`)
            }
          />
        </V1Field>
      ) : null}
      {settings.mode === "image" && settings.image?.asset ? (
        <PictureFine title={title} settings={settings} onChange={onChange} />
      ) : null}
      {settings.mode === "text" ? (
        <TextBits title={title} settings={settings} onChange={onChange} />
      ) : null}
      {pictures ? (
        <ListGroup label={tr("Студия")}>
          <StudioEntry
            getSurface={() =>
              atmStudioSurface({ target, part: id, settings, project })
            }
            onPlace={(blob) =>
              placeAtmStudio(blob, { part: id, settings, onChange })
            }
            onNotice={(text, tone) => onNotice?.(text, tone)}
          />
        </ListGroup>
      ) : null}
    </>
  );
}

/** Тело строки модели: где стоят (опись мира игры), вернуть свечение и облик как в игре. */
/* «Где стоят» модели — подсказкой строки (п. 8: строка модели только берёт её в кадр, тела без органов у неё нет). */
function modelWhere(project, target) {
  const type = findAtmType(target);
  const inside = type
    ? type.inside || 0
    : ATM_TYPES.reduce((sum, item) => sum + (item.inside || 0), 0);
  const changed = changedAtmTypes(project)
    .filter((id) => !type || id === type.id)
    .reduce((sum, id) => sum + (findAtmType(id)?.placements || 0), 0);
  return [
    `${tr("Всего на карте")}: ${type ? type.placements || 0 : atmPlacementTotal()}`,
    changed ? atmsChangeText(changed) : null,
    inside > 0 ? `${tr("В помещениях")}: ${inside}` : null,
    ...(type ? type.districts : []).map(
      ([name, count]) => `${tr(name)}: ${count}`,
    ),
  ]
    .filter(Boolean)
    .join("\n");
}

/* «⋯» строки модели: «Вернуть как было» (свой облик → как у всех), «Как в игре», яркость экрана как в игре. */
function modelMenu(project, target, { onOwn, onGlow, onTargetStandard }) {
  const look = editedLook(project, target);
  const own =
    Boolean(findAtmType(target)) && !targetFollowsAll(project, target);
  const stock =
    look.glow === ATM_GLOW.standard &&
    partsOfTarget(target).every((part) => look.parts[part].mode === "standard");
  return {
    onReset: own ? () => onOwn(target, false) : undefined,
    extra: [
      !stock &&
        !targetFollowsAll(project, target) && {
          value: "target-standard",
          label: tr("Как в игре"),
          onSelect: () => onTargetStandard(target),
        },
      targetGlows(target) &&
        look.glow !== ATM_GLOW.standard && {
          value: "glow-stock",
          label: tr("Вернуть яркость как в игре"),
          onSelect: () =>
            onGlow(target, ATM_GLOW.standard, "Свечение как в игре"),
        },
    ].filter(Boolean),
  };
}

/**
 * Панель слоёв банкоматов V1.
 * - `project` — работа; `target` — какие банкоматы правятся (`"all"` или модель); части правят облик `target`.
 * - `open` / `onOpen(id | null)` — открытая строка части `part:<часть>`; `onTarget(id)` — строка модели `model:<all|модель>`
 *   берёт её в кадр нажатием (не раскрывается; «Где стоят» — подсказкой, сбросы — в «⋯»).
 * - `onSurface`, `onGlow`, `onOwn`, `onTargetStandard`, `onPreset` — те же правки, что у прежней панели; `onReset()` — «Вернуть всё».
 */
export default function AtmsLayersV1({
  project,
  target,
  open,
  onOpen,
  onSurface,
  onGlow,
  onOwn,
  onTargetStandard,
  onTarget,
  onPreset,
  onReset,
  onNotice,
}) {
  useTr();
  const look = editedLook(project, target);
  const parts = PART_ORDER.filter((id) => partsOfTarget(target).includes(id));
  const preset = matchingAtmsPreset(project);
  const allChanged = !(
    project.all.glow === ATM_GLOW.standard &&
    Object.values(project.all.parts).every((part) => part.mode === "standard")
  );
  const ownTypes = ATM_TYPES.filter(
    (type) => !targetFollowsAll(project, type.id),
  );
  const changed = (allChanged ? 1 : 0) + ownTypes.length;
  const body = project.all.parts.body;

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed ? onReset : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Один облик на все банкоматы · Корпуса одним цветом")}
        applied={Boolean(preset) && preset !== "game"}
      >
        <V1Gallery
          label={tr("Один облик на все банкоматы")}
          size="lg"
          items={ATMS_PRESETS.map((item) => ({
            id: item.id,
            label: tr(item.label),
            title: tr(item.description),
            image: <AtmsArt project={PRESET_PROJECTS[item.id]} />,
          }))}
          value={preset}
          onChange={(id) => {
            const item = ATMS_PRESETS.find((entry) => entry.id === id);
            if (item) onPreset(item);
          }}
        />
        <V1Field label={tr("Корпуса всех банкоматов")}>
          <ColorSwatches
            label={tr("Корпуса всех банкоматов")}
            colours={ATM_SWATCHES}
            auto="Как в игре"
            value={body.mode === "colour" ? body.colour : null}
            onChange={(colour) =>
              colour
                ? onSurface(
                    "all",
                    "body",
                    { mode: "colour", colour },
                    `${partLabel("body")}: цвет`,
                  )
                : onSurface(
                    "all",
                    "body",
                    { mode: "standard" },
                    `${partLabel("body")}: как в игре`,
                  )
            }
          />
        </V1Field>
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Части банкомата")} note={targetLabel(target)}>
        {parts.map((id) => {
          const settings = look.parts[id];
          const edited = settings.mode !== "standard";
          return (
            <V1Row
              key={id}
              id={`part:${id}`}
              title={partLabel(id)}
              meta={partModeText(id, settings)}
              swatch={partSwatch(settings)}
              thumb={
                settings.mode === "image" && settings.image?.asset ? (
                  <AssetPicture asset={settings.image.asset} />
                ) : null
              }
              changed={edited}
              menu={{
                onColor: () => onOpen(`part:${id}`),
                onReset: edited
                  ? () =>
                      onSurface(
                        target,
                        id,
                        { mode: "standard" },
                        `${partLabel(id)}: как в игре`,
                      )
                  : undefined,
              }}
            >
              <PartBody
                id={id}
                target={target}
                project={project}
                settings={settings}
                onChange={(patch, label) => onSurface(target, id, patch, label)}
                onNotice={onNotice}
              />
            </V1Row>
          );
        })}
      </V1Group>
      <V1Group title={tr("Модели")}>
        {["all", ...ATM_TYPES.map((type) => type.id)].map((id) => {
          const type = findAtmType(id);
          const own = Boolean(type) && !targetFollowsAll(project, id);
          return (
            <V1Row
              key={id}
              id={`model:${id}`}
              title={targetLabel(id)}
              meta={[
                atmsCountText(
                  type ? type.placements || 0 : atmPlacementTotal(),
                ),
                own ? tr("свой облик") : type ? tr("как у всех") : null,
                id === target ? tr("в кадре") : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              thumb={<Bank aria-hidden="true" />}
              tooltip={`${targetLabel(id)}\n${modelWhere(project, id)}`}
              changed={own}
              onPick={() => onTarget?.(id)}
              menu={modelMenu(project, id, {
                onOwn,
                onGlow,
                onTargetStandard,
              })}
            />
          );
        })}
      </V1Group>
    </V1Layers>
  );
}
