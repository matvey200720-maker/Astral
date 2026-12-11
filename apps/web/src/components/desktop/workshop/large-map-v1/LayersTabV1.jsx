/*
 * Вкладка «Слои» в виде V1 («на месте строки», только альфа). Шесть чипов прежней панели стали строками: «Суша», «Дороги», «Постройки»
 * (только у векторной карты игры — как и прежние чипы) и «Подписи и значки», «Зоны», «Рисунок». Выключателей у строк нет: «⋯» у слоя —
 * «Цвет» (у земли), «Скрыть» или «Показать». Всё дерево до объектов (порядок перетаскиванием, замки, группы, переименование, поиск) лежит
 * в «Тонкой настройке» как есть — прежний `WorldMapLayers` без изменений.
 *
 * Чего нет в проекте: «Непрозрачности» слоя (ключа нет у суши и дорог) и отдельного выключателя «значки без подписей» — подписи и значки
 * лежат в одном слое (`markers.enabled`), поэтому строка одна: «Подписи и значки».
 */
import { useState } from "react";
import { normalizeWorldMap, setMapColor } from "@modovik/vector-map";
import { tr, useTr } from "../../../../locales/ui.js";
import Button from "../../../ui/Button.jsx";
import { CaretRight, Eye, EyeSlash } from "../../../ui/icons.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import WorldMapLayers from "../WorldMapLayers.jsx";
import { layerRowTitle } from "../world-map-customizer/map-helpers.js";
import { ColourV1 } from "./kit.jsx";
import { LAYERS_SPEC, pull } from "./props.js";
import { TAB_START_TOOL } from "./tabs.js";

/* Слои земли: ключ в `base.hidden` и цвет в `base.<ключ>`. */
const GROUND = ["land", "roads", "buildings"];
const GROUND_TITLE = {
  land: () => tr("Суша"),
  roads: () => tr("Дороги"),
  buildings: () => tr("Постройки"),
};

/* Слои поверх карты: раздел проекта, подпись, вкладка, где его правят. */
const OVERLAY_LAYERS = [
  ["markers", () => tr("Подписи и значки"), "labels"],
  ["zones", () => tr("Зоны"), "areas"],
  ["paint", () => tr("Рисунок"), "draw"],
];

const TAB_NAME = {
  labels: () => tr("Подписи и значки"),
  areas: () => tr("Зоны"),
  draw: () => tr("Рисунок"),
};

const countOf = (config, section) => config[section]?.items?.length ?? 0;

/* Проект с включённым или выключенным слоем: те же записи, что у прежних чипов `WorldMapLayers.jsx`. */
function withGround(config, layer, hide) {
  const hidden = config.base.hidden ?? [];
  const rest = hide
    ? hidden.includes(layer)
      ? hidden
      : hidden.concat(layer)
    : hidden.filter((item) => item !== layer);
  return normalizeWorldMap({
    ...config,
    base: { ...config.base, hidden: rest },
  });
}

function withSection(config, section, visible) {
  return normalizeWorldMap({
    ...config,
    [section]: { ...config[section], enabled: visible },
  });
}

