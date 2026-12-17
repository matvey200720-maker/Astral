// Исполнитель байт-кода AVM1 (ActionScript 2) для фильмов Scaleform игры: объекты, прототипы, функции, области видимости.
// Отображение (клипы, кадры) — в `stage.js`; здесь только язык. Ошибки скрипта не роняют фильм: как во Flash, вызов
// неизвестного — undefined, исключение кода — в журнал `vm.notes`.

const utf8 = new TextDecoder();

// ---------- объекты ----------

export class AsObject {
  constructor(proto = null) {
    this.props = new Map();
    this.proto = proto;
    this.accessors = null;
  }

  /** Свойство по цепочке прототипов; `self` — кому отдаётся геттер. */
  lookup(name, vm, self = this) {
    for (let at = this; at; at = at.proto) {
      const own = at.ownGet(name, vm, self);
      if (own !== NOT_FOUND) return own;
    }
    return undefined;
  }

  ownGet(name, vm, self = this) {
    const accessor = this.accessors?.get(name);
    if (accessor) return accessor.get ? vm.invoke(accessor.get, self, []) : undefined;
    if (this.props.has(name)) return this.props.get(name);
    if (name === "__proto__") return this.proto ?? undefined;
    return NOT_FOUND;
  }

  has(name) {
    for (let at = this; at; at = at.proto) if (at.props.has(name) || at.accessors?.has(name)) return true;
    return false;
  }

  get(name, vm) {
    return this.lookup(String(name), vm, this);
  }

  set(name, value, vm) {
    const key = String(name);
    if (key === "__proto__") {
      this.proto = value instanceof AsObject ? value : null;
      return;
    }
    for (let at = this; at; at = at.proto) {
      const accessor = at.accessors?.get(key);
      if (accessor) {
        if (accessor.set) vm.invoke(accessor.set, this, [value]);
        return;
      }
    }
    this.props.set(key, value);
  }

  define(name, value) {
    this.props.set(name, value);
    return this;
  }

  remove(name) {
    return this.props.delete(String(name));
  }

  keys() {
    return [...this.props.keys()];
  }
}

export const NOT_FOUND = Symbol("нет");

export class AsFunction extends AsObject {
  constructor(vm, { native = null, code = null, name = "" } = {}) {
    super(vm.protos.Function);
    this.native = native;
    this.code = code;
    this.name = name;
    const prototype = new AsObject(vm.protos.Object);
    prototype.props.set("constructor", this);
    this.props.set("prototype", prototype);
  }
}

export class AsArray extends AsObject {
  constructor(vm, items = []) {
    super(vm.protos.Array);
    this.items = items;
  }

  ownGet(name, vm, self) {
    if (name === "length") return this.items.length;
    const index = arrayIndex(name);
    if (index !== null) return index < this.items.length ? this.items[index] : undefined;
    return super.ownGet(name, vm, self);
  }

  set(name, value, vm) {
    const key = String(name);
    if (key === "length") {
      this.items.length = Math.max(0, Math.trunc(toNumber(value, vm)) || 0);
      return;
    }
    const index = arrayIndex(key);
    if (index !== null) {
      this.items[index] = value;
      return;
    }
    super.set(key, value, vm);
  }

  remove(name) {
    const index = arrayIndex(String(name));
    if (index !== null && index < this.items.length) {
      this.items[index] = undefined;
      return true;
    }
    return super.remove(name);
  }

  keys() {
    return [...this.items.keys()].map(String).concat(super.keys());
  }
}

function arrayIndex(name) {
  if (typeof name === "number") return Number.isInteger(name) && name >= 0 ? name : null;
  return /^(0|[1-9]\d*)$/.test(name) ? Number(name) : null;
}

// Обёртка строки, числа или логического для вызова методов.
class AsBox extends AsObject {
  constructor(proto, value) {
    super(proto);
    this.value = value;
  }

  ownGet(name, vm, self) {
    if (name === "length" && typeof this.value === "string") return this.value.length;
    return super.ownGet(name, vm, self);
  }
}

// `super` внутри метода: свойства — с прототипа выше, `this` — прежний.
class AsSuper extends AsObject {
  constructor(self, proto, ctor) {
    super(proto);
    this.self = self;
    this.ctor = ctor;
  }
}

// ---------- преобразования ----------

export function toNumber(value, vm) {
  switch (typeof value) {
    case "number":
      return value;
    case "boolean":
      return value ? 1 : 0;
    case "string": {
      const text = value.trim();
      if (text === "") return NaN;
      if (/^0x[0-9a-f]+$/i.test(text)) return parseInt(text, 16);
      return Number(text);
    }
    case "undefined":
      return NaN;
    default:
      if (value === null) return NaN;
      if (value instanceof AsObject) return toNumber(toPrimitive(value, vm), vm);
      return NaN;
  }
}

export function numberText(n) {
  if (Number.isNaN(n)) return "NaN";
  if (n === Infinity) return "Infinity";
  if (n === -Infinity) return "-Infinity";
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toPrecision(15)));
}

export function toText(value, vm) {
  switch (typeof value) {
    case "string":
      return value;
    case "number":
      return numberText(value);
    case "boolean":
      return value ? "true" : "false";
    case "undefined":
      return "undefined";
    default:
      if (value === null) return "null";
      if (value instanceof AsObject) {
        const primitive = toPrimitive(value, vm, "string");
        return primitive instanceof AsObject ? "[object Object]" : toText(primitive, vm);
      }
      return String(value);
  }
}

