/*
 * «Интерьеры серверов»: «Листы» — взятый лист, правки листов работы и то, что уходит кадру. Лист правится по имени, как его ставит установка:
 * на всех местах этого листа во всех помещениях интерьера.
 */

import { useCallback, useMemo, useState } from "react";
import { setSheetLook } from "@modovik/climb-contract/recolor/majestic-sheets";
import { FINISH_MODE_LABELS } from "@modovik/climb-contract/recolor/finish";
import { COLOUR_EFFECT_LABELS } from "@modovik/climb-contract/recolor/colour-effects";
import { projectSheetSource } from "../project-interiors-editor/project-interiors-data.js";
import { sheetsOfAsset } from "../majestic-interiors-editor/majestic-sheets-data.js";
import { tr } from "../../../locales/ui.js";
import { exteriorSheetsOfAsset } from "./server-interiors-exterior-sheets.js";
import { stageExperiments } from "../model-stage/stage-exp.js";
import {
  buildingSheetsOf,
  sharedSheetLock,
} from "./server-interiors-shared-sheets.js";
import { applySheetFill } from "./server-interiors-item-looks.js";
import { useServerInteriorCapabilities } from "./use-server-interior-capabilities.js";
import {
  sheetShows,
  withColour,
  withEffect,
  withFill,
  withFinish,
  withFit,
  withHidden,
  withIslands,
  withTone,
} from "./server-interiors-sheet-edits.js";
import { islandAt, toggleIsland } from "./server-interiors-islands.js";
import { useServerSheetIslands } from "./use-server-sheet-islands.js";
import { installedSheetEdit } from "./use-server-sheet-override.jsx";
import {
  OVERLAY_TONE_REASON,
  useSheetOpacity,
} from "./server-interiors-overlays.js";

/* Цвет, с которого начинается правка листа, если своего ещё не было (как в «Листах» Majestic). */
const START_COLOUR = "#8a1c2b";
/* Листы интерьеров серверов — и наклейки своих файлов (плашки, вывески): их установщик красит по имени листа (`majestic-sheets-data.js`). */
const SERVER_SHEETS = Object.freeze({ decals: true });

/* Пояснения под органами листа — русскими ключами словаря: переводятся в месте отрисовки. */
const HIDDEN_HELP = "Лист убран: поверхность прозрачна везде, где он стоит.";
/* Снаружи своя картинка не ставится: лист из старого черновика говорит об этом и даёт картинку убрать. */
export const OUTSIDE_PICTURE_REASON =
  "Свою картинку на здании снаружи «Установить» пока не ставит: уберите её, иначе установка не пройдёт.";
const OUTSIDE_PICTURE_NOTE = "Картинка снаружи не ставится";
const OVERLAY_NOTE = "Наложение: общий цвет не ложится";
const OVERLAY_PATTERN_NOTE = "Наложение: узор не ложится";
/* Правки, для которых нужна прозрачность листа: общий цвет, отделка и эффект на наложение не ложатся, тон — только на него. */
const paintsOverlay = (edit) =>
  Boolean(edit?.colour || edit?.tone || edit?.finish || edit?.effect);
const FIT_HELP =
  "Лист заменён вашей картинкой: как она встаёт, задаёт «Подгонка».";
const PLACES_HELP =
  "Картинка лежит только в выбранных местах листа; остальное — как в игре.";
const SURFACE_HELP =
  "Цвет лежит только в отмеченных поверхностях листа; остальное — как в игре.";
const FINISH_HELP =
  "Отделка ложится по развёртке листа поверх его теней: сколько их остаётся, задаёт «Детали основы».";
/* У записи «Снаружи» без списка общих листов: замок по окружению всё равно ставится (`sharedSheetLock`). */
const NO_SHARED = Object.freeze({});
const EFFECT_HELP =
  "Эффект ложится по развёртке листа тоном по его светотени: узор и швы остаются.";

/**
 * Правка листа работы -> облик листа панели и кадра (`majestic-sheets.js`): цвет по светотени, ровный или своя картинка. «Убран», отделка и эффект —
 * `mode: "other"`: в панели у них своя подпись, а кадр рисует их подменой (`use-server-sheet-override.jsx`).
 */
