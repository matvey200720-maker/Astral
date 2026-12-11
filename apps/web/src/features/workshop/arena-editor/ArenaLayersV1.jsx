/*
 * Арена в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/arena/V1*.png`). Прежняя панель (рейка групп и `ArenaInspector` по инструментам) не тронута: этот
 * вид включает `workshopV1Enabled()` у входа в `ArenaStudio`.
 *
 * Слои сцены, что выбрана в шапке (зал или снаружи): «Всё сразу» — весь зал одним цветом, готовые арены (бывшие «Шаблоны»
 * плитками) и одна картинка на все полотна; дальше группы. Строка раскрывается вниз на месте, открыта одна; открытая строка —
 * это и взятый раздел редактора: камера, щелчок по кадру и подсветка работают как раньше. Простое — органами V1 (кресла, звезда,
 * автоматы, знаки выхода, подсветка). У отделки, мест картинок, эмблем, замены моделей и своих моделей тело строки — прежняя
 * страница раздела целиком: ничего не вырезано, её «назад» — в самой строке, а не в шапке колонки. Вещи зала — строками по
 * категориям: «⋯ → Скрыть» убирает их из игры (бывшие «Слои»), щелчок по вещи в кадре раскрывает её категорию со страницей вещи
 * — там «Все такие», потому что вещь правится и по одной. Выключателей у строк нет.
 */

import { useMemo, useRef, useState } from "react";
import {
  ARENA_OBJECTS,
  ARENA_SECTIONS,
  ARENA_STANDARD_LABELS,
  ARENA_STAR_LIMITS,
  arenaChairVariants,
  arenaSectionIsStock,
  arenaSectionLabel,
  arenaSectionModes,
  arenaSlotDefaults,
  arenasProjectIsStock,
  createArenasProject,
} from "@modovik/climb-contract/recolor/arenas";
import { normalizeEmblemText } from "@modovik/climb-contract/recolor/emblems";
import {
  ARENA_TEMPLATES,
  arenaTemplatePicture,
} from "@modovik/climb-contract/recolor/arena-templates";
import { normalizeSlotTransform } from "@modovik/climb-contract/recolor/arena-slots";
import { setArenaItemLook } from "@modovik/climb-contract/recolor/arena-item-looks";
import { normalizeColourEffect } from "@modovik/climb-contract/recolor/colour-effects";
import Button from "../../../components/ui/Button.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import { PanelPageContext } from "../../../components/ui/panel-page-context.js";
import {
  Buildings,
  Circle,
  Coin,
  Cube,
  Door,
  FlagBanner,
  ImageSquare,
  Lamp,
  Lightning,
  Medal,
  Monitor,
  Package,
  Plant,
  Plus,
  Prohibit,
  Rows,
  Seal,
  Shapes,
  SquaresFour,
  Stack,
  Star,
  Sticker,
  Storefront,
  Tag,
  TextAa,
  TextT,
  Trophy,
  Wall,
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
import { V1EyeField, V1HelpRow } from "../v1-world/row-parts-v1.jsx";
import {
  HANGAR_EMBLEM_ACCEPT,
  convertedImageText,
  saveHangarEmblem,
  useHangarEmblemUrl,
} from "../hangar-editor/hangar-emblem.js";
import { firstFramePicture } from "../models/model-assets.js";
import ArenaInspector from "./ArenaInspector.jsx";
import {
  arenaModelTitleParts,
  numberedTitles,
} from "./arena-item-categories.js";
import {
  arenaV1Categories,
  arenaV1CategoryOf,
  arenaV1CategoryOfKey,
  arenaV1ItemsRow,
} from "./arena-layers-v1-rows.js";
import { saveArenaTemplatePictures } from "./arena-template-assets.js";
import {
  ARENA_SWATCHES,
  STAR_ANIMATION_OPTIONS,
  STAR_STAND_OPTIONS,
  centimetresText,
  metresText,
  speedText,
} from "./arena-text.js";
import { trFill } from "../../../locales/tr-fill.js";
import { tr, useTr, useUiLanguage } from "../../../locales/ui.js";

/* ---------- таблицы ---------- */

const SURFACES = new Set(["facade", "plaza", "floor", "walls", "ceiling"]);
const HALL = ["floor", "walls", "ceiling"];
/* Места, куда «Одна картинка на все полотна» кладёт картинку: та же правка, что «Все сразу» каждого раздела. */
const PICTURE_SLOTS = ["screens", "signs", "posters", "logos"];
/* Строки, что держат в руке инструмент кадра (узор, своя модель, эмблема): свёрнута строка — кадр снова выбирает, а не ставит. */
const HAND_TOOLS = new Set(["patterns", "models", "emblem", "text"]);

const SECTION_ICONS = Object.freeze({
  facade: <Buildings />,
  plaza: <SquaresFour />,
  floor: <SquaresFour />,
  walls: <Wall />,
  ceiling: <Stack />,
  lights: <Lightning />,
  seats: <Rows />,
  star: <Star />,
  objects: <Coin />,
  exits: <Door />,
  screens: <Monitor />,
  signs: <TextT />,
  logos: <Seal />,
  posters: <ImageSquare />,
  mazeSign: <TextAa />,
  outLogos: <Medal />,
  outBanners: <FlagBanner />,
  replace: <Package />,
  emblem: <Sticker />,
  text: <TextT />,
  models: <Cube />,
  patterns: <Shapes />,
});

const CATEGORY_ICONS = Object.freeze({
  monitors: <Monitor />,
  screens: <Monitor />,
  seats: <Rows />,
  chairs: <Rows />,
  trophies: <Trophy />,
  airdrops: <Package />,
  cube: <Cube />,
  posters: <FlagBanner />,
  rails: <Stack />,
  kiosks: <Storefront />,
  tables: <SquaresFour />,
  tech: <Coin />,
  light: <Lamp />,
  plants: <Plant />,
  doors: <Door />,
  food: <Tag />,
  decor: <Shapes />,
});

const STAND_ICONS = Object.freeze({
  none: <Prohibit />,
  pedestal: <Stack />,
  cube: <Cube />,
  steps: <Rows />,
  ring: <Circle />,
});

/* Слова отката: «Как в игре» у GTA 5 RP, «Как на сервере» у Majestic. */
const standardWord = (server) => tr(ARENA_STANDARD_LABELS[server]);

/* Что стоит в разделе — второй строкой. */
function lookWord(server, settings) {
  switch (settings?.mode) {
    case "colour":
      return tr("Свой цвет");
    case "pattern":
      return tr("Узор");
    case "image":
      return settings.image?.asset ? tr("Своя картинка") : standardWord(server);
    case "text":
      return tr("Свой текст");
    case "hidden":
      return tr("Убрано");
    default:
      return standardWord(server);
  }
}

/* Свой цвет раздела: у поверхностей — в облике цвета (`look`), у остальных — полем `colour`. */
const colourOf = (id, settings) => {
  if (settings?.mode !== "colour") return null;
  return SURFACES.has(id)
    ? settings.look?.colour || null
    : settings.colour || null;
};

const CHIP = Object.freeze({ display: "block", width: "100%", height: "100%" });

/* Миниатюра строки: своя картинка раздела, иначе квадрат своего цвета, иначе значок раздела. */
function Thumb({ asset = "", colour = null, icon = null }) {
  const url = useHangarEmblemUrl(asset);
  if (url) return <img src={url} alt="" draggable={false} />;
  if (colour) return <span style={{ ...CHIP, background: colour }} />;
  return icon;
}

/* Скрытое поле файла под плиткой «+ Своя»: плитка его открывает, имя поля — подпись плитки. */
function PictureInput({ inputRef, label, onFile }) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept={HANGAR_EMBLEM_ACCEPT}
      hidden
      aria-label={label}
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) onFile(file);
      }}
    />
  );
}

