/*
 * Установка «Astral ReShade» (15.12.2026, только альфа): та часть `reshade-installer.js`, что нужна лишь там, где есть
 * Astral. Вынесена в отдельный модуль 16.12.2026 (круг C11): установщик входит в граф канала прежней вкладки
 * (`reshade-ipc.js`, потолок в `tests/lazy-channel-graphs.test.js`), и всё, что он тянет статически, — остановка
 * главного процесса. Установщик грузит этот модуль по `import()`, только когда в проекте или в записи места есть
 * `astral`; прежняя вкладка и «Стиль мира» его не грузят.
 *
 * Поле проекта `astral` (`normalizeReshadeProject` оставляет его, только если передан boolean): рядом с ReShade встают
 * дополнение `astral.addon64`, его правила и два шрифта панели (`astral-reshade-pack.js` отдаёт их через `tools.astralFiles`), в
 * `ReShade.ini` — свои шрифты (`reshadeIni(…, { style })`, строки — `ASTRAL_STYLE_LINES`) и `KeyOverlay=0`. Шейдер
 * Astral.fx и шейдеры всех стилей лежат в игре всегда (пресеты включает дополнение), а `ReShadePreset.ini` пуст.
 * Вызывающий, что поля не передал (прежняя вкладка, «Стиль мира»), дополнение ни ставит, ни стирает: `astral` берётся
 * из записи установки места (`projectFor` в `applyReshade`), а файлы без источника остаются как были (`targetPlan`).
 * «Пустой проект или нет» решается по месту: место с Astral в записи остаётся, место без него ведёт себя как до Astral
 * (пустой проект снимает с него ReShade). Указатель текстур `astral-live-index.json`: `astral-live-index-refresh.js`.
 *
 * Порядок записи: у мест с Astral первыми идут данные пресетов, указатель, дополнение и шрифты, а `ReShade.ini` —
 * самым последним: ini с `KeyOverlay=0` и шрифтами без дополнения оставил бы человека и без меню ReShade, и без
 * панели, если установка оборвётся посередине. У мест без Astral порядок прежний (`plannedFiles`).
 */
import { createHash } from "node:crypto";
import {
  RESHADE_STYLE_IDS,
  RESHADE_TARGET_IDS,
  normalizeReshadeProject,
  reshadeStyleShader,
  reshadeStyleShaderFile,
} from "@modovik/optimizer/reshade.js";
import {
  ASTRAL_STYLE_LINES,
  RESHADE_ASTRAL_FILE_NAMES,
  RESHADE_ASTRAL_LIVE_INDEX_FILE,
  RESHADE_ASTRAL_PRESETS_FILE,
  astralPresetsJson,
} from "@modovik/optimizer/astral-reshade-data.js";
import { readRecord } from "./reshade-installer.js";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

/**
 * Файлы дополнения и указатель текстур для установки: из поставки (`tools.astralFiles`) и из рабочего пула
 * (`buildLiveIndexFor`). Нет файлов в поставке — ошибка до первой записи в игру; нет указателя — установка идёт без него
 * (`liveStatus`: `built` | `none` | `failed`). Источника файлов нет (`tools.astralFiles` вернул пусто) — `null`.
 */
export async function astralPack(input, tools, env) {
  const files = await tools.astralFiles(env);
  if (!files) return null;
  const live = await (
    await import("./astral-live-index-refresh.js")
  ).buildLiveIndexFor(input?.gameRoot, tools, env);
  return {
    ...files,
    ...(live.index ? { liveIndex: live.index } : {}),
    liveStatus: live.status,
  };
}

/**
 * Что делает установка одного места с Astral (`requested.astral === true`): проект (без Astral — если файлов дополнения
 * нет ни в поставке, ни в записи), строки `[STYLE]` для ini, шейдеры остальных стилей, перестановка списка файлов
 * (`arrange`), записи, что остаются как были (`kept`), и метка указателя для записи места (`record`).
 */
export function targetPlan(requested, entry, pack) {
  const old = entry?.files || [];
  /* Проект унаследован, а источника файлов нет — дополнение и шрифты из записи остаются как были. */
  const keptAstral = pack
    ? []
    : old.filter((file) => RESHADE_ASTRAL_FILE_NAMES.includes(file.path));
  if (!pack && keptAstral.length !== RESHADE_ASTRAL_FILE_NAMES.length)
    return { project: { ...requested, astral: false }, kept: keptAstral };
  const liveText = pack?.liveIndex?.text || "";
  const keptIndex = liveText
    ? null
    : old.find((file) => file.path === RESHADE_ASTRAL_LIVE_INDEX_FILE);
  return {
    project: requested,
    style: ASTRAL_STYLE_LINES,
    /* Astral ReShade: шейдеры всех стилей лежат всегда — пресет включает дополнение, а не ini. */
    styles: RESHADE_STYLE_IDS.filter(
      (styleId) => styleId !== requested.preset,
    ).map((styleId) => ({
      path: reshadeStyleShaderFile(styleId),
      text: reshadeStyleShader(styleId).source,
    })),
    /* Данные пресетов для дополнения — из кода приложения, каждый раз заново (текст, как ini); файлы дополнения — из поставки. Первыми; `ReShade.ini` — последним. */
    arrange(files) {
      const ini = files.find((file) => file.path === "ReShade.ini");
      const index = liveText
        ? [{ path: RESHADE_ASTRAL_LIVE_INDEX_FILE, text: liveText }]
        : [];
      return [
        { path: RESHADE_ASTRAL_PRESETS_FILE, text: astralPresetsJson() },
        ...index,
        ...(pack?.files || []),
        ...files.filter((file) => file !== ini),
        ini,
      ];
    },
    kept: [...keptAstral, ...(keptIndex ? [keptIndex] : [])],
    record: liveText
      ? {
          liveIndex: {
            ...pack.liveIndex.info,
            sha256: sha256(Buffer.from(liveText)),
          },
        }
      : keptIndex && entry?.liveIndex
        ? { liveIndex: entry.liveIndex }
        : {},
  };
}

/**
 * Что стоит по записи установки, без запуска PowerShell и осмотра папок: проект первого места и отпечатки файлов
 * Astral ReShade по местам (пусто, где дополнения нет). Для «нужно обновить» и для сборки проекта подключения.
 */
export async function readReshadeInstalled(stateDir) {
  const record = await readRecord(stateDir);
  const found = RESHADE_TARGET_IDS.map((id) => record.targets[id]).filter(
    (entry) => entry?.project,
  );
  const astral = {};
  const liveIndex = {};
  for (const id of RESHADE_TARGET_IDS) {
    const entry = record.targets[id];
    if (entry?.project?.astral !== true) continue;
    astral[id] = Object.fromEntries(
      [...RESHADE_ASTRAL_FILE_NAMES, RESHADE_ASTRAL_PRESETS_FILE].map(
        (name) => [
          name,
          (entry.files || []).find((file) => file.path === name)?.sha256 || "",
        ],
      ),
    );
    liveIndex[id] = entry.liveIndex || null;
  }
  return {
    project: found.length ? normalizeReshadeProject(found[0].project) : null,
    astral,
    liveIndex,
  };
}
