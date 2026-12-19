import { useEffect, useState } from "react";
import { getCloudDownloadGrant, placePreviewSupported, readPlacePreview } from "../../../api.js";
import { detectLegacyGame } from "../../workshop/install-queue/game-root.js";
import { loadSceneAsset } from "../../workshop/model-stage/scene-asset.js";
import { releaseSceneSheetSource, setSceneSheetSource, sheetSourceKey } from "../../workshop/model-stage/scene-textures.js";
import { SCENE_SHOTS } from "../part-covers/scene-cover-shots.js";
import { isHangarPart, placeScenesOf, propsFamilyOf } from "./place-kind.js";
import { createOnce, packageOf } from "./preview-package.js";
import { partRevisionOf } from "./preview-revision.js";

/*
 * Загрузка «места» части для предпросмотра каталога (WP5, P1, 26.11.2026): штатная сцена мастерской (дорога, дуб, куст, изгородь, земля, мегамолл) с листами автора поверх листов игры игрока.
 * Облик и рамку даёт та же таблица, что у печи обложек (`SCENE_SHOTS`, `part-covers/scene-cover-shots.js`), — сцену здесь никто не строит, окно держит готовые.
 *
 * Ход (`usePlacePreview`): есть ли Astral Desktop → какие штатные сцены подходят части (`place-kind.js`) → есть ли игра (листы игры окно читает само) → пакет части (разрешение каталога) →
 * у каждой подходящей сцены окно называет её листы (`needOf`: записи из разобранной сцены, главный процесс веб-ресурсы не читает) → Desktop смотрит файлы части и отвечает, у каких сцен
 * хватает листов автора, и отдаёт эти листы (`place-preview.js` главного процесса, один канал `readPlacePreview`) → источник листов кадра: листы автора — свои, остальное — «не мой»
 * (`undefined`, `scene-textures.js: askSource`) и идёт читателю игры. Источник один на окно: ставится до первого листа и снимается на выходе, но только свой.
 *
 * Состояние: `{ status, scenes, reason, detail }`. `status`: `loading`; `ready` — `scenes` = подходящие сцены, лучшая (по числу совпавших листов) первой; `refused` — места не будет, `reason`:
 * `unsupported` (нет Astral Desktop или в нём нет канала), `kind` (у части нет штатной сцены), `game` (нет GTA V), `package` (пакет не получен), `untrusted` (подпись пакета не сошлась),
 * `large` (файлы больше предела), `empty` (в пакете нет моделей и словарей), `nomatch` (листов штатной сцены у автора не хватает), `models` (листов не хватает, а у части свои модели и карта автора:
 * живого предпросмотра таких мест ещё нет — слова честнее, чем «нет листов»), `failed` (прочее, слова Desktop — в `detail`).
 * Причина приходит от Desktop КОДОМ (`PLACE_*`), текст ошибки не разбирается. Слова — в `PlacesView.jsx`.
 *
 * Кадр сцены — второй хук (`usePlaceShot`): строится после того, как источник листов встал (дуб печёт лист листвы из листов, и лист автора должен быть виден ему).
 */

export const PLACE_REASONS = Object.freeze(["unsupported", "kind", "game", "package", "untrusted", "large", "empty", "nomatch", "models", "enclosed", "hall", "noplaces", "failed"]);

const LOADING = Object.freeze({ status: "loading", scenes: [], reason: "", detail: "" });
const refused = (reason, detail = "") => ({ status: "refused", scenes: [], reason, detail });

const REASON_BY_CODE = Object.freeze({
  PLACE_KIND: "kind",
  PLACE_PACKAGE: "package",
  PLACE_GAME: "game",
  PLACE_TOO_LARGE: "large",
  PLACE_NO_MATCH: "nomatch",
  PLACE_MODELS: "models",
  PLACE_ENCLOSED: "enclosed",
  PLACE_HALL: "hall",
  PLACE_EMPTY: "empty",
  PLACE_NO_PLACES: "noplaces",
  PLACE_UNTRUSTED: "untrusted",
  PLACE_FAILED: "failed",
});

/** Причина отказа Desktop (`{ code, message }`): по коду; слова Desktop нужны только у «прочего» — как подробность. */
export function placeReasonOf(refusal) {
  const reason = REASON_BY_CODE[String(refusal?.code || "")] || "failed";
  return { reason, detail: reason === "failed" ? String(refusal?.message || "") : "" };
}

/**
 * Листы штатной сцены, которые у неё просит кадр: записи разобранной сцены с адресом в игре или наборе (у картинок поставки адреса нет — их кадр читает сам), без повторов по ключу листа.
 * @returns {Array<{ game?: string, set?: string, resource?: string, texture: string }>}
 */