export function toBool(value) {
  switch (typeof value) {
    case "boolean":
      return value;
    case "number":
      return !Number.isNaN(value) && value !== 0;
    case "string":
      return value.length > 0;
    case "undefined":
      return false;
    default:
      return value !== null;
  }
}

function toPrimitive(value, vm, hint = "number") {
  if (!(value instanceof AsObject)) return value;
  if (value instanceof AsBox) return value.value;
  if (vm.isClip?.(value)) return vm.clipPath(value);
  const order = hint === "string" ? ["toString", "valueOf"] : ["valueOf", "toString"];
  for (const name of order) {
    const fn = value.get(name, vm);
    if (fn instanceof AsFunction) {
      const out = vm.invoke(fn, value, []);
      if (!(out instanceof AsObject)) return out;
    }
  }
  return value instanceof AsFunction ? "[type Function]" : "[object Object]";
}

function looseEquals(a, b, vm) {
  if (a instanceof AsObject && b instanceof AsObject) return a === b;
  if ((a === undefined || a === null) && (b === undefined || b === null)) return true;
  if (a === undefined || a === null || b === undefined || b === null) return false;
  if (typeof a === typeof b && !(a instanceof AsObject)) return a === b;
  if (typeof a === "boolean") return looseEquals(a ? 1 : 0, b, vm);
  if (typeof b === "boolean") return looseEquals(a, b ? 1 : 0, vm);
  if (a instanceof AsObject) return looseEquals(toPrimitive(a, vm), b, vm);
  if (b instanceof AsObject) return looseEquals(a, toPrimitive(b, vm), vm);
  return toNumber(a, vm) === toNumber(b, vm);
}

function less(a, b, vm) {
  const pa = toPrimitive(a, vm);
  const pb = toPrimitive(b, vm);
  if (typeof pa === "string" && typeof pb === "string") return pa < pb;
  const na = toNumber(pa, vm);
  const nb = toNumber(pb, vm);
  if (Number.isNaN(na) || Number.isNaN(nb)) return undefined;
  return na < nb;
}

const int32 = (value, vm) => toNumber(value, vm) | 0;

// ---------- разбор действий ----------

const decodeCache = new WeakMap();

function cString(bytes, at, limit) {
  let stop = at;
  while (stop < limit && bytes[stop] !== 0) stop += 1;
  return [utf8.decode(bytes.subarray(at, stop)), stop + 1];
}

function swfDouble(view, at) {
  const swap = new DataView(new ArrayBuffer(8));
  swap.setUint32(4, view.getUint32(at, true), true);
  swap.setUint32(0, view.getUint32(at + 4, true), true);
  return swap.getFloat64(0, true);
}

function decodeFunction(bytes, view, at, end, v2) {
  let name;
  [name, at] = cString(bytes, at, end);
  const count = view.getUint16(at, true);
  at += 2;
  const fn = { name, params: [], v2, registerCount: 0, flags: 0 };
  if (v2) {
    fn.registerCount = bytes[at];
    fn.flags = bytes[at + 1] | (bytes[at + 2] << 8);
    at += 3;
    for (let i = 0; i < count; i += 1) {
      const register = bytes[at];
      let param;
      [param, at] = cString(bytes, at + 1, end);
      fn.params.push({ register, name: param });
    }
  } else {
    for (let i = 0; i < count; i += 1) {
      let param;
      [param, at] = cString(bytes, at, end);
      fn.params.push({ register: 0, name: param });
    }
  }
  fn.size = view.getUint16(at, true);
  return fn;
}

