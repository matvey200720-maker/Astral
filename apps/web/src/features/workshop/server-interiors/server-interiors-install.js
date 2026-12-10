/*
 * «Интерьеры серверов» — «Установить» (27.11.2026, int-install): то, что окно подставляет в `useRecolorEditor`, чтобы кнопка редактора писала правки интерьера
 * в игру набором `serverinteriors` (главный процесс — `apps/desktop/src/server-interiors/install.js`).
 *
 *   useRecolorEditor({ ...SERVER_INTERIORS_INSTALL, onNotice, ... })
 *
 * Подпись у кнопки честная (слово владельца 27.11.2026): интерьер сервера ставится в слой Astral поверх файлов сервера, на самом сервере в игре это ещё не
 * проверено, снятие возвращает как было. Слова — в словаре `zone-server-interiors-install-2711.js` на всех языках окна.
 */

import {
  SERVER_INTERIORS_CONTRACT,
  parseServerInteriorsProject,
  serverInteriorsPictures,
} from "@modovik/climb-contract/recolor/server-interiors/project";
import { getWorkshopAsset } from "../../../components/desktop/workshop/workshop-assets.js";
import { tr } from "../../../locales/ui.js";
import { fill } from "../project-interiors-editor/project-interiors-text.js";
import {
  INSTALL_NOTE_TEXT,
  TITLE_NOTE_KINDS,
  buildInstallReport,
  notInstalledTotal,
  rememberInstallReport,
} from "./server-interiors-install-report.js";
import { serverInteriorsModelImages } from "./models/models-images.js";
import { interiorModelsNoteLine } from "./models/models-notes.js";

async function blobBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let at = 0; at < bytes.length; at += chunk)
    binary += String.fromCharCode(...bytes.subarray(at, at + chunk));
  return btoa(binary);
}

/** Картинки работы для главного процесса: `{ pictures: { <ключ хранилища>: { data: base64 } } }` или `null`, если своих картинок листов нет. */
export async function serverInteriorsImages(project) {
  const keys = serverInteriorsPictures(project);
  /* Свои объекты интерьера: сетки и картинки едут рядом с картинками листов (`models/models-images.js`). */
  const objects = await serverInteriorsModelImages(project);
  if (!keys.length) return objects;
  const pictures = {};
  for (const key of keys) {
    const blob = await getWorkshopAsset(key);
    if (!blob)
      throw new Error(
        tr(
          "Картинка листа пропала из хранилища окна — откройте лист в студии текстур и поставьте картинку ещё раз.",
        ),
      );
    pictures[key] = { data: await blobBase64(blob) };
  }
  return { pictures, ...(objects || {}) };
}

/** Подпись у кнопки «Установить». Читается через `tr()` в месте отрисовки (до смены языка модуль уже загружен по-русски). */
export const serverInteriorsInstallCaption = () =>
  tr(
    "Ставится в слой Astral поверх файлов сервера. На сервере в игре ещё не проверено. Снятие возвращает как было",
  );

/*
 * Что установка не поставила (`summary.unexpressed` главного процесса: сторож строения моделей и политика Majestic) — человеку словами. Русские строки — те же,
 * что `SERVER_INTERIORS_NOTES` в `apps/desktop/src/server-interiors/install.js` (перевод — словарь `zone-server-interiors-install-2711.js`; сверяет тест).
 */
export const SERVER_INTERIORS_NOTE_TEXT = INSTALL_NOTE_TEXT;

const NOTES_SHOWN = 4;

/** Строки об отброшенном по ответу установки (`result.unexpressed`); лишнее сворачивается в «ещё N». Нет отброшенного — пустой список. */
export function serverInteriorsUnexpressedLines(unexpressed) {
  const list = Array.isArray(unexpressed) ? unexpressed : [];
  const lines = [];
  const seen = new Set();
  for (const item of list) {
    const own = interiorModelsNoteLine(item);
    if (own) {
      if (!seen.has(own)) {
        seen.add(own);
        lines.push(own);
      }
      continue;
    }
    const template = SERVER_INTERIORS_NOTE_TEXT[item?.kind];
    if (!template) continue;
    const text = TITLE_NOTE_KINDS.has(item.kind)
      ? fill(tr(template), item.interior || "")
      : fill(tr(template), item.name || "", item.interior || "");
    if (seen.has(text)) continue;
    seen.add(text);
    lines.push(text);
  }
  if (lines.length <= NOTES_SHOWN) return lines;
  return [
    ...lines.slice(0, NOTES_SHOWN),
    fill(tr("…и ещё {0}"), lines.length - NOTES_SHOWN),
  ];
}

/** Итог «Установить»: главная строка, если что-то не поставлено — причины словами и где весь список. */
export function serverInteriorsDoneText(result) {
  const notes = serverInteriorsUnexpressedLines(result?.unexpressed);
  const head = tr("Интерьеры установлены. Перезапустите игру.");
  const text = notes.length ? `${head} ${notes.join(" ")}` : head;
  return notInstalledTotal(buildInstallReport(result))
    ? `${text} ${tr("Не всё поставлено: список — в меню «⋯».")}`
    : text;
}

/* Работа, что пошла в «Установить»: ответ установки называет только число файлов, а листы человек правил в работе. */
let installing = null;

/* Итог окну и в отчёт: по нему окно покажет, что поставлено и что нет. */
function finishInstall(result) {
  rememberInstallReport(result, { work: installing });
  installing = null;
  return serverInteriorsDoneText(result);
}

/**
 * Вопрос перед «Снять из игры»: набор `serverinteriors` в игре один на все проекты, и откат снимает все поставленные интерьеры, а не только открытый.
 * Число — по снимку поставленной работы из записи установки (без снимка — без числа). Нечего снимать — `null`.
 */
export function serverInteriorsRollbackQuestion(record) {
  if (!record) return null;
  const count = record.installedState
    ? Object.keys(parseServerInteriorsProject(record.installedState).interiors)
        .length
    : 0;
  return {
    title: tr("Снять интерьеры из игры?"),
    text: count
      ? fill(
          tr(
            "Снимутся все интерьеры серверов, поставленные Astral во всех проектах (всего: {0}), а не только открытый. Остальные моды останутся на месте.",
          ),
          count,
        )
      : tr(
          "Снимутся все интерьеры серверов, поставленные Astral во всех проектах, а не только открытый. Остальные моды останутся на месте.",
        ),
  };
}

/** Настройки `useRecolorEditor` для установки интерьеров серверов. Слова — функциями: перевод в месте отрисовки. */
export const serverInteriorsInstallOptions = () => ({
  set: "serverinteriors",
  contract: SERVER_INTERIORS_CONTRACT,
  /* Картинки собираются прямо перед «Установить» — с той же работой, что уйдёт в игру. */
  images: (project) => {
    installing = project;
    return serverInteriorsImages(project);
  },
  title: tr("Интерьеры серверов"),
  applyLabel: tr("Установить"),
  applyTitle: serverInteriorsInstallCaption(),
  stockMeansRemoval: true,
  stockLabel: tr("Как в игре"),
  removalTitle: tr(
    "Снять интерьеры серверов Astral — в игре всё станет как было, остальное на месте",
  ),
  rollbackConfirm: serverInteriorsRollbackQuestion,
  savedText: tr("Ставим интерьеры в игру"),
  doneText: finishInstall,
  rolledBackText: tr("Интерьеры сняты из игры — остальные моды на месте"),
});
