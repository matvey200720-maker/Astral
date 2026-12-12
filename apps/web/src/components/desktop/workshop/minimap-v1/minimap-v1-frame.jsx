/*
 * Вкладка «Рамка» вида V1 мастерской мини-карты (слово владельца 10.12.2026, только альфа): «Форма» (скругление), «Линия по краю» (шаблоны,
 * цвет, толщина, стороны) и «Тёмный ореол вокруг карты» — необязательные слои с «+ Добавить» и «Удалить». Органы — те же, что в прежних
 * панелях (`minimap-tools/*`); запись — теми же патчерами окна.
 */
import {
  MINIMAP_ROUNDING_LIMITS,
  minimapMapShape,
  minimapShapeActive,
} from "@modovik/minimap-contract";
import { Circle, Plus, Square } from "../../../ui/icons.jsx";
import Button from "../../../ui/Button.jsx";
import ColorField from "../../../ui/ColorField.jsx";
import Slider from "../../../ui/Slider.jsx";
import {
  V1AddRow,
  V1Fine,
  V1Field,
  V1Gallery,
  V1Group,
} from "../../../ui/v1/index.js";
import {
  MINIMAP_FRAME_SIDES,
  MINIMAP_OUTLINE_LIMITS,
} from "../minimap-layout.js";
import {
  MINIMAP_FRAME_TEMPLATES,
  matchingFrameTemplate,
} from "../minimap-tools/frame-templates.js";
import { SIDE_LABELS } from "../minimap-tools/MapPanels.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import { minimapV1Present, MINIMAP_V1_LAYERS } from "./minimap-v1-layers.js";
import {
  Hint,
  LayerRow,
  MapTile,
  TabFrame,
  colourProps,
} from "./minimap-v1-parts.jsx";

function Sides({ outline, onToggle }) {
  useTr();
  return (
    <V1Field label={tr("Какие стороны")}>
      <div
        className="mmc-v1-sides"
        role="group"
        aria-label={tr("Стороны обводки")}
      >
        {MINIMAP_FRAME_SIDES.map((side) => (
          <Button
            key={side}
            variant="secondary"
            size="sm"
            active={outline[side]}
            aria-pressed={outline[side]}
            data-side={side}
            onClick={() => onToggle(side, !outline[side])}
          >
            {SIDE_LABELS[side]}
          </Button>
        ))}
      </div>
    </V1Field>
  );
}