/** Одно действие по смещению: `{ code, next, ... }`. */
export function decodeAction(bytes, pc) {
  let cache = decodeCache.get(bytes);
  if (!cache) decodeCache.set(bytes, (cache = new Map()));
  const known = cache.get(pc);
  if (known) return known;
  const code = bytes[pc];
  let action;
  if (code < 0x80) {
    action = { code, next: pc + 1 };
  } else {
    const length = bytes[pc + 1] | (bytes[pc + 2] << 8);
    const at = pc + 3;
    const end = at + length;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    action = { code, next: end };
    switch (code) {
      case 0x96: {
        const values = [];
        for (let p = at; p < end; ) {
          const type = bytes[p++];
          switch (type) {
            case 0: {
              let text;
              [text, p] = cString(bytes, p, end);
              values.push({ k: "v", v: text });
              break;
            }
            case 1:
              values.push({ k: "v", v: view.getFloat32(p, true) });
              p += 4;
              break;
            case 2:
              values.push({ k: "v", v: null });
              break;
            case 3:
              values.push({ k: "v", v: undefined });
              break;
            case 4:
              values.push({ k: "r", v: bytes[p++] });
              break;
            case 5:
              values.push({ k: "v", v: bytes[p++] !== 0 });
              break;
            case 6:
              values.push({ k: "v", v: swfDouble(view, p) });
              p += 8;
              break;
            case 7:
              values.push({ k: "v", v: view.getInt32(p, true) });
              p += 4;
              break;
            case 8:
              values.push({ k: "c", v: bytes[p++] });
              break;
            case 9:
              values.push({ k: "c", v: view.getUint16(p, true) });
              p += 2;
              break;
            default:
              throw new Error(`AVM1: вид значения ${type}`);
          }
        }
        action.values = values;
        break;
      }
      case 0x88: {
        const count = view.getUint16(at, true);
        const pool = [];
        let p = at + 2;
        for (let i = 0; i < count; i += 1) {
          let text;
          [text, p] = cString(bytes, p, end);
          pool.push(text);
        }
        action.pool = pool;
        break;
      }
      case 0x9b:
      case 0x8e:
        action.fn = decodeFunction(bytes, view, at, end, code === 0x8e);
        action.fn.start = end;
        action.fn.end = end + action.fn.size;
        action.next = action.fn.end;
        break;
      case 0x99:
      case 0x9d:
        action.offset = view.getInt16(at, true);
        break;
      case 0x87:
        action.register = bytes[at];
        break;
      case 0x81:
        action.frame = view.getUint16(at, true);
        break;
      case 0x8b:
      case 0x8c:
        action.text = cString(bytes, at, end)[0];
        break;
      case 0x9f:
        action.play = (bytes[at] & 1) !== 0;
        action.bias = bytes[at] & 2 ? view.getUint16(at + 1, true) : 0;
        break;
      case 0x94:
        action.size = view.getUint16(at, true);
        action.next = end + action.size;
        action.body = end;
        break;
      case 0x8f: {
        const flags = bytes[at];
        const trySize = view.getUint16(at + 1, true);
        const catchSize = view.getUint16(at + 3, true);
        const finallySize = view.getUint16(at + 5, true);
        let p = at + 7;
        let catchName = null;
        let catchRegister = null;
        if (flags & 4) catchRegister = bytes[p++];
        else [catchName, p] = cString(bytes, p, end);
        action.tryBlock = { start: end, end: end + trySize };
        action.catchBlock = flags & 1 ? { start: end + trySize, end: end + trySize + catchSize } : null;
        action.finallyBlock = flags & 2 ? { start: end + trySize + catchSize, end: end + trySize + catchSize + finallySize } : null;
        action.catchName = catchName;
        action.catchRegister = catchRegister;
        action.next = end + trySize + catchSize + finallySize;
        break;
      }
      default:
        break;
    }
  }
  cache.set(pc, action);
  return action;
}

// ---------- исполнение ----------

class Returned {
  constructor(value) {
    this.value = value;
  }
}

class Thrown {
  constructor(value) {
    this.value = value;
  }
}

const STEP_LIMIT = 2_000_000;
const CALL_DEPTH = 256;

/**
 * Машина: глобальные объекты и запуск кода. `host` — мост к сцене: `isClip`, `clipPath`, `resolveTarget(ctx, path)`,
 * `rootClip()`, `getProperty(clip, index)`, `setProperty(clip, index, value)`, `gotoFrame(clip, frame, play)`, `play(clip)`,
 * `stop(clip)`, `nextFrame/prevFrame(clip)`, `externalCall(name, args)`, `now()`.
 */
export class Avm1 {
  constructor(host = {}) {
    this.host = host;
    this.notes = new Set();
    this.steps = 0;
    this.depth = 0;
    this.protos = {};
    this.protos.Object = new AsObject(null);
    this.protos.Function = new AsObject(this.protos.Object);
    this.protos.Array = new AsObject(this.protos.Object);
    this.global = new AsObject(this.protos.Object);
    this.isClip = host.isClip ?? (() => false);
    this.clipPath = host.clipPath ?? (() => "");
  }

  note(text) {
    if (this.notes.size < 200) this.notes.add(text);
  }

  native(fn, name = "") {
    return new AsFunction(this, { native: fn, name });
  }

  newObject(entries = {}) {
    const object = new AsObject(this.protos.Object);
    for (const [key, value] of Object.entries(entries)) object.props.set(key, value);
    return object;
  }

  newArray(items = []) {
    return new AsArray(this, items);
  }

  box(value) {
    if (value instanceof AsObject) return value;
    if (typeof value === "string") return new AsBox(this.protos.String, value);
    if (typeof value === "number") return new AsBox(this.protos.Number, value);
    if (typeof value === "boolean") return new AsBox(this.protos.Boolean, value);
    return null;
  }

  getMember(object, name) {
    if (object === undefined || object === null) return undefined;
    const target = object instanceof AsObject ? object : this.box(object);
    if (!target) return undefined;
    if (target instanceof AsSuper) return target.lookup(String(name), this, target.self);
    return target.get(typeof name === "number" ? numberText(name) : toText(name, this), this);
  }

  setMember(object, name, value) {
    if (!(object instanceof AsObject)) return;
    const key = typeof name === "number" ? numberText(name) : toText(name, this);
    (object instanceof AsSuper ? object.self : object).set(key, value, this);
  }

