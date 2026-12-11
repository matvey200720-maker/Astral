/*
 * Вкладка «Метки» вида V1 мастерской мини-карты (слово владельца 10.12.2026, только альфа): метка GPS, линия к ней и точность маршрута.
 * Органы те же, что в прежних панелях (`minimap-tools/GpsPanels.jsx`): значки — `GpsIconArt`, кадр маршрута — `RouteFrame`, запись — `patchGps` окна.
 * Тяжёлое (плитки пути по узлам дорог) считается только у раскрытой строки «Точность маршрута».
 */
import {
  GPS_LINE_LIMITS,
  GPS_LINE_STYLES,
  GPS_MARKER_HUD,
  GPS_MARKER_ICONS,
  GPS_MARKER_LIMITS,
  gpsLinePattern,
} from "@modovik/minimap-contract/gps-marker";
import { MapPin, Path, Target } from "../../../ui/icons.jsx";
import ColorField from "../../../ui/ColorField.jsx";
import Slider from "../../../ui/Slider.jsx";
import { V1Fine, V1Gallery, V1Group } from "../../../ui/v1/index.js";
import GpsIconArt from "../../../../features/workshop/gps-editor/GpsIconArt.jsx";
import { GPS_ICON_PICTURE_TYPES } from "../../../../features/workshop/gps-editor/gps-icons.js";
import { gpsKilometres } from "../../../../features/workshop/gps-editor/gps-scene.js";
import RouteFrame from "../minimap-tools/RouteFrame.jsx";
import { useMarkerIcon, useRouteModel } from "../minimap-tools/route-model.js";
import { localKilometres, useMinimapCopy } from "../minimap-lang.js";
import { tr, useTr } from "../../../../locales/ui.js";
import { minimapV1Hidden } from "./minimap-v1-layers.js";
import {
  Choice,
  Hint,
  LayerRow,
  TabFrame,
  ownPicture,
  usePictureInput,
} from "./minimap-v1-parts.jsx";

/* Быстрые цвета метки и линии — те же, что в прежней панели. */
const SWATCHES = Object.freeze([
  GPS_MARKER_HUD.HUD_COLOUR_WAYPOINT,
  "#e8202a",
  "#ff7a00",
  "#ffc21a",
  "#2bd96b",
  "#22d3ee",
  "#2f6bff",
  "#ff2bd6",
  "#f0f0f0",
]);
const times = (value) => `×${String(value).replace(".", ",")}`;
/* Прозрачность в окне — проценты «насколько прозрачна»; в проекте — непрозрачность. */
const transparency = (opacity) => Math.round((1 - opacity) * 100);
const opacityOf = (percent) => Math.round(100 - percent) / 100;

/* Образец вида линии на плитке — тем же узором, что уйдёт в игру. */
function LineArt({ style, colour }) {
  const width = 5;
  const pattern = gpsLinePattern({ ...style, style: style.id });
  return (
    <svg width="64" height="20" viewBox="0 0 72 20" aria-hidden="true">
      <line
        x1="6"
        y1="10"
        x2="66"
        y2="10"
        stroke={colour}
        strokeWidth={width}
        strokeLinecap="round"
        strokeDasharray={
          pattern ? pattern.map((value) => value * width).join(" ") : undefined
        }
      />
    </svg>
  );
}

