/*
 * Вкладка «Тексты и логотипы» вида V1 мастерской мини-карты (слово владельца 10.12.2026, только альфа): строка на каждую надпись и картинку
 * (до восьми), «+ Добавить» внизу, «Слова вместо км и м» — необязательный слой «не на карте». Органы те же, что в прежних панелях
 * (`minimap-tools/OverlaysPanel.jsx`, `DistancePanel.jsx`), запись — теми же патчерами окна. Щелчок по строке выбирает элемент на кадре, щелчок по
 * элементу на кадре раскрывает его строку.
 */
import { useEffect } from "react";
import {
  MINIMAP_DISTANCE_WORD_LENGTH,
  MINIMAP_OVERLAY_LIMITS,
  distanceSample,
  normalizeMinimapDistance,
} from "@modovik/minimap-contract";
import { ImageSquare, Plus, Ruler, TextT } from "../../../ui/icons.jsx";
import ColorField from "../../../ui/ColorField.jsx";
import Slider from "../../../ui/Slider.jsx";
import TextField from "../../../ui/TextField.jsx";
import { V1AddRow, V1Fine, V1Group, V1Row } from "../../../ui/v1/index.js";
import GameFontsLink from "../../../../features/workshop/emblem/GameFontsLink.jsx";
import { OVERLAY_PICTURE_ACCEPT } from "../minimap-tools/overlay-picture.js";
import { useMinimapCopy } from "../minimap-lang.js";
import { tr, useTr } from "../../../../locales/ui.js";
import {
  MINIMAP_V1_LAYERS,
  minimapV1OverlayChanged,
  minimapV1OverlayReset,
  minimapV1Present,
} from "./minimap-v1-layers.js";
import {
  Choice,
  Hint,
  LayerRow,
  TabFrame,
  colourProps,
  usePictureInput,
} from "./minimap-v1-parts.jsx";

const rowId = (overlay) => `ov:${overlay.id}`;
const fontOptions = () => [
  { value: "regular", label: tr("Обычный") },
  { value: "cond", label: tr("Узкий HUD") },
];
const overlayTitle = (overlay) =>
  overlay.kind === "text"
    ? overlay.text || tr("Пустая надпись")
    : overlay.image.name || tr("Картинка");

