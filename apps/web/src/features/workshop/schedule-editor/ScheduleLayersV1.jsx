/*
 * Расписание в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/schedule/V1*.png`). Прежняя панель (`ScheduleInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `ScheduleStudio`.
 *
 * Слои: «Всё сразу» — один облик на всё табло (готовые виды плитками-снимками табло, бывшие «Шаблоны»), все буквы одним цветом,
 * прозрачность табло, «как на сервере»; «Табло» — заголовок, цвета, раскладка и места; «Строки табло» — каждая строка строкой
 * со значком: под ней название, время, значок галереей («+ Своя картинка» первой), студия; «⋯» — вернуть как на сервере, выделить,
 * выше, ниже, копия, удалить; скрыть и показать строку — глаз в строке. Строк на табло много и строку берут щелчком в кадре — у кадра тонкая обводка
 * (`selection="outline"` у каркаса).
 */

import { useEffect, useState } from "react";
import {
  SCHEDULE_ASTRAL_ICONS,
  SCHEDULE_COLUMN_CHOICES,
  SCHEDULE_ICONS,
  SCHEDULE_ICON_IMAGE,
  SCHEDULE_ICON_NONE,
  SCHEDULE_LIMITS,
  SCHEDULE_MAX_ROWS,
  SCHEDULE_PLACES,
  SCHEDULE_PRESETS,
  SCHEDULE_SERVER_COLOURS,
  SCHEDULE_SERVER_OPACITY,
  applySchedulePreset,
  findScheduleAstralIcon,
  createScheduleProject,
  matchingSchedulePreset,
  scheduleIconKind,
  scheduleStockRow,
} from "@modovik/climb-contract/recolor/schedule";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import TextField from "../../../components/ui/TextField.jsx";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ListBullets,
  MapPin,
  Palette,
  Plus,
  Prohibit,
  Star,
  TextAa,
} from "../../../components/ui/icons.jsx";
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
import { useFilePick } from "../building-editor/building-v1-bits.jsx";
import { FontControls } from "../emblem/EmblemSection.jsx";
import {
  HANGAR_EMBLEM_ACCEPT,
  convertedImageText,
  saveHangarEmblem,
  useHangarEmblemUrl,
} from "../hangar-editor/hangar-emblem.js";
import StudioPictureButton from "../texture-studio/StudioPictureButton.jsx";
import { useStudioLive } from "../texture-studio/StudioLive.jsx";
import { scheduleIconSurface } from "./schedule-studio.js";
import { scheduleTileImage } from "./schedule-sheet.js";
import {
  COLOUR_FIELDS,
  OPACITY_FIELDS,
  SCHEDULE_SWATCHES,
  layoutText,
  percentText,
  rowTitle,
} from "./schedule-text.js";
import { useIconThumb } from "./schedule-thumbs.js";
import ScheduleTimeField from "./ScheduleTimeField.jsx";
import { tr, useTr } from "../../../locales/ui.js";

/* Как у сервера: то, к чему возвращают «Вернуть как было» и «Вернуть всё». */
const SERVER = createScheduleProject();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const TITLE_KEYS = Object.freeze([
  "title",
  "font",
  "fontAsset",
  "fontName",
  "letters",
  "upper",
]);
const rowsAreServer = (project) =>
  same(project.rows, SERVER.rows) && project.columns === SERVER.columns;
const COLUMN_OPTIONS = () =>
  SCHEDULE_COLUMN_CHOICES.map((value) => ({
    value,
    label: value === "auto" ? tr("Авто") : String(value),
  }));
const LETTERS = Object.freeze(["title", "text", "time"]);

/** Значок строки картинкой: значок сервера или Astral, своя картинка; без значка — пусто. */
function IconImage({ id, asset = "" }) {
  const thumb = useIconThumb(asset ? "" : id);
  const own = useHangarEmblemUrl(asset);
  const url = asset ? own : thumb;
  return url ? (
    <img src={url} alt="" draggable={false} />
  ) : (
    <Prohibit aria-hidden="true" />
  );
}
/* Подпись значка строки на языке окна (у `iconLabel` имена значков — русские). */
function iconText(row) {
  if (row.icon === SCHEDULE_ICON_NONE) return tr("Без значка");
  if (row.icon === SCHEDULE_ICON_IMAGE)
    return row.image?.name || tr("Своя картинка");
  const astral = findScheduleAstralIcon(row.icon);
  if (astral) return `${tr(astral.label)} · Astral`;
  const server = SCHEDULE_ICONS.find((icon) => icon.id === row.icon);
  return server ? tr(server.label) : tr("Значок");
}
const rowThumb = (row) => {
  const kind = scheduleIconKind(row.icon);
  if (kind === "image") return <IconImage asset={row.image?.asset || ""} />;
  return kind === "server" || kind === "astral" ? (
    <IconImage id={row.icon} />
  ) : (
    <ListBullets aria-hidden="true" />
  );
};

