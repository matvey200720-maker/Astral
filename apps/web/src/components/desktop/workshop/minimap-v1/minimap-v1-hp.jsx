/*
 * Вкладка «HP и броня» вида V1 мастерской мини-карты (слово владельца 10.12.2026, только альфа): склейка трёх прежних инструментов — «Положение HP»,
 * «Линии HP» и «Значки». Строки: «Полоски» (HP, броня), «Значки» (HP, броня), «Цифры» (HP, броня), «Общее» (фон и рамка, где стоят, урон, прочее).
 * У «Полосы HP» — только её настройки, у «Полосы брони» — только свои, у каждой своя «Тонкая настройка» (заливка своей полосы); толщина и заливка
 * в игре одни на обе полосы — они только во «Всё сразу», с подписью «у обеих полос» (замечание владельца к альфе 154, 10.12).
 * Главные ручки — прямо в строке, остальное — в её «Тонкой настройке»; крупные органы (заливка полос, шкалы значков, раскладки, урон) — те же
 * компоненты, что в прежних панелях (`minimap-tools/*`), ничего не потеряно. Кадр решает строка (`minimapV1StageTool`): полоски и фон — карта, значки,
 * цифры и урон — кадр значков, «Где стоят» — экран.
 */
import { useEffect, useRef } from "react";
import {
  DEFAULT_MINIMAP_EFFECTS,
  MINIMAP_VITAL_STYLE_IMAGE,
  minimapFillActive,
} from "@modovik/minimap-contract";
import {
  Heart,
  Heartbeat,
  ImageSquare,
  MapPin,
  PlusCircle,
  Pulse,
  Seal,
  Shield,
  ShieldCheck,
  TextT,
} from "../../../ui/icons.jsx";
import Button from "../../../ui/Button.jsx";
import ColorField from "../../../ui/ColorField.jsx";
import Slider from "../../../ui/Slider.jsx";
import {
  V1Fine,
  V1Gallery,
  V1Group,
  V1Part,
  V1Row,
} from "../../../ui/v1/index.js";
import GameFontsLink from "../../../../features/workshop/emblem/GameFontsLink.jsx";
import {
  MINIMAP_BUILTIN_ICONS,
  MINIMAP_GAME_BAR_OPACITY,
  MINIMAP_ICON_SIZE_LIMITS,
  MINIMAP_NUMBER_SIZE_LIMITS,
  MINIMAP_BAR_STYLE_LIMITS,
  applyMinimapVitalsLayout,
  minimapIconSizeUnits,
  minimapIconWidgetSize,
} from "../minimap-layout.js";
import { MINIMAP_WIDGET_LABELS } from "../MinimapPreview.jsx";
import MinimapFillPanel, {
  followBarColor,
} from "../minimap-fill/MinimapFillPanel.jsx";
import VitalScaleControls, {
  VitalStylePicker,
} from "../minimap-tools/VitalIconsPanel.jsx";
import {
  isDoubleRing,
  numberFitForIconSize,
  placeNumberInside,
  vitalIconStyle,
  vitalNumberPlace,
  vitalNumberSpot,
} from "../minimap-tools/vital-icon-view.js";
import { useMinimapCopy } from "../minimap-lang.js";
import { tr, useTr } from "../../../../locales/ui.js";
import {
  Choice,
  Hint,
  TabFrame,
  colourProps,
  ownPicture,
  usePictureInput,
} from "./minimap-v1-parts.jsx";
import { HpCommonGroup } from "./minimap-v1-hp-common.jsx";
import {
  ALL_FIELDS,
  differs,
  hpGamePlaces,
  placesChangedCount,
  resetFields,
  resetPlace,
  resetPlaces,
  resetShown,
  shownChangedCount,
  stockWidgetHidden,
  widgetMoved,
} from "./minimap-v1-hp-shared.js";

const ICONS = {
  health: { heart: Heart, cross: PlusCircle, pulse: Pulse },
  armor: { shield: Shield, "shield-check": ShieldCheck, badge: Seal },
};
const SIDE = { healthIcon: "health", armorIcon: "armour" };
const STYLE_FIELD = {
  healthIcon: "healthIconStyle",
  armorIcon: "armorIconStyle",
};
const NUMBER_OF = { healthIcon: "healthNumber", armorIcon: "armorNumber" };
/* Подпись строки полосы: что у неё в заливке вместо ровного цвета игры. */
const fillMeta = (fill) =>
  !minimapFillActive(fill)
    ? null
    : fill.mode === "video"
      ? tr("своё видео")
      : tr("анимация");

