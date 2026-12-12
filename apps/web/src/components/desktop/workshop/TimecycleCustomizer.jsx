/*
 * Таймциклы: небо всего острова одним видом.
 *
 * Человек не выбирает ни погоду, ни регион, ни параметр файла. Он листает
 * сутки лентой над кадром, выбирает время — этот час, часть суток или все
 * часы — и говорит, каким оно должно быть: какое небо, солнце, луна, облака.
 * Дальше — какие облака вообще бывают и какую погоду он хочет видеть. С
 * готовых видов начинают.
 *
 * Правка — это вид (`look.js`), а не числа: он раскладывается на все
 * семнадцать файлов погоды, оба региона, weather.xml и облака при установке
 * (`compile-look.js` в главном процессе). Кадр считается тем же кодом от
 * ясного дня игрока, поэтому показывает ровно то, что уедет в игру.
 *
 * Раскладка — мастерская «как в Photoshop» (владелец, 03.10.2026): время,
 * небо, светила, облака, картинка, погода, радуга и готовые виды —
 * инструменты слева, справа — настройки взятого, небо — на весь кадр, лента
 * суток — полосой органов поверх него.
 */

import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  Cloud,
  CloudFog,
  CloudRain,
  Image,
  Moon,
  Mountains,
  PaintBucket,
  Rainbow,
  Snowflake,
  Sun,
  Swatches,
  Trash,
} from "../../ui/icons.jsx";
import {
  ALL_SLOTS,
  ATMOSPHERE_PRESETS,
  PREVIEW_WEATHER,
  appliedMoonBody,
  TIMECYCLE_SAMPLES,
  createLook,
  createProject,
  findWeather,
  isNightSlot,
  lookNeedsCloudHatFile,
  normalizeLook,
  slotIsNeutral,
  parseKeyframeXml,
  parseProject,
  patchSlots,
  projectIsEmpty,
  rainbowShowcaseHour,
  rainbowSkyStops,
  referenceKeyframeDocument,
  resolveSampleBlend,
  serializeProject,
  setCloudTemplate,
  setCloudTypes,
  setRainbow,
  setWeatherToggle,
  setCycle,
  setEternalWeather,
  setChameleonWeather,
  setAtmosphere,
  setAurora,
  setComet,
  setCloudSize,
  setLight,
  setMoonBody,
  setSnowMode,
  setSnowGround,
  setSnowGroundColour,
  setSnowfall,
  setStarSheet,
  slotGroup,
  WEATHER_TOGGLE_IDS,
} from "@modovik/timecycle";
import {
  applyTimecycleCustomization,
  chooseGameInstallation,
  detectInstallations,
  hasDesktopBridge,
  listSkySources,
  readSkyBases,
  sanitizeDesktopErrorMessage,
  setSkyRainbow,
  setSkyGroundSnow,
  skyGroundSnowCurrent,
  skyInstallerCurrent,
  takeSkySource,
} from "../../../api.js";
import { pickLegacy } from "../../../features/workshop/install-queue/game-root.js";
import { readInstallRecord, useInstallRecord } from "../../../features/workshop/useInstallRecord.js";
import {
  authorFilesNote,
  authorFilesRequest,
  killEffectFromRecord,
  withAuthorFailure,
  withAuthorNote,
} from "../../../features/workshop/work-install/part-author-files.js";
import {
  REPLACING_INSTALL_STEPS,
  applyWorkshopWork,
  useWorkshopApplyButton,
  workSignature,
} from "../../../features/workshop/install-queue/index.js";
import { installEditorWork } from "../../../features/workshop/install-queue/tasks/editor-work.js";
import {
  WorksStoreError,
  linkedEditorWork,
  saveEditorWorkToWorks,
  unlinkEditorWork,
} from "../../../features/workshop/works/workshop-works.js";
import { skyCode } from "../../../features/workshop/works/work-transfer.js";
import { useWorkActions } from "../../../features/workshop/works/useWorkActions.jsx";
import { useRememberedState } from "../../../section-memory.js";
import { useRailGroups } from "../../ui/useRailGroups.jsx";
import Button from "../../ui/Button.jsx";
import EditorActions from "../../ui/EditorActions.jsx";
import EditorShell from "../../ui/EditorShell.jsx";
import SkyStage from "./SkyStage.jsx";
import { StageNote } from "../../ui/StageOverlay.jsx";
import { cameraGuide } from "../../../features/workshop/model-stage/stage-camera.js";
import SkyInspector, { CycleSection } from "./sky/SkyInspector.jsx";
import GameSky, { skySourceTitle } from "./sky/GameSky.jsx";
import SkyPresets from "./sky/SkyPresets.jsx";
import TimecycleLayersV1, { SKY_ROW_TOOL, TimecycleScopeTabs, skyRowIsHourly, skyRowOfTool } from "./sky/TimecycleLayersV1.jsx";
import { workshopV1Enabled } from "../../../features/workshop/workshop-v1/enabled.js";
import {
  cloudTemplateAvailable,
  parseCloudBases,
  previewBand,
  previewClouds,
  previewDocument,
  previewProject,
  previewState,
} from "./sky/sky-preview.js";
import { isCalm, previewConditions, previewWeatherPlan, snowConditions, snowToolFocus } from "./sky/sky-weather.js";
import { useCloudHatSheets, useCloudHats } from "./sky/cloud-hat-data.js";
import { refreshOutdatedSkyRainbow } from "./sky/sky-rainbow-refresh.js";
import { useOwnClouds } from "./sky/useOwnClouds.js";
import {
  useAtmosphereThumbnails,
  useCloudTemplateThumbnails,
  useCloudTypeThumbnails,
} from "./sky/sky-thumbnails.js";
import useSkyTextures from "./useSkyTextures.js";
import useBodyMoon from "./useBodyMoon.js";
import { MOON_HOUR, moonAim } from "./sky/sky-aim.js";
import useSkyImagePixels from "../../../features/workshop/sky-image/useSkyImagePixels.js";
import { useSkyHistory } from "./useSkyHistory.js";
import useHistoryKeys from "../../../hooks/useHistoryKeys.js";
import { tr, useUiLanguage } from "../../../locales/ui.js";
import { skyDoneTextFor } from "./sky/sky-copy.js";

/*
 * Квартал из игры (задача 4Б ТЗ 18.10.2026): кадр с настоящим куском карты тянет three.js и разбор секции,
 * поэтому грузится отдельным куском и только когда игра подключена.
 */
const SkyBlockStage = lazy(() => import("../../../features/workshop/timecycle-block/SkyBlockStage.jsx"));
import { QUARTER_FAR, QUARTER_FLIGHT, quarterWorld } from "../../../features/workshop/timecycle-block/block-quarter.js";

/* Пробный мир за краем квартала (`?tcworld=abyss|black|gray` или `localStorage astral.tcworld`, только dev-сервер): круг с бездной, круг с чёрной пустотой или дальний мир серой сеткой; решение, каким ему быть, — за ведущей и владельцем. */
const TRIAL_WORLD = (() => {
  if (!import.meta.env?.DEV || typeof window === "undefined") return {};
  let stored = null;
  try {
    stored = window.localStorage.getItem("astral.tcworld");
  } catch {
    stored = null;
  }
  const look = new URLSearchParams(window.location.search).get("tcworld") || stored;
  if (look === "abyss" || look === "black") return { volume: quarterWorld(look) };
  if (look === "gray") return { farWorld: QUARTER_FAR };
  return {};
})();

const STORAGE_KEY = "astral.timecycle.project.v1";
/*
 * Стоит ли радуга в игре. Радуга — отдельный файл, и черновик без неё ещё не
 * значит, что её нет в игре: выключенную в черновике радугу снимает
 * «Применить», даже если в остальном небо как в игре.
 */
