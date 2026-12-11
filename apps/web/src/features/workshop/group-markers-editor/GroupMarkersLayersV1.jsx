/*
 * Групповые метки в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/groupmarks/V1*.png`). Прежняя панель (`GroupMarkersInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `GroupMarkersStudio`.
 *
 * Слои: «Всё сразу» (готовые виды плитками — «Как в игре», Золото, Красные…; все метки одним цветом), дальше метки строками по группам.
 * Строка раскрывается вниз на месте: вид галереей («+ своя картинка» первой, как в игре, свой цвет, надпись), цвет, надпись и тонкая
 * настройка — размер, непрозрачность, обводка или свечение, тонировка картинки. Прежний пятый вид «Убрать» — «⋯ → Скрыть». Открытая
 * строка — метка в кадре: выбор метки над кадром раскрывает её строку. Шаблонов нет: готовые виды — галерея во «Всё сразу». Состояние
 * и правки — прежние (`onEdit`, `onPicture`, `onText`, `onPreset`, `onStandard`, `commit` редактора); своё здесь — только вид.
 */

import { useRef, useState } from "react";
import {
  GROUP_MARKER_DEFAULT_COLOUR,
  GROUP_MARKER_FINISH_LIMITS,
  GROUP_MARKER_GROUPS,
  groupMarkerFinishOf,
  hasGroupMarkerFinish,
} from "@modovik/minimap-contract/group-markers";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import Button from "../../../components/ui/Button.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import { PresetMarks } from "../../../components/ui/PresetShelf.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  ImageSquare,
  MapPin,
  MapPinSimple,
  Palette,
  TextT,
  UploadSimple,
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
  MARK_GLYPHS,
  OUTLINE_SWATCHES,
  SWATCHES,
  TextSection,
  markState,
  outlineColourFor,
} from "./GroupMarkersInspector.jsx";
import {
  EDITOR_GROUP_MARKERS,
  GROUP_MARKERS_PRESETS,
  matchingGroupMarkersPreset,
} from "./group-markers-project.js";
import { GROUP_MARKER_PICTURE_TYPES } from "./group-markers-pictures.js";
import { gifPlaysText } from "./group-markers-text.js";
import { tr, useTr, useUiLanguage } from "../../../locales/ui.js";

const MARK_IDS = new Set(EDITOR_GROUP_MARKERS.map((item) => item.id));
const STANDARD = "standard";

/** Строка метки в списке слоёв: та, что в кадре. */
export const groupMarkersV1IsMark = (id) => MARK_IDS.has(id);

const Glyph = ({ id }) => {
  const Icon = MARK_GLYPHS[id] || MapPinSimple;
  return <Icon aria-hidden="true" />;
};

/* Все показанные метки одного своего цвета — этот цвет; иначе нет. Скрытые «одним цветом» не красятся. */
function sharedColour(project) {
  const colours = EDITOR_GROUP_MARKERS.filter(
    (item) => project.marks[item.id]?.mode !== "hidden",
  ).map((item) => {
    const edit = project.marks[item.id];
    return edit?.mode === "colour" ? String(edit.color).toLowerCase() : null;
  });
  return colours[0] && colours.every((colour) => colour === colours[0])
    ? colours[0]
    : null;
}

