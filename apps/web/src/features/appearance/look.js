import { useSyncExternalStore } from "react";

// Внешний вид (ТЗ владельца 17.10.2026): выбор лежит в localStorage окна и в атрибутах <html>, листы look.css
// читают их сами. Тема одна, тёмная (светлая убрана 24.09.2026), поэтому выбираются акцент, фон и скругления.

const attempt = (f, otherwise) => {
  try {
    return f();
  } catch {
    return otherwise;
  }
};
const listeners = new Set();
const freeze = Object.freeze;

// rgb акцента — те же байты, что в hex; листы стилей берут отсюда «r, g, b» для прозрачных оттенков
export const LOOK_ACCENTS = freeze(
  [
    ["white", "#f4f4f5", "#ffffff"],
    ["sand", "#dccaa5", "#e8d9ba"],
    ["peach", "#e8b48f", "#f0c4a4"],
    ["rose", "#e6a9c2", "#efbdd1"],
    ["lavender", "#b9a9ec", "#cbbef3"],
    ["sky", "#9fc0ea", "#b6d0f0"],
    ["sage", "#a9cba1", "#bdd8b6"],
  ].map(([id, hex, hover]) => ({ id, hex, hover, rgb: hex.slice(1).match(/../g).map((byte) => parseInt(byte, 16)).join(", ") })),
);
export const LOOK_BACKDROPS = freeze(["none", "light", "waves", "lines"]);
export const LOOK_RADII = freeze(["sharp", "soft", "round"]);
// Свой акцент (владелец 09.12.2026: палитра везде): цвет из палитры Astral, `own` — #rrggbb, уже зажатый по светлоте.
export const CUSTOM_ACCENT = "custom";
export const DEFAULT_LOOK = freeze({ accent: "white", backdrop: "none", radius: "soft", own: "" });