/* Два готовых пути на одной карте: «Как в игре» и «Улучшенный». Модель считается, только пока строка раскрыта. */
function AccuracyBody({ gps, scene, onGps }) {
  useTr();
  const copy = useMinimapCopy();
  const model = useRouteModel(scene);
  const icon = useMarkerIcon(gps, scene);
  const { distances } = model;
  const km = (metres) =>
    metres ? localKilometres(copy, gpsKilometres(metres)) : undefined;
  return (
    <>
      <V1Gallery
        label={tr("Точность маршрута")}
        size="lg"
        value={gps.route.accuracy}
        onChange={(accuracy) =>
          onGps(
            { route: { accuracy } },
            accuracy === "direct"
              ? tr("Маршрут улучшенный")
              : tr("Маршрут как в игре"),
          )
        }
        items={[
          {
            id: "stock",
            label: tr("Как в игре"),
            title: tr(
              "GPS Rockstar: объезжает односторонние улицы, участки без GPS и закрытые дороги",
            ),
            badge: km(distances?.stock),
            image: (
              <RouteFrame
                model={model}
                variant="stock"
                gps={gps}
                icon={icon}
                thumb
              />
            ),
          },
          {
            id: "direct",
            label: tr("Улучшенный"),
            title: tr(
              "Короче и быстрее: все дороги в обе стороны, без запретов GPS",
            ),
            badge: km(distances?.direct),
            image: (
              <RouteFrame
                model={model}
                variant="direct"
                gps={gps}
                icon={icon}
                thumb
              />
            ),
          },
        ]}
      />
      <V1Fine count={2}>
        <Hint>
          {tr(
            "Проверено в игре от площади Легион: с улучшенным маршрутом все шесть путей нашлись и не длиннее штатных — Форт-Занкудо 7,10 → 6,01 км, Палето-Бэй 10,53 → 9,48 км.",
          )}
        </Hint>
        <Hint>
          {tr(
            "Узлы дорог общие у GPS и у машин прохожих: в сюжете и на серверах с трафиком машины поедут по ним в обе стороны в одну полосу. Улицы и их названия остаются вашими.",
          )}
        </Hint>
      </V1Fine>
    </>
  );
}

