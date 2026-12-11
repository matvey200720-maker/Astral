/*
 * Шрифты в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа). Прежняя панель
 * (`FontsInspector`) не тронута: этот вид включает `workshopV1Enabled()` у входа в `FontsStudio`.
 *
 * Перепись сценариев v1-core на альфе 155 (11.12): у шрифтов не было ни одной строки V1 — старый выключатель «Свой шрифт в игре»,
 * полка шаблонов и разделы. Теперь по правилам V1:
 * - «Шрифт» — строка «Свой шрифт в игре» с глазом (глаз = свой шрифт в игре или шрифты игры, других выключателей нет); внутри
 *   галерея: «Загрузить своё» со словом «шрифт» (файл или архив Google Fonts; общая плитка V1, альфа 156), «Как в игре», шаблоны
 *   Windows, свой файл с корзинкой; ещё — шрифт с ПК и с Google Fonts.
 * - «Текст» — строка «Текст игры»: размер и ширина, остальные пять — в «Тонкой настройке»; «⋯ → Вернуть как было» — настройки
 *   шаблона.
 * - Внизу у обеих — «Изменено: N / Вернуть всё»: свой шрифт в игре и правленые настройки текста; «Вернуть всё» — шрифты игры.
 */

import { useState } from "react";
import {
  DEFAULT_FONT_SETTINGS,
  FONT_LIMITS,
  FONT_SETTING_IDS,
  FONT_TEMPLATES,
  fontTemplate,
  fontsProjectIsVanilla,
} from "@modovik/climb-contract/recolor/fonts";
import Button from "../../../components/ui/Button.jsx";
import { PenNib, TextT } from "../../../components/ui/icons.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  V1Fine,
  V1Gallery,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import { hasDesktopBridge } from "../../../api.js";
import { InstalledFonts, installedFontFile } from "../emblem/FontSources.jsx";
import { FONT_FILE_ACCEPT } from "./font-file.js";
import {
  GAME_FONTS_TEXT,
  fontNameOf,
  percent,
  sourceStatusText,
} from "./fonts-text.js";
import GoogleFontSource from "./GoogleFontSource.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import { trFill } from "../../../locales/tr-fill.js";

/** Плитка «Как в игре» галереи шрифта. */
export const FONTS_V1_STOCK = "stock";
/** Плитка своего файла. */
export const FONTS_V1_FILE = "file";

const MAIN_IDS = Object.freeze(["size", "width"]);

/* Пояснения и запись чисел ползунков — те же, что у прежней панели (`FontsInspector`); она не тронута. */
const SETTING_HINTS = Object.freeze({
  size: "100 % — как в игре.",
  width: "Буквы шире или уже при той же высоте: 100 % — как в самом шрифте.",
  weight: "Плюс — жирнее, минус — тоньше",
  spacing: "Расстояние между буквами",
  slant: "Плюс — вправо, минус — влево",
  baseline: "Подъём над линией строки",
  leading: "Расстояние между строками",
});
const signed = (value) => (value > 0 ? `+${value}` : String(value));
const SETTING_FORMAT = Object.freeze({
  size: (value) => `${value}`,
  width: (value) => `${value}`,
  weight: signed,
  spacing: signed,
  slant: signed,
  baseline: signed,
  leading: signed,
});
const FINE_IDS = Object.freeze(
  FONT_SETTING_IDS.filter((id) => !MAIN_IDS.includes(id)),
);

/** Настройки, от которых считается «правлено»: шаблона, если шрифт — шаблон; иначе — как у файла по умолчанию. */
export const fontsBaseSettings = (project) =>
  project.source.kind === "template"
    ? fontTemplate(project.source.template).settings
    : DEFAULT_FONT_SETTINGS;

/**
 * Сколько настроек текста правлено против шаблона или файла. Со шрифтами игры (свой шрифт выключен) настройки в игру
 * не идут — правок нет: у нового проекта шаблон «Современный» стоит с настройками по умолчанию, а не со своими.
 */
export const fontsTextChanged = (project) => {
  if (!project.enabled) return 0;
  const base = fontsBaseSettings(project);
  return FONT_SETTING_IDS.filter((id) => project.settings[id] !== base[id])
    .length;
};

