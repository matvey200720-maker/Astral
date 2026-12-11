/*
 * Вкладка «Вид карты» в виде V1 («на месте строки», только альфа): «Всё сразу» (общий тон), группы «Основа», «Цвета», «Поверх карты»,
 * «Картинка». Строка раскрывается вниз на месте; «⋯» — цвет, вернуть как было, у слоёв поверх карты — убрать. Органы и ключи проекта те же,
 * что у прежней панели «Карта» (`world-map/MapPanel.jsx`, `MapLookPage.jsx`): новых полей проекта нет.
 *
 * Чего нет в проекте, того нет и здесь: «Все карты (19)» с макета — у приложения шесть готовых основ (плюс «Карта из мода»), «Своей»
 * у основы нет, поэтому первой плитки «+ Своя» в этой галерее нет.
 */
import { useMemo, useState } from "react";
import {
  MAP_DETAIL_LEVELS,
  MOD_PACK_TEMPLATE,
  mapColorModel,
  resetMapColor,
  resetMapColors,
  setMapColor,
  setMapColorStrength,
} from "@modovik/vector-map";
import { tr, useTr, useUiLanguage } from "../../../../locales/ui.js";
import { lowerFor, mapText } from "../world-map/map-copy.js";
import Button from "../../../ui/Button.jsx";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import Slider from "../../../ui/Slider.jsx";
import { ArrowCounterClockwise, Scissors } from "../../../ui/icons.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Fine,
  V1Gallery,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import { MapColorsPanel, MapTexturePanel } from "../WorldMapStylePanels.jsx";
import { useToneLive } from "../world-map/MapTonePreview.jsx";
import {
  GAME_READY_LOOK,
  LOOK_CHOICES,
  LookPicture,
  currentLook,
  lookNote,
  lookTitle,
} from "../world-map/MapLooks.jsx";
import MapDoubtful from "../world-map/MapDoubtful.jsx";
import {
  MapTone,
  SCHEMATIC_COLORS,
  SchematicLines,
} from "../world-map/MapTone.jsx";
import { ColourV1, Hint, Pair, useBasePatch } from "./kit.jsx";
import SelectedRowV1 from "./SelectedRowV1.jsx";
import LookOverlaysV1 from "./LookOverlaysV1.jsx";
import {
  detailChanged,
  lookChangedCount,
  lookResetAll,
  TEXTURE_KEYS,
  textureChanged,
  toneChanged,
  toneResetPatch,
} from "./look-model.js";
import { baseDefaults, factoryMap } from "./base-utils.js";

/* Плитка «Карта из мода»: первая, если у проекта есть происхождение мода (как в `MapLookPage.jsx`). */
const MOD_TILE = Object.freeze({
  kind: "template",
  id: MOD_PACK_TEMPLATE,
  value: MOD_PACK_TEMPLATE,
  title: "Карта из мода",
  vector: true,
});
const STYLE_TILE =
  LOOK_CHOICES.find((tile) => tile.kind === "style") ?? GAME_READY_LOOK;
const answerFor = (tile) =>
  tile.kind === "style" ? { kind: "game" } : { kind: "template", id: tile.id };

/* Цвета векторной карты: те же действия, что у `MapLookPage.jsx` (`colorActions`). */
function useColorActions(k, context, lang) {
  const { config, apply } = k;
  return useMemo(() => {
    const restore = (item) =>
      apply(
        resetMapColor(config, item.id, context),
        mapText("Цвет возвращён: {name}", {
          name: lowerFor(lang, tr(item.label)),
        }),
      );
    return {
      restore,
      choose(item, color) {
        if (color.toLowerCase() !== item.native) {
          apply(
            setMapColor(config, item.id, color, context),
            mapText("Цвет: {name}", { name: lowerFor(lang, tr(item.label)) }),
            `color.${item.id}`,
          );
          return;
        }
        restore(item);
      },
      strength(item, value) {
        apply(
          setMapColorStrength(config, item.id, value),
          mapText("{name}: сила", { name: tr(item.label) }),
          `base.${item.strength.key}`,
        );
      },
      resetGroup(group) {
        let next = config;
        for (const item of group.items)
          if (item.changed) next = resetMapColor(next, item.id, context);
        apply(
          next,
          mapText("Цвета возвращены: {name}", { name: tr(group.title) }),
        );
      },
      resetAll: () =>
        apply(resetMapColors(config, context), tr("Цвета карты возвращены")),
    };
  }, [config, apply, context, lang]);
}