export function GpsTab({
  config,
  commit,
  patchGps,
  gpsScene,
  pictureBusy,
  pictureError,
  importGpsPicture,
  open,
  onOpen,
}) {
  useTr();
  const copy = useMinimapCopy();
  const gps = config.gps;
  const { marker } = gps;
  const { line } = gps.route;
  const hidden = minimapV1Hidden(config, "marker");
  const { stockImage, picture } = gpsScene;
  const file = usePictureInput({
    accept: GPS_ICON_PICTURE_TYPES.join(","),
    label: tr("Своя картинка значка метки"),
    onFile: (next) => importGpsPicture?.(next),
  });
  const lineColour = line.colorMode === "custom" ? line.color : marker.color;
  const patchLine = (patch, label) =>
    patchGps({ route: { line: { ...line, ...patch } } }, label);
  const dashed = ["dashed", "broken", "dashdot"].includes(line.style);
  const lineStyleName = (style) =>
    copy.lineStyles[style.id]?.label ?? tr(style.label);
  const art = (icon) => (
    <GpsIconArt
      icon={icon}
      color={marker.color}
      stockImage={stockImage}
      picture={picture}
    />
  );
  return (
    <TabFrame
      tab="gps"
      label={tr("Метки")}
      summary={tr("Один цвет и прозрачность на метку и линию")}
      config={config}
      commit={commit}
      open={open}
      onOpen={onOpen}
      allBody={
        <>
          <ColorField
            label={tr("Цвет метки и линии")}
            value={marker.color}
            swatches={SWATCHES}
            editable
            onChange={(color) =>
              patchGps(
                {
                  marker: { color },
                  route: { line: { ...line, colorMode: "marker" } },
                },
                tr("Один цвет на метку и линию"),
              )
            }
          />
          <Slider
            label={tr("Прозрачность обоих")}
            value={transparency(marker.opacity)}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(percent) =>
              patchGps(
                {
                  marker: { opacity: opacityOf(percent) },
                  route: { line: { ...line, opacity: opacityOf(percent) } },
                },
                tr("Прозрачность метки и линии"),
              )
            }
          />
        </>
      }
    >
      {file.node}
      <V1Group title={tr("Метка")}>
        <LayerRow
          id="marker"
          config={config}
          commit={commit}
          onOpen={onOpen}
          withColor
          meta={`${tr(GPS_MARKER_ICONS.find((item) => item.id === marker.icon)?.label ?? "Своя картинка")} · ${times(marker.size)}`}
          thumb={<MapPin aria-hidden="true" />}
          swatch={marker.color}
        >
          {hidden ? (
            <Hint>{tr("Метка скрыта: глаз в строке вернёт её на карту.")}</Hint>
          ) : (
            <>
              <V1Gallery
                label={tr("Значок метки")}
                value={marker.icon}
                own={{
                  label: tr("Своя картинка"),
                  onClick: file.open,
                  disabled: pictureBusy,
                }}
                onChange={(icon) =>
                  patchGps({ marker: { icon } }, tr("Значок метки GPS"))
                }
                items={[
                  ...GPS_MARKER_ICONS.map((item) => ({
                    id: item.id,
                    label: tr(item.label),
                    image: art(item.id),
                  })),
                ]}
                {...ownPicture({
                  has: Boolean(marker.assetId),
                  stockId: "stock",
                  image: art("custom"),
                  remove: () =>
                    patchGps(
                      { marker: { assetId: "", icon: "stock" } },
                      tr("Своя картинка удалена"),
                      marker.assetId,
                    ),
                })}
              />
              <ColorField
                label={tr("Цвет")}
                ariaLabel={tr("Цвет метки")}
                value={marker.color}
                swatches={SWATCHES}
                editable
                onChange={(color) =>
                  patchGps({ marker: { color } }, tr("Цвет метки GPS"))
                }
              />
              <Slider
                label={tr("Размер")}
                ariaLabel={tr("Размер метки")}
                value={marker.size}
                min={GPS_MARKER_LIMITS.size.min}
                max={GPS_MARKER_LIMITS.size.max}
                step={GPS_MARKER_LIMITS.size.step}
                format={times}
                onChange={(size) =>
                  patchGps({ marker: { size } }, tr("Размер метки GPS"))
                }
              />
              <V1Fine count={3}>
                <Slider
                  label={tr("Прозрачность метки")}
                  value={transparency(marker.opacity)}
                  min={0}
                  max={100}
                  step={1}
                  unit="%"
                  onChange={(percent) =>
                    patchGps(
                      { marker: { opacity: opacityOf(percent) } },
                      tr("Прозрачность метки GPS"),
                    )
                  }
                />
                <Hint>
                  {pictureError
                    ? pictureError
                    : marker.assetId
                      ? picture
                        ? tr("Своя картинка выбрана")
                        : tr(
                            "Своей картинки нет на этом компьютере — выберите файл заново",
                          )
                      : pictureBusy
                        ? tr("Читаем…")
                        : tr(
                            "Своя картинка: PNG с прозрачностью ложится силуэтом",
                          )}
                </Hint>
                <Hint>
                  {tr(
                    "Этим цветом игра красит и значок метки, и линию маршрута к ней — на радаре и на карте паузы. Свой цвет линии — в «Маршруте».",
                  )}
                </Hint>
                <Hint>
                  {tr(
                    "×1 и 0 % — как в игре; 100 % — метки не видно, линия к ней остаётся. Размер и прозрачность уходят в сам значок метки в minimap.gfx: им игра ставит метку на радар и на карту паузы.",
                  )}
                </Hint>
              </V1Fine>
            </>
          )}
        </LayerRow>
      </V1Group>
      <V1Group title={tr("Маршрут")}>
        <LayerRow
          id="line"
          config={config}
          commit={commit}
          onOpen={onOpen}
          withColor
          meta={`${lineStyleName(GPS_LINE_STYLES.find((item) => item.id === line.style) ?? GPS_LINE_STYLES[0])} · ${times(line.width)}`}
          thumb={<Path aria-hidden="true" />}
          swatch={lineColour}
        >
          <V1Gallery
            label={tr("Вид линии")}
            value={line.style}
            onChange={(id) => {
              const style = GPS_LINE_STYLES.find((item) => item.id === id);
              patchLine(
                {
                  style: id,
                  ...(style.dash ? { dash: style.dash } : {}),
                  ...(style.gap ? { gap: style.gap } : {}),
                },
                copy.lineStyleStep(lineStyleName(style)),
              );
            }}
            items={GPS_LINE_STYLES.map((style) => ({
              id: style.id,
              label: lineStyleName(style),
              title: copy.lineStyles[style.id]?.note ?? tr(style.note),
              image: <LineArt style={style} colour={lineColour} />,
            }))}
          />
          <Choice
            label={tr("Цвет линии")}
            value={line.colorMode === "custom" ? "yes" : "no"}
            onChange={(next) =>
              patchLine(
                {
                  colorMode: next === "yes" ? "custom" : "marker",
                  color:
                    next === "yes" && line.color === marker.color
                      ? "#22d3ee"
                      : line.color,
                },
                next === "yes"
                  ? tr("Свой цвет линии маршрута")
                  : tr("Линия маршрута — цветом метки"),
              )
            }
            options={[
              { value: "no", label: tr("Цветом метки") },
              { value: "yes", label: tr("Свой цвет") },
            ]}
          />
          {line.colorMode === "custom" ? (
            <ColorField
              label={tr("Цвет")}
              ariaLabel={tr("Цвет линии")}
              value={line.color}
              swatches={SWATCHES}
              editable
              onChange={(color) =>
                patchLine({ color }, tr("Цвет линии маршрута"))
              }
            />
          ) : null}
          <Slider
            label={tr("Толщина")}
            value={line.width}
            min={GPS_LINE_LIMITS.width.min}
            max={GPS_LINE_LIMITS.width.max}
            step={GPS_LINE_LIMITS.width.step}
            format={times}
            onChange={(width) =>
              patchLine({ width }, tr("Толщина линии маршрута"))
            }
          />
          <Slider
            label={tr("Непрозрачность")}
            value={Math.round(line.opacity * 100)}
            min={0}
            max={100}
            step={1}
            unit=" %"
            onChange={(percent) =>
              patchLine(
                { opacity: percent / 100 },
                tr("Прозрачность линии маршрута"),
              )
            }
          />
          <V1Fine count={3}>
            {dashed ? (
              <Slider
                label={tr("Длина штриха")}
                value={line.dash}
                min={GPS_LINE_LIMITS.dash.min}
                max={GPS_LINE_LIMITS.dash.max}
                step={GPS_LINE_LIMITS.dash.step}
                format={times}
                onChange={(dash) =>
                  patchLine({ dash }, tr("Длина штриха линии маршрута"))
                }
              />
            ) : null}
            {line.style !== "solid" ? (
              <Slider
                label={tr("Промежуток")}
                value={line.gap}
                min={GPS_LINE_LIMITS.gap.min}
                max={GPS_LINE_LIMITS.gap.max}
                step={GPS_LINE_LIMITS.gap.step}
                format={times}
                onChange={(gap) =>
                  patchLine({ gap }, tr("Промежуток линии маршрута"))
                }
              />
            ) : null}
            <Hint testId="gps-route-limits">
              {tr(
                "Толщина, вид и прозрачность — у всех линий GPS: к метке, заданий и сервера. Свой цвет — только у линии к вашей метке.",
              )}
            </Hint>
          </V1Fine>
        </LayerRow>
        <LayerRow
          id="accuracy"
          config={config}
          commit={commit}
          onOpen={onOpen}
          meta={
            gps.route.accuracy === "direct"
              ? tr("Улучшенный")
              : tr("Как в игре")
          }
          thumb={<Target aria-hidden="true" />}
        >
          <AccuracyBody gps={gps} scene={gpsScene} onGps={patchGps} />
        </LayerRow>
      </V1Group>
    </TabFrame>
  );
}
