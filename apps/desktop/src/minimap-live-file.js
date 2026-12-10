/*
 * Записи мини-карты в архивах игры и чтение живого файла — без сборщика фильма и без редактора мини-карты.
 *
 * Проверка фильма при запуске (`minimap-film-check.js`) спрашивает только это: где лежит `minimap.gfx` и как прочитать его из
 * `update.rpf`. Раньше ответ брался из `minimap-gfx-compiler.js` и `minimap-customizer.js`, и первый вопрос через 20 с после старта
 * окна грузил ~190 модулей мини-карты разом, на главном потоке (замер 30.11.2026: остановка ~1 с). Оба модуля берут записи отсюда.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { extractRpfEntry } from "./rpf-composer.js";

export const MINIMAP_GFX_ENTRY =
  "x64/patch/data/cdimages/scaleform_minimap.rpf/minimap.gfx";
export const MINIMAP_FRONTEND_ENTRY = "common/data/ui/frontend.xml";

/** Файл игры по записи архива — байтами. */
export async function readLiveGameFile({ gameRoot, archive, entry, output }) {
  await extractRpfEntry({
    archivePath: path.join(gameRoot, archive),
    entry,
    output,
    gameRoot,
    edition: "Legacy",
  });
  return fs.readFile(output);
}