/* Одна строка цвета: образец, «Сила» у берега и свечения. */
function ColorItem({ item, act }) {
  const power = item.strength;
  return (
    <>
      <ColourV1
        label={tr(item.label)}
        value={item.value}
        onChange={(color) => act.choose(item, color)}
      />
      {power && power.value > 0 ? (
        <Slider
          label={tr(power.label)}
          value={power.value}
          min={power.min}
          max={power.max}
          step={power.step}
          unit={power.unit}
          onChange={(value) => act.strength(item, value)}
        />
      ) : null}
    </>
  );
}

function ColorGroupRow({ group, act, setOpen }) {
  const id = `colors:${group.id}`;
  const changed = group.items.some((item) => item.changed);
  return (
    <V1Row
      id={id}
      title={tr(group.title)}
      meta={group.items.map((item) => tr(item.label)).join(" · ")}
      swatch={group.items[0]?.value}
      changed={changed}
      menu={{
        onColor: () => setOpen(id),
        onReset: () => act.resetGroup(group),
      }}
    >
      {group.items.map((item) => (
        <ColorItem key={item.id} item={item} act={act} />
      ))}
    </V1Row>
  );
}

/* «Цвета» у схемы, у снимка и у растра: что есть в проекте, то и показываем. */
function OtherColors({ k, model, patchBase, lang, setOpen }) {
  const { config } = k;
  const base = config.base;
  if (model.source === "schematic")
    return (
      <V1Row
        id="colors:schematic"
        title={tr("Цвета схемы")}
        meta={tr("Щёлкните по образцу — палитра.")}
        swatch={base.land}
        menu={{ onColor: () => setOpen("colors:schematic") }}
      >
        {SCHEMATIC_COLORS.map(({ key, label }) => (
          <ColourV1
            key={key}
            label={tr(label)}
            value={base[key]}
            onChange={(color) =>
              patchBase(
                { [key]: color },
                mapText("Цвет: {name}", { name: lowerFor(lang, tr(label)) }),
                `base.${key}`,
              )
            }
          />
        ))}
        <V1Fine count={4}>
          <SchematicLines base={base} onPatch={patchBase} />
        </V1Fine>
      </V1Row>
    );
  if (model.source === "image")
    return (
      <Hint>
        {tr(
          "Это снимок — по слоям его не перекрасить. Выберите векторную карту, чтобы менять воду, пляжи и дороги, или подстройте тон ниже.",
        )}
      </Hint>
    );
  if (model.source === "detected")
    return (
      <V1Row
        id="colors:raster"
        title={tr("Цвета")}
        meta={base.recolor ? tr("Свои цвета") : tr("Как в игре")}
        menu={{
          onReset: () =>
            patchBase(
              { recolor: false },
              tr("Перекраска карты выключена"),
              "base.recolor",
            ),
        }}
      >
        <Pair
          label={tr("Цвета карты")}
          value={base.recolor}
          options={[
            [false, tr("Как в игре")],
            [true, tr("Свои цвета")],
          ]}
          onChange={(on) =>
            patchBase(
              { recolor: on },
              on
                ? tr("Перекраска карты включена")
                : tr("Перекраска карты выключена"),
              "base.recolor",
            )
          }
        />
        <V1Fine count={2}>
          <MapColorsPanel
            base={base}
            colors={k.mapColors}
            onPatch={patchBase}
          />
        </V1Fine>
      </V1Row>
    );
  return (
    <Hint>{tr("Цвета этой карты не подобраны — подстройте тон ниже.")}</Hint>
  );
}

