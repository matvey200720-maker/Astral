/*
 * Эффекты попадания, вариант 1 «на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/gear/hit-effects/V1*.png`).
 *
 * Вместо колонки инструментов («Слои», «Откуда вылетает», «Дальность», «Шаблоны») — список. Сверху «Всё сразу»: готовые попадания
 * плитками вместе с «Без эффектов», один цвет крови на все слои, а сила брызг у всех и дальность зоны — в «Тонкой настройке». Ниже
 * по отдельности — строка на слой обеих зон с плашкой «голова» / «тело»; у зоны без слоёв — строка штатной крови игры («Скрыть» в
 * «⋯» оставляет зону без эффекта). Раскрытый слой — галерея вида (первая плитка — «Своя картинка»: сама открывает выбор файла),
 * цвет, а всё остальное из прежних панелей — сторона, вылет, сила, непрозрачность, свечение, режим цвета — в «Тонкой настройке».
 * «⋯» слоя: Цвет, Вернуть как было, Выше, Ниже, слои на другую зону, Вылет как в игре, Удалить. «+ Новый слой» — строкой под
 * списком: вид и зона.
 *
 * Альфа 155 (замечания к альфе 154): «показывать / не показывать» — глазом у заголовка части (`V1Part`, свечение), своя картинка —
 * плиткой после готовых, загрузка новой её заменяет, корзинка возвращает штатное (п. 3, 5).
 *
 * Разделы прежней панели — те же самые (`EffectsStudio.jsx`): правка одна и та же, меняется только раскладка.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Drop,
  ImageSquare,
  Plus,
  Prohibit,
  Sparkle,
} from "../../ui/icons.jsx";
import {
  BLOOD_SHEETS,
  BLOOD_SPRAY_TEXTURE,
  BLOOD_VARIANTS,
  IMPACT_EMITTER_CAP,
  IMPACT_KINDS,
  IMPACT_LAYER_LIMIT,
  IMPACT_LIMITS,
  IMPACT_PICTURES,
  IMPACT_PICTURE_COLOURS,
  IMPACT_PLACEMENTS,
  IMPACT_TEMPLATES,
  IMPACT_TEMPLATE_GROUPS,
  IMPACT_ZONES,
  PTFX_PRESETS,
  VANILLA_BLOOD_COLOUR,
  bloodDonor,
  customPictureSize,
  defaultImpactLayer,
  findBloodSheet,
  findBloodVariant,
  findImpactTemplate,
  fittingImpactLayer,
  impactDistanceChanged,
  impactLayerChanged,
  impactLayerEmitters,
  impactMotionChanged,
  impactZoneEmitters,
  launchDirectionChange,
  layerLaunchDirection,
  layerPictureKey,
  layerPlacement,
  parseColour,
  presetProject,
  ruleParticlesDrawing,
} from "@modovik/ptfx-studio";
import Button from "../../ui/Button.jsx";
import FilterChips from "../../ui/FilterChips.jsx";
import SegmentedControl from "../../ui/SegmentedControl.jsx";
import Slider from "../../ui/Slider.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Gallery,
  V1Layers,
  V1ResetBar,
  V1Part,
  V1Row,
} from "../../ui/v1/index.js";
import {
  ColourModeField,
  DistanceSection,
  KIND_AMOUNT,
  LaunchSection,
  OpacitySlider,
  PictureMotion,
  PlacementSection,
  TintField,
  hinted,
  layerName,
  layerTitle,
  strength,
} from "./EffectsStudio.jsx";
import {
  BLOOD_SWATCHES,
  ColourField,
  TRACER_SWATCHES,
  gameSize,
  percent,
} from "./effects-controls.jsx";
import { bloodSheetThumbnail, onBloodSheetReady } from "./effects-sheets.js";
import { impactThumbnail } from "./impact-sim.js";
import { useColorSettled } from "../../ui/use-color-settled.js";
import { partPresets } from "./EffectsPresetRail.jsx";
import { count, trKey } from "./gun/gun-copy.js";
import { tr, useTr } from "../../../locales/ui.js";
import { useEffectsCopy } from "./effects-lang.js";
import "./fx-v1.css";

const STOCK = "stock";
const rowId = (zoneId, index) => `${zoneId}:${index}`;
const KIND_ICON = Object.freeze({
  blood: <Drop aria-hidden="true" />,
  template: <Sparkle aria-hidden="true" />,
  custom: <ImageSquare aria-hidden="true" />,
});
/* Подпись вида слоя в строке и в «+ Новый слой»: «Частицы игры», как в макете, а не «Из игры». */
const KIND_WORD = Object.freeze({
  blood: trKey("Кровь"),
  template: trKey("Частицы игры"),
  custom: trKey("Картинка"),
});
const OTHER_ZONE_WORDS = Object.freeze({
  body: trKey("Слои тела — на голову"),
  head: trKey("Слои головы — на тело"),
});

/* Готовые попадания — плитками «Всё сразу»: картинка плитки — первый слой пресета, нарисованный тем же движком, что и плитки слоя. */
const IMPACT_PRESETS = partPresets(PTFX_PRESETS, "impact");
const presetLead = (preset) => {
  for (const zone of IMPACT_ZONES) {
    const layer = preset.project.impact?.zones?.[zone.id]?.layers?.[0];
    if (layer) return { layer, zoneId: zone.id };
  }
  return null;
};