/** «Изменено: N» внизу списка: свой шрифт в игре и правленые настройки текста. */
export const fontsV1Changed = (project) =>
  (project.enabled ? 1 : 0) + (fontsTextChanged(project) > 0 ? 1 : 0);

/** Выбранная плитка галереи шрифта. */
export const fontsV1Choice = (project) => {
  if (!project.enabled) return FONTS_V1_STOCK;
  return project.source.kind === "file"
    ? FONTS_V1_FILE
    : project.source.template;
};

/*
 * Образец букв шаблоном Windows. «Аа Bb 12» полки шаблонов в плитку галереи не влезал и резался с обеих сторон (кадр 11.12):
 * в плитке — «Аа», полное имя шрифта — в подсказке плитки.
 */
const sample = (family, weight = 400) => (
  <span
    className="fonts-template-sample"
    style={{ fontFamily: `"${family}", sans-serif`, fontWeight: weight }}
    aria-hidden="true"
  >
    {tr("Аа")}
  </span>
);

function SettingSlider({ id, project, onSetting }) {
  const limit = FONT_LIMITS[id];
  return (
    <Slider
      label={tr(limit.label)}
      hint={tr(SETTING_HINTS[id])}
      value={project.settings[id]}
      min={limit.min}
      max={limit.max}
      step={limit.step}
      unit={limit.unit ? ` ${limit.unit}` : ""}
      format={SETTING_FORMAT[id]}
      onChange={(value) => onSetting(id, value)}
    />
  );
}

/* Низ списка: одинаковый у обеих вкладок. */
function ResetBar({ project, onStock }) {
  const changed = fontsV1Changed(project);
  return (
    <V1ResetBar changed={changed} onResetAll={changed ? onStock : undefined} />
  );
}