export function HpTab({ open, onOpen, config, commit, ...ctx }) {
  useTr();
  const copy = useMinimapCopy();
  const { effects, layout } = config;
  const { patchEffects, patchWidget, toggleWidget, selected, setSelected } =
    ctx;
  const widgets = layout.widgets;
  const doubleRing = isDoubleRing(config);
  const picture = usePictureInput({
    label: tr("Свой значок HP"),
    onFile: (file) =>
      ctx.uploadVisualAsset("healthIcon", file, "healthIconAssetId", {
        healthIconPreset: "custom",
      }),
  });
  const armourPicture = usePictureInput({
    label: tr("Свой значок брони"),
    onFile: (file) =>
      ctx.uploadVisualAsset("armorIcon", file, "armorIconAssetId", {
        armorIconPreset: "custom",
      }),
  });
  /* Открыли строку виджета — он выбран на кадре; выбрали на кадре — строка раскрыта. Кроме «Где стоят»: там кадр — экран, на котором
     элементы берут и тянут один за другим, и выбор не должен закрывать строку и уводить экран (замечание владельца 11.12.2026: «выбираю
     передвигать другой объект — просто отключается этот функционал»). */
  useEffect(() => {
    if (widgets[open]) setSelected?.(open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const seen = useRef(selected);
  useEffect(() => {
    if (selected === seen.current) return;
    seen.current = selected;
    if (open === "where") return;
    if (selected && widgets[selected] && open !== selected) onOpen?.(selected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const pickBar = (side, color) =>
    patchEffects(
      {
        [side === "health" ? "healthColor" : "armorColor"]: color,
        ...followBarColor(effects, side, color),
      },
      side === "health" ? tr("Изменён цвет HP") : tr("Изменён цвет брони"),
    );
  const setThickness = (barThickness) => {
    const next = { ...config, effects: { ...effects, barThickness } };
    commit(
      layout.vitalsLayout === "independent"
        ? next
        : {
            ...next,
            layout: applyMinimapVitalsLayout(next, layout.vitalsLayout, {
              barsOnly: true,
            }),
          },
      tr("Изменена толщина полосок"),
      "effects",
    );
  };
  const changedAll = differs(effects, ALL_FIELDS);
  /* Места игры — один раз на отрисовку: перетащенный элемент HP — правка («Где стоят», слово ведущей 11.12). */
  const game = hpGamePlaces(config);
  const placesChanged = placesChangedCount(config, game);

  /* Строка виджета: глаз — скрыть/показать (каркас ставит его по `menu.stock`), «⋯» — Цвет, Вернуть как было (это вещи игры, удалить их нельзя). */
  const widgetRow = (id, { title, meta, thumb, swatch, fields, children }) => {
    const visible = widgets[id].visible !== false;
    return (
      <V1Row
        key={id}
        id={id}
        title={title}
        meta={meta}
        thumb={thumb}
        swatch={swatch}
        changed={
          differs(effects, fields) ||
          stockWidgetHidden(config, id) ||
          (visible && widgetMoved(config, id, game))
        }
        state={visible ? null : "hidden"}
        menu={{
          onColor: swatch ? () => onOpen?.(id) : undefined,
          /* Полоса, скрытая глазом, возвращается видимой; значок и цифры остаются, как их поставили (их показывает сам человек).
             Сдвинутый элемент встаёт на своё место в игре. */
          onReset: () =>
            commit(
              resetPlace(
                stockWidgetHidden(config, id)
                  ? resetShown(resetFields(config, fields), [id])
                  : resetFields(config, fields),
                id,
              ),
              `${title}: ${tr("как в игре")}`,
              "effects",
            ),
          stock: true,
          hidden: !visible,
          onHide: () => toggleWidget(id, false),
          onShow: () => toggleWidget(id, true),
        }}
      >
        {children}
      </V1Row>
    );
  };

  const iconRow = (id, side) => {
    const preset = side === "health" ? "healthIconPreset" : "armorIconPreset";
    const ownAsset =
      side === "health" ? "healthIconAssetId" : "armorIconAssetId";
    const colour = side === "health" ? "healthIconColor" : "armorIconColor";
    const title = MINIMAP_WIDGET_LABELS[id];
    const style = vitalIconStyle(effects, SIDE[id]);
    const pick = (nextStyle) => {
      const was = style;
      const next = nextStyle === MINIMAP_VITAL_STYLE_IMAGE ? null : nextStyle;
      const label =
        side === "health"
          ? tr("Выбран вид значка HP")
          : tr("Выбран вид значка брони");
      const number = widgets[NUMBER_OF[id]];
      const moves =
        widgets[id].visible &&
        number.visible &&
        !(id === "armorIcon" && effects.lossDisplay === "combined") &&
        vitalNumberPlace(was) !== vitalNumberPlace(next);
      const patched = {
        ...config,
        effects: { ...effects, [STYLE_FIELD[id]]: nextStyle },
      };
      if (!moves) return patchEffects({ [STYLE_FIELD[id]]: nextStyle }, label);
      if (vitalNumberPlace(next))
        return commit(
          placeNumberInside(patched, NUMBER_OF[id]),
          label,
          "effects",
        );
      const spot = vitalNumberSpot(widgets[id], number, next, SIDE[id]);
      return commit(
        {
          ...patched,
          layout: {
            ...layout,
            widgets: {
              ...widgets,
              [NUMBER_OF[id]]: { ...number, x: spot.x, y: spot.y },
            },
          },
        },
        label,
        "effects",
      );
    };
    const upload = side === "health" ? picture : armourPicture;
    return widgetRow(id, {
      title,
      meta: style ? tr("шкала") : tr("картинка"),
      thumb:
        side === "health" ? (
          <Heart aria-hidden="true" />
        ) : (
          <Shield aria-hidden="true" />
        ),
      swatch: effects[colour],
      fields: [preset, colour, STYLE_FIELD[id]],
      children: (
        <>
          {upload.node}
          <VitalStylePicker
            side={SIDE[id]}
            value={effects[STYLE_FIELD[id]]}
            onChange={pick}
          />
          {style === null ? (
            <>
              <V1Gallery
                label={tr("Шаблон значка")}
                value={effects[preset]}
                onChange={(value) =>
                  patchEffects(
                    { [preset]: value },
                    side === "health"
                      ? tr("Выбран шаблон значка HP")
                      : tr("Выбран шаблон значка брони"),
                  )
                }
                own={{
                  label: tr("Своя картинка"),
                  title:
                    side === "health"
                      ? tr("Свой значок HP")
                      : tr("Свой значок брони"),
                  onClick: upload.open,
                }}
                items={[
                  ...MINIMAP_BUILTIN_ICONS[side].map((item) => {
                    const Icon = ICONS[side][item.id];
                    return {
                      id: item.id,
                      label: item.label,
                      icon: <Icon aria-hidden="true" />,
                    };
                  }),
                ]}
                {...ownPicture({
                  has: Boolean(effects[ownAsset]),
                  stockId: DEFAULT_MINIMAP_EFFECTS[preset],
                  image: ctx.assetUrls?.[id] || (
                    <ImageSquare aria-hidden="true" />
                  ),
                  remove: () =>
                    patchEffects(
                      {
                        [ownAsset]: "",
                        [preset]: DEFAULT_MINIMAP_EFFECTS[preset],
                      },
                      tr("Своя картинка удалена"),
                      effects[ownAsset],
                    ),
                })}
              />
            </>
          ) : null}
          <ColorField
            {...colourProps(
              side === "health"
                ? tr("Цвет значка HP")
                : tr("Цвет значка брони"),
            )}
            value={effects[colour]}
            onChange={(value) =>
              patchEffects(
                { [colour]: value },
                side === "health"
                  ? tr("Изменён цвет значка HP")
                  : tr("Изменён цвет значка брони"),
              )
            }
          />
          {!doubleRing ? (
            <Slider
              editable
              label={
                side === "health"
                  ? tr("Размер значка HP")
                  : tr("Размер значка брони")
              }
              value={Math.round(minimapIconSizeUnits(widgets[id]))}
              min={MINIMAP_ICON_SIZE_LIMITS[0]}
              max={MINIMAP_ICON_SIZE_LIMITS[1]}
              unit=" px"
              onChange={(size) =>
                patchWidget(
                  id,
                  minimapIconWidgetSize(size),
                  copy.iconSize(MINIMAP_WIDGET_LABELS[id]),
                  {
                    clamp: true,
                    effects:
                      numberFitForIconSize(config, id, size) || undefined,
                    seatNumber: true,
                  },
                )
              }
            />
          ) : null}
          {side === "health" ? (
            <V1Fine count={4}>
              <V1Part
                title={tr("Значок на полосе")}
                visible={Boolean(effects.barIcons)}
                onVisibleChange={(on) =>
                  patchEffects(
                    { barIcons: on },
                    on
                      ? tr("Показан значок на полосе")
                      : tr("Скрыт значок на полосе"),
                  )
                }
              >
                <ColorField
                  {...colourProps(tr("Цвет значка на полосе"))}
                  value={effects.barIconColor}
                  onChange={(value) =>
                    patchEffects(
                      { barIconColor: value },
                      tr("Изменён цвет значка на полосе"),
                    )
                  }
                />
              </V1Part>
              <VitalScaleControls
                config={config}
                patchEffects={patchEffects}
                commit={commit}
                level={ctx.previewHealth}
                onLevel={ctx.previewLevel}
                doubleRingMemory={ctx.doubleRingMemory}
              />
            </V1Fine>
          ) : null}
        </>
      ),
    });
  };

  const numberRow = (id, side) => {
    const colour = side === "health" ? "healthNumberColor" : "armorNumberColor";
    const combined = effects.lossDisplay === "combined" && side === "armor";
    return widgetRow(id, {
      title: MINIMAP_WIDGET_LABELS[id],
      meta: `${effects.numberSize} px`,
      thumb: <TextT aria-hidden="true" />,
      swatch: effects[colour],
      fields: [colour, "numberSize", "numberFont"],
      children: combined ? (
        <Hint>
          {tr(
            "Одна цифра на месте цифр HP: пока есть броня — броня, потом HP («Урон»).",
          )}
        </Hint>
      ) : (
        <>
          <ColorField
            {...colourProps(
              side === "health" ? tr("Цвет цифр HP") : tr("Цвет цифр брони"),
            )}
            value={effects[colour]}
            onChange={(value) =>
              patchEffects(
                { [colour]: value },
                side === "health"
                  ? tr("Изменён цвет цифр HP")
                  : tr("Изменён цвет цифр брони"),
              )
            }
          />
          <Slider
            editable
            label={tr("Размер цифр")}
            value={effects.numberSize}
            min={MINIMAP_NUMBER_SIZE_LIMITS[0]}
            max={MINIMAP_NUMBER_SIZE_LIMITS[1]}
            unit=" px"
            onChange={(numberSize) =>
              patchEffects({ numberSize }, tr("Изменён размер цифр"))
            }
          />
          <V1Fine count={3}>
            <Choice
              label={tr("Шрифт")}
              value={effects.numberFont}
              options={[
                { value: "cond", label: tr("Узкий HUD") },
                { value: "regular", label: tr("Обычный") },
              ]}
              onChange={(numberFont) =>
                patchEffects(
                  { numberFont },
                  numberFont === "regular"
                    ? tr("Шрифт цифр — обычный")
                    : tr("Шрифт цифр — узкий HUD"),
                )
              }
            />
            <GameFontsLink />
            {/* Режим, а не «Да / Нет» (ведущая по замечанию владельца к альфе 154): нажата — щелчок по карте ставит цифры. */}
            <Button
              variant="secondary"
              size="sm"
              icon={<MapPin aria-hidden="true" />}
              active={ctx.placingNumbers}
              aria-pressed={ctx.placingNumbers}
              title={tr("Щёлкните по карте — цифры встанут туда")}
              onClick={() => {
                ctx.setNumberTarget(id);
                ctx.setPlacingNumbers(!ctx.placingNumbers);
              }}
            >
              {tr("Поставить на карте")}
            </Button>
            <Hint>
              {tr(
                "Цифры стоят отдельно от значков: тяните их по карте мышью или двигайте стрелками.",
              )}
            </Hint>
          </V1Fine>
        </>
      ),
    });
  };

  const solid = MINIMAP_BAR_STYLE_LIMITS.barOpacity[1];
  const aspects = {
    health: ctx.barAspect("healthBar"),
    armor: ctx.barAspect("armorBar"),
  };
  const fillChoice =
    effects.barOpacity >= (MINIMAP_GAME_BAR_OPACITY + solid) / 2
      ? "solid"
      : "game";
  return (
    <TabFrame
      tab="bars"
      label={tr("HP и броня")}
      summary={tr("Один цвет на все полоски")}
      config={config}
      commit={commit}
      open={open}
      onOpen={onOpen}
      extraChanged={
        (changedAll ? 1 : 0) + shownChangedCount(config) + placesChanged
      }
      extraReset={(next) =>
        resetPlaces(resetShown(resetFields(next, ALL_FIELDS)))
      }
      allBody={
        <>
          <ColorField
            {...colourProps(tr("Цвет всех полосок"))}
            value={effects.healthColor}
            onChange={(color) =>
              commit(
                {
                  ...config,
                  effects: {
                    ...effects,
                    healthColor: color,
                    armorColor: color,
                    ...followBarColor(effects, "health", color),
                    ...followBarColor(effects, "armor", color),
                  },
                },
                tr("Один цвет на все полоски"),
                "effects",
              )
            }
          />
          <Slider
            editable
            label={tr("Толщина у обеих полос")}
            value={effects.barThickness}
            min={2}
            max={24}
            unit=" px"
            onChange={setThickness}
          />
          <Choice
            label={tr("Заливка у обеих полос")}
            value={fillChoice}
            options={[
              { value: "game", label: tr("Как в игре") },
              { value: "solid", label: tr("Сплошная") },
            ]}
            onChange={(choice) =>
              patchEffects(
                {
                  barOpacity:
                    choice === "solid" ? solid : MINIMAP_GAME_BAR_OPACITY,
                },
                choice === "solid"
                  ? tr("Заливка полос — сплошная")
                  : tr("Заливка полос — как в игре"),
              )
            }
          />
          <div className="mmc-v1-inline">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                for (const id of ["healthIcon", "armorIcon"])
                  toggleWidget(id, true);
              }}
            >
              {tr("Показать все значки")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                for (const id of ["healthBar", "armorBar"])
                  toggleWidget(id, false);
              }}
            >
              {tr("Скрыть все полоски")}
            </Button>
          </div>
        </>
      }
    >
      {picture.node}
      {armourPicture.node}
      <V1Group title={tr("Полоски")}>
        {widgetRow("healthBar", {
          title: MINIMAP_WIDGET_LABELS.healthBar,
          meta: fillMeta(effects.healthFill),
          thumb: <Heartbeat aria-hidden="true" />,
          swatch: effects.healthColor,
          fields: ["healthColor", "lowHealthColor", "healthFill"],
          children: (
            <>
              <ColorField
                {...colourProps(tr("Цвет полосы HP"))}
                label={tr("Цвет полосы")}
                value={effects.healthColor}
                onChange={(color) => pickBar("health", color)}
              />
              <ColorField
                {...colourProps(tr("Цвет при малом HP"))}
                label={tr("Цвет при малом HP")}
                value={effects.lowHealthColor}
                onChange={(lowHealthColor) =>
                  patchEffects({ lowHealthColor }, tr("Изменён цвет малого HP"))
                }
              />
              <Hint>{copy.lowHealthHint(effects.lowHealthThreshold)}</Hint>
              <V1Fine count={1}>
                <MinimapFillPanel
                  side="health"
                  effects={effects}
                  aspects={aspects}
                  onFill={ctx.patchFill}
                  onVideo={ctx.uploadFillVideo}
                />
              </V1Fine>
            </>
          ),
        })}
        {widgetRow("armorBar", {
          title: MINIMAP_WIDGET_LABELS.armorBar,
          meta: fillMeta(effects.armorFill),
          thumb: <Shield aria-hidden="true" />,
          swatch: effects.armorColor,
          fields: ["armorColor", "armorFill"],
          children: (
            <>
              <ColorField
                {...colourProps(tr("Цвет полосы брони"))}
                label={tr("Цвет полосы")}
                value={effects.armorColor}
                onChange={(color) => pickBar("armor", color)}
              />
              <V1Fine count={1}>
                <MinimapFillPanel
                  side="armor"
                  effects={effects}
                  aspects={aspects}
                  onFill={ctx.patchFill}
                  onVideo={ctx.uploadFillVideo}
                />
              </V1Fine>
            </>
          ),
        })}
      </V1Group>
      <V1Group title={tr("Значки")}>
        {iconRow("healthIcon", "health")}
        {iconRow("armorIcon", "armor")}
      </V1Group>
      <V1Group title={tr("Цифры")}>
        {numberRow("healthNumber", "health")}
        {numberRow("armorNumber", "armor")}
      </V1Group>
      <HpCommonGroup
        config={config}
        commit={commit}
        ctx={ctx}
        placesChanged={placesChanged}
      />
    </TabFrame>
  );
}
