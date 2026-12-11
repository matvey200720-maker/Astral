/*
 * Огонь и взрывы, вариант 1 «на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/gear/fire-explosions/V1*.png`).
 *
 * Вместо колонки инструментов («Что красим», «Цвет», «Характер», «Шаблоны», «Вылет», «Вспышка») — список. Сверху «Всё сразу»:
 * готовый вид плитками вместе с «Без эффектов», один оттенок и его сила на все семейства, яркость и плотность у всех — в «Тонкой
 * настройке». Ниже по отдельности: «Вспышка у дула» и «Вылет из ствола» (свои, «⋯ → Удалить» снимает их со всех стволов) и строка на
 * группу семейств игры — огонь, вспышки и свет, взрывы, дым и пар (штатные: «⋯ → Скрыть», у огня это «Убрать огонь совсем»).
 * Раскрытая группа — семейства плитками с настоящим листом игры, оттенок и сила, яркость и плотность — в «Тонкой настройке».
 *
 * Правка та же, что у прежних панелей (`EnvironmentInspector`, `burst/BurstInspector.jsx`, `burst/FlashInspector.jsx`).
 *
 * Альфа 155 (замечания к альфе 154): свет вспышки и семейство показываются и прячутся глазом у заголовка части (`V1Part`, п. 3);
 * своя картинка вылета — плиткой после наборов, новая заменяет прежнюю, корзинка возвращает первый набор (п. 5); выбор стволов у
 * вспышки и вылета — в теле строки и обязателен: «Применить» с настроенной правкой без стволов ничего не ставит, раскрывает первую
 * такую строку, подвозит выбор стволов, ставит в него фокус и один раз мягко подсвечивает красным (п. 13).
 */
import { useEffect, useRef, useState } from "react";
import {
  CloudFog,
  EyeSlash,
  Fire,
  ImageSquare,
  Prohibit,
  ShootingStar,
  Sparkle,
} from "../../ui/icons.jsx";
import {
  ENVIRONMENT_FAMILIES,
  ENVIRONMENT_GROUPS,
  ENVIRONMENT_LIMITS,
  FIRE_REMOVED_FAMILIES,
  MUZZLE_BURST_DIRECTIONS,
  MUZZLE_BURST_LIMITS,
  MUZZLE_BURST_MODES,
  MUZZLE_BURST_SETS,
  MUZZLE_RANGE,
  MUZZLE_SHAPES,
  PTFX_PRESETS,
  defaultImpactLayer,
  defaultMuzzleBurst,
  defaultMuzzleFlash,
  effectsAreOff,
  familyChanged,
  familyIsRemoved,
  findBurstSet,
  findEnvironmentFamily,
  findMuzzleShape,
  fireIsRemoved,
  presetProject,
} from "@modovik/ptfx-studio";
import Button from "../../ui/Button.jsx";
import SegmentedControl from "../../ui/SegmentedControl.jsx";
import Slider from "../../ui/Slider.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Gallery,
  V1Layers,
  V1ResetBar,
  V1Part,
  V1Required,
  V1Row,
} from "../../ui/v1/index.js";
import ColorField from "../../ui/ColorField.jsx";
import {
  ColourRow,
  SheetCanvas,
  TINT_SWATCHES,
} from "./EnvironmentEffects.jsx";
import { ColourField, TRACER_SWATCHES } from "./effects-controls.jsx";
import { impactThumbnail } from "./impact-sim.js";
import { partPresets } from "./EffectsPresetRail.jsx";
import { burstConflicts, burstNeedsUpload } from "./burst/burst-model.js";
import { FLASH_SHAPES_OUTSIDE_PREVIEW } from "./burst/flash-model.js";
import LoadNote from "./burst/LoadNote.jsx";
import WeaponSection from "./burst/WeaponSection.jsx";
import { count, trKey } from "./gun/gun-copy.js";
import { tr, useTr } from "../../../locales/ui.js";
import { useEffectsCopy } from "./effects-lang.js";
import "./fx-v1.css";

const percent = (value) => `${Math.round(value * 100)}%`;
const times = (value) => `×${String(value).replace(".", ",")}`;
const seconds = (value) =>
  tr("{0} с").replace("{0}", String(value).replace(".", ","));