export function FrameTab({
  config,
  commit,
  patchFrame,
  patchOutline,
  assetUrls,
  open,
  onOpen,
}) {
  useTr();
  const { frame } = config;
  const outline = frame.outline;
  const shaped = minimapShapeActive(minimapMapShape(config));
  const rounding = Number(frame.rounding) || 0;
  const hasOutline = minimapV1Present(config, "outline");
  const hasBlur = minimapV1Present(config, "blur");
  const addable = ["outline", "blur"].filter(
    (id) => !minimapV1Present(config, id),
  );
  const matching = matchingFrameTemplate(outline);
  const add = (id) =>
    commit(
      MINIMAP_V1_LAYERS[id].add(config),
      tr("{0}: добавлено").replace("{0}", tr(MINIMAP_V1_LAYERS[id].label)),
      "frame",
    );
  return (
    <TabFrame
      tab="frame"
      label={tr("Рамка")}
      summary={tr("Цвет и толщина линии, всё как в игре")}
      config={config}
      commit={commit}
      open={open}
      onOpen={onOpen}
      allBody={
        hasOutline ? (
          <>
            <ColorField
              {...colourProps(tr("Цвет рамки"))}
              value={outline.color}
              onChange={(color) =>
                patchOutline({ color }, tr("Изменён цвет обводки карты"))
              }
            />
            <Slider
              label={tr("Толщина")}
              ariaLabel={tr("Толщина обводки")}
              value={outline.width}
              min={MINIMAP_OUTLINE_LIMITS.width[0]}
              max={MINIMAP_OUTLINE_LIMITS.width[1]}
              step={0.5}
              unit=" px"
              onChange={(width) =>
                patchOutline({ width }, tr("Изменена толщина обводки карты"))
              }
            />
          </>
        ) : (
          <Hint>
            {tr(
              "Линии по краю нет: добавьте её ниже — цвет и толщина встанут здесь.",
            )}
          </Hint>
        )
      }
    >
      <V1Group title={tr("Форма")}>
        <LayerRow
          id="shape"
          config={config}
          commit={commit}
          onOpen={onOpen}
          meta={
            rounding >= MINIMAP_ROUNDING_LIMITS[1]
              ? tr("Круг")
              : rounding > 0
                ? `${rounding} %`
                : tr("Прямоугольник, как в игре")
          }
          thumb={<Square aria-hidden="true" />}
        >
          <Slider
            label={tr("Скругление")}
            value={rounding}
            min={MINIMAP_ROUNDING_LIMITS[0]}
            max={MINIMAP_ROUNDING_LIMITS[1]}
            unit=" %"
            onChange={(value) =>
              patchFrame(
                { rounding: value },
                value >= MINIMAP_ROUNDING_LIMITS[1]
                  ? tr("Карта стала круглой")
                  : value > 0
                    ? tr("Изменено скругление карты")
                    : tr("Карта снова прямоугольная"),
              )
            }
          />
          <V1Fine count={1}>
            <Hint>
              {tr(
                "0 % — прямоугольник, как в игре; 50 % — полукруглые края; 100 % — круг. HP и броню можно пустить по краю: «Линии HP» → «По контуру карты».",
              )}
            </Hint>
          </V1Fine>
        </LayerRow>
      </V1Group>
      <V1Group title={tr("Рамка")}>
        {hasOutline ? (
          <LayerRow
            id="outline"
            config={config}
            commit={commit}
            onOpen={onOpen}
            withColor
            meta={`${outline.width} px · ${outline.opacity} %`}
            thumb={<Circle aria-hidden="true" />}
            swatch={outline.color}
          >
            <V1Gallery
              label={tr("Шаблоны рамки")}
              value={matching ?? undefined}
              onChange={(id) => {
                const template = MINIMAP_FRAME_TEMPLATES.find(
                  (item) => item.id === id,
                );
                if (template)
                  patchOutline(
                    template.outline,
                    `${tr("Рамка")}: ${tr(template.label)}`,
                  );
              }}
              items={MINIMAP_FRAME_TEMPLATES.filter(
                (template) => template.id !== "none",
              ).map((template) => ({
                id: template.id,
                label: tr(template.label),
                title: tr(template.note),
                image: (
                  <MapTile
                    config={{
                      ...config,
                      frame: {
                        ...frame,
                        outline: { ...outline, ...template.outline },
                      },
                    }}
                    assetUrls={assetUrls}
                  />
                ),
              }))}
            />
            <ColorField
              {...colourProps(tr("Цвет обводки"))}
              value={outline.color}
              onChange={(color) =>
                patchOutline({ color }, tr("Изменён цвет обводки карты"))
              }
            />
            <Slider
              label={tr("Толщина")}
              ariaLabel={tr("Толщина обводки")}
              value={outline.width}
              min={MINIMAP_OUTLINE_LIMITS.width[0]}
              max={MINIMAP_OUTLINE_LIMITS.width[1]}
              step={0.5}
              unit=" px"
              onChange={(width) =>
                patchOutline({ width }, tr("Изменена толщина обводки карты"))
              }
            />
            {shaped ? (
              <Hint>
                {tr(
                  "У скруглённой карты обводка идёт по всей форме, без выбора сторон.",
                )}
              </Hint>
            ) : (
              <Sides
                outline={outline}
                onToggle={(side, on) =>
                  patchOutline(
                    { [side]: on },
                    `${tr("Сторона обводки")}: ${SIDE_LABELS[side]}`,
                  )
                }
              />
            )}
            <V1Fine count={2}>
              <Slider
                label={tr("Непрозрачность")}
                value={outline.opacity}
                min={MINIMAP_OUTLINE_LIMITS.opacity[0]}
                max={MINIMAP_OUTLINE_LIMITS.opacity[1]}
                unit=" %"
                onChange={(opacity) =>
                  patchOutline(
                    { opacity },
                    tr("Изменена непрозрачность обводки"),
                  )
                }
              />
              <Hint>
                {tr(
                  "Рамка не рисуется в кадре и уйдёт в игру пустой, если карта скрыта ползунком «Карта» = 0 % — «Положение карты».",
                )}
              </Hint>
            </V1Fine>
          </LayerRow>
        ) : null}
        {hasBlur ? (
          <LayerRow
            id="blur"
            config={config}
            commit={commit}
            onOpen={onOpen}
            meta={tr("Как в игре")}
            thumb={<Circle aria-hidden="true" />}
            /* Ореол — добавленный слой: убирается «⋯ → Удалить» (строка уходит, внизу «Добавить»), поэтому «Убрать / Как в игре»
               в теле не нужно (слово владельца 10.12, альфа 154, п. 3). Других настроек нет — строка не раскрывается, пояснение в «?». */
            help={[
              minimapShapeActive(minimapMapShape(config))
                ? tr(
                    "У скруглённой и круглой карты край в игре чёткий, ореола нет.",
                  )
                : tr("Как в игре: тёмный ореол вокруг карты и мягкий край."),
              tr(
                "Ореол виден только в «Экране игры», в крупном кадре его нет.",
              ),
            ]}
          />
        ) : null}
        {addable.map((id) => (
          <V1AddRow
            key={id}
            icon={<Plus aria-hidden="true" />}
            label={tr("Добавить: {0}").replace(
              "{0}",
              tr(MINIMAP_V1_LAYERS[id].label),
            )}
            onClick={() => add(id)}
          />
        ))}
      </V1Group>
    </TabFrame>
  );
}