/* Размер, непрозрачность, обводка или свечение, тонировка картинки — та же отделка листа, что у прежней «Размер и обводка». */
function FinishFine({ mark, edit, mode, onEdit }) {
  useTr();
  const finish = groupMarkerFinishOf(edit);
  const outline = finish.outline || null;
  const limits = GROUP_MARKER_FINISH_LIMITS;
  const onFinish = (patch, label) =>
    onEdit(mark.id, { ...(edit || { mode: "stock" }), ...patch }, label);
  const resetFinish = () => {
    if (!edit) return;
    const {
      scale: _scale,
      opacity: _opacity,
      outline: _outline,
      tint: _tint,
      ...rest
    } = edit;
    onEdit(mark.id, rest.mode === "stock" ? null : rest, "Размер метки");
  };
  const count = 3 + (outline ? 2 : 0) + (mode === "image" ? 1 : 0);
  return (
    <V1Fine count={count} columns={2} defaultOpen>
      <Slider
        label={tr("Размер")}
        value={finish.scale ?? limits.scale.fallback}
        min={limits.scale.min}
        max={limits.scale.max}
        step={limits.scale.step}
        unit="%"
        onChange={(value) => onFinish({ scale: value }, "Размер метки")}
      />
      <Slider
        label={tr("Непрозрачность")}
        value={finish.opacity ?? limits.opacity.fallback}
        min={limits.opacity.min}
        max={limits.opacity.max}
        step={limits.opacity.step}
        unit="%"
        onChange={(value) => onFinish({ opacity: value }, "Прозрачность метки")}
      />
      <V1Field label={tr("Обводка")} wide>
        <SegmentedControl
          label={tr("Обводка")}
          size="sm"
          value={outline?.kind || "none"}
          options={[
            { value: "none", label: tr("Нет") },
            { value: "outline", label: tr("Обводка") },
            { value: "glow", label: tr("Свечение") },
          ]}
          onChange={(kind) =>
            onFinish(
              {
                outline:
                  kind === "none"
                    ? null
                    : {
                        kind,
                        color: outlineColourFor(kind, outline),
                        width: outline?.width || limits.outline.fallback,
                      },
              },
              "Обводка метки",
            )
          }
        />
      </V1Field>
      {outline ? (
        <>
          <V1Field label={tr("Цвет обводки")} wide>
            <ColorSwatches
              label={tr("Цвет обводки")}
              colours={OUTLINE_SWATCHES}
              value={outline.color}
              onChange={(color) =>
                color &&
                onFinish({ outline: { ...outline, color } }, "Цвет обводки")
              }
            />
          </V1Field>
          <Slider
            label={tr("Ширина обводки")}
            value={outline.width}
            min={limits.outline.min}
            max={limits.outline.max}
            step={limits.outline.step}
            onChange={(width) =>
              onFinish({ outline: { ...outline, width } }, "Ширина обводки")
            }
          />
        </>
      ) : null}
      {mode === "image" ? (
        <V1Field label={tr("Цвет картинки")} wide>
          <ColorSwatches
            label={tr("Цвет тонировки")}
            colours={SWATCHES}
            auto="Как есть"
            value={finish.tint || null}
            onChange={(tint) =>
              onFinish({ tint: tint || null }, "Тонировка картинки")
            }
          />
        </V1Field>
      ) : null}
      {hasGroupMarkerFinish(edit) ? (
        <V1Field wide>
          <ActionRows
            actions={[
              {
                id: "reset-finish",
                label: tr("Сбросить размер и обводку"),
                onClick: resetFinish,
              },
            ]}
          />
        </V1Field>
      ) : null}
    </V1Fine>
  );
}

