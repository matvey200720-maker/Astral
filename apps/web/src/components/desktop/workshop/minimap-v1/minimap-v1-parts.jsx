/*
 * Общие мелочи вида V1 мастерской мини-карты: подсказка, выбор файла, плитка с настоящей мини-картой, строка слоя с «⋯» и «Вернуть как в
 * игре». Органы — те же, что в прежних панелях (`minimap-tools/*`); здесь только то, что нужно строкам V1.
 */
import { useId, useRef } from "react";
import { ArrowCounterClockwise } from "../../../ui/icons.jsx";
import Button from "../../../ui/Button.jsx";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import MinimapPreview, { MINIMAP_COVER_DEMO } from "../MinimapPreview.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import {
  MINIMAP_V1_LAYERS,
  MINIMAP_V1_TAB_PROPERTY,
  minimapV1Changed,
  minimapV1ChangedCount,
  minimapV1Hidden,
  minimapV1Reset,
  minimapV1ResetTab,
} from "./minimap-v1-layers.js";

/* Быстрые цвета — те же, что в прежних панелях карты (`minimap-tools/parts.jsx`). */
export const V1_SWATCHES = Object.freeze([
  "#ffffff",
  "#000000",
  "#ff3b5c",
  "#ffd23f",
  "#3ddc84",
  "#38bdf8",
  "#a78bfa",
]);

export const PICTURE_TYPES = "image/png,image/jpeg,image/webp";

export function Hint({ children, testId }) {
  return (
    <p className="ui-v1-field-note" data-testid={testId}>
      {children}
    </p>
  );
}

/** Подписанный выбор из нескольких. `options`: `[{ value, label, title? }]`. */
export function Choice({
  label,
  ariaLabel,
  value,
  options,
  onChange,
  hint = null,
}) {
  return (
    <V1Field label={label} note={hint}>
      <SegmentedControl
        label={ariaLabel ?? label}
        size="sm"
        value={value}
        onChange={onChange}
        options={options}
      />
    </V1Field>
  );
}

/**
 * Своя картинка места — плиткой после готовых, с корзинкой (эталон «Лого» мастерской зон, слово владельца 10.12): одна на место,
 * новая загрузка заменяет прежнюю. `has` — файл загружен; `image` — картинка плитки; `stockId` — плитка «как в игре», своя встаёт
 * сразу за ней; `remove()` — одной правкой сбросить файл и вернуть выбор «как в игре» (корзинка галереи `onRemove(id, { wasSelected,
 * fallback })`, v1-core 4ec4895700: раз выбор сброшен той же правкой, второй правки из старого `config` галерея не делает).
 */
export function ownPicture({ has, image, stockId, remove }) {
  return {
    mine: has ? [{ id: "custom", label: tr("Своя картинка"), image }] : [],
    stockId,
    onRemove: has ? () => remove() : undefined,
  };
}

/**
 * Выбор файла картинки: скрытое поле рядом со строкой и функция, что открывает окно выбора. Подпись поля — для чтения программами и
 * тестами; открывает его плитка «+ Своя картинка» галереи (эталон «Лого» зон).
 */
export function usePictureInput({ accept = PICTURE_TYPES, label, onFile }) {
  const ref = useRef(null);
  const id = useId();
  const node = (
    <input
      ref={ref}
      id={id}
      className="mmc-v1-file"
      type="file"
      accept={accept}
      aria-label={label}
      tabIndex={-1}
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) onFile(file);
      }}
    />
  );
  return { node, open: () => ref.current?.click() };
}

/* Плитка с настоящей мини-картой: тот же `MinimapPreview`, что в кадре, без таймеров (`still`) и без WebGL. Рисуется только у раскрытой строки. */
export function MapTile({ config, assetUrls = {} }) {
  return (
    <span className="mmc-v1-tile-map" aria-hidden="true">
      <MinimapPreview
        config={config}
        demo={MINIMAP_COVER_DEMO}
        assetUrls={assetUrls}
        compact
        still
        label=""
      />
    </span>
  );
}

