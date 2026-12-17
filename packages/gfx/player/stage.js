// Сцена фильма Scaleform: клипы с таймлайном, текстовые поля, встроенные классы Flash 8 и вызовы «от игры».
// Рисует её `canvas-paint.js`; язык — `avm1-vm.js`. Без DOM и Electron: работает в окне, в потоке и в node.
import { TAG, readTags } from "../file.js";
import { readPlacement } from "../timeline.js";
import { readShape, isShapeTag, isMorphTag } from "../shape.js";
import { readEditText } from "../edit-text.js";
import { AsArray, AsFunction, AsObject, Avm1, NOT_FOUND, numberText, toBool, toNumber, toText } from "./avm1-vm.js";
import { SwfReader } from "../bits.js";

const TIMELINE_DEPTH = -16384;
const RECORD_KEYS = ["characterId", "matrix", "cxform", "ratio", "name", "clipDepth", "visible", "filters", "blend"];
const IDENTITY = Object.freeze({ a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 });
const FLAT = Object.freeze({ mult: Object.freeze([1, 1, 1, 1]), add: Object.freeze([0, 0, 0, 0]) });
const DEG = 180 / Math.PI;

// ---------- кадры спрайта ----------

let serials = 0;

/** Свёртка тегов спрайта по кадрам: состояние глубин, код и метки каждого кадра. Записи неизменны между кадрами, пока их не тронул тег. */
function foldTimeline(gfx, tags, frameCount) {
  const frames = [];
  const labels = new Map();
  let current = new Map();
  let actions = [];
  for (const tag of tags) {
    switch (tag.code) {
      case TAG.PLACE_OBJECT:
      case TAG.PLACE_OBJECT2:
      case TAG.PLACE_OBJECT3: {
        const placement = readPlacement(gfx.bytes, tag);
        const prev = current.get(placement.depth);
        let record = null;
        if (placement.move && prev) {
          record = { ...prev };
          for (const key of RECORD_KEYS) if (placement[key] !== undefined) record[key] = placement[key];
          if (placement.characterId !== undefined && placement.characterId !== prev.characterId) record.serial = ++serials;
        } else if (!placement.move && placement.characterId !== undefined) {
          record = { depth: placement.depth, visible: true, serial: ++serials };
          for (const key of RECORD_KEYS) if (placement[key] !== undefined) record[key] = placement[key];
        }
        if (record) {
          current = new Map(current);
          current.set(placement.depth, record);
        }
        break;
      }
      case TAG.REMOVE_OBJECT:
      case TAG.REMOVE_OBJECT2: {
        const at = tag.start + (tag.code === TAG.REMOVE_OBJECT ? 2 : 0);
        current = new Map(current);
        current.delete(gfx.bytes[at] | (gfx.bytes[at + 1] << 8));
        break;
      }
      case TAG.DO_ACTION:
        actions.push({ start: tag.start, end: tag.end });
        break;
      case TAG.FRAME_LABEL: {
        const label = new SwfReader(gfx.bytes, tag.start, tag.end).string();
        if (!labels.has(label)) labels.set(label, frames.length);
        break;
      }
      case TAG.SHOW_FRAME:
        frames.push({ list: current, actions });
        actions = [];
        break;
      default:
        break;
    }
  }
  if (actions.length || frames.length === 0) frames.push({ list: current, actions });
  while (frames.length < frameCount) frames.push({ list: current, actions: [] });
  return { frames, labels, frameCount: Math.max(1, frames.length) };
}

// ---------- узлы ----------

let nodeSerial = 0;

/** Общее у всех узлов сцены: место, цвет, видимость. */
function nodeBase(node, movie, parent, depth) {
  node.movie = movie;
  node.parent = parent;
  node.depth = depth;
  node.matrix = { ...IDENTITY };
  node.cxform = FLAT;
  node.visible = true;
  node.blend = 0;
  node.clipDepth = 0;
  node.scripted = false;
  node.removed = false;
  node.uid = ++nodeSerial;
  node.transformCache = null;
}

/** Фигура, растр или статический текст: AS их не видит. */
class Leaf {
  constructor(movie, parent, depth, characterId, kind) {
    nodeBase(this, movie, parent, depth);
    this.characterId = characterId;
    this.kind = kind;
    this.ratio = 0;
  }
}

function decompose(m) {
  const xscale = Math.hypot(m.a, m.b);
  const det = m.a * m.d - m.b * m.c;
  const yscaleAbs = Math.hypot(m.c, m.d);
  const rotation = Math.atan2(m.b, m.a) * DEG;
  return { xscale: xscale * 100, yscale: (det < 0 ? -yscaleAbs : yscaleAbs) * 100, rotation };
}

function compose(t, tx, ty) {
  const r = t.rotation / DEG;
  const xs = t.xscale / 100;
  const ys = t.yscale / 100;
  return { a: xs * Math.cos(r), b: xs * Math.sin(r), c: -ys * Math.sin(r), d: ys * Math.cos(r), tx, ty };
}

const CLIP_PROPS = new Set([
  "_x", "_y", "_xscale", "_yscale", "_currentframe", "_totalframes", "_alpha", "_visible", "_width", "_height", "_rotation",
  "_target", "_framesloaded", "_name", "_droptarget", "_url", "_highquality", "_focusrect", "_soundbuftime", "_quality",
  "_xmouse", "_ymouse", "_parent", "_root", "_z", "_zscale", "_xrotation", "_yrotation", "_lockroot", "enabled",
]);
const PROP_INDEX = ["_x", "_y", "_xscale", "_yscale", "_currentframe", "_totalframes", "_alpha", "_visible", "_width", "_height",
  "_rotation", "_target", "_framesloaded", "_name", "_droptarget", "_url", "_highquality", "_focusrect", "_soundbuftime", "_quality",
  "_xmouse", "_ymouse"];

/** Свойства места и вида, общие у клипа и текстового поля. */
function displayGet(node, name) {
  switch (name) {
    case "_x":
      return node.matrix.tx / 20;
    case "_y":
      return node.matrix.ty / 20;
    case "_xscale":
      return node.transform().xscale;
    case "_yscale":
      return node.transform().yscale;
    case "_rotation":
      return node.transform().rotation;
    case "_alpha":
      return node.cxform.mult[3] * 100;
    case "_visible":
      return node.visible;
    case "_width":
    case "_height": {
      const box = node.movie.boundsIn(node, node.matrix);
      if (!box) return 0;
      return name === "_width" ? (box.xmax - box.xmin) / 20 : (box.ymax - box.ymin) / 20;
    }
    case "_name":
      return node.name ?? "";
    case "_parent":
      return node.parent ?? undefined;
    case "_root":
      return node.movie.root;
    case "_target":
      return node.movie.clipPath(node).replace(/^_level0/, "").replace(/\./g, "/") || "/";
    case "_highquality":
      return 1;
    case "_quality":
      return "HIGH";
    case "_focusrect":
      return false;
    case "_xmouse":
    case "_ymouse":
    case "_soundbuftime":
      return 0;
    case "_url":
      return "";
    case "_droptarget":
      return "";
    case "_z":
    case "_xrotation":
    case "_yrotation":
      return node.extra?.[name] ?? 0;
    case "_zscale":
      return node.extra?.[name] ?? 100;
    case "enabled":
      return node.enabled ?? true;
    case "_lockroot":
      return false;
    default:
      return undefined;
  }
}

function displaySet(node, name, value, vm) {
  const n = () => toNumber(value, vm);
  const finite = (v) => Number.isFinite(v);
  switch (name) {
    case "_x":
      if (finite(n())) node.matrix = { ...node.matrix, tx: n() * 20 };
      break;
    case "_y":
      if (finite(n())) node.matrix = { ...node.matrix, ty: n() * 20 };
      break;
    case "_xscale":
    case "_yscale":
    case "_rotation": {
      const v = n();
      if (!finite(v)) break;
      const t = { ...node.transform() };
      t[name.slice(1)] = name === "_rotation" ? ((((v + 180) % 360) + 360) % 360) - 180 : v;
      node.matrix = compose(t, node.matrix.tx, node.matrix.ty);
      node.transformCache = t;
      node.scripted = true;
      return;
    }
    case "_alpha": {
      const v = n();
      if (!finite(v)) break;
      node.cxform = { mult: [node.cxform.mult[0], node.cxform.mult[1], node.cxform.mult[2], v / 100], add: [...node.cxform.add] };
      break;
    }
    case "_visible":
      node.visible = toBool(value);
      break;
    case "_width":
    case "_height": {
      const v = n();
      if (!finite(v)) break;
      const box = node.movie.boundsIn(node, node.matrix);
      if (!box) break;
      const now = name === "_width" ? (box.xmax - box.xmin) / 20 : (box.ymax - box.ymin) / 20;
      const t = { ...node.transform() };
      const key = name === "_width" ? "xscale" : "yscale";
      if (now > 0) t[key] = (t[key] * v) / now;
      else if (v === 0) t[key] = 0;
      node.matrix = compose(t, node.matrix.tx, node.matrix.ty);
      node.transformCache = t;
      break;
    }
    case "_name":
      node.name = toText(value, vm);
      break;
    case "_z":
    case "_xrotation":
    case "_yrotation":
    case "_zscale":
      node.extra = { ...(node.extra || {}), [name]: n() };
      break;
    case "enabled":
      node.enabled = toBool(value);
      break;
    default:
      return;
  }
  node.transformCache = name === "_x" || name === "_y" ? node.transformCache : null;
  node.scripted = true;
}

