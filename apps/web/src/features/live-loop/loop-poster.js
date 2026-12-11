/*
 * Постер петли и соседние ролики заранее (11.12.2026, владелец: до старта видео — ни чёрного кадра, ни старой картинки, которая сменяется роликом;
 * `docs/fx-loops.md`, §1.3).
 *
 * Постер — `poster.webp` той самой записи, которую откроет проигрыватель: выбор идёт тем же `useFxLoop`, что у карточки и предпросмотра, с оружием мода и выбранной
 * вкладкой. Соседние варианты (вкладка оружия, расстояние, ракурс, зона; соседний кадр карусели) окно готовит заранее: постеры — картинками в память, файлы ролика — на диск (`/api/fx-loops/warm/…`;
 * API отдаёт им канал, только когда окно ничего другого не просит).
 */
import { DEPTH_FILE_NAME, colorFileName, viewOf } from "@modovik/fx-loops/format.js";
import { loopWeaponGroup } from "@modovik/fx-loops/weapon-groups.js";
import { rememberedValue } from "../../section-memory.js";
import { pickLoop } from "./loop-pick.js";
import { loopPosterUrl, loopSource, loopWarmUrl } from "./loop-source.js";
import { useFxLoop } from "./useFxLoop.js";

const KEEP_POSTERS = 24;
const posters = new Map();
const asked = new Set();

/** Картинка постера — в память: когда она встанет в документ, ждать сети и разбора не придётся. */
export function preloadPoster(url) {
  if (!url || posters.has(url) || typeof Image === "undefined") return;
  const image = new Image();
  image.src = url;
  image.decode?.().catch(() => posters.delete(url));
  posters.set(url, image);
  if (posters.size > KEEP_POSTERS) posters.delete(posters.keys().next().value);
}

/** Что откроет карточка у режима (`LoopCardFrame.jsx`) и предпросмотр сначала: у попаданий — в тело. */
export const loopQueryOfMode = (mode) => ({ mode, bone: mode === "hit" ? "chest" : undefined });

/**
 * Постер ролика, который откроется. `status`: `"none"` — петли или постера нет (хозяин показывает прежнюю картинку); `"pending"` — манифест ещё
 * читается (прежнюю картинку не показывать: она сменится роликом); `"ready"` — `url`.
 */
export function useLoopPoster({ mode, bone, weaponGroups = null, weapon, view, distance, source = null }) {
  const loop = useFxLoop({ mode, bone, weaponGroups, weapon, view, distance, enabled: Boolean(mode), source });
  if (mode && loop.status === "listing") return { status: "pending", url: "" };
  const url = loop.status === "ready" ? loopPosterUrl(loop.entry) : "";
  return { status: url ? "ready" : "none", url };
}

/**
 * Постер «Предпросмотра» части: оружие, ракурс и расстояние — запомненные, как у самого вида (`LoopPreviewView.jsx`). `mode` пустой — не вид петли;
 * `weaponGroups` — группы оружия части, когда её файлы уже прочитаны.
 */
export function usePreviewPoster(mode, weaponGroups = null, source = null) {
  return useLoopPoster({
    ...loopQueryOfMode(mode),
    weaponGroups,
    weapon: (mode && rememberedValue(`fxFrame:${mode}:weapon`, "")) || undefined,
    view: (mode && rememberedValue(`fxFrame:${mode}:view`, "")) || undefined,
    distance: (mode && rememberedValue(`fxFrame:${mode}:distance`, "")) || undefined,
    source,
  });
}

/** Варианты в одном переключении от `entry` при том же оружии: другая зона, расстояние или ракурс. Вкладки оружия отдаёт `useFxLoop().neighbours`. */
export function neighbourEntries(all, entry) {
  const traits = (item) => [item.bone || "", item.distance || "", viewOf(item) || ""];
  const here = traits(entry);
  const gun = loopWeaponGroup(entry);
  return all.filter((item) => item.id !== entry.id && loopWeaponGroup(item) === gun && traits(item).filter((value, index) => value !== here[index]).length === 1);
}

/* Файлы ролика размера `size` — на диск, по одному; один раз за окно на файл. */
async function warmEntry(entry, size, fetchImpl) {
  for (const name of ["loop.json", colorFileName(size), DEPTH_FILE_NAME]) {
    const sha = entry.files?.[name]?.sha256;
    if (!sha || asked.has(sha)) continue;
    asked.add(sha);
    const ok = await fetchImpl(loopWarmUrl(entry, name), { cache: "no-store", priority: "low" }).then(
      (response) => response.ok,
      () => false,
    );
    if (!ok) asked.delete(sha);
  }
}

const plainFetch = (...args) => fetch(...args);

/** Постеры всех вариантов режима — в память: переключатель кадра ставит новый постер сразу. */
export async function preloadModePosters(mode, source = loopSource()) {
  const all = await source.list({ mode }).catch(() => []);
  for (const item of all) preloadPoster(loopPosterUrl(item));
}

/** Идущий ролик загружен — заранее на диск то, что откроют остальные вкладки оружия (`tabs`), и варианты рядом с ним. */
export async function warmNeighbours(entry, { tabs = [], size = "full", source = loopSource(), fetchImpl = plainFetch } = {}) {
  const all = await source.list({ mode: entry.mode }).catch(() => []);
  for (const item of [...tabs, ...neighbourEntries(all, entry)]) await warmEntry(item, size, fetchImpl);
}

/** Соседний кадр карусели: его постер — в память, его ролик карточки — на диск. */
export async function prepareCardLoop(mode, { weaponGroups = null, source = loopSource(), fetchImpl = plainFetch } = {}) {
  /* Тот же выбор, что у карточки (`useFxLoop`) без запомненных вкладки, ракурса и расстояния. */
  const { entry } = pickLoop(await source.list(loopQueryOfMode(mode)).catch(() => []), { weaponGroups });
  if (!entry) return;
  preloadPoster(loopPosterUrl(entry));
  await warmEntry(entry, "card", fetchImpl);
}
