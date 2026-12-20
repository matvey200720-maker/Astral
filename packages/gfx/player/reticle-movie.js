// Прицел так, как его ведёт игра: `hud_reticle.gfx` исполняется сам (класс `HUD_RETICLE`), а «игра» зовёт его методы `*_EXTERNAL`
// теми же словами. Разбор — `docs/reticle-gfx-live.md`.
import { readGfx } from "../file.js";
import { GfxMovie } from "./stage.js";
import { hudColourNames } from "./minimap-movie.js";

/* Спрайт прицела: по кадру с меткой на тип оружия (`reticleMC` внутри `CONTENT`). */
export const RETICLE_TIMELINE_ID = 135;

/*
 * Оружие, которое умеет показать предпросмотр: хеш, который игра шлёт в `SET_RETICLE_TYPE` (`weapons.meta` / `weaponcomponents.meta`,
 * поле ReticuleHash), и метка кадра, куда класс его ведёт. Хеши — константы самого класса (`this.WEAPON_PISTOL = 453432689` …).
 * Оптика снайперок — у насадки: `SNIPER_LARGE` ведёт на кадр `WEAPON_SNIPER`, `SNIPER_MAX` — на `WEAPON_SNIPER_HEAVY`.
 */
export const RETICLE_WEAPONS = Object.freeze([
  Object.freeze({ id: "pistol", hash: 453432689, frame: "WEAPON_PISTOL", sniper: false }),
  Object.freeze({ id: "smg", hash: 1358501004, frame: "WEAPONTYPE_SMG", sniper: false }),
  Object.freeze({ id: "rifle", hash: -1105352287, frame: "WEAPONTYPE_RIFLE", sniper: false }),
  Object.freeze({ id: "sniper", hash: -1013321135, frame: "WEAPON_SNIPER", sniper: true }),
  Object.freeze({ id: "heavy-sniper", hash: -740620376, frame: "WEAPON_SNIPER_HEAVY", sniper: true }),
]);

/* `SHOW_HITMARKER(1)` — килл (`playHitmarkerKill`), `(2)` — попадание (`playHitmarkerShot`). */
const HITMARKER = Object.freeze({ kill: 1, hit: 2 });
/* `SET_RETICLE_LOCKON_TYPE`: −1 — нет цели, 2 — враг. */
const LOCKON = Object.freeze({ none: -1, enemy: 2 });
/*
 * `SET_RETICLE_STYLE(0)` — цвет прицела в покое. Игра (строка `SET_RETICLE_STYLE` есть в GTA5.exe) красит им прицел и после смены оружия,
 * и когда цель ушла: стиль 0 — `STYLES[0]`, а это тот самый массив `DEFAULT_COLOUR` из конструктора класса. Ветки `SET_RETICLE_LOCKON_TYPE`
 * «нет цели» в стоке красят белым и кладут в `DEFAULT_COLOUR` новый белый массив, но `STYLES[0]` остаётся прежним. Поэтому мод, который
 * поменял только цвет конструктора (vista, kl0my, size, rew… — бирюзовая точка), в игре бирюзовый в покое, красный на враге и снова
 * бирюзовый, когда цель ушла (ролик автора kl0my, 19.12.2026). Без этого вызова проигрыватель показывал такие прицелы белыми.
 */
const STYLE_AT_REST = 0;
/* Разброс после выстрела гаснет за столько тиков (30 в секунду). */
const SPREAD_TICKS = 9;

/** Оружие, кадры которого есть в этом файле: по меткам спрайта прицела. */
export function reticleWeaponsIn(movie) {
  const labels = movie.timelineOf(RETICLE_TIMELINE_ID)?.labels;
  return labels ? RETICLE_WEAPONS.filter((weapon) => labels.has(weapon.frame)) : [];
}

/*
 * «Есть ли у мода своя снайперка». По байтам кадров 8–9 судить нельзя: туда входит и общая точка обычных прицелов (символ
 * `reticle`), и моды с одной и той же оптикой по байтам расходятся. Поэтому фильм исполняется, ставится оптика, и снимается
 * отпечаток того, что игра покажет: дерево `reticleMC` с местами, цветом, видимостью и содержимым фигур, кроме содержимого общей
 * точки (её место и видимость в отпечатке есть). Отпечаток стока игры — константа; совпал — снайперка стоковая.
 */
/*
 * Сток GTA V Legacy (`update.rpf`, `hud_reticle.gfx` 101 371 байт): отпечаток оптики. Отпечаток зависит и от проигрывателя (что
 * он кладёт в дерево за три тика): поменялся `stage.js` — пересчитать по стоку (`docs/reticle-gfx-live.md`). Сток Enhanced не снят.
 */