const RAINBOW_KEY = "astral.timecycle.rainbow.v1";
/* То же для «Снега на земле»: он стоит в игре отдельно от неба (шейдер в `update2.rpf`). */
const SNOW_GROUND_KEY = "astral.timecycle.snow-ground.v1";

function readFlag(key) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(key, on) {
  try {
    if (on) window.localStorage.setItem(key, "1");
    else window.localStorage.removeItem(key);
  } catch {
    /* приватный режим — флаг живёт до закрытия окна */
  }
}

const readRainbowFlag = () => readFlag(RAINBOW_KEY);
const writeRainbowFlag = (on) => writeFlag(RAINBOW_KEY, on);
const readSnowGroundFlag = () => readFlag(SNOW_GROUND_KEY);
const writeSnowGroundFlag = (on) => writeFlag(SNOW_GROUND_KEY, on);
/* Ключ записи установки — он же ключ работы в очереди применения: пока небо
   ждёт очереди или ставится, второго «Применить» у него нет. */
const TIMECYCLE_INSTALL_KEY = "astral.timecycle.install.v1";
/* Запись установки килл-эффекта: его ключи ложатся поверх файлов автора части (большой режим). */
const KILL_EFFECT_INSTALL_KEY = "astral.kill-effect.install.v1";

/* Большой режим: работа, открытая из части каталога, ставится вместе с нетронутыми файлами автора (`part-author-files.js`). */
async function installWithAuthorFiles(payload) {
  const request = authorFilesRequest(linkedEditorWork("sky")?.partOrigin);
  const killEffect = request.partOrigin ? killEffectFromRecord(readInstallRecord(KILL_EFFECT_INSTALL_KEY)) : null;
  const result = await withAuthorFailure(
    applyTimecycleCustomization({
      ...payload,
      ...request,
      ...(killEffect ? { killEffect } : {}),
    }),
  );
  return { ...result, authorNote: authorFilesNote(result?.authorFiles) };
}

/*
 * Инструменты неба. Цифры — горячие клавиши, как у остальных кадров
 * мастерской. «Свет мира» — в «Небе» (он задуман парой к яркости неба),
 * блики объектива — у «Солнца», «Сутки» (как в игре, вечный день, вечная
 * ночь) — в «Шаблонах».
 *
 * Отдельного инструмента «Время» нет (ТЗ 03.10): какие часы править —
 * этот час, часть суток или все — выбирают сверху панели любого инструмента,
 * где правка зависит от часа, и не нужно возвращаться за этим в другое место.
 */
const SKY_TOOLS = Object.freeze([
  {
    id: "sky",
    label: "Небо",
    icon: <PaintBucket />,
    shortcut: "1",
    group: "look",
    note: "Цвет и яркость неба, свет на город",
    hint: "Часы листайте лентой над кадром, а какие правятся — этот, часть суток или все — выбирайте сверху панели. Небо — плиткой: кадр покажет его сразу",
  },
  {
    id: "sun",
    label: "Солнце",
    icon: <Sun />,
    shortcut: "2",
    group: "look",
    note: "Цвет, размер, яркость и блики",
    hint: "Солнце правят днём — лента сама встанет на полдень, если сейчас ночь",
  },
  {
    id: "moon",
    label: "Луна и звёзды",
    icon: <Moon />,
    shortcut: "3",
    group: "look",
    note: "Луна и звёзды ночного неба",
    hint: "Луну и звёзды правят ночью — лента сама встанет на полночь, если сейчас день",
  },
  {
    id: "clouds",
    label: "Облака",
    icon: <Cloud />,
    shortcut: "4",
    group: "look",
    note: "Какие облака бывают, сколько их и какого цвета",
    hint: "Отмеченные облака будут в вашем небе во все часы. Щелчок по отмеченной плитке покажет её в кадре, второй — снимет",
  },
  {
    id: "picture",
    label: "Свет и картинка",
    icon: <Image />,
    shortcut: "5",
    group: "look",
    note: "Яркость, насыщенность, дымка, жёсткость света, тени, ветер",
    hint: "Ползунки правят выбранные часы; 0 и 100 % — как в игре",
  },
  {
    id: "weather",
    label: "Погода",
    icon: <CloudRain />,
    shortcut: "6",
    group: "day",
    note: "Какая погода бывает в игре",
    hint: "Выключенная погода становится вашим ясным днём — без капель, луж и тумана",
  },
  {
    id: "rainbow",
    label: "Радуга",
    icon: <Rainbow />,
    shortcut: "7",
    group: "day",
    note: "Одна радуга на востоке — в те часы, что выберете",
    hint: "Включите радугу — лента встанет на час, когда её видно",
  },
  /* Временная вкладка (3.12): снег целиком и вид падающих хлопьев. */
  {
    id: "snow",
    label: "Снег",
    icon: <Snowflake />,
    shortcut: "0",
    group: "day",
    note: "Падающий снег и метель",
    hint: "Снег можно выключить или оставить навсегда; ниже — цвет и густота хлопьев и видимость в метель",
  },
  /* 10.12 (слово владельца): лежащий снег — на земле, крышах и дорогах; убрать, ослабить, перекрасить, снять. Без цифры: все заняты. */
  {
    id: "ground-snow",
    label: "Снег на земле",
    icon: <Mountains />,
    group: "day",
    note: "Лежащий снег: убрать, ослабить, перекрасить",
    hint: "Снег на земле включает сервер или игра; здесь — сила покрова и цвет. «Поставить в игру» и «Снять из игры» работают сразу",
  },
  {
    id: "atmosphere",
    label: "Атмосфера",
    icon: <CloudFog />,
    shortcut: "9",
    group: "day",
    note: "Туман, дымка, лучи света и видимость",
    hint: "Готовая атмосфера — одним щелчком, ползунки правят её. Работает при любой погоде, в том числе серверной",
  },
  {
    id: "templates",
    label: "Шаблоны",
    icon: <Swatches />,
    shortcut: "8",
    group: "ready",
    note: "Сутки и готовые виды неба",
    hint: "Сверху — сутки: как в игре, вечный день или вечная ночь. Готовый вид меняет небо суток и облака целиком; выключатели погоды остаются",
  },
]);

/*
 * Колонка по группам (ТЗ 22.10.2026, п. B): восемь значков — три. «Небо» (небо, солнце, луна и звёзды, облака, картинка),
 * «Погода» (погода, радуга, снег), «Шаблоны». Прежние инструменты остаются: панели, цифры 1–7 (каждая открывает свой пункт),
 * запись timecycle:tool.
 */
const SKY_RAIL = Object.freeze([
  { id: "heavens", ids: ["sky", "sun", "moon", "clouds", "picture"], label: "Небо", icon: <PaintBucket />, group: "look" },
  { id: "wx", ids: ["weather", "rainbow", "snow", "ground-snow"], label: "Погода", icon: <CloudRain />, group: "day" },
  { id: "air", ids: ["atmosphere"], label: "Атмосфера", icon: <CloudFog />, group: "day" },
]);

/* Управление кадром — строка внизу слева (`EditorStageGuide`). Мышь — та же,
   что у 3D-кадров мастерской, только без полёта: глаз стоит в городе. */
const SKY_GUIDE = Object.freeze([
  { keys: "ЛКМ", text: "осмотреться" },
  { keys: "Колесо", text: "приближение" },
  { keys: "2×ЛКМ", text: "вид по умолчанию" },
  { keys: ["Ctrl", "Z"], text: "отменить" },
]);

/* Куда ставить ленту, когда правят светило, которого в выбранные часы не
   видно: солнце — в полдень, луну — в полночь. */
const LIGHT_HOURS = Object.freeze({ sun: 12, moon: 0 });

