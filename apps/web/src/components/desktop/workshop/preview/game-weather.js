/*
 * Небо игры игрока для окна предпросмотра: настоящие `w_*.xml` вместо эталона.
 *
 * Окно рисовало погоду по «Эталону Astral» (`referenceKeyframeDocument`) —
 * числам, посчитанным по высоте солнца, а не файлам игры. У эталона зенит
 * всегда темнее горизонта, и с файлами игры пасмурные и снежные погоды
 * расходились на ступень и больше, а утро и вечер ясного дня — на полторы-две
 * (по слову ведущей 11.12: всё один к одному с игрой).
 *
 * Основа — та же, что берёт редактор таймцикла (`readSkyBases`): штатные файлы
 * игры без прежней установки Astral поверх. Игра находится правилом установки
 * (`detectLegacyGame`); основа читается один раз на сеанс и общая у всех окон —
 * второе окно не ходит в игру заново. Документ погоды разбирается, когда его
 * просят, и тоже один раз (разбор одного файла — единицы миллисекунд).
 *
 * Игры нет, мост не ответил, файла погоды нет — окно остаётся на эталоне и
 * говорит об этом (`source: "reference"`), а не выдаёт эталон за игру.
 */

import { useEffect, useMemo, useState } from "react";
import { findWeather, parseKeyframeXml } from "@modovik/timecycle";
import { hasDesktopBridge, readSkyBases } from "../../../../api.js";
import { detectLegacyGame } from "../../../../features/workshop/install-queue/game-root.js";

/* Прочитанная основа сеанса: обещание, чтобы окна, открытые разом, ждали одно чтение. */
let reading = null;
/* Разобранные документы: ключ — папка игры и погода; `null` — файл есть, но не разобрался. */
const documents = new Map();

/**
 * Основа неба игры, один раз на сеанс. Игры нет или чтение не удалось — `null`,
 * и следующее окно попробует снова: игру могли поставить или выбрать за это время.
 * @returns {Promise<{ gameRoot: string, timecycles: object } | null>}
 */
export function loadGameWeather(deps = {}) {
  if (reading) return reading;
  const attempt = (async () => {
    /* Привязки модуля берутся здесь, внутри обещания, а не значениями по умолчанию в
       подписи: подменённый модуль без нужной функции бросает уже при чтении имени, и
       такой бросок обязан стать «нет игры», а не ошибкой окна. */
    const bridge = deps.bridge || hasDesktopBridge;
    const detect = deps.detect || detectLegacyGame;
    const read = deps.read || readSkyBases;
    /* Без моста (страница вне лаунчера) игру не найти: сразу эталон, без запроса к серверу. */
    if (!bridge()) return null;
    const gameRoot = await detect();
    if (!gameRoot) return null;
    const bases = await read({ gameRoot });
    const timecycles = bases?.timecycles;
    if (!timecycles || !Object.keys(timecycles).length) return null;
    return { gameRoot, timecycles };
  })().catch(() => null);
  reading = attempt;
  attempt.then((base) => {
    if (!base && reading === attempt) reading = null;
  });
  return attempt;
}

/**
 * Документ погоды из основы игры: `w_*.xml`, разобранный `parseKeyframeXml`.
 * Нет файла этой погоды или он не разобрался — `null` (окно возьмёт эталон).
 */
export function gameWeatherDocument(base, weather) {
  const id = findWeather(weather)?.id;
  const xml = id ? base?.timecycles?.[id]?.xml : "";
  if (!xml) return null;
  const key = `${base.gameRoot}\u0000${id}`;
  if (!documents.has(key)) {
    let document = null;
    try {
      document = parseKeyframeXml(xml);
    } catch {
      document = null;
    }
    /* Эталон в обёртке игры за игру не считается. */
    documents.set(
      key,
      document && document.source !== "reference" ? document : null,
    );
  }
  return documents.get(key);
}

/** Для тестов: забыть прочитанное за сеанс. */
export function forgetGameWeather() {
  reading = null;
  documents.clear();
}

/**
 * Небо окна на погоду: `source` — `pending` (игра ищется), `game` (файл игры)
 * или `reference` (эталон Astral: игры нет или файла погоды нет).
 * @returns {{ source: "pending"|"game"|"reference", document: object|null }}
 */
export function useGameWeather(weather) {
  const [base, setBase] = useState(undefined);
  useEffect(() => {
    let cancelled = false;
    loadGameWeather().then((next) => !cancelled && setBase(next));
    return () => {
      cancelled = true;
    };
  }, []);
  return useMemo(() => {
    if (base === undefined) return { source: "pending", document: null };
    const document = base ? gameWeatherDocument(base, weather) : null;
    return { source: document ? "game" : "reference", document };
  }, [base, weather]);
}
