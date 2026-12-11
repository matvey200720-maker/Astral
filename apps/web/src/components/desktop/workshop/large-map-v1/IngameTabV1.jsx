/*
 * Вкладка «Карта в игре» в виде V1 («на месте строки», только альфа): как карта открывается на паузе — отдаление, чёткость, размытие за
 * картой. Органы и ключи те же, что у `WorldMapGamePanels.jsx` и `world-map/MapPanelPages.jsx` (`export.detail`, `zoom.distance`,
 * `pauseMap.blur`): три плитки и ползунок отдаления — одно и то же значение, в одном месте; «Чёткость» живёт только здесь (во вкладке
 * «Вид карты» её строка ведёт сюда).
 *
 * Чего нет в проекте: «Подпись при открытии: Крупнее / Мельче» с макета — у карты в игре хранится только отдаление, органа нет, поэтому
 * во «Всё сразу» одна кнопка «Как в игре» (отдаление, чёткость и размытие — штатные).
 */
import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_ATLAS,
  MAP_ZOOM_PRESETS,
  MAP_ZOOM_RANGE,
  atlasSize,
  mapZoomView,
  worldMapDiffersFromGame,
  worldMapVideoWeight,
} from "@modovik/vector-map";
import { tr, useTr } from "../../../../locales/ui.js";
import Button from "../../../ui/Button.jsx";
import Slider from "../../../ui/Slider.jsx";
import { ArrowCounterClockwise } from "../../../ui/icons.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Gallery,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import { workshopFallbackMediaBySlot } from "../../../../workshop-visuals.js";
import { MapInGamePanel } from "../WorldMapGamePanels.jsx";
import { Hint } from "./kit.jsx";
import { factoryMap } from "./base-utils.js";

const megabytes = (bytes) => Math.max(1, Math.round(bytes / (1024 * 1024)));
const times = (value) => `×${Number(value).toFixed(1).replace(".", ",")}`;

/* Вес карты в видеопамяти: считается только при наличии сцены и пересчитывается при смене сцены или проекта. */
function useVideoWeight(scene, config) {
  return useMemo(
    () => (scene ? worldMapVideoWeight(scene, config) : null),
    [scene, config],
  );
}

/* Кадр при открытии: экран 16:9 и карта в том масштабе, с которым она откроется по Esc (как `MapZoomPreview` прежней панели). */
function ZoomSample({ zoom, image, backdrop, atlas }) {
  const view = mapZoomView(zoom);
  const size = atlasSize(atlas || DEFAULT_ATLAS);
  const height = (size.height / view.height) * 100;
  const width = (size.width / view.width) * 100;
  return (
    <figure className="wmc-zoom-preview">
      <div className="wmc-zoom-screen" style={{ background: backdrop }}>
        <img
          src={image}
          alt=""
          draggable="false"
          style={{
            width: `${width}%`,
            height: `${height}%`,
            left: `${(100 - width) / 2}%`,
            top: `${(100 - height) / 2}%`,
          }}
        />
      </div>
      <figcaption className="wmc-hint">
        {tr(
          "Примерный кадр: так карта откроется по Esc. Игра ставит в центр вас, а не середину штата.",
        )}
      </figcaption>
    </figure>
  );
}

/* Переход к органу из других мест (возврат из мини-карты ведёт к чёткости): раскрыть строку и подсветить её. */
function useFocusRow(focus, setOpen) {
  const target = focus?.target;
  const stamp = focus?.stamp;
  useEffect(() => {
    if (target === "detail") setOpen("detail");
  }, [target, stamp, setOpen]);
}