function transformOf(node) {
  if (!node.transformCache) node.transformCache = decompose(node.matrix);
  return node.transformCache;
}

/** Клип: спрайт, главный таймлайн или пустой клип скрипта. */
export class Clip extends AsObject {
  constructor(movie, parent, depth, characterId, proto) {
    super(proto);
    nodeBase(this, movie, parent, depth);
    this.characterId = characterId;
    this.kind = "clip";
    this.children = new Map();
    this.timeline = characterId === null ? null : movie.timelineOf(characterId);
    this.frame = 0;
    this.playing = (this.timeline?.frameCount ?? 1) > 1;
    this.mask = null;
    this.maskOwner = null;
    this.drawing = null;
    this.name = "";
  }

  transform() {
    return transformOf(this);
  }

  ownGet(name, vm, self) {
    if (CLIP_PROPS.has(name)) {
      if (name === "_currentframe") return this.frame + 1;
      if (name === "_totalframes" || name === "_framesloaded") return this.timeline?.frameCount ?? 1;
      return displayGet(this, name);
    }
    const own = super.ownGet(name, vm, self);
    if (own !== NOT_FOUND) return own;
    return this.movie.childByName(this, name) ?? NOT_FOUND;
  }

  has(name) {
    return CLIP_PROPS.has(name) || super.has(name) || Boolean(this.movie.childByName(this, name));
  }

  set(name, value, vm) {
    if (CLIP_PROPS.has(name)) {
      if (name !== "_currentframe" && name !== "_totalframes") displaySet(this, name, value, vm);
      return;
    }
    super.set(name, value, vm);
  }
}

/** Текстовое поле (DefineEditText или createTextField). */
export class TextNode extends AsObject {
  constructor(movie, parent, depth, characterId, proto, field) {
    super(proto);
    nodeBase(this, movie, parent, depth);
    this.characterId = characterId;
    this.kind = "text";
    this.field = field;
    this.text = field.initialText ? stripHtml(field.initialText) : "";
    this.html = Boolean(field.html);
    this.textColor = field.color ? (field.color[0] << 16) | (field.color[1] << 8) | field.color[2] : 0;
    this.textAlpha = field.color ? field.color[3] / 255 : 1;
    this.size = field.size ?? 12;
    this.align = field.align ?? "left";
    this.font = field.fontClass || movie.fontName(field.fontId) || "";
    this.name = "";
    this.autoSize = "none";
  }

  transform() {
    return transformOf(this);
  }

  ownGet(name, vm, self) {
    switch (name) {
      case "text":
        return this.text;
      case "htmlText":
        return this.text;
      case "textColor":
        return this.textColor;
      case "textWidth":
        return this.movie.measureText(this).width;
      case "textHeight":
        return this.size * 1.15;
      case "autoSize":
        return this.autoSize;
      case "length":
        return this.text.length;
      default:
        break;
    }
    if (CLIP_PROPS.has(name)) return displayGet(this, name);
    return super.ownGet(name, vm, self);
  }

  has(name) {
    return CLIP_PROPS.has(name) || ["text", "htmlText", "textColor", "textWidth", "textHeight", "autoSize"].includes(name) || super.has(name);
  }

  set(name, value, vm) {
    switch (name) {
      case "text":
        this.text = toText(value, vm);
        return;
      case "htmlText":
        this.text = stripHtml(toText(value, vm));
        this.htmlColor = htmlColour(toText(value, vm));
        return;
      case "textColor":
        this.textColor = toNumber(value, vm) >>> 0;
        return;
      case "autoSize":
        this.autoSize = value === true ? "left" : value === false ? "none" : toText(value, vm);
        return;
      default:
        break;
    }
    if (CLIP_PROPS.has(name)) {
      displaySet(this, name, value, vm);
      return;
    }
    super.set(name, value, vm);
  }
}

function stripHtml(text) {
  return text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\n$/, "");
}