export function needOf(asset) {
  const seen = new Set();
  const out = [];
  for (const entry of asset?.textures || []) {
    if (entry?.file) continue;
    const key = sheetSourceKey(entry);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(entry.game ? { game: entry.game, texture: entry.texture } : { set: entry.set, resource: entry.resource, texture: entry.texture });
  }
  return out;
}

/* Пока Desktop разбирает файлы части, ту же просьбу не шлют второй раз: закрыли окно и открыли снова — это та же работа. */
const readOnce = createOnce((input) => `${input.manifest.id}@${input.manifest.version}:${input.kind}:${input.variant || ""}:${(input.scenes || []).map(({ scene }) => scene).join(",")}`);

/** Только для тестов: сколько просьб к Desktop сейчас идёт и сброс. */
export const buildingPlaceCount = () => readOnce.count();
export const forgetBuildingPlaces = () => readOnce.forget();

/* Список листов одной сцены для заявки: кадр сцены строится и тут же отпускается, нужен только её адрес. */
async function probeScene(name, deps) {
  const make = (deps.shots || SCENE_SHOTS)[name];
  if (typeof make !== "function") return null;
  const shot = await make().catch(() => null);
  if (!shot?.url) return null;
  try {
    const textures = needOf(await (deps.loadAsset || loadSceneAsset)(shot.url));
    return textures.length ? { scene: name, textures } : null;
  } catch {
    return null;
  } finally {
    shot.release?.();
  }
}

/** Источник листов кадра: листы автора — его, остальные — «не мой» (`undefined`): их читает игра игрока. */
function authorSource(sheets) {
  const byKey = new Map(sheets.map((sheet) => [String(sheet.key).toLowerCase(), sheet.bytes]));
  return (entry) => {
    const bytes = byKey.get(sheetSourceKey(entry));
    return bytes ? createImageBitmap(new Blob([bytes], { type: "image/webp" })) : undefined;
  };
}

async function loadPlace(part, deps, isLive) {
  if (!(deps.supported || placePreviewSupported)()) return refused("unsupported");
  const candidates = placeScenesOf(part);
  if (!candidates.length) return refused("kind");
  /* Листы игры окно читает само (`readWorkshopTextures`), ему нужна игра, которую оно находит (`detectLegacyGame`): без неё сцена стояла бы средним цветом вместо листов. */
  const game = await (deps.game || detectLegacyGame)().catch(() => "");
  if (!isLive()) return null;
  if (!game) return refused("game");
  const pack = await packageOf(part, deps.grant || getCloudDownloadGrant);
  if (!isLive()) return null;
  if (!pack) return refused("package");
  const scenes = [];
  for (const name of candidates) {
    const probe = await probeScene(name, deps);
    if (!isLive()) return null;
    if (probe) scenes.push(probe);
  }
  if (!scenes.length) return refused("failed");
  const answer = await readOnce({ kind: "stat", manifest: pack.manifest, baseUrl: pack.baseUrl, scenes }, deps.read || readPlacePreview);
  if (!isLive()) return null;
  if (!answer) return refused("unsupported");
  if (answer.refused) {
    const { reason, detail } = placeReasonOf(answer.refused);
    return refused(reason, detail);
  }
  const known = new Set(scenes.map(({ scene }) => scene));
  const matched = (Array.isArray(answer.scenes) ? answer.scenes : []).map((row) => String(row?.scene || "")).filter((name) => known.has(name));
  if (!matched.length) return refused("nomatch");
  return { status: "ready", scenes: matched, reason: "", detail: "", sheets: Array.isArray(answer.sheets) ? answer.sheets : [] };
}

/**
 * Место части `part` (`{ id, manifest?, packageBaseUrl?, catalogSlot, categoryLabel }`). `deps` — подмена для проверок: `supported`, `game`, `grant`, `read`, `shots`, `loadAsset`.
 * Источник листов кадра ставится вместе с готовым ответом и уходит вместе с ним (выход из вида, смена части).
 */
