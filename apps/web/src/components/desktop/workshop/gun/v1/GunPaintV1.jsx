/*
 * «Покраска» студии оружия в варианте 1 (только альфа). Эталон — `.local/design-1031/gear/weapon-skins/V1*.png`.
 *
 * Сверху «Весь ствол»: готовые скины (как в игре, под ствол, общие, случайный, каталог), потёртость, «Перекрасить» всё, свечение в
 * игре. Ниже — деталь ствола и стопка её слоёв строками (верхний сверху): строка узора — галерея узоров и его цвета, масштаб,
 * поворот, вариант, контраст; строка росписи — кисть, ластик, заливка, пипетка, цвет, размер, жёсткость, зеркально, развёртка; у
 * каждого слоя в «Тонкой настройке» — имя, наложение, непрозрачность, свечение, обтравка и маска. «⋯» — Цвет · Вернуть как было ·
 * Поднять · Опустить · Копия слоя · Переименовать · Удалить; скрыть и показать слой — глаз в строке. «+ Слой» — новая строка
 * раскрывается прямо в списке.
 *
 * Правки — теми же обработчиками, что у прежних панелей «Слои», «Краска», «Узоры» и «Шаблоны» (`panelOf(id).props`).
 */
import { useEffect, useRef, useState } from "react";
import { PATTERNS, findPattern } from "@modovik/gun-studio";
import SegmentedControl from "../../../../ui/SegmentedControl.jsx";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eraser,
  Eyedropper,
  PaintBrush,
  PaintBucket,
  PencilLine,
} from "../../../../ui/icons.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Gallery,
  V1Group,
  V1Layers,
  V1Part,
  V1Row,
} from "../../../../ui/v1/index.js";
import { tr, useTr } from "../../../../../locales/ui.js";
import { fill } from "../gun-copy.js";
import { gunPartName } from "../part-names.js";
import GunPaintPanel, { RecolourSection } from "../panels/GunPaintPanel.jsx";
import {
  GunGlowSection,
  GunLayerOptions,
  layerKindGlyph,
  layerKindName,
  newLayerKinds,
} from "../panels/GunLayersPanel.jsx";
import {
  GunPatternChosen,
  GunWearSection,
  PatternSwatch,
} from "../panels/GunPatternPanel.jsx";

const PAINT_TOOLS = [
  { value: "brush", label: "Кисть", Icon: PaintBrush },
  { value: "eraser", label: "Ластик", Icon: Eraser },
  { value: "fill", label: "Заливка", Icon: PaintBucket },
  { value: "picker", label: "Пипетка", Icon: Eyedropper },
];

/* Какой прежний инструмент взят, пока раскрыта строка слоя: роспись — кисть (или та краска, что в руке), узор — «Узоры», остальные — «Слои». */
function toolForLayer(layer, paintTool) {
  if (!layer) return "layers";
  if (layer.kind === "paint")
    return PAINT_TOOLS.some((item) => item.value === paintTool)
      ? paintTool
      : "brush";
  if (layer.kind === "pattern") return "patterns";
  return "layers";
}

function layerMeta(layer) {
  const notes = [layerKindName(layer.kind)];
  if (Number.isFinite(layer.opacity) && layer.opacity !== 100)
    notes.push(`${Math.round(layer.opacity)} %`);
  if (layer.glow > 0) notes.push(tr("светится"));
  if (layer.mask) notes.push(tr("маска"));
  return notes.join(" · ");
}

function patternTiles() {
  return PATTERNS.map((item) => ({
    id: item.id,
    label: tr(item.label.ru),
    title: tr(item.hint?.ru || item.label.ru),
    image: <PatternSwatch pattern={item.id} colours={item.colours} />,
  }));
}

