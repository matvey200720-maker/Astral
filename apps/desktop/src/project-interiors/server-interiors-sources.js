/*
 * «Интерьеры серверов»: паки зеркала на диске становятся источниками проекта сами (27.11.2026, только alpha и dev).
 * Человек не выбирает папку: главный процесс при чтении состояния проекта добавляет паки из `C:/work/server-interiors-dev/<проект>/<пак>/`
 * (`server-interiors-source.js`, источник `disk`) обычными источниками `kind: "folder"` — дальше каталог и сцена идут прежним путём.
 * Порядок — как в реестре (казино первыми), число — не больше предела источников проекта; нет зеркала — ничего не делает.
 * Боевой источник `server` (набор по аккаунту) сюда не входит: его кладёт int-data в ту же раскладку.
 */

import fs from "node:fs/promises";
import { SERVER_INTERIOR_PROJECTS } from "@modovik/climb-contract/recolor/server-interiors/registry";
import { SOURCES_LIMIT, addSource, readSources } from "./store.js";
import {
  SERVER_INTERIORS_DEV_ROOT,
  serverInteriorDiskFolder,
  serverInteriorsSource,
} from "./server-interiors-source.js";

const done = new Map();

/** Добавляет паки зеркала источниками проекта. Возвращает число добавленных (повтор — 0). */
export async function ensureServerInteriorSources({
  stateDir,
  project,
  gameRoot = "",
  env = process.env,
  root = SERVER_INTERIORS_DEV_ROOT,
}) {
  if (serverInteriorsSource(env) !== "disk") return 0;
  const entry = SERVER_INTERIOR_PROJECTS.find((item) => item.id === project);
  if (!entry) return 0;
  const key = `${stateDir}|${project}|${root}`;
  if (done.has(key)) return done.get(key);
  const work = (async () => {
    const have = new Set(
      (await readSources(stateDir))
        .filter((item) => item.project === project)
        .map((item) => item.path.toLowerCase().replace(/\\/g, "/")),
    );
    let room = SOURCES_LIMIT - have.size;
    let added = 0;
    for (const pack of new Set(
      entry.interiors.map((interior) => interior.pack),
    )) {
      if (room <= 0) break;
      const folder = serverInteriorDiskFolder(project, pack, root);
      if (!folder || have.has(folder.toLowerCase())) continue;
      if (!(await fs.stat(folder).catch(() => null))?.isDirectory()) continue;
      try {
        await addSource(stateDir, {
          project,
          folder: folder.replace(/\//g, "\\"),
          kind: "folder",
          gameRoot,
        });
        added += 1;
        room -= 1;
      } catch {
        /* пак не лёг в источники (папка не годится) — остальные идут дальше */
      }
    }
    return added;
  })();
  done.set(key, work);
  return work;
}