  /** Вызов функции AS: нативной или из байт-кода. */
  invoke(fn, self, args, viaSuper = null) {
    if (!(fn instanceof AsFunction)) return undefined;
    if (fn.native) return fn.native(this, self, args, fn);
    if (!fn.code) return undefined;
    if (this.depth >= CALL_DEPTH) {
      this.note("слишком глубокая рекурсия скрипта");
      return undefined;
    }
    const { def, bytes, scope, pool, target } = fn.code;
    const activation = new AsObject(null);
    const regs = new Array(def.v2 ? Math.max(def.registerCount, 1) : 4).fill(undefined);
    const argsArray = this.newArray([...args]);
    argsArray.props.set("callee", fn);
    const homeProto = viaSuper ? viaSuper.proto : self instanceof AsObject ? self.proto : null;
    const superProto = homeProto?.proto ?? null;
    const superCtor = homeProto ? homeProto.lookup("__constructor__", this) : undefined;
    const superObject = self instanceof AsObject ? new AsSuper(self, superProto, superCtor) : undefined;
    const ctx = {
      scope: [...scope, activation],
      target,
      self,
      regs,
      pool,
      version: 8,
    };
    if (def.v2) {
      let r = 1;
      const f = def.flags;
      const preload = [
        [0x01, 0x02, "this", () => self],
        [0x04, 0x08, "arguments", () => argsArray],
        [0x10, 0x20, "super", () => superObject],
      ];
      for (const [loadBit, suppressBit, name, value] of preload) {
        if (f & loadBit) regs[r++] = value();
        else if (!(f & suppressBit)) activation.props.set(name, value());
      }
      if (f & 0x40) regs[r++] = this.host.rootClip?.(target);
      if (f & 0x80) regs[r++] = this.host.parentOf?.(target);
      if (f & 0x100) regs[r++] = this.global;
      def.params.forEach((param, i) => {
        if (param.register) regs[param.register] = args[i];
        else activation.props.set(param.name, args[i]);
      });
    } else {
      activation.props.set("this", self);
      activation.props.set("arguments", argsArray);
      activation.props.set("super", superObject);
      def.params.forEach((param, i) => activation.props.set(param.name, args[i]));
    }
    this.depth += 1;
    try {
      const out = this.execute(bytes, def.start, def.end, ctx);
      if (out instanceof Thrown) throw out;
      return out instanceof Returned ? out.value : undefined;
    } finally {
      this.depth -= 1;
    }
  }

  /** Код кадра или DoInitAction: область — клип и глобальная. */
  runTimelineCode(bytes, start, end, target) {
    const ctx = { scope: [target], target, self: target, regs: [undefined, undefined, undefined, undefined], pool: [], version: 8 };
    this.steps = 0;
    try {
      const out = this.execute(bytes, start, end, ctx);
      if (out instanceof Thrown) this.note(`исключение скрипта: ${toText(out.value, this)}`);
    } catch (error) {
      if (error instanceof Thrown) this.note(`исключение скрипта: ${toText(error.value, this)}`);
      else this.note(`скрипт остановлен: ${error.message}`);
    }
  }

  /** Вызов метода из «игры»: снаружи, ошибки в журнал. */
  callOutside(fn, self, args) {
    this.steps = 0;
    try {
      return this.invoke(fn, self, args);
    } catch (error) {
      if (error instanceof Thrown) this.note(`исключение скрипта: ${toText(error.value, this)}`);
      else this.note(`скрипт остановлен: ${error.message}`);
      return undefined;
    }
  }

  // ---------- переменные ----------

  lookupVariable(ctx, name) {
    if (name.includes(":") || name.includes("/") || (name.includes(".") && !/^\d/.test(name))) {
      const { owner, key } = this.splitPath(ctx, name);
      return owner === undefined ? undefined : key === null ? owner : this.getMember(owner, key);
    }
    switch (name) {
      case "this":
        break;
      case "_global":
        return this.global;
      case "_root":
      case "_level0":
        return this.host.rootClip?.(ctx.target);
      case "_parent":
        return this.host.parentOf?.(ctx.target);
      default:
        break;
    }
    for (let i = ctx.scope.length - 1; i >= 0; i -= 1) {
      const holder = ctx.scope[i];
      if (holder instanceof AsObject && holder.has(name)) return holder.get(name, this);
      if (holder instanceof AsObject && this.isClip(holder) && this.host.childByName?.(holder, name)) return holder.get(name, this);
    }
    if (name === "this") return ctx.self;
    if (this.global.has(name)) return this.global.get(name, this);
    return undefined;
  }

  splitPath(ctx, path) {
    let key = null;
    let objectPath = path;
    const colon = path.lastIndexOf(":");
    if (colon >= 0) {
      key = path.slice(colon + 1);
      objectPath = path.slice(0, colon);
    } else if (!path.includes("/")) {
      const dot = path.lastIndexOf(".");
      key = path.slice(dot + 1);
      objectPath = path.slice(0, dot);
    }
    const owner = this.resolvePath(ctx, objectPath);
    return { owner, key };
  }

  resolvePath(ctx, path) {
    if (path === "" || path === undefined) return ctx.target;
    let at;
    let parts;
    if (path.startsWith("/")) {
      at = this.host.rootClip?.(ctx.target);
      parts = path.slice(1).split("/");
    } else {
      parts = path.split(/[./]/);
      const head = parts.shift();
      if (head === "..") at = this.host.parentOf?.(ctx.target);
      else at = this.lookupVariable(ctx, head);
    }
    for (const part of parts) {
      if (part === "" || at === undefined || at === null) continue;
      at = part === ".." ? this.host.parentOf?.(at) : this.getMember(at, part);
    }
    return at;
  }