export function usePlacePreview(part, deps = {}) {
  const [state, setState] = useState(LOADING);
  const id = part?.id || "";
  const revision = partRevisionOf(part);
  useEffect(() => {
    if (!id) {
      setState(refused("package"));
      return undefined;
    }
    let live = true;
    let source = null;
    setState(LOADING);
    loadPlace(part, deps, () => live)
      .then((next) => {
        if (!live || !next) return;
        if (next.status === "ready") {
          source = authorSource(next.sheets);
          setSceneSheetSource(source);
          setState({ status: "ready", scenes: next.scenes, reason: "", detail: "" });
          return;
        }
        setState(next);
      })
      .catch((error) => {
        if (live) setState(refused("failed", String(error?.message || error || "")));
      });
    return () => {
      live = false;
      if (source) releaseSceneSheetSource(source);
    };
    // Место определяется номером части и её версией (вышла новая — листы другие); подмена `deps` и новая ссылка на ту же часть его не пересобирают.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, revision]);
  return state;
}

/*
 * Ангар автора (P2, 28.11.2026). Главный процесс папку веб-ресурсов не читает, а сцена ангара нужна ему в одном месте: адреса словарей листов штатных вещей (`hangarHint` печи обложек).
 * Окно берёт их из той же штатной сцены ангара (`HANGAR_INVENTORY.scene`) и присылает заявкой: записи `{ game, texture }`.
 */
async function hangarHintOf(deps) {
  const contract = await (deps.contract ? deps.contract() : import("@modovik/climb-contract/recolor/hangar"));
  const asset = await (deps.loadAsset || loadSceneAsset)(contract.HANGAR_INVENTORY.scene.url);
  return needOf(asset).filter((entry) => entry.game);
}

async function loadHangar(part, deps, isLive) {
  if (!(deps.supported || placePreviewSupported)()) return refused("unsupported");
  if (!isHangarPart(part)) return refused("kind");
  const game = await (deps.game || detectLegacyGame)().catch(() => "");
  if (!isLive()) return null;
  if (!game) return refused("game");
  const pack = await packageOf(part, deps.grant || getCloudDownloadGrant);
  if (!isLive()) return null;
  if (!pack) return refused("package");
  const hint = await hangarHintOf(deps).catch(() => []);
  if (!isLive()) return null;
  if (!hint.length) return refused("failed");
  const answer = await readOnce({ kind: "hangar", manifest: pack.manifest, baseUrl: pack.baseUrl, hint }, deps.read || readPlacePreview);
  if (!isLive()) return null;
  if (!answer) return refused("unsupported");
  if (answer.refused) {
    const { reason, detail } = placeReasonOf(answer.refused);
    return refused(reason, detail);
  }
  if (!answer.scene) return refused("failed");
  return { scene: answer.scene, sheets: Array.isArray(answer.sheets) ? answer.sheets : [] };
}

/**
 * Ангар автора части `part`: состояние `{ status, hangar: { url } | null, reason, detail }` (`loading`, `ready`, `refused`; причины — как у `usePlacePreview`, плюс `noplaces`: на местах
 * ангара нет моделей автора). Сцена — адрес Blob окна, листы автора — источник листов кадра (листы игры — «не мой», их читает окно само); оба уходят вместе с видом, источник — только свой.
 * `deps` — подмена для проверок: `supported`, `game`, `grant`, `read`, `contract`, `loadAsset`.
 */
export function usePlaceHangar(part, deps = {}) {
  const [state, setState] = useState({ status: "loading", hangar: null, reason: "", detail: "" });
  const id = part?.id || "";
  const revision = partRevisionOf(part);
  useEffect(() => {
    if (!id) {
      setState({ ...refused("package"), hangar: null });
      return undefined;
    }
    let live = true;
    let source = null;
    let url = "";
    setState({ status: "loading", hangar: null, reason: "", detail: "" });
    loadHangar(part, deps, () => live)
      .then((next) => {
        if (!live || !next) return;
        if (next.status === "refused") {
          setState({ ...next, hangar: null });
          return;
        }
        url = URL.createObjectURL(new Blob([next.scene]));
        source = authorSource(next.sheets);
        setSceneSheetSource(source);
        setState({ status: "ready", hangar: { url }, reason: "", detail: "" });
      })
      .catch((error) => {
        if (live) setState({ ...refused("failed", String(error?.message || error || "")), hangar: null });
      });
    return () => {
      live = false;
      if (source) releaseSceneSheetSource(source);
      if (url) URL.revokeObjectURL(url);
    };
    // Как у `usePlacePreview`: ангар определяется номером части и её версией.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, revision]);
  return state;
}

/*
 * Место из моделей автора (P3, 28.11.2026): маппинг, мегамолл, растительность со своими `.ydr` и картами. Сюда окно приходит, когда штатная сцена части не сошлась и Desktop ответил `PLACE_MODELS`
 * (`StatPlaces`): у части со своими моделями и картой это «собрать из её файлов». Сцену собирает Desktop теми же шагами, что печь обложек (`buildModelPlace`), и присылает ответом: сцена ARS1,
 * листы (автора и те, что нить прочла у игры) и заголовок кадра (`frame`: `models` | `sky`, `head.view` — взгляд плана). Ответ без сцены или с отказом — причина по коду, как у остальных видов.
 */
const MODELS_REQUEST = Object.freeze({ kind: "models" });

/* `request` — вид заявки к Desktop: место из моделей (`models`) или ряд мастерской (`props`, с семейством); `null` — у части такого вида нет. */
async function loadModels(part, deps, isLive, request = MODELS_REQUEST) {
  if (!(deps.supported || placePreviewSupported)()) return refused("unsupported");
  if (!request) return refused("kind");
  const game = await (deps.game || detectLegacyGame)().catch(() => "");
  if (!isLive()) return null;
  if (!game) return refused("game");
  const pack = await packageOf(part, deps.grant || getCloudDownloadGrant);
  if (!isLive()) return null;
  if (!pack) return refused("package");
  const answer = await readOnce({ ...request, manifest: pack.manifest, baseUrl: pack.baseUrl }, deps.read || readPlacePreview);
  if (!isLive()) return null;
  if (!answer) return refused("unsupported");
  if (answer.refused) {
    const { reason, detail } = placeReasonOf(answer.refused);
    return refused(reason, detail);
  }
  if (!answer.scene) return refused("failed");
  return { scene: answer.scene, sheets: Array.isArray(answer.sheets) ? answer.sheets : [], frame: String(answer.frame || "models"), view: answer.head?.view || null, ghost: answer.ghost === true };
}

/**
 * Место из моделей автора части `part`: `{ status, models: { url, frame, view, ghost } | null, reason, detail }` (`loading`, `ready`, `refused`; причины — как у `usePlacePreview`). Сцена — адрес Blob
 * окна, листы — источник листов кадра: свои листы ответа, остальные — «не мой» (их читает окно само); оба уходят вместе с видом, источник — только свой. `deps`: `supported`, `game`, `grant`, `read`.
 */
export function usePlaceModels(part, deps = {}, request = MODELS_REQUEST) {
  const [state, setState] = useState({ status: "loading", models: null, reason: "", detail: "" });
  const id = part?.id || "";
  const revision = partRevisionOf(part);
  useEffect(() => {
    if (!id) {
      setState({ ...refused("package"), models: null });
      return undefined;
    }
    let live = true;
    let source = null;
    let url = "";
    setState({ status: "loading", models: null, reason: "", detail: "" });
    loadModels(part, deps, () => live, request)
      .then((next) => {
        if (!live || !next) return;
        if (next.status === "refused") {
          setState({ ...next, models: null });
          return;
        }
        url = URL.createObjectURL(new Blob([next.scene]));
        source = authorSource(next.sheets);
        setSceneSheetSource(source);
        setState({ status: "ready", models: { url, frame: next.frame, view: next.view, ghost: next.ghost }, reason: "", detail: "" });
      })
      .catch((error) => {
        if (live) setState({ ...refused("failed", String(error?.message || error || "")), models: null });
      });
    return () => {
      live = false;
      if (source) releaseSceneSheetSource(source);
      if (url) URL.revokeObjectURL(url);
    };
    // Как у `usePlaceHangar`: место определяется номером части и её версией.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, revision]);
  return state;
}

/*
 * Зал (P4, 28.11.2026): интерьер редукса (`interior`) или закрытая оболочка маппинга (`enclosed`, сюда приходит часть, у которой Desktop на заявку `models` ответил `PLACE_ENCLOSED`). Сцену зала и
 * позы взгляда собирает Desktop тем же ходом, что печь обложек (`place-preview-hall.js`); ответ: сцена ARS1, листы и `pose` — глаз лучшего кадра плана (`{ eye, yaw, pitch, fov }`).
 */
async function loadHall(part, variant, deps, isLive) {
  if (!(deps.supported || placePreviewSupported)()) return refused("unsupported");
  const game = await (deps.game || detectLegacyGame)().catch(() => "");
  if (!isLive()) return null;
  if (!game) return refused("game");
  const pack = await packageOf(part, deps.grant || getCloudDownloadGrant);
  if (!isLive()) return null;
  if (!pack) return refused("package");
  const answer = await readOnce({ kind: "hall", variant, manifest: pack.manifest, baseUrl: pack.baseUrl }, deps.read || readPlacePreview);
  if (!isLive()) return null;
  if (!answer) return refused("unsupported");
  if (answer.refused) {
    const { reason, detail } = placeReasonOf(answer.refused);
    /* Журнал окна: что именно не вышло, по словам Desktop; игроку это не показывается. */
    if (reason === "hall") console.warn(`[место] зал не собран: ${answer.refused.message || ""}`);
    return refused(reason, detail);
  }
  if (!answer.scene || !answer.pose) return refused("failed");
  return { scene: answer.scene, sheets: Array.isArray(answer.sheets) ? answer.sheets : [], pose: answer.pose };
}

/**
 * Зал части `part`: `{ status, hall: { url, pose } | null, reason, detail }` (`loading`, `ready`, `refused`; причины — как у `usePlacePreview`, плюс `hall`: печь зал не собрала). `variant` —
 * `interior` | `enclosed`. Сцена — адрес Blob окна, листы — источник листов кадра (листы игры в ответе тоже, остальное читает окно само); оба уходят вместе с видом, источник — только свой.
 * `deps`: `supported`, `game`, `grant`, `read`.
 */
export function usePlaceHall(part, variant = "interior", deps = {}) {
  const [state, setState] = useState({ status: "loading", hall: null, reason: "", detail: "" });
  const id = part?.id || "";
  const revision = partRevisionOf(part);
  useEffect(() => {
    if (!id) {
      setState({ ...refused("package"), hall: null });
      return undefined;
    }
    let live = true;
    let source = null;
    let url = "";
    setState({ status: "loading", hall: null, reason: "", detail: "" });
    loadHall(part, variant, deps, () => live)
      .then((next) => {
        if (!live || !next) return;
        if (next.status === "refused") {
          setState({ ...next, hall: null });
          return;
        }
        url = URL.createObjectURL(new Blob([next.scene]));
        source = authorSource(next.sheets);
        setSceneSheetSource(source);
        setState({ status: "ready", hall: { url, pose: next.pose }, reason: "", detail: "" });
      })
      .catch((error) => {
        if (live) setState({ ...refused("failed", String(error?.message || error || "")), hall: null });
      });
    return () => {
      live = false;
      if (source) releaseSceneSheetSource(source);
      if (url) URL.revokeObjectURL(url);
    };
    // Как у `usePlaceModels`: зал определяется номером части, её версией и вариантом.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, revision, variant]);
  return state;
}

/**
 * Ряд мастерской с моделями автора (16.12.2026): банкоматы и остановки части. Сцену Desktop собирает тем же ходом, что печь обложек (`place-preview-props.js` → `workshopRows`), и отвечает
 * как вид моделей (`frame: "models"`, `head.view` — взгляд ряда), поэтому состояние то же, что у `usePlaceModels`: `{ status, models: { url, frame, view, ghost } | null, reason, detail }`;
 * `noplaces` — моделей семейства у автора нет. Часть не банкоматов и не остановок — отказ `kind`.
 */
export const usePlaceProps = (part, deps = {}) => {
  const family = propsFamilyOf(part);
  return usePlaceModels(part, deps, family ? { kind: "props", family, variant: family } : null);
};

const SHOT_LOADING =Object.freeze({ status: "loading", shot: null });

/**
 * Кадр штатной сцены `scene` (`{ url, look, frame, objects? }` из `SCENE_SHOTS`): строится после того, как источник листов встал, и освобождается вместе с видом. Пустое имя — ждём.
 * `status`: `loading`, `ready` (`shot.objects` — готовый список объектов кадра), `failed`.
 * `options` — заявка кадру (`{ project }`: работа растительности красит листву и кусты сцены, как печь обложек работ, `vegetation-works.js`); новая заявка — новый кадр, поэтому её держат одной ссылкой.
 */
export function usePlaceShot(scene, deps = {}, options = undefined) {
  const [state, setState] = useState(SHOT_LOADING);
  useEffect(() => {
    setState(SHOT_LOADING);
    const make = scene ? (deps.shots || SCENE_SHOTS)[scene] : null;
    if (typeof make !== "function") return undefined;
    let live = true;
    let built = null;
    let objects = null;
    (async () => {
      built = await make(options);
      /* Ушли, пока кадр строился: выход уже отработал, и отпустить построенное больше некому. */
      if (!live) {
        built?.release?.();
        return;
      }
      if (!built?.url) throw new Error("scene");
      objects = typeof built.objects === "function" ? built.objects() : null;
      if (live) setState({ status: "ready", shot: { scene, url: built.url, look: built.look, frame: built.frame, objects } });
    })().catch(() => {
      if (live) setState({ status: "failed", shot: null });
    });
    return () => {
      live = false;
      for (const item of objects || []) item?.dispose?.();
      built?.release?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, options]);
  return state;
}
