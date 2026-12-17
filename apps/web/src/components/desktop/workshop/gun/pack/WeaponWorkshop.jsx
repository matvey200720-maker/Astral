/*
 * Мастерская оружия: экран «Ганпак» и редактор ствола (владелец, 02.11.2026).
 *
 * «Ганпак» — первый инструмент колонки: человек набирает стволы, они становятся в кадре как на обложке пака, щелчок по стволу открывает его редактор, тот же значок ведёт обратно.
 * Редактор ствола — прежняя студия, у каждого ствола свой черновик. Открытие со страницы мода («Редактировать», `initialModel`) ведёт сразу в редактор, и выход возвращает на страницу.
 * Вход «этот ствол» — плитка на полке, скин и карандаш в библиотеке (`initialView: "gun"`, `features/workshop/weapon-entry.js`) — тоже сразу в редактор своего ствола, и выход возвращает туда, откуда пришли;
 * значок «Ганпак» в колонке ведёт на экран пака. Вход «Оружие» без `initialView` открывает именно пак.
 * Сцена пака создаётся один раз за заход и переживает переход в редактор: возврат к паку ничего не читает заново.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRailGroups } from "../../../../ui/useRailGroups.jsx";
import { lastWeaponSlot } from "../../../../../features/workshop/last-weapon-slot.js";
import { remember } from "../../../../../section-memory.js";
import GunStudio, { GUN_GROUPS, PAINTING, gunTools, packTool } from "../GunStudio.jsx";
import { clearGunDraft, gunDraftReader, readGunDraft } from "../gun-drafts.js";
import { installGunSkinHeadless } from "../gun-skin-host.js";
import { joinSkipped } from "../seed-take.js";
import { studioProfile } from "../studio-profiles.js";
import { useGunpackLibrary } from "../useGunpackLibrary.js";
import GunPackBoard from "./GunPackBoard.jsx";
import { FOCUS_MS, createGunPackScene } from "./gun-pack-scene.js";
import { holdThumbnails } from "../model-thumbnail.js";
import { createPackModels } from "./pack-models.js";
import { removeResetSkins, resetKeysOf, resetsInGame } from "./pack-reset.js";
import { editedPackSlots, slotInfo } from "./pack-rows.jsx";
import { clearPackReset, forgetPackPaint, markPackReset, projectStamp, readPackResets, readPackSlots, restampPackPaint, savePackPaint, writePackSlots } from "./pack-store.js";
import { forgetPackStickers, savePackStickers, savedStickerStamp, stickerPrintsOfProject, stickerSetStamp } from "./pack-stickers.js";
import { count, fill, trKey, uiLanguage } from "../gun-copy.js";
import { workshopV1Enabled } from "../../../../../features/workshop/workshop-v1/enabled.js";
import { usePackGunEdit } from "./usePackGunEdit.js";
import { tr, useTr } from "../../../../../locales/ui.js";

const known = (slot) => Boolean(slotInfo(slot));
const NO_ITEMS = Object.freeze([]);
/* Тот же список — тот же массив: от него зависит, не пора ли пересобрать плитки моделей (`pack-models.js`). */
const sameList = (a, b) => a.length === b.length && a.every((item, at) => item === b[at]);
const sameResets = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/* Скрытая установка ствола с донором ждёт ещё и скачивание его файлов в «Мои паки» (на медленной сети дольше обычных 90 с). */
const TAKE_TIMEOUT_MS = 240000;
/* Подлёт крупного плана ~0,9 с; ствол ещё собирается — кадр ждёт его, но фоновые снимки дольше этого не держим. */
const ZOOM_HOLD_MAX_MS = 2500;