export const STOCK_SNIPER_SIGNATURES = new Set(["af443d4b"]);
const SHARED_DOT = "reticle";
const OWN_DEPTH = 16000;

function fnv(hash, text) {
  let value = hash;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619) >>> 0;
  }
  return value;
}

const round = (value) => Math.round(value * 100) / 100;

const bytesText = (bytes) => {
  let text = "";
  for (let index = 0; index < bytes.length; index += 1) text += String.fromCharCode(bytes[index]);
  return text;
};

function definitionText(movie, id) {
  const tag = movie.gfx.definitions.get(id);
  if (!tag) return `нет ${id}`;
  /* Без своего номера символа: у мода символы могут быть перенумерованы. По той же причине номер картинки в заливке фигуры
     заменяется самой картинкой (её байтами без номера). */
  const bytes = movie.gfx.bytes.slice(tag.start + 2, tag.end);
  let pictures = "";
  for (const fill of movie.shapeOf(id)?.fills ?? []) {
    if (fill.type !== "bitmap" || fill.bitmapAt === undefined) continue;
    bytes[fill.bitmapAt - tag.start - 2] = 0;
    bytes[fill.bitmapAt - tag.start - 1] = 0;
    const picture = movie.gfx.definitions.get(fill.bitmapId);
    pictures += `|${picture ? fnv(2166136261, `${picture.code}:${bytesText(movie.gfx.bytes.subarray(picture.start + 2, picture.end))}`) : fill.bitmapId}`;
  }
  return `${tag.code}:${bytesText(bytes)}${pictures}`;
}

function nodeText(movie, node, withContent, skipDot = true) {
  const { a, b, c, d, tx, ty } = node.matrix;
  let text = `[${node.kind}|${node.name ?? ""}|${node.visible ? 1 : 0}|${[a, b, c, d, tx, ty].map(round)}|${node.cxform.mult.map(round)}|${node.cxform.add.map(round)}`;
  if (withContent) {
    if (node.kind === "text") text += `|${node.text}`;
    else if (node.kind !== "clip") text += `|${definitionText(movie, node.characterId)}`;
    else {
      text += `|${node.frame}`;
      for (const [depth, child] of [...node.children].sort((left, right) => left[0] - right[0])) {
        text += `${depth}${nodeText(movie, child, !skipDot || child.name !== SHARED_DOT, skipDot)}`;
      }
    }
  }
  return `${text}]`;
}

function findClip(node, characterId) {
  if (node.kind !== "clip") return null;
  if (node.characterId === characterId) return node;
  for (const child of node.children.values()) {
    const found = findClip(child, characterId);
    if (found) return found;
  }
  return null;
}

/**
 * Отпечаток оптики файла (`hud_reticle.gfx`): строка для обеих снайперок, что есть в файле, или `null`, если кадров оптики нет
 * или файл не исполнился.
 */
export function reticleSniperSignature(bytes) {
  return framesSignature(bytes, true);
}

/** Отпечаток обычного прицела (пистолет, ПП, винтовка) — с общей точкой: перенос оптики не должен его менять. */
export function reticleOrdinarySignature(bytes) {
  return framesSignature(bytes, false);
}

function framesSignature(bytes, sniper) {
  let player;
  try {
    /* Без стиля игры: отпечаток снимается так же, как до 19.12.2026 (сток — `af443d4b`), и цвет конструктора мода не делает стоковую оптику «своей». */
    player = createReticleMovie(bytes, { gameStyle: false });
    player.start();
  } catch {
    return null;
  }
  const snipers = reticleWeaponsIn(player.movie).filter((weapon) => weapon.sniper === sniper);
  if (!snipers.length) return null;
  const { movie } = player;
  /* Файл без кода класса: спрайт прицела никто не ставит на сцену — ставим сами и ведём по меткам, как это сделал бы класс. */
  let own = null;
  let hash = 2166136261;
  for (const weapon of snipers) {
    player.setWeapon(weapon.id);
    let reticle = own ?? findClip(movie.root, RETICLE_TIMELINE_ID);
    if (!reticle) {
      own = movie.createNode(movie.root, OWN_DEPTH, RETICLE_TIMELINE_ID, "reticleMC");
      if (!own) return null;
      movie.place(movie.root, own, OWN_DEPTH);
      reticle = own;
    }
    if (reticle === own) movie.gotoFrame(own, weapon.frame, false);
    for (let frame = 0; frame < 3; frame += 1) player.tick();
    hash = fnv(hash, `${weapon.id}${nodeText(movie, reticle, true, sniper)}`);
  }
  return hash.toString(16).padStart(8, "0");
}