/* Тело строки метки: вид галереей, цвет, своя картинка, надпись и тонкая настройка. */
function MarkBody({
  mark,
  edit,
  preview,
  picture,
  pictureBusy,
  pictureError,
  animated,
  onEdit,
  onPicture,
  onText,
}) {
  useTr();
  const language = useUiLanguage();
  const fileRef = useRef(null);
  /* «Надпись», выбранная до первых слов: правки ещё нет, а вид уже выбран — строка не прыгает назад (как у прежней панели). */
  const [wantText, setWantText] = useState(false);
  const mode =
    edit?.mode === "text" || (wantText && (!edit || edit.mode === "stock"))
      ? "text"
      : edit?.mode || "stock";
  const finish = groupMarkerFinishOf(edit);
  const kept = Object.keys(finish).length ? { mode: "stock", ...finish } : null;
  const imageAsset = edit?.mode === "image" ? edit.asset : "";
  if (mode === "hidden")
    return (
      <>
        <p className="fx-hint">{tr("Метка скрыта в игре")}</p>
        <ActionRows
          actions={[
            {
              id: "show",
              label: tr("Показать метку"),
              onClick: () => onEdit(mark.id, null, "Как в игре"),
            },
          ]}
        />
      </>
    );
  const choose = (next) => {
    if (next === "text") {
      setWantText(true);
      if (edit && edit.mode !== "text") onEdit(mark.id, kept, "Надпись метки");
      return;
    }
    setWantText(false);
    if (next === "stock") onEdit(mark.id, kept, "Как в игре");
    else if (next === "colour")
      onEdit(
        mark.id,
        {
          mode: "colour",
          color: edit?.color || GROUP_MARKER_DEFAULT_COLOUR,
          ...finish,
        },
        "Цвет метки",
      );
    else if (next === "image" && imageAsset)
      onEdit(
        mark.id,
        {
          mode: "image",
          asset: imageAsset,
          name: edit.name || "",
          animated: edit.animated === true,
          ...finish,
        },
        "Картинка метки",
      );
  };
  /* Картинка плитки — рисунок метки в кадре, у выбранного вида; у остальных — значок вида, не нарисованный образец. */
  const shown = (id) => (id === mode ? preview || "" : "");
  const items = [
    {
      id: "stock",
      label: tr("Как в игре"),
      image: shown("stock"),
      icon: <Glyph id={mark.id} />,
    },
    {
      id: "colour",
      label: tr("Свой цвет"),
      image: shown("colour"),
      icon: <Palette aria-hidden="true" />,
    },
    ...(imageAsset
      ? [
          {
            id: "image",
            label: tr("Своя картинка"),
            image: shown("image"),
            icon: <ImageSquare aria-hidden="true" />,
          },
        ]
      : []),
    ...(mark.overlay
      ? []
      : [
          {
            id: "text",
            label: tr("Надпись"),
            image: shown("text"),
            icon: <TextT aria-hidden="true" />,
          },
        ]),
  ];
  const onClearText = (id) => onEdit(id, kept, "Надпись метки");
  return (
    <>
      <V1Gallery
        label={tr("Вид метки")}
        own={{
          label: tr("своя картинка"),
          disabled: pictureBusy,
          onClick: () => fileRef.current?.click(),
        }}
        items={items}
        value={mode}
        onChange={choose}
      />
      <input
        ref={fileRef}
        className="lamp-picture-input"
        type="file"
        accept={GROUP_MARKER_PICTURE_TYPES.join(",")}
        aria-label={tr("Своя картинка метки")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPicture?.(mark.id, file);
        }}
      />
      {mode === "stock" || mode === "colour" ? (
        <V1Field label={tr("Цвет")}>
          <ColorSwatches
            label={tr("Цвет метки")}
            colours={SWATCHES}
            auto="Как в игре"
            value={mode === "colour" ? edit?.color || null : null}
            onChange={(color) =>
              color
                ? onEdit(
                    mark.id,
                    { mode: "colour", color, ...finish },
                    "Цвет метки",
                  )
                : onEdit(mark.id, kept, "Как в игре")
            }
          />
        </V1Field>
      ) : null}
      {mode === "text" ? (
        <TextSection
          key={mark.id}
          mark={mark}
          edit={edit}
          pictureError={pictureError}
          onText={onText}
          onClear={onClearText}
        />
      ) : null}
      {mode === "image" ? (
        <div className="lamp-picture-row">
          <span className="lamp-note">
            {pictureError
              ? pictureError
              : picture
                ? edit.name || tr("Своя картинка выбрана")
                : tr(
                    "Своей картинки нет на этом компьютере — выберите файл заново",
                  )}
          </span>
          <Button
            variant="ghost"
            size="sm"
            icon={<UploadSimple />}
            disabled={pictureBusy}
            onClick={() => fileRef.current?.click()}
          >
            {pictureBusy ? tr("Читаем…") : tr("Другая картинка")}
          </Button>
        </div>
      ) : null}
      {mode !== "image" && pictureError ? (
        <p className="fx-hint">{pictureError}</p>
      ) : null}
      {mode === "image" && animated ? (
        <p className="fx-hint">
          {mark.overlay
            ? edit?.strip
              ? gifPlaysText(language, edit.frames)
              : tr(
                  "Кадры гифки здесь не прочитались — в игру уедет первый кадр.",
                )
            : tr(
                "Это гифка: лист метки в игре — одна картинка, анимации у такой метки нет, в игру уедет первый кадр.",
              )}
        </p>
      ) : null}
      {mark.overlay ? null : (
        <FinishFine mark={mark} edit={edit} mode={mode} onEdit={onEdit} />
      )}
    </>
  );
}

/**
 * `project` — работа; `open`, `onOpen` — раскрытая строка (метка — та, что в кадре); `markId` — метка в кадре; `previews` — рисунки меток
 * (`Map(id → адрес)`); `picture`, `pictureBusy`, `pictureError`, `animated` — своя картинка метки в кадре; `gameFound`, `failure` — листы
 * игры под окном; `changed` — сколько меток правлено; `stock` — работа как в игре; `onEdit`, `onPicture`, `onText`, `onPreset`,
 * `onStandard` — прежние правки; `onAllColour(colour)` — все метки одним цветом.
 */