function sheetLookOf(sheet) {
  const shows = sheetShows(sheet);
  if (!shows) return null;
  if (shows.kind === "hidden")
    return { mode: "other", note: "Лист убран", help: HIDDEN_HELP };
  if (shows.kind === "finish")
    return {
      mode: "other",
      note: FINISH_MODE_LABELS[shows.finish.mode],
      help: FINISH_HELP,
    };
  if (shows.kind === "effect")
    return {
      mode: "other",
      note: COLOUR_EFFECT_LABELS[shows.effect.mode],
      help: EFFECT_HELP,
    };
  if (shows.kind === "picture")
    return {
      mode: "picture",
      colour: sheet.colour || START_COLOUR,
      picture: { asset: shows.picture, name: "", width: 0, height: 0 },
      /* «Растянуто» — слова инспектора по умолчанию; при другой подгонке или местах они были бы неправдой. */
      ...(shows.islands
        ? { help: PLACES_HELP }
        : shows.fit === "stretch"
          ? null
          : { help: FIT_HELP }),
    };
  return {
    mode: shows.kind === "fill" ? "fill" : "tint",
    colour: shows.colour,
    ...(shows.light ? { light: shows.light } : null),
    ...(shows.islands ? { help: SURFACE_HELP } : null),
  };
}

/**
 * `unitId` — интерьер каталога; `frame` — сцена кадра (`{ unit, asset }`); `editLayer`, `shownWork` — из `useServerInteriorWork`; `onTool(id)` —
 * взять инструмент (щелчок по листу в кадре берёт «Листы»).
 */