/*
 * Вмещается ли вариант в правило стороны (семь эмиттеров: восьмой ронял игру на попадании, 05.10.2026) — тот же счёт, что у прежней
 * панели: плитка, которая не влезет, гаснет и говорит, сколько вышло бы.
 */
function fitter({ zoneId, zone, index, rules, copy }) {
  return (candidate) => {
    const load = impactLayerEmitters(zoneId, zone, candidate, index, rules);
    return {
      ok: load <= IMPACT_EMITTER_CAP,
      why: copy.wontFit(
        copy.lower(
          tr(
            IMPACT_PLACEMENTS.find(
              (item) => item.id === layerPlacement(candidate),
            )?.label || "Спереди",
          ),
        ),
        load,
        IMPACT_EMITTER_CAP,
      ),
    };
  };
}

const roomOf = (layer, fits) =>
  Object.fromEntries(
    IMPACT_PLACEMENTS.map((item) => [
      item.id,
      fits({ ...layer, placement: item.id }),
    ]),
  );

/* Вид «своя картинка» выбран, а картинки нет (работа пришла кодом): до неё слой в игру не уедет — загрузка плиткой выше. */
function MissingPicture() {
  useTr();
  return (
    <p className="fx-stamp-warning" role="note">
      {tr(
        "Вид «Своя картинка» выбран, но картинки нет — до неё этот эффект в игру не уедет.",
      )}
    </p>
  );
}

/* Свечение — глаз у заголовка части, а не выключатель (альфа 154, п. 3): частицы светят сами — или нет. */
function GlowPart({ layer, onChange }) {
  useTr();
  return (
    <V1Part
      title={tr("Свечение")}
      help={tr("Частицы светят сами — и ночью, как светящаяся кровь из паков")}
      visible={layer.glow === true}
      onVisibleChange={(glow) => onChange({ glow })}
    />
  );
}

/* Запас эмиттеров стороны называется, только когда к нему подошли — как у прежней стопки. */
function LoadNote({ zoneId, zone, rules }) {
  useTr();
  const copy = useEffectsCopy();
  const emitters = Object.fromEntries(
    IMPACT_PLACEMENTS.map((item) => [
      item.id,
      impactZoneEmitters(zoneId, zone, item.id, rules),
    ]),
  );
  const tight = IMPACT_PLACEMENTS.some(
    (item) => emitters[item.id] >= IMPACT_EMITTER_CAP - 1,
  );
  if (!tight) return null;
  const load = IMPACT_PLACEMENTS.filter((item) => emitters[item.id] > 0)
    .map((item) =>
      copy.loadItem(
        copy.lower(tr(item.label)),
        emitters[item.id],
        IMPACT_EMITTER_CAP,
      ),
    )
    .join(", ");
  return (
    <p className="fx-hint" role="note">
      {copy.tightLoad(load, IMPACT_EMITTER_CAP)}
    </p>
  );
}

