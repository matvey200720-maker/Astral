/*
 * Вкладка «Рисунок» в виде V1 («на месте строки», только альфа): «Чем рисовать» — кисть, линия, стрелка, фигуры, ластик, надпись,
 * картинка — и «Нарисовано». Выбор в галерее — тот же инструмент кадра, что и буква на клавиатуре (B, N, A, U, E, T, P); под галереей —
 * прежняя панель выбранного инструмента (`WorldMapInspector`) со всеми органами: цвет, толщина, вид линии, стили надписи, картинки.
 *
 * Объекты по одному (мазок, фигура, надпись, картинка) — в «Слоях»: порядок, замки и группы там как раньше; выбранный объект
 * открывается своей панелью в этой же строке инструмента (`WorldMapInspector` сам показывает его).
 */
import { useState } from "react";
import { tr, useTr } from "../../../../locales/ui.js";
import Button from "../../../ui/Button.jsx";
import {
  Eraser,
  ImageSquare,
  PaintBrush,
  Shapes,
  TextT,
} from "../../../ui/icons.jsx";
import {
  V1Divider,
  V1Gallery,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import { ArrowToolIcon, LineToolIcon } from "../world-map/MapDrawMenu.jsx";
import { BRUSH_TOOLS } from "../world-map-customizer/panel-data.js";
import { Hint } from "./kit.jsx";
import ObjectPanelV1 from "./ObjectPanelV1.jsx";
import { DRAW_TOOLS } from "./tabs.js";

const TOOL_ICON = {
  brush: PaintBrush,
  line: LineToolIcon,
  arrow: ArrowToolIcon,
  zones: Shapes,
  eraser: Eraser,
  text: TextT,
  images: ImageSquare,
};

const TOOL_NAME = {
  brush: () => tr("Кисть"),
  line: () => tr("Линия"),
  arrow: () => tr("Стрелка"),
  zones: () => tr("Фигуры"),
  eraser: () => tr("Ластик"),
  text: () => tr("Текст"),
  images: () => tr("Картинки"),
};

const TOOL_NOTE = {
  brush: () => tr("Маршрут от руки: сплошной, пунктир или точки"),
  line: () => tr("Прямая от начала до конца: сплошная, пунктиром или точками"),
  arrow: () => tr("Прямая со стрелкой на конце или с двух концов"),
  zones: () => tr("Свои фигуры: контур, пунктир, точки, заливка"),
  eraser: () => tr("Стирает то, чего коснётся"),
  text: () => tr("Надписи и готовые стили"),
  images: () => tr("Логотипы, PNG и GIF поверх карты"),
};

/* Сколько у проекта нарисовано: мазки, свои фигуры, надписи, картинки. */
function drawnCounts(config) {
  const strokes = config.paint?.items?.length ?? 0;
  const emblems = config.emblems?.items ?? [];
  const texts = emblems.filter((item) => item.kind === "text").length;
  const pictures = emblems.length - texts;
  return { strokes, texts, pictures };
}

function GalleryTools({ k, tool }) {
  const items = DRAW_TOOLS.map((id) => {
    const Icon = TOOL_ICON[id];
    return {
      id,
      label: TOOL_NAME[id](),
      title: TOOL_NOTE[id](),
      icon: <Icon aria-hidden="true" />,
    };
  });
  return (
    <V1Gallery
      label={tr("Чем рисовать")}
      items={items}
      value={tool}
      onChange={(id) => k.chooseTool(id)}
    />
  );
}

export default function DrawTabV1({ k }) {
  useTr();
  const { config, tool } = k;
  const [open, setOpen] = useState("tools");
  const panel = BRUSH_TOOLS.has(tool) ? "brush" : tool;
  const ToolIcon = TOOL_ICON[tool] || PaintBrush;
  const counts = drawnCounts(config);
  const total = counts.strokes + counts.texts + counts.pictures;
  const drawn = config.paint?.enabled !== false;
  const flipPaint = (on) =>
    k.onSection(
      { paint: { ...config.paint, enabled: on } },
      (on ? tr("«{title}» показаны") : tr("«{title}» скрыты")).replace(
        "{title}",
        tr("Рисунок"),
      ),
      "paint.enabled",
    );
  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      label={tr("Рисунок")}
      footer={
        <V1ResetBar
          changed={drawn ? 0 : 1}
          idleText={tr("Рисунок виден на карте")}
          onResetAll={() => flipPaint(true)}
        />
      }
    >
      <V1Group title={tr("Инструмент")}>
        <V1Row
          id="tools"
          title={tr("Чем рисовать")}
          meta={TOOL_NAME[tool] ? TOOL_NAME[tool]() : tr("Кисть")}
          thumb={<ToolIcon aria-hidden="true" />}
        >
          <GalleryTools k={k} tool={tool} />
          <ObjectPanelV1 k={k} panel={panel} />
        </V1Row>
      </V1Group>
      <V1Divider title={tr("Нарисовано")} />
      <V1Group>
        <V1Row
          id="drawn"
          title={tr("Что нарисовано")}
          meta={tr("Мазков: {0} · надписей: {1} · картинок: {2}")
            .replace("{0}", String(counts.strokes))
            .replace("{1}", String(counts.texts))
            .replace("{2}", String(counts.pictures))}
          count={total}
          state={drawn ? null : "hidden"}
          menu={{
            stock: true,
            hidden: !drawn,
            onHide: () => flipPaint(false),
            onShow: () => flipPaint(true),
          }}
        >
          <Hint>
            {tr(
              "Каждый мазок, фигуру, надпись и картинку можно выбрать на карте или в «Слоях»: порядок, замки и группы — там.",
            )}
          </Hint>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => k.chooseTool("layers")}
          >
            {`${tr("Открыть")}: ${tr("Слои")}`}
          </Button>
        </V1Row>
      </V1Group>
    </V1Layers>
  );
}