export function useServerInteriorSheets({
  project,
  unitId,
  outside,
  frame,
  allAsset = null,
  label,
  editLayer,
  shownWork,
  onTool,
  shared = null,
  serverProps = null,
}) {
  const [sheet, setSheet] = useState("");
  /* Имена пропсов сервера у здания (из записи реестра): их листы здания не принадлежат. */
  const propNames = useMemo(
    () => new Set((serverProps || []).map((item) => String(item?.name || "").toLowerCase()).filter(Boolean)),
    [serverProps],
  );
  /*
   * «Снаружи»: общие листы здания (`exterior.sharedSheets`, у записи без списка — пустой) и окружение показываются, но не красятся. Окружение — это всё, чего нет на
   * частях здания: установка кладёт только листы этих частей (`planExterior`, остальное «не часть здания»), поэтому без замка группы «Покраски» брали бы все листы кадра
   * (у казино 853 вместе с дорогами и парковкой) и перекрасили бы в кадре весь квартал, а в игре встало бы только здание. Замок — у любого «Снаружи», а не только у записей с `guardAround`.
   */
  const locks = outside ? shared || NO_SHARED : null;
  const building = useMemo(() => {
    if (!locks || frame.unit !== unitId) return null;
    const found = buildingSheetsOf(frame.asset, propNames);
    /* Опыт `building-lock-off` — прежний путь (до 05.12): кадр без частей здания не запирал ничего. */
    return found && !found.size && stageExperiments().has("building-lock-off") ? null : found;
  }, [locks, frame, unitId, propNames]);
  const lockOf = useCallback(
    (name) => sharedSheetLock(locks, name, building),
    [locks, building],
  );
  const caps = useServerInteriorCapabilities(project);

  /* Одна правка листа: чистая функция над записью; пустая запись не остаётся. */
  const editSheet = useCallback(
    (tex, change, text) => {
      /* Общему листу — только «Как в игре». */
      if (lockOf(tex) && change({})) return;
      editLayer((current) => {
        const sheets = { ...current.sheets };
        const next = change(sheets[tex] || {});
        if (next && Object.keys(next).length) sheets[tex] = next;
        else delete sheets[tex];
        return { ...current, sheets };
      }, text);
    },
    [editLayer, lockOf],
  );

  const onFit = useCallback(
    (tex, fit, text) => editSheet(tex, (now) => withFit(now, fit), text),
    [editSheet],
  );
  const onFinish = useCallback(
    (tex, patch, text) => editSheet(tex, (now) => withFinish(now, patch), text),
    [editSheet],
  );
  const onEffect = useCallback(
    (tex, effect, text) =>
      editSheet(tex, (now) => withEffect(now, effect), text),
    [editSheet],
  );
  const onHidden = useCallback(
    (tex, hidden, text) =>
      editSheet(tex, (now) => withHidden(now, hidden), text),
    [editSheet],
  );
  /* Своя картинка файлом: ложится на весь лист и сменяет его цвет; `null` — снимается, блеск листа остаётся. */
  const onPicture = useCallback(
    (tex, asset, text) => {
      if (lockOf(tex) && asset) return;
      editLayer(
        (current) =>
          applySheetFill(current, {
            texture: tex,
            look: asset
              ? { elements: [{ texture: tex, picture: { asset } }] }
              : null,
          }),
        text,
      );
    },
    [editLayer, lockOf],
  );
  const onSheetsReset = useCallback(
    () =>
      editLayer(
        (current) => ({ ...current, sheets: {} }),
        `${label}: ${tr("листы как в игре")}`,
      ),
    [editLayer, label],
  );
  const onAim = useCallback(() => {
    onTool("sheets");
  }, [onTool]);

  const frameSheets = useMemo(
    () =>
      frame.unit !== unitId
        ? []
        : outside
          ? exteriorSheetsOfAsset(frame.asset)
          : sheetsOfAsset(frame.asset, SERVER_SHEETS),
    [frame, unitId, outside],
  );
  /* Кадр общей сцены рисует все помещения разом: наложения, картинки с подгонкой и места на листе считаются по листам всех, а панель — по своим. */
  const drawn = allAsset && frame.unit === unitId && !outside ? allAsset : null;
  const allSheets = useMemo(
    () => (drawn ? sheetsOfAsset(drawn, SERVER_SHEETS) : frameSheets),
    [drawn, frameSheets],
  );
  const source = useMemo(
    () => (unitId ? projectSheetSource(project, unitId) : null),
    [project, unitId],
  );

  /* Правки листов слоя, что сейчас в кадре (внутри или снаружи). */
  const edits = (outside ? shownWork.exterior : shownWork).sheets;
  /* Наложения: меряются только листы с цветом, отделкой или эффектом и взятый. */
  const checked = useMemo(
    () => [
      ...Object.keys(edits).filter((tex) => paintsOverlay(edits[tex])),
      ...(sheet ? [sheet] : []),
    ],
    [edits, sheet],
  );
  const { overlays, opaque } = useSheetOpacity(checked, allSheets, source);
  /* Листы: правка листа в работе по имени, как ставит установка. Блеск листа ставит орган вещи — смена вида листа его не теряет; «Как в игре»
     снимает всё. */
  const onSheetLook = useCallback(
    (tex, look, text) =>
      editSheet(
        tex,
        (now) => {
          if (!look || look.mode === "standard") return null;
          /* Свой цвет наложения — тоном: общий `colour` на нём установка пропускает. */
          if (look.mode !== "picture" && overlays.has(tex))
            return withTone(now, look.colour);
          if (look.mode === "picture")
            return {
              ...(Number.isFinite(now.gloss) ? { gloss: now.gloss } : {}),
              ...(now.fit ? { fit: now.fit } : {}),
              ...(now.picture && now.islands ? { islands: now.islands } : {}),
              colour: look.colour,
              picture: look.picture.asset,
            };
          return withFill(withColour(now, look.colour), look.mode === "fill");
        },
        text,
      ),
    [editSheet, overlays],
  );
  const pictureBlocked = outside && !caps.pictureOutside;
  /* Места картинки на взятом листе: считаются, пока у него своя картинка, что ставится; выбирать есть что, когда мест несколько. */
  const placeable = Boolean(
    sheet && caps.islands && edits[sheet]?.picture && !pictureBlocked,
  );
  const places = useServerSheetIslands(
    drawn || (frame.unit === unitId ? frame.asset : null),
    placeable ? sheet : "",
  );
  const [placingSheet, setPlacingSheet] = useState("");
  const placing =
    placeable &&
    places.islands.length > 1 &&
    (placingSheet === sheet || Boolean(edits[sheet]?.islands?.length));
  /* «Весь лист» снимает выбранные места; «Выбранные места» ждёт щелчков по кадру. */
  const onPlacing = (on, text) => {
    setPlacingSheet(on ? sheet : "");
    if (!on && edits[sheet]?.islands)
      editSheet(sheet, (now) => withIslands(now, []), text);
  };
  /* Щелчок по листу в кадре: пока выбирают места, по этому листу он отмечает место под курсором, иначе берёт лист. */
  const onSheetPick = (name, hit) => {
    if (!placing || name !== sheet) {
      setSheet(name);
      return;
    }
    const at = hit?.uv ? islandAt(places.islands, hit.uv) : -1;
    if (at < 0) return;
    setPlacingSheet(sheet);
    editSheet(
      sheet,
      (now) => withIslands(now, toggleIsland(now.islands, places.islands[at])),
      `${sheet}: ${tr("Места картинки")}`,
    );
  };
  const looks = useMemo(() => {
    const result = {};
    for (const [tex, edit] of Object.entries(edits)) {
      /* Тон — поле наложения: на листе без прозрачности установка его не читает, и в кадре его нет. */
      const installed = installedSheetEdit(
        opaque.has(tex) ? { ...edit, tone: undefined } : edit,
        caps,
      );
      const look = sheetLookOf(installed);
      if (!look) continue;
      /* Правка общего листа из старой работы: установка её не положит, в кадре её нет. */
      const lock = lockOf(tex);
      if (lock) {
        result[tex] = { ...look, blocked: true, note: lock.caption };
        continue;
      }
      const shows = sheetShows(installed);
      if (
        overlays.has(tex) &&
        !shows.tone &&
        shows.kind !== "picture" &&
        shows.kind !== "hidden"
      ) {
        result[tex] = {
          mode: "other",
          blocked: true,
          note:
            shows.kind === "finish" || shows.kind === "effect"
              ? OVERLAY_PATTERN_NOTE
              : OVERLAY_NOTE,
          help: OVERLAY_TONE_REASON,
        };
        continue;
      }
      result[tex] =
        pictureBlocked && look.mode === "picture"
          ? {
              ...look,
              blocked: true,
              note: OUTSIDE_PICTURE_NOTE,
              help: OUTSIDE_PICTURE_REASON,
            }
          : look;
    }
    return result;
  }, [edits, caps, pictureBlocked, overlays, opaque, lockOf]);
  /* Правки для подмены кадра: без отделки и эффекта на наложениях — установка их не положит. */
  const frameEdits = useMemo(() => {
    if (!overlays.size && !locks) return edits;
    const result = Object.fromEntries(
      Object.entries(edits).filter(([tex]) => !lockOf(tex)),
    );
    for (const tex of overlays)
      if (result[tex]?.finish || result[tex]?.effect)
        result[tex] = { ...result[tex], finish: undefined, effect: undefined };
    return result;
  }, [edits, overlays, locks, lockOf]);
  /* Облик листов для кадра: тот же вид, что у «Листов» Majestic (`sheetFrameLook`). */
  const part = useMemo(() => {
    let result = {};
    if (unitId)
      for (const [tex, look] of Object.entries(looks))
        /* Чего установка не поставит, того в кадре нет. Картинку по местам и цвет по поверхностям кадр рисует подменой, а не всем листом. */
        if (look.mode !== "other" && !look.blocked && !edits[tex]?.islands?.length)
          result = setSheetLook(result, unitId, tex, look);
    return result;
  }, [looks, edits, unitId]);
  /* В панели у листа со своей картинкой цветного квадрата нет, пока своего цвета у листа нет. */
  const panelLooks = useMemo(() => {
    const result = {};
    for (const [tex, look] of Object.entries(looks))
      result[tex] =
        look.mode === "picture" && !edits[tex]?.colour
          ? { ...look, colour: "" }
          : look;
    return result;
  }, [looks, edits]);
  /* Блеск листов для кадра: имя листа → блеск 0…1; нет ни у одного — `null`. */
  const shine = useMemo(() => {
    const result = {};
    for (const [tex, edit] of Object.entries(
      (outside ? shownWork.exterior : shownWork).sheets,
    ))
      if (Number.isFinite(edit.gloss)) result[tex] = edit.gloss;
    return Object.keys(result).length ? result : null;
  }, [shownWork, outside]);

  /* Листы, что берёт облик вещи: общие вещь не красит. */
  const itemSheets = useMemo(
    () =>
      locks ? frameSheets.filter((one) => !lockOf(one.name)) : frameSheets,
    [frameSheets, locks, lockOf],
  );

  return {
    sheet,
    setSheet,
    frameSheets,
    itemSheets,
    lockOf: locks ? lockOf : null,
    allSheets,
    source,
    looks: panelLooks,
    edits,
    frameEdits,
    overlays,
    caps,
    pictureBlocked,
    places,
    placing,
    onPlacing,
    onSheetPick,
    part,
    shine,
    onFit,
    onFinish,
    onEffect,
    onHidden,
    onLook: onSheetLook,
    onPicture,
    onReset: onSheetsReset,
    onAim,
  };
}
