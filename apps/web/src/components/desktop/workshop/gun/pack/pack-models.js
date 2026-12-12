/*
 * Что показать на месте ствола в кадре «Ганпак»: модель и покраска его черновика — те же, что откроет редактор ствола.
 *
 * Покраска берётся так: кадр, снятый со студии при уходе из ствола (в нём и наклейки); иначе — кадр из хранилища, снятый с этого же черновика; иначе её собирает сам черновик
 * тем же холстом, что в мастерской (`bakeOutfitDraft`): без наклеек, их печатает только сцена студии по модели. Это старый черновик, который с появления экрана ни разу не открывали.
 */

import { buildModelRegistry, normalizeDetached, normalizeSlot, normalizeModelScale, projectIsEmpty } from "@modovik/gun-studio";
import { weaponByShelf } from "@modovik/rpf-inspector/weapon-identity";
import { locateLegacyGame } from "../../../../../features/workshop/install-queue/game-root.js";
import { attachmentMode, attachmentSelection, attachmentWeapon } from "../gun-attachments.js";
import { standardGunVariant } from "../gun-models.js";
import { gameWeaponModelsAvailable } from "../../../../../api.js";
import { DONORS_KEY, donorModelOf } from "../gun-donors.js";
import { readGunDraft } from "../gun-drafts.js";
import { OWN_MODELS_KEY, ownModels, resolveOwnModelUrl } from "../gun-own-models.js";
import { createPatternCache } from "../gun-patterns.js";
import { bakeOutfitDraft } from "../outfit-paint.js";
import { studioProfile } from "../studio-profiles.js";
import { READ_DEADLINE_MS, withDeadline } from "../read-deadline.js";
import { lendModel, recallModels } from "./model-handoff.js";
import { projectStamp, readPackPaint } from "./pack-store.js";
import { STANDARD_LOOK, projectLook, sceneLook } from "./pack-look.js";
import { lendStickerPrints } from "./pack-stickers.js";
import { uiLanguage } from "../gun-copy.js";
import { tr } from "../../../../../locales/ui.js";

const PAINT_SIZE = 1024;
const NO_ITEMS = Object.freeze([]);

/* Текст записи хранилища как есть: по нему видно, что запись сменилась, без разбора. */
function storedText(key) {
  try {
    return globalThis.localStorage?.getItem(key) || "";
  } catch {
    return "";
  }
}