/* Плитки готового облика — снимки табло с этими строками в этом облике (как у прежней полки шаблонов). */
function usePresetImages(project) {
  const key = JSON.stringify([
    project.title,
    project.rows,
    project.font,
    project.fontAsset || "",
    project.letters,
    project.upper,
  ]);
  const [images, setImages] = useState(() => new Map());
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      SCHEDULE_PRESETS.map(async (preset) => [
        preset.id,
        await scheduleTileImage(applySchedulePreset(project, preset.id)).catch(
          () => "",
        ),
      ]),
    )
      .then((pairs) => !cancelled && setImages(new Map(pairs)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // Плитки перерисовываются по строкам и шрифту работы (`key`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return images;
}

/** «Всё сразу»: готовый облик, буквы одним цветом, прозрачность, «как на сервере». */
function AllBody({
  project,
  presetProject,
  onPatch,
  onOpacity,
  onPreset,
  onRowsReset,
}) {
  useTr();
  const images = usePresetImages(presetProject);
  const letters = LETTERS.every(
    (key) => project.colours[key] === project.colours.title,
  )
    ? project.colours.title
    : null;
  return (
    <>
      <V1Gallery
        label={tr("Один облик на всё табло")}
        size="lg"
        items={SCHEDULE_PRESETS.map((preset) => ({
          id: preset.id,
          label: tr(preset.label),
          title: tr(preset.description),
          image: images.get(preset.id) || undefined,
          icon: images.get(preset.id) ? undefined : (
            <Palette aria-hidden="true" />
          ),
        }))}
        value={matchingSchedulePreset(project)}
        onChange={(id) => {
          const preset = SCHEDULE_PRESETS.find((item) => item.id === id);
          if (preset) onPreset(preset);
        }}
      />
      <V1Field label={tr("Все буквы одним цветом")}>
        <ColorSwatches
          label={tr("Все буквы одним цветом")}
          colours={SCHEDULE_SWATCHES}
          value={letters}
          onChange={(colour) =>
            colour &&
            onPatch(
              {
                colours: {
                  ...project.colours,
                  ...Object.fromEntries(LETTERS.map((key) => [key, colour])),
                },
              },
              tr("Все буквы одним цветом"),
            )
          }
        />
      </V1Field>
      <V1Fine
        title={tr("Прозрачность табло")}
        count={OPACITY_FIELDS.length}
        columns={2}
      >
        {OPACITY_FIELDS.map((field) => (
          <Slider
            key={field.key}
            label={tr(field.label)}
            value={project.opacity[field.key]}
            min={SCHEDULE_LIMITS.opacity[0]}
            max={SCHEDULE_LIMITS.opacity[1]}
            step={1}
            format={percentText}
            onChange={(value) => onOpacity(field.key, value)}
          />
        ))}
      </V1Fine>
      <ActionRows
        actions={[
          !same(project.opacity, SCHEDULE_SERVER_OPACITY) && {
            id: "opacity-server",
            label: tr("Прозрачность как на сервере"),
            onClick: () =>
              onPatch(
                { opacity: SCHEDULE_SERVER_OPACITY },
                "Прозрачность как на сервере",
              ),
          },
          project.glow !== SERVER.glow && {
            id: "glow-server",
            label: tr("Вернуть яркость как в игре"),
            onClick: () => onPatch({ glow: SERVER.glow }, "Свечение"),
          },
          !rowsAreServer(project) && {
            id: "rows-server",
            label: tr("Строки как на сервере"),
            title: tr(
              "Шестнадцать строк сервера на своих местах; цвета, шрифт и заголовок остаются",
            ),
            onClick: onRowsReset,
          },
        ]}
      />
    </>
  );
}

/** Заголовок табло: слова, шрифт табло, ширина букв, заглавными или как написано. */
function TitleBody({ project, onPatch, onNotice }) {
  useTr();
  const text = {
    font: project.font,
    ...(project.font === "custom"
      ? { fontAsset: project.fontAsset, fontName: project.fontName }
      : {}),
  };
  const edit = {
    patchText: (values, label) => {
      const font = values.font ?? project.font;
      onPatch(
        {
          font,
          ...(font === "custom"
            ? {
                fontAsset: values.fontAsset ?? project.fontAsset,
                fontName: values.fontName ?? project.fontName,
              }
            : {}),
        },
        label,
      );
    },
  };
  return (
    <>
      <TextField
        label={tr("Заголовок")}
        value={project.title}
        maxLength={SCHEDULE_LIMITS.title}
        placeholder={tr("Пусто — без заголовка")}
        onChange={(title) => onPatch({ title }, "Заголовок")}
      />
      <FontControls text={text} edit={edit} onNotice={onNotice} sourceRows />
      <V1Field label={tr("Буквы")}>
        <SegmentedControl
          label={tr("Буквы")}
          options={[
            { value: "as-written", label: tr("Как написано") },
            { value: "upper", label: tr("Заглавными буквами") },
          ]}
          value={project.upper ? "upper" : "as-written"}
          onChange={(value) =>
            onPatch(
              { upper: value === "upper" },
              value === "upper" ? tr("Заглавными буквами") : tr("Как написано"),
            )
          }
        />
      </V1Field>
      <V1Fine count={1} defaultOpen>
        <Slider
          label={tr("Ширина букв")}
          value={project.letters}
          min={SCHEDULE_LIMITS.letters[0]}
          max={SCHEDULE_LIMITS.letters[1]}
          step={1}
          format={percentText}
          onChange={(letters) => onPatch({ letters }, "Ширина букв")}
        />
      </V1Fine>
    </>
  );
}

/** Цвета табло: буквы, строки, само табло — образцами. */
function ColoursBody({ project, onColour }) {
  useTr();
  return COLOUR_FIELDS.map((field) => (
    <V1Field key={field.key} label={tr(field.label)}>
      <ColorSwatches
        label={tr(field.label)}
        colours={SCHEDULE_SWATCHES}
        value={project.colours[field.key]}
        onChange={(colour) => colour && onColour(field.key, colour)}
      />
    </V1Field>
  ));
}

/** Раскладка табло (колонки) и где стоят табло. */
function LayoutBody({ project, placeId, onColumns, onPlace }) {
  useTr();
  return (
    <>
      <V1Field label={tr("Колонки")} value={layoutText(project)}>
        <SegmentedControl
          label={tr("Колонки")}
          size="sm"
          options={COLUMN_OPTIONS()}
          value={project.columns}
          onChange={onColumns}
        />
      </V1Field>
      <V1Gallery
        label={tr("Где стоят")}
        items={SCHEDULE_PLACES.map((place) => ({
          id: place.id,
          label: tr(place.district),
          icon: <MapPin aria-hidden="true" />,
        }))}
        value={placeId}
        onChange={onPlace}
      />
    </>
  );
}

/** Строка табло: название, время, значок галереей, студия. */
function RowBody({ row, index, onRow, onNotice }) {
  useTr();
  const live = useStudioLive();
  const setImage = (image) =>
    onRow(
      index,
      { icon: SCHEDULE_ICON_IMAGE, image },
      `Строка ${index + 1}: своя картинка`,
    );
  const file = useFilePick(
    HANGAR_EMBLEM_ACCEPT,
    async (picked) => {
      try {
        const { converted, ...image } = await saveHangarEmblem(picked);
        setImage(image);
        if (converted) onNotice?.(convertedImageText(converted), "info");
      } catch (error) {
        onNotice?.(String(error?.message || error), "error");
      }
    },
    tr("Своя картинка строки"),
  );
  const icons = [
    {
      id: SCHEDULE_ICON_NONE,
      label: tr("Без значка"),
      icon: <Prohibit aria-hidden="true" />,
    },
    ...(row.image?.asset
      ? [
          {
            id: SCHEDULE_ICON_IMAGE,
            label: row.image.name || tr("Своя картинка"),
            image: <IconImage asset={row.image.asset} />,
          },
        ]
      : []),
    ...SCHEDULE_ICONS.map((icon) => ({
      id: icon.id,
      label: tr(icon.label),
      image: <IconImage id={icon.id} />,
    })),
    ...SCHEDULE_ASTRAL_ICONS.map((icon) => ({
      id: icon.id,
      label: tr(icon.label),
      image: <IconImage id={icon.id} />,
      badge: "Astral",
    })),
  ];
  return (
    <>
      {file.node}
      <TextField
        label={tr("Название")}
        value={row.text}
        maxLength={SCHEDULE_LIMITS.text}
        placeholder={tr("Например, ТАЙНИКИ")}
        onChange={(text) =>
          onRow(index, { text }, `Строка ${index + 1}: название`)
        }
      />
      <ScheduleTimeField
        value={row.time}
        onChange={(time) =>
          onRow(index, { time }, `Строка ${index + 1}: время`)
        }
      />
      <V1Gallery
        label={tr("Значок строки")}
        note={iconText(row)}
        own={{
          label: tr("Своя картинка"),
          title: tr("Своя картинка — PNG с прозрачным фоном встанет в квадрат"),
          onClick: file.open,
          disabled: file.busy,
        }}
        items={icons}
        value={row.icon}
        onChange={(icon) =>
          icon === SCHEDULE_ICON_IMAGE
            ? setImage(row.image)
            : onRow(index, { icon }, `Строка ${index + 1}: значок`)
        }
      />
      <V1Field label={tr("Студия")}>
        <StudioPictureButton
          getSurface={() => scheduleIconSurface({ index, live })}
          image={row.icon === SCHEDULE_ICON_IMAGE ? row.image : null}
          onImage={setImage}
          onNotice={onNotice}
          slug={`schedule-row-${index + 1}`}
        />
      </V1Field>
    </>
  );
}

/**
 * Панель слоёв расписания V1.
 * - `project` — нормализованная работа; `presetProject` — работа, переставшая меняться (снимки готового облика).
 * - `open` / `onOpen(id | null)` — открытая строка: `all`, `title`, `colours`, `layout` или `row:<номер>` (строка табло в кадре — обводкой).
 * - Остальное — те же действия, что у прежней панели: `onRow`, `onAdd`, `onRemove`, `onDuplicate`, `onMove`, `onRowReset`,
 *   `onRowsReset`, `onColumns`, `onPatch`, `onColour`, `onOpacity`, `onPreset`, `onReset` («Вернуть всё»), `onPlace`.
 */
export default function ScheduleLayersV1({
  project,
  presetProject = project,
  open,
  onOpen,
  onRow,
  onAdd,
  onRemove,
  onDuplicate,
  onMove,
  onRowReset,
  onRowsReset,
  onColumns,
  onPatch,
  onColour,
  onOpacity,
  onPreset,
  onReset,
  placeId,
  onPlace,
  onNotice,
}) {
  useTr();
  const count = project.rows.length;
  const titleChanged = TITLE_KEYS.some(
    (key) => !same(project[key], SERVER[key]),
  );
  const coloursChanged = !same(project.colours, SCHEDULE_SERVER_COLOURS);
  const layoutChanged = project.columns !== SERVER.columns;
  const allChanged =
    !same(project.opacity, SCHEDULE_SERVER_OPACITY) ||
    project.glow !== SERVER.glow;
  const rowChanged = (row, index) => {
    const stock = scheduleStockRow(index);
    return !stock || !same(row, { ...stock, hidden: false, accent: false });
  };
  const rowsChanged =
    count !== SERVER.rows.length || project.rows.some(rowChanged);
  const changed = [
    titleChanged,
    coloursChanged,
    layoutChanged,
    allChanged,
    rowsChanged,
  ].filter(Boolean).length;
  const full = count >= SCHEDULE_MAX_ROWS;
  const preset = matchingSchedulePreset(project);

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          idleText={tr("Как на сервере")}
          onResetAll={changed ? onReset : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Готовый облик · Буквы одним цветом · Прозрачность")}
        applied={Boolean(preset) && preset !== "server"}
      >
        <AllBody
          project={project}
          presetProject={presetProject}
          onPatch={onPatch}
          onOpacity={onOpacity}
          onPreset={onPreset}
          onRowsReset={onRowsReset}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Табло")}>
        <V1Row
          id="title"
          title={tr("Заголовок")}
          meta={
            project.title ? (
              <span data-audit-ignore="caps">{project.title}</span>
            ) : (
              tr("Пусто — без заголовка")
            )
          }
          thumb={<TextAa aria-hidden="true" />}
          swatch={project.colours.title}
          changed={titleChanged}
          state={project.title ? null : "hidden"}
          menu={{
            onColor: () => onOpen("colours"),
            onReset: titleChanged
              ? () =>
                  onPatch(
                    Object.fromEntries(
                      TITLE_KEYS.map((key) => [key, SERVER[key]]),
                    ),
                    tr("Заголовок как на сервере"),
                  )
              : undefined,
            stock: true,
            hidden: !project.title,
            onHide: () => onPatch({ title: "" }, "Заголовок"),
            onShow: () => onPatch({ title: SERVER.title }, "Заголовок"),
          }}
        >
          <TitleBody project={project} onPatch={onPatch} onNotice={onNotice} />
        </V1Row>
        <V1Row
          id="colours"
          title={tr("Цвета табло")}
          meta={tr("Буквы · Строки · Табло")}
          thumb={<Palette aria-hidden="true" />}
          swatch={project.colours.plate}
          changed={coloursChanged}
          menu={{
            onReset: coloursChanged
              ? () =>
                  onPatch(
                    { colours: SCHEDULE_SERVER_COLOURS },
                    "Цвета как на сервере",
                  )
              : undefined,
          }}
        >
          <ColoursBody project={project} onColour={onColour} />
        </V1Row>
        <V1Row
          id="layout"
          title={tr("Раскладка")}
          meta={layoutText(project)}
          thumb={<MapPin aria-hidden="true" />}
          changed={layoutChanged}
          menu={{
            onReset: layoutChanged
              ? () => onColumns(SERVER.columns)
              : undefined,
          }}
        >
          <LayoutBody
            project={project}
            placeId={placeId}
            onColumns={onColumns}
            onPlace={onPlace}
          />
        </V1Row>
      </V1Group>
      <V1Group title={tr("Строки табло")} note={layoutText(project)}>
        {project.rows.map((row, index) => {
          const title = rowTitle(row);
          const stock = scheduleStockRow(index);
          const edited = rowChanged(row, index);
          return (
            <V1Row
              key={`row-${index}`}
              id={`row:${index}`}
              title={title}
              /* Подпись строки — текст табло сервера как написан (часто прописными): данные, а не подпись Astral. */
              titleData
              tooltip={`${index + 1}. ${title}`}
              meta={[row.accent ? tr("выделена") : "", iconText(row)]
                .filter(Boolean)
                .join(" · ")}
              thumb={rowThumb(row)}
              changed={edited}
              visible={!row.hidden}
              onVisibleChange={(next) =>
                onRow(
                  index,
                  { hidden: !next },
                  next
                    ? `Строка ${index + 1} снова видна`
                    : `Строка ${index + 1} скрыта`,
                )
              }
              menu={{
                onReset: stock && edited ? () => onRowReset(index) : undefined,
                onRemove: () => onRemove(index),
                extra: [
                  {
                    value: "accent",
                    label: row.accent
                      ? tr("Без выделения")
                      : tr("Выделить строку"),
                    icon: <Star aria-hidden="true" />,
                    onSelect: () =>
                      onRow(
                        index,
                        { accent: !row.accent },
                        row.accent
                          ? `Строка ${index + 1} без выделения`
                          : `Строка ${index + 1} выделена`,
                      ),
                  },
                  index > 0 && {
                    value: "up",
                    label: tr("Выше"),
                    icon: <ArrowUp aria-hidden="true" />,
                    onSelect: () => onMove(index, -1),
                  },
                  index < count - 1 && {
                    value: "down",
                    label: tr("Ниже"),
                    icon: <ArrowDown aria-hidden="true" />,
                    onSelect: () => onMove(index, 1),
                  },
                  !full && {
                    value: "copy",
                    label: tr("Копия строки"),
                    icon: <Copy aria-hidden="true" />,
                    onSelect: () => onDuplicate(index),
                  },
                ].filter(Boolean),
              }}
            >
              <RowBody
                row={row}
                index={index}
                onRow={onRow}
                onNotice={onNotice}
              />
            </V1Row>
          );
        })}
        {full ? null : (
          <V1AddRow
            icon={<Plus aria-hidden="true" />}
            label={tr("Добавить строку")}
            onClick={() => onAdd()}
          />
        )}
      </V1Group>
    </V1Layers>
  );
}