const pieces = (value) => tr("{0} шт.").replace("{0}", String(value));
/* Готовые виды огня и взрывов (их два) — целым проектом, чтобы узнать выбранный и нарисовать плитку его листом. */
const ENVIRONMENT_LOOKS = partPresets(PTFX_PRESETS, "environment").map(
  (preset) => ({ preset, environment: presetProject(preset.id).environment }),
);
const LOOK_KEYS = new Map(
  ENVIRONMENT_LOOKS.map(({ preset, environment }) => [
    JSON.stringify(environment),
    preset.id,
  ]),
);
const familiesOf = (group) =>
  ENVIRONMENT_FAMILIES.filter((item) => item.group === group);
/* Набор вылета «своя картинка» — плитка своей картинки, а не готовый набор. */
const BURST_UPLOAD =
  MUZZLE_BURST_SETS.find((item) => item.source.kind === "upload")?.id ||
  "custom";
const GROUP_ICON = Object.freeze({
  fire: <Fire aria-hidden="true" />,
  light: <ShootingStar aria-hidden="true" />,
  explosion: <Sparkle aria-hidden="true" />,
  smoke: <CloudFog aria-hidden="true" />,
});

/* Лист семейства из игры игрока — тот, по которому семейство узнают на сцене. Нет базы (браузер) — листа нет, плитка со значком. */
function sheetOf(sprites, id) {
  const sprite = sprites?.[id];
  if (!sprite) return null;
  const meta = findEnvironmentFamily(id);
  const sheets = sprite.sheets?.length ? sprite.sheets : [sprite];
  const sheet =
    sheets.find((item) => item.texture === meta?.preview) || sheets[0];
  return sheet?.preview?.png ? sheet : null;
}

/* Плитка вылета: частица набора, нарисованная тем же движком, что и плитки попаданий (значок — значком, шаблон — шаблоном). */
function burstImage(set) {
  const source = set.source;
  if (source.kind === "glyph")
    return impactThumbnail({
      ...defaultImpactLayer("body", "custom"),
      picture: source.glyph,
      tinted: true,
      colour: set.defaults.colour || "#ffffff",
    });
  if (source.kind === "template")
    return impactThumbnail(
      {
        ...defaultImpactLayer("body", "template"),
        template: source.template,
        tinted: false,
        amount: 0.5,
      },
      { zoneId: "body" },
    );
  return null;
}

