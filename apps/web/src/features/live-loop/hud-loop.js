/*
 * Живые петли под HUD автора (06.12.2026, владелец: «прицел … чтобы он менялся также … и карты показывать как мы показываем в каталоге, если есть анимка»): запись из игры
 * режимов `aim` и `walk` (`docs/fx-loops.md`) — только фон, поверх рисуется прицел или мини-карта автора. Эффекта на кадре нет, поэтому общий рисовальщик эффектов
 * (`loop-fx-layer.js`) здесь не нужен: проигрыватель (`loop-player.js`) отдаёт кадр `f`, слой кладёт `f.color` на двумерный холст и сверху — картинку автора.
 *
 * Здесь чистые расчёты без React: какую петлю брать, сетка ячеек прицела, кусок кадра под ячейку, состояние прицела по кадру петли. Кадра нет — фон прежний (матовый),
 * нарисованная петля песочницы (`stand: "synthetic"`) и петля с HUD игры (`hud: true` — «только для сверки, не для показа») за кадр игры не выдаются.
 */
import { RETICLE_TARGET_SCALE } from "@modovik/reticle-contract";
import { RETICLE_LOOP } from "../catalog/part-covers/reticle-loop.js";

/** Можно ли показывать петлю как кадр игры: записана в игре и без HUD игры. */
export const showableLoop = (loop) => Boolean(loop) && loop.stand !== "synthetic" && loop.hud !== true;

/**
 * Первая показываемая петля режима с этим ракурсом (`view` — точно такой, без «соседнего»): `loop.json` открыт, плиты не качались. Нет — `null`.
 * @param {{ list: Function, open: Function }} source — `loopSource()` или подставной
 */
export async function openHudLoop(source, { mode, view }) {
  const entries = (await source.list({ mode })).filter((entry) => !view || (entry.view || "") === view);
  for (const entry of entries) {
    try {
      const loop = await source.open(entry);
      if (showableLoop(loop)) return loop;
      loop.plates?.cancel?.();
    } catch {
      /* битая запись — следующая */
    }
  }
  return null;
}

/** Ракурс петли под ячейку прицела: обычный прицел — от третьего лица, снайперка и хевик — в оптику. */
export const AIM_VIEW_OF_CELL = Object.freeze({ ordinary: "third", sniper: "first", heavy: "first" });

/**
 * Оружие записи под ячейку оптики (`weapon` записи манифеста, набор v4): у снайперки и хевика своя оптика в игре, поэтому и запись своя. Марксмана здесь нет: в модели
 * прицела (`RETICLE_VIEWS` пакета `reticle-pack`) нет кадра его вида, ячейки под него нет.
 */
export const AIM_WEAPON_OF_CELL = Object.freeze({ sniper: "WEAPON_SNIPERRIFLE", heavy: "WEAPON_HEAVYSNIPER" });

/** Есть ли в записи и «нацелен» (`frames[].aim.onPed`), и попадание в человека (`shots[].surface === "ped"`) — все три состояния прицела. */
export const loopHitsPed = (loop) =>
  Array.isArray(loop?.frames) && loop.frames.some((frame) => frame?.aim?.onPed === true) && Array.isArray(loop?.shots) && loop.shots.some((shot) => shot?.surface === "ped");

/**
 * Записи `aim` под ячейки прицела `cellIds`: `{ [ячейка]: петля | null }`. Ячейке оптики — запись её оружия (`AIM_WEAPON_OF_CELL`), среди них первая с попаданием в
 * человека (`loopHitsPed`), иначе первая показываемая; записи её оружия нет — первая показываемая её ракурса (`AIM_VIEW_OF_CELL`), как было до v4; нет и её — `null`
 * (матовый фон). Каждый `loop.json` открывается один раз: ячейки с одной записью получают одну и ту же петлю, у невыбранных плиты отменяются.
 * @param {{ list: Function, open: Function }} source — `loopSource()` или подставной
 */