/*
 * Картинка в хранилище окна тем же путём, что прежние поля картинок арены: гифка встаёт первым кадром (с причиной словами),
 * большая — уменьшается (о том — строкой). Ответ — запись картинки `{ asset, name, width, height }`.
 */
async function savePicture(file, reason, onNotice) {
  const maybeLive = /gif|png|webp/.test(
    `${file.name || ""} ${file.type || ""}`.toLowerCase(),
  );
  const still = maybeLive
    ? await firstFramePicture(file).catch(() => null)
    : null;
  const { converted, ...saved } = await saveHangarEmblem(still?.file || file);
  if (still?.frames > 1)
    onNotice?.(
      trFill(
        "Гифка из {0} кадров встанет первым кадром: {1}",
        still.frames,
        tr(reason),
      ),
      "info",
    );
  if (converted) onNotice?.(convertedImageText(converted), "info");
  return saved;
}

const STAR_STILL =
  "звезда — объёмная фигура по контуру картинки, у неё один кадр";
const SHEET_STILL =
  "эта картинка лежит на общем листе арены, а клипов анимации у листа нет; живая гифка — на полотнах по одному (картины, баннеры, экраны арены GTA 5 RP)";
const ATM_NOTE =
  "Банкомат — модель игры: свой цвет будет у таких банкоматов по всему штату";

/* ---------- тело строки: прежняя страница раздела ---------- */

/*
 * Прежняя страница раздела внутри строки. Шапку колонки страница не занимает (`PanelPageContext` пуст): её «назад» и стрелки
 * стоят в самой строке, а подсказка «?» — у раздела.
 */
function SectionPage({ inspector, tool, textPage }) {
  return (
    <PanelPageContext.Provider value={null}>
      <div className="arena-v1-page" data-arena-v1-page={tool}>
        <ArenaInspector
          {...inspector}
          tool={tool}
          textPage={textPage ?? inspector.textPage}
        />
      </div>
    </PanelPageContext.Provider>
  );
}

/* ---------- кресла, звезда, автоматы ---------- */