export function TextTab({
  config,
  commit,
  overlays,
  selectedOverlay,
  setSelectedOverlay,
  addOverlayText,
  addOverlayPicture,
  patchOverlay,
  removeOverlay,
  overlayBusy,
  overlayError,
  open,
  onOpen,
}) {
  useTr();
  const copy = useMinimapCopy();
  const full = overlays.length >= MINIMAP_OVERLAY_LIMITS.items;
  const texts = overlays.filter((overlay) => overlay.kind === "text");
  const distance = normalizeMinimapDistance(config.distance);
  const hasDistance = minimapV1Present(config, "distance");
  const picture = usePictureInput({
    accept: OVERLAY_PICTURE_ACCEPT,
    label: tr("Добавить картинку или GIF"),
    onFile: addOverlayPicture,
  });
  /* Элемент выбрали на кадре — раскрывается его строка. */
  useEffect(() => {
    if (selectedOverlay && open !== `ov:${selectedOverlay}`)
      onOpen?.(`ov:${selectedOverlay}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOverlay]);
  const changedOverlays = overlays.filter(minimapV1OverlayChanged).length;
  const resetOverlays = (next) => ({
    ...next,
    overlays: (next.overlays || []).map((overlay) =>
      minimapV1OverlayChanged(overlay)
        ? { ...overlay, ...minimapV1OverlayReset(overlay) }
        : overlay,
    ),
  });
  const setAllTexts = (patch, label) =>
    commit(
      {
        ...config,
        overlays: overlays.map((overlay) =>
          overlay.kind === "text" ? { ...overlay, ...patch } : overlay,
        ),
      },
      label,
      "overlays",
    );
  const setDistance = (next, label) =>
    commit({ ...config, distance: next }, label, "distance");
  const word = (unit, label, placeholder) => (
    <TextField
      className="mmc-distance-field"
      label={label}
      value={distance[unit]}
      placeholder={placeholder}
      maxLength={MINIMAP_DISTANCE_WORD_LENGTH}
      spellCheck={false}
      onChange={(next) =>
        setDistance(
          { ...distance, [unit]: next },
          unit === "km"
            ? tr("Изменено слово вместо км")
            : tr("Изменено слово вместо м"),
        )
      }
    />
  );
  return (
    <TabFrame
      tab="text"
      label={tr("Тексты и логотипы")}
      summary={tr("Один цвет и шрифт на все надписи")}
      config={config}
      commit={commit}
      open={open}
      onOpen={onOpen}
      extraChanged={changedOverlays}
      extraReset={resetOverlays}
      allBody={
        texts.length > 0 ? (
          <>
            <ColorField
              {...colourProps(tr("Цвет всех надписей"))}
              value={texts[0].color}
              onChange={(color) =>
                setAllTexts({ color }, tr("Один цвет на все надписи"))
              }
            />
            <Choice
              label={tr("Шрифт всех")}
              value={texts[0].font}
              onChange={(font) =>
                setAllTexts({ font }, tr("Один шрифт на все надписи"))
              }
              options={fontOptions()}
            />
          </>
        ) : null
      }
    >
      {picture.node}
      <V1Group title={tr("На карте")}>
        {overlays.map((overlay) => {
          const text = overlay.kind === "text";
          const title = overlayTitle(overlay);
          const visible = overlay.visible !== false;
          const patch = (next, label) => patchOverlay(overlay.id, next, label);
          return (
            <V1Row
              key={overlay.id}
              id={rowId(overlay)}
              title={title}
              meta={
                text
                  ? `${overlay.size} px · ${overlay.font === "cond" ? tr("Узкий HUD") : tr("Обычный")}`
                  : `${overlay.width} px`
              }
              thumb={
                text ? (
                  <TextT aria-hidden="true" />
                ) : (
                  <ImageSquare aria-hidden="true" />
                )
              }
              swatch={text ? overlay.color : null}
              changed={minimapV1OverlayChanged(overlay)}
              state={visible ? null : "hidden"}
              visible={visible}
              onVisibleChange={(next) =>
                patch(
                  { visible: next },
                  next
                    ? tr("Показан элемент на карте")
                    : tr("Скрыт элемент на карте"),
                )
              }
              onPick={() => setSelectedOverlay(overlay.id)}
              menu={{
                onColor: text ? () => onOpen?.(rowId(overlay)) : undefined,
                onReset: () =>
                  patch(
                    minimapV1OverlayReset(overlay),
                    tr("Элемент на карте — как был"),
                  ),
                onRemove: () => removeOverlay(overlay.id),
              }}
            >
              {text ? (
                <>
                  <TextField
                    label={tr("Текст")}
                    value={overlay.text}
                    maxLength={MINIMAP_OVERLAY_LIMITS.textLength}
                    onChange={(next) =>
                      patch({ text: next }, tr("Изменён текст на карте"))
                    }
                  />
                  <Choice
                    label={tr("Шрифт")}
                    value={overlay.font}
                    onChange={(font) =>
                      patch({ font }, tr("Изменён шрифт надписи"))
                    }
                    options={fontOptions()}
                  />
                  <Slider
                    editable
                    label={tr("Размер")}
                    value={overlay.size}
                    min={MINIMAP_OVERLAY_LIMITS.textSize[0]}
                    max={MINIMAP_OVERLAY_LIMITS.textSize[1]}
                    unit=" px"
                    onChange={(size) =>
                      patch({ size }, tr("Изменён размер надписи"))
                    }
                  />
                  <ColorField
                    {...colourProps(tr("Цвет надписи"))}
                    value={overlay.color}
                    onChange={(color) =>
                      patch({ color }, tr("Изменён цвет надписи"))
                    }
                  />
                  <V1Fine count={2}>
                    <Slider
                      editable
                      label={tr("Непрозрачность")}
                      value={overlay.opacity}
                      min={MINIMAP_OVERLAY_LIMITS.opacity[0]}
                      max={MINIMAP_OVERLAY_LIMITS.opacity[1]}
                      unit=" %"
                      onChange={(opacityValue) =>
                        patch(
                          { opacity: opacityValue },
                          tr("Изменена непрозрачность элемента на карте"),
                        )
                      }
                    />
                    <GameFontsLink />
                  </V1Fine>
                </>
              ) : (
                <>
                  <Slider
                    editable
                    label={tr("Размер")}
                    value={overlay.width}
                    min={MINIMAP_OVERLAY_LIMITS.imageWidth[0]}
                    max={MINIMAP_OVERLAY_LIMITS.imageWidth[1]}
                    unit=" px"
                    onChange={(width) =>
                      patch({ width }, tr("Изменён размер картинки"))
                    }
                  />
                  <V1Fine count={2}>
                    <Slider
                      editable
                      label={tr("Непрозрачность")}
                      value={overlay.opacity}
                      min={MINIMAP_OVERLAY_LIMITS.opacity[0]}
                      max={MINIMAP_OVERLAY_LIMITS.opacity[1]}
                      unit=" %"
                      onChange={(opacityValue) =>
                        patch(
                          { opacity: opacityValue },
                          tr("Изменена непрозрачность элемента на карте"),
                        )
                      }
                    />
                    <Hint testId="overlay-info">
                      {overlay.image.frames > 1
                        ? tr("GIF: {0} кадров, круг {1} с, кадр {2}×{3}")
                            .replace("{0}", String(overlay.image.frames))
                            .replace("{1}", gifSeconds(overlay.image, copy))
                            .replace("{2}", String(overlay.image.frameWidth))
                            .replace("{3}", String(overlay.image.frameHeight))
                        : tr("Картинка {0}×{1}")
                            .replace("{0}", String(overlay.image.frameWidth))
                            .replace("{1}", String(overlay.image.frameHeight))}
                    </Hint>
                  </V1Fine>
                </>
              )}
            </V1Row>
          );
        })}
        {overlays.length === 0 ? (
          <Hint>{tr("Новая встаёт в середину карты — тяните её мышью.")}</Hint>
        ) : null}
        <V1AddRow
          icon={<Plus aria-hidden="true" />}
          label={tr("Добавить: Надпись")}
          disabled={full}
          onClick={addOverlayText}
        />
        <V1AddRow
          icon={<Plus aria-hidden="true" />}
          label={
            overlayBusy
              ? tr("Готовим кадры…")
              : tr("Добавить: Картинка или GIF")
          }
          disabled={full || overlayBusy}
          onClick={picture.open}
        />
        {overlayError ? (
          <p className="ui-v1-field-note" role="alert">
            {overlayError}
          </p>
        ) : null}
        <Hint>{tr("До 8 штук. GIF — до 10 секунд.")}</Hint>
      </V1Group>
      <V1Group title={tr("Не на карте")}>
        {hasDistance ? (
          <LayerRow
            id="distance"
            config={config}
            commit={commit}
            onOpen={onOpen}
            meta={`${distance.km || "км"} · ${distance.m || "м"}`}
            thumb={<Ruler aria-hidden="true" />}
          >
            {word("km", tr("Вместо км"), "Astral")}
            {word("m", tr("Вместо м"), tr("моц"))}
            <div className="mmc-distance-sample" data-distance-sample>
              <span>{tr("В игре")}</span>
              <b>
                {distanceSample(distance, {
                  km: copy.kilometreUnit,
                  m: copy.metreUnit,
                  decimal: copy.decimal,
                })}
              </b>
            </div>
            <V1Fine count={3}>
              <Choice
                label={tr("Расстояние")}
                value={distance.enabled ? "yes" : "no"}
                onChange={(next) =>
                  setDistance(
                    { ...distance, enabled: next === "yes" },
                    next === "yes"
                      ? tr("Свои слова расстояния")
                      : tr("Слова расстояния — как в игре"),
                  )
                }
                options={[
                  { value: "no", label: tr("Как в игре") },
                  { value: "yes", label: tr("Свои слова") },
                ]}
              />
              <Hint>
                {tr(
                  "Серое слово в пустом поле — только пример. Пока вы не ввели своё, в игре остаются «км» и «м».",
                )}
              </Hint>
              <Hint>
                {tr("Цифры считает игра. Меняется только слово после них.")}
              </Hint>
              <Hint>
                {tr(
                  "Слово встанет везде, где игра пишет расстояние: гонки, задания, статистика.",
                )}
              </Hint>
            </V1Fine>
          </LayerRow>
        ) : (
          <V1AddRow
            icon={<Plus aria-hidden="true" />}
            label={tr("Добавить: {0}").replace(
              "{0}",
              tr(MINIMAP_V1_LAYERS.distance.label),
            )}
            onClick={() =>
              commit(
                MINIMAP_V1_LAYERS.distance.add(config),
                tr("Свои слова расстояния"),
                "distance",
              )
            }
          />
        )}
      </V1Group>
    </TabFrame>
  );
}

/* Длина круга GIF в игре — кадрами фильма мини-карты, с десятичным знаком языка окна. */
function gifSeconds(image, copy) {
  return String(
    (image.frames * (Number(image.delays?.[0]) || 100)) / 1000,
  ).replace(".", copy.decimal);
}
