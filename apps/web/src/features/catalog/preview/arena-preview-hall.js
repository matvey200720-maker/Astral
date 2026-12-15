import { useEffect, useState } from "react";
import {
  arenaModHallSupported,
  getCloudDownloadGrant,
  readArenaModHall,
} from "../../../api.js";
import { hallErrorText, hallPose } from "../../workshop/arena-editor/arena-mod-hall.js";
import { detectLegacyGame } from "../../workshop/install-queue/game-root.js";
import {
  releaseSceneSheetSource,
  setSceneSheetSource,
  sheetSourceKey,
} from "../../workshop/model-stage/scene-textures.js";
import { arenaServerOf } from "../part-workshop.js";
import { createOnce, packageOf } from "./preview-package.js";
import { partRevisionOf } from "./preview-revision.js";

/*
 * Зал арены автора для предпросмотра каталога (WP1, 26.11.2026): тот же зал, что открывает редактор арены мода (`arena-editor/arena-mod-hall.js`), только для просмотра.
 * Сборку делает Astral Desktop (`apps/desktop/src/arena-mod-hall.js`): пакет арены качается доверенным путём, зал собирается из файлов автора поверх зала игры игрока и уходит
 * окну сценой ARS1 с листами WebP. Первый раз это минуты, прогресса мост не отдаёт — пока зал не готов, окно держит фото части и честную подпись (`PreviewWindow`, `ArenaView`).
 *
 * Здесь — только загрузка: часть → разрешение каталога на пакет → сервер арены по именам файлов (так же, как «Редактировать» у арены, `part-workshop.js`) → зал → адрес сцены и
 * источник листов кадра. Источник листов один на всё окно (`setSceneSheetSource`): ставится до того, как кадр спросит первый лист, и снимается на выходе — но только свой
 * (`releaseSceneSheetSource`), чтобы редактор арены, открытый после предпросмотра, не потерял свой.
 *
 * Состояние: `{ status, hall, reason, detail }`. `status`: `loading` — собирается, `ready` — `hall` = `{ url, server }`, `refused` — зала не будет, и `reason` говорит почему:
 * `unsupported` (нет Astral Desktop), `package` (у части нет пакета или её сняли с каталога), `server` (по файлам не видно, чья это арена), `game` (зал GTA 5 RP строится
 * из игры игрока, а её нет), `archives` / `keys` / `read` (игра есть, но её файлы не читаются: в папке нет нужных файлов / не подготовились ключи для чтения / файлы не прочитались),
 * `large` (пакет больше предела сборки), `empty` (у арены нет зала — только когда в пакете нечего собирать), `failed` (прочее: сбой, которого мы не знаем; причина словами, если её можно
 * показать человеку, — в `detail`). Подписи — в `ArenaView`.
 *
 * Отказ Desktop приходит ЗНАЧЕНИЕМ `{ refused: { code, message, cause?, detail? } }` (просьба несёт `refusals: "result"`): код через мост окна ошибкой не доезжает, а по тексту причину не
 * разобрать. Технический текст (`refused.detail`) идёт только в журнал окна (`console.warn`), в слова игроку он не попадает. Прежний Desktop бросает ошибку — тогда причина разбирается по тексту
 * (`hallReasonOf`), как раньше.
 */

export const HALL_REASONS = Object.freeze(["unsupported", "package", "server", "game", "archives", "keys", "read", "large", "empty", "failed"]);

const LOADING = Object.freeze({ status: "loading", hall: null, reason: "", detail: "" });
const refused = (reason, detail = "") => ({ status: "refused", hall: null, reason, detail });

/* Код отказа Desktop (`arena-mod-hall.js: ARENA_REFUSAL_CODES`). Незнакомый код — `failed`. */
const REASON_BY_CODE = Object.freeze({
  ARENA_GAME: "game",
  ARENA_GAME_ARCHIVES: "archives",
  ARENA_GAME_KEYS: "keys",
  ARENA_GAME_READ: "read",
  ARENA_PACKAGE: "package",
  ARENA_TOO_LARGE: "large",
  ARENA_NO_HALL: "empty",
});

/**
 * Причина отказа Desktop, пришедшего значением (`{ code, message, cause? }`): по коду. Слова нужны только у `failed`: причина словами (`cause`), а у кода, которого окно не знает, — слова
 * самого Desktop (`message`). У `ARENA_FAILED` без причины слов нет — окно скажет «причина неизвестна».
 */
export function hallRefusalOf(answer) {
  const code = String(answer?.code || "");
  const reason = REASON_BY_CODE[code] || "failed";
  if (reason !== "failed") return { reason, detail: "" };
  const words = code === "ARENA_FAILED" ? answer?.cause : answer?.cause || answer?.message;
  return { reason, detail: String(words || "") };
}