export default function GroupMarkersLayersV1({
  project,
  open,
  onOpen,
  markId,
  previews,
  picture = null,
  pictureBusy = false,
  pictureError = "",
  animated = false,
  gameFound = false,
  failure = "",
  changed = 0,
  stock = false,
  onEdit,
  onPicture,
  onText,
  onPreset,
  onStandard,
  onAllColour,
}) {
  useTr();
  const matching = matchingGroupMarkersPreset(project);
  const shared = sharedColour(project);
  const look = stock ? STANDARD : matching || null;
  return (
    <>
      {gameFound ? null : (
        <p className="fx-hint">
          {`${tr("Листов меток из вашей игры под окном нет — рисунки ниже нарисованы Astral, а не взяты из вашей GTA V.")}${failure ? ` (${failure})` : ""}`}
        </p>
      )}
      <V1Layers
        title={tr("Слои")}
        open={open}
        onOpenChange={onOpen}
        className="group-markers-layers-v1"
        footer={
          <V1ResetBar
            changed={changed}
            onResetAll={stock ? undefined : onStandard}
          />
        }
      >
        <V1AllAtOnce
          summary={[
            tr("Все метки одним цветом"),
            tr("Один вид на все метки"),
          ].join(" · ")}
          applied={Boolean(shared || matching)}
        >
          <V1Gallery
            label={tr("Один вид на все метки")}
            items={[
              {
                id: STANDARD,
                label: tr("Как в игре"),
                title: tr("Все метки — как в игре одним шагом."),
                icon: <MapPin aria-hidden="true" />,
              },
              ...GROUP_MARKERS_PRESETS.map((preset) => ({
                id: preset.id,
                label: tr(preset.label),
                title: tr(preset.note),
                image: (
                  <PresetMarks
                    marks={preset.colours.map((colour, index) => ({
                      key: `${preset.id}-${index}`,
                      colour,
                      label: tr("Цвет"),
                    }))}
                  />
                ),
              })),
            ]}
            value={look}
            onChange={(id) => {
              if (id === STANDARD) {
                if (!stock) onStandard();
                return;
              }
              const preset = GROUP_MARKERS_PRESETS.find(
                (item) => item.id === id,
              );
              if (preset) onPreset(preset);
            }}
          />
          <V1Field label={tr("Все метки одним цветом")}>
            <ColorSwatches
              label={tr("Все метки одним цветом")}
              colours={SWATCHES}
              value={shared}
              onChange={(colour) => colour && onAllColour(colour)}
            />
          </V1Field>
        </V1AllAtOnce>
        <V1Divider />
        {GROUP_MARKER_GROUPS.filter((group) =>
          EDITOR_GROUP_MARKERS.some((item) => item.group === group.id),
        ).map((group) => (
          <V1Group key={group.id} title={tr(group.label)}>
            {EDITOR_GROUP_MARKERS.filter((item) => item.group === group.id).map(
              (mark) => {
                const edit = project.marks[mark.id] || null;
                const hidden = edit?.mode === "hidden";
                return (
                  <V1Row
                    key={mark.id}
                    id={mark.id}
                    title={tr(mark.label)}
                    meta={markState(edit) || null}
                    tooltip={
                      mark.note
                        ? `${tr(mark.label)} — ${tr(mark.note)}`
                        : undefined
                    }
                    thumb={previews?.get(mark.id) || <Glyph id={mark.id} />}
                    swatch={edit?.mode === "colour" ? edit.color : null}
                    state={hidden ? "hidden" : null}
                    changed={Boolean(edit)}
                    menu={{
                      onColor: () => onOpen(mark.id),
                      onReset: edit
                        ? () => onEdit(mark.id, null, "Как в игре")
                        : undefined,
                      stock: true,
                      hidden,
                      onHide: () =>
                        onEdit(mark.id, { mode: "hidden" }, "Убрать метку"),
                      onShow: () => onEdit(mark.id, null, "Как в игре"),
                    }}
                  >
                    <MarkBody
                      mark={mark}
                      edit={edit}
                      preview={previews?.get(mark.id) || ""}
                      picture={mark.id === markId ? picture : null}
                      pictureBusy={pictureBusy}
                      pictureError={mark.id === markId ? pictureError : ""}
                      animated={mark.id === markId ? animated : false}
                      onEdit={onEdit}
                      onPicture={onPicture}
                      onText={onText}
                    />
                  </V1Row>
                );
              },
            )}
          </V1Group>
        ))}
      </V1Layers>
    </>
  );
}