/** Кнопка «Вернуть как в игре» внутри «Всё сразу»: серая, пока всё и так как в игре. */
export function StockButton({ stock, onClick, title }) {
  useTr();
  return (
    <Button
      size="sm"
      variant="secondary"
      icon={<ArrowCounterClockwise />}
      disabled={stock}
      title={title}
      onClick={onClick}
    >
      {stock ? tr("Уже как в игре") : tr("Вернуть как в игре")}
    </Button>
  );
}

/** Параметры `ColorField` в строке: короткая подпись и полное имя для чтения программами. */
export const colourProps = (name) => ({
  label: tr("Цвет"),
  ariaLabel: name,
  swatches: V1_SWATCHES,
  editable: true,
});

/**
 * Строка слоя с «⋯»: «Цвет» (раскрывает строку), «Вернуть как было», у штатной вещи игры — «Скрыть / Показать», у необязательной
 * (`remove`) — «Удалить». Слой берётся из `MINIMAP_V1_LAYERS`; запись — одним `commit` проекта (одна строка истории).
 */
export function LayerRow({
  id,
  config,
  commit,
  onOpen,
  title,
  meta = null,
  thumb = null,
  swatch = null,
  withColor = false,
  help,
  children,
}) {
  useTr();
  const layer = MINIMAP_V1_LAYERS[id];
  const hidden = minimapV1Hidden(config, id);
  const name = tr(layer.label);
  const run = (next, text) =>
    commit(next, text.replace("{0}", name), layer.property);
  const menu = {
    onColor: withColor ? () => onOpen?.(id) : undefined,
    onReset: () => run(minimapV1Reset(config, id), tr("{0}: как в игре")),
    stock: Boolean(layer.stock),
    hidden,
    onHide: layer.hide
      ? () => run(layer.hide(config), tr("{0}: скрыто"))
      : undefined,
    onShow: layer.show
      ? () => run(layer.show(config), tr("{0}: показано"))
      : undefined,
    onRemove: layer.remove
      ? () => run(layer.remove(config), tr("{0}: убрано"))
      : undefined,
  };
  return (
    <V1Row
      id={id}
      title={title ?? name}
      meta={meta}
      thumb={thumb}
      swatch={swatch}
      changed={minimapV1Changed(config, id)}
      state={hidden ? "hidden" : null}
      visible={layer.hide && layer.show ? !hidden : undefined}
      onVisibleChange={
        layer.hide && layer.show
          ? (next) => (next ? menu.onShow : menu.onHide)()
          : undefined
      }
      menu={menu}
      help={help}
    >
      {children}
    </V1Row>
  );
}

/**
 * Каркас вкладки: список слоёв, «Всё сразу» сверху (свои органы `allBody` и «Вернуть как в игре»), черта «По отдельности», сами строки и
 * внизу «Изменено: N / Вернуть всё». Открытая строка — состояние окна (`open`, `onOpen`). «Всё сразу» без своих органов, пока всё как в
 * игре, не показывается: в ней была бы одна серая кнопка (замечание владельца к альфе 154, п. 8 — строку без функции не показываем).
 */
export function TabFrame({
  tab,
  label,
  summary,
  config,
  commit,
  open,
  onOpen,
  allBody = null,
  /* Слои вне `MINIMAP_V1_LAYERS` (надписи на карте): сколько правлено и как вернуть. */
  extraChanged = 0,
  extraReset = null,
  children,
}) {
  useTr();
  const changed = minimapV1ChangedCount(config, tab) + extraChanged;
  const stock = () =>
    commit(
      minimapV1ResetTab(extraReset ? extraReset(config) : config, tab),
      tr("{0}: всё как в игре").replace("{0}", label),
      MINIMAP_V1_TAB_PROPERTY[tab] || "effects",
    );
  return (
    <V1Layers
      open={open}
      onOpenChange={onOpen}
      label={label}
      footer={<V1ResetBar changed={changed} onResetAll={stock} />}
    >
      {allBody || changed > 0 ? (
        <>
          <V1AllAtOnce summary={summary}>
            {allBody}
            <StockButton stock={changed === 0} onClick={stock} />
          </V1AllAtOnce>
          <V1Divider />
        </>
      ) : null}
      {children}
    </V1Layers>
  );
}
