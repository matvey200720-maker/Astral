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

/*
 * Свои снимки работ сборки (04.12.2026, владелец: «сборка меняется сама»).
 *
 * Сборка — снимок: что она показывала в миг создания, то и должна показывать, что бы потом ни делали с работами в мастерской. Картинку
 * живой работы карточка берёт, только пока работа та же (`work-cover-keys.js`), а правят и удаляют работы часто. Поэтому при создании
 * сборки снимок каждой её работы копируется под ключ самой сборки (`buildWorkCoverKey`, по коду записи), и карточка ищет сначала его.
 *
 * Снимка у работы не было (сохранена до 25.10.2026, окно без главного процесса) — копировать нечего, и работа в сборке показывается
 * запасным видом по самой записи. Хранилище — удобство, а не память: любой сбой тут молчит и сборку не трогает.
 */

async function keepOne(entry) {
  const own = buildWorkCoverKey(entry.code);
  if (await readWorkCover(own)) return;
  const { templates } = await readWorkCode(entry.code);
  const keys = await buildEntryCoverKeys(entry, {
    shape: templateShape(templates[0]),
    installedState: installedEditorState(entry.slotId),
  });
  for (const key of keys) {
    const url = await readWorkCover(key);
    if (url) {
      await writeWorkCover(own, url);
      return;
    }
  }
}

/** Сборка создана: снимки её работ ложатся под ключи сборки. Работы идут по одной — разбор кода и чтение снимков не должны толпиться. */
export async function keepBuildWorkCovers(works) {
  for (const entry of Array.isArray(works) ? works : []) {
    if (!entry?.code) continue;
    try {
      await keepOne(entry);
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
