/*
 * «Краска» — панель кисти, ластика, заливки и пипетки: их настройки и
 * перекраска ствола целиком.
 *
 * Сам инструмент выбирается одним местом — колонкой инструментов слева, и
 * заголовок панели называет его сам (мастерская «как в Photoshop»,
 * 03.10.2026). Второй ряд «Кисть / Ластик / Заливка / Пипетка» здесь
 * повторял выбор и не влезал в колонку (co-founder, 25.09). Поэтому сверху —
 * настройки взятого инструмента, без второго заголовка с его именем.
 *
 * Ниже — перекраска одной кнопкой: первое, что хотят от мастерской, —
 * «сделать его красным» или «золотым», и это не должно требовать кисти.
 * Тоном, который сохраняет заводскую фактуру металла (режим «Цветность»),
 * или сплошной краской.
 *
 * Панель цвета на виду (ТЗ 29.10.2026-d, п. 3; образец — «Цвета» у конкурента): квадрат, оттенок, HEX и R G B, готовые цвета,
 * «Недавние» (`ColourPanel`); «Сила» — прозрачность слоя перекраски (5–100 %), «Исходный цвет» — убрать перекраску, сделанную
 * этой панелью, и вернуть деталям заводской цвет (одной правкой истории: её можно отменить). Кисть — «Размер», «Жёсткость»,
 * «Непрозрачность». «Вид → Развёртка» — плоская текстура выбранной детали в углу кадра (`GunUnwrapCard`).
 */

import { memo, useState } from "react";
import { PaintBucket } from "../../../../ui/icons.jsx";
import Button from "../../../../ui/Button.jsx";
import Checkbox from "../../../../ui/Checkbox.jsx";
import Kbd from "../../../../ui/Kbd.jsx";
import ColorField from "../../../../ui/ColorField.jsx";
import ColourPanel from "../../../../ui/ColourPanel.jsx";
import SwitchLine from "../../../../ui/SwitchLine.jsx";
import SegmentedControl from "../../../../ui/SegmentedControl.jsx";
import Slider from "../../../../ui/Slider.jsx";
import { tr, useTr } from "../../../../../locales/ui.js";
import { ctx, fill, tl, trKey } from "../gun-copy.js";

/* Инструменты, которым панель показывает настройки, — и как их назвать. */
const PAINT_TOOL_NAMES = Object.freeze({
  brush: trKey("Кисть"),
  eraser: trKey("Ластик"),
  fill: trKey("Заливка"),
  picker: trKey("Пипетка"),
});

/* Чей размер под ползунком «Размер»: у кисти и ластика свой. */
const PAINT_SIZE_OF = Object.freeze({
  brush: trKey("Кисть росписи"),
  eraser: trKey("Ластик росписи"),
});

const TARGETS = [
  { value: "body", label: trKey("Корпус") },
  { value: "mag", label: ctx("magazine") },
  { value: "all", label: trKey("Всё") },
];

const METHODS = [
  { value: "tone", label: trKey("Тоном") },
  { value: "solid", label: trKey("Сплошь") },
];

/* Ходовые цвета оружейной покраски: чёрный, оружейный металл, песок,
   олива, красный, золото, белый, неоновые. */
export const GUN_SWATCHES = Object.freeze([
  "#111214",
  "#3a3f47",
  "#c2a878",
  "#4b5b36",
  "#b3261e",
  "#d4a72c",
  "#f2f2f0",
  "#2ef2ff",
  "#ff2e97",
]);

/*
 * «Перекрасить» — своя секция под `memo`: её состояние (цвет, цель, способ, сила) от кисти не зависит, а палитра на виду — около сотни
 * элементов. Без `memo` она перерисовывалась на каждый шаг ползунка «Размер» и «Жёсткость» (замер `editor-drag.mjs --slot=weapon`,
 * 29.10.2026: p95 шага 35 → 48 мс). Колбэки приходят из мастерской постоянными, пока не меняется проект; во время протяжки он стоит.
 */
/*
 * `whole` — у вещи одежды (слово владельца 11.12.2026: «я перекрасил, а „Исходный цвет“ не нажимается»): кнопка
 * «Вернуть исходное» снимает с вещи всё своё — перекраску, роспись кистью, свои картинки и надписи — одним шагом, Ctrl+Z возвращает.
 */
