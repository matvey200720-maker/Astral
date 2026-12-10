/*
 * Купол неба игры для облаков купола (05.12.2026, разбор неба NICK: заливка «пятнами с дырами» была нашим процедурным шумом, а не облаками игры).
 *
 * Облака купола в GTA V рисует шейдер купола `sky_system` (`common.rpf`, `shaders/win32_40_final/sky_system.fxc`), а не шум из головы:
 *   • проход шума (блок 108) строит лист «перлина» из `baseperlinnoise3channel` (128 × 128, по каналу на октаву);
 *   • купол (блоки 55–100) берёт этот лист по развёртке модели купола `skydome.ydd` и детали из `noise16_p` (края, наложение, мелкие облака).
 * Обе текстуры — в словаре `skydome.ytd` (`x64a.rpf/textures`), модель — `x64a.rpf/models/skydome.ydd`. Хозяин чтения отдаёт их сырыми байтами
 * (`cloud-hats.js`, поле `skyDome` ответа шапок), здесь они разбираются: уровни текстур — как лежат в файле, вершины — в осях игры (Z вверх).
 * Редукс, что везёт свой `skydome.ytd` (у NICK — свой `noise16_p` 1000 × 1000), заменяет текстуры игры своими (`skyDomeWithAuthor`).
 */
import { inflateSync } from "fflate";
import { decodeTextureRef, readDrawable, readTextureDictionary } from "@modovik/rage-drawable";

/**
 * Имена текстур словаря неба, которые берёт шейдер купола: `noise` — сэмплер шума прохода перлина, `detail` — `highDetailSampler` купола,
 * `dither` — `ditherSampler` купола (64 × 64, по второй развёртке модели · 64).
 */
export const SKY_DOME_TEXTURES = Object.freeze({ noise: "baseperlinnoise3channel", detail: "noise16_p", dither: "dither" });

const unpacking = () => ({ inflateRaw: (packed) => inflateSync(packed) });

const bytesOf = (value) => {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (typeof value === "string" && value) return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  return null;
};

/** Все уровни текстуры, как лежат в файле: `{ name, width, height, levels: [{ width, height, rgba }] }`. */
function levelsOf(ref) {
  const levels = [];
  for (let level = 0; level < Math.max(1, ref.levels); level++) {
    const decoded = decodeTextureRef(ref, { level });
    levels.push({ width: decoded.width, height: decoded.height, rgba: decoded.rgba });
  }
  return { name: ref.name, width: ref.width, height: ref.height, levels };
}

/** Текстуры облаков купола из словаря неба: `{ noise?, detail? }` (только те, что в словаре есть и читаются). */
export function decodeSkyDomeDictionary(input) {
  const bytes = bytesOf(input);
  if (!bytes?.length) return {};
  const list = readTextureDictionary(bytes, unpacking());
  const out = {};
  for (const [slot, name] of Object.entries(SKY_DOME_TEXTURES)) {
    const ref = list.find((texture) => String(texture.name || "").toLowerCase() === name);
    if (!ref) continue;
    try {
      out[slot] = levelsOf(ref);
    } catch {
      /* битая текстура — как нет её: слот остаётся за игрой */
    }
  }
  return out;
}

/**
 * Модель купола: `{ positions, uvs, uvs1, index }`, вершины в осях игры (Z вверх). Читатель моделей отдаёт оси glTF — (x, z, −y) от игры, здесь
 * они возвращаются: (x, y, z)ᵍˡᵗᶠ → (x, −z, y)ⁱᵍʳᵃ. `uvs1` — вторая развёртка (по ней шейдер купола берёт `dither`); нет её в модели — `null`.
 */
export function decodeSkyDomeMesh(input) {
  const bytes = bytesOf(input);
  if (!bytes?.length) return null;
  const model = readDrawable(bytes, unpacking());
  const mesh = model.drawables.flatMap((drawable) => drawable.meshes).find((item) => item?.positions?.length && item?.indices?.length);
  if (!mesh) return null;
  const count = mesh.positions.length / 3;
  const positions = new Float32Array(count * 3);
  for (let at = 0; at < count; at++) {
    positions[at * 3] = mesh.positions[at * 3];
    positions[at * 3 + 1] = -mesh.positions[at * 3 + 2];
    positions[at * 3 + 2] = mesh.positions[at * 3 + 1];
  }
  const pairs = (list) => (list?.length >= count * 2 ? Float32Array.from(list.subarray ? list.subarray(0, count * 2) : list.slice(0, count * 2)) : null);
  const uvs = pairs(mesh.uvs);
  const uvs1 = pairs(mesh.uvs1);
  const index = count > 65535 ? Uint32Array.from(mesh.indices) : Uint16Array.from(mesh.indices);
  return { positions, uvs, uvs1, index };
}

/**
 * Купол из ответа хозяина (`{ dictionary, mesh }` base64 или байты): `{ mesh, textures: { noise, detail, dither } }` или `null`, если чего-то
 * не хватает (у игры всё это есть всегда: нехватка — битое чтение, а не «купол без дизеринга»).
 */
export function decodeSkyDome(raw) {
  if (!raw) return null;
  try {
    const mesh = decodeSkyDomeMesh(raw.mesh);
    const textures = decodeSkyDomeDictionary(raw.dictionary);
    if (!mesh?.uvs || !mesh.uvs1 || !textures.noise || !textures.detail || !textures.dither) return null;
    return Object.freeze({ mesh, textures: Object.freeze(textures), source: "game" });
  } catch {
    return null;
  }
}

/**
 * Купол с текстурами словаря неба автора: текстура, что в его `skydome.ytd` есть, заменяет игровую (игра с установленной частью читает его словарь),
 * остальные — из игры. Модель купола — всегда игры: словарь её не несёт. Байтов автора нет или в них нет нужных текстур — купол игры как есть.
 */
export function skyDomeWithAuthor(stock, authorDictionary) {
  if (!stock) return null;
  let own = {};
  try {
    own = decodeSkyDomeDictionary(authorDictionary);
  } catch {
    own = {};
  }
  if (!Object.keys(own).length) return stock;
  return Object.freeze({ mesh: stock.mesh, textures: Object.freeze({ ...stock.textures, ...own }), source: "author" });
}