  setVariable(ctx, name, value) {
    if (name.includes(":") || name.includes("/") || name.includes(".")) {
      const { owner, key } = this.splitPath(ctx, name);
      if (owner instanceof AsObject && key !== null) this.setMember(owner, key, value);
      return;
    }
    for (let i = ctx.scope.length - 1; i >= 0; i -= 1) {
      const holder = ctx.scope[i];
      if (holder instanceof AsObject && holder.has(name)) {
        holder.set(name, value, this);
        return;
      }
    }
    const base = ctx.scope[0];
    if (base instanceof AsObject) base.set(name, value, this);
  }

  defineLocal(ctx, name, value) {
    const top = ctx.scope[ctx.scope.length - 1];
    if (top instanceof AsObject) top.props.set(name, value);
  }

  // ---------- конструкторы ----------

  construct(ctor, args) {
    if (!(ctor instanceof AsFunction)) return undefined;
    if (ctor.native && ctor.constructs) return ctor.constructs(this, args);
    const prototype = ctor.get("prototype", this);
    const object = new AsObject(prototype instanceof AsObject ? prototype : this.protos.Object);
    object.props.set("__constructor__", ctor);
    const out = this.invoke(ctor, object, args);
    return out instanceof AsObject ? out : object;
  }

  instanceOf(object, ctor) {
    if (!(object instanceof AsObject) || !(ctor instanceof AsFunction)) return false;
    const prototype = ctor.get("prototype", this);
    for (let at = object.proto; at; at = at.proto) {
      if (at === prototype) return true;
      const interfaces = at.props.get("__interfaces__");
      if (interfaces instanceof AsArray && interfaces.items.includes(ctor)) return true;
    }
    return false;
  }

  makeFunction(def, bytes, ctx) {
    return new AsFunction(this, {
      name: def.name,
      code: { def, bytes, scope: ctx.scope, pool: ctx.pool, target: ctx.target },
    });
  }

  // ---------- основной цикл ----------