function FontLayers({
  project,
  sourceStatus,
  templates,
  coverage,
  uploading,
  onEnabled,
  onChoice,
  onRemoveFile,
  onUpload,
  onStock,
}) {
  const [open, setOpen] = useState("font");
  const [listing, setListing] = useState(false);
  const status = sourceStatusText(sourceStatus, project);
  const file = project.source.file;
  const mine = file.asset
    ? {
        id: FONTS_V1_FILE,
        label: file.family || file.name || tr("Свой файл"),
        title: [file.family, file.name].filter(Boolean).join(" · "),
        image: <TextT aria-hidden="true" />,
      }
    : null;
  const items = [
    {
      id: FONTS_V1_STOCK,
      label: tr("Как в игре"),
      icon: <TextT aria-hidden="true" />,
    },
    ...FONT_TEMPLATES.map((template) => {
      const available = !templates || templates.get(template.id) !== false;
      return {
        id: template.id,
        label: tr(template.label),
        title: available
          ? template.family
          : `${template.family} · ${tr("Нет в Windows")}`,
        image: sample(template.family, template.weight),
        disabled: !available,
      };
    }),
  ];
  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      footer={<ResetBar project={project} onStock={onStock} />}
    >
      <V1Row
        id="font"
        title={tr("Свой шрифт в игре")}
        meta={project.enabled ? fontNameOf(project) : tr("как в игре")}
        thumb={<TextT aria-hidden="true" />}
        changed={project.enabled}
        visible={project.enabled}
        onVisibleChange={onEnabled}
        help={tr(
          "Тексты самой игры — меню, карта, подсказки, уведомления, деньги, титры — встанут своим шрифтом. Ники над головой, HUD, чат и телефон на Majestic и GTA 5 RP рисует сам сервер — их шрифт файлом игры не поменять",
        )}
        menu={{
          onReset: project.enabled ? () => onEnabled(false) : undefined,
        }}
      >
        <V1Gallery
          label={tr("Шрифт")}
          upload={{
            onFiles: ([picked]) => picked && onUpload(picked),
            accept: `${FONT_FILE_ACCEPT},.zip`,
            kind: tr("шрифт"),
            title: tr(
              "Файл TTF, OTF, TTC или WOFF до 16 МБ либо архив, скачанный с Google Fonts кнопкой «Download». Файл остаётся у вас: в игру уезжают только буквы, пересобранные под шрифт игры.",
            ),
            disabled: uploading,
          }}
          items={items}
          stockId={FONTS_V1_STOCK}
          mine={mine}
          onRemove={(id, { wasSelected }) => onRemoveFile(wasSelected)}
          value={fontsV1Choice(project)}
          onChange={onChoice}
        />
        {uploading ? <p className="fx-hint">{tr("Читаем шрифт…")}</p> : null}
        {status ? (
          <p
            className={`fx-hint${sourceStatus === "loading" ? "" : " is-warning"}`}
          >
            {status}
          </p>
        ) : null}
        {project.source.kind === "file" &&
        coverage &&
        coverage.cyrillic < 0.95 ? (
          <p className="fx-hint is-warning">
            {trFill(
              "Русских букв в шрифте {0}: остальные останутся буквами игры.",
              percent(coverage.cyrillic),
            )}
          </p>
        ) : null}
        <V1Fine title={tr("Другие источники")} count={2}>
          <Button
            variant="secondary"
            size="sm"
            disabled={uploading || !hasDesktopBridge()}
            title={
              hasDesktopBridge()
                ? undefined
                : tr("Шрифты компьютера доступны в Astral Desktop")
            }
            onClick={() => setListing(true)}
          >
            {tr("Из установленных на ПК")}
          </Button>
          <GoogleFontSource busy={uploading} onFile={onUpload} />
        </V1Fine>
        {listing ? (
          <InstalledFonts
            onClose={() => setListing(false)}
            onPick={(item) => {
              setListing(false);
              void installedFontFile(item).then(onUpload);
            }}
          />
        ) : null}
        {!fontsProjectIsVanilla(project) ? (
          <p className="fx-hint is-warning">
            {trFill(
              "В игру: все шрифты игры — {0} — в библиотеках шрифтов update.rpf. Файл у всех серверов один: тексты игры меняются и на Majestic (alt:V), и на GTA 5 RP, Radmir (RAGE Multiplayer), и в одиночной игре; окна серверов в браузере остаются со шрифтами сервера. В GTA Online изменённые файлы игры может заметить античит.",
              GAME_FONTS_TEXT,
            )}
          </p>
        ) : null}
      </V1Row>
    </V1Layers>
  );
}

function TextLayers({ project, onSetting, onResetSettings, onStock }) {
  const [open, setOpen] = useState("text");
  const changed = fontsTextChanged(project);
  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      footer={<ResetBar project={project} onStock={onStock} />}
    >
      <V1Row
        id="text"
        title={tr("Текст игры")}
        meta={
          changed
            ? trFill("изменено: {0}", changed)
            : tr("Размер, ширина, толщина, интервалы, наклон")
        }
        thumb={<PenNib aria-hidden="true" />}
        changed={changed > 0}
        help={tr("Обводку, тень и прозрачность текста задаёт сама игра.")}
        menu={{ onReset: changed ? onResetSettings : undefined }}
      >
        {MAIN_IDS.map((id) => (
          <SettingSlider
            key={id}
            id={id}
            project={project}
            onSetting={onSetting}
          />
        ))}
        <V1Fine count={FINE_IDS.length}>
          {FINE_IDS.map((id) => (
            <SettingSlider
              key={id}
              id={id}
              project={project}
              onSetting={onSetting}
            />
          ))}
        </V1Fine>
      </V1Row>
    </V1Layers>
  );
}

/**
 * Панель шрифтов в виде V1: `tool` — «font» или «text» (вкладки остаются в рейке студии). Остальное — правки студии:
 * `onEnabled(on)`, `onChoice(id)` (плитка галереи), `onRemoveFile(wasSelected)`, `onUpload(file)`, `onSetting(id, value)`,
 * `onResetSettings()`, `onStock()` («Вернуть всё»).
 */
export default function FontsLayersV1({ tool, ...props }) {
  useTr();
  if (tool === "text") return <TextLayers {...props} />;
  return <FontLayers {...props} />;
}