/** Почему зал не собрался, когда Desktop бросил ошибку: по коду, а когда его нет (мост окна несёт только текст) — по словам Desktop; незнакомое — `failed` со словами в `detail`. */
export function hallReasonOf(error) {
  const code = REASON_BY_CODE[String(error?.code || "")];
  if (code) return { reason: code, detail: "" };
  const text = hallErrorText(error);
  if (/GTA\s?V/i.test(text)) return { reason: "game", detail: "" };
  if (/нет пакета/i.test(text)) return { reason: "package", detail: "" };
  if (/слишком больш/i.test(text)) return { reason: "large", detail: "" };
  if (/нет зала/i.test(text)) return { reason: "empty", detail: "" };
  return { reason: "failed", detail: text };
}

const nameOf = (record) => String(record?.entry || record?.target || "").split(/[\\/]/).pop();

/* Пока зал собирается, тот же зал не просят второй раз: закрыли окно и открыли снова — это та же сборка Desktop, а не вторая. Готовый ответ тут не живёт (сотни мегабайт). */
const readOnce = createOnce((input) => `${input.manifest.id}@${input.manifest.version}:${input.server}`);

/** Только для тестов: сколько просьб к Desktop сейчас идёт (после ответа и после отказа записи в карте нет) и сброс. */
export const buildingHallCount = () => readOnce.count();
export const forgetBuildingHalls = () => readOnce.forget();

/**
 * Зал арены части `part` (`{ id, manifest?, packageBaseUrl? }`). `deps` — подмена для проверок: `supported`, `grant`, `read`.
 * Источник листов кадра ставится вместе с готовым залом и уходит вместе с ним (выход из вида, смена части).
 */
export function useArenaPreviewHall(part, deps = {}) {
  const [state, setState] = useState(LOADING);
  const id = part?.id || "";
  const revision = partRevisionOf(part);
  useEffect(() => {
    if (!id) {
      setState(refused("package"));
      return undefined;
    }
    let live = true;
    const urls = [];
    let source = null;
    setState(LOADING);
    (async () => {
      if (!(deps.supported || arenaModHallSupported)()) {
        setState(refused("unsupported"));
        return;
      }
      const pack = await packageOf(part, deps.grant || getCloudDownloadGrant);
      if (!live) return;
      if (!pack) {
        setState(refused("package"));
        return;
      }
      /* Сервер — по именам файлов манифеста, а не по содержимому: как у «Редактировать» (`arenaWork`); не назван — зала нечем строить. */
      const server = arenaServerOf((pack.manifest.files || []).map(nameOf));
      if (!server) {
        setState(refused("server"));
        return;
      }
      /* Зал GTA 5 RP строится из игры игрока: игры нет — «подключите GTA V» сразу, не просив зал (Desktop собирал бы его минуты и всё равно отказал). Зал Majestic — из папки сервера, игра ему
         не нужна. Поиск упал — это не «игры нет»: решает Desktop. */
      if (server !== "majestic") {
        const game = await (deps.game || detectLegacyGame)().catch(() => null);
        if (!live) return;
        if (game === "") {
          setState(refused("game"));
          return;
        }
      }
      const answer = await readOnce({ manifest: pack.manifest, baseUrl: pack.baseUrl, server, refusals: "result" }, deps.read || readArenaModHall);
      if (!live) return;
      if (!answer) {
        setState(refused("unsupported"));
        return;
      }
      if (answer.refused) {
        const { reason, detail } = hallRefusalOf(answer.refused);
        /* Журнал окна: что именно не вышло, по словам Desktop; игроку это не показывается. */
        console.warn(`[арена] зал не собран: ${answer.refused.code || "?"}${answer.refused.detail ? ` — ${answer.refused.detail}` : ""}`);
        setState(refused(reason, detail));
        return;
      }
      const sheets = new Map(answer.sheets.map((sheet) => [String(sheet.key).toLowerCase(), sheet.bytes]));
      const url = URL.createObjectURL(new Blob([answer.scene]));
      urls.push(url);
      /* Листы кадра — из ответа, а не из игры: у зала записи `set: hall` (деталь, лист), игре они неизвестны. Источник — до первого листа. */
      source = (entry) => {
        const bytes = sheets.get(sheetSourceKey(entry));
        return bytes ? createImageBitmap(new Blob([bytes], { type: "image/webp" })) : null;
      };
      setSceneSheetSource(source);
      setState({ status: "ready", hall: { url, server: answer.server || server, ...hallPose(answer) }, reason: "", detail: "" });
    })().catch((error) => {
      if (!live) return;
      const { reason, detail } = hallReasonOf(error);
      setState(refused(reason, detail));
    });
    return () => {
      live = false;
      if (source) releaseSceneSheetSource(source);
      for (const url of urls) URL.revokeObjectURL(url);
    };
    // Зал не пересобирается из-за подмены `deps` и новой ссылки на ту же часть: он определяется её номером и версией (вышла новая — зал другой).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, revision]);
  return state;
}