/* «Всё сразу»: общий тон карты — яркость и общий цвет с силой; «Как в игре» возвращает тон. */
function ToneAll({ base, patchBase }) {
  const changed = toneChanged(base);
  /* Пока тянут — фильтр поверх готовой картинки, в проект — на отпускании (`MapTonePreview.jsx`). */
  const liveBrightness = useToneLive("brightness");
  const liveStrength = useToneLive("tintOpacity");
  return (
    <V1AllAtOnce summary={tr("Общий тон карты")} applied={changed}>
      <Slider
        label={tr("Яркость")}
        value={base.brightness}
        min={40}
        max={180}
        unit="%"
        onLive={liveBrightness}
        onChange={(value) =>
          patchBase(
            { brightness: value },
            tr("Изменена яркость"),
            "base.brightness",
          )
        }
      />
      <ColourV1
        label={tr("Общий цвет карты")}
        value={base.tintColor}
        onChange={(value) =>
          patchBase(
            { tintColor: value },
            tr("Основной цвет карты"),
            "base.tintColor",
          )
        }
      />
      <Slider
        label={tr("Сила цвета")}
        value={base.tintOpacity}
        min={0}
        max={100}
        unit="%"
        onLive={liveStrength}
        onChange={(value) =>
          patchBase(
            { tintOpacity: value },
            tr("Сила основного цвета"),
            "base.tintOpacity",
          )
        }
      />
      <Button
        size="sm"
        variant="secondary"
        icon={<ArrowCounterClockwise />}
        disabled={!changed}
        onClick={() => patchBase(toneResetPatch(), tr("Тон карты как в игре"))}
      >
        {tr("Как в игре")}
      </Button>
    </V1AllAtOnce>
  );
}

function BaseRow({ k, patchBase }) {
  const { config } = k;
  const { packOrigin } = config.base;
  const tiles = packOrigin ? [MOD_TILE, ...LOOK_CHOICES] : [...LOOK_CHOICES];
  const look = currentLook(config);
  const value = look.kind === "template" ? look.id : STYLE_TILE.value;
  const canSplit =
    config.base.templateId === MOD_PACK_TEMPLATE && k.packLayers?.canSplit;
  const items = tiles.map((tile) => {
    const note =
      tile === MOD_TILE
        ? packOrigin.title || tr("Большая карта мода")
        : tr(tile.description);
    return {
      id: tile.value,
      label: tr(tile.title),
      title: note,
      image: <LookPicture look={tile} thumbs={k.thumbs} />,
    };
  });
  const choose = (id) => {
    const tile = tiles.find((item) => item.value === id);
    if (tile) k.chooseLook(answerFor(tile));
  };
  return (
    <V1Row
      id="base"
      title={tr("Основа карты")}
      meta={`${lookTitle(look)} · ${lookNote(look, config)}`}
      thumb={<LookPicture look={look} thumbs={k.thumbs} />}
    >
      <V1Gallery
        label={tr("Основа карты")}
        note={`${tr("готовые")} (${items.length})`}
        items={items}
        value={value}
        onChange={choose}
        size="lg"
      />
      <V1Fine count={canSplit ? 3 : 2}>
        <V1Field label={tr("Тон и общий цвет")}>
          <MapTone
            base={config.base}
            source={k.scene?.source ?? ""}
            onPatch={patchBase}
          />
        </V1Field>
        {canSplit ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Scissors />}
            title={tr("Подписи, точки, зоны и значки — отдельными объектами")}
            onClick={k.packLayers.resplit}
          >
            {tr("Разрезать на слои")}
          </Button>
        ) : null}
        <MapDoubtful
          config={config}
          onFocusObject={k.onFocus}
          patchBase={patchBase}
        />
      </V1Fine>
    </V1Row>
  );
}

