/*
 * Эффекты попадания на экране, вариант 1 «на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/gear/screen-hits/V1*.png`).
 *
 * Вместо пяти инструментов — список: «Всё сразу» (готовые виды следа плитками и «+ Своя картинка», «Вернуть как в игре»), ниже две
 * строки. «След на экране» — картинка следа галереей (первая — «+ Своя картинка»; загруженная — плиткой с именем сразу за каплей
 * игры, корзинка в углу убирает её без вопроса, выбрана была — встаёт капля игры), свой цвет, а количество, непрозрачность, размер
 * и разброс — в «Тонкой настройке»; «⋯» — «Вернуть как было» (вид игры). Убрать след совсем — глаз строки (слово владельца 10.12,
 * альфа 155): штатная вещь игры (`menu.stock`), глаз ставит каркас; плашки и слова «скрыт» в строке нет. «Время следа» — появление,
 * длительность и затухание. Выключателей нет: свой цвет включается выбором цвета, «Цвет как в игре» — кнопкой.
 */
import { useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  Clock,
  Drop,
} from "../../../components/ui/icons.jsx";
import {
  SCREEN_HITS_LIMITS,
  SCREEN_HITS_PRESETS,
  SCREEN_HITS_SHAPES,
  SCREEN_HITS_SHAPE_LABELS,
  matchingScreenHitsPreset,
  screenHitsCounted,
  screenHitsIsVanilla,
} from "@modovik/kill-effects/screen-hits.js";
import Button from "../../../components/ui/Button.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Field,
  V1Gallery,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import ColourEffectField from "../colour-effects/ColourEffectField.jsx";
import {
  COLOUR_MODES,
  PresetArt,
  SHAPE_NOTES,
  SWATCHES,
  ShapeArt,
  percentText,
  secondsText,
} from "./ScreenHitsInspector.jsx";
import { SCREEN_HIT_PICTURE_TYPES } from "./screen-hit-pictures.js";
import { tr, useTr } from "../../../locales/ui.js";
import "./screen-hits-v1.css";

/* Вид игры, разложенный на две строки: «Вернуть как было» у каждой возвращает только своё. */
const VANILLA = SCREEN_HITS_PRESETS.find(
  (preset) => preset.id === "vanilla",
).values;
const LOOK_KEYS = ["shape", "tint", "opacity", "size", "spread"];
const TIME_KEYS = ["appear", "hold", "fade"];
const pickValues = (keys) =>
  Object.fromEntries(keys.map((key) => [key, VANILLA[key]]));
const differs = (project, keys) =>
  keys.some((key) => project[key] !== VANILLA[key]);
/** Правок у следа: убран глазом, вид, время — по строке; «Вернуть всё» — вид игры целиком (`onStandard`). */
export const screenHitsEdits = (project) =>
  screenHitsIsVanilla(project)
    ? 0
    : Math.max(
        1,
        (project.off === true ? 1 : 0) +
          (differs(project, LOOK_KEYS) ? 1 : 0) +
          (differs(project, TIME_KEYS) ? 1 : 0),
      );
/* Секунды на языке окна: «0,4 с» → «0,4 s». */
const seconds = (ms) => secondsText(ms).replace(/ с$/, tr(" с"));

/**
 * `project` — проект следа; `presetProject` — от него рисуются плитки готовых видов; `onChange(values, label)` — правка одним шагом
 * истории; `onPreset(preset)`, `onStandard()` — готовый вид и «как в игре»; `onPicture(file)` — своя картинка.
 */