/** Ближайший опорный кадр к часу — его и правят, когда правят «этот час». */
function nearestSlot(hour) {
  const normalized = ((Number(hour) % 24) + 24) % 24;
  let best = 0;
  let distance = Infinity;
  for (const sample of TIMECYCLE_SAMPLES) {
    const direct = Math.abs(sample.hour - normalized);
    const gap = Math.min(direct, 24 - direct);
    if (gap < distance) {
      best = sample.index;
      distance = gap;
    }
  }
  return best;
}

function restoreProject() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored ? parseProject(stored) : createProject();
  } catch {
    return createProject();
  }
}

/* Короткий отпечаток текста: ключ плиток не должен быть самим файлом. */
function fingerprint(text) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${text.length.toString(36)}-${(hash >>> 0).toString(36)}`;
}

/* Итог установки одной строкой: сколько файлов неба и что с радугой. */
function skyDoneText(result, language) {
  const files = result?.files?.length || 0;
  const rainbow = result?.rainbow?.status;
  const rainbowText =
    rainbow === "installed"
      ? tr("радуга — отдельным файлом")
      : rainbow === "removed"
        ? tr("радуга снята")
        : "";
  return skyDoneTextFor(language, files, rainbowText);
}

export default function TimecycleCustomizer({ onExit, onNotice }) {
  const language = useUiLanguage();
  /* Как человек смотрел на небо — переживает уход в соседний раздел. Сама
     правка лежит в `astral.timecycle.project.v1`. */
  const [hour, setHour] = useRememberedState("timecycle:hour", 12);
  /* Для снимков окна (dev-сервер): час ставится из страницы, `window.__astralTimecycleHour(19.5)`. */
  useEffect(() => {
    if (!import.meta.env?.DEV) return undefined;
    window.__astralTimecycleHour = setHour;
    return () => {
      delete window.__astralTimecycleHour;
    };
  }, [setHour]);
  const [scope, setScope] = useRememberedState("timecycle:scope", "hour");
  const [remembered, setTool] = useRememberedState("timecycle:tool", "sky");
  /* Прежняя память могла хранить «Время»: такого инструмента больше нет. */
  const tool = SKY_TOOLS.some((item) => item.id === remembered)
    ? remembered
    : "sky";
  const history = useSkyHistory(restoreProject);
  const project = history.state;
  const look = useMemo(() => normalizeLook(project.look), [project.look]);
  const installRecord = useInstallRecord(TIMECYCLE_INSTALL_KEY);

  const commit = useCallback(
    (update, label = null) =>
      history.commit(
        (current) => ({
          ...current,
          look: update(normalizeLook(current.look)),
        }),
        label,
      ),
    [history],
  );

  /* --- Игра и её небо --- */

  const [gameRoot, setGameRoot] = useState("");
  const [bases, setBases] = useState(null);
  const [baseFailure, setBaseFailure] = useState("");
  /* Новая установка меняет живые файлы: основу читаем заново. */
  const [basesRead, setBasesRead] = useState(0);

  // Папку игры редактор находит сам — правилом установки (`pickLegacy`): выбранная в окне, её вторая папка, первая Legacy.
  useEffect(() => {
    let cancelled = false;
    detectInstallations()
      .then((games) => {
        if (cancelled) return;
        const legacy = pickLegacy(Array.isArray(games) ? games : []);
        if (legacy) setGameRoot(legacy.path);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!gameRoot) return undefined;
    let cancelled = false;
    readSkyBases({ gameRoot })
      .then((result) => {
        if (cancelled) return;
        setBases(result?.timecycles ? result : null);
        setBaseFailure("");
      })
      .catch((error) => {
        if (!cancelled) setBaseFailure(sanitizeDesktopErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [gameRoot, basesRead]);
  const liveDiffers = bases?.liveDiffers === true;

  /* Небо, которое уже стоит в игре (NVE, coreFx, сборка сервера): плитки
     «Взять из своей игры». Список — только чтение, без игры его нет. */
  const [skySources, setSkySources] = useState([]);
  const [takingSource, setTakingSource] = useState(false);
  useEffect(() => {
    if (!gameRoot) {
      setSkySources([]);
      return undefined;
    }
    let cancelled = false;
    listSkySources({ gameRoot })
      .then((result) => {
        if (!cancelled) setSkySources(Array.isArray(result) ? result : []);
      })
      .catch(() => {
        if (!cancelled) setSkySources([]);
      });
    return () => {
      cancelled = true;
    };
  }, [gameRoot]);

  const onTakeSource = useCallback(
    async (source) => {
      setTakingSource(true);
      try {
        const result = await takeSkySource({ gameRoot, id: source.id });
        /* Проект приходит через мост — открывается тем же разбором, что и
           черновик: чужая правка не должна обойти границы схемы. */
        const taken = parseProject(JSON.stringify(result.project));
        history.commit(() => taken, "game-sky");
        onNotice?.(`${tr("Небо взято из вашей игры:")} ${skySourceTitle(source)}`);
      } catch (error) {
        onNotice?.(sanitizeDesktopErrorMessage(error));
      } finally {
        setTakingSource(false);
      }
    },
    [gameRoot, history, onNotice],
  );

  /*
   * Основа кадра — ясный день игрока. Без игры — эталон Astral, и кадр
   * говорит об этом прямо.
   */
  const gameBase = bases?.timecycles?.[PREVIEW_WEATHER]?.xml || "";
  const baseDocument = useMemo(() => {
    if (!gameBase) return referenceKeyframeDocument(PREVIEW_WEATHER);
    try {
      return parseKeyframeXml(gameBase);
    } catch {
      return referenceKeyframeDocument(PREVIEW_WEATHER);
    }
  }, [gameBase]);
  const fromGame = Boolean(gameBase) && baseDocument.source !== "reference";
  const baseKey = useMemo(
    () => (fromGame ? fingerprint(gameBase) : "reference"),
    [fromGame, gameBase],
  );
  const sky = useSkyTextures(gameRoot);
  /* Небесное тело вместо луны: картинка рисуется кодом и подменяет луну игры в кадре (`useBodyMoon`). */
  const stageImages = useBodyMoon(sky.images, appliedMoonBody(look.moonBody), look.starSheet, useSkyImagePixels(look.moonBody).images);

  /* --- Кадр --- */

  const skyDocument = useMemo(
    () => previewDocument(baseDocument, project),
    [baseDocument, project],
  );
  const preview = useMemo(
    () => previewProject(skyDocument, look),
    [skyDocument, look],
  );

  /*
   * Погода кадра (`sky-weather.js`): вечная погода, последний нажатый
   * выключатель или ясный день. Небо, свет и облака — того типа, который
   * соберёт установка; осадки, туман и молния — подсказка кадра.
   */
  const [weatherFocus, setWeatherFocus] = useState(null);
  /* Пока открыт «Снег», кадр показывает снежную погоду, даже если выключателей не касались. */
  const frameFocus = tool === "snow" || tool === "ground-snow" ? snowToolFocus(look, weatherFocus) : weatherFocus;
  const weatherPlan = useMemo(() => previewWeatherPlan(look, frameFocus), [look, frameFocus]);
  const weatherBase = weatherPlan.base;
  const weatherMode = weatherPlan.mode;
  /* Разобранные файлы погод живут, пока та же база игры: щёлкать выключатели туда-сюда надо без нового разбора. */
  const documentCache = useRef({ bases: null, parsed: new Map() });
  const frameBase = useMemo(() => {
    if (documentCache.current.bases !== bases) documentCache.current = { bases, parsed: new Map() };
    const parsed = documentCache.current.parsed;
    if (weatherBase !== PREVIEW_WEATHER) {
      let document = parsed.get(weatherBase) || null;
      const xml = bases?.timecycles?.[weatherBase]?.xml || "";
      if (!document && xml) {
        try {
          document = parseKeyframeXml(xml);
          parsed.set(weatherBase, document);
        } catch {
          document = null;
        }
      }
      /* Игры нет или файла погоды в ней нет — эталон Astral этого типа; у типа без эталона кадр остаётся ясным днём. */
      if (!document && !xml) {
        try {
          document = referenceKeyframeDocument(weatherBase);
        } catch {
          document = null;
        }
      }
      if (document) {
        /* Хеллоуинских дождя и снега пакет не знает (`findWeather`): ключом правок кадра служит хеллоуин, а прежних правок старой работы у них быть не может. */
        const known = Boolean(findWeather(weatherBase));
        return { id: weatherBase, key: known ? weatherBase : "HALLOWEEN", known, mode: weatherMode, document };
      }
    }
    return { id: PREVIEW_WEATHER, key: PREVIEW_WEATHER, known: true, mode: "look", document: baseDocument };
  }, [weatherBase, weatherMode, baseDocument, bases]);
  const frameClear = frameBase.id === PREVIEW_WEATHER;
  const frameDocument = useMemo(
    () => (frameClear ? skyDocument : previewDocument(frameBase.document, frameBase.known ? project : null, frameBase.key)),
    [frameClear, frameBase, skyDocument, project],
  );
  const framePreview = useMemo(
    () => (frameClear ? preview : previewProject(frameDocument, look, frameBase.key, frameBase.mode)),
    [frameClear, frameDocument, frameBase, preview, look],
  );
  const state = useMemo(
    () => previewState(frameDocument, framePreview, hour, frameBase.key),
    [frameDocument, framePreview, hour, frameBase.key],
  );
  const band = useMemo(
    () => previewBand(frameDocument, framePreview, frameBase.key),
    [frameDocument, framePreview, frameBase.key],
  );
  const conditions = useMemo(() => {
    const found = previewConditions(weatherBase);
    return isCalm(found) ? null : snowConditions(found, look.snowfall, look.snowGround, look.snowGroundColour);
  }, [weatherBase, look.snowfall, look.snowGround, look.snowGroundColour]);
  /* Радуга в кадре светит по ступеням того же неба, что в кадре: ночью —
     тусклой, как поставит игра (`rainbow-light.js`). */
  const rainbowOn = look.weather.rainbow === true;
  const rainbowStops = useMemo(
    () =>
      rainbowOn
        ? rainbowSkyStops({
            document: skyDocument,
            project: preview,
            weather: PREVIEW_WEATHER,
          })
        : null,
    [rainbowOn, skyDocument, preview],
  );
  const rainbowView = useMemo(
    () => (rainbowOn ? { ...look.rainbow, skyStops: rainbowStops } : null),
    [rainbowOn, look.rainbow, rainbowStops],
  );

  /*
   * Облачные шапки игры в кадре: какие облака и как они освещены в этот час.
   * Показывается та, что человек выбрал последней, — щелчок по плитке сразу
   * отвечает картинкой.
   */
  const [cloudFocus, setCloudFocus] = useState(null);
  /* Участок кадра под группой ползунков, на которую навели (`sky-focus.js`). */
  const [skyFocus, setSkyFocus] = useState(null);
  const cloudBases = useMemo(() => parseCloudBases(bases), [bases]);
  const hats = useCloudHats(gameRoot);
  const cloudPlan = useMemo(
    () => ({ base: frameBase.id, mode: frameBase.mode }),
    [frameBase.id, frameBase.mode],
  );
  /* Те же шапки — плиткам: готовым видам и видам облаков. */
  const cloudScene = useMemo(
    () =>
      hats && cloudBases
        ? { key: `hats-${baseKey}`, hats, gameRoot, parsed: cloudBases }
        : null,
    [hats, cloudBases, baseKey, gameRoot],
  );
  /* Свои облака: ряд «Мои» и конструктор. Пока конструктор открыт, кадр показывает черновик — вид проекта с ним
     выбранным (`previewLook`), тем же путём, каким его потом запишет установка. */
  const ownClouds = useOwnClouds({ look, commit, cloudBases, cloudScene, document: baseDocument, baseKey });
  const clouds = useMemo(
    () => previewClouds(cloudBases, ownClouds.previewLook, cloudFocus, hour, cloudPlan),
    [cloudBases, ownClouds.previewLook, cloudFocus, hour, cloudPlan],
  );
  const hatSheets = useCloudHatSheets(gameRoot, hats, clouds?.layerFiles);
  const cloudThumbs = useCloudTypeThumbnails(cloudScene, baseDocument, baseKey);
  const templateThumbs = useCloudTemplateThumbnails(cloudScene, baseDocument, baseKey);
  /* Кадры готовых атмосфер: рисуются, пока открыт инструмент «Атмосфера» (22.11.2026). */
  const atmosphereThumbs = useAtmosphereThumbnails(ATMOSPHERE_PRESETS, skyDocument, baseKey, stageImages, cloudScene, tool === "atmosphere");
  /*
   * Готовое небо встаёт, только если у игрока есть для него место и его
   * слои (`cloudTemplateAvailable`). Без прочитанной игры плитки открыты:
   * вид — это только замысел, а собирает его установка по файлам игры.
   */
  const templateUnavailable = useCallback(
    (id) =>
      cloudBases && !cloudTemplateAvailable(cloudBases, id)
        ? tr("В вашей игре этим облакам нет места: облака заменил мод")
        : "",
    [cloudBases],
  );

  /* --- Что правят --- */

  const slot = nearestSlot(hour);
  const group = slotGroup(slot);
  const selection = useMemo(
    () =>
      scope === "all"
        ? [...ALL_SLOTS]
        : scope === "part"
          ? [...group.slots]
          : [slot],
    [scope, group, slot],
  );
  const hourLabel = TIMECYCLE_SAMPLES[slot].label;

  /*
   * Инструмент сам ставит ленту туда, где видно то, что он правит (как вид
   * кадра у ангара): солнце в выбранные часы под горизонтом — лента встаёт
   * на полдень, луны не видно — на полночь. Правится то, что в кадре.
   */
  const showLight = useCallback(
    (light) => setHour(LIGHT_HOURS[light]),
    [setHour],
  );
  /*
   * Взгляд на луну (27.11.2026): человек выбрал картинку вместо луны, а кадр смотрел мимо — луна стояла у края под лентой времени. Пока открыт
   * инструмент «Луна и звёзды» и в виде есть тело (своя картинка, Луна), на выбор тела и файла камера поворачивается на луну; луны в выбранный
   * час в небе нет — лента встаёт на полночь. Кнопка «Показать луну» делает то же в любую минуту. Один токен — один поворот: пока человек
   * смотрит куда хочет, камеру не тянут обратно (`sky-aim.js`).
   */
  /*
   * Прогон суток («Сутки» на ленте), который запустил человек, главнее взгляда на луну: пока он идёт, лента не трогается (прогон уступает любой чужой
   * правке часа и остановился бы), и камера встаёт на то место, где луна стоит в полночь, — ночью прогон проведёт луну через кадр.
   */
  const dayRunning = useRef(false);
  const onDayPlaying = useCallback((running) => {
    dayRunning.current = Boolean(running);
  }, []);
  const [aim, setAim] = useState(null);
  const showMoon = useCallback(() => {
    const running = dayRunning.current;
    const target = running ? moonAim(MOON_HOUR) : moonAim(hour);
    if (!running && target.hour !== hour) setHour(target.hour);
    setAim((previous) => ({
      yaw: target.yaw,
      pitch: target.pitch,
      token: (previous?.token ?? 0) + 1,
    }));
  }, [hour, setHour]);
  const showMoonRef = useRef(showMoon);
  showMoonRef.current = showMoon;
  const moonBody = appliedMoonBody(look.moonBody);
  const autoAimKey =
    tool === "moon" && moonBody
      ? `${moonBody.kind}:${moonBody.image?.id ?? ""}`
      : "";
  const lastAimKey = useRef("");
  useEffect(() => {
    if (autoAimKey && autoAimKey !== lastAimKey.current)
      showMoonRef.current();
    lastAimKey.current = autoAimKey;
  }, [autoAimKey]);
  const onTool = useCallback(
    (next) => {
      setTool(next);
      if (next === "sun" && selection.every((index) => isNightSlot(index)))
        showLight("sun");
      else if (next === "moon" && !selection.some((index) => isNightSlot(index)))
        showLight("moon");
    },
    [selection, setTool, showLight],
  );
  /* Новый вид мастерской (V1, только альфа): открытая строка слоёв выбирает прежний инструмент. */
  const v1 = workshopV1Enabled();
  const [v1Row, setV1Row] = useState(() => (v1 ? skyRowOfTool(tool) : null));
  const onV1Row = useCallback(
    (row) => {
      setV1Row(row);
      if (row && SKY_ROW_TOOL[row] !== tool) onTool(SKY_ROW_TOOL[row]);
    },
    [onTool, tool],
  );

  /*
   * Правка идёт в опорный кадр, а не в промежуточный час: игра хранит
   * тринадцать кадров. Если лента стоит между ними, она встаёт на тот, что
   * правят, — иначе человек смотрел бы на смесь двух кадров и видел бы
   * половину своей правки.
   */
  const settleOnSlot = useCallback(() => {
    const blend = resolveSampleBlend(hour).blend;
    const target = TIMECYCLE_SAMPLES[slot].hour;
    if (blend > 0.001 && Math.abs(hour - target) > 0.001) setHour(target);
  }, [hour, slot, setHour]);
  /* Часы правки из шапки окна (новый вид, V1): то же, что выбор часов в прежней панели. */
  const onScope = useCallback(
    (next) => {
      setScope(next);
      settleOnSlot();
    },
    [setScope, settleOnSlot],
  );

  const onPatch = useCallback(
    (patch, label) => {
      settleOnSlot();
      commit((current) => patchSlots(current, selection, patch), `slot:${label}:${selection.join(",")}`);
    },
    [commit, selection, settleOnSlot],
  );

  /*
   * Облака — на все сутки (владелец, 12.10.2026: «какие часы править — не
   * нужно»): «Сколько» и цвет ложатся во все тринадцать срезов, какой бы
   * охват ни стоял у неба. Ленту на опорный кадр не переставляем — правка во
   * всех кадрах, и смесь двух часов показывает её целиком.
   */
  const onPatchClouds = useCallback(
    (patch, label) =>
      commit((current) => patchSlots(current, ALL_SLOTS, patch), `slot:${label}:all`),
    [commit],
  );

  const onReset = useCallback(() => {
    const neutral = createLook().slots[0];
    commit((current) => patchSlots(current, selection, neutral));
  }, [commit, selection]);

  const chosenClouds = look.clouds.types;
  /* Какое из своих облаков в кадре — то же правило, что у `previewClouds`. */
  const shownCloud = chosenClouds?.length
    ? chosenClouds.includes(cloudFocus)
      ? cloudFocus
      : chosenClouds[0]
    : null;
  const onCloudTypes = useCallback(
    (types) => {
      const before = new Set(chosenClouds || []);
      const added = (types || []).find((id) => !before.has(id));
      if (added) setCloudFocus(added);
      commit((current) => setCloudTypes(current, types));
    },
    [commit, chosenClouds],
  );

  const onCloudTemplate = useCallback(
    (id) => commit((current) => setCloudTemplate(current, id), `clouds:template:${id}`),
    [commit],
  );

  /*
   * Радуга в кадре — сразу: включили её или сменили часы, а лента стоит там,
   * где радуги нет, — лента встаёт на её час. Иначе человек смотрел бы на
   * пустое небо и думал, что радуги не будет и в игре.
   */
  const showRainbow = useCallback(
    (settings) => {
      const target = rainbowShowcaseHour(settings, hour);
      if (target !== null) setHour(target);
    },
    [hour, setHour],
  );

  const onToggle = useCallback(
    (id, on) => {
      commit((current) => setWeatherToggle(current, id, on));
      /* Кадр показывает погоду нажатого выключателя (`sky-weather.js`). */
      if (WEATHER_TOGGLE_IDS.includes(id)) setWeatherFocus(id);
      if (id === "rainbow" && on) showRainbow(look.rainbow);
    },
    [commit, look.rainbow, showRainbow],
  );

  const onCycle = useCallback(
    (patch, label) => commit((current) => setCycle(current, patch), label),
    [commit],
  );

  const onEternal = useCallback(
    (id) => commit((current) => setEternalWeather(current, id), "weather:eternal"),
    [commit],
  );

  /* «Снег» (`snow.js`): режим целиком — теми же выключателями и вечной погодой; хлопья и видимость — по полям, `null` — как в игре. */
  const onSnowMode = useCallback(
    (mode, kind) => commit((current) => setSnowMode(current, mode, kind), "snow:mode"),
    [commit],
  );
  const onSnowfall = useCallback(
    (patch, label = "snowfall") => {
      commit((current) => setSnowfall(current, patch), label);
      /* Видимость заметнее всего в метель — кадр показывает её. */
      if (patch && "visibility" in patch) setWeatherFocus("blizzard");
    },
    [commit],
  );

  /* Снег на земле: `{ share }` — сила покрова, `{ colour }` — цвет. Кадр показывает снегопад, чтобы землю было видно. */
  const onSnowGround = useCallback(
    (patch) => {
      if (patch && "share" in patch) commit((current) => setSnowGround(current, patch.share), "snow:ground");
      if (patch && "colour" in patch) commit((current) => setSnowGroundColour(current, patch.colour), "snow:ground-colour");
      setWeatherFocus("snow");
    },
    [commit],
  );

  const onStarSheet = useCallback(
    (patch, label = "starSheet") => commit((current) => setStarSheet(current, patch), label),
    [commit],
  );

  /* Атмосфера: туман, дымка, лучи, видимость (`atmosphere.js`); патч — по полям, `null` — как в игре. */
  const onAtmosphere = useCallback(
    (patch, label = "atmosphere") => commit((current) => setAtmosphere(current, patch), label),
    [commit],
  );

  /* Северное сияние, ступень А (`aurora.js`): цвет, яркость, высота; `null` — сияния нет. */
  const onAurora = useCallback(
    (patch, label = "aurora") => commit((current) => setAurora(current, patch), label),
    [commit],
  );

  /* Комета (`comet.js`): выключатель, скорость пролёта, как часто, длина хвоста, цвет; раздел в окне — за `COMET_AVAILABLE`. */
  const onComet = useCallback(
    (patch, label = "comet") => commit((current) => setComet(current, patch), label),
    [commit],
  );

  /* Большие облака (`cloud-size.js`): размер, высота, скорость шапок. */
  const onCloudSize = useCallback(
    (patch, label = "cloudSize") => commit((current) => setCloudSize(current, patch), label),
    [commit],
  );

  /* Свет и картинка (`light.js`): жёсткость света, тени, лужи, резкость, виньетка, ветер. */
  const onLight = useCallback(
    (patch, label = "light") => commit((current) => setLight(current, patch), label),
    [commit],
  );

  const onMoonBody = useCallback(
    (patch, label = "moonBody") => commit((current) => setMoonBody(current, patch), label),
    [commit],
  );

  const onChameleon = useCallback(
    (on) => commit((current) => setChameleonWeather(current, on), "weather:chameleon"),
    [commit],
  );

  const onRainbow = useCallback(
    (patch, label = null, shownHour = null) => {
      const next = setRainbow(look, patch).rainbow;
      commit((current) => setRainbow(current, patch), label);
      if (shownHour !== null) setHour(shownHour + 0.5);
      else if (patch?.schedule) showRainbow(next);
    },
    [commit, look, setHour, showRainbow],
  );

  const onPreset = useCallback(
    (preset) => {
      /* Вид задаёт небо суток и облака; выключатели погоды — отдельный выбор
         человека, и готовый вид их не трогает. Длину суток («вечный день»,
         «вечная ночь») меняют только виды с суточным режимом и «Как в игре»:
         цветной вид не сбрасывает выбранные сутки. */
      commit((current) => {
        const next = normalizeLook(preset.look);
        const resetsCycle = preset.id === "vanilla" || next.cycle.mode !== "normal";
        /* Тело вместо луны и лист звёзд (21.11.2026) — выбор человека: цветной вид их не снимает, шаблон с Луной, планетой или настоящим небом ставит свои,
           «Как в игре» возвращает луну и звёзды игры. */
        const keeps = preset.id !== "vanilla";
        return {
          ...next,
          weather: current.weather,
          moonBody: next.moonBody ?? (keeps ? current.moonBody : null),
          starSheet: next.starSheet ?? (keeps ? current.starSheet : null),
          ...(resetsCycle ? {} : { cycle: current.cycle }),
        };
      }, null);
      onNotice?.(`${tr("Готовый вид:")} ${tr(preset.label.ru)}`);
    },
    [commit, onNotice],
  );

  /* --- Сохранение черновика и отмена --- */

  const projectRef = useRef(project);
  projectRef.current = project;
  const saveDraft = useCallback(() => {
    try {
      const current = projectRef.current;
      if (projectIsEmpty(current)) window.localStorage.removeItem(STORAGE_KEY);
      else window.localStorage.setItem(STORAGE_KEY, serializeProject(current));
    } catch {
      /* приватный режим браузера — сохранять некуда, редактор работает дальше */
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(saveDraft, 500);
    return () => window.clearTimeout(timer);
  }, [project, saveDraft]);

  useEffect(() => {
    window.addEventListener("beforeunload", saveDraft);
    return () => {
      window.removeEventListener("beforeunload", saveDraft);
      saveDraft();
    };
  }, [saveDraft]);

  useHistoryKeys(history);

  /* --- Мои работы --- */

  const sourceName = useRef("");
  const openedElsewhere = (name = "") => {
    sourceName.current = name;
    unlinkEditorWork("sky");
  };
  const empty = projectIsEmpty(project);
  const works = useWorkActions({
    kind: "sky",
    onNotice,
    linkedName: () => linkedEditorWork("sky")?.name || "",
    defaultName: () => sourceName.current,
    onSave: async ({ name, asNew }) => {
      if (projectIsEmpty(project)) throw new WorksStoreError("empty");
      const { work, created } = saveEditorWorkToWorks(
        "sky",
        serializeProject(project),
        { name, asNew },
      );
      sourceName.current = "";
      return { name: work.name, created };
    },
    onCopy: () =>
      skyCode(project, {
        name: linkedEditorWork("sky")?.name || sourceName.current,
      }),
    /* Код ложится шагом истории: «Отменить» возвращает своё небо. */
    onOpen: (result) => {
      const template = result.templates[0];
      history.commit(() => parseProject(template.state), null);
      openedElsewhere(template.name);
    },
  });

  function resetEverything() {
    /* Как в игре — и с её бликами: новое небо гасит их, и это уже правка («Есть изменения»). */
    history.commit(() => {
      const fresh = createProject();
      return { ...fresh, look: setWeatherToggle(fresh.look, "flares", true) };
    }, null);
    setWeatherFocus(null);
    openedElsewhere();
    onNotice?.(tr("Небо возвращено к игре"));
  }

  /* --- В игру --- */

  const installSignature = useMemo(
    () => workSignature({ sky: serializeProject(project) }),
    [project],
  );
  const applyButton = useWorkshopApplyButton(
    TIMECYCLE_INSTALL_KEY,
    installSignature,
  );
  const busy = applyButton.pending;

  /* Что радуга в игре после установки или снятия — по ответу установщика. */
  const [rainbowInGame, setRainbowInGame] = useState(readRainbowFlag);
  const noteRainbow = useCallback((outcome) => {
    const status = outcome?.status;
    if (status === "installed" || status === "unchanged") {
      writeRainbowFlag(true);
      setRainbowInGame(true);
    } else if (status === "removed" || status === "absent") {
      writeRainbowFlag(false);
      setRainbowInGame(false);
    }
  }, []);

  async function removeRainbow() {
    if (!gameRoot) return null;
    const outcome = await setSkyRainbow({ gameRoot, enabled: false });
    noteRainbow(outcome);
    return outcome;
  }

  /* Стоит ли в игре наш «Снег на земле» — по ответу установщика. */
  const [snowGroundInGame, setSnowGroundInGame] = useState(readSnowGroundFlag);
  const noteSnowGround = useCallback((outcome) => {
    const status = outcome?.status;
    if (status === "installed" || status === "unchanged") {
      writeSnowGroundFlag(true);
      setSnowGroundInGame(true);
    } else if (status === "removed" || status === "absent") {
      writeSnowGroundFlag(false);
      setSnowGroundInGame(false);
    }
  }, []);

  async function removeSnowGround() {
    if (!gameRoot) return null;
    const outcome = await setSkyGroundSnow({ gameRoot, share: null });
    noteSnowGround(outcome);
    return outcome;
  }

  /*
   * «Снег на земле» сам по себе (вкладка): поставить нынешние силу и цвет или снять — сразу, без остального неба.
   * «Снять» возвращает к игре и вкладку: иначе следующее «Применить» поставило бы снег назад.
   */
  const [groundBusy, setGroundBusy] = useState(false);
  async function writeSnowGround(take) {
    if (!gameRoot || groundBusy) return;
    if (!take && !skyGroundSnowCurrent(look.snowGroundColour)) {
      onNotice?.(tr("Astral обновился — перезапустите его, чтобы поставить снег на земле"), "error");
      return;
    }
    setGroundBusy(true);
    try {
      if (take) {
        await removeSnowGround();
        commit((current) => setSnowGroundColour(setSnowGround(current, null), null), "snow:ground-take");
        onNotice?.(tr("Снег на земле возвращён к игре"));
      } else {
        const outcome = await setSkyGroundSnow({ gameRoot, share: look.snowGround, colour: look.snowGroundColour });
        noteSnowGround(outcome);
        onNotice?.(tr(outcome?.status === "removed" || outcome?.status === "absent" ? "Снег на земле возвращён к игре" : "Снег на земле поставлен в игру"));
      }
    } catch (error) {
      onNotice?.(`${tr("Снег на земле не изменён:")} ${tr(sanitizeDesktopErrorMessage(error))}`, "error");
    } finally {
      setGroundBusy(false);
    }
  }

  /* Небо как в игре, а отдельные файлы (радуга, снег на земле) ещё стоят: снять только их. */
  async function removeSkyExtras() {
    if (rainbowInGame) {
      await removeRainbow();
      onNotice?.(tr("Радуга снята"));
    }
    if (snowGroundInGame) {
      await removeSnowGround();
      onNotice?.(tr("Снег на земле возвращён к игре"));
    }
  }

  /*
   * Радуга, поставленная прежней версией Astral (две дуги, сияние ночью), —
   * в игру заново тем же замыслом, раз на игру за открытие редактора
   * (`sky-rainbow-refresh.js`). Замысел — тот, что был на момент открытия.
   */
  const refreshInput = useRef(null);
  refreshInput.current = {
    installedState: installRecord.record?.installedState ?? null,
    project,
    notify: (text, tone) => onNotice?.(text, tone),
    onDone: noteRainbow,
  };
  const refreshedFor = useRef("");
  useEffect(() => {
    if (!gameRoot || refreshedFor.current === gameRoot) return;
    refreshedFor.current = gameRoot;
    void refreshOutdatedSkyRainbow({ gameRoot, ...refreshInput.current });
  }, [gameRoot]);

  async function rollbackInstall() {
    if (busy || installRecord.rollingBack) return;
    try {
      await installRecord.rollback();
      /* «Как было» — это и без радуги: она ставилась вместе с этим небом. */
      if (rainbowInGame) await removeRainbow();
      if (snowGroundInGame) await removeSnowGround();
      onNotice?.(tr("Небо возвращено к состоянию до установки"));
    } catch (error) {
      onNotice?.(sanitizeDesktopErrorMessage(error), "error");
    }
  }

  /*
   * «Применить» — одно нажатие на весь путь неба в игру. Что уедет, решается
   * здесь: вид в момент нажатия, а не тот, каким он станет, пока работа ждёт
   * очереди.
   */
  async function install() {
    if (!gameRoot) return;
    /* Окно обновилось без перезапуска приложения, а установщик — прежний:
       радугу ступенями и готовые облака он поставил бы не так, как в кадре
       (`skyInstallerCurrent`). Остальное небо он ставит как прежде. */
    if ((look.weather.rainbow || lookNeedsCloudHatFile(look)) && !skyInstallerCurrent()) {
      onNotice?.(
        tr("Astral обновился — перезапустите его, чтобы поставить радугу и готовые облака"),
        "error",
      );
      return;
    }
    if ((look.snowGround !== null || look.snowGroundColour !== null) && !skyGroundSnowCurrent(look.snowGroundColour)) {
      onNotice?.(
        tr("Astral обновился — перезапустите его, чтобы поставить снег на земле"),
        "error",
      );
      return;
    }
    if (empty && (rainbowInGame || snowGroundInGame) && !liveDiffers) {
      removeSkyExtras().catch((error) => onNotice?.(tr(sanitizeDesktopErrorMessage(error)), "error"));
      return;
    }
    const state = serializeProject(project);
    const payload = { project, gameRoot };
    void applyWorkshopWork({
      key: TIMECYCLE_INSTALL_KEY,
      signature: installSignature,
      title: project.name || tr("Таймциклы"),
      editor: tr("Таймциклы"),
      coverSlotId: "timecycle",
      coverState: state,
      steps: REPLACING_INSTALL_STEPS,
      notify: (text, tone) => onNotice?.(text, tone),
      savedText: tr("Ставим небо в игру"),
      run: async ({ report }) => {
        const outcome = await installEditorWork({
          editor: "timecycle",
          storageKey: TIMECYCLE_INSTALL_KEY,
          state,
          report,
          apply: () => installWithAuthorFiles(payload),
          details: (result) => ({ files: result?.files?.length || 0 }),
        });
        const rainbow = outcome?.result?.rainbow;
        noteRainbow(rainbow);
        setBasesRead((count) => count + 1);
        /* Небо стоит, а радуга — нет: об этом отдельной строкой и с причиной. */
        if (rainbow?.status === "failed")
          onNotice?.(`${tr("Радуга не поставлена:")} ${rainbow.error}`, "error");
        const groundSnow = outcome?.result?.groundSnow;
        noteSnowGround(groundSnow);
        if (groundSnow?.status === "failed")
          onNotice?.(`${tr("Снег на земле не изменён:")} ${tr(groundSnow.error)}`, "error");
        const skyDome = outcome?.result?.skyDome;
        if (skyDome?.status === "failed")
          onNotice?.(`${tr("Луна и звёзды не поставлены:")} ${tr(skyDome.error)}`, "error");
        return outcome;
      },
      doneText: ({ result }) => withAuthorNote(skyDoneText(result, language), result?.authorNote),
    });
  }

  /* Подключение игры прямо из редактора: человек уже здесь. */
  const connectGame = useMemo(() => {
    if (gameRoot || !hasDesktopBridge()) return null;
    return async () => {
      try {
        const chosen = await chooseGameInstallation();
        const selected = chosen?.path || chosen?.gameRoot || "";
        if (selected) setGameRoot(selected);
      } catch (error) {
        setBaseFailure(String(error?.message || error));
      }
    };
  }, [gameRoot]);

  /*
   * Квартал кадра — только настоящий, из подключённой игры. Нарисованного города («Нарисованный», коробки на сетке) нет с
   * 17.11.2026 (CLAUDE.md, «Что показывать нельзя»): без Astral Desktop и без игры читать нечего, и не собрался квартал
   * (нет секции, видеокарта) — остаётся небо без города, а причина отказа стоит в строке состояния кадра.
   */
  const blockCapable = hasDesktopBridge() && Boolean(gameRoot);
  /* Отказ помнится за той игрой, на которой случился: подключили другую — квартал пробуется заново. */
  const [blockDenied, setBlockDenied] = useState({ root: "", reason: "" });
  const blockFailure = blockDenied.root === gameRoot ? blockDenied.reason : "";
  const onBlockUnavailable = useCallback((reason) => setBlockDenied({ root: gameRoot, reason }), [gameRoot]);
  const showBlock = blockCapable && !blockFailure;


  /*
   * Строки состояния кадра — в панели редактора, не на картинке: небо, облака и свет посчитаны по файлам игры, а без игры — по
   * эталону, и это тоже сказано; квартал кадра читается из установленной игры.
   */
  const skyLine = fromGame
    ? hats
      ? tr("Небо, облака и свет — из вашей GTA V.")
      : tr("Небо и свет — по таймциклу вашей GTA V.")
    : baseFailure
      ? tr("Небо — эталон Astral: игру прочитать не вышло ({reason}).").replace("{reason}", baseFailure)
      : tr("Небо — эталон Astral: подключите GTA V, чтобы видеть своё.");

  const tools = SKY_TOOLS.map((item) => ({
    ...item,
    label: tr(item.label),
    note: tr(item.note),
    hint: tr(item.hint),
  }));
  const rail = useRailGroups({ groups: SKY_RAIL, tools, tool, onTool, letters: true, head: true });
  /* С кварталом из игры камера общая на все 3D-кадры: полёт, осмотр, приближение. */
  const guide = showBlock
    ? [...cameraGuide("inside"), { keys: ["Ctrl", "Z"], text: tr("отменить") }]
    : SKY_GUIDE.map((item) => ({
        ...item,
        keys: typeof item.keys === "string" ? tr(item.keys) : item.keys,
        text: tr(item.text),
      }));
  const status = `${project.name || tr("Моё небо")} · ${empty ? (liveDiffers ? tr("В игре другое небо") : tr("Как в игре")) : tr("Есть изменения")}`;

  return (
    <EditorShell
      className="fx-editor timecycle-editor"
      onBack={onExit}
      backLabel={tr("Назад в мастерскую")}
      title={tr("Мастерская таймциклов")}
      status={status}
      tools={v1 ? null : rail.tools}
      tool={v1 ? undefined : rail.tool}
      onTool={v1 ? undefined : rail.onTool}
      toolShortcuts={v1 ? undefined : rail.shellShortcuts}
      panelHead={v1 ? undefined : rail.panelHead}
      tabs={v1 && skyRowIsHourly(v1Row) ? <TimecycleScopeTabs scope={scope} onScope={onScope} hourLabel={hourLabel} group={group} /> : undefined}
      selection={v1 ? "none" : undefined}
      guide={guide}
      guideKey="timecycle"
      actions={
        <EditorActions
          onUndo={history.undo}
          canUndo={history.canUndo}
          onRedo={history.redo}
          canRedo={history.canRedo}
          /* В «⋯» (владелец, 03.10.2026): мои работы, код, сброс и «Снять
             из игры» — прежнее «Откатить», которое стояло кнопкой в полосе
             и появляется только после установки. */
          more={[
            ...works.items,
            {
              value: "reset",
              label: tr("Сбросить всё"),
              icon: <ArrowCounterClockwise />,
              disabled: empty,
            },
            ...(installRecord.record
              ? [
                  {
                    value: "rollback",
                    label: installRecord.rollingBack
                      ? tr("Снимаем из игры…")
                      : tr("Снять из игры"),
                    icon: <Trash />,
                    disabled: busy || installRecord.rollingBack,
                  },
                ]
              : []),
          ]}
          onMore={(action) => {
            if (works.handle(action)) return;
            if (action === "reset") resetEverything();
            else if (action === "rollback") void rollbackInstall();
          }}
          apply={{
            label: tr("Применить"),
            title: gameRoot
              ? applyButton.hint || tr("Поставить небо в GTA V Legacy")
              : tr("GTA V Legacy пока не подключена"),
            disabled: (empty && !rainbowInGame && !snowGroundInGame && !liveDiffers) || !gameRoot,
            busy: applyButton.busy,
            meter: applyButton.meter,
            onClick: () => void install(), // кнопка ждёт обещание как «идёт установка», а работа уходит в очередь (`applyWorkshopWork`)
          }}
        >
          {/* Игры нет — кнопка на виду: без неё «Применить» серое, и прятать
              причину в меню нельзя. */}
          {connectGame && (
            <Button variant="ghost" size="sm" onClick={connectGame}>
              {tr("Подключить GTA V")}
            </Button>
          )}
        </EditorActions>
      }
      inspector={
        v1 ? (
          <TimecycleLayersV1
            open={v1Row}
            onOpen={onV1Row}
            empty={empty}
            onResetAll={resetEverything}
            onResetHours={onReset}
            hoursNeutral={selection.every((index) => slotIsNeutral(look.slots[index]))}
            allAtOnce={
              <>
                <CycleSection cycle={look.cycle} onCycle={onCycle} />
                <GameSky sources={skySources} busy={takingSource} onTake={onTakeSource} />
                <SkyPresets document={skyDocument} baseKey={baseKey} textures={stageImages} cloudScene={cloudScene} onApply={onPreset} />
              </>
            }
            look={look}
            selection={selection}
            scope={scope}
            group={group}
            onPatch={onPatch}
            onPatchClouds={onPatchClouds}
            viewSlot={slot}
            onCloudTypes={onCloudTypes}
            shownCloud={shownCloud}
            onShowCloud={setCloudFocus}
            onCloudTemplate={onCloudTemplate}
            onToggle={onToggle}
            onEternal={onEternal}
            onChameleon={onChameleon}
            onSnowMode={onSnowMode}
            onSnowfall={onSnowfall}
            onSnowGround={onSnowGround}
            onMoonBody={onMoonBody}
            onShowMoon={showMoon}
            onStarSheet={onStarSheet}
            onAtmosphere={onAtmosphere}
            onLight={onLight}
            onCloudSize={onCloudSize}
            onAurora={onAurora}
            onComet={onComet}
            onRainbow={onRainbow}
            onShowHour={showLight}
            cloudThumbs={cloudThumbs}
            templateThumbs={templateThumbs}
            atmosphereThumbs={atmosphereThumbs}
            templateUnavailable={templateUnavailable}
            ownClouds={ownClouds.inspector}
            shownWeather={weatherBase}
          />
        ) : (
        <>
          {rail.switcher}
          {tool === "templates" ? (
          <div className="fx-inspector sky-inspector">
            <CycleSection cycle={look.cycle} onCycle={onCycle} />
            <GameSky sources={skySources} busy={takingSource} onTake={onTakeSource} />
            <SkyPresets
              document={skyDocument}
              baseKey={baseKey}
              textures={stageImages}
              cloudScene={cloudScene}
              onApply={onPreset}
            />
          </div>
        ) : (
          <SkyInspector
            tool={tool}
            look={look}
            selection={selection}
            scope={scope}
            onScope={(next) => {
              setScope(next);
              settleOnSlot();
            }}
            hourLabel={hourLabel}
            group={group}
            onPatch={onPatch}
            onPatchClouds={onPatchClouds}
            viewSlot={slot}
            onReset={onReset}
            onCloudTypes={onCloudTypes}
            shownCloud={shownCloud}
            onShowCloud={setCloudFocus}
            onCloudTemplate={onCloudTemplate}
            onToggle={onToggle}
            onEternal={onEternal}
            onChameleon={onChameleon}
            onSnowMode={onSnowMode}
            onSnowfall={onSnowfall}
            onSnowGround={onSnowGround}
            groundSnow={{
              inGame: snowGroundInGame,
              busy: busy || groundBusy,
              canWrite: Boolean(gameRoot) && hasDesktopBridge(),
              onPut: () => writeSnowGround(false),
              onTake: () => writeSnowGround(true),
            }}
            onMoonBody={onMoonBody}
            onShowMoon={showMoon}
            onStarSheet={onStarSheet}
            onAtmosphere={onAtmosphere}
            onLight={onLight}
            onCloudSize={onCloudSize}
            onAurora={onAurora}
            onComet={onComet}
            onRainbow={onRainbow}
            onShowHour={showLight}
            cloudThumbs={cloudThumbs}
            templateThumbs={templateThumbs}
            atmosphereThumbs={atmosphereThumbs}
            templateUnavailable={templateUnavailable}
            ownClouds={ownClouds.inspector}
            onFocusPart={setSkyFocus}
            shownWeather={weatherBase}
          />
        )}
        </>
        )
      }
    >
      {showBlock ? (
        <Suspense fallback={null}>
          <SkyBlockStage
            state={state}
            hour={hour}
            onHourChange={setHour}
            band={band}
            selected={tool === "clouds" ? ALL_SLOTS : selection}
            textures={stageImages}
            clouds={clouds}
            hats={hats}
            sheets={hatSheets}
            rainbow={rainbowView}
            conditions={conditions}
            aim={aim}
            onDayPlaying={onDayPlaying}
            onUnavailable={onBlockUnavailable}
            flight={QUARTER_FLIGHT}
            volume={TRIAL_WORLD.volume}
            farWorld={TRIAL_WORLD.farWorld}
            share
          />
        </Suspense>
      ) : (
        <SkyStage
          state={state}
          hour={hour}
          onHourChange={setHour}
          band={band}
          /* Облака правятся на все сутки — лента отмечает все часы. */
          selected={tool === "clouds" ? ALL_SLOTS : selection}
          textures={stageImages}
          clouds={clouds}
          hats={hats}
          sheets={hatSheets}
          rainbow={rainbowView}
          conditions={conditions}
          aim={aim}
          onDayPlaying={onDayPlaying}
          focus={skyFocus}
          /* Города в кадре нет: нарисованный квартал убран (17.11.2026), остаётся небо. */
          city={false}
          share
        />
      )}
      <StageNote tone={fromGame ? undefined : "warning"}>{skyLine}</StageNote>
      <StageNote tone={blockFailure ? "warning" : undefined}>
        {showBlock
          ? tr("Здания, дороги и пропы квартала (Davis, Мега Молл и соседи, с дальними LOD) читаются из вашей установленной GTA V. Свет, небо, туман, экспозиция и свечение посчитаны по таймциклу игры.")
          : blockFailure
            ? tr("Квартал из игры недоступен: {reason}").replace("{reason}", blockFailure)
            : ""}
      </StageNote>
      {works.dialogs}
    </EditorShell>
  );
}