// Подпись на акценте всегда чёрная, все акценты светлые: свой цвет темнее порога светлеет, оттенок и насыщенность те же.
// Порог — относительная яркость 0,4: чёрное на нём читается с отношением не меньше 9 к 1 (у самого тёмного готового — 0,45).
export const ACCENT_MIN_LUMINANCE = 0.4;
const HEX = /^#[0-9a-f]{6}$/i;
const bytesOf = (hex) => hex.slice(1).match(/../g).map((byte) => parseInt(byte, 16));
const hexOf = (bytes) => `#${bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
const linear = (byte) => {
  const unit = byte / 255;
  return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
};
const luminance = ([red, green, blue]) => 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);

function toHsl([red, green, blue]) {
  const [r, g, b] = [red / 255, green / 255, blue / 255];
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const lightness = (high + low) / 2;
  const spread = high - low;
  if (!spread) return [0, 0, lightness];
  const saturation = spread / (1 - Math.abs(2 * lightness - 1));
  const sector = high === r ? (g - b) / spread + (g < b ? 6 : 0) : high === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  return [sector * 60, saturation, lightness];
}

function fromHsl([hue, saturation, lightness]) {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const second = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const base = lightness - chroma / 2;
  const sector = Math.min(5, Math.floor(hue / 60));
  const [r, g, b] = [[chroma, second, 0], [second, chroma, 0], [0, chroma, second], [0, second, chroma], [second, 0, chroma], [chroma, 0, second]][sector];
  return [r + base, g + base, b + base].map((unit) => Math.round(unit * 255));
}

/** Свой цвет акцента → допустимый: достаточно светлый остаётся как есть, тёмный светлеет до порога; не цвет — пустая строка. */
export function lightAccent(colour) {
  if (typeof colour !== "string" || !HEX.test(colour)) return "";
  const bytes = bytesOf(colour);
  if (luminance(bytes) >= ACCENT_MIN_LUMINANCE) return colour.toLowerCase();
  const [hue, saturation, lightness] = toHsl(bytes);
  for (let step = 1; step <= 200; step += 1) {
    const lifted = fromHsl([hue, saturation, Math.min(1, lightness + (step * (1 - lightness)) / 200)]);
    if (luminance(lifted) >= ACCENT_MIN_LUMINANCE) return hexOf(lifted);
  }
  return "#ffffff";
}

const accentOfHex = (id, hex, hover) => ({ id, hex, hover, rgb: bytesOf(hex).join(", ") });

// Поле вида → допустимые значения. Порядок ключей — порядок в виде и в записи хранилища.
const CHOICES = { accent: [...LOOK_ACCENTS.map(({ id }) => id), CUSTOM_ACCENT], backdrop: LOOK_BACKDROPS, radius: LOOK_RADII };

// Негодное значение поля заменяется умолчанием поля, а не прежним значением; лишние поля отбрасываются.
// Свой акцент без своего цвета — умолчание.
const sanitize = (raw) => {
  const own = lightAccent(raw.own);
  const fields = Object.fromEntries(
    Object.entries(CHOICES).map(([field, allowed]) => [field, allowed.includes(raw[field]) ? raw[field] : DEFAULT_LOOK[field]]),
  );
  return freeze({ ...fields, accent: fields.accent === CUSTOM_ACCENT && !own ? DEFAULT_LOOK.accent : fields.accent, own });
};

// Сбой хранилища (нет localStorage, бросает чтение) даёт сам DEFAULT_LOOK; не-JSON и не-объект — пустой выбор
const readSaved = () => {
  const stored = attempt(() => [localStorage.getItem("astral.look.v1")], null);
  if (!stored) return DEFAULT_LOOK;
  const saved = attempt(() => JSON.parse(stored[0]), null);
  return sanitize(saved && typeof saved === "object" ? saved : {});
};

let current = readSaved();

export const getLook = () => current;

export const isDefaultLook = (look) => Object.keys(DEFAULT_LOOK).every((field) => look[field] === DEFAULT_LOOK[field]);

// Свой акцент: светлее на ту же долю, что у готовых (hover у них — примерно четверть пути к белому).
const hoverOf = (hex) => hexOf(bytesOf(hex).map((byte) => Math.round(byte + (255 - byte) * 0.28)));

export const accentOf = (id, own = "") => {
  const hex = id === CUSTOM_ACCENT ? lightAccent(own) : "";
  return hex ? accentOfHex(CUSTOM_ACCENT, hex, hoverOf(hex)) : LOOK_ACCENTS[Math.max(0, LOOK_ACCENTS.findIndex((accent) => accent.id === id))];
};

// Листы стилей читают вид с <html>; data-logo — метка прежних версий (выбор знака отменён 25.10.2026),
// снимается при каждом применении
// Готовые акценты красят листы look.css по `data-accent`; свой — тремя переменными на самом <html>, а лист look.css кладёт их
// в токены акцента окна (`--astral-accent` и родня объявлены на `.desktop-app`, корневая запись до них не доходит): производные
// (`--astral-accent-soft`) пересчитываются от них сами.
const ACCENT_VARS = ["--look-own", "--look-own-hover", "--look-own-rgb"];

export const applyLook = (look = current) => {
  const root = globalThis.document?.documentElement;
  if (!root) return;
  for (const field of Object.keys(CHOICES)) root.dataset[field] = look[field];
  root.removeAttribute("data-logo");
  const own = look.accent === CUSTOM_ACCENT ? accentOf(CUSTOM_ACCENT, look.own) : null;
  const values = own ? [own.hex, own.hover, own.rgb] : [];
  ACCENT_VARS.forEach((name, index) => (own ? root.style.setProperty(name, values[index]) : root.style.removeProperty(name)));
};

export const setLook = (patch) => {
  const fresh = sanitize(Object.assign({}, current, patch));
  current = fresh;
  attempt(() => localStorage.setItem("astral.look.v1", JSON.stringify(fresh)), null);
  applyLook();
  listeners.forEach((notify) => notify());
  return fresh;
};

const subscribe = (notify) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

export const useLook = () => useSyncExternalStore(subscribe, getLook, getLook);

applyLook();