function htmlColour(text) {
  const match = /color\s*=\s*['"]#([0-9a-f]{6})['"]/i.exec(text);
  return match ? parseInt(match[1], 16) : null;
}

// ---------- фильм ----------

/**
 * Фильм: `gfx` из `readGfx`, опции:
 *   `hudColour(id) → [r, g, b, a] | null` — ответ игры на GET_HUD_COLOUR (номер цвета hudcolor.dat);
 *   `external(name, args) → value` — прочие вызовы фильма к игре;
 *   `stage` — `{ width, height }` в точках, если не из заголовка.
 */
export class GfxMovie {
  constructor(gfx, options = {}) {
    this.gfx = gfx;
    this.options = options;
    this.frameRate = gfx.frameRate || 30;
    this.time = 0;
    this.timers = new Map();
    this.timerSerial = 0;
    this.registered = new Map();
    this.timelines = new Map();
    this.shapes = new Map();
    this.fields = new Map();
    this.exportNames = new Map([...gfx.exports].map(([name, id]) => [id, name]));
    this.calls = [];
    this.vm = new Avm1(this.hostBridge());
    this.installGlobals();
    this.root = new Clip(this, null, 0, null, this.protos.MovieClip);
    this.root.timeline = foldTimeline(gfx, gfx.tags, 1);
    this.root.playing = false;
    this.root.name = "_level0";
    this.started = false;
  }

  get notes() {
    return this.vm.notes;
  }

  timelineOf(id) {
    if (!this.timelines.has(id)) {
      const def = this.gfx.definitions.get(id);
      if (!def || def.code !== TAG.DEFINE_SPRITE) {
        this.timelines.set(id, null);
      } else {
        const head = new SwfReader(this.gfx.bytes, def.start, def.end);
        head.u16();
        const frameCount = head.u16();
        this.timelines.set(id, foldTimeline(this.gfx, readTags(this.gfx.bytes, head.offset, def.end), frameCount));
      }
    }
    return this.timelines.get(id);
  }

  shapeOf(id) {
    if (!this.shapes.has(id)) {
      const tag = this.gfx.definitions.get(id);
      let shape = null;
      try {
        if (tag && (isShapeTag(tag.code) || isMorphTag(tag.code))) shape = readShape(this.gfx.bytes, tag);
      } catch (error) {
        this.vm.note(`фигура ${id} не читается: ${error.message}`);
      }
      this.shapes.set(id, shape);
    }
    return this.shapes.get(id);
  }

  fieldOf(id) {
    if (!this.fields.has(id)) {
      const tag = this.gfx.definitions.get(id);
      let field = null;
      try {
        if (tag?.code === TAG.DEFINE_EDIT_TEXT) {
          field = readEditText(this.gfx.bytes, tag);
          const flags = this.gfx.bytes[tag.start + 2 + rectBytes(this.gfx.bytes, tag.start + 2) + 1];
          field.html = Boolean(flags & 0x02);
        }
      } catch (error) {
        this.vm.note(`поле ${id} не читается: ${error.message}`);
      }
      this.fields.set(id, field);
    }
    return this.fields.get(id);
  }

  fontName(fontId) {
    if (fontId === null || fontId === undefined) return "";
    return this.options.fontNames?.get?.(fontId) ?? "";
  }

  measureText(node) {
    const width = (this.options.measureText?.(node.text, node.size, node.font) ?? node.text.length * node.size * 0.55);
    return { width };
  }

  // ---------- мост к языку ----------

  hostBridge() {
    const movie = this;
    return {
      isClip: (value) => value instanceof Clip,
      clipPath: (value) => movie.clipPath(value),
      rootClip: () => movie.root,
      parentOf: (clip) => clip?.parent ?? undefined,
      childByName: (clip, name) => movie.childByName(clip, name),
      childNames: (clip) => [...clip.children.values()].filter((c) => c.name && !(c instanceof Leaf)).map((c) => c.name),
      getProperty: (clip, index) => (clip instanceof AsObject ? clip.get(PROP_INDEX[index] ?? "", movie.vm) : undefined),
      setProperty: (clip, index, value) => clip instanceof AsObject && PROP_INDEX[index] && clip.set(PROP_INDEX[index], value, movie.vm),
      gotoFrame: (clip, frame, play) => clip instanceof Clip && movie.gotoFrame(clip, frame, play),
      play: (clip) => clip instanceof Clip && (clip.playing = true),
      stop: (clip) => clip instanceof Clip && (clip.playing = false),
      nextFrame: (clip) => clip instanceof Clip && movie.gotoFrame(clip, clip.frame + 2, false),
      prevFrame: (clip) => clip instanceof Clip && movie.gotoFrame(clip, clip.frame, false),
      removeClip: (clip) => clip instanceof Clip && movie.removeNode(clip),
      duplicate: (clip, name, depth) => clip instanceof Clip && movie.duplicate(clip, name, depth, null),
      now: () => movie.time,
      typeOf: (value) => (value instanceof TextNode ? "object" : "object"),
    };
  }

  clipPath(node) {
    const parts = [];
    for (let at = node; at; at = at.parent) parts.unshift(at === this.root ? "_level0" : at.name || `instance${at.uid}`);
    return parts.join(".");
  }

  childByName(clip, name) {
    if (!(clip instanceof Clip)) return undefined;
    for (const child of clip.children.values()) if (child.name === name && !(child instanceof Leaf)) return child;
    return undefined;
  }

  // ---------- узлы и таймлайн ----------

  createNode(parent, depth, characterId, name = "") {
    const id = characterId;
    const def = this.gfx.definitions.get(id);
    let node;
    if (!def) {
      node = this.gfx.externalImages.has(id) ? new Leaf(this, parent, depth, id, "image") : null;
    } else if (def.code === TAG.DEFINE_SPRITE) {
      const linkage = this.exportNames.get(id);
      const ctor = linkage ? this.registered.get(linkage) : null;
      const proto = ctor ? ctor.get("prototype", this.vm) : this.protos.MovieClip;
      node = new Clip(this, parent, depth, id, proto instanceof AsObject ? proto : this.protos.MovieClip);
      node.ctor = ctor ?? null;
    } else if (def.code === TAG.DEFINE_EDIT_TEXT) {
      const field = this.fieldOf(id);
      node = field ? new TextNode(this, parent, depth, id, this.protos.TextField, field) : null;
    } else if (isShapeTag(def.code) || isMorphTag(def.code)) {
      node = new Leaf(this, parent, depth, id, "shape");
    } else if (def.code === TAG.DEFINE_BITS_LOSSLESS || def.code === TAG.DEFINE_BITS_LOSSLESS2 || def.code === TAG.DEFINE_BITS_JPEG2 || def.code === TAG.DEFINE_BITS_JPEG3 || def.code === TAG.DEFINE_BITS) {
      node = new Leaf(this, parent, depth, id, "image");
    } else if (def.code === TAG.DEFINE_TEXT || def.code === TAG.DEFINE_TEXT2) {
      node = new Leaf(this, parent, depth, id, "static-text");
    } else {
      node = null;
    }
    if (node) node.name = name;
    return node;
  }

  applyRecord(node, record) {
    /* Размещение без матрицы — единичная: при возврате таймлайна на первый кадр клип встаёт на место первого кадра. */
    node.matrix = { ...(record.matrix ?? IDENTITY) };
    node.transformCache = null;
    node.cxform = record.cxform ? normaliseCx(record.cxform) : FLAT;
    if (record.ratio !== undefined && node instanceof Leaf) node.ratio = record.ratio;
    node.clipDepth = record.clipDepth ?? 0;
    node.blend = record.blend ?? 0;
    node.filters = record.filters ?? null;
    if (record.visible === false) node.visible = false;
    node.applied = record;
  }

  /** Привести таймлайн-детей клипа к кадру `frame` (0…); вернуть новых клипов, чей первый кадр надо запустить. */
  showFrame(clip, frame) {
    const timeline = clip.timeline;
    if (!timeline) return [];
    const target = timeline.frames[Math.min(frame, timeline.frames.length - 1)].list;
    const fresh = [];
    for (const [key, child] of [...clip.children]) {
      if (!child.serial) continue;
      const record = target.get(child.depth - TIMELINE_DEPTH);
      if (!record || record.serial !== child.serial) {
        this.detach(child);
        clip.children.delete(key);
      }
    }
    for (const [tagDepth, record] of target) {
      const depth = tagDepth + TIMELINE_DEPTH;
      const existing = clip.children.get(depth);
      if (existing && existing.serial === record.serial) {
        if (existing.applied !== record && !existing.scripted) this.applyRecord(existing, record);
        else if (existing.applied !== record && existing.scripted) existing.applied = record;
        continue;
      }
      if (existing && !existing.serial) continue;
      const node = this.createNode(clip, depth, record.characterId, record.name ?? "");
      if (!node) continue;
      node.serial = record.serial;
      this.applyRecord(node, record);
      clip.children.set(depth, node);
      if (node instanceof Clip) fresh.push(node);
    }
    clip.frame = frame;
    return fresh;
  }

  /** Новый клип на сцене: первый кадр, конструктор класса, код первого кадра. */
  startClip(clip, initObject = null) {
    const fresh = this.showFrame(clip, 0);
    if (initObject instanceof AsObject) for (const key of initObject.keys()) clip.set(key, initObject.get(key, this.vm), this.vm);
    if (clip.ctor) this.vm.callOutside(clip.ctor, clip, []);
    for (const child of fresh) this.startClip(child);
    this.runFrameActions(clip, 0);
  }

  runFrameActions(clip, frame) {
    const actions = clip.timeline?.frames[frame]?.actions ?? [];
    for (const action of actions) {
      if (clip.removed) return;
      this.vm.runTimelineCode(this.gfx.bytes, action.start, action.end, clip);
    }
  }

  frameNumber(clip, frame) {
    if (typeof frame === "string") {
      const label = clip.timeline?.labels.get(frame);
      if (label !== undefined) return label;
      const n = Number(frame);
      return Number.isFinite(n) ? n - 1 : null;
    }
    const n = Math.trunc(toNumber(frame, this.vm));
    return Number.isFinite(n) ? n - 1 : null;
  }

  gotoFrame(clip, frame, play) {
    const total = clip.timeline?.frameCount ?? 1;
    let index = this.frameNumber(clip, frame);
    clip.playing = Boolean(play);
    if (index === null) return;
    index = Math.max(0, Math.min(total - 1, index));
    if (index === clip.frame && clip.started) return;
    clip.started = true;
    const fresh = this.showFrame(clip, index);
    for (const child of fresh) this.startClip(child);
    this.runFrameActions(clip, index);
  }

  detach(node) {
    node.removed = true;
    if (node instanceof Clip) {
      for (const child of node.children.values()) this.detach(child);
      if (node.maskOwner) node.maskOwner.mask = null;
    }
    if (node instanceof TextNode && node.hosts) for (const host of node.hosts.values()) this.detach(host);
  }

  removeNode(node) {
    const parent = node?.parent;
    if (!parent || node === this.root) return;
    const list = parent instanceof TextNode ? parent.hosts : parent.children;
    if (list?.get(node.depth) === node) list.delete(node.depth);
    this.detach(node);
  }

  /*
   * Пустой клип «у текстового поля» — так `TweenStarLite.to` заводит счётчик твина на своей цели (`createEmptyMovieClip` на цели, приведённой к MovieClip).
   * Поле детей не рисует: клип только держит `onEnterFrame` твина и ходит по тикам вместе с полем (`tick`). У SMOG KILLA цифры урона
   * `healthHitMC`/`armourHitMC` — текстовые поля, и без этого вспышка цифры не гасла (владелец 16.12: «цифры накладываются друг на друга»).
   */
  hostOn(field, name, depth) {
    const clip = new Clip(this, field, depth, null, this.protos.MovieClip);
    clip.name = name;
    clip.started = true;
    field.hosts ??= new Map();
    const existing = field.hosts.get(depth);
    if (existing) this.removeNode(existing);
    field.hosts.set(depth, clip);
    return clip;
  }

  place(parent, node, depth) {
    const existing = parent.children.get(depth);
    if (existing) this.removeNode(existing);
    node.depth = depth;
    parent.children.set(depth, node);
  }

  attach(parent, linkage, name, depth, initObject) {
    const id = this.gfx.exports.get(linkage);
    if (id === undefined) {
      this.vm.note(`attachMovie: нет символа «${linkage}»`);
      return undefined;
    }
    const node = this.createNode(parent, depth, id, name);
    if (!(node instanceof Clip)) return undefined;
    this.place(parent, node, depth);
    node.started = true;
    this.startClip(node, initObject);
    return node;
  }

  duplicate(source, name, depth, initObject) {
    const parent = source.parent;
    if (!parent) return undefined;
    const node = source.characterId === null ? new Clip(this, parent, depth, null, source.proto) : this.createNode(parent, depth, source.characterId, name);
    if (!node) return undefined;
    node.name = name;
    node.matrix = { ...source.matrix };
    node.cxform = source.cxform;
    node.visible = source.visible;
    this.place(parent, node, depth);
    if (node instanceof Clip) {
      node.started = true;
      this.startClip(node, initObject);
    }
    return node;
  }

  // ---------- ход времени ----------

  /** Первый кадр корня: DoInitAction классов, потом код кадра. */
  start() {
    if (this.started) return;
    this.started = true;
    for (const tag of this.gfx.tags) {
      if (tag.code !== TAG.DO_INIT_ACTION) continue;
      this.vm.runTimelineCode(this.gfx.bytes, tag.start + 2, tag.end, this.root);
    }
    this.root.started = true;
    this.startClip(this.root);
  }

  /** Один кадр фильма (1 / frameRate с). */
  tick() {
    this.time += 1000 / this.frameRate;
    for (const [id, timer] of [...this.timers]) {
      if (!this.timers.has(id) || this.time < timer.due) continue;
      if (timer.repeat) timer.due += Math.max(timer.ms, 1000 / this.frameRate);
      else this.timers.delete(id);
      this.vm.callOutside(timer.fn, timer.self, timer.args);
    }
    const clips = [];
    const collect = (clip) => {
      clips.push(clip);
      for (const child of [...clip.children.values()].sort((a, b) => a.depth - b.depth)) {
        if (child instanceof Clip) collect(child);
        else if (child instanceof TextNode && child.hosts) for (const host of child.hosts.values()) collect(host);
      }
    };
    collect(this.root);
    const entered = [];
    for (const clip of clips) {
      if (clip.removed || !clip.playing) continue;
      const total = clip.timeline?.frameCount ?? 1;
      if (total <= 1) continue;
      const next = (clip.frame + 1) % total;
      const fresh = this.showFrame(clip, next);
      for (const child of fresh) this.startClip(child);
      entered.push([clip, next]);
    }
    for (const [clip, frame] of entered) if (!clip.removed) this.runFrameActions(clip, frame);
    for (const clip of clips) {
      if (clip.removed) continue;
      const handler = clip.get("onEnterFrame", this.vm);
      if (handler instanceof AsFunction) this.vm.callOutside(handler, clip, []);
    }
  }

  /** Вызов «от игры»: метод объекта `TIMELINE` корня (как BEGIN_SCALEFORM_MOVIE_METHOD). */
  call(method, ...args) {
    const timeline = this.root.get("TIMELINE", this.vm);
    const holder = timeline instanceof AsObject ? timeline : this.root;
    const fn = holder.get(method, this.vm);
    if (!(fn instanceof AsFunction)) {
      this.vm.note(`метода ${method} в фильме нет`);
      return undefined;
    }
    this.calls.push(method);
    return this.vm.callOutside(fn, holder, args.map((value) => this.toAs(value)));
  }

  toAs(value) {
    if (Array.isArray(value)) return this.vm.newArray(value.map((item) => this.toAs(item)));
    if (value && typeof value === "object" && !(value instanceof AsObject)) {
      const object = this.vm.newObject();
      for (const [key, item] of Object.entries(value)) object.props.set(key, this.toAs(item));
      return object;
    }
    return value;
  }

  // ---------- рамки ----------

  /** Рамка узла в твипах в системе, заданной `matrix` (узел → родитель). */
  boundsIn(node, matrix) {
    let box = null;
    const add = (b) => {
      if (!b) return;
      box = box ? { xmin: Math.min(box.xmin, b.xmin), ymin: Math.min(box.ymin, b.ymin), xmax: Math.max(box.xmax, b.xmax), ymax: Math.max(box.ymax, b.ymax) } : b;
    };
    if (node instanceof Leaf) {
      if (node.kind === "shape" || node.kind === "static-text") {
        const shape = node.kind === "shape" ? this.shapeOf(node.characterId) : null;
        const b = shape?.bounds;
        if (b) add(mapBox(matrix, b));
      } else if (node.kind === "image") {
        const size = this.imageSize(node.characterId);
        if (size) add(mapBox(matrix, { xmin: 0, ymin: 0, xmax: size.width * 20, ymax: size.height * 20 }));
      }
      return box;
    }
    if (node instanceof TextNode) {
      const b = node.field.bounds;
      return mapBox(matrix, { xmin: b.xmin * 20, ymin: b.ymin * 20, xmax: b.xmax * 20, ymax: b.ymax * 20 });
    }
    if (node instanceof Clip) {
      for (const child of node.children.values()) {
        if (child.removed) continue;
        add(this.boundsIn(child, multiply(matrix, child.matrix)));
      }
      if (node.drawing?.bounds) add(mapBox(matrix, node.drawing.bounds));
    }
    return box;
  }

  imageSize(id) {
    const external = this.gfx.externalImages.get(id);
    if (external) return { width: external.width, height: external.height };
    const tag = this.gfx.definitions.get(id);
    if (!tag) return null;
    if (tag.code === TAG.DEFINE_BITS_LOSSLESS || tag.code === TAG.DEFINE_BITS_LOSSLESS2) {
      const view = new DataView(this.gfx.bytes.buffer, this.gfx.bytes.byteOffset);
      return { width: view.getUint16(tag.start + 3, true), height: view.getUint16(tag.start + 5, true) };
    }
    return this.options.imageSize?.(id) ?? null;
  }

  worldMatrix(node) {
    let m = node.matrix;
    for (let at = node.parent; at; at = at.parent) m = multiply(at.matrix, m);
    return m;
  }

  // ---------- встроенные классы ----------

  installGlobals() {
    const vm = this.vm;
    const g = vm.global;
    const movie = this;
    const fn = (body, name) => vm.native(body, name);
    const method = (proto, name, body) => proto.props.set(name, fn(body, name));
    const cls = (name, ctorBody, constructs = null) => {
      const ctor = fn(ctorBody, name);
      if (constructs) ctor.constructs = constructs;
      g.props.set(name, ctor);
      return ctor;
    };
    const num = (v) => toNumber(v, vm);
    const str = (v) => toText(v, vm);
    this.protos = vm.protos;

    // Object
    const ObjectCtor = cls("Object", (m, self, args) => (args[0] instanceof AsObject ? args[0] : vm.newObject()), () => vm.newObject());
    ObjectCtor.props.set("prototype", vm.protos.Object);
    vm.protos.Object.props.set("constructor", ObjectCtor);
    method(vm.protos.Object, "hasOwnProperty", (m, self, args) => self instanceof AsObject && self.props.has(str(args[0])));
    method(vm.protos.Object, "toString", (m, self) => (self instanceof Clip ? movie.clipPath(self) : "[object Object]"));
    method(vm.protos.Object, "valueOf", (m, self) => self);
    method(vm.protos.Object, "isPropertyEnumerable", () => true);
    method(vm.protos.Object, "watch", () => false);
    method(vm.protos.Object, "unwatch", () => false);
    method(vm.protos.Object, "addProperty", (m, self, [name, getter, setter]) => {
      if (!(self instanceof AsObject) || !(getter instanceof AsFunction)) return false;
      if (!self.accessors) self.accessors = new Map();
      self.accessors.set(str(name), { get: getter, set: setter instanceof AsFunction ? setter : null });
      return true;
    });
    ObjectCtor.props.set("registerClass", fn((m, self, [name, ctor]) => {
      if (ctor instanceof AsFunction) movie.registered.set(str(name), ctor);
      else movie.registered.delete(str(name));
      return true;
    }));

    // Function
    const FunctionCtor = cls("Function", () => undefined);
    FunctionCtor.props.set("prototype", vm.protos.Function);
    method(vm.protos.Function, "call", (m, self, args) => vm.invoke(self, args[0] ?? undefined, args.slice(1)));
    method(vm.protos.Function, "apply", (m, self, [thisArg, list]) => vm.invoke(self, thisArg ?? undefined, list instanceof AsArray ? [...list.items] : []));

    // Array
    const ArrayCtor = cls("Array", (m, self, args) => makeArray(args), (m, args) => makeArray(args));
    function makeArray(args) {
      if (args.length === 1 && typeof args[0] === "number") return vm.newArray(new Array(Math.max(0, Math.trunc(args[0]))).fill(undefined));
      return vm.newArray([...args]);
    }
    ArrayCtor.props.set("prototype", vm.protos.Array);
    for (const [key, value] of Object.entries({ CASEINSENSITIVE: 1, DESCENDING: 2, UNIQUESORT: 4, RETURNINDEXEDARRAY: 8, NUMERIC: 16 })) ArrayCtor.props.set(key, value);
    const A = vm.protos.Array;
    const items = (self) => (self instanceof AsArray ? self.items : []);
    method(A, "push", (m, self, args) => items(self).push(...args));
    method(A, "pop", (m, self) => items(self).pop());
    method(A, "shift", (m, self) => items(self).shift());
    method(A, "unshift", (m, self, args) => items(self).unshift(...args));
    method(A, "splice", (m, self, [start, count, ...rest]) => {
      const list = items(self);
      const from = num(start) < 0 ? Math.max(0, list.length + num(start)) : Math.min(list.length, num(start) || 0);
      return vm.newArray(list.splice(from, count === undefined ? list.length : Math.max(0, num(count)), ...rest));
    });
    method(A, "slice", (m, self, [start, end]) => vm.newArray(items(self).slice(start === undefined ? 0 : num(start), end === undefined ? undefined : num(end))));
    method(A, "join", (m, self, [sep]) => items(self).map((v) => (v === undefined ? "undefined" : str(v))).join(sep === undefined ? "," : str(sep)));
    method(A, "toString", (m, self) => items(self).map((v) => str(v)).join(","));
    method(A, "concat", (m, self, args) => vm.newArray(items(self).concat(...args.map((v) => (v instanceof AsArray ? v.items : [v])))));
    method(A, "reverse", (m, self) => {
      items(self).reverse();
      return self;
    });
    method(A, "sort", (m, self, [compare, options]) => {
      const list = items(self);
      const flags = typeof compare === "number" ? compare : num(options) || 0;
      const sorter = compare instanceof AsFunction ? (a, b) => num(vm.invoke(compare, undefined, [a, b])) : flags & 16 ? (a, b) => num(a) - num(b) : (a, b) => (str(a) < str(b) ? -1 : str(a) > str(b) ? 1 : 0);
      list.sort(sorter);
      if (flags & 2) list.reverse();
      return self;
    });
    method(A, "sortOn", (m, self, [field, options]) => {
      const key = str(field);
      const flags = num(options) || 0;
      items(self).sort((a, b) => {
        const x = vm.getMember(a, key);
        const y = vm.getMember(b, key);
        return flags & 16 ? num(x) - num(y) : str(x) < str(y) ? -1 : str(x) > str(y) ? 1 : 0;
      });
      if (flags & 2) items(self).reverse();
      return self;
    });

    // String / Number / Boolean
    vm.protos.String = new AsObject(vm.protos.Object);
    vm.protos.Number = new AsObject(vm.protos.Object);
    vm.protos.Boolean = new AsObject(vm.protos.Object);
    const StringCtor = cls("String", (m, self, args) => (args.length ? str(args[0]) : ""), (m, args) => vm.box(args.length ? str(args[0]) : ""));
    StringCtor.props.set("prototype", vm.protos.String);
    StringCtor.props.set("fromCharCode", fn((m, self, args) => String.fromCharCode(...args.map(num))));
    const S = vm.protos.String;
    const text = (self) => (self instanceof AsObject && "value" in self ? str(self.value) : str(self));
    method(S, "toString", (m, self) => text(self));
    method(S, "valueOf", (m, self) => text(self));
    method(S, "charAt", (m, self, [i]) => text(self).charAt(num(i) || 0));
    method(S, "charCodeAt", (m, self, [i]) => text(self).charCodeAt(num(i) || 0));
    method(S, "indexOf", (m, self, [s, from]) => text(self).indexOf(str(s), num(from) || 0));
    method(S, "lastIndexOf", (m, self, [s, from]) => (from === undefined ? text(self).lastIndexOf(str(s)) : text(self).lastIndexOf(str(s), num(from))));
    method(S, "substring", (m, self, [a, b]) => text(self).substring(num(a) || 0, b === undefined ? undefined : num(b)));
    method(S, "substr", (m, self, [a, b]) => text(self).substr(num(a) || 0, b === undefined ? undefined : num(b)));
    method(S, "slice", (m, self, [a, b]) => text(self).slice(num(a) || 0, b === undefined ? undefined : num(b)));
    method(S, "split", (m, self, [sep, limit]) => vm.newArray(sep === undefined ? [text(self)] : text(self).split(str(sep), limit === undefined ? undefined : num(limit))));
    method(S, "toUpperCase", (m, self) => text(self).toUpperCase());
    method(S, "toLowerCase", (m, self) => text(self).toLowerCase());
    method(S, "concat", (m, self, args) => text(self) + args.map(str).join(""));
    const NumberCtor = cls("Number", (m, self, args) => (args.length ? num(args[0]) : 0), (m, args) => vm.box(args.length ? num(args[0]) : 0));
    NumberCtor.props.set("prototype", vm.protos.Number);
    for (const [key, value] of Object.entries({ MAX_VALUE: Number.MAX_VALUE, MIN_VALUE: Number.MIN_VALUE, NaN, POSITIVE_INFINITY: Infinity, NEGATIVE_INFINITY: -Infinity })) NumberCtor.props.set(key, value);
    const numberOf = (self) => (self instanceof AsObject && "value" in self ? num(self.value) : num(self));
    method(vm.protos.Number, "toString", (m, self, [radix]) => {
      const value = numberOf(self);
      const base = radix === undefined ? 10 : num(radix);
      return base === 10 ? numberText(value) : Math.trunc(value).toString(base);
    });
    method(vm.protos.Number, "valueOf", (m, self) => numberOf(self));
    method(vm.protos.Number, "toFixed", (m, self, [d]) => numberOf(self).toFixed(num(d) || 0));
    const BooleanCtor = cls("Boolean", (m, self, args) => toBool(args[0]), (m, args) => vm.box(toBool(args[0])));
    BooleanCtor.props.set("prototype", vm.protos.Boolean);
    method(vm.protos.Boolean, "toString", (m, self) => String(toBool(self instanceof AsObject && "value" in self ? self.value : self)));
    method(vm.protos.Boolean, "valueOf", (m, self) => toBool(self instanceof AsObject && "value" in self ? self.value : self));

    // Math
    const MathObject = vm.newObject();
    for (const key of ["abs", "acos", "asin", "atan", "ceil", "cos", "exp", "floor", "log", "round", "sin", "sqrt", "tan"]) {
      MathObject.props.set(key, fn((m, self, [x]) => Math[key](num(x)), key));
    }
    MathObject.props.set("atan2", fn((m, self, [y, x]) => Math.atan2(num(y), num(x))));
    MathObject.props.set("pow", fn((m, self, [x, y]) => Math.pow(num(x), num(y))));
    MathObject.props.set("min", fn((m, self, args) => (args.length ? Math.min(...args.map(num)) : Infinity)));
    MathObject.props.set("max", fn((m, self, args) => (args.length ? Math.max(...args.map(num)) : -Infinity)));
    MathObject.props.set("random", fn(() => Math.random()));
    for (const key of ["E", "LN10", "LN2", "LOG10E", "LOG2E", "PI", "SQRT1_2", "SQRT2"]) MathObject.props.set(key, Math[key]);
    g.props.set("Math", MathObject);

    // Глобальные функции
    g.props.set("isNaN", fn((m, self, [x]) => Number.isNaN(num(x))));
    g.props.set("isFinite", fn((m, self, [x]) => Number.isFinite(num(x))));
    g.props.set("parseInt", fn((m, self, [x, radix]) => parseInt(str(x), radix === undefined ? undefined : num(radix))));
    g.props.set("parseFloat", fn((m, self, [x]) => parseFloat(str(x))));
    g.props.set("escape", fn((m, self, [x]) => escape(str(x))));
    g.props.set("unescape", fn((m, self, [x]) => unescape(str(x))));
    g.props.set("trace", fn(() => undefined));
    g.props.set("getTimer", fn(() => Math.round(movie.time)));
    g.props.set("ASSetPropFlags", fn(() => undefined));
    g.props.set("updateAfterEvent", fn(() => undefined));
    g.props.set("fscommand", fn(() => undefined));
    const timer = (repeat) => (m, self, args) => {
      let target = args[0];
      let handler;
      let rest;
      let ms;
      if (target instanceof AsFunction) {
        handler = target;
        ms = num(args[1]);
        rest = args.slice(2);
        target = undefined;
      } else {
        handler = vm.getMember(target, args[1]);
        ms = num(args[2]);
        rest = args.slice(3);
      }
      if (!(handler instanceof AsFunction)) return undefined;
      const id = ++movie.timerSerial;
      movie.timers.set(id, { fn: handler, self: target, args: rest, ms: Number.isFinite(ms) ? ms : 0, due: movie.time + (Number.isFinite(ms) ? ms : 0), repeat });
      return id;
    };
    g.props.set("setInterval", fn(timer(true)));
    g.props.set("setTimeout", fn(timer(false)));
    g.props.set("clearInterval", fn((m, self, [id]) => movie.timers.delete(num(id))));
    g.props.set("clearTimeout", fn((m, self, [id]) => movie.timers.delete(num(id))));
    cls("Date", () => new Date(movie.time).toString(), () => {
      const date = vm.newObject();
      const at = Date.now();
      date.props.set("getTime", fn(() => at));
      return date;
    });
    const StageObject = vm.newObject({ width: this.gfx.stage.width, height: this.gfx.stage.height, scaleMode: "noScale", align: "" });
    method(StageObject, "addListener", () => undefined);
    method(StageObject, "removeListener", () => undefined);
    g.props.set("Stage", StageObject);
    for (const name of ["Key", "Mouse", "Selection", "System"]) {
      const stub = vm.newObject();
      for (const m of ["addListener", "removeListener", "isDown", "getCode", "show", "hide", "setFocus", "getFocus"]) method(stub, m, () => undefined);
      g.props.set(name, stub);
    }
    g.props.get("System").props.set("capabilities", vm.newObject({ version: "WIN 8,0,0,0", screenResolutionX: 1920, screenResolutionY: 1080 }));

    // MovieClip
    const MovieClipCtor = cls("MovieClip", () => undefined);
    vm.protos.MovieClip = MovieClipCtor.get("prototype", vm);
    const M = vm.protos.MovieClip;
    const clipArg = (v) => (v instanceof Clip ? v : null);
    method(M, "attachMovie", (m, self, [linkage, name, depth, init]) => (self instanceof Clip ? movie.attach(self, str(linkage), str(name), num(depth), init) : undefined));
    /* Приведение `MovieClip(поле)` пропускает текстовое поле (`hostOn`): иначе твин `TweenStarLite` на поле не заводится вовсе. */
    vm.castThrough = (object, ctor) => object instanceof TextNode && ctor === MovieClipCtor;
    method(M, "createEmptyMovieClip", (m, self, [name, depth]) => {
      if (self instanceof TextNode) return movie.hostOn(self, str(name), num(depth));
      if (!(self instanceof Clip)) return undefined;
      const clip = new Clip(movie, self, num(depth), null, vm.protos.MovieClip);
      clip.name = str(name);
      clip.started = true;
      movie.place(self, clip, num(depth));
      return clip;
    });
    method(M, "createTextField", (m, self, [name, depth, x, y, w, h]) => {
      if (!(self instanceof Clip)) return undefined;
      const field = { bounds: { xmin: 0, ymin: 0, xmax: num(w) || 0, ymax: num(h) || 0 }, size: 12, color: [0, 0, 0, 255], align: "left", initialText: "", fontClass: "" };
      const node = new TextNode(movie, self, num(depth), null, vm.protos.TextField, field);
      node.name = str(name);
      node.matrix = { ...IDENTITY, tx: (num(x) || 0) * 20, ty: (num(y) || 0) * 20 };
      movie.place(self, node, num(depth));
      return node;
    });
    method(M, "duplicateMovieClip", (m, self, [name, depth, init]) => (self instanceof Clip ? movie.duplicate(self, str(name), num(depth), init) : undefined));
    method(M, "removeMovieClip", (m, self) => self instanceof Clip && movie.removeNode(self));
    method(M, "getNextHighestDepth", (m, self) => {
      if (!(self instanceof Clip)) return 0;
      let top = -1;
      for (const depth of self.children.keys()) if (depth >= 0 && depth > top) top = depth;
      return top + 1;
    });
    method(M, "getDepth", (m, self) => (self instanceof Clip || self instanceof TextNode ? self.depth : undefined));
    method(M, "getInstanceAtDepth", (m, self, [depth]) => {
      const node = self instanceof Clip ? self.children.get(num(depth)) : undefined;
      return node instanceof Leaf ? undefined : node;
    });
    method(M, "swapDepths", (m, self, [target]) => {
      if (!(self instanceof Clip) || !self.parent) return;
      const parent = self.parent;
      const depth = target instanceof Clip ? target.depth : num(target);
      if (!Number.isFinite(depth) || depth === self.depth) return;
      const other = parent.children.get(depth);
      parent.children.delete(self.depth);
      if (other) {
        other.depth = self.depth;
        parent.children.set(other.depth, other);
      }
      self.depth = depth;
      self.serial = 0;
      parent.children.set(depth, self);
    });
    method(M, "gotoAndStop", (m, self, [frame]) => self instanceof Clip && movie.gotoFrame(self, frame, false));
    method(M, "gotoAndPlay", (m, self, [frame]) => self instanceof Clip && movie.gotoFrame(self, frame, true));
    method(M, "play", (m, self) => self instanceof Clip && (self.playing = true));
    method(M, "stop", (m, self) => self instanceof Clip && (self.playing = false));
    method(M, "nextFrame", (m, self) => self instanceof Clip && movie.gotoFrame(self, self.frame + 2, false));
    method(M, "prevFrame", (m, self) => self instanceof Clip && movie.gotoFrame(self, self.frame, false));
    method(M, "setMask", (m, self, [mask]) => {
      if (!(self instanceof Clip) && !(self instanceof TextNode)) return;
      if (self.mask) self.mask.maskOwner = null;
      const target = clipArg(mask);
      self.mask = target;
      if (target) target.maskOwner = self;
    });
    method(M, "getBounds", (m, self, [space]) => {
      const box = self instanceof Clip ? movie.boundsIn(self, IDENTITY) : null;
      let b = box ?? { xmin: 0, ymin: 0, xmax: 0, ymax: 0 };
      if (box && space instanceof Clip && space !== self) {
        const toWorld = movie.worldMatrix(self);
        const fromWorld = invert(movie.worldMatrix(space));
        if (fromWorld) b = mapBox(multiply(fromWorld, toWorld), box);
      }
      return vm.newObject({ xMin: b.xmin / 20, yMin: b.ymin / 20, xMax: b.xmax / 20, yMax: b.ymax / 20 });
    });
    method(M, "localToGlobal", (m, self, [point]) => {
      if (!(self instanceof Clip) || !(point instanceof AsObject)) return;
      const w = movie.worldMatrix(self);
      const x = num(point.get("x", vm)) * 20;
      const y = num(point.get("y", vm)) * 20;
      point.set("x", (w.a * x + w.c * y + w.tx) / 20, vm);
      point.set("y", (w.b * x + w.d * y + w.ty) / 20, vm);
    });
    method(M, "globalToLocal", (m, self, [point]) => {
      if (!(self instanceof Clip) || !(point instanceof AsObject)) return;
      const w = invert(movie.worldMatrix(self));
      if (!w) return;
      const x = num(point.get("x", vm)) * 20;
      const y = num(point.get("y", vm)) * 20;
      point.set("x", (w.a * x + w.c * y + w.tx) / 20, vm);
      point.set("y", (w.b * x + w.d * y + w.ty) / 20, vm);
    });
    method(M, "hitTest", () => false);
    method(M, "getBytesLoaded", () => 1);
    method(M, "getBytesTotal", () => 1);
    for (const name of ["loadMovie", "unloadMovie", "loadVariables", "startDrag", "stopDrag", "attachAudio", "setFocus"]) method(M, name, () => undefined);
    // Рисование
    const drawing = (self) => {
      if (!self.drawing) self.drawing = { commands: [], bounds: null };
      return self.drawing;
    };
    const grow = (d, x, y) => {
      const b = d.bounds;
      d.bounds = b ? { xmin: Math.min(b.xmin, x), ymin: Math.min(b.ymin, y), xmax: Math.max(b.xmax, x), ymax: Math.max(b.ymax, y) } : { xmin: x, ymin: y, xmax: x, ymax: y };
    };
    method(M, "clear", (m, self) => self instanceof Clip && (self.drawing = null));
    method(M, "beginFill", (m, self, [rgb, alpha]) => self instanceof Clip && drawing(self).commands.push({ op: "fill", rgb: num(rgb) >>> 0, alpha: alpha === undefined ? 1 : num(alpha) / 100 }));
    method(M, "beginBitmapFill", (m, self, [bitmap, matrix, repeat, smoothing]) =>
      self instanceof Clip && drawing(self).commands.push({ op: "bitmap", bitmap: bitmap instanceof AsObject ? bitmap.bitmap : null, matrix: matrixFromAs(matrix, vm), repeat: repeat !== false, smooth: toBool(smoothing) }));
    method(M, "beginGradientFill", (m, self) => {
      vm.note("beginGradientFill рисуется ровной заливкой");
      if (self instanceof Clip) drawing(self).commands.push({ op: "fill", rgb: 0xffffff, alpha: 0 });
    });
    method(M, "lineStyle", (m, self, [thickness, rgb, alpha]) => self instanceof Clip && drawing(self).commands.push({ op: "line", width: thickness === undefined ? null : num(thickness), rgb: num(rgb) >>> 0 || 0, alpha: alpha === undefined ? 1 : num(alpha) / 100 }));
    method(M, "moveTo", (m, self, [x, y]) => {
      if (!(self instanceof Clip)) return;
      drawing(self).commands.push({ op: "move", x: num(x) * 20, y: num(y) * 20 });
      grow(self.drawing, num(x) * 20, num(y) * 20);
    });
    method(M, "lineTo", (m, self, [x, y]) => {
      if (!(self instanceof Clip)) return;
      drawing(self).commands.push({ op: "lineTo", x: num(x) * 20, y: num(y) * 20 });
      grow(self.drawing, num(x) * 20, num(y) * 20);
    });
    method(M, "curveTo", (m, self, [cx, cy, x, y]) => {
      if (!(self instanceof Clip)) return;
      drawing(self).commands.push({ op: "curveTo", cx: num(cx) * 20, cy: num(cy) * 20, x: num(x) * 20, y: num(y) * 20 });
      grow(self.drawing, num(x) * 20, num(y) * 20);
    });
    method(M, "endFill", (m, self) => self instanceof Clip && drawing(self).commands.push({ op: "end" }));

    // TextField
    const TextFieldCtor = cls("TextField", () => undefined);
    vm.protos.TextField = TextFieldCtor.get("prototype", vm);
    const T = vm.protos.TextField;
    for (const name of ["setTextFormat", "setNewTextFormat", "replaceSel", "replaceText"]) method(T, name, (m, self, [a, b, c]) => {
      const format = [a, b, c].find((v) => v instanceof AsObject);
      if (self instanceof TextNode && format) {
        const color = format.get("color", vm);
        if (color !== undefined && color !== null) self.textColor = num(color) >>> 0;
        const size = format.get("size", vm);
        if (size !== undefined && size !== null) self.size = num(size);
        const align = format.get("align", vm);
        if (align) self.align = str(align);
      }
    });
    method(T, "getTextFormat", (m, self) => vm.newObject({ color: self?.textColor, size: self?.size, align: self?.align, font: self?.font }));
    method(T, "getNewTextFormat", (m, self) => vm.newObject({ color: self?.textColor, size: self?.size, align: self?.align, font: self?.font }));
    method(T, "removeTextField", (m, self) => self instanceof TextNode && movie.removeNode(self));
    /* Счётчик твина на поле (`hostOn`): `MovieClip(поле).createEmptyMovieClip` у `TweenStarLite.to` ищет метод у самого поля. */
    method(T, "createEmptyMovieClip", (m, self, [name, depth]) => (self instanceof TextNode ? movie.hostOn(self, str(name), num(depth)) : undefined));
    method(T, "getDepth", (m, self) => self?.depth);
    method(T, "setMask", () => undefined);
    cls("TextFormat", () => undefined, (m, args) => {
      const [font, size, color, bold, italic, underline, url, target, align] = args;
      return vm.newObject({ font, size, color, bold, italic, underline, url, target, align });
    });

    // Color
    const ColorCtor = cls("Color", () => undefined, (m, [target]) => {
      const object = new AsObject(ColorCtor.get("prototype", vm));
      object.target = target instanceof Clip || target instanceof TextNode ? target : null;
      return object;
    });
    const C = ColorCtor.get("prototype", vm);
    method(C, "setRGB", (m, self, [rgb]) => {
      const t = self?.target;
      if (!t) return;
      const v = num(rgb) >>> 0;
      t.cxform = { mult: [0, 0, 0, t.cxform.mult[3]], add: [(v >> 16) & 255, (v >> 8) & 255, v & 255, t.cxform.add[3]] };
    });
    method(C, "getRGB", (m, self) => {
      const t = self?.target;
      return t ? ((t.cxform.add[0] & 255) << 16) | ((t.cxform.add[1] & 255) << 8) | (t.cxform.add[2] & 255) : 0;
    });
    method(C, "setTransform", (m, self, [o]) => {
      const t = self?.target;
      if (!t || !(o instanceof AsObject)) return;
      const read = (key, fallback) => {
        const v = o.get(key, vm);
        return v === undefined ? fallback : num(v);
      };
      const cx = t.cxform;
      t.cxform = {
        mult: [read("ra", cx.mult[0] * 100) / 100, read("ga", cx.mult[1] * 100) / 100, read("ba", cx.mult[2] * 100) / 100, read("aa", cx.mult[3] * 100) / 100],
        add: [read("rb", cx.add[0]), read("gb", cx.add[1]), read("bb", cx.add[2]), read("ab", cx.add[3])],
      };
    });
    method(C, "getTransform", (m, self) => {
      const cx = self?.target?.cxform ?? FLAT;
      return vm.newObject({ ra: cx.mult[0] * 100, ga: cx.mult[1] * 100, ba: cx.mult[2] * 100, aa: cx.mult[3] * 100, rb: cx.add[0], gb: cx.add[1], bb: cx.add[2], ab: cx.add[3] });
    });

    // flash.geom / flash.display / flash.external
    const flash = vm.newObject();
    const geom = vm.newObject();
    const display = vm.newObject();
    const external = vm.newObject();
    flash.props.set("geom", geom);
    flash.props.set("display", display);
    flash.props.set("external", external);
    flash.props.set("filters", vm.newObject());
    g.props.set("flash", flash);
    const sub = (holder, name, ctor) => {
      holder.props.set(name, ctor);
      return ctor;
    };
    const CT_KEYS = ["redMultiplier", "greenMultiplier", "blueMultiplier", "alphaMultiplier", "redOffset", "greenOffset", "blueOffset", "alphaOffset"];
    const ColorTransformCtor = sub(geom, "ColorTransform", fn(() => undefined, "ColorTransform"));
    const makeColorTransform = (values) => {
      const object = new AsObject(ColorTransformCtor.get("prototype", vm));
      CT_KEYS.forEach((key, i) => object.props.set(key, values[i]));
      return object;
    };
    ColorTransformCtor.constructs = (m, args) => makeColorTransform(CT_KEYS.map((key, i) => (args[i] === undefined ? (i < 4 ? 1 : 0) : num(args[i]))));
    const CTP = ColorTransformCtor.get("prototype", vm);
    CTP.accessors = new Map([
      ["rgb", {
        get: fn((m, self) => ((num(self.get("redOffset", vm)) & 255) << 16) | ((num(self.get("greenOffset", vm)) & 255) << 8) | (num(self.get("blueOffset", vm)) & 255)),
        set: fn((m, self, [v]) => {
          const n = num(v) >>> 0;
          ["redMultiplier", "greenMultiplier", "blueMultiplier"].forEach((key) => self.props.set(key, 0));
          self.props.set("redOffset", (n >> 16) & 255);
          self.props.set("greenOffset", (n >> 8) & 255);
          self.props.set("blueOffset", n & 255);
        }),
      }],
    ]);
    method(CTP, "concat", (m, self, [other]) => {
      if (!(other instanceof AsObject)) return;
      const a = CT_KEYS.map((key) => num(self.get(key, vm)));
      const b = CT_KEYS.map((key) => num(other.get(key, vm)));
      const out = [a[0] * b[0], a[1] * b[1], a[2] * b[2], a[3] * b[3], a[4] + a[0] * b[4], a[5] + a[1] * b[5], a[6] + a[2] * b[6], a[7] + a[3] * b[7]];
      CT_KEYS.forEach((key, i) => self.props.set(key, out[i]));
    });
    const cxOfTransform = (object) => {
      const v = CT_KEYS.map((key) => num(object.get(key, vm)));
      return { mult: v.slice(0, 4).map((x) => (Number.isFinite(x) ? x : 1)), add: v.slice(4).map((x) => (Number.isFinite(x) ? x : 0)) };
    };
    const MatrixCtor = sub(geom, "Matrix", fn(() => undefined, "Matrix"));
    const MP = MatrixCtor.get("prototype", vm);
    const makeMatrix = (m) => {
      const object = new AsObject(MP);
      for (const key of ["a", "b", "c", "d", "tx", "ty"]) object.props.set(key, m[key]);
      return object;
    };
    MatrixCtor.constructs = (m, args) => {
      const [a = 1, b = 0, c = 0, d = 1, tx = 0, ty = 0] = args.map((v) => num(v));
      return makeMatrix({ a, b, c, d, tx, ty });
    };
    const readMatrix = (self) => ({ a: num(self.get("a", vm)), b: num(self.get("b", vm)), c: num(self.get("c", vm)), d: num(self.get("d", vm)), tx: num(self.get("tx", vm)), ty: num(self.get("ty", vm)) });
    const writeMatrix = (self, m) => {
      for (const key of ["a", "b", "c", "d", "tx", "ty"]) self.props.set(key, m[key]);
    };
    method(MP, "identity", (m, self) => writeMatrix(self, IDENTITY));
    method(MP, "clone", (m, self) => makeMatrix(readMatrix(self)));
    method(MP, "translate", (m, self, [x, y]) => {
      const mm = readMatrix(self);
      writeMatrix(self, { ...mm, tx: mm.tx + num(x), ty: mm.ty + num(y) });
    });
    method(MP, "scale", (m, self, [sx, sy]) => writeMatrix(self, multiply({ a: num(sx), b: 0, c: 0, d: num(sy), tx: 0, ty: 0 }, readMatrix(self))));
    method(MP, "rotate", (m, self, [angle]) => {
      const r = num(angle);
      writeMatrix(self, multiply({ a: Math.cos(r), b: Math.sin(r), c: -Math.sin(r), d: Math.cos(r), tx: 0, ty: 0 }, readMatrix(self)));
    });
    method(MP, "concat", (m, self, [other]) => other instanceof AsObject && writeMatrix(self, multiply(readMatrix(other), readMatrix(self))));
    method(MP, "createBox", (m, self, [sx, sy, rotation = 0, tx = 0, ty = 0]) => {
      const r = num(rotation);
      writeMatrix(self, { a: num(sx) * Math.cos(r), b: num(sx) * Math.sin(r), c: -num(sy) * Math.sin(r), d: num(sy) * Math.cos(r), tx: num(tx), ty: num(ty) });
    });
    method(MP, "invert", (m, self) => {
      const inv = invert(readMatrix(self));
      if (inv) writeMatrix(self, inv);
    });
    const TransformCtor = sub(geom, "Transform", fn(() => undefined, "Transform"));
    TransformCtor.constructs = (m, [target]) => {
      const object = new AsObject(TransformCtor.get("prototype", vm));
      object.target = target instanceof Clip || target instanceof TextNode ? target : null;
      return object;
    };
    TransformCtor.get("prototype", vm).accessors = new Map([
      ["colorTransform", {
        get: fn((m, self) => {
          const cx = self.target?.cxform ?? FLAT;
          return makeColorTransform([...cx.mult, ...cx.add]);
        }),
        set: fn((m, self, [value]) => {
          if (self.target && value instanceof AsObject) self.target.cxform = cxOfTransform(value);
        }),
      }],
      ["matrix", {
        get: fn((m, self) => {
          const mm = self.target?.matrix ?? IDENTITY;
          return makeMatrix({ ...mm, tx: mm.tx / 20, ty: mm.ty / 20 });
        }),
        set: fn((m, self, [value]) => {
          if (!self.target || !(value instanceof AsObject)) return;
          const mm = readMatrix(value);
          self.target.matrix = { ...mm, tx: mm.tx * 20, ty: mm.ty * 20 };
          self.target.transformCache = null;
          self.target.scripted = true;
        }),
      }],
      ["concatenatedColorTransform", {
        get: fn((m, self) => {
          let cx = FLAT;
          for (let at = self.target; at; at = at.parent) cx = combineCx(cx, at.cxform);
          return makeColorTransform([...cx.mult, ...cx.add]);
        }),
      }],
    ]);
    const PointCtor = sub(geom, "Point", fn(() => undefined, "Point"));
    PointCtor.constructs = (m, [x, y]) => {
      const object = new AsObject(PointCtor.get("prototype", vm));
      object.props.set("x", num(x) || 0);
      object.props.set("y", num(y) || 0);
      return object;
    };
    const RectangleCtor = sub(geom, "Rectangle", fn(() => undefined, "Rectangle"));
    RectangleCtor.constructs = (m, [x, y, w, h]) => {
      const object = new AsObject(RectangleCtor.get("prototype", vm));
      for (const [key, v] of [["x", x], ["y", y], ["width", w], ["height", h]]) object.props.set(key, num(v) || 0);
      return object;
    };
    const BitmapDataCtor = sub(display, "BitmapData", fn(() => undefined, "BitmapData"));
    BitmapDataCtor.constructs = (m, [w, h]) => {
      const object = new AsObject(BitmapDataCtor.get("prototype", vm));
      object.props.set("width", num(w) || 0);
      object.props.set("height", num(h) || 0);
      object.bitmap = null;
      return object;
    };
    BitmapDataCtor.props.set("loadBitmap", fn((m, self, [linkage]) => {
      const id = movie.gfx.exports.get(str(linkage));
      if (id === undefined) return undefined;
      const size = movie.imageSize(id);
      const object = new AsObject(BitmapDataCtor.get("prototype", vm));
      object.props.set("width", size?.width ?? 0);
      object.props.set("height", size?.height ?? 0);
      object.bitmap = id;
      return object;
    }));
    method(BitmapDataCtor.get("prototype", vm), "dispose", () => undefined);
    const ExternalInterfaceObject = vm.newObject({ available: true });
    ExternalInterfaceObject.props.set("call", fn((m, self, args) => movie.external(str(args[0]), args.slice(1))));
    method(ExternalInterfaceObject, "addCallback", () => true);
    external.props.set("ExternalInterface", ExternalInterfaceObject);
    for (const name of ["BlurFilter", "GlowFilter", "DropShadowFilter", "ColorMatrixFilter", "BevelFilter"]) {
      const ctor = fn(() => undefined, name);
      ctor.constructs = () => new AsObject(ctor.get("prototype", vm));
      flash.props.get("filters").props.set(name, ctor);
    }
  }

  /** Вызов фильма к игре: GET_HUD_COLOUR отвечает таблицей цветов, прочее — опцией `external`. */
  external(name, args) {
    const vm = this.vm;
    if (name === "GET_HUD_COLOUR") {
      // (тип, номер цвета, объект) — игра кладёт r, g, b, a в объект.
      const [, id, target] = args;
      const rgba = this.options.hudColour?.(toNumber(id, vm)) ?? null;
      if (target instanceof AsObject && rgba) {
        target.set("r", rgba[0], vm);
        target.set("g", rgba[1], vm);
        target.set("b", rgba[2], vm);
        target.set("a", rgba[3] ?? 255, vm);
      } else if (!rgba) {
        vm.note(`цвета HUD ${toNumber(id, vm)} нет в таблице`);
      }
      return undefined;
    }
    return this.options.external?.(name, args.map((v) => (v instanceof AsObject ? v : v))) ?? undefined;
  }
}

function rectBytes(bytes, at) {
  const bits = bytes[at] >> 3;
  return Math.ceil((5 + bits * 4) / 8);
}

function normaliseCx(cx) {
  return { mult: [...(cx.mult ?? [1, 1, 1, 1])], add: [...(cx.add ?? [0, 0, 0, 0])] };
}

export function combineCx(outer, inner) {
  const mult = [];
  const add = [];
  for (let i = 0; i < 4; i += 1) {
    mult.push(inner.mult[i] * outer.mult[i]);
    add.push(inner.add[i] * outer.mult[i] + outer.add[i]);
  }
  return { mult, add };
}

export function multiply(outer, inner) {
  return {
    a: outer.a * inner.a + outer.c * inner.b,
    b: outer.b * inner.a + outer.d * inner.b,
    c: outer.a * inner.c + outer.c * inner.d,
    d: outer.b * inner.c + outer.d * inner.d,
    tx: outer.a * inner.tx + outer.c * inner.ty + outer.tx,
    ty: outer.b * inner.tx + outer.d * inner.ty + outer.ty,
  };
}

export function invert(m) {
  const det = m.a * m.d - m.b * m.c;
  if (!det || !Number.isFinite(det)) return null;
  return {
    a: m.d / det,
    b: -m.b / det,
    c: -m.c / det,
    d: m.a / det,
    tx: (m.c * m.ty - m.d * m.tx) / det,
    ty: (m.b * m.tx - m.a * m.ty) / det,
  };
}

function mapBox(m, b) {
  const xs = [];
  const ys = [];
  for (const [x, y] of [[b.xmin, b.ymin], [b.xmax, b.ymin], [b.xmin, b.ymax], [b.xmax, b.ymax]]) {
    xs.push(m.a * x + m.c * y + m.tx);
    ys.push(m.b * x + m.d * y + m.ty);
  }
  return { xmin: Math.min(...xs), ymin: Math.min(...ys), xmax: Math.max(...xs), ymax: Math.max(...ys) };
}

function matrixFromAs(value, vm) {
  if (!(value instanceof AsObject)) return { ...IDENTITY };
  const n = (key, fallback) => {
    const v = toNumber(value.get(key, vm), vm);
    return Number.isFinite(v) ? v : fallback;
  };
  return { a: n("a", 1), b: n("b", 0), c: n("c", 0), d: n("d", 1), tx: n("tx", 0) * 20, ty: n("ty", 0) * 20 };
}

export { Leaf, IDENTITY, FLAT };
