import { useState } from "react";
import {
  Cube,
  PaintBrush,
  Plus,
  Sticker,
  TextT,
} from "../../../../ui/icons.jsx";
import Button from "../../../../ui/Button.jsx";
import SegmentedControl from "../../../../ui/SegmentedControl.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Layers,
  V1Row,
} from "../../../../ui/v1/index.js";
import { currentUiLanguage, tr, useTr } from "../../../../../locales/ui.js";
import { pluralWord } from "../../../../../plural.js";
import { count, trKey } from "../gun-copy.js";
import { gunPartName } from "../part-names.js";
import "./wear-dress-v1.css";

/*
 * Покраска вещи «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/gear/clothing-paint/V1*.png`). Колонки инструментов нет — один список «Части вещи»:
 *
 * - «Вся вещь» сверху: готовый вид плитками (шаблоны, «Случайный», вещи каталога), «Сменить модель».
 * - «По отдельности»: строка на часть вещи (материал модели). Раскрытая строка — инструмент краски (кисть, ластик, заливка, пипетка,
 *   узоры) и его настройки: цвет, «Перекрасить» тоном или сплошь, сила, исходный цвет; слои части — в «Тонкой настройке».
 * - Рисунки — своими строками: «Эмблемы и картинки», «Надписи», украшения (если есть у вещи). Раскрыл — инструмент в руке, щелчок по вещи ставит.
 * - «+ Рисунок или надпись» внизу — раскрывает строку эмблем.
 *
 * Сами настройки — прежние панели студии (`panel(id)` = `panelOf` из `GunStudio.jsx`): ничего не убрано, у каждой функции своё место.
 */

/* «N частей» на шести языках: словаря на число частей нет, а падеж нужен свой. */
const PART_WORDS = {
  ru: ["часть", "части", "частей"],
  uk: ["частина", "частини", "частин"],
  en: ["part", "parts", "parts"],
  de: ["Teil", "Teile", "Teile"],
  pl: ["część", "części", "części"],
  fr: ["partie", "parties", "parties"],
};
const partsText = (n) => {
  const language = currentUiLanguage();
  const words = PART_WORDS[language] || PART_WORDS.ru;
  return `${n} ${pluralWord(n, words, language)}`;
};

/* Инструменты краски — одной полосой в раскрытой части; эмблемы и надписи — свои строки. */
const PAINT_TOOLS = new Set(["brush", "eraser", "fill", "picker", "patterns"]);
const DRAW_ROWS = [
  { id: "stickers", icon: Sticker },
  { id: "text", icon: TextT },
  { id: "decorations", icon: Sticker },
];

export default function WearPaintV1({
  materials = [],
  activeMaterial = "",
  onMaterial,
  tools = [],
  tool = "",
  onTool,
  panel,
  onModels,
  title = "",
}) {
  useTr();
  const [openId, setOpenId] = useState(() =>
    PAINT_TOOLS.has(tool) && activeMaterial
      ? `part:${activeMaterial}`
      : DRAW_ROWS.some((row) => row.id === tool)
        ? `draw:${tool}`
        : null,
  );
  const paintTools = tools.filter((item) => PAINT_TOOLS.has(item.id));
  const drawTools = DRAW_ROWS.map((row) => ({
    ...row,
    tool: tools.find((item) => item.id === row.id),
  })).filter((row) => row.tool);
  const paintTool = PAINT_TOOLS.has(tool) ? tool : paintTools[0]?.id || "brush";

  const openRow = (id) => {
    setOpenId(id);
    if (!id) return;
    if (id === "all") {
      onTool?.("templates");
      return;
    }
    if (id.startsWith("part:")) {
      onMaterial?.(id.slice("part:".length));
      onTool?.(paintTool);
      return;
    }
    if (id.startsWith("draw:")) onTool?.(id.slice("draw:".length));
  };

  const layersTotal = materials.reduce(
    (sum, item) => sum + (item.layers?.length || 0),
    0,
  );

  const partRow = (material) => {
    const id = `part:${material.name}`;
    const open = openId === id;
    const name = gunPartName(material.name);
    const layers = material.layers?.length || 0;
    return (
      <V1Row
        key={id}
        id={id}
        title={name.title}
        tooltip={name.source || undefined}
        meta={
          layers ? count(layers, trKey("слой|слоя|слоёв")) : tr("как в игре")
        }
        thumb={<Cube aria-hidden="true" />}
        changed={layers > 0}
      >
        {/* Тело строки отдаём всегда: блок V1 сам рисует его только у раскрытой (пустое тело = строку не раскрыть). */}
        <div className="wear-v1-body">
          {open && paintTools.length > 1 ? (
            <SegmentedControl
              label={tr("Инструмент")}
              options={paintTools.map((item) => ({
                value: item.id,
                label: item.label,
              }))}
              value={paintTool}
              onChange={(next) => onTool?.(next)}
              size="sm"
            />
          ) : null}
          {open
            ? panel?.(paintTool === "patterns" ? "patterns" : "paint")
            : null}
          {open ? <V1Fine count={layers}>{panel?.("layers")}</V1Fine> : null}
        </div>
      </V1Row>
    );
  };

  const drawRow = (row) => {
    const id = `draw:${row.id}`;
    const open = openId === id;
    const Icon = row.icon;
    return (
      <V1Row
        key={id}
        id={id}
        title={row.tool.label}
        meta={row.tool.note || ""}
        thumb={<Icon aria-hidden="true" />}
      >
        <div className="wear-v1-body">{open ? panel?.(row.id) : null}</div>
      </V1Row>
    );
  };

  return (
    <div className="wear-v1" data-wear-v1="paint">
      <V1Layers
        title={tr("Части вещи")}
        count={[
          title,
          partsText(materials.length),
          layersTotal ? count(layersTotal, trKey("слой|слоя|слоёв")) : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        open={openId}
        onOpenChange={openRow}
      >
        <V1AllAtOnce
          id="all"
          title={tr("Вся вещь")}
          summary={tr("модель, готовый вид, свои цвета")}
        >
          <div className="wear-v1-body">
            {onModels ? (
              <div className="wear-v1-fine-actions">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<PaintBrush />}
                  onClick={onModels}
                >
                  {tr("Сменить модель")}
                </Button>
              </div>
            ) : null}
            {panel?.("templates")}
          </div>
        </V1AllAtOnce>
        <V1Divider />
        {materials.map(partRow)}
        {drawTools.map(drawRow)}
        {drawTools.length ? (
          <V1AddRow
            label={tr("Рисунок или надпись")}
            icon={<Plus aria-hidden="true" />}
            onClick={() => openRow(`draw:${drawTools[0].id}`)}
          />
        ) : null}
      </V1Layers>
    </div>
  );
}
