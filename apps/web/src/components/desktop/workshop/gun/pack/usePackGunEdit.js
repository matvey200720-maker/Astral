/*
 * Правка ствола на месте, в экране «Ганпак» (вариант 1 мастерской, слово владельца 10.12.2026): «нажал на карабин — просто зумится на карабин… дальше на месте:
 * выбор модели, обязательно видимая кнопка „модель из другого ганпака“, размеры». Без перехода в редактор и без новой загрузки: правка пишется в черновик ствола —
 * тот же, что откроет редактор, — и сцена пака перерисовывает только этот ствол (модель — `showModel`, размер — `setScale` сразу, без чтения модели).
 *
 * Модель сменилась, а слои покраски лежат по деталям прежней: редактор при открытии сверит их с новой моделью (`reconcileMaterials`), как при выборе в «Моделях».
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BODY_ROLES,
  MODEL_MATERIAL_OPACITY,
  MODEL_OPACITY,
  addLayer,
  createFillLayer,
  createGunProject,
  createMaterial,
  materialRole,
  normalizeModelGlow,
  normalizeModelMaterial,
  normalizeModelOpacity,
  normalizeModelScale,
  normalizeModelTint,
  removeLayer,
} from "@modovik/gun-studio";
import { keepModelThumbnailBlob, readModelThumbnails } from "../gun-images.js";
import {
  readDonorTable,
  rememberDonorPick,
  donorPickerItems,
} from "../gun-donors.js";
import { gunDraftReader, readGunDraft, writeGunDraft } from "../gun-drafts.js";
import { standardGunModelId } from "../gun-models.js";
import {
  renderModelThumbnail,
  queueModelThumbnail,
} from "../model-thumbnail.js";
import { studioProfile } from "../studio-profiles.js";
import { thumbnailIdentity } from "../GunStudio.jsx";
import { fill, count, trKey } from "../gun-copy.js";
import { tr } from "../../../../../locales/ui.js";
import { STANDARD_LOOK, sameLook, sceneLook } from "./pack-look.js";

/* Детали, на которые ложится перекраска «Всё сразу»: как у «Перекрасить» редактора (`materialsFor` в GunStudio). */
const RECOLOUR_FITS = {
  body: (role) => BODY_ROLES.has(role),
  mag: (role) => role === "mag",
  all: (role) => role !== "decal",
};

/* Ползунок размера пишет черновик, когда рука остановилась: сцена растёт сразу, запись — одна на жест. */
const SCALE_WRITE_MS = 300;
const NO_VARIANTS = Object.freeze([]);
const NO_TRAITS = Object.freeze({
  sizable: NO_VARIANTS,
  shapeable: NO_VARIANTS,
  scale: 1,
  look: STANDARD_LOOK,
});

/*
 * Черновик ствола с доски — сразу на штатной модели полки (`standardGunModelId`), а не с пустым `modelId`: скрытая студия
 * «Поставить ганпак» сверяет модель черновика и отказывала таким стволам («модели из сборки нет на этом компьютере», альфа 155,
 * заход 11.12). Черновик 155 с пустым `modelId` доводится тем же путём; донор и модель, выбранная в редакторе, не трогаются.
 */
function changeDraft(slot, change) {
  const profile = studioProfile("weapon");
  const stored = readGunDraft(slot);
  const project = stored
    ? { ...stored, modelId: stored.modelId || standardGunModelId(slot) }
    : createGunProject({
        name: profile.slotName(slot),
        modelId: standardGunModelId(slot),
      });
  writeGunDraft(slot, change({ ...project }));
}