/** У мода своя оптика снайперок: отпечаток не совпал со стоком. `null` — не понять (нет кадров оптики, файл не исполнился). */
export function hasOwnSniperReticle(bytes) {
  const signature = reticleSniperSignature(bytes);
  return signature === null ? null : !STOCK_SNIPER_SIGNATURES.has(signature);
}

/**
 * `bytes` — файл `hud_reticle.gfx`; опции: `hudColour(id) → [r, g, b, a] | null`, `weapon` — id из `RETICLE_WEAPONS`, `gameStyle: false` — не слать
 * `SET_RETICLE_STYLE(0)` (только отпечатки оптики: они снимались без него).
 * Игра: `INITIALISE` из кода корня, потом контейнер HUD зовёт `READY`, и только тогда у класса есть `reticleMC` (конструктор зовёт
 * `READY` до того, как `INITIALISE` подцепил `CONTENT`).
 */
export function createReticleMovie(bytes, options = {}) {
  const gfx = readGfx(bytes);
  const hudName = hudColourNames(() => movie);
  const movie = new GfxMovie(gfx, { ...options, hudColour: (id) => options.hudColour?.(hudName(id), id) ?? null });
  const state = { weapon: null, target: false, spread: 0, started: false };

  const weaponOf = (id) => RETICLE_WEAPONS.find((weapon) => weapon.id === id) ?? null;

  /* Цель и цвет покоя, как шлёт игра: на враге стиль, потом красная ветка цели; без цели — ветка «нет цели», потом стиль 0 поверх её белого. */
  function applyLock() {
    const style = () => {
      if (options.gameStyle !== false) movie.call("SET_RETICLE_STYLE_EXTERNAL", STYLE_AT_REST);
    };
    if (state.target) {
      style();
      movie.call("SET_RETICLE_LOCKON_TYPE_EXTERNAL", LOCKON.enemy);
    } else {
      movie.call("SET_RETICLE_LOCKON_TYPE_EXTERNAL", LOCKON.none);
      style();
    }
  }

  function setWeapon(id) {
    const weapon = weaponOf(id) ?? reticleWeaponsIn(movie)[0];
    if (!weapon) return;
    state.weapon = weapon;
    movie.call("SET_RETICLE_TYPE_EXTERNAL", weapon.hash, false, false, false, weapon.sniper);
    movie.call("SET_RETICLE_VISIBLE_EXTERNAL", true);
    applyLock();
  }

  function start() {
    if (state.started) return;
    state.started = true;
    movie.start();
    movie.call("READY", 0);
    setWeapon(options.weapon);
  }

  return {
    gfx,
    movie,
    start,
    get weapon() {
      return state.weapon?.id ?? null;
    },
    /** Сейчас стоит оптика снайперки (кадр `WEAPON_SNIPER` / `WEAPON_SNIPER_HEAVY`). */
    get sniper() {
      return Boolean(state.weapon?.sniper);
    },
    weapons: () => reticleWeaponsIn(movie).map((weapon) => weapon.id),
    setWeapon,
    /** На цели — прицел врага, как при наведении на противника. */
    setTarget(on) {
      state.target = Boolean(on);
      applyLock();
    },
    /** Выстрел: разброс подскакивает и за ~0,3 с возвращается (`SET_RETICLE_ACCURACY`). У снайперок разброса нет. */
    shoot() {
      if (state.weapon?.sniper) return;
      state.spread = SPREAD_TICKS;
      movie.call("SET_RETICLE_ACCURACY_EXTERNAL", 1);
    },
    /** Попадание: у снайперок — `SHOW_SNIPER_HIT`, у остальных — `SHOW_HITMARKER`; `kill` — отметка килла. */
    hit({ kill = false } = {}) {
      if (state.weapon?.sniper) movie.call("SHOW_SNIPER_HIT_EXTERNAL");
      else movie.call("SHOW_HITMARKER_EXTERNAL", kill ? HITMARKER.kill : HITMARKER.hit);
    },
    tick() {
      if (state.spread > 0) {
        state.spread -= 1;
        movie.call("SET_RETICLE_ACCURACY_EXTERNAL", state.spread / SPREAD_TICKS);
      }
      movie.tick();
    },
    call: (...args) => movie.call(...args),
    notes: () => movie.notes,
  };
}