/** Холст покраски в размер кадра «Ганпак»: большие листы экрану не нужны. */
export function paintCopy(source, most = PAINT_SIZE) {
  const scale = Math.min(1, most / Math.max(source.width, source.height, 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/* Основа детали для сборки из черновика: отделённые куски уже на своих местах листа, как у холста студии (`moveRegion`). */
function movedBase(image, records = []) {
  if (!records.length) return { image, width: image.width, height: image.height };
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0);
  for (const { from, to, size } of records) {
    const x = image.width / size[0];
    const y = image.height / size[1];
    context.drawImage(image, from.x * x, from.y * y, from.w * x, from.h * y, to.x * x, to.y * y, to.w * x, to.h * y);
  }
  return { image: canvas, width: canvas.width, height: canvas.height };
}

/** Читатель моделей экрана: адреса живут, пока открыт экран, и одна модель читается один раз. */
export function createPackModels({ library, catalogOf = () => [] }) {
  const profile = studioProfile("weapon");
  const urls = new Map();
  /* Простые модели игры, адрес которых отдан редактору взаймы (`model-handoff.js`): при уходе экрана реестр чистится. */
  const lentIds = new Set();
  /* Кадры, снятые со студии в этом заходе: слот → { stamp, paint }. */
  const handed = new Map();
  let patterns = null;

  const blobUrl = (result) => URL.createObjectURL(new Blob([result.bytes], { type: "model/gltf-binary" }));

  /*
   * Все модели, что могут стоять на этом стволе: те же плитки, что «Модели» редактора (игра, «Мои паки», каталог с донорами, свои .glb).
   * Реестр собирается из всего раздела «Ганпаки» каталога и всей библиотеки «Мои паки», поэтому не заново на каждый вызов: список плиток ствола
   * живёт, пока не сменилось то, из чего он собран (замер 12.12: четыре сборки на каждый ствол пака на каждую добавку и корзину — две трети
   * работы отрисовки). Подпись — список каталога и библиотеки (каждый держится одним массивом, пока не обновится), доступность игры, язык,
   * запись своих моделей и память доноров: донор встаёт в плитки сразу.
   */
  const variantsCache = new Map();
  function variantsOf(slot, catalogItems = catalogOf(slot) || NO_ITEMS) {
    const packs = library.packs;
    const signature = [catalogItems, packs, gameWeaponModelsAvailable(), uiLanguage(), storedText(OWN_MODELS_KEY), storedText(DONORS_KEY)];
    const kept = variantsCache.get(slot);
    if (kept && kept.signature.every((part, at) => Object.is(part, signature[at]))) return kept.variants;
    const registry = buildModelRegistry({
      builtin: profile.models(),
      game: profile.gameModels(slot),
      catalog: profile.catalogModels(slot, catalogItems),
      server: [],
      packs,
      custom: ownModels(profile.id),
    });
    const own = registry.slots.find((item) => item.slot === normalizeSlot(slot))?.variants || [];
    const custom = registry.entries.filter((entry) => entry.source === "custom" && entry.slot !== normalizeSlot(slot));
    const variants = [...own, ...custom];
    variantsCache.set(slot, { signature, variants });
    return variants;
  }

  function modelOf(slot, project) {
    const catalogItems = catalogOf(slot) || NO_ITEMS;
    const variants = variantsOf(slot, catalogItems);
    const model = variants.find((entry) => entry.id === project?.modelId) || standardGunVariant(variants, slot);
    if (!model) return { model: null, selection: {}, variants, shapeable: false };
    const target = profile.skin.target(model, slot, { catalogItems, serverTattoos: [] });
    const mode = attachmentMode(model, target);
    /* Материал и непрозрачность едут в игру у того же ствола, что и в редакторе (`shapeReachesGame` в GunStudio): модель игры, не пак и не своя .glb. */
    const shapeable = Boolean(target && !target.pack && target.installable && (typeof profile.skin.shapeInGame === "function" ? profile.skin.shapeInGame(target) : profile.skin.shapeInGame));
    /* Донор — модель другого ствола на этом (`gun-donors.js`): обвесы те же, что откроет студия. */
    const donor = donorModelOf(model, slot);
    const selection = attachmentSelection(attachmentWeapon(model, slot, mode, donor), mode, project?.attachments, donor);
    return { model, mode, selection, variants, shapeable };
  }

  async function readUrl(slot, { model, mode, selection }) {
    const attached = Object.keys(selection).length > 0;
    const game = () => locateLegacyGame("");
    const deadline = (promise) => withDeadline(promise, READ_DEADLINE_MS, () => tr("Модель слишком долго читается из игры — повторите или выберите другую."));
    if (attached && mode === "pack") {
      const gameRoot = await game().catch(() => "");
      return (await library.resolveAttachedModel({ ...model, id: `${model.id}~pack`, attachments: selection, gameRoot })).url;
    }
    if (attached && mode === "game") {
      const entry = { ...model, source: "game", weaponId: model.source === "game" ? model.weaponId : weaponByShelf(slot)?.model || "", attachments: selection };
      return blobUrl(await deadline(game().then((gameRoot) => profile.readGameModel({ entry, gameRoot, slotId: slot }))));
    }
    if (model.url) return model.url;
    if (model.source === "game") return blobUrl(await deadline(game().then((gameRoot) => profile.readGameModel({ entry: model, gameRoot, slotId: slot }))));
    if (model.source === "custom") return resolveOwnModelUrl(model);
    if (model.source === "gunpack") return library.resolveModelUrl(model);
    throw new Error(tr("У модели нет файла."));
  }

  async function paintOf(slot, project, stamp, bases, model) {
    if (!project || projectIsEmpty(project)) return null;
    const kept = handed.get(slot);
    if (kept?.stamp === stamp) return kept.paint;
    const saved = await readPackPaint(slot, stamp).catch(() => null);
    if (saved) return saved;
    patterns ||= createPatternCache();
    const usable = new Map();
    const detached = normalizeDetached(project.detached);
    for (const [name, image] of bases) if (image) usable.set(name, movedBase(image, detached[name]));
    /* Наклейки — отпечатками сцены редактора (`pack-stickers.js`): без них кадр после правки вне редактора выходил без наклеек, а в игре они есть. */
    const owner = await lendStickerPrints(slot, project, model).catch(() => "");
    const baked = await bakeOutfitDraft(owner ? { ...project, modelId: owner } : project, usable, patterns);
    const out = new Map();
    for (const [name, canvas] of baked) out.set(name, paintCopy(canvas));
    return out;
  }

  return {
    /**
     * Что стоит на стволе и из чего выбирать (вариант 1 мастерской: «Какой ствол в паке» прямо в строке ствола): `variants` — плитки моделей, `model` — выбранная,
     * `sizable` — размер этой модели уезжает в игру (ствол игры, «Мои паки», скин каталога; своя .glb подгоняется в редакторе), `scale` — размер из черновика.
     */
    choiceOf(slot, project = readGunDraft(slot)) {
      const { model, variants = [], shapeable } = modelOf(slot, project);
      const sizable = Boolean(model) && model.source !== "custom";
      return {
        model,
        variants,
        sizable,
        scale: project ? normalizeModelScale(project.modelScale) : 1,
        /* `look` — материал, непрозрачность, свой цвет и свечение из черновика; у ствола, чей материал в игру не едет, — штатный. */
        shapeable,
        look: shapeable ? projectLook(project) : STANDARD_LOOK,
      };
    },
    /** Адрес модели плитки для её миниатюры: без обвесов, тем же чтением, что ствол на доске. */
    urlOfVariant(slot, entry) {
      return readUrl(slot, { model: entry, mode: "", selection: {} });
    },
    /** Задание сцене на этот ствол, `null` — модели нет. `stamp` — подпись: та же, что в прошлый раз, значит кадр и так верный. */
    jobOf(slot, project = readGunDraft(slot)) {
      const chosen = modelOf(slot, project);
      if (!chosen.model) return null;
      const attachKey = Object.keys(chosen.selection).length ? JSON.stringify(chosen.selection) : "";
      const key = `${chosen.model.id}~${attachKey}`;
      const stamp = project ? projectStamp(project) : "";
      const scale = project ? normalizeModelScale(project.modelScale) : 1;
      return {
        key,
        stamp: `${key}|${stamp}|${scale}`,
        scale,
        look: chosen.shapeable ? sceneLook(projectLook(project)) : STANDARD_LOOK,
        detached: project ? normalizeDetached(project.detached) : {},
        url: () => {
          if (!urls.has(key)) {
            const pending = readUrl(slot, chosen);
            pending.catch(() => urls.delete(key));
            /* Прочитанная простая модель игры — редактору взаймы: он откроет её же и не станет читать заново. */
            if (!attachKey && !chosen.model.url && chosen.model.source === "game")
              pending.then(
                (url) => {
                  if (urls.get(key) !== pending) return;
                  lendModel(chosen.model.id, url);
                  lentIds.add(chosen.model.id);
                },
                () => {},
              );
            urls.set(key, pending);
          }
          return urls.get(key);
        },
        paint: (bases) => paintOf(slot, project, stamp, bases, key),
      };
    },
    /** Кадр покраски, снятый со студии при уходе из ствола. */
    hand(slot, stamp, paint) {
      handed.set(slot, { stamp, paint });
    },
    forget(slot) {
      handed.delete(slot);
    },
    dispose() {
      recallModels(lentIds);
      lentIds.clear();
      for (const pending of urls.values())
        pending.then(
          (url) => {
            if (String(url).startsWith("blob:")) URL.revokeObjectURL(url);
          },
          () => {},
        );
      urls.clear();
      handed.clear();
      patterns?.dispose?.();
    },
  };
}