function SeatsBody({ server, settings, onSection }) {
  const gta = server === "gta5rp";
  const colour = colourOf("seats", settings);
  const set = (values, label) => onSection("seats", values, label);
  const variants = useMemo(() => arenaChairVariants(), []);
  return (
    <>
      {gta ? (
        <V1Gallery
          label={tr("Модель")}
          items={variants.map((item) => ({
            id: item.id,
            label: tr(item.label),
            title: item.archetype,
            icon: <Rows aria-hidden="true" />,
          }))}
          value={settings.model || "stadium"}
          onChange={(model) => set({ model }, "Кресла: модель")}
        />
      ) : null}
      <V1Field label={tr("Цвет")}>
        <ColorSwatches
          label={tr("Цвет кресел")}
          colours={ARENA_SWATCHES}
          auto={ARENA_STANDARD_LABELS[server]}
          value={colour}
          onChange={(next) =>
            set(
              next ? { mode: "colour", colour: next } : { mode: "standard" },
              next
                ? "Кресла: цвет"
                : `Кресла: ${standardWord(server).toLowerCase()}`,
            )
          }
        />
      </V1Field>
    </>
  );
}

function StarBody({ server, settings, onSection, onNotice, focused, onFocus }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState("");
  const set = (values, label) => onSection("star", values, label);
  const imaged = settings.mode === "image" && Boolean(settings.image?.asset);
  const name = imaged ? settings.image.name || "" : "";
  const value =
    settings.mode === "standard"
      ? "game"
      : (ARENA_TEMPLATES.find((item) => name === `${item.id}-figure.png`)?.id ??
        null);
  const take = (file) =>
    savePicture(file, STAR_STILL, onNotice)
      .then((image) => set({ mode: "image", image }, "Звезда: картинка"))
      .catch((error) => onNotice?.(String(error?.message || error), "error"));
  /* Фигура готовой арены — её же картинка, что кладёт шаблон (`arena-template-assets.js`). */
  const pick = async (id) => {
    if (id === "game") return set({ mode: "standard" }, "Звезда: как в игре");
    setBusy(id);
    try {
      const pictures = await saveArenaTemplatePictures(id);
      set({ mode: "image", image: pictures.figure }, "Звезда: картинка");
    } catch (error) {
      onNotice?.(String(error?.message || error), "error");
    } finally {
      setBusy("");
    }
    return undefined;
  };
  const edit = (key, words) => (next) =>
    set({ [key]: next }, `Звезда: ${words}`);
  const motion = settings.animation;
  return (
    <>
      <PictureInput
        inputRef={inputRef}
        label={tr("Звезда: картинка")}
        onFile={take}
      />
      <V1Gallery
        label={tr("Фигура")}
        own={{
          label: tr("Своя фигура"),
          onClick: () => inputRef.current?.click(),
        }}
        items={[
          {
            id: "game",
            label: standardWord(server),
            icon: <Star aria-hidden="true" />,
          },
          ...ARENA_TEMPLATES.map((item) => ({
            id: item.id,
            label: tr(item.label),
            title: tr(item.description),
            image: arenaTemplatePicture(item.id, "figure").url,
            disabled: Boolean(busy),
          })),
        ]}
        value={value}
        onChange={pick}
      />
      {imaged ? (
        <>
          <V1Gallery
            label={tr("Подставка")}
            items={STAR_STAND_OPTIONS.map(([id, label]) => ({
              id,
              label: tr(label),
              icon: STAND_ICONS[id],
            }))}
            value={settings.stand}
            onChange={edit("stand", "подставка")}
          />
          <V1Fine
            count={
              motion === "none"
                ? 2
                : ["bounce", "levitate"].includes(motion)
                  ? 4
                  : 3
            }
            columns={2}
            defaultOpen
          >
            <Slider
              label={tr("Высота фигуры")}
              value={settings.size}
              min={ARENA_STAR_LIMITS.size[0]}
              max={ARENA_STAR_LIMITS.size[1]}
              step={0.1}
              format={metresText}
              onChange={edit("size", "размер")}
            />
            <Slider
              label={tr("Толщина")}
              value={settings.depth}
              min={ARENA_STAR_LIMITS.depth[0]}
              max={ARENA_STAR_LIMITS.depth[1]}
              step={1}
              format={centimetresText}
              onChange={edit("depth", "толщина")}
            />
            {motion !== "none" ? (
              <Slider
                label={tr("Скорость")}
                value={settings.speed}
                min={ARENA_STAR_LIMITS.speed[0]}
                max={ARENA_STAR_LIMITS.speed[1]}
                step={0.1}
                format={speedText}
                onChange={edit("speed", "скорость")}
              />
            ) : null}
            {["bounce", "levitate"].includes(motion) ? (
              <Slider
                label={tr("Высота подъёма")}
                value={settings.height}
                min={ARENA_STAR_LIMITS.height[0]}
                max={ARENA_STAR_LIMITS.height[1]}
                step={0.1}
                format={metresText}
                onChange={edit("height", "высота подъёма")}
              />
            ) : null}
          </V1Fine>
          <V1Field label={tr("Движение")}>
            <SegmentedControl
              label={tr("Движение")}
              size="sm"
              options={STAR_ANIMATION_OPTIONS.map((item) => ({
                value: item.value,
                label: tr(item.label),
              }))}
              value={motion}
              onChange={edit("animation", "движение")}
            />
          </V1Field>
          <V1Field label={tr("Камера")}>
            <Button
              size="sm"
              variant="secondary"
              aria-pressed={focused}
              onClick={() => onFocus(!focused)}
            >
              {focused ? tr("Вернуть камеру") : tr("Камера к звезде")}
            </Button>
          </V1Field>
        </>
      ) : null}
    </>
  );
}

