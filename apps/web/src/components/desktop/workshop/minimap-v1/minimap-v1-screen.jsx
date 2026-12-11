/*
 * Вкладка «Положение карты» вида V1 мастерской мини-карты (слово владельца 10.12.2026, только альфа): «На экране» — строка «Мини-карта» (где стоит
 * карта, прозрачность и размер, экран игры, развёрнутый радар — тот же орган `PositionPanel`, что в прежней панели «Положение карты») и «Облик
 * целиком» — готовые мини-карты плитками с настоящей мини-картой (`minimap-templates.js`). Кадр — экран; щелчок по строке «Мини-карта» выбирает карту.
 */
import { useMemo } from "react";
import { MapTrifold, SquaresFour } from "../../../ui/icons.jsx";
import { V1Gallery, V1Group, V1Row } from "../../../ui/v1/index.js";
import { PositionPanel } from "../minimap-tools/MapPanels.jsx";
import {
  MINIMAP_TEMPLATES,
  applyMinimapTemplate,
  matchingMinimapTemplate,
} from "../minimap-tools/minimap-templates.js";
import { tr, useTr } from "../../../../locales/ui.js";
import { Hint, MapTile, TabFrame } from "./minimap-v1-parts.jsx";

export function ScreenTab({
  config,
  commit,
  patchMap,
  mapToggle,
  screenInfo,
  gameInfo,
  assetUrls,
  open,
  onOpen,
}) {
  useTr();
  const matching = matchingMinimapTemplate(config);
  /* Плитки считаются только у открытой строки: у закрытой — ни одной картинки. */
  const looks = useMemo(
    () =>
      open === "templates"
        ? MINIMAP_TEMPLATES.map((template) => ({
            template,
            look: applyMinimapTemplate(config, template),
          }))
        : [],
    [open, config],
  );
  return (
    <TabFrame
      tab="screen"
      label={tr("Положение карты")}
      summary={tr("Где стоит карта, её размер и экран игры")}
      config={config}
      commit={commit}
      open={open}
      onOpen={onOpen}
      allBody={
        <Hint>
          {tr("Карту двигают мышью по кадру; точнее — в строке «Мини-карта».")}
        </Hint>
      }
    >
      <V1Group title={tr("На экране")}>
        <V1Row
          id="map"
          title={tr("Мини-карта")}
          thumb={<MapTrifold aria-hidden="true" />}
        >
          <PositionPanel
            config={config}
            commit={commit}
            patchMap={patchMap}
            mapToggle={mapToggle}
            screenInfo={screenInfo}
            gameInfo={gameInfo}
          />
        </V1Row>
      </V1Group>
      <V1Group title={tr("Облик целиком")}>
        <V1Row
          id="templates"
          title={tr("Готовые мини-карты")}
          meta={
            matching
              ? tr(
                  MINIMAP_TEMPLATES.find((item) => item.id === matching)?.label,
                )
              : null
          }
          thumb={<SquaresFour aria-hidden="true" />}
        >
          <V1Gallery
            label={tr("Готовые мини-карты")}
            value={matching}
            onChange={(id) => {
              const template = MINIMAP_TEMPLATES.find((item) => item.id === id);
              if (template)
                commit(
                  applyMinimapTemplate(config, template),
                  `${tr("Шаблон мини-карты")}: ${tr(template.label)}`,
                  "template",
                );
            }}
            items={looks.map(({ template, look }) => ({
              id: template.id,
              label: tr(template.label),
              title: tr(template.note),
              image: <MapTile config={look} assetUrls={assetUrls} />,
            }))}
          />
          <Hint>
            {tr(
              "Шаблон меняет облик целиком: где и каких цветов полосы HP и брони, цифры, рамку карты, метку GPS и линию маршрута. Место карты на экране, дальность обзора, свои значки HP и брони, урон и точность маршрута остаются вашими. Дальше любой инструмент правит шаблон.",
            )}
          </Hint>
        </V1Row>
      </V1Group>
    </TabFrame>
  );
}
