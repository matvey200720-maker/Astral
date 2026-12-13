/*
 * «Фонари» в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/lamps/V1*.png`). Прежние панели (`LampInspector`, `LampPoleInspector`, «Шаблоны») не тронуты:
 * этот вид включает `workshopV1Enabled()` у входа в `LampStudio`.
 *
 * Слои: «Всё сразу» (все фонари одним готовым видом — плитками тех же кадров, один цвет на все фонари, одна краска на все
 * столбы), «Свет» — свет фонаря (это свет игры: «⋯ → Скрыть» убирает его совсем), луч (строка-слой: «+ Добавить» / «⋯ →
 * Удалить»), слепящий блик (штатный: «⋯ → Скрыть»); «Частицы у фонарей» — строка-слой с галереей частиц из ядра игры и
 * плиткой «+ своя картинка»; «Под мостами»; «Столб» — все столбы (готовые столбы плитками), украшения (строка-слой) и шесть
 * видов столбов. Открытая строка выбирает прежний инструмент (`LAMP_ROW_TOOL`): кадр сам встаёт под мост, к столбу или к
 * лампе, как раньше. Фонарь в кадре — вид целиком: кадр его не подсвечивает (`selection="none"`). Состояние и правки —
 * прежние (`onChange(update, шаг)` — `commit` студии).
 */

import { useRef } from "react";
import {
  CUSTOM_TEMPLATE,
  DECOR_KINDS,
  DECOR_LIMITS,
  DECOR_SWATCHES,
  LAMP_LIMITS,
  LAMP_PRESETS,
  LIGHT_RAINBOW,
  LIGHT_SWATCHES,
  PARTICLE_SWATCHES,
  PARTICLE_TEMPLATES,
  POLE_KINDS,
  POLE_LIMITS,
  POLE_PRESETS,
  POLE_STOCK,
  POLE_SWATCHES,
  bridgeMode,
  createDecor,
  createLampProject,
  createHighwaySection,
  createPoleSection,
  decorCanRainbow,
  decorKind,
  effectiveMotion,
  highwayChanged,
  nativeMotion,
  particleTemplate,
  poleSwatchFor,
  swatchFor,
} from "@modovik/street-light-contract/lamps";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import SwitchLine from "../../../components/ui/SwitchLine.jsx";
import {
  Butterfly,
  Columns,
  GameController,
  Lamp,
  Lightbulb,
  LinkSimple,
  PaintBucket,
  Plus,
  Sparkle,
  Sun,
} from "../../../components/ui/icons.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Fine,
  V1Gallery,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import { ParticlePicture, Swatches, motionOptions } from "./LampInspector.jsx";
import LampHighwayRow from "./LampHighwayRow.jsx";
import { LampPresetPicture, polePresetProject } from "./LampPresets.jsx";
import { decorGlyph } from "./lamp-decor-glyphs.js";
import { LAMP_PICTURE_TYPES } from "./lamp-pictures.js";
import { tr, useTr } from "../../../locales/ui.js";
import { v1ItemAction } from "../v1-world/row-parts-v1.jsx";

/* Строка → прежний инструмент: он ставит кадр (под мост, к столбу, к лампе) и «Огни вдали» у блика. */
export const LAMP_ROW_TOOL = Object.freeze({
  all: "templates",
  light: "light",
  beam: "light",
  glare: "glare",
  particles: "particles",
  bridge: "bridge",
  highway: "highway",
  pole: "pole",
  decor: "pole",
  ...Object.fromEntries(POLE_KINDS.map((item) => [`kind-${item.id}`, "pole"])),
});

/** Какую строку открыть при входе: строка прежнего инструмента. */
export function lampRowOfTool(tool) {
  if (tool === "templates") return "all";
  if (tool === "decor") return "pole";
  if (["glare", "particles", "bridge", "highway", "pole"].includes(tool))
    return tool;
  return "light";
}

/* Проценты — целыми и с неразрывным пробелом: «100 %». */
const percent = (value) => `${Math.round(value)}\u00a0%`;
/* Квадрат цвета в миниатюре строки. */
const CHIP = Object.freeze({ display: "block", width: "100%", height: "100%" });
/* Кружок радуги — сам спектр, как у прежней строки «Цвет света». */
const RAINBOW_SWATCH =
  "conic-gradient(#ff3b30, #ffcc00, #34c759, #32ade6, #5856d6, #ff2d55, #ff3b30)";
