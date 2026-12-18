/*
 * Сохранённая работа — черновик наборов Astral ReShade (15.12.2026, круг C10, только альфа).
 *
 * «Сохранить в мои работы» кладёт работу в хранилище окна; в игру она при этом не идёт и в точках отката её нет. Чтобы
 * живые наборы Astral ReShade включали и такие работы, окно отдаёт сохранённую работу главному процессу, а тот
 * собирает её тем же сборщиком, что и «Применить», без записи в игру (`astral-live-drafts.js`). Тихо: ни кнопки, ни
 * уведомления; без подключённого Astral ReShade главный процесс не делает ничего и диск не тратит.
 *
 * Собираются работы тех редакторов, чей сборщик понимает работу целиком без картинок окна: набор эффектов
 * (трассеры, попадания, огонь и взрывы — их части), эффекты попадания на экране и дым из-под колёс. У остальных
 * (мини-карта, значки карты, флаги и прочая перекраска) вход сборки строится по состоянию самого редактора, и общего
 * места «собрать по сохранённой работе» у них нет — см. CHANGES.md круга C10.
 */

import { astralReshadeAvailable, astralReshadeDraft } from "../../../api.js";

const EDITORS = new Set(["effects", "screen-hits", "wheel-smoke"]);

const send = (input) => {
  if (!astralReshadeAvailable()) return;
  void Promise.resolve(astralReshadeDraft(input)).catch(() => {});
};

/** Работа сохранена или обновлена: собрать черновик. */
export function noteWorkSaved(work) {
  if (!EDITORS.has(work?.editor) || typeof work.state !== "string") return;
  send({
    op: "keep",
    work: {
      id: work.id,
      editor: work.editor,
      part: work.part || "",
      name: work.name || "",
      state: work.state,
    },
  });
}

/** Работа переименована: черновик получает то же имя. */
export function noteWorkRenamed(work) {
  if (!EDITORS.has(work?.editor)) return;
  send({ op: "rename", workId: work.id, name: work.name || "" });
}

/** Работа удалена: её черновик уходит. */
export function noteWorkDeleted(workId) {
  send({ op: "drop", workId });
}
