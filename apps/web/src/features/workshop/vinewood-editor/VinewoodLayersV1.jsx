/*
 * Вайнвуд в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/vinewood/V1*.png`). Прежняя панель (`VinewoodInspector`, рейка инструментов, «Шаблоны») не тронута:
 * этот вид включает `workshopV1Enabled()` у входа в `VinewoodStudio`.
 *
 * Слои: «Всё сразу» (все буквы одним цветом, готовый вид надписи снимками холма, что стоит на холме), надпись на холме (вид,
 * слово, шрифт, цвет, тонкая настройка — размеры, эффект цвета, рисунок металла), леса и прожекторы (ночная подсветка), буквы
 * своего слова строками (свой цвет буквы), свой логотип и свои модели. Строка раскрывается вниз на месте, открыта одна.
 * Шаблонов нет: готовые виды — галереей «Вид надписи» и в «Всё сразу». Выключателей у строк нет: убрать надпись — «⋯ → Скрыть».
 *
 * Выделение на кадре (`vinewoodV1Selection`): буква — одна из многих, тонкий контур; надпись, леса, логотип и «Всё сразу» —
 * без подсветки.
 */

import { useMemo, useState } from "react";
import {
  VINEWOOD_FONTS,
  VINEWOOD_HEIGHT,
  VINEWOOD_LOGO_HEIGHT,
  VINEWOOD_LOGO_STEP,
  VINEWOOD_MODE_LABELS,
  VINEWOOD_SPACING,
  VINEWOOD_TEXT_LIMIT,
  VINEWOOD_WIDTH,
  applyVinewoodPreset,
  matchingVinewoodPreset,
  rejectedVinewoodChars,
  setVinewoodLetterColour,
  vinewoodLogoMaxHeight,
  vinewoodLogoOutgrowsStock,
  vinewoodLogoSliderHeight,
  vinewoodPresets,
} from "@modovik/climb-contract/recolor/vinewood";
import { normalizeColourEffect } from "@modovik/climb-contract/recolor/colour-effects";
import Button from "../../../components/ui/Button.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import TextField from "../../../components/ui/TextField.jsx";
import {
  Cube,
  ImageSquare,
  Lamp,
  Plus,
  TextAa,
  TextT,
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
import { V1HelpRow } from "../v1-world/row-parts-v1.jsx";
import ColourEffectField from "../colour-effects/ColourEffectField.jsx";
import FontSources from "../emblem/FontSources.jsx";
import {
  HANGAR_EMBLEM_ACCEPT,
  convertedImageText,
  saveHangarEmblem,
} from "../hangar-editor/hangar-emblem.js";
import {
  AssetPicture,
  useFilePick,
} from "../building-editor/building-v1-bits.jsx";
import StudioPictureButton from "../texture-studio/StudioPictureButton.jsx";
import { useStudioLive } from "../texture-studio/StudioLive.jsx";
import { VinewoodArt } from "./VinewoodPresets.jsx";
import { useRpTarget } from "./use-rp-target.js";
import { vinewoodNumber } from "./vinewood-number.js";
import { vinewoodStudioSurface } from "./vinewood-studio.js";
import { trFill } from "../../../locales/tr-fill.js";
import { tr, useTr } from "../../../locales/ui.js";

/* Быстрые цвета букв — те же, что у прежней панели. */
const SWATCHES = Object.freeze([
  "#f1efe8",
  "#ffffff",
  "#e8c25a",
  "#d9d2c3",
  "#9aa0a6",
  "#15171b",
  "#e30613",
  "#ff3fa4",
  "#7a5cff",
  "#2f6fd6",
  "#36e2ff",
  "#78be20",
]);
const EFFECTS = Object.freeze([
  "solid",
  "gradient",
  "rainbow",
  "shimmer",
  "line",
]);
const NO_LOGO = Object.freeze({ asset: "", name: "", width: 0, height: 0 });
/* Снимок холма во всю плитку: рамка картинки плитки дизайн-системы растягивает холст снимка. */
const FILL = Object.freeze({
  gridArea: "1 / 1",
  width: "100%",
  height: "100%",
});
const metres = (value) => `${vinewoodNumber(value)} ${tr("м")}`;
const percent = (value) => `${Math.round(value)} %`;
const CYRILLIC = /[Ѐ-ӿ]/;

/* Вкл./выкл. двумя кнопками — выключателей в виде V1 нет (слово владельца 10.12.2026). */
const onOff = () => [
  { value: "on", label: tr("Вкл.") },
  { value: "off", label: tr("Выкл.") },
];

/** Правило выделения на кадре для раскрытой строки: буква — одна из многих (тонкий контур), остальное — без подсветки. */
export const vinewoodV1Selection = (row) =>
  typeof row === "string" && row.startsWith("letter:") ? "outline" : "none";

/** Буква, что раскрыта строкой, — для обводки в кадре: `{ kind: "letter", letter }` или `null`. */
export function vinewoodV1Selected(row, mode) {
  if (mode !== "text" || typeof row !== "string" || !row.startsWith("letter:"))
    return null;
  const letter = Number(row.slice(7));
  return Number.isInteger(letter) ? { kind: "letter", mode, letter } : null;
}

/** Строка, которую раскрывает щелчок по кадру: буква, логотип или надпись (`vinewoodAimTarget`). */
export function vinewoodV1RowOfAim(target) {
  if (!target) return null;
  if (target.kind === "letter") return `letter:${target.letter}`;
  if (target.kind === "logo") return "logo";
  return "sign";
}

/* Готовый вид — снимок холма в его облике (тот же, что у прежних «Шаблонов»). */
function presetItems(exclude) {
  return vinewoodPresets()
    .filter((preset) => !exclude.includes(preset.id))
    .map((preset) => {
      /* Слово на холме (ВАЙНВУД, LOS SANTOS) — данные, названия видов («Радуга», «Неон») — интерфейс. */
      const word =
        preset.project?.mode === "text" && preset.project.text === preset.label;
      return {
        id: preset.id,
        label: (
          <span
            data-audit-ignore="caps"
            lang={word && CYRILLIC.test(preset.label) ? "ru" : undefined}
          >
            {word ? preset.label : tr(preset.label)}
          </span>
        ),
        title: tr(preset.description),
        image: (
          <span className="ui-choice-media" style={FILL}>
            <VinewoodArt project={applyVinewoodPreset({}, preset.id)} />
          </span>
        ),
      };
    });
}

/* Буквы своего слова: место знака в слове и его номер среди одинаковых («O (1)», «O (2)»). */
function wordLetters(text) {
  const chars = [...text];
  const seen = new Map();
  const total = new Map();
  for (const char of chars)
    if (char !== " ") total.set(char, (total.get(char) || 0) + 1);
  return chars.flatMap((char, index) => {
    if (char === " ") return [];
    const nth = (seen.get(char) || 0) + 1;
    seen.set(char, nth);
    return [{ char, index, nth: total.get(char) > 1 ? nth : 0 }];
  });
}

/* Что стоит на холме — подписью строки надписи. */
function signMeta(project) {
  if (project.mode === "text") {
    const font = VINEWOOD_FONTS.find((item) => item.id === project.font);
    const fontName =
      project.font === "custom"
        ? project.fontName || tr("Свой шрифт")
        : tr(font?.label || "");
    return (
      <span data-audit-ignore="caps">
        {[project.text, fontName].filter(Boolean).join(" · ")}
      </span>
    );
  }
  if (project.mode === "hidden") return tr("Без надписи");
  return tr(VINEWOOD_MODE_LABELS[project.mode] || "Как в игре");
}

/* Своё слово: поле и знаки, что не встанут. */
function WordField({ project, onChange }) {
  useTr();
  const [typed, setTyped] = useState(null);
  const rejected = rejectedVinewoodChars(typed ?? "");
  return (
    <>
      <TextField
        label={tr("Слово")}
        value={project.text}
        maxLength={VINEWOOD_TEXT_LIMIT + 8}
        placeholder="VINEWOOD"
        onChange={(value) => {
          setTyped(value);
          onChange({ text: value }, "Надпись: слово");
        }}
      />
      {rejected.length > 0 ? (
        <p className="fx-hint is-warning">
          {trFill(
            "Не встанут на холм: {0} — только буквы, цифры, пробел и . , ! ? & ' + -",
            rejected.join(" "),
          )}
        </p>
      ) : null}
    </>
  );
}

/* Надпись на холме: вид, слово, шрифт, цвет и тонкая настройка. */
function SignBody({ project, onChange, onPreset, onNotice }) {
  useTr();
  const text = project.mode === "text";
  const current = useMemo(() => matchingVinewoodPreset(project), [project]);
  const fonts = [
    ...VINEWOOD_FONTS.map((font) => ({
      id: font.id,
      label: tr(font.label),
      icon: <TextAa aria-hidden="true" />,
    })),
    ...(project.fontAsset
      ? [
          {
            id: "custom",
            label: trFill("Свой шрифт: {0}", project.fontName || tr("шрифт")),
            icon: <TextAa aria-hidden="true" />,
          },
        ]
      : []),
  ];
  const look = normalizeColourEffect(project.look);
  return (
    <>
      <V1Gallery
        label={tr("Вид надписи")}
        own={{
          label: tr("Своё слово"),
          onClick: () => onChange({ mode: "text" }, "Надпись: что стоит"),
        }}
        items={presetItems(["hidden"])}
        value={current}
        onChange={(id) => {
          const preset = vinewoodPresets().find((item) => item.id === id);
          if (preset) onPreset(preset);
        }}
      />
      {text ? (
        <>
          <WordField project={project} onChange={onChange} />
          <V1Gallery
            label={tr("Шрифт")}
            items={fonts}
            value={project.font}
            onChange={(font) => onChange({ font }, "Надпись: шрифт")}
          />
          <FontSources
            onFont={(font) =>
              onChange({ font: "custom", ...font }, "Надпись: свой шрифт")
            }
            onNotice={onNotice}
          />
          <V1Field label={tr("Цвет")}>
            <ColorSwatches
              label={tr("Цвет букв")}
              colours={SWATCHES}
              value={look.colour}
              onChange={(colour) =>
                colour &&
                onChange(
                  { look: normalizeColourEffect({ ...look, colour }) },
                  tr("Цвет букв"),
                )
              }
            />
          </V1Field>
          <V1Fine count={5} columns={2} defaultOpen>
            <Slider
              label={tr("Высота букв")}
              value={project.height}
              min={VINEWOOD_HEIGHT[0]}
              max={VINEWOOD_HEIGHT[1]}
              step={1}
              format={percent}
              onChange={(height) => onChange({ height }, "Надпись: высота")}
            />
            <Slider
              label={tr("Ширина букв")}
              value={project.width}
              min={VINEWOOD_WIDTH[0]}
              max={VINEWOOD_WIDTH[1]}
              step={1}
              format={percent}
              onChange={(width) => onChange({ width }, "Надпись: ширина")}
            />
            <Slider
              label={tr("Между буквами")}
              value={project.spacing}
              min={VINEWOOD_SPACING[0]}
              max={VINEWOOD_SPACING[1]}
              step={0.1}
              format={metres}
              onChange={(spacing) =>
                onChange({ spacing }, "Надпись: между буквами")
              }
            />
            <V1Field wide>
              <ColourEffectField
                label={tr("Цвет букв")}
                subject={tr("Цвет букв")}
                value={project.look}
                swatches={SWATCHES}
                modes={EFFECTS}
                directionLabels={{
                  along: tr("Вдоль надписи"),
                  across: tr("Снизу вверх"),
                  height: tr("Снизу вверх"),
                }}
                onChange={(next, label) =>
                  onChange({ look: next }, label || tr("Цвет букв"))
                }
              />
            </V1Field>
            <SegmentedControl
              label={tr("Рисунок металла под краской")}
              size="sm"
              options={onOff()}
              value={project.relief ? "on" : "off"}
              onChange={(value) =>
                onChange({ relief: value === "on" }, "Цвет: рисунок металла")
              }
            />
          </V1Fine>
        </>
      ) : null}
    </>
  );
}

/* Свой логотип: картинка, где стоит, высота и студия. */
function LogoBody({ project, logo, picker, onChange, onNotice }) {
  useTr();
  const live = useStudioLive();
  const has = Boolean(project.logo.asset);
  const missing = has && logo?.status === "missing";
  const top = vinewoodLogoMaxHeight(logo?.pixels || project.logo);
  const rpHides =
    useRpTarget() && vinewoodLogoOutgrowsStock(project, logo?.pixels || null);
  return (
    <>
      <V1Gallery
        label={tr("Свой логотип")}
        note={
          has && project.logo.width
            ? `${project.logo.width} × ${project.logo.height}`
            : null
        }
        own={{
          label: tr("Своя картинка"),
          onClick: picker.open,
          disabled: picker.busy,
        }}
        items={
          has
            ? [
                {
                  id: "logo",
                  label: (
                    <span data-audit-ignore="caps">
                      {project.logo.name || tr("Свой логотип")}
                    </span>
                  ),
                  title: project.logo.name || tr("Свой логотип"),
                  image: <AssetPicture asset={project.logo.asset} />,
                },
              ]
            : []
        }
        value={project.mode === "logo" && has ? "logo" : null}
        onChange={() => onChange({ mode: "logo" }, "Логотип вместо букв")}
      />
      {missing ? (
        <p className="fx-hint is-warning" role="note">
          {tr("Картинки логотипа нет на этом компьютере")}
        </p>
      ) : null}
      {has && project.mode !== "logo" ? (
        <V1Field label={tr("Что стоит на холме")}>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onChange({ mode: "logo" }, "Логотип вместо букв")}
          >
            {tr("Поставить вместо букв")}
          </Button>
        </V1Field>
      ) : null}
      <V1Fine count={has ? 2 : 1} columns={1} defaultOpen>
        {has ? (
          <>
            <Slider
              label={tr("Высота логотипа")}
              value={vinewoodLogoSliderHeight(project, logo?.pixels || null)}
              min={VINEWOOD_LOGO_HEIGHT[0]}
              max={top}
              step={VINEWOOD_LOGO_STEP}
              format={metres}
              onChange={(logoHeight) =>
                onChange({ logoHeight }, "Логотип: высота")
              }
            />
            {rpHides ? (
              <p className="fx-hint is-warning" role="note">
                {tr(
                  "На GTA 5 RP логотип крупнее штатной надписи может пропадать, если стоять рядом и смотреть вверх.",
                )}
              </p>
            ) : null}
          </>
        ) : null}
        <V1Field label={tr("Студия")} wide>
          <StudioPictureButton
            getSurface={() => vinewoodStudioSurface({ live })}
            image={project.logo}
            onImage={(saved) =>
              onChange({ logo: saved, mode: "logo" }, "Логотип: картинка")
            }
            onNotice={onNotice}
            slug="vinewood-logo"
            label={tr("Нарисовать в студии")}
            caption={tr("Кисть, слои, текст")}
          />
        </V1Field>
      </V1Fine>
    </>
  );
}

