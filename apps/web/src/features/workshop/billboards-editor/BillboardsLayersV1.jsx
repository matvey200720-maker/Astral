/*
 * Билборды в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/billboards/V1*.png`). Прежняя панель (`BillboardsInspector`, рейка «Все щиты · Один щит · Рисунок ·
 * Шаблоны») не тронута: этот вид включает `workshopV1Enabled()` у входа в `BillboardsStudio`.
 *
 * Слои: «Всё сразу» (одна картинка или готовый набор на все щиты, все щиты одним цветом, сделать все одинаковыми), взятый щит
 * (все такие или только выбранный, картинка, цвет, тонкая настройка, где стоят), отмеченные щиты (картинка отмеченным, как у
 * всех) и рисунок на щите. Шаблонов нет: бывшие наборы — плитками «Всё сразу» и галереи «Картинка».
 *
 * Выделение на кадре: щит — один из многих, тонкий контур, пока открыта его строка; «Всё сразу» и прочее — без подсветки.
 */

import {
  BILLBOARDS_PRESETS,
  BILLBOARD_SHIELD_IDS,
  billboard,
  billboardDrawingHas,
  billboardIsOwn,
  billboardLookIsStock,
  billboardLookOf,
  billboardRecommendedPixels,
  changedBillboards,
  matchingBillboardsPreset,
} from "@modovik/climb-contract/recolor/billboards";
import Button from "../../../components/ui/Button.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import {
  CheckSquare,
  ImageSquare,
  PaintBrush,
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
import { useFilePick } from "../building-editor/building-v1-bits.jsx";
import { HANGAR_EMBLEM_ACCEPT } from "../hangar-editor/hangar-emblem.js";
import { useStudioLive } from "../texture-studio/StudioLive.jsx";
import {
  ALL_PIXELS,
  WhereRows,
  saveAndAnnounce,
} from "./BillboardsInspector.jsx";
import {
  BillboardDrawV1,
  BillboardLookV1,
  billboardFillItems,
} from "./billboards-v1-look.jsx";
import {
  billboardStudioSurface,
  billboardsAllSurface,
} from "./billboards-studio.js";
import {
  BILLBOARD_SWATCHES,
  boardLabelText,
  boardsText,
  lookText,
  trFill,
} from "./billboards-text.js";
import { tr, useTr } from "../../../locales/ui.js";
import { V1HelpRow } from "../v1-world/row-parts-v1.jsx";

/** Правило выделения на кадре: щит — один из многих (тонкий контур), пока открыта его строка; остальное — без подсветки. */
export const billboardsV1Selection = (row) =>
  row === "board" ? "outline" : "none";

/** Инструмент прежнего вида, который держит раскрытая строка: кадр рисунка, щит в руке или облик всех. */
export const billboardsV1Tool = (row) =>
  row === "draw"
    ? "draw"
    : row === "board" || row === "group"
      ? "board"
      : "all";

const PRESET_BY_ID = new Map(
  BILLBOARDS_PRESETS.map((preset) => [preset.id, preset]),
);

/* Готовые наборы «Всё сразу»: «Как в игре» и заливки — плитками; свои картинки — первой плиткой «+ Своя картинка». */
function allItems(project) {
  const image = project.all.mode === "image" && project.all.image.asset;
  return [
    {
      id: "game",
      label: tr("Как в игре"),
      title: tr(PRESET_BY_ID.get("game")?.description || ""),
      icon: <ImageSquare aria-hidden="true" />,
    },
    ...(image
      ? [
          {
            id: "image",
            label: (
              <span data-audit-ignore="caps">
                {project.all.image.name || tr("Своя картинка")}
              </span>
            ),
            icon: <ImageSquare aria-hidden="true" />,
          },
        ]
      : []),
    ...billboardFillItems(),
  ];
}

/* Своя картинка из файла: сохранить (гифка тоже) и отдать облику. */
function usePicturePick(apply, onNotice, label) {
  return useFilePick(
    HANGAR_EMBLEM_ACCEPT,
    (file) => saveAndAnnounce(file, onNotice, apply),
    label,
  );
}

/**
 * Панель слоёв билбордов (вид V1).
 * - `open` / `onOpen(id | null)` — раскрытая строка (её держит студия: по ней инструмент кадра и правило выделения).
 * - остальное — прежние правки студии: `onAll`, `onBoard`, `onOwn`, `onFollow`, `onStock`, `onClearOwn`, `onPreset`, `onStandard`,
 *   `onSelect`, `picked` / `onPick` / `onGroup`, `brush` / `onBrush` / `onClearDrawing`, `searchKey`.
 */