/* Виды автоматов — частями с глазом у заголовка (замечание владельца к альфе 154, п. 3 и 8: не строками без тела); свой цвет
   банкоматов — образцами под их частью, пока они видны. */
function ObjectsBody({ server, settings, onSection }) {
  const put = (values, words) => onSection("objects", values, words);
  return (
    <>
      {ARENA_OBJECTS.map((item) => {
        const visible = settings[item.id] !== "hide";
        return (
          <V1EyeField
            key={item.id}
            label={tr(item.label)}
            visible={visible}
            onVisibleChange={(next) =>
              put(
                { [item.id]: next ? "show" : "hide" },
                `${item.label}: ${next ? tr("показать") : tr("убрать")}`,
              )
            }
            note={tr(item.id === "atms" && visible ? ATM_NOTE : item.hint)}
          >
            {item.id === "atms" ? (
              <ColorSwatches
                label={tr("Цвет банкоматов")}
                colours={ARENA_SWATCHES}
                auto={ARENA_STANDARD_LABELS[server]}
                value={settings.atms === "colour" ? settings.atmsColour : null}
                onChange={(colour) =>
                  put(
                    colour
                      ? { atms: "colour", atmsColour: colour }
                      : { atms: "show" },
                    colour ? "Банкоматы: свой цвет" : "Банкоматы: как в игре",
                  )
                }
              />
            ) : null}
          </V1EyeField>
        );
      })}
    </>
  );
}

/* Свой цвет без картинки: знаки выхода, подсветка Majestic. */
function ColourBody({ id, server, settings, label, onSection }) {
  const title = arenaSectionLabel(server, id);
  return (
    <V1Field label={tr("Цвет")}>
      <ColorSwatches
        label={tr(label)}
        colours={ARENA_SWATCHES}
        auto={ARENA_STANDARD_LABELS[server]}
        value={colourOf(id, settings)}
        onChange={(colour) =>
          onSection(
            id,
            colour ? { mode: "colour", colour } : { mode: "standard" },
            `${title}: ${colour ? "цвет" : standardWord(server).toLowerCase()}`,
          )
        }
      />
    </V1Field>
  );
}

/* ---------- вещи зала по категориям ---------- */

/*
 * Модели категории строками без тела (бывшие «Слои»): щелчок — вещь выбрана, камера к ней, ниже — её страница; «⋯ → Скрыть»
 * убирает модель из игры, «Показать» — возвращает. Страница выбранной вещи — прежняя («Все такие», облик, «Удалить из зала»).
 */
function CategoryBody({
  category,
  inspector,
  removedSet,
  selected,
  pickedKey,
}) {
  const language = useUiLanguage();
  const items = inspector.items;
  const allowed = useMemo(() => new Set(category.removable), [category]);
  const rows = useMemo(
    () =>
      numberedTitles(
        category.models.map((model) => ({
          model,
          title: trFill(...arenaModelTitleParts(model)),
        })),
      ),
    // Имена — словами выбранного языка: список пересчитывается при смене языка.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [category, language],
  );
  return (
    <>
      {selected ? <SectionPage inspector={inspector} tool="items" /> : null}
      {rows.map(({ model, title }) => {
        const live = model.keys.filter((key) => !removedSet.has(key));
        const gone = model.keys.filter((key) => removedSet.has(key));
        const hideable = model.keys.some((key) => allowed.has(key));
        const count =
          model.count > 1 ? trFill("{0} шт.", model.count) : tr("один");
        return (
          <V1Row
            key={model.index}
            id={`model:${model.index}`}
            title={title}
            meta={
              gone.length
                ? `${count} · ${trFill("убрано {0}", gone.length)}`
                : count
            }
            tooltip={model.name}
            state={live.length === 0 ? "hidden" : null}
            tag={model.keys.includes(pickedKey) ? tr("выбрано") : null}
            menu={
              hideable && items?.onRemove
                ? {
                    stock: true,
                    hidden: live.length === 0,
                    onHide: () =>
                      items.onRemove(
                        live.filter((key) => allowed.has(key)),
                        trFill("Слой выключен: {0}", title),
                      ),
                    onShow: () =>
                      items.onRestore(gone, trFill("Слой включён: {0}", title)),
                  }
                : null
            }
            onPick={
              live.length ? () => items?.onSelect?.(live[0], "one") : undefined
            }
          />
        );
      })}
    </>
  );
}

/* ---------- панель ---------- */

/**
 * Панель слоёв арены V1.
 * - `editor` — `useRecolorEditor` арены (`commit`); `inspector` — те же свойства, что получает прежний `ArenaInspector`.
 * - `scene` — «inside» или «outside»; `open` / `onOpen(id | null)` — открытая строка (её держит `ArenaStudio`: щелчок по кадру
 *   раскрывает строку вещи). `nav` — прежние переходы редактора: `{ tool, onTool, onToolPicked, onTextPage, onItemSelect }`.
 * - `stampPanel`, `modelsPanel` — страницы «Узоров» и «Своих моделей»; `templates` — `{ current, busy, onApply }` готовых арен.
 */
