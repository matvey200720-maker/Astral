/*
 * Малые вкладки V1 мастерской мини-карты: «Стрелка» и «Обзор» («Рамка» — `minimap-v1-frame.jsx`; слово владельца 10.12.2026, только альфа). Строки — слои из
 * `minimap-v1-layers.js`; органы те же, что в прежних панелях (`minimap-tools/MapPanels.jsx`), правка — теми же патчерами окна.
 * Выключателей у строк нет: скрыть штатное — «⋯ → Скрыть».
 */
import { MINIMAP_OTHERS_SCALE_LIMITS } from "@modovik/minimap-contract";
import { ArrowUp, Compass, Target, Users } from "../../../ui/icons.jsx";
import ColorField from "../../../ui/ColorField.jsx";
import Slider from "../../../ui/Slider.jsx";
import { V1Fine, V1Gallery, V1Group } from "../../../ui/v1/index.js";
import {
  MINIMAP_ZOOM_RANGE,
  MINIMAP_ZOOM_STATES,
  minimapZoomActive,
} from "../minimap-layout.js";
import {
  BigMapLink,
  ZOOM_STATE_LABELS,
  formatZoomFactor,
} from "../minimap-tools/MapPanels.jsx";
import { othersModeOf, playerMarkerModeOf } from "../minimap-unpicked.js";
import { tr, useTr } from "../../../../locales/ui.js";
import { minimapV1Hidden } from "./minimap-v1-layers.js";
import {
  Hint,
  LayerRow,
  MapTile,
  TabFrame,
  colourProps,
  ownPicture,
  usePictureInput,
} from "./minimap-v1-parts.jsx";

const withEffects = (config, patch) => ({
  ...config,
  effects: { ...config.effects, ...patch },
});
const percent = (value) => `${Math.round(Number(value) * 100)} %`;

/* ------------------------------------------------------------------ Стрелка */

export function ArrowTab({
  config,
  commit,
  patchEffects,
  uploadVisualAsset,
  assetUrls,
  open,
  onOpen,
}) {
  useTr();
  const effects = config.effects;
  const loaded = Boolean(effects.playerMarkerAssetId);
  const hidden = minimapV1Hidden(config, "arrow");
  const picture = usePictureInput({
    label: tr("Своя стрелка"),
    onFile: (file) =>
      uploadVisualAsset("playerMarker", file, "playerMarkerAssetId", {
        playerMarkerMode: "custom",
      }),
  });
  const mode = effects.playerMarkerMode;
  const modeName = mode === "custom" ? tr("Своя картинка") : tr("Как в игре");
  return (
    <TabFrame
      tab="arrow"
      label={tr("Стрелка")}
      summary={tr("Стрелка игрока и буква N как в игре")}
      config={config}
      commit={commit}
      open={open}
      onOpen={onOpen}
    >
      {picture.node}
      <V1Group title={tr("Поверх карты")}>
        <LayerRow
          id="arrow"
          config={config}
          commit={commit}
          onOpen={onOpen}
          withColor
          meta={`${modeName} · ${percent(effects.playerMarkerScale)}`}
          thumb={<ArrowUp aria-hidden="true" />}
          swatch={effects.playerMarkerColor}
        >
          {hidden ? (
            <Hint>
              {tr("Стрелка скрыта: глаз в строке вернёт её на карту.")}
            </Hint>
          ) : (
            <>
              {/* Как «Лого» в мастерской зон (эталон владельца к альфе 154): «+ Своя картинка» первой сама загружает файл,
                  загруженная встаёт плиткой и выбрана; новая загрузка заменяет прежнюю. Кнопки в «Тонкой настройке» нет. */}
              <V1Gallery
                label={tr("Вид стрелки")}
                value={mode}
                own={{
                  label: tr("Своя картинка"),
                  title: tr("Загрузить свою стрелку"),
                  onClick: picture.open,
                }}
                onChange={(next) =>
                  patchEffects(
                    { playerMarkerMode: next },
                    tr("Изменена стрелка игрока"),
                  )
                }
                items={[
                  {
                    id: "stock",
                    label: tr("Как в игре"),
                    image: (
                      <MapTile
                        config={withEffects(config, {
                          playerMarkerMode: "stock",
                        })}
                        assetUrls={assetUrls}
                      />
                    ),
                  },
                ]}
                {...ownPicture({
                  has: loaded,
                  stockId: "stock",
                  image: (
                    <MapTile
                      config={withEffects(config, {
                        playerMarkerMode: "custom",
                      })}
                      assetUrls={assetUrls}
                    />
                  ),
                  remove: () =>
                    patchEffects(
                      { playerMarkerAssetId: "", playerMarkerMode: "stock" },
                      tr("Своя картинка удалена"),
                      effects.playerMarkerAssetId,
                    ),
                })}
              />
              <ColorField
                {...colourProps(tr("Цвет стрелки"))}
                value={effects.playerMarkerColor}
                onChange={(playerMarkerColor) =>
                  patchEffects(
                    { playerMarkerColor },
                    tr("Изменён цвет стрелки"),
                  )
                }
              />
              <Slider
                label={tr("Размер")}
                ariaLabel={tr("Размер стрелки")}
                value={Math.round(effects.playerMarkerScale * 100)}
                min={10}
                max={300}
                unit=" %"
                onChange={(value) =>
                  patchEffects(
                    { playerMarkerScale: value / 100 },
                    tr("Изменён размер стрелки"),
                  )
                }
              />
              {playerMarkerModeOf(effects) !== mode ? (
                <Hint testId="marker-unpicked">
                  {tr("Картинка не выбрана — пока стоит стрелка как в игре")}
                </Hint>
              ) : null}
              <Hint>
                {tr("Цвет и размер меняют и штатную стрелку «Как в игре».")}
              </Hint>
              <Hint>
                {tr(
                  "При «Карта» = 0 % стрелка и буква N пропадают — и в кадре, и в игре. Карта — в «Положении карты».",
                )}
              </Hint>
            </>
          )}
        </LayerRow>
        <LayerRow
          id="north"
          config={config}
          commit={commit}
          onOpen={onOpen}
          meta={tr("Север карты: буква сверху радара")}
          thumb={<Compass aria-hidden="true" />}
          help={tr(
            "Север карты: буква сверху радара. Глаз в строке убирает её.",
          )}
        />
      </V1Group>
    </TabFrame>
  );
}