export default function LayersTabV1({ k }) {
  useTr();
  const { config } = k;
  const [open, setOpen] = useState(null);
  const vector = Boolean(k.baseGeometry) && k.scene?.source === "game";
  const hidden = config.base.hidden ?? [];
  const groundOn = (layer) => !hidden.includes(layer);
  const overlayOn = (section) => config[section]?.enabled !== false;

  const hiddenCount =
    OVERLAY_LAYERS.filter(([section]) => config[section]?.enabled === false)
      .length +
    (vector ? GROUND.filter((layer) => hidden.includes(layer)).length : 0);

  const setAll = (visible) => {
    let next = config;
    for (const [section] of OVERLAY_LAYERS)
      next = withSection(next, section, visible);
    if (vector)
      for (const layer of GROUND) next = withGround(next, layer, !visible);
    k.apply(next, visible ? tr("Все слои показаны") : tr("Все слои скрыты"));
  };

  const flipGround = (layer, hide) =>
    k.apply(
      withGround(config, layer, hide),
      hide
        ? tr("Слой «{title}» скрыт").replace("{title}", GROUND_TITLE[layer]())
        : tr("Слой «{title}» показан").replace(
            "{title}",
            GROUND_TITLE[layer](),
          ),
    );
  const flipSection = (section, title, visible) =>
    k.apply(
      withSection(config, section, visible),
      (visible ? tr("«{title}» показаны") : tr("«{title}» скрыты")).replace(
        "{title}",
        title,
      ),
    );

  const goTab = (tab) => k.chooseTool(TAB_START_TOOL[tab]);

  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      label={tr("Слои")}
      footer={
        <V1ResetBar
          changed={hiddenCount}
          idleText={tr("Все слои показаны")}
          onResetAll={() => setAll(true)}
        />
      }
    >
      <V1AllAtOnce summary={tr("Показать или скрыть все слои")}>
        <div className="lmv1-buttons">
          <Button
            size="sm"
            variant="secondary"
            icon={<Eye />}
            disabled={hiddenCount === 0}
            onClick={() => setAll(true)}
          >
            {tr("Показать все слои")}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<EyeSlash />}
            onClick={() => setAll(false)}
          >
            {tr("Скрыть все слои")}
          </Button>
        </div>
      </V1AllAtOnce>
      <V1Divider />
      {k.selected ? (
        <Button
          className="wmc-nav-row wmc-layers-edit"
          variant="ghost"
          block
          caption={tr("Изменить выбранное")}
          trailing={<CaretRight aria-hidden="true" />}
          onClick={() => k.openForEdit(k.selection)}
        >
          {layerRowTitle(k.selected)}
        </Button>
      ) : null}
      {vector ? (
        <V1Group title={tr("Карта")}>
          {GROUND.map((layer) => {
            const id = `ground:${layer}`;
            const shown = groundOn(layer);
            return (
              <V1Row
                key={layer}
                id={id}
                title={GROUND_TITLE[layer]()}
                swatch={config.base[layer]}
                state={shown ? null : "hidden"}
                menu={{
                  onColor: () => setOpen(id),
                  stock: true,
                  hidden: !shown,
                  onHide: () => flipGround(layer, true),
                  onShow: () => flipGround(layer, false),
                }}
              >
                <ColourV1
                  label={tr("Цвет")}
                  value={config.base[layer]}
                  onChange={(color) =>
                    k.apply(
                      setMapColor(config, layer, color, {
                        geometry: true,
                        detected: false,
                      }),
                      tr("Цвет: {name}").replace(
                        "{name}",
                        GROUND_TITLE[layer]().toLowerCase(),
                      ),
                      `color.${layer}`,
                    )
                  }
                />
              </V1Row>
            );
          })}
        </V1Group>
      ) : null}
      <V1Group title={tr("Поверх карты")}>
        {OVERLAY_LAYERS.map(([section, title, tab]) => {
          const shown = overlayOn(section);
          const name = title();
          return (
            <V1Row
              key={section}
              id={`layer:${section}`}
              title={name}
              count={countOf(config, section)}
              state={shown ? null : "hidden"}
              menu={{
                stock: true,
                hidden: !shown,
                onHide: () => flipSection(section, name, false),
                onShow: () => flipSection(section, name, true),
              }}
            >
              <Button
                size="sm"
                variant="secondary"
                icon={<CaretRight />}
                onClick={() => goTab(tab)}
              >
                {`${tr("Открыть")}: ${TAB_NAME[tab]()}`}
              </Button>
            </V1Row>
          );
        })}
      </V1Group>
      <V1Fine count={2}>
        <div className="lmv1-tree">
          <WorldMapLayers {...pull(k, LAYERS_SPEC)} />
        </div>
      </V1Fine>
    </V1Layers>
  );
}