export default function ArenaLayersV1({
  editor,
  inspector,
  scene,
  open,
  onOpen,
  nav,
  stampPanel = null,
  modelsPanel = null,
  templates = null,
}) {
  useTr();
  const pictureRef = useRef(null);
  const [pictureBusy, setPictureBusy] = useState("");
  const project = inspector.project;
  const server = project.server;
  const settings = project[server];
  const onSection = inspector.onSection;
  const onNotice = inspector.onNotice;
  const items = inspector.items;
  const inside = scene !== "outside";
  const sections = ARENA_SECTIONS[server][inside ? "inside" : "outside"];
  const has = (id) => sections.includes(id) && Boolean(settings[id]);
  const removed = items?.removed;
  const removedSet = useMemo(() => new Set(removed || []), [removed]);
  const categories = inside ? arenaV1Categories(server) : [];
  const lookKeys = useMemo(
    () => new Set((settings.items || []).flatMap((group) => group.keys || [])),
    [settings.items],
  );
  const selection = items?.selection || null;
  const selectedKeys = selection?.keys?.length
    ? selection.keys
    : Number.isInteger(selection?.key)
      ? [selection.key]
      : [];
  const pickedKey = selection?.key ?? null;
  const pickedCategory = arenaV1CategoryOfKey(server, pickedKey);

  /* Открыть строку — взять её раздел, как прежняя рейка: камера подходит к креслам, автоматам, полу; свёрнута — инструмент из рук. */
  const openRow = (id) => {
    const was = open;
    onOpen(id);
    if (!id || id === "all") {
      if (arenaV1CategoryOf(was)) nav.onItemSelect?.(null);
      if (HAND_TOOLS.has(nav.tool)) nav.onTool(inside ? "floor" : "facade");
      return;
    }
    const category = arenaV1CategoryOf(id);
    if (category) {
      if (nav.tool !== "items") nav.onTool("items");
      if (
        selectedKeys.length &&
        !selectedKeys.some(
          (key) => arenaV1CategoryOfKey(server, key) === category,
        )
      )
        nav.onItemSelect?.(null);
      return;
    }
    if (id === "mazeSign") nav.onTextPage("mazeSign");
    else nav.onToolPicked(id);
  };

  /* Переходы изнутри прежних страниц («Открыть «Кресла»», строка «Название арены») раскрывают свою строку. */
  const embedded = {
    ...inspector,
    items: items
      ? {
          ...items,
          onTool: (next) =>
            next === "items" ? nav.onTool("items") : openRow(next),
        }
      : items,
    onTextPage: (page) => openRow(page === "mazeSign" ? "mazeSign" : "text"),
  };

  const commitServer = (change, label) =>
    editor.commit((current) => {
      const at = current[current.server];
      return { ...current, [current.server]: change(at) };
    }, label);
  const resetSection = (id) => {
    const label = arenaSectionLabel(server, id);
    commitServer(
      (at) => ({ ...at, [id]: createArenasProject()[server][id] }),
      `${tr(label)}: ${standardWord(server).toLowerCase()}`,
    );
  };

  /* «Всё сразу»: весь зал одним цветом — пол, стены и потолок одним шагом. */
  const hallColours = HALL.filter((id) => settings[id]).map((id) =>
    settings[id].mode === "colour" && settings[id].look?.mode === "solid"
      ? settings[id].look.colour
      : null,
  );
  const hallColour =
    hallColours.length &&
    hallColours.every((colour) => colour && colour === hallColours[0])
      ? hallColours[0]
      : null;
  const paintHall = (colour) =>
    commitServer((at) => {
      const next = { ...at };
      for (const id of HALL) {
        if (!at[id]) continue;
        next[id] = colour
          ? {
              ...at[id],
              mode: "colour",
              look: normalizeColourEffect({
                ...at[id].look,
                mode: "solid",
                colour,
              }),
            }
          : { ...at[id], mode: "standard" };
      }
      return next;
    }, tr("Весь зал одним цветом"));

  /* «Одна картинка на все полотна»: экраны, таблички, плакаты и эмблемы зала — одной картинкой, каждое место заполняет её. */
  const pictureSlots = PICTURE_SLOTS.filter(
    (id) => settings[id] && arenaSectionModes(server, id).includes("image"),
  );
  const pictureAll = (image) =>
    commitServer((at) => {
      const next = { ...at };
      for (const id of pictureSlots)
        next[id] = {
          ...at[id],
          mode: "image",
          image,
          transform: normalizeSlotTransform({}, arenaSlotDefaults(id, "image")),
        };
      return next;
    }, tr("Одна картинка на все полотна"));
  const slotAssets = pictureSlots.map((id) =>
    settings[id].mode === "image" ? settings[id].image?.asset || "" : "",
  );
  const sharedPicture =
    slotAssets.length &&
    slotAssets.every((asset) => asset && asset === slotAssets[0])
      ? settings[pictureSlots[0]].image
      : null;
  const sharedTemplate = sharedPicture
    ? (ARENA_TEMPLATES.find(
        (item) => sharedPicture.name === `${item.id}-banner.png`,
      )?.id ?? null)
    : null;
  const takePicture = (file) =>
    savePicture(file, SHEET_STILL, onNotice)
      .then(pictureAll)
      .catch((error) => onNotice?.(String(error?.message || error), "error"));
  const pickBanner = async (id) => {
    setPictureBusy(id);
    try {
      const pictures = await saveArenaTemplatePictures(id);
      pictureAll(pictures.banner);
    } catch (error) {
      onNotice?.(String(error?.message || error), "error");
    } finally {
      setPictureBusy("");
    }
  };

  /* Строка раздела: имя, что стоит, миниатюра, свой цвет справа, «⋯ → Цвет · Вернуть как было · Скрыть». */
  const sectionRow = (id, body, extra = {}) => {
    const item = settings[id];
    const changed = !arenaSectionIsStock(id, item);
    const colour = colourOf(id, item);
    const hideable = arenaSectionModes(server, id).includes("hidden");
    const asset =
      !SURFACES.has(id) && item.mode === "image" ? item.image?.asset || "" : "";
    return (
      <V1HelpRow
        key={id}
        id={id}
        title={tr(extra.title || arenaSectionLabel(server, id))}
        meta={extra.meta ?? lookWord(server, item)}
        thumb={<Thumb asset={asset} colour={colour} icon={SECTION_ICONS[id]} />}
        swatch={colour}
        changed={changed}
        state={
          (extra.menu ? extra.menu.hidden : item.mode === "hidden")
            ? "hidden"
            : null
        }
        menu={{
          onColor: colour || extra.colour ? () => openRow(id) : undefined,
          onReset: changed ? () => resetSection(id) : undefined,
          stock: hideable,
          hidden: item.mode === "hidden",
          onHide: hideable
            ? () =>
                onSection(
                  id,
                  { mode: "hidden" },
                  `${tr(arenaSectionLabel(server, id))}: ${tr("убрать")}`,
                )
            : undefined,
          onShow: hideable
            ? () =>
                onSection(
                  id,
                  { mode: "standard" },
                  `${tr(arenaSectionLabel(server, id))}: ${standardWord(server).toLowerCase()}`,
                )
            : undefined,
          ...extra.menu,
        }}
      >
        {body}
      </V1HelpRow>
    );
  };
  const pageRow = (id, extra = {}) =>
    sectionRow(
      id,
      open === id ? <SectionPage inspector={embedded} tool={id} /> : true,
      extra,
    );

  /*
   * Вещи зала категорией: «×N», «⋯ → Скрыть / Показать», «Вернуть как было» одним шагом снимает убранное и свой облик (у оболочки —
   * и покраску стен по комнатам). Оболочка — «Покраска стен»: её не убирают, а красят по комнатам и материалам.
   */
  const categoryChanged = (category) =>
    category.keys.some((key) => removedSet.has(key) || lookKeys.has(key)) ||
    (category.id === "shell" &&
      Object.values(settings.shellPaint || {}).some(Boolean));
  const resetCategory = (category, title) =>
    commitServer(
      (at) => {
        const keys = new Set(category.keys);
        const next = {
          ...at,
          removed: (at.removed || []).filter((key) => !keys.has(key)),
        };
        if (at.items?.length)
          next.items = setArenaItemLook(at.items, category.keys, null);
        if (category.id === "shell") delete next.shellPaint;
        return next;
      },
      `${title}: ${standardWord(server).toLowerCase()}`,
    );
  const categoryRow = (category) => {
    const row = arenaV1ItemsRow(category.id);
    const shell = category.id === "shell";
    const gone = category.keys.filter((key) => removedSet.has(key));
    const live = category.removable.filter((key) => !removedSet.has(key));
    const changed = categoryChanged(category);
    const title = shell ? tr("Покраска стен") : tr(category.label);
    const hideable = category.removable.length > 0 && Boolean(items?.onRemove);
    return (
      <V1Row
        key={row}
        id={row}
        title={title}
        meta={
          shell
            ? tr("Стены, пол и потолок")
            : gone.length
              ? trFill("убрано {0}", gone.length)
              : null
        }
        thumb={shell ? <Wall /> : CATEGORY_ICONS[category.id] || <Shapes />}
        count={category.count}
        changed={changed}
        state={hideable && live.length === 0 ? "hidden" : null}
        menu={{
          onReset: changed ? () => resetCategory(category, title) : undefined,
          stock: hideable,
          hidden: live.length === 0,
          onHide:
            hideable && live.length
              ? () => items.onRemove(live, trFill("Слой выключен: {0}", title))
              : undefined,
          onShow:
            hideable && gone.length
              ? () => items.onRestore(gone, trFill("Слой включён: {0}", title))
              : undefined,
        }}
      >
        {open === row ? (
          <CategoryBody
            category={category}
            inspector={embedded}
            removedSet={removedSet}
            selected={selectedKeys.some(
              (key) => arenaV1CategoryOfKey(server, key) === category.id,
            )}
            pickedKey={pickedCategory === category.id ? pickedKey : null}
          />
        ) : (
          true
        )}
      </V1Row>
    );
  };

  /* Сколько слоёв правлено — для «Изменено: N»; «Вернуть всё» — прежнее «Как в игре» всей арены сервера. */
  const changedRows =
    [
      ...ARENA_SECTIONS[server].inside,
      ...ARENA_SECTIONS[server].outside,
    ].filter((id) => settings[id] && !arenaSectionIsStock(id, settings[id]))
      .length +
    arenaV1Categories(server).filter(categoryChanged).length +
    ((settings.emblems || []).length ? 1 : 0) +
    ((settings.models || []).length ? 1 : 0);
  const stock = arenasProjectIsStock(project);

  const objectsHidden =
    Boolean(settings.objects) &&
    ARENA_OBJECTS.every((item) => settings.objects[item.id] === "hide");
  const objectsAll = (state) =>
    Object.fromEntries(ARENA_OBJECTS.map((item) => [item.id, state]));
  const emblemKinds = (kind) =>
    (settings.emblems || []).filter((item) =>
      kind === "text" ? item.kind === "text" : item.kind !== "text",
    ).length;
  const ownModels = (settings.models || []).length;
  const mazeCaption = settings.mazeSign
    ? settings.mazeSign.mode === "text"
      ? normalizeEmblemText(settings.mazeSign.text).value.trim() ||
        "MAZE BANK ARENA"
      : settings.mazeSign.mode === "image"
        ? tr("Своя картинка")
        : "MAZE BANK ARENA"
    : "";

  const allSummary = [
    inside && hallColours.length ? tr("Весь зал одним цветом") : "",
    templates ? tr("Готовые арены") : "",
    inside && pictureSlots.length ? tr("Одна картинка на все полотна") : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={openRow}
      footer={
        <V1ResetBar
          changed={stock ? 0 : changedRows}
          onResetAll={stock ? undefined : inspector.onStandard}
        />
      }
    >
      <V1AllAtOnce
        summary={allSummary}
        applied={Boolean(hallColour || sharedPicture || templates?.current)}
      >
        {inside && hallColours.length ? (
          <V1Field label={tr("Весь зал одним цветом")}>
            <ColorSwatches
              label={tr("Весь зал одним цветом")}
              colours={ARENA_SWATCHES}
              auto={ARENA_STANDARD_LABELS[server]}
              value={hallColour}
              onChange={paintHall}
            />
          </V1Field>
        ) : null}
        {templates ? (
          <V1Gallery
            label={tr("Готовые арены")}
            items={ARENA_TEMPLATES.map((item) => ({
              id: item.id,
              label: tr(item.label),
              title:
                templates.busy === item.id
                  ? tr("Кладём картинки шаблона…")
                  : tr(item.description),
              image: arenaTemplatePicture(item.id, "screen").url,
              disabled: Boolean(templates.busy),
            }))}
            value={templates.current || null}
            onChange={(id) => {
              const template = ARENA_TEMPLATES.find((item) => item.id === id);
              if (template) templates.onApply(template);
            }}
          />
        ) : null}
        {inside && pictureSlots.length ? (
          <>
            <PictureInput
              inputRef={pictureRef}
              label={tr("Одна картинка на все полотна")}
              onFile={takePicture}
            />
            <V1Gallery
              label={tr("Одна картинка на все полотна")}
              own={{
                label: tr("Своя картинка"),
                onClick: () => pictureRef.current?.click(),
              }}
              items={ARENA_TEMPLATES.map((item) => ({
                id: item.id,
                label: tr(item.label),
                title: tr(item.description),
                image: arenaTemplatePicture(item.id, "banner").url,
                disabled: Boolean(pictureBusy),
              }))}
              value={sharedTemplate}
              onChange={pickBanner}
            />
          </>
        ) : null}
      </V1AllAtOnce>
      <V1Divider />
      {inside ? (
        <>
          <V1Group title={tr("Зал")}>
            {HALL.filter(has).map((id) => pageRow(id, { colour: true }))}
            {has("lights")
              ? sectionRow(
                  "lights",
                  open === "lights" ? (
                    <ColourBody
                      id="lights"
                      server={server}
                      settings={settings.lights}
                      label="Цвет"
                      onSection={onSection}
                    />
                  ) : (
                    true
                  ),
                  { colour: true },
                )
              : null}
            {stampPanel ? (
              <V1HelpRow
                id="patterns"
                title={tr("Узоры")}
                meta={tr("Узор щелчком по части модели")}
                thumb={SECTION_ICONS.patterns}
              >
                {open === "patterns" ? stampPanel : true}
              </V1HelpRow>
            ) : null}
            {categories
              .filter((category) => category.id === "shell")
              .map(categoryRow)}
          </V1Group>
          <V1Group title={tr("Предметы")}>
            {has("seats")
              ? sectionRow(
                  "seats",
                  settings.seats.mode !== "hidden" ? (
                    open === "seats" ? (
                      <SeatsBody
                        server={server}
                        settings={settings.seats}
                        onSection={onSection}
                      />
                    ) : (
                      true
                    )
                  ) : null,
                  {
                    colour: settings.seats.mode !== "hidden",
                    meta:
                      settings.seats.mode === "hidden"
                        ? tr("Убрано")
                        : server === "gta5rp"
                          ? tr(
                              arenaChairVariants().find(
                                (item) =>
                                  item.id ===
                                  (settings.seats.model || "stadium"),
                              )?.label || "Стадионное",
                            )
                          : lookWord(server, settings.seats),
                  },
                )
              : null}
            {has("objects")
              ? sectionRow(
                  "objects",
                  open === "objects" ? (
                    <ObjectsBody
                      server={server}
                      settings={settings.objects}
                      onSection={onSection}
                    />
                  ) : (
                    true
                  ),
                  {
                    title: "Торговые автоматы и банкоматы",
                    meta: objectsHidden
                      ? tr("Убрано")
                      : ARENA_OBJECTS.filter(
                          (item) => settings.objects[item.id] !== "hide",
                        )
                          .map((item) => tr(item.label))
                          .join(" · "),
                    /* «⋯ → Скрыть» — все виды разом (по одному — строками внутри); «Показать» — все обратно. */
                    menu: {
                      stock: true,
                      hidden: objectsHidden,
                      onHide: () =>
                        onSection(
                          "objects",
                          objectsAll("hide"),
                          `${tr("Торговые автоматы")}: ${tr("убрать")}`,
                        ),
                      onShow: () =>
                        onSection(
                          "objects",
                          objectsAll("show"),
                          `${tr("Торговые автоматы")}: ${tr("показать")}`,
                        ),
                    },
                  },
                )
              : null}
            {has("star")
              ? sectionRow(
                  "star",
                  open === "star" ? (
                    <StarBody
                      server={server}
                      settings={settings.star}
                      onSection={onSection}
                      onNotice={onNotice}
                      focused={inspector.focus === "star"}
                      onFocus={(on) => inspector.onFocus?.(on ? "star" : null)}
                    />
                  ) : (
                    true
                  ),
                  {
                    meta:
                      settings.star.mode === "image" &&
                      settings.star.image?.asset
                        ? settings.star.image.name || tr("Своя картинка")
                        : lookWord(server, settings.star),
                  },
                )
              : null}
            {has("exits")
              ? sectionRow(
                  "exits",
                  open === "exits" ? (
                    <ColourBody
                      id="exits"
                      server={server}
                      settings={settings.exits}
                      label="Цвет знаков"
                      onSection={onSection}
                    />
                  ) : (
                    true
                  ),
                  { colour: true },
                )
              : null}
            {categories
              .filter((category) => category.id !== "shell")
              .map(categoryRow)}
          </V1Group>
          <V1Group title={tr("Картинки и надписи")}>
            {["posters", "signs", "screens", "logos"]
              .filter(has)
              .map((id) => pageRow(id))}
          </V1Group>
        </>
      ) : (
        <>
          <V1Group title={tr("Фасад")}>
            {["facade", "plaza"]
              .filter(has)
              .map((id) => pageRow(id, { colour: true }))}
            {stampPanel ? (
              <V1HelpRow
                id="patterns"
                title={tr("Узоры")}
                meta={tr("Узор щелчком по части модели")}
                thumb={SECTION_ICONS.patterns}
              >
                {open === "patterns" ? stampPanel : true}
              </V1HelpRow>
            ) : null}
          </V1Group>
          <V1Group title={tr("Картинки и надписи")}>
            {sections.includes("emblem") ? (
              <V1HelpRow
                id="emblem"
                title={tr("Эмблемы фасада")}
                meta={tr("Свои картинки на фасаде")}
                thumb={SECTION_ICONS.emblem}
                changed={emblemKinds("image") > 0}
              >
                {open === "emblem" ? (
                  <SectionPage inspector={embedded} tool="emblem" />
                ) : (
                  true
                )}
              </V1HelpRow>
            ) : null}
            {sections.includes("emblem") ? (
              <V1HelpRow
                id="text"
                title={tr("Текст")}
                meta={tr("Надписи фасада")}
                thumb={SECTION_ICONS.text}
                changed={emblemKinds("text") > 0}
              >
                {open === "text" ? (
                  <SectionPage inspector={embedded} tool="text" textPage="" />
                ) : (
                  true
                )}
              </V1HelpRow>
            ) : null}
            {has("mazeSign")
              ? sectionRow(
                  "mazeSign",
                  open === "mazeSign" ? (
                    <SectionPage inspector={embedded} tool="mazeSign" />
                  ) : (
                    true
                  ),
                  {
                    title: "Название арены",
                    meta: <span data-audit-ignore="caps">{mazeCaption}</span>,
                  },
                )
              : null}
            {["outLogos", "outBanners"].filter(has).map((id) => pageRow(id))}
          </V1Group>
        </>
      )}
      <V1Group title={tr("Модели")}>
        {inside && has("replace")
          ? pageRow("replace", { meta: tr("Модели целиком") })
          : null}
        {modelsPanel && (ownModels > 0 || open === "models") ? (
          <V1HelpRow
            id="models"
            title={tr("Свои модели")}
            thumb={SECTION_ICONS.models}
            changed={ownModels > 0}
          >
            {open === "models" ? modelsPanel : true}
          </V1HelpRow>
        ) : null}
        {modelsPanel && open !== "models" ? (
          <V1AddRow
            icon={<Plus aria-hidden="true" />}
            label={tr("Добавить свою модель или картинку")}
            onClick={() => openRow("models")}
          />
        ) : null}
      </V1Group>
    </V1Layers>
  );
}