  execute(bytes, start, end, ctx) {
    const stack = [];
    const pop = () => (stack.length ? stack.pop() : undefined);
    const popNumber = () => toNumber(pop(), this);
    const host = this.host;
    let pc = start;
    while (pc < end) {
      this.steps += 1;
      if (this.steps > STEP_LIMIT) throw new Error("скрипт не закончился (бесконечный цикл?)");
      const action = decodeAction(bytes, pc);
      pc = action.next;
      switch (action.code) {
        case 0x00:
          return undefined;
        case 0x04:
          host.nextFrame?.(ctx.target);
          break;
        case 0x05:
          host.prevFrame?.(ctx.target);
          break;
        case 0x06:
          host.play?.(ctx.target);
          break;
        case 0x07:
          host.stop?.(ctx.target);
          break;
        case 0x08:
        case 0x09:
          break;
        case 0x0a: {
          const b = popNumber();
          stack.push(popNumber() + b);
          break;
        }
        case 0x0b: {
          const b = popNumber();
          stack.push(popNumber() - b);
          break;
        }
        case 0x0c: {
          const b = popNumber();
          stack.push(popNumber() * b);
          break;
        }
        case 0x0d: {
          const b = popNumber();
          stack.push(popNumber() / b);
          break;
        }
        case 0x0e: {
          const b = popNumber();
          stack.push(popNumber() === b);
          break;
        }
        case 0x0f: {
          const b = popNumber();
          stack.push(popNumber() < b);
          break;
        }
        case 0x10: {
          const b = toBool(pop());
          stack.push(toBool(pop()) && b);
          break;
        }
        case 0x11: {
          const b = toBool(pop());
          stack.push(toBool(pop()) || b);
          break;
        }
        case 0x12:
          stack.push(!toBool(pop()));
          break;
        case 0x13: {
          const b = toText(pop(), this);
          stack.push(toText(pop(), this) === b);
          break;
        }
        case 0x14:
        case 0x31:
          stack.push(toText(pop(), this).length);
          break;
        case 0x15:
        case 0x35: {
          const count = popNumber();
          const index = popNumber();
          const text = toText(pop(), this);
          stack.push(text.substr(Math.max(0, index - 1), count < 0 ? undefined : count));
          break;
        }
        case 0x17:
          pop();
          break;
        case 0x18: {
          const n = popNumber();
          stack.push(Number.isNaN(n) ? 0 : Math.trunc(n));
          break;
        }
        case 0x1c:
          stack.push(this.lookupVariable(ctx, toText(pop(), this)));
          break;
        case 0x1d: {
          const value = pop();
          this.setVariable(ctx, toText(pop(), this), value);
          break;
        }
        case 0x20: {
          const target = pop();
          ctx.target = target instanceof AsObject ? target : this.resolvePath(ctx, toText(target, this)) ?? ctx.scope[0];
          break;
        }
        case 0x21: {
          const b = toText(pop(), this);
          stack.push(toText(pop(), this) + b);
          break;
        }
        case 0x22: {
          const index = popNumber();
          const target = this.resolvePath(ctx, toText(pop(), this));
          stack.push(host.getProperty?.(target, index));
          break;
        }
        case 0x23: {
          const value = pop();
          const index = popNumber();
          const target = this.resolvePath(ctx, toText(pop(), this));
          host.setProperty?.(target, index, value);
          break;
        }
        case 0x24: {
          const depth = popNumber();
          const name = toText(pop(), this);
          const source = this.resolvePath(ctx, toText(pop(), this));
          host.duplicate?.(source, name, depth);
          break;
        }
        case 0x25: {
          const target = pop();
          host.removeClip?.(target instanceof AsObject ? target : this.resolvePath(ctx, toText(target, this)));
          break;
        }
        case 0x26:
          pop();
          break;
        case 0x27: {
          pop();
          if (toBool(pop())) {
            pop();
            pop();
            pop();
            pop();
          }
          pop();
          break;
        }
        case 0x28:
          break;
        case 0x29: {
          const b = toText(pop(), this);
          stack.push(toText(pop(), this) < b);
          break;
        }
        case 0x2a:
          return new Thrown(pop());
        case 0x2b: {
          const object = pop();
          const ctor = pop();
          /* `castThrough` — исключения дисплей-листа (текстовое поле как MovieClip у твина, `stage.js: hostOn`). */
          stack.push(this.instanceOf(object, ctor) || this.castThrough?.(object, ctor) ? object : null);
          break;
        }
        case 0x2c: {
          const ctor = pop();
          const count = popNumber();
          const list = [];
          for (let i = 0; i < count; i += 1) list.push(pop());
          const prototype = ctor instanceof AsObject ? ctor.get("prototype", this) : null;
          if (prototype instanceof AsObject) prototype.props.set("__interfaces__", this.newArray(list));
          break;
        }
        case 0x30:
          stack.push(Math.floor(Math.random() * Math.max(0, popNumber())));
          break;
        case 0x32:
        case 0x36:
          stack.push(toText(pop(), this).charCodeAt(0) || 0);
          break;
        case 0x33:
        case 0x37:
          stack.push(String.fromCharCode(popNumber()));
          break;
        case 0x34:
          stack.push(Math.round(host.now?.() ?? 0));
          break;
        case 0x3a: {
          const name = pop();
          const object = pop();
          stack.push(object instanceof AsObject ? object.remove(toText(name, this)) : false);
          break;
        }
        case 0x3b: {
          const name = toText(pop(), this);
          let removed = false;
          for (let i = ctx.scope.length - 1; i >= 0 && !removed; i -= 1) {
            const holder = ctx.scope[i];
            if (holder instanceof AsObject && holder.props.has(name)) removed = holder.remove(name);
          }
          stack.push(removed);
          break;
        }
        case 0x3c: {
          const value = pop();
          this.defineLocal(ctx, toText(pop(), this), value);
          break;
        }
        case 0x41:
          this.defineLocal(ctx, toText(pop(), this), undefined);
          break;
        case 0x3d: {
          const name = toText(pop(), this);
          const count = popNumber();
          const args = [];
          for (let i = 0; i < count; i += 1) args.push(pop());
          const fn = this.lookupVariable(ctx, name);
          if (!(fn instanceof AsFunction)) this.note(`нет функции ${name}`);
          const out = this.invoke(fn, undefined, args);
          stack.push(out);
          break;
        }
        case 0x3e:
          return new Returned(pop());
        case 0x3f: {
          const b = popNumber();
          stack.push(popNumber() % b);
          break;
        }
        case 0x40: {
          const name = toText(pop(), this);
          const count = popNumber();
          const args = [];
          for (let i = 0; i < count; i += 1) args.push(pop());
          const ctor = this.lookupVariable(ctx, name);
          if (!(ctor instanceof AsFunction)) this.note(`нет класса ${name}`);
          stack.push(this.construct(ctor, args));
          break;
        }
        case 0x42: {
          const count = popNumber();
          const items = [];
          for (let i = 0; i < count; i += 1) items.push(pop());
          stack.push(this.newArray(items));
          break;
        }
        case 0x43: {
          const count = popNumber();
          const object = this.newObject();
          for (let i = 0; i < count; i += 1) {
            const value = pop();
            object.set(toText(pop(), this), value, this);
          }
          stack.push(object);
          break;
        }
        case 0x44:
          stack.push(this.typeOf(pop()));
          break;
        case 0x45: {
          const value = pop();
          stack.push(this.isClip(value) ? this.clipPath(value) : undefined);
          break;
        }
        case 0x46: {
          const value = this.lookupVariable(ctx, toText(pop(), this));
          stack.push(undefined);
          if (value instanceof AsObject) for (const key of this.enumerate(value)) stack.push(key);
          break;
        }
        case 0x55: {
          const value = pop();
          stack.push(undefined);
          if (value instanceof AsObject) for (const key of this.enumerate(value)) stack.push(key);
          break;
        }
        case 0x47: {
          const b = toPrimitive(pop(), this);
          const a = toPrimitive(stack.length ? stack.pop() : undefined, this);
          if (typeof a === "string" || typeof b === "string") stack.push(toText(a, this) + toText(b, this));
          else stack.push(toNumber(a, this) + toNumber(b, this));
          break;
        }
        case 0x48: {
          const b = pop();
          const out = less(pop(), b, this);
          stack.push(out === undefined ? undefined : out);
          break;
        }
        case 0x67: {
          const b = pop();
          const out = less(b, pop(), this);
          stack.push(out === undefined ? undefined : out);
          break;
        }
        case 0x49: {
          const b = pop();
          stack.push(looseEquals(pop(), b, this));
          break;
        }
        case 0x66: {
          const b = pop();
          const a = pop();
          stack.push(a === b || (typeof a === "number" && typeof b === "number" && a === b));
          break;
        }
        case 0x4a:
          stack.push(popNumber());
          break;
        case 0x4b:
          stack.push(toText(pop(), this));
          break;
        case 0x4c: {
          const value = stack.length ? stack[stack.length - 1] : undefined;
          stack.push(value);
          break;
        }
        case 0x4d: {
          const b = pop();
          const a = pop();
          stack.push(b, a);
          break;
        }
        case 0x4e: {
          const name = pop();
          stack.push(this.getMember(pop(), name));
          break;
        }
        case 0x4f: {
          const value = pop();
          const name = pop();
          this.setMember(pop(), name, value);
          break;
        }
        case 0x50:
          stack.push(popNumber() + 1);
          break;
        case 0x51:
          stack.push(popNumber() - 1);
          break;
        case 0x52: {
          const name = pop();
          const object = pop();
          const count = popNumber();
          const args = [];
          for (let i = 0; i < count; i += 1) args.push(pop());
          stack.push(this.callMethod(object, name, args));
          break;
        }
        case 0x53: {
          const name = pop();
          const object = pop();
          const count = popNumber();
          const args = [];
          for (let i = 0; i < count; i += 1) args.push(pop());
          const ctor = name === undefined || name === "" ? object : this.getMember(object, name);
          stack.push(this.construct(ctor, args));
          break;
        }
        case 0x54: {
          const ctor = pop();
          stack.push(this.instanceOf(pop(), ctor));
          break;
        }
        case 0x60: {
          const b = int32(pop(), this);
          stack.push(int32(pop(), this) & b);
          break;
        }
        case 0x61: {
          const b = int32(pop(), this);
          stack.push(int32(pop(), this) | b);
          break;
        }
        case 0x62: {
          const b = int32(pop(), this);
          stack.push(int32(pop(), this) ^ b);
          break;
        }
        case 0x63: {
          const b = int32(pop(), this) & 31;
          stack.push(int32(pop(), this) << b);
          break;
        }
        case 0x64: {
          const b = int32(pop(), this) & 31;
          stack.push(int32(pop(), this) >> b);
          break;
        }
        case 0x65: {
          const b = int32(pop(), this) & 31;
          stack.push(int32(pop(), this) >>> b);
          break;
        }
        case 0x68: {
          const b = toText(pop(), this);
          stack.push(toText(pop(), this) > b);
          break;
        }
        case 0x69: {
          const parent = pop();
          const child = pop();
          if (child instanceof AsFunction && parent instanceof AsFunction) {
            const prototype = new AsObject(parent.get("prototype", this) ?? this.protos.Object);
            prototype.props.set("__constructor__", parent);
            prototype.props.set("constructor", child);
            child.props.set("prototype", prototype);
          }
          break;
        }
        case 0x81:
          host.gotoFrame?.(ctx.target, action.frame, false);
          break;
        case 0x83:
        case 0x9a:
          if (action.code === 0x9a) {
            pop();
            pop();
          }
          break;
        case 0x87:
          ctx.regs[action.register] = stack.length ? stack[stack.length - 1] : undefined;
          break;
        case 0x88:
          ctx.pool = action.pool;
          break;
        case 0x8a:
        case 0x8d:
          if (action.code === 0x8d) pop();
          break;
        case 0x8b:
          ctx.target = action.text ? this.resolvePath(ctx, action.text) ?? ctx.scope[0] : ctx.scope[0];
          break;
        case 0x8c:
          host.gotoFrame?.(ctx.target, action.text, false);
          break;
        case 0x9f: {
          let frame = pop();
          let target = ctx.target;
          if (typeof frame === "string" && frame.includes(":")) {
            const at = frame.lastIndexOf(":");
            target = this.resolvePath(ctx, frame.slice(0, at));
            frame = frame.slice(at + 1);
          }
          if (typeof frame === "number") frame = frame + action.bias;
          host.gotoFrame?.(target, typeof frame === "string" && !/^\d+$/.test(frame) ? frame : toNumber(frame, this), action.play);
          break;
        }
        case 0x94: {
          const object = pop();
          const inner = { ...ctx, scope: object instanceof AsObject ? [...ctx.scope, object] : ctx.scope };
          const out = this.execute(bytes, action.body, action.body + action.size, inner);
          ctx.target = inner.target;
          if (out !== undefined) return out;
          break;
        }
        case 0x96:
          for (const item of action.values) {
            if (item.k === "v") stack.push(item.v);
            else if (item.k === "r") stack.push(ctx.regs[item.v]);
            else stack.push(ctx.pool[item.v]);
          }
          break;
        case 0x99:
          pc += action.offset;
          break;
        case 0x9d:
          if (toBool(pop())) pc += action.offset;
          break;
        case 0x9b:
        case 0x8e: {
          const fn = this.makeFunction(action.fn, bytes, ctx);
          if (action.fn.name) this.defineOrSet(ctx, action.fn.name, fn);
          else stack.push(fn);
          break;
        }
        case 0x8f: {
          let out = this.execute(bytes, action.tryBlock.start, action.tryBlock.end, ctx);
          if (out instanceof Thrown && action.catchBlock) {
            if (action.catchRegister !== null) ctx.regs[action.catchRegister] = out.value;
            else this.defineLocal(ctx, action.catchName, out.value);
            out = this.execute(bytes, action.catchBlock.start, action.catchBlock.end, ctx);
          }
          if (action.finallyBlock) {
            const fin = this.execute(bytes, action.finallyBlock.start, action.finallyBlock.end, ctx);
            if (fin !== undefined) out = fin;
          }
          if (out !== undefined) return out;
          break;
        }
        case 0x9e:
          pop();
          break;
        default:
          this.note(`действие AVM1 0x${action.code.toString(16)} не исполняется`);
          break;
      }
    }
    return undefined;
  }