export function usePackGunEdit({
  enabled,
  slot,
  slots = NO_VARIANTS,
  /* Доска пака на экране: со студии ствола возвращаются к паку, а черновики там правились — выбор стволов читается заново. */
  active = true,
  scene,
  models,
  donorCatalog,
  shownStamps,
  onEdited,
  onNotice,
}) {
  const [version, setVersion] = useState(0);
  const [donorOpen, setDonorOpen] = useState(false);
  const [thumbs, setThumbs] = useState(() => new Map());
  const asked = useRef(new Set());
  const editedRef = useRef(onEdited);
  editedRef.current = onEdited;
  /* Выбор стволов пака для «Всё сразу» (`traits` ниже): ответ на ствол живёт, пока его черновик не переписан. */
  const traitsCache = useRef({
    models: null,
    version: -1,
    active: true,
    byslot: new Map(),
  });

  const choice = useMemo(
    () => (enabled && slot ? models.choiceOf(slot) : null),
    // `version` — черновик переписан здесь же: выбор читается заново.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabled, slot, models, version],
  );
  const variants = choice?.variants || NO_VARIANTS;
  const draftScale = choice?.scale ?? 1;
  const [scale, setScaleShown] = useState(draftScale);
  useEffect(() => setScaleShown(draftScale), [draftScale, slot]);
  useEffect(() => setDonorOpen(false), [slot]);

  /* Сцена берёт новое задание этого ствола: подпись — сразу в «уже показано», чтобы эффект экрана не просил то же второй раз. */
  const redraw = useCallback(() => {
    const job = models.jobOf(slot);
    if (!job) return;
    shownStamps.current.set(slot, job.stamp);
    scene?.showModel(slot, job);
  }, [models, slot, scene, shownStamps]);

  const chooseModel = useCallback(
    (modelId) => {
      if (!slot || modelId === choice?.model?.id) return;
      changeDraft(slot, (project) => ({ ...project, modelId }));
      setVersion((value) => value + 1);
      redraw();
      editedRef.current?.();
    },
    [slot, choice, redraw],
  );

  /* «Модель из другого ганпака»: ствол этого же вида уже есть плиткой каталога, другой вид встаёт донором и запоминается за полкой — как в «Моделях» редактора. */
  const pickDonor = useCallback(
    (mod) => {
      setDonorOpen(false);
      const id = `catalog:${mod.id}`;
      if (!variants.some((entry) => entry.id === id))
        rememberDonorPick(slot, mod.id);
      chooseModel(id);
    },
    [slot, variants, chooseModel],
  );
  const donorItems = useMemo(
    () =>
      donorOpen && slot
        ? donorPickerItems([], donorCatalog?.(slot) || [])
        : NO_VARIANTS,
    [donorOpen, slot, donorCatalog],
  );
  const activeDonorId =
    choice?.model?.source === "catalog" ? choice.model.key : "";

  const writeTimer = useRef(0);
  const pendingScale = useRef(null);
  const flushScale = useCallback(() => {
    clearTimeout(writeTimer.current);
    const pending = pendingScale.current;
    pendingScale.current = null;
    if (!pending) return;
    changeDraft(pending.slot, (project) => ({
      ...project,
      modelScale: pending.value,
    }));
    traitsCache.current.byslot.delete(pending.slot);
    const job = models.jobOf(pending.slot);
    if (job) shownStamps.current.set(pending.slot, job.stamp);
    editedRef.current?.();
  }, [models, shownStamps]);
  useEffect(() => flushScale, [slot, flushScale]);
  const setScale = useCallback(
    (value) => {
      if (!slot) return;
      const next = normalizeModelScale(value);
      setScaleShown(next);
      scene?.setScale(slot, next);
      pendingScale.current = { slot, value: next };
      clearTimeout(writeTimer.current);
      writeTimer.current = setTimeout(flushScale, SCALE_WRITE_MS);
    },
    [slot, scene, flushScale],
  );

  /*
   * Что у каждого ствола пака умеет «Всё сразу»: размер у ствола игры, пака и скина каталога (своя .glb размера не держит), материал — у ствола игры.
   * Выбор ствола читается один раз на ствол, а не четыре на каждую добавку и корзину (замер 12.12: каждая из четырёх проверок собирала реестр
   * моделей заново у всех стволов пака): ответ живёт, пока не сменились `version` (черновик переписан здесь же), модели, экран пака и пока ствол в паке;
   * новому стволу — один ответ, остальные берутся готовыми. Черновики читаются таблицей разом (`gunDraftReader`).
   */
  const traits = useMemo(() => {
    if (!enabled) return NO_TRAITS;
    const cache = traitsCache.current;
    if (
      cache.models !== models ||
      cache.version !== version ||
      cache.active !== active
    ) {
      Object.assign(cache, { models, version, active, byslot: new Map() });
    }
    const inPack = new Set(slots);
    for (const known of cache.byslot.keys())
      if (!inPack.has(known)) cache.byslot.delete(known);
    const missing = slots.filter((one) => !cache.byslot.has(one));
    if (missing.length) {
      const read = gunDraftReader();
      for (const one of missing)
        cache.byslot.set(one, models.choiceOf(one, read(one)));
    }
    const sizable = [];
    const shapeable = [];
    const scales = new Set();
    const looks = [];
    for (const one of slots) {
      const choice = cache.byslot.get(one);
      if (choice?.sizable) {
        sizable.push(one);
        scales.add(choice.scale ?? 1);
      }
      if (choice?.shapeable) {
        shapeable.push(one);
        looks.push(choice.look || STANDARD_LOOK);
      }
    }
    const first = looks[0] || STANDARD_LOOK;
    return {
      sizable,
      shapeable,
      scale: scales.size === 1 ? [...scales][0] : 1,
      look: looks.every((look) => sameLook(look, first))
        ? first
        : STANDARD_LOOK,
    };
  }, [enabled, slots, models, version, active]);

  /* «Всё сразу» (вариант 1): один размер на все стволы пака, у которых он есть (своя .glb размера не держит). Сцена — сразу, черновики — одной записью на жест. */
  const sizableSlots = traits.sizable;
  const commonScale = traits.scale;
  const [allScale, setAllScaleShown] = useState(commonScale);
  useEffect(() => setAllScaleShown(commonScale), [commonScale]);
  const allTimer = useRef(0);
  const allPending = useRef(null);
  const flushAll = useCallback(() => {
    clearTimeout(allTimer.current);
    const pending = allPending.current;
    allPending.current = null;
    if (!pending) return;
    for (const one of pending.slots) {
      changeDraft(one, (project) => ({
        ...project,
        modelScale: pending.value,
      }));
      const job = models.jobOf(one);
      if (job) shownStamps.current.set(one, job.stamp);
    }
    setVersion((value) => value + 1);
    editedRef.current?.();
  }, [models, shownStamps]);
  useEffect(() => flushAll, [flushAll]);
  const scaleAll = useCallback(
    (value) => {
      const next = normalizeModelScale(value);
      setAllScaleShown(next);
      for (const one of sizableSlots) scene?.setScale(one, next);
      if (slot && sizableSlots.includes(slot)) setScaleShown(next);
      allPending.current = { slots: sizableSlots, value: next };
      clearTimeout(allTimer.current);
      allTimer.current = setTimeout(flushAll, SCALE_WRITE_MS);
    },
    [sizableSlots, scene, slot, flushAll],
  );

  /* «Всё сразу»: материал и непрозрачность — у стволов игры (у пака, скина каталога и своей .glb в игру едет только размер), те же поля
     черновика и те же правила, что у строки «Материал» редактора: стекло и рентген без своей прозрачности сразу видны, смена материала
     возвращает его цвет. Сцена — сразу, черновики — одной записью на жест. */
  const lookSlots = traits.shapeable;
  const commonLook = traits.look;
  const [allLook, setAllLookShown] = useState(commonLook);
  useEffect(() => setAllLookShown(commonLook), [commonLook]);
  const lookTimer = useRef(0);
  const lookPending = useRef(null);
  const flushLook = useCallback(() => {
    clearTimeout(lookTimer.current);
    const pending = lookPending.current;
    lookPending.current = null;
    if (!pending) return;
    for (const one of pending.slots) {
      changeDraft(one, (project) => ({
        ...project,
        modelMaterial: pending.look.material,
        modelOpacity: pending.look.opacity,
        modelTint: pending.look.tint,
        modelGlow: pending.look.glow,
      }));
      const job = models.jobOf(one);
      if (job) shownStamps.current.set(one, job.stamp);
    }
    setVersion((value) => value + 1);
    editedRef.current?.();
  }, [models, shownStamps]);
  useEffect(() => flushLook, [flushLook]);
  const changeLook = useCallback(
    (fields, { now = false } = {}) => {
      const next = { ...allLook, ...fields };
      setAllLookShown(next);
      const shown = sceneLook(next);
      for (const one of lookSlots) scene?.setLook?.(one, shown);
      lookPending.current = { slots: lookSlots, look: next };
      clearTimeout(lookTimer.current);
      if (now) flushLook();
      else lookTimer.current = setTimeout(flushLook, SCALE_WRITE_MS);
    },
    [allLook, lookSlots, scene, flushLook],
  );
  const lookHandlers = useMemo(
    () => ({
      onMaterial: (value) => {
        const material = normalizeModelMaterial(value);
        const fields = { material, tint: "" };
        if (
          allLook.material === "standard" &&
          material !== "standard" &&
          allLook.opacity === MODEL_OPACITY.standard
        )
          fields.opacity = MODEL_MATERIAL_OPACITY[material];
        changeLook(fields, { now: true });
      },
      onOpacity: (value) =>
        changeLook({ opacity: normalizeModelOpacity(value) }),
      onTint: (value) =>
        changeLook({ tint: normalizeModelTint(value) }, { now: true }),
      onGlow: (value) => changeLook({ glow: normalizeModelGlow(value) }),
      onReset: () => changeLook({ ...STANDARD_LOOK }, { now: true }),
    }),
    [allLook, changeLook],
  );

  /* «Перекрасить» на весь пак — тем же слоем заливки, что «Перекрасить» редактора: тон или сплошь, сила — прозрачность слоя. Детали
     берутся у модели на доске (у черновика, который ещё не открывали, их нет); ствол, что ещё грузится, пропускается со словом. Слои,
     положенные отсюда, помнятся до ухода с экрана — по ним «Исходный цвет» знает, что убирать. */
  const recoloured = useRef(new Map());
  const [recolourCount, setRecolourCount] = useState(0);
  const redrawSlot = useCallback(
    (one) => {
      const job = models.jobOf(one);
      if (!job) return;
      shownStamps.current.set(one, job.stamp);
      scene?.showModel(one, job);
    },
    [models, scene, shownStamps],
  );
  const recolourAll = useCallback(
    ({ colour, target, method, strength = 100 }) => {
      const fits = RECOLOUR_FITS[target] || RECOLOUR_FITS.body;
      const changed = [];
      let waiting = 0;
      for (const one of slots) {
        const draft = readGunDraft(one);
        const parts =
          scene?.partsOf?.(one) ||
          (draft?.materials || []).map((item) => ({
            name: item.name,
            width: item.width,
            height: item.height,
          }));
        if (!parts.length) {
          waiting += 1;
          continue;
        }
        const picked = parts.filter((part) => fits(materialRole(part.name)));
        if (!picked.length) continue;
        const ids = recoloured.current.get(one) || new Set();
        changeDraft(one, (project) => {
          const next = structuredClone(project);
          next.materials = next.materials || [];
          for (const part of picked) {
            if (!next.materials.some((item) => item.name === part.name))
              next.materials.push(
                createMaterial({
                  name: part.name,
                  ...(part.width ? { width: part.width } : {}),
                  ...(part.height ? { height: part.height } : {}),
                }),
              );
            const layer = createFillLayer({
              name: method === "tone" ? tr("Тон") : tr("Краска"),
              colour,
            });
            layer.blend = method === "tone" ? "color" : "source-over";
            layer.opacity = Math.max(
              5,
              Math.min(100, Math.round(Number(strength) || 100)),
            );
            ids.add(layer.id);
            addLayer(next, part.name, layer);
          }
          return next;
        });
        recoloured.current.set(one, ids);
        changed.push(one);
      }
      for (const one of changed) redrawSlot(one);
      if (changed.length) {
        setVersion((value) => value + 1);
        setRecolourCount((value) => value + 1);
        editedRef.current?.();
      }
      if (!changed.length)
        onNotice?.(
          waiting
            ? tr("Стволы ещё грузятся — перекрасить можно, когда они встанут")
            : tr("У этих стволов нет такой детали"),
          "error",
        );
      else
        onNotice?.(
          waiting
            ? fill(
                tr(
                  "Перекрашено: {list}. Ещё грузятся: {n} — нажмите «Перекрасить» ещё раз, когда встанут",
                ),
                {
                  list: count(changed.length, trKey("ствол|ствола|стволов")),
                  n: waiting,
                },
              )
            : fill(tr("Перекрашено: {list} — слой можно поправить в «Слоях»"), {
                list: count(changed.length, trKey("ствол|ствола|стволов")),
              }),
          waiting ? "warning" : "success",
        );
    },
    [slots, scene, redrawSlot, onNotice],
  );
  const recolourOriginal = useCallback(
    (target) => {
      const fits = RECOLOUR_FITS[target] || RECOLOUR_FITS.all;
      const changed = [];
      for (const [one, ids] of recoloured.current) {
        const draft = readGunDraft(one);
        const found = (draft?.materials || []).filter(
          (item) =>
            fits(materialRole(item.name)) &&
            item.layers.some((layer) => ids.has(layer.id)),
        );
        if (!found.length) continue;
        changeDraft(one, (project) => {
          const next = structuredClone(project);
          for (const item of found)
            for (const layer of item.layers)
              if (ids.has(layer.id)) {
                removeLayer(next, item.name, layer.id);
                ids.delete(layer.id);
              }
          return next;
        });
        if (!ids.size) recoloured.current.delete(one);
        changed.push(one);
      }
      if (!changed.length) {
        onNotice?.(tr("Перекрашенного этой панелью пока нет"), "error");
        return;
      }
      for (const one of changed) redrawSlot(one);
      setVersion((value) => value + 1);
      setRecolourCount((value) => value + 1);
      editedRef.current?.();
      onNotice?.(tr("Заводской цвет вернулся — это можно отменить"));
    },
    [redrawSlot, onNotice],
  );
  const canOriginal = useMemo(
    () => [...recoloured.current.values()].some((ids) => ids.size > 0),
    // `recolourCount` — перекраска здесь же: список слоёв сменился.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recolourCount],
  );

  /* «Вернуть всё» пака: недописанные жесты (размер, материал) не ложатся поверх стёртых черновиков, перекраска этой панели забыта, выбор
     читается заново. Зовётся до того, как экран сотрёт черновики: перерисовка придёт уже после. */
  const dropEdits = useCallback(() => {
    clearTimeout(writeTimer.current);
    clearTimeout(allTimer.current);
    clearTimeout(lookTimer.current);
    pendingScale.current = null;
    allPending.current = null;
    lookPending.current = null;
    recoloured.current.clear();
    setVersion((value) => value + 1);
    setRecolourCount((value) => value + 1);
  }, []);

  /* Картинки плиток: у каталога и поставки — своя обложка; ствол игры, «Мои паки», своя .glb — снимок, сделанный редактором раньше, иначе снимается здесь, в фоне. */
  useEffect(() => {
    if (!enabled || !slot || !variants.length) return undefined;
    let alive = true;
    const wanted = variants.filter(
      (entry) =>
        !entry.preview &&
        !asked.current.has(entry.id) &&
        thumbnailIdentity(entry),
    );
    if (!wanted.length) return undefined;
    for (const entry of wanted) asked.current.add(entry.id);
    const show = (id, url) =>
      alive && url && setThumbs((current) => new Map(current).set(id, url));
    void readModelThumbnails(wanted.map(thumbnailIdentity))
      .catch(() => new Map())
      .then((stored) => {
        /* Готовые снимки — одной перерисовкой доски, а не по плитке. */
        const ready = [];
        for (const entry of wanted) {
          const known = stored.get(thumbnailIdentity(entry));
          if (known) {
            ready.push([entry.id, known]);
            continue;
          }
          void queueModelThumbnail(async () => {
            if (!alive) return;
            const url = await models.urlOfVariant(slot, entry);
            const blob = await renderModelThumbnail(url, {
              finish: studioProfile("weapon").finish,
            });
            show(
              entry.id,
              keepModelThumbnailBlob(thumbnailIdentity(entry), blob),
            );
          }).catch(() => asked.current.delete(entry.id));
        }
        if (alive && ready.length)
          setThumbs((current) => {
            const next = new Map(current);
            for (const [id, url] of ready) next.set(id, url);
            return next;
          });
      });
    return () => {
      alive = false;
    };
  }, [enabled, slot, variants, models]);

  const donorOf = useCallback(
    (entry) =>
      entry.source === "catalog" &&
      (readDonorTable()[slot] || []).includes(entry.key),
    [slot],
  );

  return {
    slot,
    variants,
    model: choice?.model || null,
    sizable: Boolean(choice?.sizable),
    scale,
    setScale,
    all: {
      count: sizableSlots.length,
      scale: allScale,
      setScale: scaleAll,
      /* Материал и непрозрачность: `lookCount` стволов игры, `look` — поля черновика, `tint` — цвет, с которым встанет в игре. */
      lookCount: lookSlots.length,
      look: { ...allLook, tint: sceneLook(allLook).tint },
      ...lookHandlers,
      recolour: slots.length ? recolourAll : null,
      recolourOriginal,
      canOriginal,
    },
    chooseModel,
    dropEdits,
    thumbs,
    donorOf,
    donor: {
      open: donorOpen,
      setOpen: setDonorOpen,
      items: donorItems,
      activeModId: activeDonorId,
      pick: pickDonor,
    },
  };
}