export default function IngameTabV1({ k }) {
  useTr();
  const { config } = k;
  const [open, setOpen] = useState("zoom");
  useFocusRow(k.gameFocus, setOpen);
  const weight = useVideoWeight(k.gameScene, config);
  const factory = factoryMap();
  const zoom = config.zoom;
  const detail = config.export.detail;
  const blurOn = config.pauseMap.blur !== "off";
  const zoomChanged = zoom.distance !== factory.zoom.distance;
  const detailChanged = detail !== factory.export.detail;
  const changed = Number(zoomChanged) + Number(detailChanged) + Number(blurOn);

  const send = (section, change, label, prop) =>
    k.onSection({ [section]: change }, label, prop);
  const setZoom = (distance) =>
    send(
      "zoom",
      { ...zoom, distance },
      tr("Отдаление карты в игре"),
      "zoom.distance",
    );
  const setDetail = (next) =>
    send(
      "export",
      { ...config.export, detail: next },
      tr("Чёткость карты в игре"),
      "export.detail",
    );
  const setBlur = (on) =>
    send(
      "pauseMap",
      { ...config.pauseMap, blur: on ? "game" : "off" },
      on
        ? tr("Размытие за картой включено")
        : tr("Размытие за картой выключено"),
      "pauseMap.blur",
    );
  const resetAll = () =>
    k.onSection(
      {
        zoom: { ...zoom, distance: factory.zoom.distance },
        export: { ...config.export, detail: factory.export.detail },
        pauseMap: { ...config.pauseMap, blur: factory.pauseMap.blur },
      },
      tr("Отдаление, чёткость и размытие возвращены"),
    );

  const preset = MAP_ZOOM_PRESETS.find(
    (item) => item.distance === zoom.distance,
  );
  const image =
    k.baseRaster?.href ||
    k.template?.image ||
    workshopFallbackMediaBySlot["large-map"]?.[0] ||
    "";
  const level = [4, 6].includes(detail) ? detail : 4;
  const weightNote = weight
    ? `≈ ${megabytes(weight.byDetail?.[level] || weight.bytes)} ${tr("МБ")}`
    : null;
  const tileSide = k.tiles?.[0]?.width || 0;
  const vectorLayer = !worldMapDiffersFromGame(config);

  /* Список слоёв — прямо в `.lmv1`, без своей обёртки: правило каркаса «строки листаются своим окном над подвалом» берёт один
     уровень обёртки (v1-core 10.12), а с двумя подвал «Вернуть всё» прилипал поверх строк. */
  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      label={tr("Карта в игре")}
      footer={
        <V1ResetBar
          changed={changed}
          idleText={tr("Как в игре")}
          onResetAll={resetAll}
        />
      }
    >
      <V1AllAtOnce summary={tr("Один режим на всё")} applied={changed > 0}>
        <Hint>
          {tr(
            "Отдаление, чёткость и размытие за картой — штатные, как в игре.",
          )}
        </Hint>
        <Button
          size="sm"
          variant="secondary"
          icon={<ArrowCounterClockwise />}
          disabled={changed === 0}
          onClick={resetAll}
        >
          {tr("Как в игре")}
        </Button>
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Как открывается")}>
        <V1Row
          id="zoom"
          title={tr("Отдаление при открытии")}
          meta={`${times(zoom.distance)}${preset ? ` · ${tr(preset.label)}` : ""}`}
          changed={zoomChanged}
          menu={{ onReset: () => setZoom(factory.zoom.distance) }}
        >
          <V1Gallery
            label={tr("Отдаление карты при открытии")}
            items={MAP_ZOOM_PRESETS.map((item) => ({
              id: String(item.distance),
              label: tr(item.label),
              title: `${tr(item.label)} — ${tr(item.hint)}`,
              image: <b className="lmv1-zoom-x">{times(item.distance)}</b>,
            }))}
            value={String(zoom.distance)}
            onChange={(id) => setZoom(Number(id))}
          />
          <Slider
            label={tr("Отдаление")}
            value={zoom.distance}
            min={MAP_ZOOM_RANGE.min}
            max={MAP_ZOOM_RANGE.max}
            step={MAP_ZOOM_RANGE.step}
            format={times}
            onChange={setZoom}
          />
          <Hint>
            {tr(
              "Три плитки и ползунок — одно и то же значение, в одном месте.",
            )}
          </Hint>
          <V1Fine count={3}>
            {image ? (
              <ZoomSample
                zoom={zoom}
                image={image}
                backdrop={config.base.backdropColor}
                atlas={k.atlas}
              />
            ) : null}
            <Hint>
              {preset?.id === "game"
                ? tr(
                    "Карта открывается как в игре. Отдалите её — и штат будет виден целиком сразу, без прокрутки колесом.",
                  )
                : tr(
                    "Карта откроется дальше, и колесом её можно будет отдалить до этого же вида. Приближение остаётся штатным.",
                  )}
            </Hint>
            {!vectorLayer ? (
              <Hint>
                {tr(
                  "Вы изменили карту, поэтому при установке Astral выключит штатный векторный слой карты паузы: иначе при приближении игра рисует поверх вашей карты свою, и ваша «пропадает». Мини-карта в углу экрана пойдёт в цветах вашей карты.",
                )}
              </Hint>
            ) : null}
          </V1Fine>
        </V1Row>
        <V1Row
          id="detail"
          title={tr("Чёткость при приближении")}
          meta={[tr(detail === 6 ? "Очень чёткая" : "Чёткая"), weightNote]
            .filter(Boolean)
            .join(" · ")}
          changed={detailChanged}
          menu={{ onReset: () => setDetail(factory.export.detail) }}
        >
          <MapInGamePanel
            part="detail"
            config={config}
            tileSide={tileSide}
            weight={weight}
            live={k.liveMap}
            onDetail={setDetail}
          />
        </V1Row>
      </V1Group>
      <V1Group title={tr("Фон")}>
        {blurOn ? (
          <V1Row
            id="blur"
            title={tr("Размытие за картой")}
            meta={tr("Как в игре: пока открыта карта, игра за ней размыта.")}
            changed
            menu={{ onRemove: () => setBlur(false) }}
            /* Добавленный слой: убирается «⋯ → Удалить», «Да / Нет» в теле его дублировало (слово владельца 10.12, альфа 154,
                 п. 3). Других настроек нет — строка не раскрывается, пояснение в «?». */
            help={tr(
              "Размытие видно только в игре; в редакторе показан образец.",
            )}
          />
        ) : (
          <V1AddRow
            label={`${tr("Добавить")}: ${tr("Размытие за картой")}`}
            onClick={() => {
              setBlur(true);
              setOpen("blur");
            }}
          />
        )}
      </V1Group>
    </V1Layers>
  );
}