  defineOrSet(ctx, name, value) {
    const top = ctx.scope[ctx.scope.length - 1];
    if (top instanceof AsObject) top.set(name, value, this);
  }

  callMethod(object, name, args) {
    if (name === undefined || name === null || name === "") {
      if (object instanceof AsSuper) return this.invoke(object.ctor, object.self, args, new AsSuper(object.self, object.proto?.proto ?? null, undefined));
      return this.invoke(object, undefined, args);
    }
    const key = toText(name, this);
    if (object instanceof AsSuper) {
      const fn = object.lookup(key, this, object.self);
      const holder = findHolder(object.proto, key);
      return this.invoke(fn, object.self, args, holder ? { proto: holder } : null);
    }
    const self = object instanceof AsObject ? object : this.box(object);
    const fn = self ? self.get(key, this) : undefined;
    if (!(fn instanceof AsFunction)) {
      if (object !== undefined && object !== null) this.note(`нет метода ${key}`);
      return undefined;
    }
    const holder = self instanceof AsObject && !self.props.has(key) ? findHolder(self.proto, key) : null;
    return this.invoke(fn, object instanceof AsObject ? object : self, args, holder ? { proto: holder } : null);
  }

  typeOf(value) {
    if (value === null) return "null";
    if (value instanceof AsFunction) return "function";
    if (this.isClip(value)) return "movieclip";
    if (value instanceof AsObject) return this.host.typeOf?.(value) ?? "object";
    return typeof value;
  }

