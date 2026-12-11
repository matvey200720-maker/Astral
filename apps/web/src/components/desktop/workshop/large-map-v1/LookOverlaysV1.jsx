/*
 * «Вид карты» в виде V1, группа «Поверх карты»: рельеф, 3D-здания, сетка координат, наклон радара. Слой «есть или нет»: пока он выключен,
 * строки нет, а в конце группы лежит «Добавить: …»; корзина в «⋯» слой выключает (значения остаются), «Вернуть как было» возвращает
 * значения, слой не выключая. Органы и пределы — те же, что у прежней панели (`world-map/MapPanel.jsx`, `MapVolume.jsx`, `MapTilt.jsx`,
 * `MapRelief.jsx`); весь рельеф со всеми готовыми видами и горизонталями — в «Тонкой настройке» строки.
 */
import {
  RADAR_TILT_STRENGTH,
  VOLUME_HEIGHT_RANGE,
  normalizeRadarTilt,
} from "@modovik/vector-map";
import { tr, useTr } from "../../../../locales/ui.js";
import Slider from "../../../ui/Slider.jsx";
import { Buildings, Cube, GridFour, Mountains } from "../../../ui/icons.jsx";
import {
  V1AddRow,
  V1Field,
  V1Fine,
  V1Part,
  V1Row,
} from "../../../ui/v1/index.js";
import ReliefPage, { reliefCaption } from "../world-map/MapRelief.jsx";
import { LookPicture, currentLook } from "../world-map/MapLooks.jsx";
import { radarTiltAngle } from "../world-map/MapTilt.jsx";
import { Hint, ColourV1 } from "./kit.jsx";
import {
  OVERLAYS,
  overlayAvailable,
  overlayChanged,
  overlayOffPatch,
  overlayOn,
  overlayOnPatch,
  overlayResetPatch,
} from "./look-model.js";

const ICON = {
  relief: Mountains,
  volume: Buildings,
  grid: GridFour,
  tilt: Cube,
};

const TITLE = {
  relief: () => tr("Рельеф"),
  volume: () => tr("3D-здания"),
  grid: () => tr("Сетка координат"),
  tilt: () => tr("Наклон радара"),
};

const ADDED = {
  relief: () => tr("Рельеф включён"),
  volume: () => tr("3D-здания включены"),
  grid: () => tr("Сетка показана"),
  tilt: () => tr("Наклон радара включён"),
};

const REMOVED = {
  relief: () => tr("Рельеф выключен"),
  volume: () => tr("3D-здания выключены"),
  grid: () => tr("Сетка скрыта"),
  tilt: () => tr("Наклон радара выключен"),
};

const KEY = {
  relief: "base.reliefOn",
  volume: "base.volumeBuildings",
  grid: "base.gridOpacity",
  tilt: "radar.tilt.on",
};

/* Две рамки с картинкой вида под одним углом — примерный вид радара (как в `MapTilt.jsx`). */
function TiltSamples({ config, thumbs, strength }) {
  const angle = radarTiltAngle(strength);
  const picture = <LookPicture look={currentLook(config)} thumbs={thumbs} />;
  return (
    <figure
      className="wmc-tilt-preview"
      data-map-tilt="preview"
      data-map-tilt-angle={angle}
    >
      <div className="wmc-tilt-frames">
        {[
          ["foot", "Пешком"],
          ["vehicle", "В машине"],
        ].map(([key, label]) => (
          <div className="wmc-tilt-frame" key={key} data-map-tilt-frame={key}>
            <div className="wmc-tilt-stage">
              <div
                className="wmc-tilt-plane"
                style={{ "--wmc-tilt": `${angle}deg` }}
              >
                {picture}
              </div>
            </div>
            <span className="wmc-hint">
              {tr(label)} · {angle}°
            </span>
          </div>
        ))}
      </div>
      <figcaption className="wmc-hint">
        {tr(
          "Примерный вид радара под выбранным наклоном, не кадр игры. В игре он зависит от разрешения и скорости.",
        )}
      </figcaption>
    </figure>
  );
}

