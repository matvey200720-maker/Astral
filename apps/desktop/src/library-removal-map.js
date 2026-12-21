/*
 * «Большая карта» после «Убрать» в библиотеке: проверка, что в игре осталась штатная карта (21.12.2026).
 *
 * Снятие карты возвращает архив к основе движка. Основа бывает чистой — картой Rockstar — а бывает нашей же прошлой
 * картой: её снимают с живого архива при перебазировании, а живой к тому времени уже нёс нашу запись (22.09 у владельца
 * так и вышло, см. `world-map-stock.js`). Тогда «Убрать» ничего не возвращало, а игрок видел на паузе наши плитки
 * и пустую панель значков (тикет Majestic 1.0.45). Такая сверка («основа чистая?») была только на пути редактора
 * (`restoreStockMap` в `tasks/world-map.js`), а у кнопки «Убрать» — нет.
 *
 * После снятия мода карты: сверить живой `update.rpf` со штатной картой из копий игрока (плитки, фильм паузы,
 * ступени приближения); не штатный — поставить штатные файлы тем же пакетом, что и редактор (`restoreStockWorldMap`),
 * и сверить ещё раз. Итог — строкой журнала («после снятия карты: плитки штатные / остались наши»). Чужая карта-мод,
 * что осталась в игре, не трогается: штатные плитки поверх неё стёрли бы её. Любой сбой — предупреждение в журнал,
 * само снятие он не отменяет: оно уже сделано.
 */

/**
 * Идентификатор мода «Большая карта» — тот же, что у `world-map-customizer.js` (`WORLD_MAP_MOD_ID`); тест сверяет
 * его с настоящим пакетом.
 */
export const WORLD_MAP_MOD_ID = /^local-legacy-world-map-[a-f0-9]{12}$/;

/* Записи, по которым чужой мод правит карту: плитки атласа, фильм карты паузы, ступени приближения. */
const MAP_ENTRY =
  /(?:scaleform_generic\.rpf\/minimap(?:_sea)?_\d{1,2}_\d{1,2}\.ytd|minimap_main_map\.gfx|mapzoomdata\.meta)$/i;

const errorText = (error) =>
  String(error?.message || error)
    .split("\n")[0]
    .slice(0, 240);

/** Какие моды «Большая карта» снял этот запрос (снятые — `remove`, уже ушедшие из движка — `missing`; не снявшиеся не в счёт). */
export function removedWorldMapIds(result) {
  const failed = new Set(
    (result?.failedMods || []).map((item) => String(item?.modId || "")),
  );
  return [
    ...new Set(
      (result?.mods || [])
        .filter((item) => ["remove", "missing"].includes(item?.action))
        .map((item) => String(item?.modId || ""))
        .filter((id) => WORLD_MAP_MOD_ID.test(id) && !failed.has(id)),
    ),
  ];
}

/**
 * Какие моды, кроме снятых, остались в игре и правят карту: свои «Большие карты» движка и любой мод, у которого есть
 * запись плитки, фильма паузы или ступеней.
 */
export function otherMapMods(
  { installed = [], modEntries = {} } = {},
  removed = [],
) {
  const gone = new Set(removed);
  const found = new Set();
  for (const id of installed)
    if (WORLD_MAP_MOD_ID.test(String(id)) && !gone.has(id)) found.add(id);
  for (const [id, entries] of Object.entries(modEntries || {}))
    if (!gone.has(id) && (entries || []).some((entry) => MAP_ENTRY.test(entry)))
      found.add(id);
  return [...found];
}

/* Чем живой архив отличается от штатной карты — словами для журнала. */
function differences(compared) {
  const parts = [];
  if (compared?.tiles) parts.push(`плиток не совпало ${compared.tiles}`);
  if (compared?.movie) parts.push("фильм карты паузы не штатный");
  if (compared?.zoom) parts.push("лежит наш файл ступеней приближения");
  return parts.join(", ") || "отличия не названы";
}

