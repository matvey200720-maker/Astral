import { installedEditorState } from "../workshop/works/workshop-works.js";
import { readWorkCode } from "../workshop/works/work-transfer.js";
import { templateShape } from "../workshop/works/build-work-match.js";
import {
  buildEntryCoverKeys,
  buildWorkCoverKey,
} from "../workshop/works/work-cover-keys.js";
import {
  deleteWorkCover,
  readWorkCover,
  writeWorkCover,
} from "../workshop/works/work-covers.js";
import { standingKey } from "./work-lanes.js";

/*
 * Свои снимки работ сборки (04.12.2026, владелец: «сборка меняется сама»).
 *
 * Сборка — снимок: что она показывала в миг создания, то и должна показывать, что бы потом ни делали с работами в мастерской. Картинку
 * живой работы карточка берёт, только пока работа та же (`work-cover-keys.js`), а правят и удаляют работы часто. Поэтому при создании
 * сборки снимок каждой её работы копируется под ключ самой сборки (`buildWorkCoverKey`, по коду записи), и карточка ищет сначала его.
 *
 * Снимка у работы не было (сохранена до 25.10.2026, окно без главного процесса) — копировать нечего, и работа в сборке показывается
 * запасным видом по самой записи. Хранилище — удобство, а не память: любой сбой тут молчит и сборку не трогает.
 *
 * У покраски одежды и скина снимка редактора в хранилище нет вовсе (17.12.2026): их картинка — кадр покраски, что установка записала при «Применить»
 * (`standing`: `standingKey` → картинка, `picturesByStanding`). Он и ложится под ключ сборки, если снимка по ключам не нашлось, — вещь в сборке выглядит так, как
 * в библиотеке, а не значком вида.
 */

async function keepFound(entry, own) {
  const { templates } = await readWorkCode(entry.code);
  const keys = await buildEntryCoverKeys(entry, {
    shape: templateShape(templates[0]),
    installedState: installedEditorState(entry.slotId),
  });
  for (const key of keys) {
    const url = await readWorkCover(key);
    if (url) {
      await writeWorkCover(own, url);
      return true;
    }
  }
  return false;
}

async function keepOne(entry, standing) {
  const own = buildWorkCoverKey(entry.code);
  if (await readWorkCover(own)) return;
  if (await keepFound(entry, own)) return;
  const picture = standing.get(
    standingKey(entry.workKind, entry.slotId, entry.name),
  );
  if (picture) await writeWorkCover(own, picture);
}

/** Сборка создана: снимки её работ ложатся под ключи сборки. Работы идут по одной — разбор кода и чтение снимков не должны толпиться. */
export async function keepBuildWorkCovers(works, standing = new Map()) {
  for (const entry of Array.isArray(works) ? works : []) {
    if (!entry?.code) continue;
    try {
      await keepOne(entry, standing);
    } catch {
      /* снимка не будет — у работы запасной вид */
    }
  }
}

/**
 * Сборку удалили: её снимки уходят, кроме тех, что нужны другой сборке (тот же код записи — тот же снимок). `remaining` — сборки, что остались.
 */
export async function forgetBuildWorkCovers(removed, remaining = []) {
  const kept = new Set();
  for (const profile of remaining)
    for (const work of profile?.works || [])
      kept.add(buildWorkCoverKey(work?.code));
  for (const work of removed?.works || []) {
    if (!work?.code) continue;
    const key = buildWorkCoverKey(work.code);
    if (kept.has(key)) continue;
    try {
      await deleteWorkCover(key);
    } catch {
      /* снимок остался — места занимает немного, а на показ не влияет */
    }
  }
}