/* Тело строки слоя: быстрые органы и «Тонкая настройка». */
function OverlayBody({ id, k, vector, patchBase }) {
  const { config } = k;
  const base = config.base;
  if (id === "relief")
    return (
      <>
        <Slider
          label={tr("Сила теней")}
          value={base.reliefShade}
          min={0}
          max={100}
          unit="%"
          onChange={(value) =>
            patchBase(
              { reliefShade: value },
              tr("Сила рельефа"),
              "base.reliefShade",
            )
          }
        />
        <V1Fine count={12}>
          <ReliefPage base={base} vector={vector} patchBase={patchBase} />
        </V1Fine>
      </>
    );
  if (id === "volume")
    return (
      <>
        <Slider
          label={tr("Высота зданий")}
          value={base.volumeHeight}
          min={VOLUME_HEIGHT_RANGE[0]}
          max={VOLUME_HEIGHT_RANGE[1]}
          unit={tr("м")}
          onChange={(volumeHeight) =>
            patchBase(
              { volumeHeight },
              tr("Высота зданий"),
              "base.volumeHeight",
            )
          }
        />
        <Hint>
          {tr(
            "В мини-карте здания настоящие (стенки, высоты по районам). На карте паузы объёма нет.",
          )}
        </Hint>
      </>
    );
  if (id === "grid")
    return (
      <>
        <Slider
          label={tr("Клеток в ширину")}
          value={base.gridStep}
          min={4}
          max={24}
          step={1}
          onChange={(value) =>
            patchBase({ gridStep: value }, tr("Шаг сетки"), "base.gridStep")
          }
        />
        <Slider
          label={tr("Видимость")}
          value={base.gridOpacity}
          min={5}
          max={100}
          unit="%"
          onChange={(value) =>
            patchBase(
              { gridOpacity: value },
              tr("Видимость сетки"),
              "base.gridOpacity",
            )
          }
        />
        <ColourV1
          label={tr("Цвет линий сетки")}
          value={base.gridColor}
          onChange={(value) =>
            patchBase({ gridColor: value }, tr("Цвет сетки"), "base.gridColor")
          }
        />
        <V1Fine count={3}>
          <V1Part
            title={tr("Буквы и цифры по краям")}
            visible={Boolean(base.gridLabels)}
            onVisibleChange={(on) =>
              patchBase(
                { gridLabels: on },
                tr("Подписи сетки"),
                "base.gridLabels",
              )
            }
          >
            <ColourV1
              label={tr("Цвет букв и цифр")}
              value={base.gridLabelColor || base.gridColor}
              onChange={(value) =>
                patchBase(
                  { gridLabelColor: value },
                  tr("Цвет букв сетки"),
                  "base.gridLabelColor",
                )
              }
            />
            <Slider
              label={tr("Размер букв и цифр")}
              value={base.gridLabelSize}
              min={50}
              max={200}
              step={5}
              unit="%"
              onChange={(value) =>
                patchBase(
                  { gridLabelSize: value },
                  tr("Размер букв сетки"),
                  "base.gridLabelSize",
                )
              }
            />
          </V1Part>
        </V1Fine>
      </>
    );
  const tilt = normalizeRadarTilt(config.radar?.tilt);
  const patchTilt = (patch, label, prop) =>
    k.onSection(
      { radar: { ...config.radar, tilt: { ...tilt, ...patch } } },
      label,
      prop,
    );
  return (
    <>
      <Slider
        label={tr("Сила наклона")}
        hint={tr("100 % — как в машине")}
        value={tilt.strength}
        min={RADAR_TILT_STRENGTH[0]}
        max={RADAR_TILT_STRENGTH[1]}
        unit="%"
        onChange={(strength) =>
          patchTilt({ strength }, tr("Сила наклона"), "radar.tilt.strength")
        }
      />
      <V1Fine count={2}>
        <V1Field>
          <Hint>
            {tr(
              "Мини-карта в углу встаёт под углом, как в машине: дальний край меньше, значки и метка маршрута остаются прямо. Большой радар остаётся как в игре.",
            )}
          </Hint>
        </V1Field>
        <TiltSamples
          config={config}
          thumbs={k.thumbs}
          strength={tilt.strength}
        />
      </V1Fine>
    </>
  );
}

/** Метка строки: что стоит у слоя сейчас. */
function overlayMeta(id, config, vector) {
  const base = config.base;
  if (id === "relief") return reliefCaption(base, vector);
  if (id === "volume") return `${base.volumeHeight} ${tr("м")}`;
  if (id === "grid") return `${base.gridStep} · ${base.gridOpacity} %`;
  return `${normalizeRadarTilt(config.radar?.tilt).strength} %`;
}

/**
 * Группа слоёв «Поверх карты»: включённые — строками, выключенные — «Добавить: …» в конце.
 * `open` / `setOpen` — какая строка раскрыта (общий список вкладки).
 */
export default function LookOverlaysV1({ k, vector, patchBase, setOpen }) {
  useTr();
  const { config } = k;
  const onList = OVERLAYS.filter((id) => overlayOn[id](config));
  const addable = OVERLAYS.filter(
    (id) => !overlayOn[id](config) && overlayAvailable(id, config, vector),
  );
  const write = (id, patch, label) => k.onSection(patch, label, KEY[id]);
  return (
    <>
      {onList.map((id) => {
        const Icon = ICON[id];
        return (
          <V1Row
            key={id}
            id={`overlay:${id}`}
            title={TITLE[id]()}
            meta={overlayMeta(id, config, vector)}
            thumb={<Icon aria-hidden="true" />}
            changed={overlayChanged(id, config)}
            menu={{
              onReset: () =>
                write(id, overlayResetPatch(id, config), TITLE[id]()),
              onRemove: () =>
                write(id, overlayOffPatch(id, config), REMOVED[id]()),
            }}
          >
            <OverlayBody id={id} k={k} vector={vector} patchBase={patchBase} />
          </V1Row>
        );
      })}
      {addable.length > 0 ? (
        <div className="lmv1-adds" role="group" aria-label={tr("Добавить")}>
          {addable.map((id) => (
            <V1AddRow
              key={id}
              label={`${tr("Добавить")}: ${TITLE[id]()}`}
              onClick={() => {
                write(id, overlayOnPatch(id, config), ADDED[id]());
                setOpen?.(`overlay:${id}`);
              }}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}
