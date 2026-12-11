/*
 * Прострелы в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/wallbang/V1*.png`). Прежняя панель (`WallbangInspector`, `WallbangPresets`) не тронута: этот вид
 * включает `workshopV1Enabled()` у входа в `WallbangStudio`.
 *
 * Слои: «Всё сразу» (готовые прострелы плитками, подсветка всех укрытий одним цветом, заливка и свечение), дальше шестнадцать
 * укрытий строками в пяти группах по видам. Строка раскрывается вниз на месте: цвет укрытия (свой или как у всех), заливка — тонкой
 * настройкой, «Так же у всех: <вид>», где стоит. Открытая строка — укрытие в кадре: плитка «Все укрытия» и список над кадром
 * раскрывают его строку. Укрытие мода в «⋯» — «Скрыть» / «Показать», выключателей у строк нет. Шаблонов нет: готовые прострелы —
 * галерея во «Всё сразу» (меняют облик всего набора, как раньше). Состояние и правки — прежние (`onLook`, `onObject`, `onKind`,
 * `commit` редактора); своё здесь — только вид.
 */

import { useMemo } from "react";
import {
  WALLBANG_KINDS,
  WALLBANG_LIMITS,
  WALLBANG_MOD_LOOK,
  WALLBANG_OBJECTS,
  WALLBANG_PRESETS,
  applyWallbangPreset,
  findWallbangKind,
  findWallbangObject,
  wallbangObjectPlaces,
  wallbangObjectZones,
} from "@modovik/climb-contract/wallbang";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import { Eye, Swatches, Wall } from "../../../components/ui/icons.jsx";
import {
  V1AddRow,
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
import { OpacityField, withTip } from "./WallbangInspector.jsx";
import { useWallbangRasters } from "./useWallbangTiles.js";
import { wallbangTileCanvas } from "./wallbang-raster.js";
import { WALLBANG_SWATCHES, glowText, placesText } from "./wallbang-text.js";
import { tr, useTr } from "../../../locales/ui.js";
import { trFill } from "../../../locales/tr-fill.js";

const OBJECT_IDS = new Set(WALLBANG_OBJECTS.map((item) => item.id));
const CELL = Object.freeze({ width: 96, height: 96 });

/** Выделение в кадре: укрытие — одно из шестнадцати, его обводит тонкий контур; весь набор — без подсветки. */
export const wallbangV1Selection = (open) =>
  OBJECT_IDS.has(open) ? "outline" : "none";

/** Строка укрытия в списке слоёв: то, что в кадре. */
export const wallbangV1IsObject = (id) => OBJECT_IDS.has(id);

const lower = (value) => String(value || "").toLowerCase();
/* Описания укрытий и готовых прострелов в словаре — без точки в конце. */
const note = (text) => tr(String(text || "").replace(/\.$/, ""));
/* Облик всего набора отличается от мода: цвет, заливка или свечение. */
const lookChanged = (look) =>
  lower(look.colour) !== lower(WALLBANG_MOD_LOOK.colour) ||
  Math.abs(look.opacity - WALLBANG_MOD_LOOK.opacity) >= 0.05 ||
  look.glow !== WALLBANG_MOD_LOOK.glow;

/* «1 место · Миррор-Парк» — места и районы укрытия на языке окна. */
const whereText = (id) =>
  [
    placesText(wallbangObjectPlaces(id)),
    wallbangObjectZones(id)
      .map((zone) => tr(zone.label))
      .join(", "),
  ]
    .filter(Boolean)
    .join(" · ");

/*
 * Готовые прострелы плитками: картинка — укрытие в кадре в облике готового набора, той же растеризацией, что плитки «Все укрытия»
 * (как у прежних «Шаблонов»). Набор меняет облик всего набора, видимость укрытий остаётся.
 */
function PresetGallery({ project, shapes, objectId, onPreset }) {
  useTr();
  const ids = useMemo(() => [objectId], [objectId]);
  const rasters = useWallbangRasters(shapes, ids, CELL);
  const raster = rasters.get(objectId) || null;
  const pictures = useMemo(() => {
    if (!raster) return {};
    return Object.fromEntries(
      WALLBANG_PRESETS.map((preset) => {
        const applied = applyWallbangPreset(project, preset.id);
        const shown = {
          ...applied,
          objects: {
            ...applied.objects,
            [objectId]: { ...applied.objects[objectId], visible: true },
          },
        };
        const canvas = wallbangTileCanvas(raster, shown, objectId, "day");
        return [preset.id, canvas?.toDataURL?.() || ""];
      }),
    );
  }, [raster, project, objectId]);
  return (
    <V1Gallery
      label={tr("Готовые прострелы")}
      items={WALLBANG_PRESETS.map((preset) => ({
        id: preset.id,
        label: tr(preset.label),
        title: note(preset.description),
        image: pictures[preset.id] || "",
        icon: <Swatches aria-hidden="true" />,
      }))}
      onChange={(id) => {
        const preset = WALLBANG_PRESETS.find((item) => item.id === id);
        if (preset) onPreset(preset);
      }}
    />
  );
}

/* Тело строки укрытия: цвет (свой или как у всех), заливка тонкой настройкой, «Так же у всех», где стоит. */
function ObjectBody({ object, project, onObject, onKind }) {
  useTr();
  const item = project.objects[object.id];
  const kind = findWallbangKind(object.kind);
  if (!item.visible)
    return (
      <>
        <p className="fx-hint">
          {`${tr("Укрытие скрыто: модель уедет в игру прозрачной — на")} ${placesText(wallbangObjectPlaces(object.id))} ${tr("подсветки не будет. Места не трогаются, вернуть можно в любой момент.")}`}
        </p>
        <ActionRows
          actions={[
            {
              id: "show",
              label: tr("Показать"),
              onClick: () =>
                onObject(
                  object.id,
                  { visible: true },
                  `«${object.label}» ${tr("показано")}`,
                  "visible",
                ),
            },
          ]}
        />
      </>
    );
  const sameKind = WALLBANG_OBJECTS.some(
    (other) => other.kind === object.kind && other.id !== object.id,
  );
  return (
    <>
      <V1Field label={tr("Цвет")}>
        <ColorSwatches
          label={tr("Цвет укрытия")}
          colours={WALLBANG_SWATCHES}
          auto="Как у всех укрытий"
          value={item.own ? item.colour : null}
          onChange={(colour) =>
            colour
              ? onObject(
                  object.id,
                  item.own
                    ? { colour }
                    : { own: true, colour, opacity: project.look.opacity },
                  item.own
                    ? `Цвет «${object.label}»`
                    : `Своя подсветка у «${object.label}»`,
                  item.own ? "colour" : "own",
                )
              : onObject(
                  object.id,
                  { own: false },
                  `«${object.label}» — как весь набор`,
                  "own",
                )
          }
        />
      </V1Field>
      {item.own ? (
        <V1Fine count={1} defaultOpen>
          <OpacityField
            label={tr("Заливка укрытия")}
            value={item.opacity}
            onChange={(opacity) =>
              onObject(
                object.id,
                { opacity },
                `Заливка «${object.label}»`,
                "opacity",
              )
            }
          />
        </V1Fine>
      ) : null}
      <V1Field label={tr("Где стоит")} note={note(object.description)}>
        <p className="fx-hint">{whereText(object.id)}</p>
      </V1Field>
      <ActionRows
        actions={[
          item.own &&
            sameKind &&
            kind && {
              id: "same-kind",
              label: trFill("Так же у всех: {0}", tr(kind.label).toLowerCase()),
              onClick: () => onKind(object.id),
            },
        ]}
      />
    </>
  );
}

/**
 * `project` — работа; `presetProject` — она же, устоявшаяся (картинки готовых наборов); `shapes`, `tiles` — формы и плитки укрытий;
 * `objectId` — укрытие в кадре; `open`, `onOpen` — раскрытая строка; `onLook`, `onObject`, `onKind`, `onShowAll`, `onPreset` — прежние
 * правки; `onAllColour(colour)` — подсветка всех укрытий одним цветом; `onStock` — «Как в игре».
 */
export default function WallbangLayersV1({
  project,
  presetProject = project,
  shapes = null,
  tiles = null,
  objectId,
  open,
  onOpen,
  onLook,
  onObject,
  onKind,
  onShowAll,
  onAllColour,
  onPreset,
  onStock,
}) {
  useTr();
  const { look } = project;
  const anyOwn = WALLBANG_OBJECTS.some((item) => project.objects[item.id].own);
  const hidden = WALLBANG_OBJECTS.filter(
    (item) => !project.objects[item.id].visible,
  ).length;
  const changedLook = lookChanged(look);
  const changed =
    WALLBANG_OBJECTS.filter(
      (item) =>
        project.objects[item.id].own || !project.objects[item.id].visible,
    ).length + (changedLook ? 1 : 0);
  const inFrame = findWallbangObject(objectId) ? objectId : "house";

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      className="wallbang-layers-v1"
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed > 0 ? onStock : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={[
          tr("Подсветка всех укрытий одним цветом"),
          tr("Заливка"),
          tr("Свечение"),
        ].join(" · ")}
        applied={!anyOwn && changedLook}
      >
        <PresetGallery
          project={presetProject}
          shapes={shapes}
          objectId={inFrame}
          onPreset={onPreset}
        />
        <V1Field label={tr("Подсветка всех укрытий одним цветом")}>
          <ColorSwatches
            label={tr("Подсветка всех укрытий одним цветом")}
            colours={WALLBANG_SWATCHES}
            value={anyOwn ? null : look.colour}
            onChange={(colour) => colour && onAllColour(colour)}
          />
        </V1Field>
        <OpacityField
          label={tr("Заливка всех укрытий")}
          value={look.opacity}
          onChange={(opacity) =>
            onLook({ opacity }, "Заливка подсветки", "opacity")
          }
        />
        <Slider
          label={withTip(
            tr(
              "×1 — как в моде. Ночью свечение видно издалека, но сильное слепит; днём разница меньше.",
            ),
            tr("Свечение"),
          )}
          ariaLabel={tr("Свечение")}
          value={look.glow}
          min={WALLBANG_LIMITS.glow[0]}
          max={WALLBANG_LIMITS.glow[1]}
          format={glowText}
          onChange={(glow) => onLook({ glow }, "Свечение подсветки", "glow")}
        />
      </V1AllAtOnce>
      <V1Divider />
      {WALLBANG_KINDS.map((kind) => (
        <V1Group key={kind.id} title={tr(kind.label)}>
          {WALLBANG_OBJECTS.filter((item) => item.kind === kind.id).map(
            (object) => {
              const item = project.objects[object.id];
              const edited = item.own || !item.visible;
              return (
                <V1Row
                  key={object.id}
                  id={object.id}
                  title={tr(object.label)}
                  meta={whereText(object.id)}
                  tooltip={`${tr(object.label)} — ${note(object.description)}`}
                  thumb={tiles?.get(object.id) || <Wall aria-hidden="true" />}
                  swatch={
                    item.visible ? (item.own ? item.colour : look.colour) : null
                  }
                  state={item.visible ? null : "hidden"}
                  changed={edited}
                  menu={{
                    onColor: () => onOpen(object.id),
                    onReset: edited
                      ? () =>
                          onObject(
                            object.id,
                            { own: false, visible: true },
                            `«${object.label}» — как весь набор`,
                            "own",
                          )
                      : undefined,
                    stock: true,
                    hidden: !item.visible,
                    onHide: () =>
                      onObject(
                        object.id,
                        { visible: false },
                        `«${object.label}» ${tr("скрыто")}`,
                        "visible",
                      ),
                    onShow: () =>
                      onObject(
                        object.id,
                        { visible: true },
                        `«${object.label}» ${tr("показано")}`,
                        "visible",
                      ),
                  }}
                >
                  <ObjectBody
                    object={object}
                    project={project}
                    onObject={onObject}
                    onKind={onKind}
                  />
                </V1Row>
              );
            },
          )}
        </V1Group>
      ))}
      {hidden > 0 ? (
        <V1AddRow
          icon={<Eye aria-hidden="true" />}
          label={trFill("Показать все укрытия ({0} скрыто)", hidden)}
          onClick={onShowAll}
        />
      ) : null}
    </V1Layers>
  );
}