const LIGHT_COLOURS = LIGHT_SWATCHES.map((item) => item.hex);
const POLE_COLOURS = POLE_SWATCHES.map((item) => item.hex);
const lightName = (hex) => swatchFor(hex)?.label || hex;
const poleName = (hex) => {
  const swatch = poleSwatchFor(hex);
  return swatch ? tr(swatch.label) : hex;
};
const FRESH = createLampProject();
const DEFAULT_DECOR = createDecor();
const VINE = Object.freeze({ colour: "#3E9B4A", accent: "#FF7AB0" });
const KIND_FOLLOW = "follow";
const KIND_OWN = "own";
const kindMode = (own) =>
  !own ? KIND_FOLLOW : own === POLE_STOCK ? POLE_STOCK : KIND_OWN;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function Chip({ colour }) {
  return <span style={{ ...CHIP, background: colour }} />;
}

/* Ползунок процентов с пределами договора. */
function Percent({ label, ariaLabel, value, limits, step = 5, onChange }) {
  return (
    <Slider
      label={label}
      ariaLabel={ariaLabel}
      value={value}
      min={limits[0]}
      max={limits[1]}
      step={step}
      format={percent}
      onChange={onChange}
    />
  );
}

export default function LampsLayersV1({
  project,
  models,
  modelsKey,
  open,
  onOpen,
  onChange,
  onPreset,
  onPolePreset,
  sheets = null,
  picture = null,
  pictureBusy = false,
  pictureError = "",
  onPicture = null,
  onBridgeView = null,
  farLights = false,
  onFarLights = null,
  installed = null,
  /* Опись плана «Фонарей вдоль трасс» для счёта в строке; без неё — опись договора (пока заглушка: счёта нет). */
  highwayPlan = undefined,
  onResetAll,
}) {
  useTr();
  const fileRef = useRef(null);
  const { light, beam, glare, particles, bridge, pole, highway } = project;
  const { decor } = pole;
  /* Стоят ли украшения в игре — по записи последнего «Применить» (`installed` — работа из неё или `null`). */
  const decorInGame = Boolean(installed?.pole?.decor?.on);
  const off = light.off;
  const set = (section, patch, label) =>
    onChange(
      (current) => ({
        ...current,
        [section]: { ...current[section], ...patch },
      }),
      label,
    );
  const setPole = (patch, label) =>
    onChange(
      (current) => ({ ...current, pole: { ...current.pole, ...patch } }),
      label,
    );
  const setHighway = (patch, label) =>
    onChange(
      (current) => ({ ...current, highway: { ...current.highway, ...patch } }),
      label,
    );
  const setDecor = (patch, label) =>
    onChange(
      (current) => ({
        ...current,
        pole: { ...current.pole, decor: { ...current.pole.decor, ...patch } },
      }),
      label,
    );
  const setKind = (id, next) => {
    const kinds = { ...pole.kinds };
    if (next === KIND_FOLLOW) delete kinds[id];
    else if (next === KIND_OWN) kinds[id] = pole.colour || POLE_COLOURS[0];
    else kinds[id] = next;
    setPole({ kinds }, null);
  };

  const template = particleTemplate(particles.template);
  const own = template.id === CUSTOM_TEMPLATE;
  const motionId = effectiveMotion(template, particles.motion);
  const bridgeKind = bridgeMode(project);
  const bridgeInfo = bridge.colour ? swatchFor(bridge.colour) : null;
  const colourInfo =
    light.colour && light.colour !== LIGHT_RAINBOW
      ? swatchFor(light.colour)
      : null;
  const fresh = createPoleSection();
  const poleStock =
    !pole.colour &&
    !Object.keys(pole.kinds).length &&
    pole.shade === fresh.shade &&
    pole.metal === fresh.metal &&
    pole.opacity === fresh.opacity;
  const kind = decorKind(decor.kind);
  const pickFile = () => fileRef.current?.click();

  const lightChanged =
    off ||
    Boolean(light.colour) ||
    light.intensity !== 100 ||
    light.range !== 100 ||
    light.softness !== 100;
  const lightNumbersChanged =
    Boolean(light.colour) ||
    light.intensity !== 100 ||
    light.range !== 100 ||
    light.softness !== 100;
  const beamTuned =
    beam.density !== FRESH.beam.density || beam.width !== FRESH.beam.width;
  const glareChanged = !same(glare, FRESH.glare);
  const glareTuned =
    glare.size !== FRESH.glare.size || glare.strength !== FRESH.glare.strength;
  const particlesChanged = particles.on;
  const bridgeChanged = bridgeKind !== "lamps";
  const highwayOn = highwayChanged(highway);
  const changed = [
    lightChanged,
    beam.on,
    glareChanged,
    particlesChanged,
    bridgeChanged,
    highwayOn,
    !poleStock,
    decor.on,
  ].filter(Boolean).length;

  const colourHelp =
    light.colour === LIGHT_RAINBOW
      ? tr(
          "Радуга: у каждого вида фонарей свой цвет спектра, и огни вдали — того же цвета, что их фонарь. Переливов во времени игра не умеет: цвет лампы у неё один.",
        )
      : light.colour
        ? colourInfo
          ? tr("{0} — {1}. Стекло лампы — того же цвета.")
              .replace("{0}", tr(colourInfo.label))
              .replace(
                "{1}",
                tr(colourInfo.description).charAt(0).toLowerCase() +
                  tr(colourInfo.description).slice(1),
              )
          : tr(
              "Свой цвет {0}. Стекло лампы и огни вдали — того же цвета.",
            ).replace("{0}", light.colour)
        : tr(
            "У каждой лампы свой цвет, как в игре: натриевые, белые, бирюзовые.",
          );
  const bridgeHelp =
    bridgeKind === "stock"
      ? tr(
          "Лампы под эстакадами, мостами и в дорожных тоннелях остаются как в игре — цвет фонарей на них не ложится.",
        )
      : bridgeKind === "lamps"
        ? light.colour
          ? tr(
              "Лампы под эстакадами, мостами и в дорожных тоннелях светят тем же цветом, что фонари улиц, — вблизи и издалека.",
            )
          : tr(
              "Лампы под эстакадами, мостами и в дорожных тоннелях возьмут цвет фонарей, когда вы его выберете.",
            )
        : bridge.colour
          ? tr(
              "Лампы под эстакадами, мостами и в дорожных тоннелях светят цветом «{0}»: и свет на дороге, и трубки эстакад, вблизи и издалека. Фонари улиц этот цвет не трогает.",
            ).replace("{0}", bridgeInfo ? tr(bridgeInfo.label) : bridge.colour)
          : tr(
              "Выберите цвет — он уйдёт только к лампам под мостами и в тоннелях.",
            );
  const offNote = off ? (
    <p className="fx-hint">
      {tr(
        "Погасит пятно света, ореол, луч, огни вдали и стекло ламп у всех фонарей. Столбы остаются; сигналы светофоров и лампы под мостами — как есть.",
      )}
    </p>
  ) : null;
  const pictureCaption = pictureError
    ? pictureError
    : particles.custom.asset
      ? picture
        ? tr("Летит «{0}»").replace("{0}", particles.custom.name)
        : tr(
            "Картинки «{0}» нет на этом компьютере — выберите файл заново",
          ).replace("{0}", particles.custom.name)
      : null;
  const pickTemplate = (id) => {
    const item = particleTemplate(id);
    /* Новый шаблон — со своим родным движением; своя картинка летит так, как летели частицы до неё. */
    const motion = id === CUSTOM_TEMPLATE ? motionId : nativeMotion(item);
    set("particles", { template: id, colour: null, motion }, `particles:${id}`);
  };

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed ? onResetAll : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={tr(
          "Один цвет на все фонари · Одна краска на все столбы · Все фонари одним видом",
        )}
      >
        <V1Gallery
          label={tr("Все фонари одним видом")}
          items={LAMP_PRESETS.map((preset) => ({
            id: preset.id,
            label: tr(preset.label),
            title: tr(preset.description),
            image: (
              <LampPresetPicture
                thumbKey={`${preset.id}:${modelsKey}`}
                project={preset.look}
                view="thumb"
                models={models}
              />
            ),
          }))}
          onChange={(id) => {
            const preset = LAMP_PRESETS.find((item) => item.id === id);
            if (preset) onPreset(preset);
          }}
        />
        {!off && (
          <V1Field label={tr("Один цвет на все фонари")}>
            <Swatches
              label={tr("Цвет фонарей")}
              colours={LIGHT_COLOURS}
              value={light.colour}
              names={lightName}
              rainbow
              onChange={(colour) => set("light", { colour }, "light:colour")}
            />
          </V1Field>
        )}
        <V1Field label={tr("Одна краска на все столбы")}>
          <Swatches
            label={tr("Краска всех столбов")}
            colours={POLE_COLOURS}
            value={Object.keys(pole.kinds).length ? null : pole.colour}
            names={poleName}
            onChange={(colour) => setPole({ colour, kinds: {} }, "pole:colour")}
          />
        </V1Field>
      </V1AllAtOnce>
      <V1Divider />

      <V1Group title={tr("Свет")}>
        <V1Row
          id="light"
          title={tr("Свет фонаря")}
          meta={tr("Цвет света · яркость · дальность · мягкость края")}
          thumb={<Lightbulb aria-hidden="true" />}
          swatch={
            off
              ? null
              : light.colour === LIGHT_RAINBOW
                ? RAINBOW_SWATCH
                : light.colour
          }
          changed={lightChanged}
          state={off ? "hidden" : null}
          menu={{
            stock: true,
            hidden: off,
            onColor: off ? undefined : () => onOpen("light"),
            onReset:
              !off && lightNumbersChanged
                ? () =>
                    set(
                      "light",
                      {
                        colour: null,
                        intensity: 100,
                        range: 100,
                        softness: 100,
                      },
                      null,
                    )
                : undefined,
            onHide: () => set("light", { off: true }, "light:off"),
            onShow: () => set("light", { off: false }, "light:off"),
          }}
        >
          {off ? (
            offNote
          ) : (
            <>
              <V1Field label={tr("Цвет света")}>
                <Swatches
                  label={tr("Цвет света")}
                  colours={LIGHT_COLOURS}
                  value={light.colour}
                  names={lightName}
                  rainbow
                  onChange={(colour) =>
                    set("light", { colour }, "light:colour")
                  }
                />
              </V1Field>
              <V1Fine count={3} columns={2} defaultOpen>
                <Percent
                  label={tr("Яркость")}
                  ariaLabel={tr("Яркость фонарей")}
                  value={light.intensity}
                  limits={LAMP_LIMITS.intensity}
                  onChange={(intensity) =>
                    set("light", { intensity }, "light:intensity")
                  }
                />
                <Percent
                  label={tr("Дальность")}
                  ariaLabel={tr("Как далеко светят фонари")}
                  value={light.range}
                  limits={LAMP_LIMITS.range}
                  onChange={(range) => set("light", { range }, "light:range")}
                />
                <Percent
                  label={tr("Мягкость края")}
                  ariaLabel={tr("Мягкость края светового пятна")}
                  value={light.softness}
                  limits={LAMP_LIMITS.softness}
                  onChange={(softness) =>
                    set("light", { softness }, "light:softness")
                  }
                />
              </V1Fine>
              <p className="fx-hint">{colourHelp}</p>
            </>
          )}
        </V1Row>
        {beam.on ? (
          <V1Row
            id="beam"
            title={tr("Луч от фонарей")}
            meta={tr("Плотность · ширина")}
            thumb={<Sun aria-hidden="true" />}
            changed
            state={off ? "hidden" : null}
            menu={{
              onReset: beamTuned
                ? () =>
                    set(
                      "beam",
                      { density: FRESH.beam.density, width: FRESH.beam.width },
                      null,
                    )
                : undefined,
              onRemove: () => set("beam", { on: false }, null),
            }}
          >
            {off ? (
              offNote
            ) : (
              <>
                <V1Fine count={2} columns={2} defaultOpen>
                  <Percent
                    label={tr("Плотность")}
                    ariaLabel={tr("Плотность луча")}
                    value={beam.density}
                    limits={LAMP_LIMITS.beamDensity}
                    onChange={(density) =>
                      set("beam", { density }, "beam:density")
                    }
                  />
                  <Percent
                    label={tr("Ширина")}
                    ariaLabel={tr("Ширина луча")}
                    value={beam.width}
                    limits={LAMP_LIMITS.beamWidth}
                    onChange={(width) => set("beam", { width }, "beam:width")}
                  />
                </V1Fine>
                <p className="fx-hint">
                  {tr(
                    "Луч виден, когда в графике игры включены объёмные эффекты (Lighting_FogVolumes), — гуще всего в дымку и туман.",
                  )}
                </p>
              </>
            )}
          </V1Row>
        ) : null}
        <V1Row
          id="glare"
          title={tr("Слепящий блик")}
          meta={tr("Размер · сила · огни вдали")}
          thumb={<Sparkle aria-hidden="true" />}
          changed={glareChanged}
          state={!glare.on || off ? "hidden" : null}
          menu={{
            stock: true,
            hidden: !glare.on,
            onReset:
              glare.on && glareTuned
                ? () => set("glare", { size: 100, strength: 100 }, null)
                : undefined,
            onHide: () => set("glare", { on: false }, null),
            onShow: () => set("glare", { on: true }, null),
          }}
        >
          {off ? (
            offNote
          ) : (
            <>
              {glare.on ? (
                <V1Fine count={2} columns={2} defaultOpen>
                  <Percent
                    label={tr("Размер")}
                    ariaLabel={tr("Размер блика")}
                    value={glare.size}
                    limits={LAMP_LIMITS.glareSize}
                    onChange={(size) => set("glare", { size }, "glare:size")}
                  />
                  <Percent
                    label={tr("Сила")}
                    ariaLabel={tr("Сила блика")}
                    value={glare.strength}
                    limits={LAMP_LIMITS.glareStrength}
                    onChange={(strength) =>
                      set("glare", { strength }, "glare:strength")
                    }
                  />
                </V1Fine>
              ) : (
                <p className="fx-hint">
                  {tr(
                    "Фонари не слепят: ореола нет ни у одной лампы — ни рядом, ни вдали. Светится только стекло.",
                  )}
                </p>
              )}
              {onFarLights && (
                <SwitchLine
                  label={tr("Огни вдали")}
                  checked={farLights}
                  onChange={onFarLights}
                />
              )}
              <p className="fx-hint">
                {tr(
                  "Блик — у фонарей дальше 50 м. Чтобы его видеть, включите «Огни вдали».",
                )}
              </p>
            </>
          )}
        </V1Row>
        {!beam.on && !off ? (
          <V1AddRow
            icon={<Plus aria-hidden="true" />}
            label={tr("Луч от фонарей")}
            onClick={() => {
              set("beam", { on: true }, null);
              onOpen("beam");
            }}
          />
        ) : null}
      </V1Group>

      <V1Group title={tr("Частицы")}>
        <input
          ref={fileRef}
          className="lamp-picture-input"
          type="file"
          hidden
          accept={LAMP_PICTURE_TYPES.join(",")}
          aria-label={tr("Своя картинка частиц")}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onPicture?.(file);
          }}
        />
        {particles.on ? (
          <V1Row
            id="particles"
            title={tr("Частицы у фонарей")}
            meta={tr(template.label)}
            thumb={<Butterfly aria-hidden="true" />}
            swatch={template.colourable ? particles.colour : null}
            changed
            menu={{
              onColor: template.colourable
                ? () => onOpen("particles")
                : undefined,
              onRemove: () => set("particles", { on: false }, null),
            }}
          >
            <V1Gallery
              label={tr("Вид частиц")}
              own={{
                label: tr("своя картинка"),
                disabled: pictureBusy,
                onClick: () => {
                  if (particles.custom.asset) pickTemplate(CUSTOM_TEMPLATE);
                  pickFile();
                },
              }}
              items={PARTICLE_TEMPLATES.filter(
                (item) => item.id !== CUSTOM_TEMPLATE || particles.custom.asset,
              ).map((item) => ({
                id: item.id,
                label: tr(item.label),
                title: tr(item.description),
                image: (
                  <ParticlePicture
                    template={item}
                    sheets={sheets}
                    picture={picture}
                  />
                ),
              }))}
              value={particles.template}
              onChange={pickTemplate}
            />
            {own && pictureCaption ? (
              <p className="fx-hint">{pictureCaption}</p>
            ) : null}
            <V1Field label={tr("Как летают")}>
              <SegmentedControl
                size="sm"
                label={tr("Как летают частицы")}
                value={motionId}
                onChange={(motion) =>
                  set("particles", { motion }, "particles:motion")
                }
                options={motionOptions(template)}
              />
            </V1Field>
            {template.colourable && (
              <V1Field label={tr("Цвет частиц")}>
                <Swatches
                  label={tr("Цвет частиц")}
                  colours={PARTICLE_SWATCHES}
                  value={particles.colour}
                  auto={own ? tr("Цвета картинки") : tr("Как у шаблона")}
                  onChange={(colour) =>
                    set("particles", { colour }, "particles:colour")
                  }
                />
              </V1Field>
            )}
            {beam.on && !off && (
              <p className="lamp-warning">
                {tr("Плотный луч закрывает частицы: сделайте его прозрачнее")}
              </p>
            )}
            <V1Fine count={6} columns={2} defaultOpen>
              <Percent
                label={tr("Размер")}
                ariaLabel={tr("Размер частиц")}
                value={particles.size}
                limits={LAMP_LIMITS.particleSize}
                onChange={(size) =>
                  set("particles", { size }, "particles:size")
                }
              />
              <Percent
                label={tr("Прозрачность")}
                ariaLabel={tr("Прозрачность частиц")}
                value={100 - particles.opacity}
                limits={[0, 100 - LAMP_LIMITS.particleOpacity[0]]}
                onChange={(transparency) =>
                  set(
                    "particles",
                    { opacity: 100 - transparency },
                    "particles:opacity",
                  )
                }
              />
              {(template.emissive != null || template.id === "fireflies") && (
                <Percent
                  label={tr("Свечение")}
                  ariaLabel={tr("Собственное свечение частиц")}
                  value={particles.glow}
                  limits={LAMP_LIMITS.particleGlow}
                  step={10}
                  onChange={(glow) =>
                    set("particles", { glow }, "particles:glow")
                  }
                />
              )}
              <Percent
                label={tr("Скорость")}
                ariaLabel={tr("Скорость полёта частиц")}
                value={particles.speed}
                limits={LAMP_LIMITS.particleSpeed}
                onChange={(speed) =>
                  set("particles", { speed }, "particles:speed")
                }
              />
              <Percent
                label={tr("Количество")}
                ariaLabel={tr("Сколько частиц у лампы")}
                value={particles.density}
                limits={LAMP_LIMITS.particleDensity}
                step={10}
                onChange={(density) =>
                  set("particles", { density }, "particles:density")
                }
              />
              <Percent
                label={tr("У скольких фонарей")}
                ariaLabel={tr("У какой доли фонарей играют частицы")}
                value={particles.share}
                limits={LAMP_LIMITS.particleShare}
                onChange={(share) =>
                  set("particles", { share }, "particles:share")
                }
              />
            </V1Fine>
            <SwitchLine
              label={tr("Только ночью")}
              checked={particles.night}
              onChange={(night) => set("particles", { night }, null)}
            />
          </V1Row>
        ) : (
          <V1AddRow
            icon={<Plus aria-hidden="true" />}
            label={tr("Частицы у фонарей")}
            onClick={() => {
              set("particles", { on: true }, null);
              onOpen("particles");
            }}
          />
        )}
      </V1Group>

      <V1Group title={tr("Под мостами")}>
        <V1Row
          id="bridge"
          title={tr("Лампы под мостами и в тоннелях")}
          meta={
            bridgeKind === "own"
              ? tr(lightName(bridge.colour))
              : bridgeKind === "lamps"
                ? tr("Как у фонарей")
                : tr("Как в игре")
          }
          thumb={<Columns aria-hidden="true" />}
          swatch={bridgeKind === "own" ? bridge.colour : null}
          changed={bridgeChanged}
          menu={{
            onColor: () => onOpen("bridge"),
            onReset: bridgeChanged
              ? () => set("bridge", { on: true, follow: true }, null)
              : undefined,
          }}
        >
          <V1Gallery
            label={tr("Цвет ламп")}
            own={{
              label: tr("Свой цвет"),
              onClick: () => {
                set(
                  "bridge",
                  {
                    on: true,
                    follow: false,
                    colour: bridge.colour || LIGHT_COLOURS[0],
                  },
                  "bridge:colour",
                );
                onBridgeView?.();
              },
            }}
            items={[
              {
                id: "lamps",
                label: tr("Как у фонарей"),
                icon: <LinkSimple aria-hidden="true" />,
              },
              {
                id: "stock",
                label: tr("Как в игре"),
                title: tr("Лампы под мостами и в тоннелях не трогаются"),
                icon: <GameController aria-hidden="true" />,
              },
            ]}
            value={bridgeKind === "own" ? null : bridgeKind}
            onChange={(id) =>
              set(
                "bridge",
                id === "stock" ? { on: false } : { on: true, follow: true },
                null,
              )
            }
          />
          <V1Field label={tr("Цвет")}>
            <Swatches
              label={tr("Цвет ламп под мостами")}
              colours={LIGHT_COLOURS}
              value={bridgeKind === "own" ? bridge.colour : null}
              names={lightName}
              withAuto={false}
              onChange={(colour) => {
                if (!colour) return;
                set(
                  "bridge",
                  { on: true, follow: false, colour },
                  "bridge:colour",
                );
                onBridgeView?.();
              }}
            />
          </V1Field>
          <p className="fx-hint">{bridgeHelp}</p>
        </V1Row>
      </V1Group>

      <V1Group title={tr("Вдоль дорог")}>
        <LampHighwayRow
          highway={highway}
          plan={highwayPlan}
          onChange={setHighway}
          onReset={() => setHighway(createHighwaySection(), null)}
        />
      </V1Group>

      <V1Group title={tr("Столб")}>
        <V1Row
          id="pole"
          title={tr("Столбы — все")}
          meta={tr("Краска · блеск металла · прозрачность")}
          thumb={
            pole.colour ? (
              <Chip colour={pole.colour} />
            ) : (
              <PaintBucket aria-hidden="true" />
            )
          }
          swatch={pole.colour}
          changed={!poleStock}
          menu={{
            onColor: () => onOpen("pole"),
            onReset: poleStock
              ? undefined
              : () =>
                  setPole(
                    {
                      colour: null,
                      kinds: {},
                      shade: fresh.shade,
                      metal: fresh.metal,
                      opacity: fresh.opacity,
                    },
                    null,
                  ),
          }}
        >
          <V1Gallery
            label={tr("Готовые столбы")}
            items={POLE_PRESETS.map((preset) => ({
              id: preset.id,
              label: tr(preset.label),
              title: tr(preset.description),
              image: (
                <LampPresetPicture
                  thumbKey={`${preset.id}:${modelsKey}`}
                  project={polePresetProject(preset.id)}
                  view="poleThumb"
                  models={models}
                />
              ),
            }))}
            onChange={(id) => {
              const preset = POLE_PRESETS.find((item) => item.id === id);
              if (preset) onPolePreset(preset);
            }}
          />
          <V1Field label={tr("Краска столбов")}>
            <Swatches
              label={tr("Краска столбов")}
              colours={POLE_COLOURS}
              value={pole.colour}
              names={poleName}
              onChange={(colour) => setPole({ colour }, "pole:colour")}
            />
          </V1Field>
          <V1Fine count={pole.colour ? 3 : 2} columns={2} defaultOpen>
            {pole.colour && (
              <Percent
                label={tr("Яркость краски")}
                ariaLabel={tr("Яркость краски столбов")}
                value={pole.shade}
                limits={POLE_LIMITS.shade}
                onChange={(shade) => setPole({ shade }, "pole:shade")}
              />
            )}
            <Percent
              label={tr("Блеск металла")}
              ariaLabel={tr("Блеск металла столбов")}
              value={pole.metal}
              limits={POLE_LIMITS.metal}
              step={10}
              onChange={(metal) => setPole({ metal }, "pole:metal")}
            />
            <Percent
              label={tr("Прозрачность")}
              ariaLabel={tr("Прозрачность столбов")}
              value={100 - pole.opacity}
              limits={[0, 100 - POLE_LIMITS.opacity[0]]}
              onChange={(transparency) =>
                setPole({ opacity: 100 - transparency }, "pole:opacity")
              }
            />
          </V1Fine>
          <p className="fx-hint">
            {pole.opacity < 100
              ? tr(
                  "Прозрачный корпус — прозрачными шейдерами самой игры: столб видно насквозь, а лампа светит и пятно на земле остаётся. У светофоров прозрачна только мачта — сигналы видны, как в игре.",
                )
              : tr("Прозрачность делает столбы стеклянными.")}
          </p>
        </V1Row>
        {/* Строка-вещь (п. 14): «Установить» / «Снять» в шапке (action каркаса), плашка — состояние. Без украшений строка не
            раскрывается — нажатие показывает украшение на столбе в кадре; с ними тело — вид, цвет и размер. */}
        <V1Row
          id="decor"
          title={tr("Украшения на столбах")}
          meta={
            decor.on
              ? tr(kind.label)
              : DECOR_KINDS.map((item) => tr(item.label)).join(" · ")
          }
          thumb={decorGlyph(decor.kind, decor)}
          swatch={decor.on ? decor.colour : null}
          changed={decorInGame !== decor.on}
          onPick={decor.on ? undefined : () => onOpen("decor")}
          action={v1ItemAction({
            installed: decorInGame,
            wanted: decor.on,
            onChange: (on) => {
              setDecor({ on }, null);
              onOpen("decor");
            },
          })}
          menu={decor.on ? { onColor: () => onOpen("decor") } : null}
        >
          {decor.on ? (
            <>
              <V1Gallery
                label={tr("Вид украшения")}
                items={DECOR_KINDS.map((item) => ({
                  id: item.id,
                  label: tr(item.label),
                  title: tr(item.description),
                  image: decorGlyph(item.id, decor),
                }))}
                value={decor.kind}
                onChange={(id) =>
                  /* Лоза с цветами украшения по умолчанию была бы золотой — она приходит зелёной с розовыми бутонами. */
                  setDecor(
                    id === "vine" && decor.colour === DEFAULT_DECOR.colour
                      ? { kind: id, colour: VINE.colour, accent: VINE.accent }
                      : { kind: id },
                    `decor:${id}`,
                  )
                }
              />
              <V1Field label={tr("Цвет украшения")}>
                <Swatches
                  label={tr("Цвет украшения")}
                  colours={DECOR_SWATCHES}
                  value={decor.colour}
                  names={(hex) => hex}
                  withAuto={false}
                  onChange={(colour) =>
                    colour && setDecor({ colour }, "decor:colour")
                  }
                />
              </V1Field>
              <V1Field label={tr("Второй цвет")}>
                <Swatches
                  label={tr("Второй цвет")}
                  colours={DECOR_SWATCHES}
                  value={decor.accent}
                  names={(hex) => hex}
                  withAuto={false}
                  onChange={(accent) =>
                    accent && setDecor({ accent }, "decor:accent")
                  }
                />
              </V1Field>
              {decorCanRainbow(decor) && (
                <SwitchLine
                  label={tr("Радуга огоньков")}
                  checked={decor.rainbow}
                  onChange={(rainbow) => setDecor({ rainbow }, null)}
                />
              )}
              <V1Fine count={4} columns={2} defaultOpen>
                <Percent
                  label={tr("Свечение")}
                  ariaLabel={tr("Свечение украшений")}
                  value={decor.glow}
                  limits={DECOR_LIMITS.glow}
                  step={10}
                  onChange={(glow) => setDecor({ glow }, "decor:glow")}
                />
                <Percent
                  label={tr("Размер")}
                  ariaLabel={tr("Размер украшений")}
                  value={decor.size}
                  limits={DECOR_LIMITS.size}
                  step={10}
                  onChange={(size) => setDecor({ size }, "decor:size")}
                />
                <Slider
                  label={tr(kind.countLabel)}
                  value={decor.turns}
                  min={DECOR_LIMITS.turns[0]}
                  max={DECOR_LIMITS.turns[1]}
                  step={1}
                  format={(value) => String(Math.round(value))}
                  onChange={(turns) => setDecor({ turns }, "decor:turns")}
                />
                <Percent
                  label={tr("Докуда по столбу")}
                  ariaLabel={tr("Докуда украшение поднимается по столбу")}
                  value={decor.height}
                  limits={DECOR_LIMITS.height}
                  onChange={(height) => setDecor({ height }, "decor:height")}
                />
              </V1Fine>
              <p className="fx-hint">
                {tr(
                  "Мачты светофоров — без украшений: тонкая часть мачты у них над консолью сигналов, и украшение ушло бы под лампу, сквозь крепление консоли, а не на уровень глаз.",
                )}
              </p>
            </>
          ) : null}
        </V1Row>
      </V1Group>

      <V1Group title={tr("Виды столбов")}>
        {POLE_KINDS.map((item) => {
          const ownColour = pole.kinds[item.id];
          const mode = kindMode(ownColour);
          const id = `kind-${item.id}`;
          return (
            <V1Row
              key={item.id}
              id={id}
              title={tr(item.label)}
              meta={
                mode === KIND_FOLLOW
                  ? tr("Как у всех столбов")
                  : mode === POLE_STOCK
                    ? tr("Как в игре")
                    : poleName(ownColour)
              }
              thumb={
                mode === KIND_OWN ? (
                  <Chip colour={ownColour} />
                ) : (
                  <Lamp aria-hidden="true" />
                )
              }
              swatch={mode === KIND_OWN ? ownColour : null}
              changed={mode !== KIND_FOLLOW}
              menu={{
                onColor: () => {
                  if (mode !== KIND_OWN) setKind(item.id, KIND_OWN);
                  onOpen(id);
                },
                onReset:
                  mode !== KIND_FOLLOW
                    ? () => setKind(item.id, KIND_FOLLOW)
                    : undefined,
              }}
            >
              <V1Gallery
                label={tr(item.label)}
                own={{
                  label: tr("Свой цвет"),
                  onClick: () => setKind(item.id, KIND_OWN),
                }}
                items={[
                  {
                    id: KIND_FOLLOW,
                    label: tr("Как у всех столбов"),
                    icon: <LinkSimple aria-hidden="true" />,
                  },
                  {
                    id: POLE_STOCK,
                    label: tr("Как в игре"),
                    icon: <GameController aria-hidden="true" />,
                  },
                ]}
                value={mode === KIND_OWN ? null : mode}
                onChange={(next) => setKind(item.id, next)}
              />
              {mode === KIND_OWN && (
                <V1Field label={tr("Свой цвет")}>
                  <Swatches
                    label={tr("Свой цвет")}
                    colours={POLE_COLOURS}
                    value={ownColour}
                    names={poleName}
                    withAuto={false}
                    onChange={(colour) => colour && setKind(item.id, colour)}
                  />
                </V1Field>
              )}
              <p className="fx-hint">{tr(item.description)}</p>
            </V1Row>
          );
        })}
      </V1Group>
    </V1Layers>
  );
}