export async function openReticleLoops(source, cellIds = Object.keys(AIM_VIEW_OF_CELL)) {
  const entries = await source.list({ mode: "aim" });
  const opened = new Map();
  const openOnce = (entry) => {
    if (!opened.has(entry.id))
      opened.set(
        entry.id,
        Promise.resolve()
          .then(() => source.open(entry))
          .then(
            (loop) => {
              if (showableLoop(loop)) return loop;
              loop?.plates?.cancel?.();
              return null;
            },
            () => null,
          ),
      );
    return opened.get(entry.id);
  };
  /* Записи открываются по порядку набора: первая подходящая — та, что выше в манифесте. */
  const pick = async (list, wantHit) => {
    let first = null;
    for (const entry of list) {
      const loop = await openOnce(entry);
      if (!loop) continue;
      if (!wantHit || loopHitsPed(loop)) return loop;
      first ??= loop;
    }
    return first;
  };
  const chosen = await Promise.all(
    cellIds.map(async (cellId) => {
      const view = AIM_VIEW_OF_CELL[cellId];
      if (!view) return null;
      const ofView = entries.filter((entry) => (entry.view || "") === view);
      const weapon = AIM_WEAPON_OF_CELL[cellId];
      const own = weapon ? await pick(ofView.filter((entry) => entry.weapon === weapon), true) : null;
      return own || pick(ofView, false);
    }),
  );
  const used = new Set(chosen.filter(Boolean));
  for (const loop of await Promise.all(opened.values())) if (loop && !used.has(loop)) loop.plates?.cancel?.();
  return Object.fromEntries(cellIds.map((cellId, index) => [cellId, chosen[index]]));
}

/**
 * Сетка ячеек на кадрах игры: ячейки 16:9 (кадр игры целиком), до двух в ряд, неполный последний ряд — по центру. Как у образца владельца (2 × 2), только ячеек столько,
 * сколько видов прицела есть у автора.
 */
export function reticleGridRects(count, size, gap = 0.012) {
  const columns = count <= 1 ? 1 : 2;
  const rows = Math.ceil(count / columns);
  const space = Math.round(size.width * gap);
  const fitWidth = (size.width - space * (columns + 1)) / columns;
  const fitHeight = (size.height - space * (rows + 1)) / rows;
  const width = Math.floor(Math.min(fitWidth, (fitHeight * 16) / 9));
  const height = Math.floor((width * 9) / 16);
  const top = Math.round((size.height - (rows * height + (rows - 1) * space)) / 2);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const inRow = row === rows - 1 ? count - row * columns : columns;
    const left = Math.round((size.width - (inRow * width + (inRow - 1) * space)) / 2);
    return { x: left + (index % columns) * (width + space), y: top + row * (height + space), width, height };
  });
}

/** Самое сильное приближение середины кадра под обычный прицел: плита 1920 держит втрое, плита карточки 640 × 360 — вдвое, дальше мылится. */
export const ORDINARY_ZOOM_MAX = Object.freeze({ full: 3, card: 2 });

/**
 * Во сколько раз ячейка обычного прицела приближает середину кадра. Прицел и кадр приближаются вместе, поэтому прицел против мира остаётся в своём размере игры
 * (сцена `hud_reticle.gfx` — 1280 × 720 точек на весь экран), а виден крупнее: прицел (на цели — 115 %) занимает около четверти высоты ячейки, но не больше
 * `ORDINARY_ZOOM_MAX` плиты.
 */
export function ordinaryPlateZoom(reach, plate = "full") {
  const extent = Math.max(1, Number(reach) || 12) * RETICLE_TARGET_SCALE;
  return Math.min(ORDINARY_ZOOM_MAX[plate] ?? ORDINARY_ZOOM_MAX.full, Math.max(1, (0.25 * 360) / extent));
}

/** Кусок кадра `width × height` под ячейку той же формы с приближением `zoom` от середины: `{ sx, sy, sw, sh }`. */
export function centreCrop(width, height, rect, zoom = 1) {
  const aspect = rect.width / rect.height;
  let sw = width / zoom;
  let sh = sw / aspect;
  if (sh > height / zoom) {
    sh = height / zoom;
    sw = sh * aspect;
  }
  return { sx: (width - sw) / 2, sy: (height - sh) / 2, sw, sh };
}

/**
 * Состояние прицела на кадре петли `f` (`loop-player.js`): «нацелен» — центр экрана на человеке (`f.aim.onPed`), «попадание» — пуля попала в человека
 * (`shots[].surface === "ped"`) не раньше `RETICLE_LOOP.stateMs.hit` назад; отметка гаснет так же, как у петли по часам. Ответ — `{ state, alpha }`.
 */
export function reticleStateOfFrame(f) {
  const span = RETICLE_LOOP.stateMs.hit;
  const shot = (f?.shotsSince?.(span) || []).find((item) => item.surface === "ped");
  if (shot) {
    const progress = Math.min(1, Math.max(0, shot.ageMs) / span);
    return { state: "hit", alpha: 1 - Math.min(1, progress / RETICLE_LOOP.hitFadeShare) * 0.85 };
  }
  return { state: f?.aim?.onPed ? "target" : "plain", alpha: 0 };
}