  enumerate(object) {
    const keys = [];
    const seen = new Set();
    for (let at = object; at; at = at.proto) {
      for (const key of at.keys()) {
        if (seen.has(key) || at.hidden?.has(key)) continue;
        seen.add(key);
        keys.push(key);
      }
    }
    if (this.isClip(object)) for (const name of this.host.childNames?.(object) ?? []) if (!seen.has(name)) keys.push(name);
    return keys;
  }
}

function findHolder(proto, key) {
  for (let at = proto; at; at = at.proto) if (at.props.has(key) || at.accessors?.has(key)) return at;
  return null;
}

/** Список действий текстом (для разбора и документа). */
export function disassemble(bytes, start, end, depth = 0, outerPool = []) {
  const lines = [];
  const pad = "  ".repeat(depth);
  let pool = outerPool;
  for (let pc = start; pc < end; ) {
    const action = decodeAction(bytes, pc);
    let text = `0x${action.code.toString(16)}`;
    if (action.values) {
      text = `push ${action.values.map((v) => (v.k === "c" ? JSON.stringify(pool[v.v]) : v.k === "r" ? `r${v.v}` : JSON.stringify(v.v))).join(", ")}`;
    } else if (action.pool) {
      pool = action.pool;
      text = `pool[${pool.length}]`;
    } else if (action.fn) {
      text = `function ${action.fn.name}(${action.fn.params.map((p) => (p.register ? `r${p.register}:` : "") + p.name).join(", ")}) flags=${action.fn.flags.toString(16)}`;
      lines.push(`${pad}${pc}: ${text}`);
      lines.push(...disassemble(bytes, action.fn.start, action.fn.end, depth + 1, pool));
      pc = action.next;
      continue;
    } else if (action.offset !== undefined) {
      text = `${action.code === 0x99 ? "jump" : "if"} → ${action.next + action.offset}`;
    } else if (action.register !== undefined) {
      text = `store r${action.register}`;
    } else {
      text = OP_NAMES[action.code] ?? text;
    }
    lines.push(`${pad}${pc}: ${text}`);
    pc = action.next;
  }
  return lines;
}

const OP_NAMES = {
  0x00: "end", 0x06: "play", 0x07: "stop", 0x0a: "add", 0x0b: "sub", 0x0c: "mul", 0x0d: "div", 0x12: "not", 0x17: "pop",
  0x1c: "getVariable", 0x1d: "setVariable", 0x20: "setTarget2", 0x22: "getProperty", 0x23: "setProperty", 0x3c: "defineLocal",
  0x3d: "callFunction", 0x3e: "return", 0x40: "newObject", 0x41: "defineLocal2", 0x42: "initArray", 0x43: "initObject",
  0x44: "typeof", 0x47: "add2", 0x48: "less2", 0x49: "equals2", 0x4c: "dup", 0x4d: "swap", 0x4e: "getMember", 0x4f: "setMember",
  0x50: "inc", 0x51: "dec", 0x52: "callMethod", 0x53: "newMethod", 0x54: "instanceOf", 0x55: "enumerate2", 0x66: "strictEquals",
  0x67: "greater", 0x69: "extends", 0x81: "gotoFrame", 0x8c: "gotoLabel", 0x9f: "gotoFrame2", 0x94: "with", 0x8f: "try",
};
