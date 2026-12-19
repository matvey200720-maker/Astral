import { useEffect, useState } from "react";
import { placePreviewSupported } from "../../../api.js";
import { detectLegacyGame } from "../../workshop/install-queue/game-root.js";
import { isVegetationWork } from "./place-kind.js";

/*
 * Место работы растительности из каталога (18.12.2026, владелец про «Сакура · Astral»: «чтобы карточка была по логике как с банкоматами … нажимаешь и сразу можешь покрутить»). У работы нет
 * пакета — есть код работы (`part.work.code`, вид `vegetation`), а её обложку и кадры печь снимала штатными сценами мастерской с цветами работы (`apps/desktop/src/vegetation-works.js`:
 * земля, дуб, куст). Живой вид — те же сцены с той же работой (`SCENE_SHOTS[сцена]({ project })`), как у банкоматов живой ряд — та же сцена, что снята обложкой. Desktop сцену не собирает:
 * её строит окно, листы игры читает само, поэтому нужны только Astral Desktop и игра.
 *
 * Какая сцена на каком кадре: у кадра галереи имя файла печи (`source`: `preview/gallery/01-sakura-oak.png`) — по нему; имени нет — по порядку кадров, если их столько же, сколько сцен.
 * Обложка из двух-трёх полос (кадр «Кадр 1»: дерево и куст рядом) своей сцены не имеет — на ней встаёт первая сцена работы, та, что стоит на обложке первой (левой) полосой.
 */

/** Сцены работы в порядке полос обложки — правила печи (`vegetation-works.js: SCENE_RULES`): земля, если трава за городом своя; дуб, если листва красится; куст, если кусты красятся или реже. */
export function workScenesOf(project, looks) {
  const scenes = [];
  const sandy = looks?.sandy;
  if (sandy?.enabled && sandy.zones?.country?.enabled) scenes.push("terrain");
  if (looks?.trees?.active || project?.improved?.enabled) scenes.push("oak");
  const shrub = looks?.bushes;
  if (shrub && (shrub.compiled || shrub.foliage < 100)) scenes.push("bush");
  return scenes;
}

const SCENE_IN_NAME = /-(terrain|oak|bush|hedge)\.[a-z0-9]+$/i;
const addressOf = (item) =>
  typeof item === "string" ? item : item?.url || item?.src || "";

/** Сцена кадра с картинкой `poster` у работы `part` со сценами `scenes`; кадр без своей сцены (обложка) — первая сцена работы. */
export function sceneOfSlide(part, poster, scenes) {
  if (!scenes.length) return "";
  const gallery = (Array.isArray(part?.gallery) ? part.gallery : []).filter(
    (item) => addressOf(item),
  );
  const index = poster
    ? gallery.findIndex((item) => addressOf(item) === poster)
    : -1;
  if (index < 0) return scenes[0];
  const named = SCENE_IN_NAME.exec(
    String(gallery[index]?.source || ""),
  )?.[1]?.toLowerCase();
  if (named && scenes.includes(named)) return named;
  return gallery.length === scenes.length ? scenes[index] : scenes[0];
}

const parsed = (data) => {
  if (data && typeof data === "object") return data;
  try {
    return JSON.parse(String(data ?? ""));
  } catch {
    return null;
  }
};

/** Работа из кода карточки: `{ project, scenes }` или `null` (код не читается, не растительность, сцен нет). */
export async function readVegetationWork(part, deps = {}) {
  if (!isVegetationWork(part)) return null;
  const [{ decodeWorkCode }, contract] = await Promise.all([
    deps.code ? deps.code() : import("../../workshop/works/work-code.js"),
    deps.contract
      ? deps.contract()
      : import("@modovik/climb-contract/recolor/vegetation"),
  ]);
  const decoded = await decodeWorkCode(part.work.code).catch(() => null);
  const data = decoded?.kind === "vegetation" ? parsed(decoded.data) : null;
  if (!data) return null;
  const project = contract.normalizeVegetationProject(data);
  const scenes = workScenesOf(
    project,
    contract.compileVegetationLooks(project),
  );
  return scenes.length ? { project, scenes } : null;
}

const LOADING = Object.freeze({
  status: "loading",
  work: null,
  reason: "",
  detail: "",
});
const refused = (reason) => ({
  status: "refused",
  work: null,
  reason,
  detail: "",
});

async function loadWork(part, deps, isLive) {
  if (!(deps.supported || placePreviewSupported)())
    return refused("unsupported");
  const game = await (deps.game || detectLegacyGame)().catch(() => "");
  if (!isLive()) return null;
  if (!game) return refused("game");
  const work = await readVegetationWork(part, deps).catch(() => null);
  if (!isLive()) return null;
  return work
    ? { status: "ready", work, reason: "", detail: "" }
    : refused("failed");
}

/**
 * Работа растительности части `part`: `{ status, work: { project, scenes } | null, reason, detail }` (`loading`, `ready`, `refused`; причины — слова мест: `unsupported`, `game`, `failed`).
 * `deps` — подмена для проверок: `supported`, `game`, `code`, `contract`.
 */
export function useVegetationWork(part, deps = {}) {
  const [state, setState] = useState(LOADING);
  const id = part?.id || "";
  const code = part?.work?.code || "";
  useEffect(() => {
    let live = true;
    setState(LOADING);
    loadWork(part, deps, () => live).then(
      (next) => live && next && setState(next),
      () => live && setState(refused("failed")),
    );
    return () => {
      live = false;
    };
    // Работа определяется номером карточки и кодом; подмена `deps` и новая запись той же карточки её не перечитывают.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, code]);
  return state;
}