function useColourReveal(asked) {
  const ref = useRef(null);
  useEffect(() => {
    if (asked) ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [asked]);
  return ref;
}

const honest = () =>
  tr(
    "Эффект видите только вы: он ставится в ваши файлы игры, а у других игроков на сервере остаются обычные вспышки.",
  );

/*
 * Выбор стволов вспышки и вылета — обязательный (слово владельца 10.12, альфа 154, п. 13): строка объявляет его каркасу
 * (`V1Row required`), место — `V1Required`. «Применить» с настроенной правкой без стволов не идёт: каркас раскрывает строку,
 * подвозит выбор, ставит фокус, одна мягкая красная вспышка и подпись «Выберите стволы» (`ui/v1/required.js`).
 */
const WEAPONS_NEEDED = "Выберите стволы";

/* «Вспышка у дула»: форма плитками, цвет и стволы; размер, частицы и свет — в «Тонкой настройке» (те же ручки, что у панели «Вспышка»). */
function FlashBody({ flash, colourAsked, missing }) {
  useTr();
  const colourRef = useColourReveal(colourAsked);
  const { config, weapons, loads, onChange, onToggleWeapons } = flash;
  const ownLight = Boolean(config.lightColour);
  return (
    <>
      <V1Gallery
        label={tr("Форма вспышки")}
        note={count(MUZZLE_SHAPES.length, trKey("форма|формы|форм"))}
        items={MUZZLE_SHAPES.map((item) => ({
          id: item.id || "own",
          label: tr(item.label),
          title: item.id
            ? tr(item.label)
            : tr(
                "«Своя ствола» оставляет вспышку, какая у каждого ствола в игре.",
              ),
          icon: <ShootingStar aria-hidden="true" />,
        }))}
        value={config.shape || "own"}
        onChange={(id) => onChange({ shape: id === "own" ? "" : id })}
      />
      {FLASH_SHAPES_OUTSIDE_PREVIEW.includes(config.shape) && (
        <p className="fx-hint" role="note">
          {tr(
            "Эту форму кадр не показывает — в игре встанет выбранная, а в кадре сейчас автоматная.",
          )}
        </p>
      )}
      <div ref={colourRef} className="fx-v1-colour">
        <ColourField
          label={tr("Цвет")}
          value={config.colour}
          swatches={TRACER_SWATCHES}
          onChange={(colour) => onChange({ colour })}
        />
      </div>
      <V1Required missing={missing} label={tr(WEAPONS_NEEDED)}>
        <WeaponSection
          held={new Set(weapons)}
          onToggle={onToggleWeapons}
          backLabel="Вспышка"
          heldNote="Стволов со своей вспышкой: {count}. У остальных — штатная."
          emptyNote="Ни у одного ствола своей вспышки нет — отметьте, на каких она будет."
        />
      </V1Required>
      <V1Fine count={7}>
        <Slider
          label={tr("Размер вспышки")}
          hint={tr("Множит весь выстрел, и вылет тоже")}
          min={MUZZLE_RANGE.min}
          max={MUZZLE_RANGE.max}
          step={0.05}
          format={times}
          editable
          value={config.size}
          onChange={(size) => onChange({ size })}
        />
        <Slider
          label={tr("Сколько частиц")}
          min={MUZZLE_RANGE.min}
          max={MUZZLE_RANGE.max}
          step={0.05}
          format={times}
          editable
          value={config.count}
          onChange={(next) => onChange({ count: next })}
        />
        <Slider
          label={tr("Скорость частиц")}
          min={MUZZLE_RANGE.min}
          max={MUZZLE_RANGE.max}
          step={0.05}
          format={times}
          editable
          value={config.speed}
          onChange={(speed) => onChange({ speed })}
        />
        <LoadNote loads={loads} />
        {/* Свет вспышки — глаз у заголовка, а не «Освещает всё вокруг / Без света» (п. 3). */}
        <V1Part
          title={tr("Свет вспышки")}
          visible={Boolean(config.light)}
          onVisibleChange={(light) => onChange({ light })}
        >
          <SegmentedControl
            label={tr("Цвет света")}
            size="sm"
            value={ownLight ? "own" : "flash"}
            onChange={(value) =>
              onChange({ lightColour: value === "own" ? config.colour : "" })
            }
            options={[
              { value: "flash", label: tr("Как у вспышки") },
              { value: "own", label: tr("Свой") },
            ]}
          />
          {ownLight && (
            <ColourField
              label={tr("Цвет света")}
              value={config.lightColour}
              swatches={TRACER_SWATCHES}
              onChange={(lightColour) => onChange({ lightColour })}
            />
          )}
          <Slider
            label={tr("Сила света")}
            min={MUZZLE_RANGE.min}
            max={MUZZLE_RANGE.max}
            step={0.05}
            format={times}
            editable
            value={config.lightPower}
            onChange={(lightPower) => onChange({ lightPower })}
          />
          <Slider
            label={tr("Дальность света")}
            min={MUZZLE_RANGE.min}
            max={MUZZLE_RANGE.max}
            step={0.05}
            format={times}
            editable
            value={config.lightRange}
            onChange={(lightRange) => onChange({ lightRange })}
          />
        </V1Part>
        <p className="fx-hint">
          {tr(
            "Размер и свет — поля файла оружия: числа множатся на штатные значения каждого ствола. В кадре виден размер, свет — нет.",
          )}
        </p>
      </V1Fine>
      <p className="fx-hint" role="note">
        {honest()}
      </p>
    </>
  );
}

/* «Вылет из ствола»: что вылетает (первая плитка — загрузить свою картинку), свой цвет и стволы; как и куда, сколько — в «Тонкой настройке». */
function BurstBody({ burst, colourAsked, missing }) {
  useTr();
  const colourRef = useColourReveal(colourAsked);
  const {
    config,
    weapons,
    loads,
    project,
    onChange,
    onToggleWeapons,
    hasPicture,
    picture,
    onPickPicture,
    onDropPicture,
  } = burst;
  const set = findBurstSet(config.set);
  const own = Boolean(config.colour);
  const upload = burstNeedsUpload(config);
  const LIMITS = MUZZLE_BURST_LIMITS;
  return (
    <>
      <V1Gallery
        label={tr("Что вылетает")}
        note={count(
          MUZZLE_BURST_SETS.length - 1,
          trKey("набор|набора|наборов"),
        )}
        /* Загрузка сама ставит набор «своя картинка» (тем же шагом истории); картинка одна на все стволы — новая заменяет прежнюю. */
        upload={{
          label: tr("Своя картинка"),
          title: tr("PNG, JPG или WEBP — она станет частицей"),
          onPick: onPickPicture,
        }}
        items={MUZZLE_BURST_SETS.filter(
          (item) => item.source.kind !== "upload",
        ).map((item) => ({
          id: item.id,
          label: tr(item.label),
          title: tr(item.description),
          image: burstImage(item),
          icon: <Sparkle aria-hidden="true" />,
        }))}
        mine={
          hasPicture && picture
            ? [
                {
                  id: BURST_UPLOAD,
                  label: picture.name,
                  title: tr("PNG, JPG или WEBP — она станет частицей"),
                  image: picture.dataUrl,
                },
              ]
            : []
        }
        /* Корзинка убирает картинку со всех стволов; выбрана — набор встаёт на первый готовый тем же шагом истории
           (`stockId` — своя плитка: второго шага галерея не делает). */
        onRemove={() => onDropPicture?.(config.set === BURST_UPLOAD)}
        stockId={BURST_UPLOAD}
        value={config.set}
        onChange={(id) => onChange({ set: id })}
      />
      {upload && !hasPicture ? (
        <p className="fx-hint is-warning" role="note">
          {tr(
            "Без картинки вылет не встанет: выберите PNG, JPG или WEBP — она станет частицей.",
          )}
        </p>
      ) : null}
      {/* Свой цвет — просто выбор цвета, без выключателя: пока не выбран — цвет набора, «Цвет набора» снимает свой. */}
      <div ref={colourRef} className="fx-v1-colour">
        <ColourField
          label={tr("Свой цвет")}
          value={config.colour || set?.defaults.colour || "#ff5d73"}
          swatches={TRACER_SWATCHES}
          onChange={(colour) => onChange({ colour })}
        />
        {own ? (
          <>
            <SegmentedControl
              label={tr("Режим цвета")}
              size="sm"
              value={config.colourMode}
              onChange={(colourMode) => onChange({ colourMode })}
              options={[
                { value: "one", label: tr("Один") },
                { value: "duo", label: tr("Два") },
                { value: "rainbow", label: tr("Радуга") },
              ]}
            />
            {config.colourMode === "duo" && (
              <ColourField
                label={tr("Второй цвет")}
                value={config.colour2}
                swatches={TRACER_SWATCHES}
                onChange={(colour2) => onChange({ colour2 })}
              />
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onChange({ colour: "" })}
            >
              {tr("Цвет набора")}
            </Button>
          </>
        ) : (
          <p className="fx-hint">{tr("Цвет набора — как задуман в игре.")}</p>
        )}
      </div>
      <V1Required missing={missing} label={tr(WEAPONS_NEEDED)}>
        <WeaponSection
          held={new Set(weapons)}
          onToggle={onToggleWeapons}
          backLabel="Вылет"
          heldNote="Стволов с вылетом: {count}. У остальных — штатная вспышка."
          emptyNote="Ни у одного ствола вылета нет — отметьте, на каких он будет."
        />
      </V1Required>
      <V1Fine count={8}>
        <SegmentedControl
          label={tr("Как вылетает")}
          size="sm"
          value={config.mode}
          onChange={(mode) => onChange({ mode })}
          options={MUZZLE_BURST_MODES.map((item) => ({
            value: item.id,
            label: tr(item.label),
            title: tr(item.description),
          }))}
        />
        <SegmentedControl
          label={tr("Куда")}
          size="sm"
          value={config.direction}
          onChange={(direction) => onChange({ direction })}
          options={MUZZLE_BURST_DIRECTIONS.map((item) => ({
            value: item.id,
            label: tr(item.label),
          }))}
        />
        <p className="fx-hint">
          {tr(
            "«Вверх» уносит частицы к небу при любом наклоне ствола, «Вперёд» — вдоль ствола. Чем больше «Скорость», тем выше они поднимаются.",
          )}
        </p>
        <Slider
          label={tr("Сколько за выстрел")}
          min={LIMITS.count.min}
          max={LIMITS.count.max}
          step={1}
          format={pieces}
          editable
          value={config.count}
          onChange={(next) => onChange({ count: next })}
        />
        <Slider
          label={tr("Размер")}
          min={LIMITS.size.min}
          max={LIMITS.size.max}
          step={0.05}
          format={times}
          editable
          value={config.size}
          onChange={(size) => onChange({ size })}
        />
        <Slider
          label={tr("Скорость")}
          min={LIMITS.speed.min}
          max={LIMITS.speed.max}
          step={0.05}
          format={times}
          editable
          value={config.speed}
          onChange={(speed) => onChange({ speed })}
        />
        <Slider
          label={tr("Сколько живёт")}
          min={LIMITS.life.min}
          max={LIMITS.life.max}
          step={0.1}
          format={seconds}
          editable
          value={config.life}
          onChange={(life) => onChange({ life })}
        />
        <Slider
          label={tr("Разлёт")}
          hint={tr("Узкая струя или широкий веер")}
          min={LIMITS.spread.min}
          max={LIMITS.spread.max}
          step={0.05}
          format={times}
          editable
          value={config.spread}
          onChange={(spread) => onChange({ spread })}
        />
        <LoadNote loads={loads} />
        {config.mode === "with" &&
          burstConflicts(config, weapons, project).length > 0 && (
            <p className="fx-hint is-warning" role="note">
              {tr(
                "У части выбранных стволов вспышка занимает все места правила игры — вылет «вместе» там не встанет, вспышка останется без него: выберите «Вместо вспышки».",
              )}
            </p>
          )}
      </V1Fine>
      <p className="fx-hint" role="note">
        {honest()}
      </p>
    </>
  );
}

/* Группа семейств игры: семейство плитками с его листом; ниже — выбранное семейство частью с глазом (п. 3): оттенок и сила, яркость и
   плотность — в «Тонкой настройке». Глаз прячет семейство, а у убранного целиком огня возвращает весь огонь (как прежняя кнопка). */
function GroupBody({
  group,
  environment,
  family,
  sprites,
  colourAsked,
  onSelectFamily,
  onChange,
  onRemoveFamily,
  onRemoveFire,
}) {
  useTr();
  const copy = useEffectsCopy();
  const colourRef = useColourReveal(colourAsked);
  const list = familiesOf(group.id);
  const current = list.some((item) => item.id === family) ? family : list[0].id;
  const meta = findEnvironmentFamily(current);
  const settings = environment[current];
  const removed = familyIsRemoved(environment, current);
  const fireGone =
    fireIsRemoved(environment) && FIRE_REMOVED_FAMILIES.includes(current);
  return (
    <>
      <V1Gallery
        label={tr("Семейство")}
        note={copy.sheetsInCore(meta?.textures.length)}
        items={list.map((item) => {
          const sheet = sheetOf(sprites, item.id);
          const gone = familyIsRemoved(environment, item.id);
          return {
            id: item.id,
            label: tr(item.label),
            title: gone
              ? `${tr(item.description)} · ${tr("Скрыто")}`
              : tr(item.description),
            badge: gone ? <EyeSlash aria-hidden="true" /> : null,
            image: sheet ? (
              <SheetCanvas sheet={sheet} settings={environment[item.id]} />
            ) : null,
            icon: GROUP_ICON[group.id],
          };
        })}
        value={current}
        onChange={onSelectFamily}
      />
      <V1Part
        title={tr(meta?.label || "")}
        help={meta ? tr(meta.description) : null}
        visible={!removed}
        onVisibleChange={(shown) =>
          fireGone ? onRemoveFire?.(!shown) : onRemoveFamily?.(current, !shown)
        }
      >
        <div ref={colourRef} className="fx-v1-colour">
          <ColourRow
            value={settings.tint}
            onChange={(tint) =>
              /* Выбранный цвет обязан быть видно сразу: при нулевой силе оттенка выбор ничего не менял (как у прежней панели). */
              onChange(current, {
                tint,
                enabled: true,
                ...(settings.tintStrength === 0 ? { tintStrength: 0.6 } : {}),
              })
            }
          />
          <Slider
            label={
              <span
                title={tr("Ноль — родной цвет игры, сто — целиком в выбранный")}
              >
                {tr("Сила оттенка")}
              </span>
            }
            ariaLabel={tr("Сила оттенка")}
            min={ENVIRONMENT_LIMITS.tintStrength.min}
            max={ENVIRONMENT_LIMITS.tintStrength.max}
            step={0.01}
            value={settings.tintStrength}
            format={percent}
            onChange={(tintStrength) =>
              onChange(current, { tintStrength, enabled: true })
            }
          />
        </div>
        <V1Fine count={2}>
          <Slider
            label={tr("Яркость")}
            min={ENVIRONMENT_LIMITS.brightness.min}
            max={ENVIRONMENT_LIMITS.brightness.max}
            step={0.01}
            value={settings.brightness}
            format={percent}
            onChange={(brightness) =>
              onChange(current, { brightness, enabled: true })
            }
          />
          <Slider
            label={
              <span
                title={tr(
                  "У листов без прозрачности — огня и RGB — плотность работает как яркость",
                )}
              >
                {tr("Плотность")}
              </span>
            }
            ariaLabel={tr("Плотность")}
            min={ENVIRONMENT_LIMITS.opacity.min}
            max={ENVIRONMENT_LIMITS.opacity.max}
            step={0.01}
            value={settings.opacity}
            format={percent}
            onChange={(opacity) =>
              onChange(current, { opacity, enabled: true })
            }
          />
        </V1Fine>
      </V1Part>
      {fireGone ? (
        <p className="fx-hint">
          {tr(
            "Огонь убран совсем: листы этого семейства не рисуются. Верните огонь, чтобы настроить цвет и яркость.",
          )}
        </p>
      ) : null}
      {group.id === "fire" ? (
        <p className="fx-hint">
          {tr(
            "Остаются: дым, угольки, искры, свечение, форсаж самолётов и подпалины на земле и стенах. Огонь по-прежнему жжёт и поджигает — убирается только картинка, а не механика.",
          )}
        </p>
      ) : null}
    </>
  );
}

/* «Всё сразу»: готовый вид и «Без эффектов», один оттенок и его сила; яркость и плотность у всех — в «Тонкой настройке». */
function AllEnvironment({
  environment,
  sprites,
  onApplyPreset,
  onRemoveAll,
  onChangeAll,
}) {
  useTr();
  const off = effectsAreOff(environment);
  const picked = off
    ? "off"
    : LOOK_KEYS.get(JSON.stringify(environment)) || null;
  const first = environment[ENVIRONMENT_FAMILIES[0].id];
  const same = (key) => {
    const value = first[key];
    return ENVIRONMENT_FAMILIES.every(
      (item) => environment[item.id][key] === value,
    )
      ? value
      : null;
  };
  const strength = same("tintStrength") ?? first.tintStrength;
  return (
    <>
      <V1Gallery
        label={tr("Готовый вид")}
        note={count(ENVIRONMENT_LOOKS.length, trKey("вид|вида|видов"))}
        items={[
          {
            id: "off",
            label: tr("Без эффектов"),
            icon: <Prohibit aria-hidden="true" />,
            title: tr(
              "Листы всех семейств гаснут: огонь, вспышки и свет, взрывы, дым и пар не рисуются. Цвет и яркость сохранены и вернутся вместе с эффектами. Убирается только картинка — звук, урон и поджоги остаются. Любое семейство можно вернуть отдельно, в его настройках ниже.",
            ),
          },
          ...ENVIRONMENT_LOOKS.map(({ preset, environment: look }) => {
            /* Плитка готового вида — лист первого семейства, которое он правит, с его правкой (тот же лист, что откроется на сцене). */
            const lead = ENVIRONMENT_FAMILIES.find(
              (item) => look[item.id]?.enabled,
            );
            const sheet = lead ? sheetOf(sprites, lead.id) : null;
            return {
              id: preset.id,
              label: tr(preset.label),
              title: tr(preset.description),
              image: sheet ? (
                <SheetCanvas sheet={sheet} settings={look[lead.id]} />
              ) : null,
              icon: <Fire aria-hidden="true" />,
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
      {off ? (
        <div className="fx-v1-off">
          <p className="fx-hint">
            {tr(
              "Листы всех семейств гаснут: огонь, вспышки и свет, взрывы, дым и пар не рисуются. Цвет и яркость сохранены и вернутся вместе с эффектами. Убирается только картинка — звук, урон и поджоги остаются. Любое семейство можно вернуть отдельно, в его настройках ниже.",
            )}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onRemoveAll?.(false)}
          >
            {tr("Включить все эффекты")}
          </Button>
        </div>
      ) : null}
      <ColorRowAll
        value={same("tint") ?? first.tint}
        onChange={(tint) =>
          onChangeAll?.({
            tint,
            enabled: true,
            ...(strength === 0 ? { tintStrength: 0.6 } : {}),
          })
        }
      />
      <Slider
        label={tr("Сила оттенка у всех")}
        min={ENVIRONMENT_LIMITS.tintStrength.min}
        max={ENVIRONMENT_LIMITS.tintStrength.max}
        step={0.01}
        value={strength}
        format={percent}
        onChange={(tintStrength) =>
          onChangeAll?.({ tintStrength, enabled: true })
        }
      />
      <V1Fine count={2}>
        <Slider
          label={tr("Яркость у всех")}
          min={ENVIRONMENT_LIMITS.brightness.min}
          max={ENVIRONMENT_LIMITS.brightness.max}
          step={0.01}
          value={same("brightness") ?? first.brightness}
          format={percent}
          onChange={(brightness) =>
            onChangeAll?.({ brightness, enabled: true })
          }
        />
        <Slider
          label={tr("Плотность у всех")}
          min={ENVIRONMENT_LIMITS.opacity.min}
          max={ENVIRONMENT_LIMITS.opacity.max}
          step={0.01}
          value={same("opacity") ?? first.opacity}
          format={percent}
          onChange={(opacity) => onChangeAll?.({ opacity, enabled: true })}
        />
      </V1Fine>
    </>
  );
}

/* «Один оттенок на всё» — тот же выбор цвета, что у семейства, своей подписью. */
function ColorRowAll({ value, onChange }) {
  useTr();
  return (
    <div className="fx-v1-colour">
      <ColorField
        label={tr("Один оттенок на всё")}
        value={value}
        swatches={TINT_SWATCHES}
        onChange={onChange}
      />
    </div>
  );
}

const CLOSED_ROW = <></>;
const ROW = Object.freeze({ flash: "flash", burst: "burst" });
const groupRow = (id) => `group:${id}`;
const NOTHING_MISSING = Object.freeze([]);
/* Куда встаёт фокус в выборе стволов: поиск ствола, иначе первая живая кнопка (страница группы). */

/**
 * Список огня и взрывов V1. `shot` / `onShot("flash" | "burst" | "")` — какая строка выстрела раскрыта: кадр «Вспышки выстрелов»
 * играет её (как прежние инструменты «Вспышка» и «Вылет»). `burst`, `flash` — то же, что получали `BurstInspector` и `FlashInspector`,
 * плюс `onRemove` (снять со всех стволов и забыть черновик), у вылета — `picture` и `onDropPicture(reset)`.
 * `missing` — строки выстрела, настроенные без стволов (п. 13): их объявляет каркасу сама строка (`required`).
 */
export default function EnvironmentInspectorV1({
  environment,
  family,
  sprites = null,
  onSelectFamily,
  onChange,
  onChangeAll,
  onResetFamilies,
  onRemoveFamilies,
  onRemoveFamily,
  onRemoveFire,
  onRemoveAll,
  onApplyPreset,
  onShot,
  missing = NOTHING_MISSING,
  burst,
  flash,
  onResetAll,
}) {
  useTr();
  const [open, setOpenState] = useState(null);
  const [colourFor, setColourFor] = useState(null);

  const openRow = (id) => {
    setOpenState(id);
    onShot?.(id === ROW.flash || id === ROW.burst ? id : "");
    if (id && id.startsWith("group:")) {
      const list = familiesOf(id.slice(6));
      if (!list.some((item) => item.id === family))
        onSelectFamily?.(list[0].id);
    }
  };
  const onOpenChange = (id) => {
    setColourFor(null);
    openRow(id);
  };
  const colourMenu = (id) => () => {
    openRow(id);
    setColourFor(id);
  };

  const needOf = (id) => ({
    missing: missing.includes(id),
    label: tr(WEAPONS_NEEDED),
  });
  const flashNeed = needOf(ROW.flash);
  const burstNeed = needOf(ROW.burst);

  const flashShape = findMuzzleShape(flash.config.shape);
  const burstSet = findBurstSet(burst.config.set);
  const weaponsWord = (list) =>
    list.length
      ? count(list.length, trKey("ствол|ствола|стволов"))
      : tr("стволы не выбраны");
  const { weapon: _flashWeapon, ...flashDefaults } = defaultMuzzleFlash("");
  const changedCount =
    ENVIRONMENT_FAMILIES.filter((item) => familyChanged(environment[item.id]))
      .length +
    (flash.weapons.length ? 1 : 0) +
    (burst.weapons.length ? 1 : 0);

  return (
    <V1Layers
      title={tr("Огонь, вспышки, взрывы, дым")}
      count={count(changedCount, trKey("правка|правки|правок"))}
      open={open}
      onOpenChange={onOpenChange}
      footer={<V1ResetBar changed={changedCount} onResetAll={onResetAll} />}
    >
      <V1AllAtOnce
        summary={tr(
          "Готовый вид, один оттенок, яркость и плотность на все семейства",
        )}
        applied={
          effectsAreOff(environment) ||
          LOOK_KEYS.has(JSON.stringify(environment))
        }
      >
        <AllEnvironment
          environment={environment}
          sprites={sprites}
          onApplyPreset={onApplyPreset}
          onRemoveAll={onRemoveAll}
          onChangeAll={onChangeAll}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Row
        id={ROW.flash}
        title={tr("Вспышка у дула")}
        meta={[tr(flashShape.label), weaponsWord(flash.weapons)].join(" · ")}
        thumb={<ShootingStar aria-hidden="true" />}
        swatch={flash.config.colour}
        changed={flash.weapons.length > 0 || flashNeed.missing}
        required={flashNeed}
        menu={{
          onColor: colourMenu(ROW.flash),
          onReset: () => flash.onChange(flashDefaults),
          onRemove:
            flash.weapons.length || flashNeed.missing ? flash.onRemove : null,
        }}
      >
        {open === ROW.flash ? (
          <FlashBody
            flash={flash}
            colourAsked={colourFor === ROW.flash}
            missing={flashNeed.missing}
          />
        ) : (
          CLOSED_ROW
        )}
      </V1Row>
      <V1Row
        id={ROW.burst}
        title={tr("Вылет из ствола")}
        meta={[
          tr(burstSet?.label || "Пузыри"),
          tr(
            MUZZLE_BURST_MODES.find((item) => item.id === burst.config.mode)
              ?.label || "",
          ),
          weaponsWord(burst.weapons),
        ]
          .filter(Boolean)
          .join(" · ")}
        thumb={
          (burstSet && burstImage(burstSet)) || (
            <ImageSquare aria-hidden="true" />
          )
        }
        swatch={burst.config.colour || null}
        changed={burst.weapons.length > 0 || burstNeed.missing}
        required={burstNeed}
        menu={{
          onColor: colourMenu(ROW.burst),
          onReset: () => {
            const { weapon: _weapon, ...defaults } = defaultMuzzleBurst(
              "",
              burst.config.set,
            );
            burst.onChange(defaults);
          },
          onRemove:
            burst.weapons.length || burstNeed.missing ? burst.onRemove : null,
        }}
      >
        {open === ROW.burst ? (
          <BurstBody
            burst={burst}
            colourAsked={colourFor === ROW.burst}
            missing={burstNeed.missing}
          />
        ) : (
          CLOSED_ROW
        )}
      </V1Row>
      {ENVIRONMENT_GROUPS.map((group) => {
        const id = groupRow(group.id);
        const list = familiesOf(group.id);
        const ids = list.map((item) => item.id);
        const current = ids.includes(family) ? family : ids[0];
        const currentLabel = tr(findEnvironmentFamily(current)?.label || "");
        /* «Скрыть» у огня — «Убрать огонь совсем» (пламя, хвосты, свеча и огненные шары взрывов; угольки и форсаж остаются), у остальных групп — все её семейства. */
        const fire = group.id === "fire";
        const hidden = fire
          ? fireIsRemoved(environment)
          : ids.every((item) => familyIsRemoved(environment, item));
        const changed = list.filter((item) =>
          familyChanged(environment[item.id]),
        );
        const lead = sheetOf(sprites, current);
        const currentRemoved = familyIsRemoved(environment, current);
        return (
          <V1Row
            key={id}
            id={id}
            title={tr(group.label)}
            meta={
              changed.length
                ? changed.map((item) => tr(item.label)).join(" · ")
                : tr("как в игре")
            }
            thumb={
              lead ? (
                <SheetCanvas sheet={lead} settings={environment[current]} />
              ) : (
                GROUP_ICON[group.id]
              )
            }
            changed={changed.length > 0}
            state={hidden ? "hidden" : null}
            menu={{
              onColor: colourMenu(id),
              onReset: changed.length ? () => onResetFamilies?.(ids) : null,
              extra: [
                {
                  value: "family",
                  label: (currentRemoved
                    ? tr("Вернуть «{0}»")
                    : tr("Скрыть только «{0}»")
                  ).replace("{0}", currentLabel),
                  icon: GROUP_ICON[group.id],
                  onSelect: () => onRemoveFamily?.(current, !currentRemoved),
                },
              ],
              stock: true,
              hidden,
              onHide: () =>
                fire ? onRemoveFire?.(true) : onRemoveFamilies?.(ids, true),
              onShow: () =>
                fire ? onRemoveFire?.(false) : onRemoveFamilies?.(ids, false),
            }}
          >
            {open === id ? (
              <GroupBody
                group={group}
                environment={environment}
                family={family}
                sprites={sprites}
                colourAsked={colourFor === id}
                onSelectFamily={onSelectFamily}
                onChange={onChange}
                onRemoveFamily={onRemoveFamily}
                onRemoveFire={onRemoveFire}
              />
            ) : (
              CLOSED_ROW
            )}
          </V1Row>
        );
      })}
    </V1Layers>
  );
}