/* Цвет строки по «⋯ → Цвет»: раскрытая строка подвозит свой цвет в вид. */
function useColourReveal(asked) {
  const ref = useRef(null);
  useEffect(() => {
    if (asked) ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [asked]);
  return ref;
}

/* Кровь: какая, из чего капли (первая плитка — своя картинка), цвет; остальное — в «Тонкой настройке». */
function BloodBody({
  zoneId,
  zone,
  index,
  layer,
  upload,
  rules,
  colourAsked,
  onChange,
  onPickPicture,
  onDropPicture,
}) {
  useTr();
  const copy = useEffectsCopy();
  const [, setTick] = useState(0);
  useEffect(() => onBloodSheetReady(() => setTick((value) => value + 1)), []);
  const colourRef = useColourReveal(colourAsked);
  const fits = fitter({ zoneId, zone, index, rules, copy });
  /* Лист брызг подменяется только крови с пылью: у дымки листа нет. */
  const hasSheet =
    ruleParticlesDrawing(
      bloodDonor(zoneId, layer.variant),
      BLOOD_SPRAY_TEXTURE,
      rules,
    ).length > 0;
  /* Плитки догоняют цвет после жеста палитры: каждая — прогон частиц и PNG. */
  const tile = useColorSettled(layer);
  const colour = parseColour(tile.colour);
  const pickSheet = () => onPickPicture?.(zoneId, index, "sheet");
  return (
    <>
      <V1Gallery
        label={tr("Какая кровь")}
        note={count(BLOOD_VARIANTS.length, trKey("вид|вида|видов"))}
        items={BLOOD_VARIANTS.map((item) => {
          const room = fits({ ...layer, variant: item.id });
          return {
            id: item.id,
            label: tr(item.label),
            title: room.ok ? tr(item.description) : room.why,
            image: impactThumbnail(
              { ...tile, variant: item.id, amount: 0.5 },
              { size: 72, zoneId },
            ),
            disabled: !room.ok && layer.variant !== item.id,
          };
        })}
        value={layer.variant}
        onChange={(variant) => onChange({ variant })}
      />
      <p className="fx-hint">
        {tr(findBloodVariant(layer.variant)?.description || "")}
      </p>
      {hasSheet ? (
        <>
          <V1Gallery
            label={tr("Из чего капли")}
            note={tr(findBloodSheet(layer.sheet)?.label || "Как в игре")}
            upload={{
              label: tr("Своя картинка"),
              title: tr(
                "PNG с прозрачным фоном: он разложится по кадрам листа брызг",
              ),
              onPick: pickSheet,
            }}
            items={BLOOD_SHEETS.filter((item) => item.upload !== true).map(
              (item) => ({
                id: item.id,
                label: tr(item.label),
                title: tr(item.description),
                /* Штатный лист рисует сама симуляция — кадр на пике выброса, как у прежней сетки листов. */
                image: item.game
                  ? impactThumbnail(
                      { ...tile, sheet: "game" },
                      { size: 72, time: 0.14, zoneId },
                    )
                  : bloodSheetThumbnail(item.id, colour, null),
              }),
            )}
            /* Своя картинка одна на слой: новая загрузка её заменяет. Корзинка убирает её и, если она выбрана, ставит «Как в игре»
               сама — одним шагом истории; `stockId` — своя плитка, чтобы галерея второго шага не делала. */
            mine={
              upload
                ? [
                    {
                      id: "upload",
                      label: upload.name,
                      title: tr(
                        "Эта картинка полетит вместо капель — со своим цветом от слоя",
                      ),
                      image:
                        bloodSheetThumbnail("upload", colour, upload) ||
                        upload.dataUrl,
                    },
                  ]
                : []
            }
            onRemove={() =>
              onDropPicture?.(
                zoneId,
                index,
                layer.sheet === "upload" ? { sheet: "game" } : {},
              )
            }
            stockId="upload"
            value={layer.sheet}
            onChange={(sheet) => onChange({ sheet })}
          />
          {layer.sheet === "upload" && !upload ? <MissingPicture /> : null}
        </>
      ) : null}
      <div ref={colourRef} className="fx-v1-colour">
        <ColourField
          label={tr("Цвет")}
          value={layer.colour}
          swatches={BLOOD_SWATCHES}
          onChange={(next) => onChange({ colour: next })}
        />
      </div>
      <V1Fine count={10}>
        <ColourModeField layer={layer} onChange={onChange} />
        <GlowPart layer={layer} onChange={onChange} />
        <Slider
          label={hinted(
            tr(KIND_AMOUNT.blood.label),
            tr("100% — как в игре: больше — гуще и дальше летит"),
          )}
          ariaLabel={tr(KIND_AMOUNT.blood.label)}
          min={IMPACT_LIMITS.amount.min}
          max={IMPACT_LIMITS.amount.max}
          step={0.01}
          value={layer.amount}
          format={(value) => strength(KIND_AMOUNT.blood.base, value)}
          onChange={(amount) => onChange({ amount })}
        />
        <OpacitySlider zone={layer} onChange={onChange} />
        <PlacementSection
          layer={layer}
          room={roomOf(layer, fits)}
          onChange={onChange}
        />
        <LaunchSection
          layer={layer}
          room={roomOf(layer, fits)}
          onChange={onChange}
        />
      </V1Fine>
      <LoadNote zoneId={zoneId} zone={zone} rules={rules} />
    </>
  );
}

/* Частицы игры: эффект по группам (первая плитка — своя картинка), свой цвет и размер; остальное — в «Тонкой настройке». */
function TemplateBody({
  zoneId,
  zone,
  index,
  layer,
  rules,
  coreRules,
  donorFiles,
  colourAsked,
  onChange,
  onPickPicture,
}) {
  useTr();
  const copy = useEffectsCopy();
  const colourRef = useColourReveal(colourAsked);
  const fits = fitter({ zoneId, zone, index, rules, copy });
  const template = findImpactTemplate(layer.template) || IMPACT_TEMPLATES[0];
  const tile = useColorSettled(layer);
  const [group, setGroup] = useState(template.group || "all");
  /* Эффект, которого в игре нет: правило вырезано из ядра или нет самого словаря. Без базы (браузер) всё доступно. */
  const absent = (item) =>
    item.file
      ? Boolean(donorFiles?.[item.file] && !donorFiles[item.file].available)
      : coreRules
        ? !coreRules.has(item.rule)
        : false;
  const shown = IMPACT_TEMPLATES.filter(
    (item) => group === "all" || item.group === group,
  );
  return (
    <>
      <FilterChips
        className="fx-v1-chips"
        label={tr("Эффект игры")}
        value={group}
        onChange={setGroup}
        options={[
          { value: "all", label: tr("Все") },
          ...IMPACT_TEMPLATE_GROUPS.map((item) => ({
            value: item.id,
            label: tr(item.label),
          })),
        ]}
      />
      <V1Gallery
        label={tr("Эффект игры")}
        note={count(shown.length, trKey("эффект|эффекта|эффектов"))}
        /* Загрузка превращает слой в «Картинку» со своей картинкой (как прежняя кнопка): дальше она — плиткой в его галерее. */
        upload={{
          label: tr("Своя картинка"),
          title: tr(
            "PNG с прозрачным фоном: всплывёт в точке попадания как есть",
          ),
          onPick: () => onPickPicture?.(zoneId, index, "picture"),
        }}
        items={shown.map((item) => {
          const gone = absent(item);
          const room = fits({ ...layer, template: item.id });
          return {
            id: item.id,
            label: tr(item.label),
            badge: item.weight === "heavy" ? tr("тяжёлый") : null,
            title: gone
              ? item.file
                ? copy.noDictionary(item.file)
                : copy.noRule(item.rule)
              : room.ok
                ? tr(item.description)
                : room.why,
            image: impactThumbnail(
              {
                ...tile,
                kind: "template",
                template: item.id,
                tinted: false,
                amount: 0.5,
              },
              { zoneId },
            ),
            disabled: gone || (!room.ok && layer.template !== item.id),
          };
        })}
        value={layer.template}
        onChange={(id) => onChange({ template: id })}
      />
      <p className="fx-hint">
        {tr(template.description)}
        {template.weight === "heavy" &&
          tr(" Тяжёлый эффект: в перестрелке таких вспышек десятки разом.")}
      </p>
      <div ref={colourRef} className="fx-v1-colour">
        {template.tint ? (
          <>
            <TintField
              zone={layer}
              label={tr("Свой цвет")}
              hint={tr(
                "Выберите цвет — эффект перекрасится, сохранив свет и тени; пока не выбран, у эффекта свои цвета",
              )}
              onChange={onChange}
            />
            {layer.tinted && (
              <ColourModeField layer={layer} onChange={onChange} />
            )}
          </>
        ) : (
          <p className="fx-hint">
            {tr("Этот эффект цветной сам по себе — перекраска ему не нужна.")}
          </p>
        )}
      </div>
      <Slider
        label={hinted(
          tr(KIND_AMOUNT.template.label),
          tr("100% — соразмерно человеку"),
        )}
        ariaLabel={tr(KIND_AMOUNT.template.label)}
        min={IMPACT_LIMITS.amount.min}
        max={IMPACT_LIMITS.amount.max}
        step={0.01}
        value={layer.amount}
        format={(value) => strength(KIND_AMOUNT.template.base, value)}
        onChange={(amount) => onChange({ amount })}
      />
      <V1Fine count={9}>
        <OpacitySlider zone={layer} onChange={onChange} />
        <GlowPart layer={layer} onChange={onChange} />
        <PlacementSection
          layer={layer}
          room={roomOf(layer, fits)}
          onChange={onChange}
        />
        <LaunchSection
          layer={layer}
          room={roomOf(layer, fits)}
          onChange={onChange}
        />
      </V1Fine>
      <LoadNote zoneId={zoneId} zone={zone} rules={rules} />
    </>
  );
}

/* Картинка: значок (первая плитка — своя картинка) и его цвет; размер, сколько за попадание, движение — в «Тонкой настройке». */
function PictureBody({
  zoneId,
  zone,
  index,
  layer,
  upload,
  rules,
  colourAsked,
  onChange,
  onPickPicture,
  onDropPicture,
}) {
  useTr();
  const copy = useEffectsCopy();
  const colourRef = useColourReveal(colourAsked);
  const fits = fitter({ zoneId, zone, index, rules, copy });
  /* Значок: цвет — его собственный, пока человек не выбрал свой (как у прежней панели). */
  const iconValues = (id) => {
    const untouched =
      !layer.tinted ||
      layer.colour === VANILLA_BLOOD_COLOUR ||
      Object.values(IMPACT_PICTURE_COLOURS).includes(layer.colour);
    return {
      picture: id,
      tinted: true,
      ...(untouched ? { colour: IMPACT_PICTURE_COLOURS[id] } : {}),
    };
  };
  const pick = (id) => {
    if (id === "upload") {
      if (!upload) return onPickPicture?.(zoneId, index, "picture");
      return onChange({ picture: id, tinted: false });
    }
    return onChange(iconValues(id));
  };
  const own = layer.picture === "upload";
  const tile = useColorSettled(layer);
  /* Штатного значка у картинки нет: корзинка своей ставит первый готовый. */
  const stock = IMPACT_PICTURES[0].id;
  return (
    <>
      <V1Gallery
        label={tr("Картинка")}
        note={count(IMPACT_PICTURES.length - 1, trKey("значок|значка|значков"))}
        upload={{
          label: tr("Своя картинка"),
          title: tr(
            "PNG с прозрачным фоном: всплывёт в точке попадания как есть",
          ),
          onPick: () => onPickPicture?.(zoneId, index, "picture"),
        }}
        items={IMPACT_PICTURES.filter((item) => item.id !== "upload").map(
          (item) => ({
            id: item.id,
            label: tr(item.label),
            image: impactThumbnail({
              ...tile,
              kind: "custom",
              picture: item.id,
              tinted: true,
              colour: IMPACT_PICTURE_COLOURS[item.id],
            }),
          }),
        )}
        /* Своя картинка одна на слой; корзинка убирает её и, если она выбрана, ставит первый значок — одним шагом истории. */
        mine={
          upload
            ? [
                {
                  id: "upload",
                  label: upload.name,
                  title: tr("Та же картинка уедет в игру — со своими цветами"),
                  image: upload.dataUrl,
                },
              ]
            : []
        }
        onRemove={() =>
          onDropPicture?.(zoneId, index, own ? iconValues(stock) : {})
        }
        stockId="upload"
        value={layer.picture}
        onChange={pick}
      />
      {own && !upload ? <MissingPicture /> : null}
      <div ref={colourRef} className="fx-v1-colour">
        {own ? (
          <TintField
            zone={layer}
            label={tr("Свой цвет")}
            hint={tr(
              "Картинка умножится на выбранный цвет; пока цвет не выбран — её собственные цвета",
            )}
            onChange={onChange}
          />
        ) : (
          <ColourField
            label={tr("Цвет значка")}
            value={layer.colour}
            swatches={TRACER_SWATCHES}
            onChange={(colour) => onChange({ colour, tinted: true })}
          />
        )}
      </div>
      <V1Fine count={10}>
        <Slider
          label={tr("Размер")}
          hint={copy.inGame(gameSize(customPictureSize(layer.amount), copy))}
          min={IMPACT_LIMITS.amount.min}
          max={IMPACT_LIMITS.amount.max}
          step={0.01}
          value={layer.amount}
          format={percent}
          onChange={(amount) => onChange({ amount })}
        />
        <Slider
          label={hinted(
            tr("Сколько за попадание"),
            tr("Одна остаётся у раны, несколько — расходятся веером"),
          )}
          ariaLabel={tr("Сколько за попадание")}
          min={IMPACT_LIMITS.count.min}
          max={IMPACT_LIMITS.count.max}
          step={1}
          value={layer.count}
          format={(value) => String(Math.round(value))}
          onChange={(next) => onChange({ count: Math.round(next) })}
        />
        <PictureMotion layer={layer} onChange={onChange} />
        <OpacitySlider zone={layer} onChange={onChange} />
        {layer.tinted && <ColourModeField layer={layer} onChange={onChange} />}
        <GlowPart layer={layer} onChange={onChange} />
        <PlacementSection
          layer={layer}
          room={roomOf(layer, fits)}
          onChange={onChange}
        />
      </V1Fine>
      <LoadNote zoneId={zoneId} zone={zone} rules={rules} />
    </>
  );
}

const BODIES = Object.freeze({
  blood: BloodBody,
  template: TemplateBody,
  custom: PictureBody,
});

/* Кнопки вида слоя для зоны: вид, который не влезет в правило игры, погашен и говорит почему. */
function KindButtons({ zoneId, zone, rules, onAdd }) {
  useTr();
  const copy = useEffectsCopy();
  const full = zone.layers.length >= IMPACT_LAYER_LIMIT;
  return (
    <>
      <div className="fx-v1-kinds" role="group" aria-label={tr("Новый слой")}>
        {IMPACT_KINDS.map((kind) => {
          const fit = Boolean(
            fittingImpactLayer(
              zoneId,
              zone,
              kind.id,
              defaultImpactLayer(zoneId, kind.id),
              rules,
            ),
          );
          return (
            <Button
              key={kind.id}
              variant="secondary"
              size="sm"
              icon={KIND_ICON[kind.id]}
              disabled={full || !fit}
              title={
                full
                  ? copy.layersLimit(IMPACT_LAYER_LIMIT)
                  : fit
                    ? tr(kind.description)
                    : copy.wontFitAdd(IMPACT_EMITTER_CAP)
              }
              onClick={() => onAdd(zoneId, kind.id)}
            >
              {tr(KIND_WORD[kind.id])}
            </Button>
          );
        })}
      </div>
      {full ? (
        <p className="fx-hint">{copy.layersLimit(IMPACT_LAYER_LIMIT)}</p>
      ) : null}
    </>
  );
}

/* «Всё сразу»: готовые попадания и «Без эффектов», один цвет крови на всё; сила брызг у всех и дальность — в «Тонкой настройке». */
function AllImpact({
  impact,
  removeAll,
  onRemoveAll,
  onApplyPreset,
  onChangeAll,
  onChangeZone,
}) {
  useTr();
  const keys = useMemo(
    () =>
      new Map(
        IMPACT_PRESETS.map((preset) => [
          JSON.stringify(presetProject(preset.id).impact),
          preset.id,
        ]),
      ),
    [],
  );
  const picked = removeAll ? "off" : keys.get(JSON.stringify(impact)) || null;
  const bloods = IMPACT_ZONES.flatMap((zone) =>
    impact.zones[zone.id].layers.filter((layer) => layer.kind === "blood"),
  );
  const withLayers = IMPACT_ZONES.filter(
    (zone) => impact.zones[zone.id].layers.length > 0,
  );
  const [distanceZone, setDistanceZone] = useState(withLayers[0]?.id || "head");
  const zoneForDistance = withLayers.some((zone) => zone.id === distanceZone)
    ? distanceZone
    : withLayers[0]?.id;
  return (
    <>
      <V1Gallery
        label={tr("Готовые попадания")}
        note={count(IMPACT_PRESETS.length, trKey("вид|вида|видов"))}
        items={[
          {
            id: "off",
            label: tr("Без эффектов"),
            icon: <Prohibit aria-hidden="true" />,
            title: tr(
              "Уберёт всё, что игра рисует, когда пуля попадает в игрока: кровь, искры, пыль — у головы и у тела. Слои ниже сохранятся.",
            ),
          },
          ...IMPACT_PRESETS.map((preset) => {
            const lead = presetLead(preset);
            return {
              id: preset.id,
              label: tr(preset.label),
              title: tr(preset.description),
              image: lead
                ? impactThumbnail(lead.layer, { size: 72, zoneId: lead.zoneId })
                : null,
              icon: <Drop aria-hidden="true" />,
            };
          }),
        ]}
        value={picked}
        onChange={(id) =>
          id === "off"
            ? onRemoveAll?.(true)
            : onApplyPreset?.(presetProject(id))
        }
      />
      {removeAll ? (
        <div className="fx-v1-off">
          <p className="fx-hint">
            {tr(
              "По игроку ничего не рисуется: ни кровь, ни искры, ни пыль — у головы и у тела. Ваши слои сохранены и вернутся, когда вернёте эффекты.",
            )}{" "}
            {tr(
              "Остаются: искры и пыль от пуль в стенах и машинах — их убирает слой «Частицы от попаданий пуль» в «Оптимизации»; вспышка на экране у вас — «Эффекты попадания на экране»; удары в ближнем бою и взрывы. Эффекты, которые рисует сервер, файлом игры не отключаются.",
            )}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onRemoveAll?.(false)}
          >
            {tr("Вернуть эффекты попаданий")}
          </Button>
        </div>
      ) : null}
      {bloods.length ? (
        <ColourField
          label={tr("Один цвет крови на всё")}
          value={bloods[0].colour}
          swatches={BLOOD_SWATCHES}
          onChange={(colour) => onChangeAll?.("blood", { colour })}
        />
      ) : (
        <p className="fx-hint">
          {tr(
            "Слоёв крови пока нет — общий цвет и сила брызг появятся вместе с первым.",
          )}
        </p>
      )}
      <V1Fine count={3}>
        {bloods.length ? (
          <Slider
            label={hinted(
              tr("Сила брызг у всех"),
              tr("100% — как в игре: больше — гуще и дальше летит"),
            )}
            ariaLabel={tr("Сила брызг у всех")}
            min={IMPACT_LIMITS.amount.min}
            max={IMPACT_LIMITS.amount.max}
            step={0.01}
            value={bloods[0].amount}
            format={(value) => strength(KIND_AMOUNT.blood.base, value)}
            onChange={(amount) => onChangeAll?.("blood", { amount })}
          />
        ) : null}
        {zoneForDistance ? (
          <>
            <SegmentedControl
              label={tr("Дальность для зоны")}
              size="sm"
              value={zoneForDistance}
              onChange={setDistanceZone}
              options={IMPACT_ZONES.map((zone) => ({
                value: zone.id,
                label: tr(zone.label),
                disabled: impact.zones[zone.id].layers.length === 0,
              }))}
            />
            <DistanceSection
              distance={impact.zones[zoneForDistance].distance}
              onChange={(distance) =>
                onChangeZone(zoneForDistance, { enabled: true, distance })
              }
            />
          </>
        ) : (
          <p className="fx-hint">
            {tr("Дальность — у зоны со слоями: добавьте слой голове или телу.")}
          </p>
        )}
      </V1Fine>
    </>
  );
}

