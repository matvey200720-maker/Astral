/*
 * Студия оружия в варианте 1 мастерской «на месте строки» (только альфа: `workshopV1Enabled()`, слово владельца 10.12.2026).
 *
 * Колонки инструментов нет: панель слева — список строк, разделы редактора — переключателем внизу панели («Модель и обвесы · Размер ·
 * Покраска · Наклейки»), кадр справа виден всегда. Строка раскрывается вниз, настройки под ней; «⋯» — Цвет · Вернуть как было · Удалить
 * (штатное — «Скрыть»); сверху раздела — «Всё сразу».
 *
 * Проводка у прежних панелей и у V1 одна: `panelOf(id)` студии отдаёт прежнюю панель раздела, а V1 берёт у неё те же свойства
 * (`panelOf(id).props`) — те же обработчики правок, истории и сцены. Прежний вид не меняется ни в чём.
 *
 * Лениво, своим куском: release его не грузит, лист V1 вместе с ним.
 */
import { Suspense, lazy } from "react";
import { ArrowLeft } from "../../../../ui/icons.jsx";
import SegmentedControl from "../../../../ui/SegmentedControl.jsx";
import { tr, useTr } from "../../../../../locales/ui.js";
import { V1Layers, V1Row } from "../../../../ui/v1/index.js";
import GunSizeV1 from "./GunSizeV1.jsx";
import "./gun-studio-v1.css";

const GunPaintV1 = lazy(() => import("./GunPaintV1.jsx"));
const GunPlaceV1 = lazy(() => import("./GunPlaceV1.jsx"));

/* Разделы V1 → прежние разделы студии: какой взят сейчас, решает прежнее состояние (`section`), своего у V1 нет. */
export const GUN_V1_SECTIONS = Object.freeze([
  {
    id: "model",
    label: "Модель и обвесы",
    head: "Модель и обвесы",
    tool: "view",
    owns: ["view", "attachments", "body"],
  },
  {
    id: "size",
    label: "Размер",
    head: "Размер и материал",
    tool: "size",
    owns: ["size"],
  },
  {
    id: "paint",
    label: "Покраска",
    head: "Покраска",
    tool: "templates",
    owns: ["paint", "patterns", "layers", "templates"],
  },
  {
    id: "place",
    label: "Наклейки",
    head: "Наклейки и надписи",
    tool: "stickers",
    owns: ["stickers", "text", "decorations"],
  },
]);

export function gunV1SectionOf(section) {
  return (
    GUN_V1_SECTIONS.find((item) => item.owns.includes(section)) ||
    GUN_V1_SECTIONS[0]
  );
}

export default function GunStudioV1(props) {
  useTr();
  const { section, onTool, onOpenPack, packName } = props;
  const current = gunV1SectionOf(section);
  const back = onOpenPack ? (
    <button
      type="button"
      className="gun-v1-back"
      onClick={onOpenPack}
      title={
        packName ? tr("К паку «{0}»").replace("{0}", packName) : tr("К паку")
      }
    >
      <ArrowLeft aria-hidden="true" />
      <span>
        {packName ? tr("к паку «{0}»").replace("{0}", packName) : tr("к паку")}
      </span>
    </button>
  ) : null;
  return (
    <div className="gun-v1" data-section={current.id}>
      <header className="gun-v1-head">
        <h2 title={tr(current.head)}>{tr(current.head)}</h2>
        {back}
      </header>
      <div className="gun-v1-body">
        {current.id === "size" ? (
          <GunSizeV1 {...props} />
        ) : current.id === "paint" ? (
          <Suspense fallback={null}>
            <GunPaintV1 {...props} />
          </Suspense>
        ) : current.id === "place" ? (
          <Suspense fallback={null}>
            <GunPlaceV1 {...props} />
          </Suspense>
        ) : (
          <GunModelV1 {...props} />
        )}
      </div>
      <nav className="gun-v1-sections" aria-label={tr("Разделы студии")}>
        <SegmentedControl
          size="sm"
          options={GUN_V1_SECTIONS.map((item) => ({
            value: item.id,
            label: tr(item.label),
          }))}
          value={current.id}
          onChange={(id) => {
            const next = GUN_V1_SECTIONS.find((item) => item.id === id);
            if (next && next.id !== current.id) onTool(next.tool);
          }}
        />
      </nav>
    </div>
  );
}

/*
 * «Модель и обвесы»: строка «Модель ствола» — галерея моделей (игра, каталог, другие ганпаки, «+ Своя модель»), «Куда поставить» ствол
 * игры; строка «Обвесы» — места ствола и их виды. Внутри строк — прежние органы целиком: ничего не вырезано.
 */
function GunModelV1({ section, onTool, panelOf, slotName, image, dock }) {
  const view = panelOf("view");
  const attachments = section === "attachments" ? panelOf("attachments") : null;
  const attachProps = panelOf("attachments")?.props?.attachments || null;
  const viewProps = view?.props || {};
  const active =
    (viewProps.variants || []).find(
      (entry) => entry.id === viewProps.activeModelId,
    ) || null;
  const stockEntry =
    (viewProps.variants || []).find((entry) => entry.source === "builtin") ||
    null;
  const open = section === "attachments" ? "attachments" : "model";
  const chosen = attachProps
    ? Object.keys(attachProps.selection || {}).length
    : 0;
  return (
    <V1Layers
      open={open}
      onOpenChange={(id) =>
        onTool(id === "attachments" ? "attachments" : "view")
      }
    >
      <V1Row
        id="model"
        title={tr("Модель ствола")}
        meta={[slotName, active ? tr(active.name || "") : ""]
          .filter(Boolean)
          .join(" · ")}
        thumb={image || null}
        changed={Boolean(active && stockEntry && active.id !== stockEntry.id)}
        menu={{
          onReset:
            stockEntry && active && active.id !== stockEntry.id
              ? () => viewProps.onSelect?.(stockEntry)
              : null,
        }}
      >
        {view}
        {dock ? <div className="gun-v1-dock">{dock}</div> : null}
      </V1Row>
      {attachProps ? (
        <V1Row
          id="attachments"
          title={tr("Обвесы")}
          meta={
            chosen
              ? tr("выбрано: {0}").replace("{0}", String(chosen))
              : tr("как в игре")
          }
          changed={chosen > 0}
          menu={{ onReset: chosen ? attachProps.onReset : null }}
        >
          {/* Панель обвесов приходит, когда раздел переключён на них; до того тело — пустая заглушка, иначе ядро считает строку
              нераскрываемой и она не отвечает на нажатие (альфа 155, п. 8). */}
          {attachments ?? <></>}
        </V1Row>
      ) : null}
    </V1Layers>
  );
}