function PictureRows({ k, patchBase }) {
  const { config } = k;
  const base = config.base;
  const detail = MAP_DETAIL_LEVELS.find(
    ({ value }) => value === config.export?.detail,
  );
  return (
    <>
      {base.source === "schematic" ? null : (
        <V1Row
          id="texture"
          title={tr("Текстура")}
          meta={tr(
            base.textureId === "none"
              ? "Нет"
              : "Бумага, зерно, сетка — поверх карты",
          )}
          changed={textureChanged(base)}
          menu={{
            onReset: () =>
              patchBase(
                baseDefaults(TEXTURE_KEYS),
                tr("Текстура снята"),
                "base.texture",
              ),
          }}
        >
          <MapTexturePanel
            base={base}
            hasOwnTexture={Boolean(base.textureAssetId)}
            onPatch={patchBase}
            onUpload={(file) => k.onTexture && k.onTexture(file)}
          />
        </V1Row>
      )}
      <V1Row
        id="detail"
        title={tr("Чёткость карты")}
        meta={detail ? tr(detail.label) : null}
        changed={detailChanged(config)}
        menu={{
          onReset: () =>
            k.onSection(
              {
                export: {
                  ...config.export,
                  detail: factoryMap().export.detail,
                },
              },
              tr("Чёткость карты в игре"),
              "export.detail",
            ),
        }}
      >
        <SegmentedControl
          size="sm"
          label={tr("Чёткость карты")}
          value={config.export?.detail}
          onChange={(value) =>
            k.onSection(
              { export: { ...config.export, detail: value } },
              tr("Чёткость карты в игре"),
              "export.detail",
            )
          }
          options={MAP_DETAIL_LEVELS.map((level) => ({
            value: level.value,
            label: tr(level.label),
          }))}
        />
        <Hint>
          {tr(
            "«Очень чёткая» тяжелее для видеопамяти; вес, подсказки и «Поставить «Чёткую»» — во вкладке «Карта в игре».",
          )}
        </Hint>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            k.chooseTool("game");
            k.setGameFocus({ target: "detail", stamp: Date.now() });
          }}
        >
          {tr("Вес и подсказки")}
        </Button>
      </V1Row>
    </>
  );
}

export default function LookTabV1({ k }) {
  useTr();
  const lang = useUiLanguage();
  const [open, setOpen] = useState("base");
  const patchBase = useBasePatch(k);
  const { config } = k;
  const geometry = Boolean(k.baseGeometry);
  const detected = (k.mapColors || []).length > 0;
  const context = useMemo(() => ({ geometry, detected }), [geometry, detected]);
  const model = useMemo(
    () => mapColorModel(config, context),
    [config, context],
  );
  const vector = ["pack", "game"].includes(model.source);
  const act = useColorActions(k, context, lang);

  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      label={tr("Вид карты")}
      footer={
        <V1ResetBar
          changed={lookChangedCount(config, model)}
          idleText={tr("Как в игре")}
          onResetAll={() =>
            k.apply(
              lookResetAll(config, (c) => resetMapColors(c, context)),
              tr("Вид карты как в игре"),
            )
          }
        />
      }
    >
      <SelectedRowV1 k={k} />
      <ToneAll base={config.base} patchBase={patchBase} />
      <V1Divider />
      <V1Group title={tr("Основа")}>
        <BaseRow k={k} patchBase={patchBase} />
      </V1Group>
      <V1Group title={tr("Цвета")}>
        {vector && model.groups.length > 0 ? (
          model.groups.map((group) => (
            <ColorGroupRow
              key={group.id}
              group={group}
              act={act}
              setOpen={setOpen}
            />
          ))
        ) : (
          <OtherColors
            k={k}
            model={model}
            patchBase={patchBase}
            lang={lang}
            setOpen={setOpen}
          />
        )}
      </V1Group>
      <V1Group title={tr("Поверх карты")}>
        <LookOverlaysV1
          k={k}
          vector={vector}
          patchBase={patchBase}
          setOpen={setOpen}
        />
      </V1Group>
      <V1Group title={tr("Картинка")}>
        <PictureRows k={k} patchBase={patchBase} />
      </V1Group>
    </V1Layers>
  );
}