/**
 * Панель слоёв Вайнвуда (вид V1).
 * - `open` / `onOpen(id | null)` — раскрытая строка (её держит студия: по ней правило выделения кадра и инструмент «Модели»).
 * - `project`, `logo` (`useVinewoodLogo`) — работа и пиксели логотипа; `onChange(patch, шаг)`, `onPreset(вид)`, `onReset()` —
 *   прежние правки студии (`onReset` — «Как в игре» всей работы, низ списка).
 * - `modelsPanel`, `modelsCount` — прежняя панель своих моделей (в теле строки «Свои модели») и их число.
 */
export default function VinewoodLayersV1({
  project,
  logo = null,
  open,
  onOpen,
  onChange,
  onPreset,
  onReset,
  onNotice,
  modelsPanel = null,
  modelsCount = 0,
}) {
  useTr();
  const text = project.mode === "text";
  const look = normalizeColourEffect(project.look);
  const letters = useMemo(() => wordLetters(project.text), [project.text]);
  const ownLetters = letters.filter((item) => project.letters[item.index]);
  const current = useMemo(() => matchingVinewoodPreset(project), [project]);
  const hasLogo = Boolean(project.logo.asset);

  /* Свой логотип из файла: встаёт на холм вместо букв сразу (как прежняя рамка «Свой логотип»). */
  const picker = useFilePick(
    HANGAR_EMBLEM_ACCEPT,
    async (file) => {
      try {
        const { converted, ...saved } = await saveHangarEmblem(file);
        onChange({ logo: saved, mode: "logo" }, "Логотип: картинка");
        onOpen("logo");
        if (converted) onNotice?.(convertedImageText(converted), "info");
      } catch (error) {
        onNotice?.(String(error?.message || error), "error");
      }
    },
    tr("Свой логотип"),
  );
  const removeLogo = () =>
    onChange(
      {
        logo: NO_LOGO,
        mode: project.mode === "logo" ? "standard" : project.mode,
      },
      "Логотип: убрать",
    );

  /* Все буквы одним цветом: своё слово ровным цветом, свои цвета букв — как у надписи. Одним шагом истории. */
  const paintAll = (colour) =>
    colour &&
    onChange(
      {
        mode: "text",
        look: normalizeColourEffect({ ...look, mode: "solid", colour }),
        letters: project.letters.map(() => null),
      },
      "Все буквы одним цветом",
    );
  const oneColour =
    text && look.mode === "solid" && ownLetters.length === 0
      ? look.colour
      : null;

  const signChanged = project.mode === "text" || project.mode === "hidden";
  const changed = [
    signChanged,
    text && !project.lights,
    ...letters.map((item) => text && Boolean(project.letters[item.index])),
    hasLogo,
    modelsCount > 0,
  ].filter(Boolean).length;
  const modeOptions = [
    { value: "standard", label: tr("Как в игре") },
    { value: "text", label: tr("Своё слово") },
    ...(hasLogo ? [{ value: "logo", label: tr("Свой логотип") }] : []),
    { value: "hidden", label: tr("Без надписи") },
  ];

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
      {picker.node}
      <V1AllAtOnce
        summary={`${tr("Все буквы одним цветом")} · ${tr("Один вид на всю надпись")} · ${tr("Что стоит на холме")}`}
        applied={Boolean(current && current !== "standard")}
      >
        <V1Field label={tr("Все буквы одним цветом")}>
          <ColorSwatches
            label={tr("Все буквы одним цветом")}
            colours={SWATCHES}
            value={oneColour}
            onChange={paintAll}
          />
        </V1Field>
        <V1Gallery
          label={tr("Один вид на всю надпись")}
          own={{
            label: tr("Своё слово"),
            onClick: () => {
              onChange({ mode: "text" }, "Надпись: что стоит");
              onOpen("sign");
            },
          }}
          items={presetItems(["standard"])}
          value={current}
          onChange={(id) => {
            const preset = vinewoodPresets().find((item) => item.id === id);
            if (preset) onPreset(preset);
          }}
        />
        <SegmentedControl
          label={tr("Что стоит на холме")}
          size="sm"
          options={modeOptions}
          value={project.mode}
          onChange={(mode) => onChange({ mode }, "Надпись: что стоит")}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Надпись")}>
        <V1Row
          id="sign"
          title={tr("Надпись на холме")}
          meta={signMeta(project)}
          tooltip={`${tr("Надпись на холме")} — ${text ? project.text : signMeta(project)}`}
          thumb={<TextT aria-hidden="true" />}
          swatch={text ? look.colour : null}
          changed={signChanged}
          state={project.mode === "hidden" ? "hidden" : null}
          menu={{
            onColor: text ? () => onOpen("sign") : undefined,
            onReset:
              project.mode === "text"
                ? () => onChange({ mode: "standard" }, "Надпись: что стоит")
                : undefined,
            stock: true,
            hidden: project.mode === "hidden",
            onHide: () => onChange({ mode: "hidden" }, "Надпись: что стоит"),
            onShow: () => onChange({ mode: "standard" }, "Надпись: что стоит"),
          }}
        >
          <SignBody
            project={project}
            onChange={onChange}
            onPreset={onPreset}
            onNotice={onNotice}
          />
        </V1Row>
        {text ? (
          <V1Row
            id="scaffold"
            title={tr("Леса и прожекторы")}
            meta={`${tr("Ночная подсветка")} · ${project.lights ? tr("Вкл.") : tr("Выкл.")}`}
            thumb={<Lamp aria-hidden="true" />}
            changed={!project.lights}
            menu={{
              onReset: !project.lights
                ? () => onChange({ lights: true }, "Надпись: подсветка")
                : undefined,
            }}
          >
            <SegmentedControl
              label={tr("Ночная подсветка")}
              size="sm"
              options={onOff()}
              value={project.lights ? "on" : "off"}
              onChange={(value) =>
                onChange({ lights: value === "on" }, "Надпись: подсветка")
              }
            />
          </V1Row>
        ) : null}
      </V1Group>
      {text && letters.length ? (
        <V1Group title={tr("Буквы надписи")}>
          {letters.map((item) => {
            const id = `letter:${item.index}`;
            const own = project.letters[item.index];
            const name = `${trFill("Буква {0}", item.char)}${item.nth ? ` (${item.nth})` : ""}`;
            const paint = (colour) =>
              onChange(
                {
                  letters: setVinewoodLetterColour(project, item.index, colour)
                    .letters,
                },
                colour
                  ? `Цвет буквы ${item.char}`
                  : `Буква ${item.char}: как у надписи`,
              );
            return (
              <V1Row
                key={id}
                id={id}
                title={name}
                meta={own ? tr("Свой цвет") : tr("Как у надписи")}
                thumb={<TextAa aria-hidden="true" />}
                swatch={own || look.colour}
                changed={Boolean(own)}
                menu={{
                  onColor: () => onOpen(id),
                  onReset: own ? () => paint(null) : undefined,
                }}
              >
                <V1Field label={tr("Цвет")}>
                  <ColorSwatches
                    label={name}
                    colours={SWATCHES}
                    auto="Как у надписи"
                    value={own || null}
                    onChange={paint}
                  />
                </V1Field>
              </V1Row>
            );
          })}
        </V1Group>
      ) : null}
      <V1Group title={tr("Логотип")}>
        {hasLogo || open === "logo" ? (
          <V1Row
            id="logo"
            title={tr("Свой логотип")}
            meta={
              hasLogo ? (
                <span data-audit-ignore="caps">
                  {project.logo.name || tr("Своя картинка")}
                </span>
              ) : null
            }
            thumb={
              hasLogo ? (
                <AssetPicture asset={project.logo.asset} />
              ) : (
                <ImageSquare aria-hidden="true" />
              )
            }
            changed={hasLogo}
            tag={hasLogo && project.mode !== "logo" ? tr("не на холме") : null}
            menu={{ onRemove: hasLogo ? removeLogo : undefined }}
          >
            <LogoBody
              project={project}
              logo={logo}
              picker={picker}
              onChange={onChange}
              onNotice={onNotice}
            />
          </V1Row>
        ) : (
          <V1AddRow
            icon={<Plus aria-hidden="true" />}
            label={tr("Добавить свой логотип")}
            onClick={() => onOpen("logo")}
          />
        )}
      </V1Group>
      {modelsPanel ? (
        <V1Group title={tr("Модели")}>
          <V1HelpRow
            id="models"
            title={tr("Свои модели")}
            thumb={<Cube aria-hidden="true" />}
            count={modelsCount > 1 ? modelsCount : null}
            changed={modelsCount > 0}
          >
            {modelsPanel}
          </V1HelpRow>
        </V1Group>
      ) : null}
    </V1Layers>
  );
}