/* Тело закрытой строки: делает строку раскрываемой; само не рисуется (как у трассеров V1). */
const CLOSED_ROW = <></>;

/**
 * Список попаданий V1. Пропсы — те же, что у прежней панели (`ImpactInspector`), плюс `onApplyPreset` (готовый вид — пресет
 * части попаданий), `onChangeAll(kind, values)` — правка всех слоёв этого вида в обеих зонах одним шагом истории — и
 * `onDropPicture(zone, layer, values)` — корзинка своей картинки слоя: картинка уходит, слой получает `values`, одним шагом.
 */
export default function ImpactInspectorV1({
  impact,
  zoneId,
  layerIndex,
  pictures = {},
  rules = null,
  coreRules = null,
  donorFiles = null,
  removeAll = false,
  onRemoveAll,
  onSelectZone,
  onSelectLayer,
  onChangeZone,
  onChangeLayer,
  onAddLayer,
  onRemoveLayer,
  onMoveLayer,
  onCopyZone,
  onPickPicture,
  onDropPicture,
  onApplyPreset,
  onChangeAll,
  onResetAll,
}) {
  useTr();
  const copy = useEffectsCopy();
  const [open, setOpen] = useState(() =>
    impact.zones[zoneId]?.layers[layerIndex] ? rowId(zoneId, layerIndex) : null,
  );
  const [colourFor, setColourFor] = useState(null);
  const [adding, setAdding] = useState(false);
  /* Значки строк слоёв — тоже прогон частиц: догоняют цвет после жеста палитры. */
  const tiles = useColorSettled(impact);

  const openRow = (id) => {
    setOpen(id);
    if (!id || id === "all") return;
    const [zone, at] = id.split(":");
    onSelectZone?.(zone);
    if (at !== STOCK) onSelectLayer?.(Number(at));
  };
  const onOpenChange = (id) => {
    setColourFor(null);
    openRow(id);
  };
  const addLayer = (zone, kind) => {
    const index = impact.zones[zone].layers.length;
    onAddLayer?.(zone, kind);
    setAdding(false);
    setColourFor(null);
    openRow(rowId(zone, index));
  };

  /* Перебор бывает только у работ, собранных до 05.10.2026: «Применить» такую стопку не поставит. */
  const over = IMPACT_ZONES.flatMap((zone) =>
    IMPACT_PLACEMENTS.filter(
      (item) =>
        impactZoneEmitters(zone.id, impact.zones[zone.id], item.id, rules) >
        IMPACT_EMITTER_CAP,
    ).map((item) => `${tr(zone.label)} · ${copy.lower(tr(item.label))}`),
  );

  /* Вкладки «Голова / Тело» (слово владельца 11.12, альфа 156): в списке — слои открытой зоны, кадр играет их все разом, камера —
     на эту зону. Метки зоны у строки нет — зона одна на вкладку. */
  const tabZone = (zone) => {
    setOpen(null);
    setAdding(false);
    setColourFor(null);
    onSelectZone?.(zone);
    onSelectLayer?.(0);
  };
  const shown = IMPACT_ZONES.filter((zoneInfo) => zoneInfo.id === zoneId);

  const layerRows = shown.flatMap((zoneInfo) => {
    const zone = impact.zones[zoneInfo.id];
    const other = IMPACT_ZONES.find((item) => item.id !== zoneInfo.id);
    const names = zone.layers.map(layerName);
    const totals = {};
    for (const name of names) totals[name] = (totals[name] || 0) + 1;
    const seen = {};
    return zone.layers.map((layer, index) => {
      const id = rowId(zoneInfo.id, index);
      const name = names[index];
      seen[name] = (seen[name] || 0) + 1;
      const upload = pictures[layerPictureKey(zoneInfo.id, index)] || null;
      const fits = fitter({ zoneId: zoneInfo.id, zone, index, rules, copy });
      const reset = { ...defaultImpactLayer(zoneInfo.id, layer.kind) };
      const motionChanged =
        layer.kind !== "custom" &&
        (impactMotionChanged({
          speed: layer.motion?.speed,
          spread: layer.motion?.spread,
          count: layer.motion?.count,
          gravity: layer.motion?.gravity,
        }) ||
          layerLaunchDirection(layer) !== "hit");
      const side = copy.lower(
        tr(
          IMPACT_PLACEMENTS.find((item) => item.id === layerPlacement(layer))
            ?.label || "Спереди",
        ),
      );
      const detail =
        layer.kind === "custom"
          ? tr("{n} за попадание").replace("{n}", String(layer.count))
          : layer.kind === "blood" &&
              findBloodSheet(layer.sheet) &&
              !findBloodSheet(layer.sheet).game
            ? tr(findBloodSheet(layer.sheet).label)
            : "";
      const Body = BODIES[layer.kind] || BloodBody;
      const thumb = impactThumbnail(
        tiles.zones[zoneInfo.id].layers[index] || layer,
        {
          size: 64,
          upload,
          zoneId: zoneInfo.id,
        },
      );
      return (
        <V1Row
          key={id}
          id={id}
          title={totals[name] > 1 ? `${name} ${seen[name]}` : name}
          meta={[
            tr(KIND_WORD[layer.kind] || "Кровь"),
            detail,
            side,
            index === 0 && zone.layers.length > 1
              ? tr("задаёт длительность")
              : "",
          ]
            .filter(Boolean)
            .join(" · ")}
          tooltip={layerTitle(layer)}
          thumb={thumb || KIND_ICON[layer.kind]}
          swatch={layer.kind === "blood" || layer.tinted ? layer.colour : null}
          changed={impactLayerChanged(layer)}
          state={removeAll ? "hidden" : null}
          /* Глаз: скрытый слой не играет в кадре и не ставится в игру (`effectiveImpact`), настройки лежат. */
          visible={removeAll ? undefined : layer.hidden !== true}
          onVisibleChange={(next) =>
            onChangeLayer?.(zoneInfo.id, index, {
              hidden: next ? undefined : true,
            })
          }
          menu={{
            onColor: removeAll
              ? null
              : () => {
                  openRow(id);
                  setColourFor(id);
                },
            onReset: fits(reset).ok
              ? () => onChangeLayer?.(zoneInfo.id, index, reset)
              : null,
            extra: [
              ...(zone.layers.length > 1
                ? [
                    {
                      value: "up",
                      label: tr("Выше"),
                      icon: <ArrowUp aria-hidden="true" />,
                      disabled: index === 0,
                      onSelect: () => {
                        onMoveLayer?.(zoneInfo.id, index, -1);
                        if (open === id) setOpen(rowId(zoneInfo.id, index - 1));
                      },
                    },
                    {
                      value: "down",
                      label: tr("Ниже"),
                      icon: <ArrowDown aria-hidden="true" />,
                      disabled: index === zone.layers.length - 1,
                      onSelect: () => {
                        onMoveLayer?.(zoneInfo.id, index, 1);
                        if (open === id) setOpen(rowId(zoneInfo.id, index + 1));
                      },
                    },
                  ]
                : []),
              {
                value: "copy",
                label: tr(OTHER_ZONE_WORDS[zoneInfo.id]),
                title: copy.applyFor(
                  copy.zoneFor[other.id] || copy.lower(tr(other.label)),
                ),
                icon: <Copy aria-hidden="true" />,
                onSelect: () => onCopyZone?.(zoneInfo.id, other.id),
              },
              ...(layer.kind !== "custom"
                ? [
                    {
                      value: "launch",
                      label: tr("Вылет как в игре"),
                      icon: <Sparkle aria-hidden="true" />,
                      disabled: !motionChanged,
                      onSelect: () =>
                        onChangeLayer?.(zoneInfo.id, index, {
                          ...launchDirectionChange("hit"),
                          motion: {
                            ...layer.motion,
                            speed: 1,
                            spread: 1,
                            count: 1,
                            gravity: 1,
                          },
                        }),
                    },
                  ]
                : []),
            ],
            onRemove: () => {
              onRemoveLayer?.(zoneInfo.id, index);
              if (open === id) setOpen(null);
            },
          }}
        >
          {removeAll ? null : id === open ? (
            <Body
              zoneId={zoneInfo.id}
              zone={zone}
              index={index}
              layer={layer}
              upload={upload}
              rules={rules}
              coreRules={coreRules}
              donorFiles={donorFiles}
              colourAsked={colourFor === id}
              onChange={(values) => onChangeLayer?.(zoneInfo.id, index, values)}
              onPickPicture={onPickPicture}
              onDropPicture={onDropPicture}
            />
          ) : (
            CLOSED_ROW
          )}
        </V1Row>
      );
    });
  });

  /* Зона без слоёв — строка штатной крови игры: «Скрыть» оставляет зону без эффекта, раскрытая — добавить первый слой. */
  const stockRows = shown
    .filter((zoneInfo) => impact.zones[zoneInfo.id].layers.length === 0)
    .map((zoneInfo) => {
      const zone = impact.zones[zoneInfo.id];
      const other = IMPACT_ZONES.find((item) => item.id !== zoneInfo.id);
      const blank = zone.enabled === true;
      const id = rowId(zoneInfo.id, STOCK);
      return (
        <V1Row
          key={id}
          id={id}
          kind="stock"
          title={`${tr(zoneInfo.label)} · ${blank ? tr("без эффекта") : tr("кровь игры")}`}
          meta={
            blank
              ? tr("В игре здесь крови нет совсем")
              : tr("Штатная Rockstar: у зоны слоёв нет")
          }
          thumb={
            blank ? (
              <Prohibit aria-hidden="true" />
            ) : (
              <Drop aria-hidden="true" />
            )
          }
          state={blank || removeAll ? "hidden" : null}
          menu={{
            stock: true,
            hidden: blank,
            onHide: () => onChangeZone?.(zoneInfo.id, { enabled: true }),
            onShow: () => onChangeZone?.(zoneInfo.id, { enabled: false }),
            extra: impact.zones[other.id].layers.length
              ? [
                  {
                    value: "copy",
                    label: tr(OTHER_ZONE_WORDS[other.id]),
                    icon: <Copy aria-hidden="true" />,
                    onSelect: () => onCopyZone?.(other.id, zoneInfo.id),
                  },
                ]
              : [],
          }}
        >
          {removeAll ? null : id === open ? (
            <>
              <p className="fx-hint" role="note">
                {blank
                  ? tr(
                      "Зона без эффекта: в игре здесь не рисуется ничего. Глаз в строке вернёт кровь игры, первый слой — свой эффект.",
                    )
                  : tr(
                      "Нет слоёв — зона выключена: в игре здесь штатная кровь. Добавьте слой, и зона включится.",
                    )}
              </p>
              <KindButtons
                zoneId={zoneInfo.id}
                zone={zone}
                rules={rules}
                onAdd={addLayer}
              />
            </>
          ) : (
            CLOSED_ROW
          )}
        </V1Row>
      );
    });

  const countText = IMPACT_ZONES.map((zoneInfo) => {
    const zone = impact.zones[zoneInfo.id];
    const word = copy.lower(tr(zoneInfo.label));
    if (zone.layers.length) return `${word} ${zone.layers.length}`;
    return `${word} — ${zone.enabled ? tr("без эффекта") : tr("как в игре")}`;
  }).join(" · ");

  /* «Вернуть всё» (перепись сценариев, альфа 156): правка — зона не как в игре (свой эффект, «без эффекта», дальность) и «Без эффектов». */
  const changedZones =
    (removeAll ? 1 : 0) +
    IMPACT_ZONES.filter((zoneInfo) => {
      const zone = impact.zones[zoneInfo.id];
      return (
        zone.enabled ||
        zone.layers.length > 0 ||
        impactDistanceChanged(zone.distance)
      );
    }).length;

  return (
    <V1Layers
      title={tr("Слои попадания")}
      count={countText}
      open={open}
      onOpenChange={onOpenChange}
      footer={<V1ResetBar changed={changedZones} onResetAll={onResetAll} />}
    >
      <V1AllAtOnce
        summary={tr(
          "Готовые попадания, один цвет крови, сила брызг и дальность",
        )}
        applied={removeAll}
      >
        <AllImpact
          impact={impact}
          removeAll={removeAll}
          onRemoveAll={onRemoveAll}
          onApplyPreset={onApplyPreset}
          onChangeAll={onChangeAll}
          onChangeZone={onChangeZone}
        />
      </V1AllAtOnce>
      <V1Divider />
      {removeAll ? (
        <p className="fx-hint fx-v1-note" role="note">
          {tr(
            "Попадания убраны целиком («Без эффектов» во «Всё сразу»): слои сохранены и вернутся вместе с эффектами.",
          )}
        </p>
      ) : null}
      <SegmentedControl
        className="fx-v1-zone-tabs"
        indicator
        label={tr("Зона попадания")}
        value={zoneId}
        onChange={tabZone}
        options={IMPACT_ZONES.map((zone) => ({
          value: zone.id,
          label: tr(zone.label),
        }))}
      />
      {over.length ? (
        <p className="fx-core-missing" role="alert">
          <b>{copy.overCap(copy.and(over), IMPACT_EMITTER_CAP)}</b>
          <span>
            {tr(
              "С такой стопкой игра вылетает при попадании. Уберите слой с этой стороны или выберите эффект полегче — до тех пор «Применить» её не поставит.",
            )}
          </span>
        </p>
      ) : null}
      {layerRows}
      {stockRows}
      {removeAll ? null : (
        <>
          <V1AddRow
            icon={<Plus aria-hidden="true" />}
            label={tr("Новый слой — кровь, частицы или картинка")}
            onClick={() => setAdding((value) => !value)}
          />
          {adding ? (
            <div className="fx-v1-add">
              <KindButtons
                zoneId={zoneId}
                zone={impact.zones[zoneId]}
                rules={rules}
                onAdd={addLayer}
              />
            </div>
          ) : null}
        </>
      )}
    </V1Layers>
  );
}
