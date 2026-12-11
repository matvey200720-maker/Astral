/*
 * Баннеры на зданиях в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/banners/V1*.png`). Прежняя панель (`BannersInspector`, инструмент «Полотно») не тронута: этот вид
 * включает `workshopV1Enabled()` у входа в `BannersStudio`.
 *
 * Слои: «Всё сразу» для здания в кадре (одна картинка или заливка на все полотна, все полотна одним цветом, как в игре) и полотна
 * здания строками — у каждого картинка, цвет и тонкая настройка, как у щита «Билбордов» (`BillboardLookV1`). Здание выбирают над
 * кадром, как прежде. Выделение на кадре: полотно — одно из многих, тонкий контур, пока открыта его строка.
 */

import { bannerSite } from "@modovik/climb-contract/recolor/banner-sites";
import {
  billboard,
  billboardLookOf,
  billboardRecommendedPixels,
} from "@modovik/climb-contract/recolor/billboards";
import Button from "../../../components/ui/Button.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import { ImageSquare } from "../../../components/ui/icons.jsx";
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
import { saveAndAnnounce } from "../billboards-editor/BillboardsInspector.jsx";
import {
  BillboardLookV1,
  billboardFillItems,
  billboardFillPatch,
  billboardLookTile,
} from "../billboards-editor/billboards-v1-look.jsx";
import { billboardStudioSurface } from "../billboards-editor/billboards-studio.js";
import {
  BILLBOARD_SWATCHES,
  boardLabelText,
  sizeText,
} from "../billboards-editor/billboards-text.js";
import { HANGAR_EMBLEM_ACCEPT } from "../hangar-editor/hangar-emblem.js";
import { useStudioLive } from "../texture-studio/StudioLive.jsx";
import {
  KIND_WORDS,
  bannersText,
  canvasNotes,
  isStockLook,
  rowTitleOf,
  stateText,
} from "./BannersInspector.jsx";
import { bannerKindOf } from "@modovik/climb-contract/recolor/banner-sites";
import { tr, useTr } from "../../../locales/ui.js";

/** Строка полотна: `board:<id>`. */
export const bannerRowOf = (id) => `board:${id}`;
/** Полотно раскрытой строки или `null`. */
export const bannerOfRow = (row) =>
  typeof row === "string" && row.startsWith("board:") ? row.slice(6) : null;
/** Правило выделения на кадре: полотно — одно из многих (тонкий контур); «Всё сразу» — без подсветки. */
export const bannersV1Selection = (row) =>
  bannerOfRow(row) ? "outline" : "none";

/* Одинаковый облик у всех полотен здания — для галереи «Всё сразу». */
function siteTile(project, boards) {
  const tiles = boards.map((id) =>
    billboardLookTile(billboardLookOf(project, id)),
  );
  if (tiles.some((tile) => tile !== tiles[0])) return null;
  return tiles[0] === "image" ? null : tiles[0];
}

/**
 * Панель слоёв баннеров (вид V1).
 * - `siteId`, `project`, `boardId` — здание, работа (общая с «Билбордами») и взятое полотно.
 * - `open` / `onOpen(id | null)` — раскрытая строка (её держит студия: по ней взятое полотно и правило выделения).
 * - `onBoard(id, patch, шаг)`, `onBoardStock(id)`, `onApplyAll()`, `onSiteStock()`, `onSiteLook(облик, шаг)`, `removedChanged`,
 *   `onRemovedStock()` — прежние правки студии.
 */
export default function BannersLayersV1({
  siteId,
  project,
  boardId,
  open,
  onOpen,
  onBoard,
  onBoardStock,
  onApplyAll,
  onSiteStock,
  onSiteLook,
  removedChanged = 0,
  onRemovedStock = null,
  onNotice,
  sheetsUnread = false,
}) {
  useTr();
  const live = useStudioLive();
  const site = bannerSite(siteId);
  const boards = site?.boards || [];
  const changed = boards.filter((id) => !isStockLook(project, id)).length;
  const siteName = tr(site?.label || "");

  const picker = useFilePick(
    HANGAR_EMBLEM_ACCEPT,
    (file) =>
      saveAndAnnounce(file, onNotice, (image) =>
        onSiteLook(
          { mode: "image", fit: "cover", image },
          `${siteName}: ${tr("картинка")}`,
        ),
      ),
    tr("Одна картинка на все полотна"),
  );
  const onAllTile = (id) => {
    if (id === "standard") return onSiteStock();
    const patch = billboardFillPatch(id);
    if (patch) onSiteLook(patch, `${siteName}: ${tr("заливка")}`);
  };

  return (
    <V1Layers
      title={tr("Слои")}
      count={boards.length}
      open={open}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed ? onSiteStock : undefined}
        />
      }
    >
      {picker.node}
      <V1AllAtOnce
        summary={`${tr("Одна картинка на все полотна")} · ${tr("Все полотна одним цветом")}`}
        applied={changed > 0}
      >
        <V1Gallery
          label={tr("Одна картинка на все полотна")}
          own={{
            label: tr("Своя картинка"),
            onClick: picker.open,
            disabled: picker.busy,
          }}
          items={[
            {
              id: "standard",
              label: tr("Как в игре"),
              icon: <ImageSquare aria-hidden="true" />,
            },
            ...billboardFillItems(),
          ]}
          value={siteTile(project, boards)}
          onChange={onAllTile}
        />
        <V1Field label={tr("Все полотна одним цветом")}>
          <ColorSwatches
            label={tr("Все полотна одним цветом")}
            colours={BILLBOARD_SWATCHES}
            value={null}
            onChange={(colour) =>
              colour &&
              onSiteLook(
                { mode: "colour", colour },
                `${siteName}: ${tr("цвет")}`,
              )
            }
          />
        </V1Field>
        {removedChanged > 0 && onRemovedStock ? (
          <V1Field label={tr("Убранные из меню полотна")}>
            <Button size="sm" variant="secondary" onClick={onRemovedStock}>
              {tr("Убранные из меню полотна — как в игре")}
            </Button>
          </V1Field>
        ) : null}
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={siteName} note={bannersText(boards.length)}>
        {boards.map((id) => {
          const board = billboard(id);
          if (!board) return null;
          const own = !isStockLook(project, id);
          const title = rowTitleOf(board);
          return (
            <V1Row
              key={id}
              id={bannerRowOf(id)}
              title={title}
              meta={own ? stateText(project, id) : tr("как в игре")}
              tooltip={`${title} — ${tr(KIND_WORDS[bannerKindOf(id)])} · ${sizeText(board)}`}
              thumb={<ImageSquare aria-hidden="true" />}
              changed={own}
              menu={{
                onColor: () => onOpen(bannerRowOf(id)),
                onReset: own ? () => onBoardStock(id) : undefined,
              }}
            >
              <BillboardLookV1
                key={id}
                name={boardLabelText(board)}
                look={billboardLookOf(project, id)}
                pixels={billboardRecommendedPixels(board)}
                stockBoard={board}
                studio={() => billboardStudioSurface(board, { live })}
                notes={canvasNotes(board, sheetsUnread)}
                onChange={(patch, label) => onBoard(id, patch, label)}
                onNotice={onNotice}
              />
              {boards.length > 1 && id === boardId ? (
                <V1Field
                  label={tr("Все полотна здания")}
                  note={bannersText(boards.length)}
                >
                  <Button size="sm" variant="secondary" onClick={onApplyAll}>
                    {tr("Этот вид — на все полотна здания")}
                  </Button>
                </V1Field>
              ) : null}
            </V1Row>
          );
        })}
      </V1Group>
    </V1Layers>
  );
}
