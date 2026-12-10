import { useCallback, useEffect, useRef, useState } from "react";
import { tr } from "../../../locales/ui.js";
import { LIMIT_MS } from "../../workshop/stage-loader/use-sheets-progress.js";

/*
 * Общее у видов предпросмотра места (`PlacesView.jsx`: штатная сцена, `HangarPlace.jsx`: ангар автора; WP5): слова причин отказа, итог отчёта кадра о листах и хук, что хранит отчёт.
 * Вынесено из `PlacesView.jsx` (28.11.2026, P2) без изменения поведения; `PlacesView` по-прежнему отдаёт эти имена наружу.
 */

/** Слова причины отказа (подписи берутся при показе: до смены языка модульные строки были бы русскими). */
export function placeRefusalText({ reason, detail }) {
  switch (reason) {
    case "unsupported":
      return tr("Место собирает Astral Desktop — в браузере предпросмотра места нет");
    case "kind":
      return tr("Для этой части предпросмотр места не открывается");
    case "game":
      return tr("Место строится из листов вашей игры — подключите GTA V, и предпросмотр откроется");
    case "package":
      return tr("Не удалось получить пакет этой части — место показать нечем");
    case "untrusted":
      return tr("Пакет этой части не прошёл проверку подписи — показывать его нельзя");
    case "large":
      return tr("Файлы части слишком большие, чтобы собрать из них место для предпросмотра");
    case "empty":
      return tr("В пакете части нет моделей и словарей, из которых можно собрать место");
    case "nomatch":
      return tr("В файлах части нет листов штатной сцены — место показать нечем");
    case "enclosed":
    case "hall":
      return tr("Зал этого места собрать не удалось — посмотрите фото части");
    case "models":
      return tr("Место собрано из моделей автора: живой предпросмотр таких мест ещё не готов — посмотрите фото части");
    case "noplaces":
      return tr("В файлах части нет моделей на местах ангара — показать ангар автора нечем");
    default:
      return tr("Не удалось показать место: {0}").replace("{0}", detail || tr("причина неизвестна"));
  }
}

/*
 * Потолок ожидания отчёта кадра. Сам отчёт приходит не позже потолка заставки листов (`LIMIT_MS`, 180 с: холодное чтение Мегамолла на медленном диске), поэтому ждём его с запасом.
 * Нужен для кадра, что отчёта не пришлёт вовсе (WebGL не запустился, сцена не прочиталась, контекст отобран): окно без срока иначе держало бы фото и загрузчик, пока человек не закроет его.
 */
export const REPORT_LIMIT_MS = LIMIT_MS + 30_000;
/* Сколько имён листов уходит в журнал окна на один список (холодная сцена бывает в сотни листов). */
const LOGGED_NAMES = 24;

const listOf = (value) => (Array.isArray(value) ? value : []);

/**
 * Итог отчёта кадра о листах (`onMissingSheets(missing, info)` у `ModelStage`): `null` — все листы на месте, иначе `{ kind, count }`. Первой стоит причина, которую человек не исправит
 * (`missing`: листа нет ни в игре, ни в файлах части), затем та, что чинится подключением игры (`unavailable`), затем сбой ожидания (`pending`).
 */
export function sheetsVerdictOf(missing, info) {
  const lost = listOf(missing);
  const later = listOf(info?.unavailable);
  const slow = listOf(info?.pending);
  if (lost.length) return { kind: "missing", count: lost.length };
  if (later.length) return { kind: "unavailable", count: later.length };
  if (slow.length) return { kind: "pending", count: slow.length };
  return null;
}

/** Слова отказа по итогу отчёта (`sheetsVerdictOf`); числа без падежа — «не хватает текстур сцены: N». Имён листов в словах нет. */
export function sheetsRefusalText(verdict) {
  switch (verdict?.kind) {
    case "missing":
      return tr("Не хватает текстур сцены: {0} — их нет ни в игре, ни в файлах части, показать место как в игре нельзя").replace("{0}", String(verdict.count ?? 0));
    case "unavailable":
      /* Игра не нашлась или не отдала листы — то же «подключите GTA V», что и при отказе до кадра. */
      return placeRefusalText({ reason: "game" });
    case "pending":
      return tr("Текстуры сцены не успели прочитаться — откройте предпросмотр ещё раз");
    default:
      return "";
  }
}

const namesOf = (list) => {
  const items = listOf(list).map(String);
  return items.length > LOGGED_NAMES ? `${items.slice(0, LOGGED_NAMES).join(", ")} … и ещё ${items.length - LOGGED_NAMES}` : items.join(", ");
};

/* Журнал окна (`console.warn`, как у карты: `world-map-base.js`): какие листы сцены не нашлись — слова человеку их не называют. */
export function logSheets(scene, missing, info, why = "") {
  console.warn(`[место] кадр без листов сцены ${scene}${why ? ` (${why})` : ""}: нет нигде — ${namesOf(missing)}; не отдала игра — ${namesOf(info?.unavailable)}; не дождались — ${namesOf(info?.pending)}`);
}

/**
 * Отчёт кадра о листах принадлежит кадру (`shot`), под который пришёл: новый кадр построен — старый итог ему не годится. Возвращает `{ answered, onMissingSheets }`: `answered` — отчёт этого кадра
 * (`{ shot, verdict }`) или `null`, пока кадр не отчитался; отчёт о сцене, что уже сменилась, отбрасывается. Кадр, что отчёта не прислал вовсе, снимается по потолку `REPORT_LIMIT_MS`.
 */
export function useShotReport(shot) {
  const shotRef = useRef(null);
  shotRef.current = shot;
  const [report, setReport] = useState(null);
  const answered = shot && report?.shot === shot ? report : null;
  const onMissingSheets = useCallback((missing, info) => {
    const current = shotRef.current;
    if (!current) return;
    if (info?.scene && info.scene !== current.url) return;
    const verdict = sheetsVerdictOf(missing, info);
    if (verdict) logSheets(current.url, missing, info);
    setReport({ shot: current, verdict });
  }, []);
  const waiting = Boolean(shot) && !answered;
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = window.setTimeout(() => {
      const current = shotRef.current;
      if (!current) return;
      logSheets(current.url, [], {}, "отчёт кадра не пришёл");
      setReport({ shot: current, verdict: { kind: "pending", count: 0 } });
    }, REPORT_LIMIT_MS);
    return () => window.clearTimeout(timer);
  }, [waiting, shot]);
  return { answered, onMissingSheets };
}