export default function GunPaintV1({ section, onTool, panelOf }) {
  useTr();
  const layersProps = panelOf("layers")?.props || {};
  const paintProps = panelOf("paint")?.props || {};
  const patternsProps = panelOf("patterns")?.props || {};
  const templates = panelOf("templates");
  const {
    materials = [],
    activeMaterial = "",
    onActiveMaterial,
    layers = [],
    activeLayerId = "",
    onActiveLayer,
    onLayerPatch,
    onLayerMove,
    onLayerDuplicate,
    onLayerRemove,
    onAddLayer,
    onUploadUvImage,
    glowGame = null,
    glowing = 0,
    onGlowGame,
  } = layersProps;
  const [open, setOpen] = useState(() =>
    section === "templates" ? "all" : activeLayerId || "all",
  );
  /* Слой выбрали не строкой (кисть создала слой росписи, узор лёг щелчком) — раскрыта его строка. */
  const seen = useRef(activeLayerId);
  useEffect(() => {
    if (activeLayerId && activeLayerId !== seen.current) setOpen(activeLayerId);
    seen.current = activeLayerId;
  }, [activeLayerId]);
  const [fineOpen, setFineOpen] = useState(false);

  const openRow = (id) => {
    setOpen(id);
    if (id === "all") return onTool("templates");
    if (!id || id === "new") return onTool("layers");
    const layer = layers.find((item) => item.id === id);
    onActiveLayer?.(id);
    onTool(toolForLayer(layer, paintProps.tool));
  };

  const createLayer = (kind) => {
    if (kind === "image") {
      onUploadUvImage?.();
      return;
    }
    const layer = onAddLayer?.(kind);
    if (layer?.id) {
      setOpen(layer.id);
      onTool(toolForLayer(layer, paintProps.tool));
    }
  };

  const menuOf = (layer, index) => ({
    onColor: () => openRow(layer.id),
    onReset:
      layer.kind === "pattern" && findPattern(layer.pattern)
        ? () =>
            onLayerPatch(layer.id, {
              colours: [...findPattern(layer.pattern).colours],
            })
        : layer.opacity !== 100 || layer.glow > 0
          ? () => onLayerPatch(layer.id, { opacity: 100, glow: 0 })
          : null,
    extra: [
      {
        value: "up",
        label: tr("Поднять"),
        icon: <ArrowUp aria-hidden="true" />,
        disabled: index === 0,
        onSelect: () => onLayerMove(layer.id, -1),
      },
      {
        value: "down",
        label: tr("Опустить"),
        icon: <ArrowDown aria-hidden="true" />,
        disabled: index === layers.length - 1,
        onSelect: () => onLayerMove(layer.id, 1),
      },
      {
        value: "copy",
        label: tr("Копия слоя"),
        icon: <Copy aria-hidden="true" />,
        onSelect: () => onLayerDuplicate(layer.id),
      },
      {
        value: "rename",
        label: tr("Переименовать"),
        icon: <PencilLine aria-hidden="true" />,
        onSelect: () => {
          openRow(layer.id);
          setFineOpen(true);
        },
      },
    ],
    onRemove: () => onLayerRemove(layer.id),
  });

  const fine = (layer) => (
    <V1Fine open={fineOpen} onOpenChange={setFineOpen}>
      <GunLayerOptions layer={layer} {...layersProps} />
    </V1Fine>
  );

  const bodyOf = (layer) => {
    if (layer.kind === "paint")
      return (
        <>
          <SegmentedControl
            label={tr("Инструмент")}
            size="sm"
            options={PAINT_TOOLS.map((item) => ({
              value: item.value,
              label: tr(item.label),
              icon: <item.Icon aria-hidden="true" />,
            }))}
            value={paintProps.tool}
            onChange={(tool) => onTool(tool)}
          />
          <GunPaintPanel
            {...paintProps}
            recolourShown={false}
            unwrapShown={false}
          />
          {paintProps.unwrap ? (
            <V1Part
              title={tr("Развёртка")}
              help={tr("Плоская текстура детали в углу кадра")}
              visible={Boolean(paintProps.unwrap.on)}
              onVisibleChange={paintProps.unwrap.onChange}
            />
          ) : null}
          {fine(layer)}
        </>
      );
    if (layer.kind === "pattern")
      return (
        <>
          {/* Узор заливает плитку целиком: это текстура, а не вещь (п. 15, общее правило каркаса). */}
          <V1Gallery
            fit="cover"
            label={tr("Узор")}
            note={fill(tr("узоров: {n}"), { n: PATTERNS.length })}
            upload={
              patternsProps.onAddImagePattern
                ? {
                    label: tr("Свой узор из картинки"),
                    onPick: () => patternsProps.onAddImagePattern("active"),
                  }
                : null
            }
            items={patternTiles()}
            value={layer.pattern}
            onChange={(pattern) => onLayerPatch(layer.id, { pattern })}
          />
          {patternsProps.layer?.id === layer.id ? (
            <GunPatternChosen {...patternsProps} />
          ) : null}
          {fine(layer)}
        </>
      );
    if (
      layer.kind === "image" &&
      layer.tile &&
      patternsProps.layer?.id === layer.id
    )
      return (
        <>
          <GunPatternChosen {...patternsProps} />
          {fine(layer)}
        </>
      );
    return (
      <V1Fine defaultOpen>
        <GunLayerOptions layer={layer} {...layersProps} />
      </V1Fine>
    );
  };

  const part = materials.find((item) => item.name === activeMaterial) || null;
  return (
    <V1Layers open={open} onOpenChange={(id) => openRow(id)}>
      <V1AllAtOnce
        title={tr("Весь ствол")}
        summary={tr("готовые скины, потёртость, перекрасить всё")}
      >
        {templates}
        {patternsProps.onWear ? (
          <GunWearSection
            wear={patternsProps.wear}
            onWear={patternsProps.onWear}
          />
        ) : null}
        {paintProps.onRecolour ? (
          <RecolourSection
            parts={paintProps.parts}
            onRecolour={paintProps.onRecolour}
            onOriginal={paintProps.onOriginal}
            canOriginal={paintProps.canOriginal}
          />
        ) : null}
        {glowGame ? (
          <GunGlowSection
            glowGame={glowGame}
            glowing={glowing}
            onGlowGame={onGlowGame}
          />
        ) : null}
      </V1AllAtOnce>
      <V1Divider />
      <V1Group
        title={tr("Деталь ствола")}
        note={part ? fill(tr("слоёв: {n}"), { n: part.layers.length }) : null}
      >
        <div
          className="gun-v1-parts"
          role="tablist"
          aria-label={tr("Деталь ствола")}
        >
          {materials.map((item) => {
            const { title, source } = gunPartName(item.name);
            const on = item.name === activeMaterial;
            return (
              <button
                key={item.name}
                type="button"
                role="tab"
                aria-selected={on}
                className={on ? "gun-v1-part is-on" : "gun-v1-part"}
                title={source ? `${title} — ${source}` : title}
                onClick={() => onActiveMaterial?.(item.name)}
              >
                <span>{title}</span>
                {item.layers.length ? <em>{item.layers.length}</em> : null}
              </button>
            );
          })}
        </div>
      </V1Group>
      {layers.map((layer, index) => {
        const Glyph = layerKindGlyph(layer.kind);
        return (
          <V1Row
            key={layer.id}
            id={layer.id}
            title={layer.name || layerKindName(layer.kind)}
            meta={layerMeta(layer)}
            thumb={<Glyph aria-hidden="true" />}
            swatch={
              layer.kind === "fill" || layer.kind === "text"
                ? layer.colour || null
                : null
            }
            visible={Boolean(layer.visible)}
            onVisibleChange={(visible) => onLayerPatch(layer.id, { visible })}
            menu={menuOf(layer, index)}
          >
            {bodyOf(layer)}
          </V1Row>
        );
      })}
      {activeMaterial ? (
        <V1AddRow label={tr("+ Слой")} onClick={() => openRow("new")} />
      ) : (
        <p className="gun-hint">
          {tr("Выберите деталь ствола — её слои встанут строками.")}
        </p>
      )}
      {open === "new" ? (
        <V1Row
          id="new"
          title={tr("Новый слой")}
          meta={part ? gunPartName(part.name).title : ""}
        >
          {/* «Картинка по развёртке» — плитка загрузки первой (альфа 155, п. 5), остальные виды — после. */}
          <V1Gallery
            label={tr("Что положить")}
            note={tr("на выбранную деталь")}
            upload={
              onUploadUvImage
                ? {
                    label: tr("Картинка по развёртке"),
                    onPick: () => createLayer("image"),
                  }
                : null
            }
            items={newLayerKinds()
              .filter((kind) => kind.value !== "image")
              .map((kind) => ({
                id: kind.value,
                label: kind.label,
                title: kind.title || kind.label,
                icon: kind.icon,
              }))}
            onChange={createLayer}
          />
        </V1Row>
      ) : null}
    </V1Layers>
  );
}