export const RecolourSection = memo(function RecolourSection({ parts, onRecolour, onOriginal, canOriginal, whole = false }) {
  useTr();
  const [recolour, setRecolour] = useState({
    colour: "#b3261e",
    target: "body",
    method: "tone",
    strength: 100,
  });
  return (
    <section className="ui-panel gun-panel">
      <h2>{tr("Перекрасить")}</h2>
      <p className="gun-hint">
        {recolour.method === "tone"
          ? parts
            ? /* Надписи оружия (ТЗ 12.10.2026, ночь): заводских надписей на
                 стволе больше нет — остаются царапины и фаски. */
              tr("Фактура металла остаётся: царапины и фаски.")
            : tr("Фактура ткани остаётся: складки, швы, принт.")
          : parts
            ? tr("Закрывает заводскую текстуру целиком.")
            : tr("Закрывает текстуру вещи целиком: принт уходит, складки остаются.")}
      </p>
      <ColourPanel
        label={tr("Цвет перекраски")}
        value={recolour.colour}
        swatches={GUN_SWATCHES}
        onChange={(colour) =>
          setRecolour((current) => ({ ...current, colour }))
        }
        strength={recolour.strength}
        onStrength={(strength) =>
          setRecolour((current) => ({ ...current, strength }))
        }
        original={
          onOriginal && {
            disabled: !canOriginal,
            label: whole ? tr("Вернуть исходное") : "",
            title: whole
              ? canOriginal
                ? tr("Снять перекраску, роспись и своё: вещь станет как в игре. Ctrl+Z вернёт")
                : tr("Вещь и так как в игре")
              : canOriginal
                ? tr("Убрать перекраску: детали вернутся к заводскому цвету")
                : tr("Перекрашенного этой панелью пока нет"),
            onClick: () =>
              onOriginal(parts ? recolour.target : "all"),
          }
        }
      />
      {parts && (
        <SegmentedControl
          label={tr("Что красить")}
          size="sm"
          options={TARGETS.map((item) => ({ ...item, label: tl(item.label) }))}
          value={recolour.target}
          onChange={(target) =>
            setRecolour((current) => ({ ...current, target }))
          }
        />
      )}
      <SegmentedControl
        label={tr("Как")}
        size="sm"
        options={METHODS.map((item) => ({ ...item, label: tr(item.label) }))}
        value={recolour.method}
        onChange={(method) =>
          setRecolour((current) => ({ ...current, method }))
        }
      />
      <Button
        variant="primary"
        size="sm"
        icon={<PaintBucket />}
        onClick={() =>
          onRecolour(parts ? recolour : { ...recolour, target: "all" })
        }
      >
        {tr("Перекрасить")}
      </Button>
    </section>
  );
});

export default function GunPaintPanel({
  /* Части «корпус / магазин» — у ствола; вещь одежды красится целиком. */
  parts = true,
  tool,
  toolState,
  onToolState,
  activeLayerName,
  onRecolour,
  /* Вернуть заводской цвет деталям, перекрашенным этой панелью: `(цель) → void`; `canOriginal` — есть ли что возвращать. */
  onOriginal = null,
  canOriginal = false,
  /* У вещи одежды «Вернуть исходное» снимает всё своё, а не одну перекраску (`RecolourSection`). */
  originalWhole = false,
  /* «Вид → Развёртка»: `{ on, onChange }` или `null` (нет выбранной детали — показывать нечего). */
  unwrap = null,
  /* Вариант 1 (только альфа): «Перекрасить» стоит в «Всё сразу», в строке росписи его нет. */
  recolourShown = true,
  /* Вариант 1: «Развёртка» — глаз у части в строке росписи (альфа 155, п. 3), выключателя здесь нет. */
  unwrapShown = true,
}) {
  useTr();
  const brushTool = PAINT_TOOL_NAMES[tool] ? tool : "brush";

  return (
    <>
      <section
        className="ui-panel gun-panel gun-paint-tool"
        aria-label={tr(PAINT_TOOL_NAMES[brushTool])}
      >
        <ColorField
          label={tr("Цвет")}
          value={toolState.colour}
          swatches={GUN_SWATCHES}
          editable
          onChange={(colour) => onToolState({ colour })}
        />
        <Slider
          label={tr("Размер")}
          value={toolState.size}
          min={0.5}
          max={40}
          step={0.5}
          unit="%"
          onChange={(size) => onToolState({ size })}
        />
        {/* Сразу под «Размером» — чей это размер и как его менять с клавиатуры (слово владельца 11.12.2026: «он понял, но не сразу»). */}
        <p className="gun-hint gun-size-hint">
          {tr(PAINT_SIZE_OF[brushTool] || PAINT_SIZE_OF.brush)} · <Kbd>[</Kbd>{" "}
          {tr("и")} <Kbd>]</Kbd> {tr("меняют размер")}
        </p>
        <Slider
          label={tr("Непрозрачность")}
          value={toolState.opacity}
          min={1}
          max={100}
          unit="%"
          onChange={(opacity) => onToolState({ opacity })}
        />
        {brushTool !== "eraser" && (
          <Slider
            label={tr("Жёсткость")}
            value={toolState.hardness}
            min={0}
            max={100}
            unit="%"
            onChange={(hardness) => onToolState({ hardness })}
          />
        )}
        <Checkbox
          label={tr("Зеркально")}
          hint={tr("мазок ложится и на другую сторону")}
          checked={Boolean(toolState.mirror)}
          onChange={(mirror) => onToolState({ mirror })}
        />
        {/* Куда рисует кисть — слой; клавиши размера стоят под «Размером». */}
        {activeLayerName ? (
          <p className="gun-hint">
            {fill(tr("слой «{name}»"), { name: activeLayerName })}
          </p>
        ) : null}
      </section>

      {recolourShown && <RecolourSection parts={parts} onRecolour={onRecolour} onOriginal={onOriginal} canOriginal={canOriginal} whole={originalWhole} />}

      {unwrap && unwrapShown && (
        <section className="ui-panel gun-panel">
          <h2>{tr("Вид")}</h2>
          <SwitchLine
            label={tl("Развёртка")}
            hint={tr("Плоская текстура детали в углу кадра")}
            checked={unwrap.on}
            onChange={unwrap.onChange}
          />
        </section>
      )}
    </>
  );
}