export default function BillboardsLayersV1(props) {
  useTr();
  const { project, boardId, open, onOpen, onNotice } = props;
  const live = useStudioLive();
  const board = billboard(boardId);
  const own = billboardIsOwn(project, boardId);
  const owned = Object.keys(project.boards).length;
  const ids = Array.from(props.picked || []);
  const look = billboardLookOf(project, boardId);
  const drawn = billboardDrawingHas(look.drawing);
  const preset = matchingBillboardsPreset(project);
  const allChanged = !billboardLookIsStock(project.all);
  const changed = changedBillboards(project).length;
  const total = BILLBOARD_SHIELD_IDS.length;

  const allPick = usePicturePick(
    (saved) =>
      props.onAll(
        { mode: "image", image: saved },
        `${tr("Все щиты")}: ${tr("картинка")}`,
      ),
    onNotice,
    tr("Одна картинка на все щиты"),
  );
  const groupPick = usePicturePick(
    (saved) => props.onGroup(ids, "image", saved),
    onNotice,
    tr("Своя картинка на отмеченные"),
  );

  const onAllTile = (id) => {
    if (id === "image")
      props.onAll({ mode: "image" }, `${tr("Все щиты")}: ${tr("картинка")}`);
    else if (PRESET_BY_ID.has(id)) props.onPreset(PRESET_BY_ID.get(id));
  };
  const lookProps = own
    ? {
        name: board?.label || "",
        place: boardLabelText(board),
        look,
        stockBoard: board,
        pixels: billboardRecommendedPixels(board),
        studio: () => billboardStudioSurface(board, { live }),
        onChange: (patch, label) => props.onBoard(boardId, patch, label),
      }
    : {
        name: "Все щиты",
        place: tr("все щиты"),
        look: project.all,
        stockBoard: board,
        pixels: ALL_PIXELS,
        varied: true,
        studio: () => billboardsAllSurface({ live }),
        onChange: props.onAll,
      };
  const boardTitle = `${tr("Щит")} · ${boardLabelText(board)}`;

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed || allChanged ? props.onStandard : undefined}
        />
      }
    >
      {allPick.node}
      {groupPick.node}
      <V1AllAtOnce
        summary={`${tr("Одна картинка на все щиты")} · ${tr("Все щиты одним цветом")}`}
        applied={allChanged}
      >
        <V1Gallery
          label={tr("Одна картинка на все щиты")}
          own={{
            label: tr("Своя картинка"),
            onClick: allPick.open,
            disabled: allPick.busy,
          }}
          items={allItems(project)}
          value={
            project.all.mode === "image" && project.all.image.asset && !owned
              ? "image"
              : preset
          }
          onChange={onAllTile}
        />
        <V1Field label={tr("Все щиты одним цветом")}>
          <ColorSwatches
            label={tr("Все щиты одним цветом")}
            colours={BILLBOARD_SWATCHES}
            value={project.all.mode === "colour" ? project.all.colour : null}
            onChange={(colour) =>
              colour &&
              props.onAll(
                { mode: "colour", colour },
                `${tr("Все щиты")}: ${tr("цвет")}`,
              )
            }
          />
        </V1Field>
        {owned > 0 ? (
          <V1Field
            label={tr("Свои правки щитов")}
            note={trFill("Щиты со своим видом ({0}) станут как все", owned)}
          >
            <Button size="sm" variant="secondary" onClick={props.onClearOwn}>
              {tr("Сделать все щиты одинаковыми")}
            </Button>
          </V1Field>
        ) : null}
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Щиты")}>
        <V1HelpRow
          id="board"
          title={boardTitle}
          help={tr(
            "Щелчок по строке — щит в кадре, флажок — в группу для одного облика.",
          )}
          meta={
            own
              ? lookText(look) || tr("свой облик")
              : `${tr("Как у всех щитов")}${allChanged ? ` · ${lookText(project.all)}` : ""}`
          }
          thumb={<ImageSquare aria-hidden="true" />}
          count={own ? null : total}
          changed={own}
          menu={{
            onColor: () => onOpen("board"),
            onReset: own ? () => props.onFollow(boardId) : undefined,
          }}
        >
          <SegmentedControl
            label={tr("Какие щиты")}
            size="sm"
            options={[
              { value: "all", label: trFill("Все такие ×{0}", total) },
              { value: "board", label: tr("Только выбранный") },
            ]}
            value={own ? "board" : "all"}
            onChange={(scope) =>
              scope === "board"
                ? props.onOwn(boardId, true)
                : props.onFollow(boardId)
            }
          />
          <BillboardLookV1
            key={own ? `board:${boardId}` : "all"}
            {...lookProps}
            onNotice={onNotice}
          />
          <WhereRows
            project={project}
            boardId={boardId}
            picked={props.picked}
            onPick={props.onPick}
            onGroup={props.onGroup}
            onSelect={props.onSelect}
            onNotice={onNotice}
            searchKey={props.searchKey}
            noGroup
          />
        </V1HelpRow>
        {ids.length > 0 ? (
          <V1Row
            id="group"
            title={tr("Отмеченные щиты")}
            meta={boardsText(ids.length)}
            thumb={<CheckSquare aria-hidden="true" />}
            count={ids.length}
            menu={{
              onReset: () => props.onGroup(ids, "clear"),
              onRemove: () => props.onPick(new Set()),
            }}
          >
            <V1Gallery
              label={tr("Картинка отмеченным")}
              own={{
                label: tr("Своя картинка"),
                onClick: groupPick.open,
                disabled: groupPick.busy,
              }}
              items={
                board
                  ? [
                      {
                        id: "copy",
                        label: tr("Облик этого щита"),
                        title: tr("Облик этого щита — на отмеченные"),
                        icon: <ImageSquare aria-hidden="true" />,
                      },
                    ]
                  : []
              }
              onChange={() => props.onGroup(ids, "copy")}
            />
            <V1Field label={tr("Отмеченным")}>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => props.onGroup(ids, "clear")}
              >
                {tr("Как у всех")}
              </Button>
            </V1Field>
          </V1Row>
        ) : null}
      </V1Group>
      <V1Group title={tr("Рисунок")}>
        <V1Row
          id="draw"
          title={tr("Рисунок на щите")}
          meta={
            drawn
              ? trFill("Шагов: {0}", look.drawing.ops.length)
              : tr("Кисть и текст")
          }
          thumb={<PaintBrush aria-hidden="true" />}
          changed={drawn}
          menu={{ onReset: drawn ? props.onClearDrawing : undefined }}
        >
          <BillboardDrawV1
            project={project}
            boardId={boardId}
            brush={props.brush}
            onBrush={props.onBrush}
            onClear={props.onClearDrawing}
          />
        </V1Row>
      </V1Group>
    </V1Layers>
  );
}
