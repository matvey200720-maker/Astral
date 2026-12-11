/*
 * Летающее лого в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/floatlogo/V1*.png`). Прежняя панель (`FloatLogoInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `FloatLogoStudio`.
 *
 * Слои: «Всё сразу» (готовый облик плитками — бывшие «Шаблоны», один цвет на лого и надпись, свечение), «Лого» (картинка
 * галереей с «+ Своя картинка» первой и «Без лого», студия, цвет, тонкая настройка — размер, высота, толщина, свечение,
 * прозрачность, дальность), «Надпись» (пока лого — надпись; «⋯ → Удалить» возвращает картинку) и «Как движется» (движение
 * плитками, скорость). Строка раскрывается вниз на месте; выключателей нет. Лого в кадре одно — выделения нет
 * (`selection="none"` у каркаса).
 */

import {
  EMBLEM_TEXT_LIMIT,
  normalizeEmblemText,
} from "@modovik/climb-contract/recolor/emblems";
import {
  FLOAT_LOGO_LIMITS,
  FLOAT_LOGO_MOTIONS,
  FLOAT_LOGO_MOTION_LABELS,
  FLOAT_LOGO_PRESETS,
  createFloatLogoProject,
  matchingFloatLogoPreset,
} from "@modovik/climb-contract/recolor/float-logo";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import TextField from "../../../components/ui/TextField.jsx";
import {
  ArrowsClockwise,
  ArrowsDownUp,
  ArrowsOut,
  Ghost,
  ImageSquare,
  Lightbulb,
  Pause,
  Plus,
  Prohibit,
  Rainbow,
  Sparkle,
  TextT,
  Wind,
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
import {
  AssetPicture,
  useFilePick,
} from "../building-editor/building-v1-bits.jsx";
import ColourEffectField from "../colour-effects/ColourEffectField.jsx";
import { FontControls } from "../emblem/EmblemSection.jsx";
import OutlineControl from "../emblem/OutlineControl.jsx";
import {
  HANGAR_EMBLEM_ACCEPT,
  convertedImageText,
  saveHangarEmblem,
} from "../hangar-editor/hangar-emblem.js";
import StudioPictureButton from "../texture-studio/StudioPictureButton.jsx";
import { useStudioLive } from "../texture-studio/StudioLive.jsx";
import { floatLogoStudioSurface } from "./float-logo-studio.js";
import {
  FLOAT_LOGO_SWATCHES,
  distanceText,
  distanceWarning,
  glowText,
  metresText,
  percentText,
  speedText,
} from "./float-logo-text.js";
import { trFill } from "../../../locales/tr-fill.js";
import { tr, useTr } from "../../../locales/ui.js";

const DEFAULT = createFloatLogoProject();
/* Облик фигуры — то, что «⋯ → Вернуть как было» у строки «Лого» снимает вместе с картинкой. */
const LOOK_KEYS = Object.freeze([
  "size",
  "height",
  "depth",
  "glow",
  "opacity",
  "drawDistance",
  "ownColour",
  "look",
]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lookChanged = (project) =>
  LOOK_KEYS.some((key) => !same(project[key], DEFAULT[key]));
const motionChanged = (project) =>
  project.motion !== DEFAULT.motion || project.speed !== DEFAULT.speed;

const IMAGE_HELP =
  "PNG с прозрачным фоном — по контуру картинки встанет объёмная фигура. Картинка остаётся на этом компьютере: в код для друга она не едет.";

const MOTION_ICONS = Object.freeze({
  spin: ArrowsClockwise,
  sway: Wind,
  levitate: ArrowsDownUp,
  none: Pause,
});
const PRESET_ICONS = Object.freeze({
  mod: Sparkle,
  spin: ArrowsClockwise,
  levitate: ArrowsDownUp,
  giant: ArrowsOut,
  neon: Lightbulb,
  rainbow: Rainbow,
  ghost: Ghost,
});
const icon = (Icon) => (Icon ? <Icon aria-hidden="true" /> : null);

/* Ползунки лого — те же поля, шаги и записи истории, что у прежней панели. */
const DIALS = Object.freeze({
  speed: {
    label: "Скорость",
    step: 0.05,
    format: speedText,
    journal: "Скорость движения",
  },
  size: {
    label: "Размер",
    step: 0.5,
    format: metresText,
    journal: "Размер лого",
  },
  height: {
    label: "Высота над землёй",
    step: 0.5,
    format: metresText,
    journal: "Высота лого",
  },
  depth: {
    label: "Толщина",
    step: 1,
    format: (value) => `${Math.round(value)} ${tr("см")}`,
    journal: "Толщина лого",
  },
  glow: {
    label: "Свечение",
    step: 0.1,
    format: glowText,
    journal: "Свечение лого",
  },
  drawDistance: {
    label: "Видно с расстояния",
    step: 50,
    format: distanceText,
    journal: "Дальность лого",
  },
});

function Dial({ name, project, onPatch }) {
  const spec = DIALS[name];
  const [min, max] = FLOAT_LOGO_LIMITS[name];
  const hint =
    name === "drawDistance"
      ? distanceWarning(project.size, project.drawDistance) || undefined
      : name === "glow"
        ? trFill("Как в игре: {0}", glowText(3.33))
        : undefined;
  return (
    <Slider
      label={tr(spec.label)}
      value={project[name]}
      min={min}
      max={max}
      step={spec.step}
      format={spec.format}
      hint={hint}
      onChange={(value) => onPatch({ [name]: value }, spec.journal)}
    />
  );
}

/* «Прозрачность» — как у прежней панели: ползунок показывает прозрачность, в работе — непрозрачность. */
function OpacityDial({ project, onPatch }) {
  return (
    <Slider
      label={tr("Прозрачность")}
      value={100 - project.opacity}
      min={0}
      max={100 - FLOAT_LOGO_LIMITS.opacity[0]}
      step={1}
      format={percentText}
      onChange={(value) =>
        onPatch({ opacity: 100 - value }, "Прозрачность лого")
      }
    />
  );
}

/* Цвет поверх фигуры: образцы; «Как на картинке» — свой цвет снят. Радуга одним цветом не красится — образец ставит ровный цвет. */
function colourPatch(project, colour, withText = false) {
  if (!colour) return { ownColour: false };
  const look = {
    ...project.look,
    mode:
      project.look.mode === "rainbow" || withText ? "solid" : project.look.mode,
    colour,
  };
  return withText
    ? {
        ownColour: true,
        look,
        text: normalizeEmblemText({ ...project.text, colour }),
      }
    : { ownColour: true, look };
}

/** Тело строки «Лого»: картинка, студия, цвет, тонкая настройка. */
function LogoBody({ project, onPatch, onStandard, onNotice }) {
  useTr();
  const live = useStudioLive();
  const setImage = (image) =>
    onPatch({ mode: "image", image }, "Лого: картинка");
  const file = useFilePick(
    HANGAR_EMBLEM_ACCEPT,
    async (picked) => {
      try {
        const { converted, ...saved } = await saveHangarEmblem(picked);
        setImage(saved);
        if (converted) onNotice?.(convertedImageText(converted), "info");
      } catch (error) {
        onNotice?.(String(error?.message || error), "error");
      }
    },
    tr("Картинка лого"),
  );
  const items = [
    {
      id: "none",
      label: tr("Без лого"),
      title: tr("Убрать лого: над городом станет пусто"),
      icon: <Prohibit aria-hidden="true" />,
    },
    ...(project.image
      ? [
          {
            id: "image",
            label: project.image.name || tr("Своя картинка"),
            image: <AssetPicture asset={project.image.asset} />,
          },
        ]
      : []),
  ];
  return (
    <>
      {file.node}
      <V1Gallery
        label={tr("Картинка")}
        own={{
          label: tr("Своя картинка"),
          title: tr(IMAGE_HELP),
          onClick: file.open,
          disabled: file.busy,
        }}
        items={items}
        value={project.mode === "text" ? null : project.mode}
        onChange={(id) =>
          id === "none"
            ? onStandard()
            : onPatch({ mode: "image" }, "Лого: картинка")
        }
      />
      <V1Field label={tr("Студия")}>
        <StudioPictureButton
          caption={tr("Кисть, слои, текст")}
          getSurface={() => floatLogoStudioSurface({ live })}
          image={project.image}
          label={tr("Нарисовать в студии")}
          onImage={setImage}
          onNotice={onNotice}
          slug="float-logo"
        />
      </V1Field>
      <V1Field label={tr("Цвет")}>
        <ColorSwatches
          label={tr("Цвет лого")}
          colours={FLOAT_LOGO_SWATCHES}
          auto="Как на картинке"
          value={project.ownColour ? project.look.colour : null}
          onChange={(colour) =>
            onPatch(
              colourPatch(project, colour),
              colour ? tr("Свой цвет лого") : tr("Цвет как на картинке"),
            )
          }
        />
      </V1Field>
      <V1Fine count={project.ownColour ? 7 : 6} columns={2} defaultOpen>
        <Dial name="size" project={project} onPatch={onPatch} />
        <Dial name="height" project={project} onPatch={onPatch} />
        <Dial name="depth" project={project} onPatch={onPatch} />
        <Dial name="glow" project={project} onPatch={onPatch} />
        <OpacityDial project={project} onPatch={onPatch} />
        <Dial name="drawDistance" project={project} onPatch={onPatch} />
        {project.ownColour ? (
          <V1Field wide>
            <ColourEffectField
              label={tr("Цвет лого")}
              value={project.look}
              swatches={FLOAT_LOGO_SWATCHES}
              directionLabels={{
                along: tr("Слева направо"),
                across: tr("Слева направо"),
                height: tr("Сверху вниз"),
              }}
              onChange={(look, step) => onPatch({ look }, step)}
            />
          </V1Field>
        ) : null}
      </V1Fine>
    </>
  );
}

/** Тело строки «Надпись»: слова, шрифт, цвет и обводка — общая система надписей. */
function TextBody({ project, onPatch, onNotice }) {
  useTr();
  const text = project.text;
  const edit = {
    patchText: (values, label) =>
      onPatch(
        { mode: "text", text: normalizeEmblemText({ ...text, ...values }) },
        label,
      ),
  };
  return (
    <>
      <TextField
        label={tr("Надпись")}
        value={text.value}
        maxLength={EMBLEM_TEXT_LIMIT}
        onChange={(value) => edit.patchText({ value }, "Лого: слова")}
      />
      <FontControls text={text} edit={edit} onNotice={onNotice} />
      <V1Field label={tr("Цвет надписи")}>
        <ColorSwatches
          label={tr("Цвет надписи")}
          colours={FLOAT_LOGO_SWATCHES}
          value={text.colour}
          onChange={(colour) =>
            colour && edit.patchText({ colour }, "Лого: цвет надписи")
          }
        />
      </V1Field>
      <OutlineControl
        value={text.outline}
        onChange={(outline) => edit.patchText({ outline }, "Лого: обводка")}
      />
    </>
  );
}

/**
 * Панель слоёв летающего лого V1.
 * - `project` — нормализованная работа; `presetProject` — работа, переставшая меняться (плитки готового облика).
 * - `onPatch(values, шаг)`, `onPreset(preset)`, `onStandard()` — те же правки, что у прежней панели; `onReset()` — «Вернуть всё».
 * - `open` / `onOpen(id | null)` — открытая строка (её держит студия: щелчок по лого в кадре раскрывает строку лого).
 */
export default function FloatLogoLayersV1({
  project,
  presetProject = project,
  open,
  onOpen,
  onPatch,
  onPreset,
  onStandard,
  onReset,
  onNotice,
}) {
  useTr();
  const mode = project.mode;
  const preset = matchingFloatLogoPreset(presetProject);
  const logoChanged = mode === "image" || lookChanged(project);
  const textOn = mode === "text";
  const moved = motionChanged(project);
  const changed = [logoChanged, textOn, moved].filter(Boolean).length;

  const resetLogo = () =>
    onPatch(
      {
        ...Object.fromEntries(LOOK_KEYS.map((key) => [key, DEFAULT[key]])),
        ...(mode === "image" ? { mode: "none", image: null } : {}),
      },
      tr("Лого как было"),
    );
  const oneColour =
    project.ownColour && project.look.mode === "solid"
      ? project.look.colour
      : null;
  const motionWord = tr(FLOAT_LOGO_MOTION_LABELS[project.motion]);
  const logoMeta =
    mode === "image"
      ? project.image?.name || tr("Своя картинка")
      : mode === "text"
        ? tr("Надпись")
        : tr("Без лого");

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed ? onReset : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Готовый облик · Одним цветом · Свечение")}
        applied={Boolean(preset) && changed > 0}
      >
        <V1Gallery
          label={tr("Готовый облик лого")}
          items={FLOAT_LOGO_PRESETS.map((item) => ({
            id: item.id,
            label: tr(item.label),
            title: tr(item.description),
            icon: icon(PRESET_ICONS[item.id]),
          }))}
          value={preset}
          onChange={(id) => {
            const item = FLOAT_LOGO_PRESETS.find((entry) => entry.id === id);
            if (item) onPreset(item);
          }}
        />
        <V1Field label={tr("Лого и надпись одним цветом")}>
          <ColorSwatches
            label={tr("Лого и надпись одним цветом")}
            colours={FLOAT_LOGO_SWATCHES}
            auto="Как на картинке"
            value={oneColour}
            onChange={(colour) =>
              onPatch(
                colourPatch(project, colour, Boolean(colour)),
                colour
                  ? tr("Лого и надпись одним цветом")
                  : tr("Цвет как на картинке"),
              )
            }
          />
        </V1Field>
        <Dial name="glow" project={project} onPatch={onPatch} />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Лого")}>
        <V1Row
          id="logo"
          title={tr("Лого")}
          meta={logoMeta}
          thumb={
            project.image && mode === "image" ? (
              <AssetPicture asset={project.image.asset} />
            ) : (
              <ImageSquare aria-hidden="true" />
            )
          }
          swatch={project.ownColour ? project.look.colour : null}
          changed={logoChanged}
          menu={{
            onColor: () => onOpen("logo"),
            onReset: logoChanged ? resetLogo : undefined,
          }}
        >
          <LogoBody
            project={project}
            onPatch={onPatch}
            onStandard={onStandard}
            onNotice={onNotice}
          />
        </V1Row>
        {textOn ? (
          <V1Row
            id="text"
            title={tr("Надпись")}
            meta={<span data-audit-ignore="caps">{project.text.value}</span>}
            thumb={<TextT aria-hidden="true" />}
            swatch={project.text.colour}
            changed
            menu={{
              onColor: () => onOpen("text"),
              onRemove: () =>
                onPatch(
                  { mode: project.image ? "image" : "none" },
                  tr("Лого: картинка"),
                ),
            }}
          >
            <TextBody project={project} onPatch={onPatch} onNotice={onNotice} />
          </V1Row>
        ) : (
          <V1AddRow
            icon={<Plus aria-hidden="true" />}
            label={tr("Надпись вместо картинки")}
            onClick={() => {
              onPatch({ mode: "text" }, tr("Лого: надпись"));
              onOpen("text");
            }}
          />
        )}
      </V1Group>
      <V1Group title={tr("Движение")}>
        <V1Row
          id="motion"
          title={tr("Как движется")}
          meta={
            project.motion === "none"
              ? motionWord
              : `${motionWord} · ${speedText(project.speed)}`
          }
          thumb={icon(MOTION_ICONS[project.motion])}
          changed={moved}
          menu={{
            onReset: moved
              ? () =>
                  onPatch(
                    { motion: DEFAULT.motion, speed: DEFAULT.speed },
                    tr("Движение как было"),
                  )
              : undefined,
          }}
        >
          <V1Gallery
            label={tr("Движение")}
            items={FLOAT_LOGO_MOTIONS.map((motion) => ({
              id: motion,
              label: tr(FLOAT_LOGO_MOTION_LABELS[motion]),
              icon: icon(MOTION_ICONS[motion]),
            }))}
            value={project.motion}
            onChange={(motion) =>
              onPatch(
                { motion },
                `Движение: ${FLOAT_LOGO_MOTION_LABELS[motion].toLowerCase()}`,
              )
            }
          />
          {project.motion !== "none" ? (
            <V1Fine count={1} defaultOpen>
              <Dial name="speed" project={project} onPatch={onPatch} />
            </V1Fine>
          ) : null}
        </V1Row>
      </V1Group>
    </V1Layers>
  );
}
