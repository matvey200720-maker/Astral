import { farCardsNote, rpCarriedNote, rpFallbackNote, viaUpdateNote } from "./rp-update-notes.js";
import { rpPartialNote } from "./rp-partial-words.js";

/*
 * Слова про GTA 5 RP по СТРУКТУРЕ установки (21.11.2026): запись установки хранит коды (что легло контейнером, что нет, причина отката), а слова на языке окна собираются при показе —
 * в ряду «Загрузок», в уведомлении и в «Библиотеке» (одна и та же запись, пока мод стоит). Режим выключен — структуры нет, слов нет, запись прежняя.
 *
 * Сервер в словах (05.12.2026, ведущая: на Majestic не писать «На GTA 5 RP видно»): план в режиме Majestic несёт `rpServer: "majestic"` (`ASTRAL_RP_SERVER`, `rp-mode-channel.js`), запись хранит
 * `server`, и слова называют Majestic. Имя сервера во всех шести языках стоит в словаре латиницей и не склоняется («На GTA 5 RP», «Sur GTA 5 RP», «Auf GTA 5 RP»), поэтому замена имени
 * грамматику не ломает; сторож — `src/test/rp-words-server.test.js`.
 */

const SERVER_NAMES = Object.freeze({ majestic: "Majestic" });
/** Слова с именем сервера записи: без `server` — как в словаре (GTA 5 RP). */
export const withRpServer = (text, server) => (Object.hasOwn(SERVER_NAMES, server) ? String(text).replaceAll("GTA 5 RP", SERVER_NAMES[server]) : text);

/**
 * Структура для записи установки из плана: `{ set, via?, fallback? }` или `null` (режим выключен — ни `viaUpdate`, ни `rpFallback` в плане нет).
 * Только коды и идентификаторы: слова строятся заново на текущем языке.
 */
export function rpRecordOf(set, plan) {
  const via = plan?.viaUpdate && typeof plan.viaUpdate === "object" ? plan.viaUpdate : null;
  const fallback = plan?.rpFallback && typeof plan.rpFallback === "object" ? plan.rpFallback : null;
  if (!via && !fallback) return null;
  return {
    set,
    ...(via
      ? {
          via: {
            chosen: Array.isArray(via.chosen) ? via.chosen.map(String) : [],
            refused: Array.isArray(via.refused) ? via.refused.map((item) => ({ id: String(item?.id ?? "") })) : [],
            droppedParts: Array.isArray(via.droppedParts) ? via.droppedParts.map(String) : [],
            /* Дальние листья деревьев и пальм сняты из-за места (общий цвет встал без них). */
            ...(via.farCardsDropped === true ? { farCardsDropped: true } : {}),
            /* Часть работы лежит в носителе сетевой карты (ангар): окно говорит, для каких он серверов. */
            ...(via.mapCarrier ? { carried: true } : {}),
            /* Билборды частью: сколько щитов работы видно на RP из скольких (числа, `billboards-rp-count.js`). */
            ...(Number.isInteger(via.shields?.seen) && Number.isInteger(via.shields?.total) ? { shields: { seen: via.shields.seen, total: via.shields.total, ...(Number.isInteger(via.shields.limited) && via.shields.limited > 0 ? { limited: via.shields.limited } : {}) } } : {}),
          },
        }
      : {}),
    ...(fallback ? { fallback: { container: fallback.container === false ? false : true, reason: String(fallback.reason ?? "") } } : {}),
    ...(Object.hasOwn(SERVER_NAMES, plan?.rpServer) ? { server: plan.rpServer } : {}),
  };
}

/** Слова про GTA 5 RP по структуре (`rpRecordOf`) на языке окна сейчас; пустая строка — говорить нечего. */
export async function rpWordsOf(record) {
  if (!record || typeof record !== "object") return "";
  const part = (await rpPartialNote(record.set, record.via)) ?? viaUpdateNote(record.set, record.via);
  const far = farCardsNote(record.via);
  const fallback = rpFallbackNote(record.fallback, record.set);
  return [withRpServer([part, far, fallback].filter(Boolean).join(" "), record.server), rpCarriedNote(record.set, record.via)].filter(Boolean).join(" ");
}