export default function WeaponWorkshop({ initialSlot = "", initialModel = "", initialView = "", onSwitchSlot = null, onExit, onNotice, catalogOf = null, ...studioProps }) {
  useTr();
  const language = uiLanguage();
  const profile = studioProfile("weapon");
  /* Мастерская открыта на конкретном стволе (со страницы мода или со своего входа «этот ствол»): экран пака человек не видел, и «назад» ведёт не на него. */
  const direct = Boolean(initialModel) || initialView === "gun";
  const [view, setView] = useState(() => (direct ? "gun" : "pack"));
  /* Вариант 1 мастерской (альфа): щелчок по стволу не уводит в редактор, а берёт его крупным планом в этой же сцене (`scene.isolate`), и он правится на месте. */
  const v1 = useMemo(() => workshopV1Enabled(), []);
  const [picked, setPicked] = useState("");
  const [slots, setSlots] = useState(() => readPackSlots(known));
  const [statuses, setStatuses] = useState(() => new Map());
  const [hovered, setHovered] = useState("");
  const [progress, setProgress] = useState(null);
  /* Стволы с правками: черновики читаются при входе на экран и при смене списка, а не на каждое движение мыши. */
  const [touched, setTouched] = useState(() => []);
  /* Откатанные стволы, чей скин ещё стоит в игре: следующая установка снимет его (`pack-reset.js`). */
  const [resets, setResets] = useState(() => ({}));
  const [scene, setScene] = useState(null);
  const [sceneFailed, setSceneFailed] = useState(false);
  const library = useGunpackLibrary({ onNotice });
  const libraryRef = useRef(library);
  libraryRef.current = library;
  const catalogRef = useRef(catalogOf);
  catalogRef.current = catalogOf;
  /* Весь раздел «Ганпаки» — студии для «Выбрать из другого ганпака»: одна и та же функция, читает каталог в момент вызова (он мог догрузиться позже). */
  const donorCatalog = useCallback((slot) => catalogRef.current?.(slot) || [], []);
  const models = useMemo(
    () =>
      createPackModels({
        library: {
          get packs() {
            return libraryRef.current.packs;
          },
          resolveModelUrl: (entry) => libraryRef.current.resolveModelUrl(entry),
          resolveAttachedModel: (entry) => libraryRef.current.resolveAttachedModel(entry),
        },
        catalogOf: (slot) => catalogRef.current?.(slot) || NO_ITEMS,
      }),
    [],
  );
  useEffect(() => () => models.dispose(), [models]);
  /* Что уже показано на месте ствола: та же подпись — кадр и так верный, читать нечего. */
  const shownStamps = useRef(new Map());
  const focusTimer = useRef(0);
  const callbacks = useRef({});
  /*
   * Подлёт к стволу (вариант 1, альфа 155, п. 15: «первые секунды подвисает»): пока кадр едет, фоновые снимки плиток моделей ждут (`holdThumbnails`) — чтение
   * модели из игры, её разбор и перерисовка доски с новой плиткой шли прямо посреди подлёта. Отпускает доехавший кадр, «весь пак», уход с экрана или потолок.
   */
  const zoomHold = useRef({ release: null, timer: 0 });
  const endZoomHold = useCallback(() => {
    const hold = zoomHold.current;
    clearTimeout(hold.timer);
    hold.release?.();
    hold.release = null;
  }, []);
  const startZoomHold = useCallback(() => {
    endZoomHold();
    zoomHold.current.release = holdThumbnails();
    zoomHold.current.timer = setTimeout(endZoomHold, ZOOM_HOLD_MAX_MS);
  }, [endZoomHold]);
  useEffect(() => endZoomHold, [endZoomHold]);

  /* Сцена — при первом показе экрана: заход сразу в редактор со страницы мода её не заводит. */
  const packOpen = view === "pack";
  useEffect(() => {
    if (!packOpen || scene || sceneFailed) return;
    try {
      setScene(
        createGunPackScene({
          onHover: (slot) => setHovered(slot),
          onPick: (slot) => callbacks.current.edit?.(slot),
          onEmptyPick: () => callbacks.current.release?.(),
          onIsolateSettled: () => callbacks.current.settled?.(),
          onStatus: (slot, status) => setStatuses((current) => new Map(current).set(slot, status)),
        }),
      );
    } catch {
      setSceneFailed(true);
    }
  }, [packOpen, scene, sceneFailed]);
  useEffect(() => () => scene?.dispose(), [scene]);
  useEffect(() => () => clearTimeout(focusTimer.current), []);

  /*
   * Сцена следует за списком; модели и покраска — только у тех, чья подпись сменилась. Со входа на экран (и со сцены) читаются все стволы: черновики
   * могли поправить в редакторе. Добавка и корзина трогают только своего: у остальных подпись уже стоит в `shownStamps`, а черновик они не переписывали
   * (замер 12.12: проход по всем стволам читал таблицу черновиков и собирал задание шестнадцать раз на каждый щелчок).
   */
  const passed = useRef({ scene: null, packOpen: false });
  useEffect(() => {
    const entering = passed.current.scene !== scene || passed.current.packOpen !== packOpen;
    passed.current = { scene, packOpen };
    if (!scene || !packOpen) return;
    scene.setSlots(slots.map((slot) => ({ slot, family: slotInfo(slot)?.family || "" })));
    const read = gunDraftReader();
    for (const slot of slots) {
      if (!entering && shownStamps.current.has(slot)) continue;
      const job = models.jobOf(slot, read(slot));
      if (!job) {
        setStatuses((current) => new Map(current).set(slot, { state: "failed", message: tr("Модели этого ствола в поставке нет") }));
        continue;
      }
      if (shownStamps.current.get(slot) === job.stamp) continue;
      shownStamps.current.set(slot, job.stamp);
      scene.showModel(slot, job);
    }
  }, [scene, packOpen, slots, models]);

  /* Снова в паке, а модель не открылась: следующий заход попробует её заново (игру могли подключить). */
  useEffect(() => {
    for (const [slot, status] of statuses) if (status.state === "failed") shownStamps.current.delete(slot);
  }, [statuses]);

  /* Обработчики добавки и корзины не пересоздаются со списком: плитки сетки и строки доски на них не перерисовываются. */
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const changeSlots = useCallback((next) => {
    slotsRef.current = next;
    setSlots(next);
    writePackSlots(next);
  }, []);

  /* Ствол, что открыт в редакторе, — в паке: иначе из редактора он пропал бы со всего экрана. */
  useEffect(() => {
    if (view !== "gun" || !initialSlot || !known(initialSlot)) return;
    setSlots((current) => {
      if (current.includes(initialSlot)) return current;
      const next = [...current, initialSlot];
      writePackSlots(next);
      return next;
    });
  }, [view, initialSlot]);

  const openGun = useCallback(
    (slot) => {
      if (!slot) return;
      if (slot !== initialSlot) onSwitchSlot?.(slot);
      setView("gun");
    },
    [initialSlot, onSwitchSlot],
  );
  const edit = useCallback(
    (slot) => {
      if (v1) {
        if (!slot) return;
        if (scene) startZoomHold();
        scene?.isolate(slot);
        setPicked(slot);
        return;
      }
      /* Кадр сперва подъезжает к стволу: переход читается как «вошёл в него». */
      scene?.focus(slot);
      clearTimeout(focusTimer.current);
      focusTimer.current = setTimeout(() => openGun(slot), scene ? FOCUS_MS : 0);
    },
    [v1, scene, openGun, startZoomHold],
  );
  callbacks.current.edit = edit;
  callbacks.current.settled = endZoomHold;
  /* Снова весь пак: соседи возвращаются на места. */
  const release = useCallback(() => {
    endZoomHold();
    scene?.release();
    setPicked("");
  }, [scene, endZoomHold]);
  callbacks.current.release = v1 ? release : null;

  /* Добавленный ствол — стандартный. Черновик без покраски только помнит, какой скин был открыт в прошлый раз: он уходит. Покраска человека остаётся, стирает её корзина. */
  const addSlot = useCallback(
    (slot) => {
      const current = slotsRef.current;
      if (current.includes(slot)) return;
      const draft = readGunDraft(slot);
      if (draft && !editedPackSlots([slot], () => draft).length) clearGunDraft(slot);
      changeSlots([...current, slot]);
    },
    [changeSlots],
  );
  /* Запись кадров покраски идёт по одной: две подряд для одного ствола перемешали бы файлы и опись. */
  const paintQueue = useRef(Promise.resolve());
  const queuePaint = useCallback((job) => {
    paintQueue.current = paintQueue.current.then(job).catch(() => {});
  }, []);
  /* Что уже записано: «ствол → подпись черновика» (пусто — кадров нет). Тот же кадр дважды не пишется. */
  const paintSaved = useRef(new Map());
  /* Записанные отпечатки наклеек: «ствол → подпись набора» (`pack-stickers.js`). */
  const stickerSaved = useRef(new Map());

  /* Корзина убирает ствол целиком: снова добавленный будет стандартным, а не с прежней покраской. */
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  const releaseRef = useRef(release);
  releaseRef.current = release;
  const removeSlot = useCallback(
    (slot) => {
      if (slot === pickedRef.current) releaseRef.current();
      changeSlots(slotsRef.current.filter((item) => item !== slot));
      clearGunDraft(slot);
      clearPackReset(slot);
      shownStamps.current.delete(slot);
      paintSaved.current.delete(slot);
      models.forget(slot);
      stickerSaved.current.delete(slot);
      queuePaint(() => forgetPackPaint(slot));
      queuePaint(() => forgetPackStickers(slot));
    },
    [changeSlots, models, queuePaint],
  );

  /* Кадр покраски — экрану, копия — в хранилище, чтобы и после перезапуска наклейки были на месте. Студия отдаёт его при уходе из ствола и сама, пока в нём правят (тихо, когда правки остановились): правка уходит в ганпак без «Применить» и «Сохранить». */
  const onLeaveGun = useCallback(
    (slot, paint, { same = false } = {}) => {
      const project = readGunDraft(slot);
      if (!project) return;
      const stamp = projectStamp(project);
      models.hand(slot, stamp, paint);
      /* Отпечатки наклеек — рядом с кадром: доска запекает черновик после правки вне редактора («Перекрасить» на весь пак) с ними. */
      const prints = paint.size ? stickerPrintsOfProject(project) : [];
      const model = models.jobOf(slot)?.key || "";
      const printsStamp = stickerSetStamp(model, prints);
      const printsWas = stickerSaved.current.has(slot) ? stickerSaved.current.get(slot) : savedStickerStamp(slot);
      if (printsStamp !== printsWas && (prints.length || printsWas)) {
        stickerSaved.current.set(slot, printsStamp);
        queuePaint(() => savePackStickers(slot, model, prints));
      }
      /* Новый кадр — в сцену и при той же подписи: в прежнем, собранном из черновика, не было наклеек. */
      if (paint.size) {
        shownStamps.current.delete(slot);
        if (paintSaved.current.get(slot) === stamp) return;
        paintSaved.current.set(slot, stamp);
        /* Холсты те же (правка была невидимая): записанный кадр годен, меняется только подпись. */
        if (same) queuePaint(() => restampPackPaint(slot, stamp));
        else queuePaint(() => savePackPaint(slot, stamp, paint));
      } else if (paintSaved.current.get(slot) !== "") {
        paintSaved.current.set(slot, "");
        queuePaint(() => forgetPackPaint(slot));
      }
    },
    [models, queuePaint],
  );

  /* Стволы с правками и откатанные со скином в игре: читаются при входе на экран и при смене списка. */
  const refreshTouched = useCallback(() => {
    const next = editedPackSlots(slotsRef.current, gunDraftReader());
    setTouched((current) => (sameList(current, next) ? current : next));
  }, []);
  const refreshResets = useCallback(() => {
    const next = resetsInGame(readPackResets(), profile);
    setResets((current) => (sameResets(current, next) ? current : next));
  }, [profile]);
  useEffect(() => {
    if (!packOpen) return;
    refreshTouched();
    refreshResets();
  }, [packOpen, slots, refreshTouched, refreshResets]);

  /* Откатанные стволы под снятие: правка гасит метку, и ствол с правками снова ставится, а не снимается. */
  const removals = useMemo(() => Object.keys(resets).filter((slot) => !touched.includes(slot)), [resets, touched]);

  /* Поставить весь пак: скрытая студия на каждый ствол по очереди, той же заявкой, что «Применить» в редакторе (`gun-skin-host.js`). Откатанные стволы — снятием их скина той же очередью. */
  const installPack = useCallback(async () => {
    const queued = [];
    const skipped = [];
    const total = touched.length + removals.length;
    for (const [index, slot] of touched.entries()) {
      const name = profile.slotName(slot);
      setProgress({ done: index + 1, total });
      const project = readGunDraft(slot);
      let outcome = { status: "failed", reason: "" };
      try {
        outcome = await installGunSkinHeadless({
          kind: "weapon",
          slot,
          project: JSON.parse(JSON.stringify(project)),
          name,
          catalogItems: catalogRef.current?.(slot) || [],
          notify: () => {},
          /* Донор и скин каталога сперва скачиваются в «Мои паки» — это дольше запекания. */
          timeoutMs: TAKE_TIMEOUT_MS,
        });
      } catch (error) {
        outcome = { status: "failed", reason: String(error?.message || error) };
      }
      if (outcome.status === "queued") queued.push(name);
      else skipped.push(fill(tr("{name}: {reason}"), { name, reason: outcome.reason || tr("не встала в очередь") }));
    }
    for (const [index, slot] of removals.entries()) {
      setProgress({ done: touched.length + index + 1, total });
      const result = await removeResetSkins({ resets: { [slot]: resets[slot] }, profile });
      queued.push(...result.queued);
      for (const item of result.skipped) skipped.push(fill(tr("{name}: {reason}"), item));
      /* Скин встал в очередь на снятие — метка своё отработала; не встал — остаётся до следующей установки. */
      if (!result.skipped.length) clearPackReset(slot);
    }
    setProgress(null);
    setResets(resetsInGame(readPackResets(), profile));
    if (queued.length) onNotice?.(fill(tr("В очередь встали: {list}"), { list: count(queued.length, trKey("ствол|ствола|стволов")) }), skipped.length ? "warning" : "success");
    if (skipped.length) onNotice?.(fill(tr("Не встали: {list}"), { list: joinSkipped(skipped) }), "error");
  }, [touched, removals, resets, profile, onNotice]);

  /* Колонка экрана — та же, что у редактора: значок инструмента открывает ствол с этим инструментом. */
  const railTools = useMemo(() => {
    const list = gunTools(profile);
    return [packTool(), ...list.map((tool) => (slots.length ? tool : { ...tool, disabled: true, disabledReason: tr("Сначала добавьте оружие") }))];
    // Язык читает `tr` из модуля: смена языка пересобирает подписи инструментов.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, slots.length, language]);
  const pickRailTool = useCallback(
    (next) => {
      if (next === "pack" || !slots.length) return;
      remember("gun:section", PAINTING.has(next) ? "paint" : next);
      if (PAINTING.has(next)) remember("gun:tool", next);
      const last = lastWeaponSlot(known);
      edit(slots.includes(last) ? last : slots[0]);
    },
    [slots, edit],
  );
  const rail = useRailGroups({ groups: GUN_GROUPS, tools: railTools, tool: "pack", onTool: pickRailTool });

  /* Из редактора ствола в варианте 1 — к тому же стволу крупным планом: сцена его и держит. */
  const backToPack = useCallback(() => setView("pack"), []);
  /* Мастерская ствола из раскрытой строки: покраска, наклейки, обвес, своя .glb — открывается на нужном разделе. */
  /* Карандаш строки (альфа 155, п. 15) ведёт в редактор своего ствола, даже если крупно сейчас другой. */
  const openStudioAt = useCallback(
    (section, slot = picked) => {
      if (!slot) return;
      remember("gun:section", section);
      openGun(slot);
    },
    [picked, openGun],
  );
  /* Правки ствола на месте: модель, «Модель из другого ганпака», размер — в черновик, и сцена перерисовывает только этот ствол. */
  const gunEdit = usePackGunEdit({
    enabled: v1,
    slot: picked,
    slots,
    active: packOpen,
    scene,
    models,
    donorCatalog,
    shownStamps,
    onEdited: refreshTouched,
    onNotice,
  });
  /*
   * «Вернуть всё» пака (вариант 1, альфа 156): каждый ствол снова как в игре — черновик, кадр покраски и наклейки уходят, список стволов
   * остаётся. Игру не трогает, как «Откатить» ствола: скин, что уже стоит, помечен на снятие — его снимет «Поставить ганпак».
   */
  const { dropEdits } = gunEdit;
  const resetPack = useCallback(() => {
    if (picked) release();
    dropEdits();
    for (const slot of slots) {
      if (!readGunDraft(slot)) continue;
      const model = models.choiceOf(slot)?.model || null;
      let key = "";
      try {
        key = (model && profile.skin.target(model, slot)?.key) || "";
      } catch {
        key = "";
      }
      const standing = resetsInGame({ [slot]: resetKeysOf(slot, key, profile) }, profile)[slot];
      if (standing) markPackReset(slot, standing);
      clearGunDraft(slot);
      paintSaved.current.delete(slot);
      stickerSaved.current.delete(slot);
      models.forget(slot);
      queuePaint(() => forgetPackPaint(slot));
      queuePaint(() => forgetPackStickers(slot));
      const job = models.jobOf(slot);
      if (!job) {
        shownStamps.current.delete(slot);
        continue;
      }
      shownStamps.current.set(slot, job.stamp);
      scene?.showModel(slot, job);
    }
    refreshTouched();
    refreshResets();
  }, [picked, release, dropEdits, slots, models, profile, queuePaint, scene, refreshTouched, refreshResets]);
  /* Стволы пака для столбика карточки «Ствол»: открытый со страницы мода уже в паке (эффект выше), но в первом кадре его ещё нет. */
  const packSlots = useMemo(
    () => (initialSlot && known(initialSlot) && !slots.includes(initialSlot) ? [...slots, initialSlot] : slots),
    [slots, initialSlot],
  );
  if (view === "gun")
    return (
      <GunStudio
        key={initialSlot}
        {...studioProps}
        initialSlot={initialSlot}
        initialModel={initialModel}
        onSwitchSlot={onSwitchSlot}
        onNotice={onNotice}
        /* Со страницы мода и со входа «этот ствол» назад — туда, откуда пришли; с экрана пака — к паку. */
        onExit={direct ? onExit : backToPack}
        onOpenPack={backToPack}
        onLeaveGun={onLeaveGun}
        packSlots={packSlots}
        donorCatalog={donorCatalog}
      />
    );
  return (
    <GunPackBoard
      scene={scene}
      sceneFailed={sceneFailed}
      rail={rail}
      title={tr(profile.title)}
      slots={slots}
      touched={touched}
      resets={resets}
      statuses={statuses}
      hovered={hovered}
      install={{ ready: (touched.length > 0 || removals.length > 0) && !progress, canRemove: removals.length > 0, progress, start: installPack }}
      onAdd={addSlot}
      onEdit={edit}
      onRemove={removeSlot}
      onExit={onExit}
      v1={v1 ? { picked, release, gunEdit, openStudio: openStudioAt, resetAll: resetPack } : null}
    />
  );
}