export default function ScreenHitsInspectorV1({
  project,
  presetProject = project,
  drop,
  picture,
  pictureBusy,
  pictureError,
  onPicture,
  onDropPicture = null,
  onChange,
  onPreset,
  onStandard,
  onResetAll = onStandard,
}) {
  useTr();
  const [open, setOpen] = useState("look");
  const fileRef = useRef(null);
  const pickFile = () => fileRef.current?.click();
  const off = project.off === true;
  /* Своя картинка — не среди масок, а своей плиткой (`mine`) с корзинкой: у места она одна. */
  const shapes = SCREEN_HITS_SHAPES.filter((shape) => shape !== "own");
  const ownPicture = project.own.asset
    ? {
        id: "own",
        label: project.own.name || tr("Своя картинка"),
        title: tr(SHAPE_NOTES.own),
        image: (
          <ShapeArt
            project={project}
            shape="own"
            drop={drop}
            picture={picture}
          />
        ),
      }
    : null;
  const shapeLabel = tr(SCREEN_HITS_SHAPE_LABELS[project.shape]);
  const counted = screenHitsCounted(project.shape);
  const lookMeta = [
    shapeLabel,
    project.tint
      ? project.look.mode === "gradient"
        ? tr("Градиент")
        : tr("Один цвет")
      : tr("Цвет как в игре"),
    percentText(project.opacity),
  ].join(" · ");
  const timeMeta = [
    `${tr("Появление")} ${seconds(project.appear)}`,
    `${tr("Длительность")} ${seconds(project.hold)}`,
    `${tr("Затухание")} ${seconds(project.fade)}`,
  ].join(" · ");
  const preset = matchingScreenHitsPreset(project);
  return (
    <>
      <input
        ref={fileRef}
        className="lamp-picture-input"
        type="file"
        hidden
        accept={SCREEN_HIT_PICTURE_TYPES.join(",")}
        aria-label={tr("Своя картинка следа")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPicture?.(file);
        }}
      />
      <V1Layers
        title={tr("След на экране")}
        count={tr("встаёт со стороны выстрела")}
        open={open}
        onOpenChange={setOpen}
        footer={
          <V1ResetBar
            changed={screenHitsEdits(project)}
            onResetAll={onResetAll}
          />
        }
      >
        <V1AllAtOnce
          summary={tr(
            "Готовый вид следа: картинка, цвет, прозрачность и время разом",
          )}
          applied={Boolean(preset) && preset !== "vanilla"}
        >
          <V1Gallery
            label={tr("Готовые виды")}
            note={String(SCREEN_HITS_PRESETS.length)}
            own={{
              label: tr("Своя картинка"),
              title: tr("PNG, JPG или WebP"),
              disabled: pictureBusy,
              onClick: pickFile,
            }}
            items={SCREEN_HITS_PRESETS.map((item) => ({
              id: item.id,
              label: tr(item.label),
              title: tr(item.description),
              image: (
                <PresetArt
                  project={presetProject}
                  presetId={item.id}
                  drop={drop}
                  picture={picture}
                />
              ),
            }))}
            value={preset || null}
            onChange={(id) =>
              onPreset(SCREEN_HITS_PRESETS.find((item) => item.id === id))
            }
          />
          <Button
            variant="ghost"
            size="sm"
            icon={<ArrowCounterClockwise aria-hidden="true" />}
            disabled={screenHitsIsVanilla(project)}
            onClick={onStandard}
          >
            {screenHitsIsVanilla(project)
              ? tr("Уже как в игре")
              : tr("Вернуть как в игре")}
          </Button>
        </V1AllAtOnce>
        <V1Divider />
        <V1Row
          id="look"
          title={tr("След на экране")}
          meta={lookMeta}
          thumb={<Drop aria-hidden="true" />}
          changed={differs(project, LOOK_KEYS)}
          menu={{
            onReset: differs(project, LOOK_KEYS)
              ? () =>
                  onChange(
                    { ...pickValues(LOOK_KEYS), off: false },
                    tr("Вернуть как было"),
                  )
              : null,
            stock: true,
            hidden: off,
            onHide: () => onChange({ off: true }, null),
            onShow: () => onChange({ off: false }, null),
          }}
        >
          {off ? (
            <p className="fx-hint">
              {tr(
                "Следа на экране нет — его вернёт глаз в строке. Тогда настроите картинку, цвет и время.",
              )}
            </p>
          ) : (
            <>
              <V1Gallery
                label={tr("Картинка следа")}
                note={tr("капля Rockstar и 6 масок")}
                own={{
                  label: tr("Своя картинка"),
                  title: pictureError || tr("PNG, JPG или WebP"),
                  disabled: pictureBusy,
                  onClick: pickFile,
                }}
                items={shapes.map((shape) => ({
                  id: shape,
                  label: tr(SCREEN_HITS_SHAPE_LABELS[shape]),
                  title: tr(SHAPE_NOTES[shape]),
                  image: (
                    <ShapeArt
                      project={project}
                      shape={shape}
                      drop={drop}
                      picture={picture}
                    />
                  ),
                }))}
                mine={ownPicture}
                stockId="game"
                onRemove={onDropPicture ? () => onDropPicture() : undefined}
                value={project.shape}
                onChange={(shape) =>
                  onChange(
                    { shape },
                    `Картинка: ${SCREEN_HITS_SHAPE_LABELS[shape]}`,
                  )
                }
              />
              {pictureError ? (
                <p className="fx-hint" role="alert">
                  {pictureError}
                </p>
              ) : null}
              <ColourEffectField
                label={tr("Свой цвет")}
                value={project.look}
                modes={COLOUR_MODES}
                directions={false}
                swatches={SWATCHES}
                colourLabels={() => ({
                  first: tr("Внизу экрана"),
                  second: tr("Вверху экрана"),
                })}
                hints={{
                  gradient: tr(
                    "У игры у следа два цвета: для низа экрана и для верха — след между ними берёт смесь.",
                  ),
                }}
                onChange={(look, step) => onChange({ look, tint: true }, step)}
              />
              {project.tint ? (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<ArrowCounterClockwise aria-hidden="true" />}
                  onClick={() =>
                    onChange({ tint: false }, tr("Цвет как в игре"))
                  }
                >
                  {tr("Цвет как в игре")}
                </Button>
              ) : null}
              <V1Fine
                count={
                  (counted ? 1 : 0) + (project.shape === "own" ? 1 : 0) + 3
                }
              >
                {counted ? (
                  <V1Field
                    label={tr("Количество")}
                    value={String(project.count)}
                  >
                    <Slider
                      label={tr("Количество")}
                      value={project.count}
                      min={SCREEN_HITS_LIMITS.count[0]}
                      max={SCREEN_HITS_LIMITS.count[1]}
                      step={1}
                      format={(value) => String(value)}
                      editable
                      onChange={(value) =>
                        onChange({ count: value }, "Количество")
                      }
                    />
                  </V1Field>
                ) : null}
                {project.shape === "own" ? (
                  <SegmentedControl
                    label={tr("Видно тёмное, а не светлое")}
                    size="sm"
                    value={project.own.invert ? "dark" : "light"}
                    onChange={(value) =>
                      onChange(
                        { own: { ...project.own, invert: value === "dark" } },
                        value === "dark"
                          ? tr("Своя картинка: тёмное")
                          : tr("Своя картинка: светлое"),
                      )
                    }
                    options={[
                      { value: "light", label: tr("Светлое") },
                      { value: "dark", label: tr("Тёмное") },
                    ]}
                  />
                ) : null}
                <Slider
                  label={tr("Непрозрачность")}
                  value={project.opacity}
                  min={SCREEN_HITS_LIMITS.opacity[0]}
                  max={SCREEN_HITS_LIMITS.opacity[1]}
                  step={1}
                  format={percentText}
                  editable
                  onChange={(opacity) =>
                    onChange({ opacity }, "Непрозрачность")
                  }
                />
                <Slider
                  label={tr("Размер")}
                  value={project.size}
                  min={SCREEN_HITS_LIMITS.size[0]}
                  max={SCREEN_HITS_LIMITS.size[1]}
                  step={5}
                  format={percentText}
                  editable
                  onChange={(size) => onChange({ size }, "Размер")}
                />
                <Slider
                  label={tr("Разброс по экрану")}
                  value={project.spread}
                  min={SCREEN_HITS_LIMITS.spread[0]}
                  max={SCREEN_HITS_LIMITS.spread[1]}
                  step={5}
                  format={percentText}
                  editable
                  onChange={(spread) =>
                    onChange({ spread }, "Разброс по экрану")
                  }
                />
              </V1Fine>
            </>
          )}
        </V1Row>
        <V1Row
          id="time"
          title={tr("Время следа")}
          meta={timeMeta}
          thumb={<Clock aria-hidden="true" />}
          changed={differs(project, TIME_KEYS)}
          state={off ? "hidden" : null}
          menu={{
            onReset: differs(project, TIME_KEYS)
              ? () => onChange(pickValues(TIME_KEYS), tr("Вернуть как было"))
              : null,
          }}
        >
          <Slider
            label={tr("Появление")}
            value={project.appear}
            min={SCREEN_HITS_LIMITS.appear[0]}
            max={SCREEN_HITS_LIMITS.appear[1]}
            step={5}
            format={seconds}
            editable
            onChange={(appear) => onChange({ appear }, "Появление")}
          />
          <Slider
            label={tr("Длительность")}
            value={project.hold}
            min={SCREEN_HITS_LIMITS.hold[0]}
            max={SCREEN_HITS_LIMITS.hold[1]}
            step={10}
            format={seconds}
            editable
            onChange={(hold) => onChange({ hold }, "Длительность")}
          />
          <Slider
            label={tr("Затухание")}
            value={project.fade}
            min={SCREEN_HITS_LIMITS.fade[0]}
            max={SCREEN_HITS_LIMITS.fade[1]}
            step={10}
            format={seconds}
            editable
            onChange={(fade) => onChange({ fade }, "Затухание")}
          />
        </V1Row>
      </V1Layers>
    </>
  );
}