/* -------------------------------------------------------------------- Обзор */

export function ViewTab({
  config,
  commit,
  patchZoom,
  patchEffects,
  uploadVisualAsset,
  assetUrls,
  open,
  onOpen,
}) {
  useTr();
  const effects = config.effects;
  const loaded = Boolean(effects.othersAssetId);
  const hidden = minimapV1Hidden(config, "others");
  const picture = usePictureInput({
    label: tr("Своя метка"),
    onFile: (file) =>
      uploadVisualAsset("othersMarker", file, "othersAssetId", {
        othersMode: "custom",
      }),
  });
  const mode = effects.othersMode;
  const modeName = mode === "custom" ? tr("Своя картинка") : tr("Как в игре");
  const zoomText = MINIMAP_ZOOM_STATES.map(
    (state) =>
      `${ZOOM_STATE_LABELS[state]} ${formatZoomFactor(config.zoom[state])}`,
  ).join(" · ");
  return (
    <TabFrame
      tab="view"
      label={tr("Обзор")}
      summary={tr("Дальность и кружки как в игре")}
      config={config}
      commit={commit}
      open={open}
      onOpen={onOpen}
    >
      {picture.node}
      <V1Group title={tr("Карта")}>
        <LayerRow
          id="range"
          config={config}
          commit={commit}
          onOpen={onOpen}
          meta={zoomText}
          thumb={<Target aria-hidden="true" />}
        >
          {MINIMAP_ZOOM_STATES.map((state) => (
            <Slider
              key={state}
              label={ZOOM_STATE_LABELS[state]}
              value={config.zoom[state]}
              min={MINIMAP_ZOOM_RANGE.min}
              max={MINIMAP_ZOOM_RANGE.max}
              step={MINIMAP_ZOOM_RANGE.step}
              format={formatZoomFactor}
              onChange={(value) => patchZoom(state, value)}
            />
          ))}
          <V1Fine count={2}>
            <Hint>
              {minimapZoomActive(config.zoom)
                ? tr(
                    "Какую дальность показывать на карте, переключается в углу кадра.",
                  )
                : tr(
                    "Сейчас как в игре; в игру уходит та же таблица ступеней, что у модов «Масштаб мини-карты».",
                  )}
            </Hint>
            <BigMapLink />
          </V1Fine>
        </LayerRow>
      </V1Group>
      <V1Group title={tr("Поверх карты")}>
        <LayerRow
          id="others"
          config={config}
          commit={commit}
          onOpen={onOpen}
          meta={`${modeName} · ${percent(effects.othersScale)}`}
          thumb={<Users aria-hidden="true" />}
        >
          {hidden ? (
            <Hint>
              {tr("Кружки скрыты: глаз в строке вернёт их на карту.")}
            </Hint>
          ) : (
            <>
              <V1Gallery
                label={tr("Вид кружков")}
                value={mode}
                own={{
                  label: tr("Своя картинка"),
                  title: tr("Загрузить свою метку"),
                  onClick: picture.open,
                }}
                onChange={(next) =>
                  patchEffects(
                    { othersMode: next },
                    tr("Изменены метки других игроков"),
                  )
                }
                items={[
                  {
                    id: "stock",
                    label: tr("Как в игре"),
                    image: (
                      <MapTile
                        config={withEffects(config, { othersMode: "stock" })}
                        assetUrls={assetUrls}
                      />
                    ),
                  },
                ]}
                {...ownPicture({
                  has: loaded,
                  stockId: "stock",
                  image: (
                    <MapTile
                      config={withEffects(config, { othersMode: "custom" })}
                      assetUrls={assetUrls}
                    />
                  ),
                  remove: () =>
                    patchEffects(
                      { othersAssetId: "", othersMode: "stock" },
                      tr("Своя картинка удалена"),
                      effects.othersAssetId,
                    ),
                })}
              />
              <Slider
                label={tr("Размер меток")}
                value={Math.round(effects.othersScale * 100)}
                min={MINIMAP_OTHERS_SCALE_LIMITS[0] * 100}
                max={MINIMAP_OTHERS_SCALE_LIMITS[1] * 100}
                unit=" %"
                onChange={(value) =>
                  patchEffects(
                    { othersScale: value / 100 },
                    tr("Изменён размер меток других игроков"),
                  )
                }
              />
              {othersModeOf(effects) !== mode ? (
                <Hint testId="others-unpicked">
                  {tr("Картинка не выбрана — пока стоят кружки как в игре")}
                </Hint>
              ) : null}
              <Hint>
                {mode === "custom"
                  ? tr(
                      "Картинка встанет вместо кружка и кружков «выше/ниже»; цвет каждому игроку даст игра.",
                    )
                  : tr("Сработает, если сервер метит игроков кружком игры.")}
              </Hint>
              <Hint>
                {tr(
                  "Кружки людей в игре ставит и красит сама игра — цвет у каждого игрока свой.",
                )}
              </Hint>
            </>
          )}
        </LayerRow>
      </V1Group>
    </TabFrame>
  );
}

/* ------------------------------------------------------------------- Рамка */