/**
 * Сверка после снятия.
 *
 * @param {{
 *   result: object,
 *   tools: {
 *     engineTarget: () => Promise<{installed?: string[], modEntries?: object}>,
 *     status: () => Promise<object>,
 *     restore: () => Promise<object>,
 *   },
 *   log?: (line: {level: string, source: string, message: string}) => void,
 * }} input
 * @returns {Promise<null | {state: string, modId?: string, lines: object[]}>}
 *   null — карту не снимали, проверять нечего; иначе итог и строки, что ушли в журнал
 */
export async function stockMapAfterRemoval({ result, tools, log = () => {} }) {
  const removed = removedWorldMapIds(result);
  if (!removed.length) return null;
  const lines = [];
  const say = (level, message) => {
    const line = {
      level,
      source: "install",
      message: `после снятия карты: ${message}`,
    };
    lines.push(line);
    log(line);
  };
  const done = (state, extra = {}) => ({ state, lines, ...extra });

  let others;
  try {
    others = otherMapMods(await tools.engineTarget(), removed);
  } catch (error) {
    say(
      "warn",
      `список модов игры не прочитан (${errorText(error)}), штатную карту не проверяем`,
    );
    return done("unchecked");
  }

  let status;
  try {
    status = await tools.status();
  } catch (error) {
    say("warn", `сверка со штатной картой не вышла: ${errorText(error)}`);
    return done("unchecked");
  }
  if (!status?.stock) {
    say(
      "warn",
      "штатной карты Rockstar в копиях Astral не нашлось — сверить плитки не с чем",
    );
    return done("no-stock");
  }
  if (!status.live) {
    say("warn", "update.rpf не прочитался — плитки не сверены");
    return done("unchecked");
  }
  if (status.live.clean) {
    say("info", "плитки штатные");
    return done("clean");
  }
  const seen = differences(status.live);
  if (others.length) {
    say(
      "info",
      `в игре остались другие правки карты (${others.join(", ")}), плитки не штатные (${seen}) — штатные не ставим, чтобы не стереть их`,
    );
    return done("foreign", { others });
  }

  say(
    "warn",
    `остались наши плитки (${seen}): основа движка несёт нашу прошлую карту; ставим штатные из копии «${status.stock.source || "?"}»`,
  );
  let restored;
  try {
    restored = await tools.restore();
  } catch (error) {
    say("warn", `штатные плитки поставить не вышло: ${errorText(error)}`);
    return done("failed");
  }
  if (restored?.status === "already") {
    say("info", "плитки штатные");
    return done("clean");
  }
  let after;
  try {
    after = await tools.status();
  } catch (error) {
    say(
      "warn",
      `штатные плитки поставлены, но повторная сверка не вышла: ${errorText(error)}`,
    );
    return done("restored", { modId: restored?.modId });
  }
  if (after?.live?.clean) {
    say(
      "info",
      `плитки штатные (штатные файлы поставлены пакетом ${restored?.modId || "?"})`,
    );
    return done("restored", { modId: restored?.modId });
  }
  say(
    "warn",
    `штатные плитки поставлены, но в игре всё ещё отличия: ${differences(after?.live)}`,
  );
  return done("still-ours", { modId: restored?.modId });
}

/**
 * Снабжение для главного процесса: сверка и возврат — те же функции, что у редактора карты (`world-map-customizer.js`),
 * движок и копии те же. Модуль карты тяжёлый — грузится только когда карта действительно снята.
 */
export function stockMapTools({ game, tools, nativeContext }) {
  const load = () => import("./world-map-customizer.js");
  return {
    engineTarget: () => tools.engineTarget(),
    status: async () =>
      (await load()).stockWorldMapStatus(
        { gameRoot: game.path },
        nativeContext(),
        tools.stateDir,
      ),
    restore: async () =>
      (await load()).restoreStockWorldMap(
        { gameRoot: game.path, targetId: game.id },
        nativeContext(),
        tools.stateDir,
        {
          assertRuntimeSafety: tools.assertRuntimeSafety,
          onProgress: tools.report,
        },
      ),
  };
}
