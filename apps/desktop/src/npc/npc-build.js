/*
 * Сборка облика NPC (проверка редактора NPC, 12.12.2026). Игра не трогается: читаются копии файлов модели, правятся в памяти и в
 * рабочей папке, готовые файлы идут в `npc-nested.js`.
 *
 *   recolourNpc     — перекраска листов цвета `uppr_diff_*` и `lowr_diff_*` словаря `.ytd` (как у животных: размер, формат и ступени те же);
 *   transparentNpc  — прозрачность: детали тела на шейдере `ped_alpha` (`@modovik/rage-drawable/ped-alpha`) и листы цвета DXT5 с альфой,
 *                     равной непрозрачности (`ytd-texture-set`: DXT1 на месте в DXT5 не переводится, поэтому семейство листов пересобирается);
 *   labelNpc        — надпись над головой: плоская метка в модели головы, лист — текст, нарисованный `sharp` (нативная команда
 *                     `patch-animal-model` — та же, что у животных: общий код меток, а не второй);
 *   donorFiles      — подмена модели: файлы другого педа под именами этого (скелет, части тела, листы, описание частей идут целиком).
 */

import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { promisify } from "node:util";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { encodeDds } from "@modovik/dds";
import {
  EMBLEM_POLE_UV,
  buildMarkerMesh,
} from "@modovik/climb-contract/animals";
import {
  decodeTextureRef,
  readDrawable,
  readTextureDictionary,
} from "@modovik/rage-drawable";
import { pedAlphaShaders } from "@modovik/rage-drawable/ped-alpha";
import { inflateRawNode } from "@modovik/rpf7/node";
import { jenkinsHash } from "@modovik/ypt";
import {
  emblemAtlasDds,
  enginePatchYtd,
  recolourDictionary,
} from "../animals/animals-build.js";

const deflateRaw = promisify(zlib.deflateRaw);
const refusal = (code, message) => Object.assign(new Error(message), { code });
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Вершины головы: от неё считается высота метки (голова и волосы — самое высокое у человека). */
export const HEAD_DRAWABLES = Object.freeze(
  ["head_000_r", "head_001_r", "hair_000_u", "hair_001_u"].map(
    (name) => jenkinsHash(name) >>> 0,
  ),
);

const PAINT_SHEETS = /^(uppr|lowr)_diff_/i;
const ALPHA_FAMILIES = Object.freeze([
  "uppr_diff_",
  "lowr_diff_",
  "head_diff_",
]);

/* ----------------------------------------------------------- перекраска */

/** Новые байты `.ytd` с перекрашенными листами тела или `null`, если красить нечего. `colour` — `{ hex, strength, brightness }`. */
export async function recolourNpc({
  ytd,
  colour,
  work,
  native,
  gameRoot = "",
}) {
  const done = await recolourDictionary(ytd, colour, {
    work,
    patchYtd: enginePatchYtd(native),
    gameRoot,
    isDiffuse: (name) => PAINT_SHEETS.test(name),
  });
  if (!done)
    throw refusal(
      "NPC_RECOLOUR",
      "У модели нет листов цвета тела, которые можно перекрасить.",
    );
  return done;
}

/* ---------------------------------------------------------- прозрачность */

/**
 * Лист цвета с альфой: тот же размер и число ступеней, формат DXT5. Альфа — исходная × `opacity` (0…1), цвет — исходный.
 * `family` — приставка имён (`uppr_diff_`): движок снимает и кладёт заново всё семейство целиком.
 */
async function alphaSheets({ dictionary, family, opacity, work }) {
  const additions = [];
  for (const ref of dictionary) {
    if (!ref.name.toLowerCase().startsWith(family) || !ref.complete) continue;
    const full = decodeTextureRef(ref, { level: 0 });
    const rgba = new Uint8ClampedArray(full.rgba);
    /* Альфа листа × непрозрачность: у листов без альфы (DXT1) исходная 255, у волос — свой вырез, его форма остаётся. */
    const scale = Math.max(0, Math.min(1, opacity));
    for (let at = 3; at < rgba.length; at += 4)
      rgba[at] = Math.round(rgba[at] * scale);
    const dds = encodeDds({
      width: ref.width,
      height: ref.height,
      format: "DXT5",
      mipLevels: ref.levels,
      rgba,
    });
    const source = path.join(
      work,
      `${additions.length}-${ref.name.toLowerCase()}.dds`,
    );
    await fs.writeFile(source, dds);
    additions.push({
      texture: ref.name.toLowerCase(),
      source,
      sha256: sha256(dds),
    });
  }
  return additions;
}

/** Семейство листов словаря пересобрано в DXT5 с альфой; `bytes` — новый `.ytd`. */
export async function alphaDictionary({
  ytd,
  opacity,
  work,
  native,
  families = ALPHA_FAMILIES,
}) {
  await fs.mkdir(work, { recursive: true });
  let bytes = ytd;
  const changed = [];
  for (const family of families) {
    const dictionary = readTextureDictionary(bytes, {
      inflateRaw: inflateRawNode,
    });
    const additions = await alphaSheets({ dictionary, family, opacity, work });
    if (!additions.length) continue;
    const input = path.join(work, `in-${family}.ytd`);
    const output = path.join(work, `out-${family}.ytd`);
    const list = path.join(work, `.astral-ytd-${randomUUID()}.json`);
    await fs.writeFile(input, bytes);
    await fs.writeFile(list, JSON.stringify(additions));
    try {
      const answer = await native("ytd-texture-set", {
        input,
        output,
        family,
        additions: list,
      });
      if (answer?.status !== "ready")
        throw refusal("NPC_ALPHA", "Движок не подтвердил листы с альфой.");
    } finally {
      await fs.rm(list, { force: true }).catch(() => {});
    }
    bytes = await fs.readFile(output);
    changed.push(...additions.map((addition) => addition.texture));
  }
  if (!changed.length)
    throw refusal(
      "NPC_ALPHA",
      "У модели нет листов цвета, которым можно дать прозрачность.",
    );
  return { bytes, changed };
}

/** Модель тела на `ped_alpha`: детали с листом цвета, правка на месте, прежний заголовок RSC7. */
export async function alphaModel(ydd) {
  const source = new Uint8Array(ydd);
  const { resource } = readDrawable(source, {
    inflateRaw: zlib.inflateRawSync,
    kind: "ydd",
  });
  const result = pedAlphaShaders(resource);
  if (!result.changed.length)
    throw refusal(
      "NPC_ALPHA",
      `Эту модель прозрачной не сделать: ${result.skipped.map((item) => item.reason).join("; ") || "нет деталей с листом цвета"}.`,
    );
  const body = await deflateRaw(
    Buffer.from(
      resource.data.buffer,
      resource.data.byteOffset,
      resource.data.byteLength,
    ),
    { level: 9 },
  );
  const out = Buffer.alloc(16 + body.length);
  out.set(source.subarray(0, 16));
  out.set(body, 16);
  return { bytes: out, changed: result.changed, skipped: result.skipped };
}

/**
 * Семейства листов (`uppr_diff_`, `task_diff_`, `hair_diff_`…), которые берут переведённые на `ped_alpha` шейдеры: полная прозрачность тела
 * (проба 12.12: с тремя семействами пояс, кобура и волосы оставались непрозрачными). Нет в списке — берётся ALPHA_FAMILIES.
 */
export function sheetFamilies(changed) {
  const found = new Set();
  for (const item of changed ?? []) {
    const name = String(item?.texture ?? item ?? "").toLowerCase();
    const family = /^(.+?_diff_)/.exec(name)?.[1];
    if (family) found.add(family);
  }
  return found.size ? [...found] : ALPHA_FAMILIES;
}

/** Целиком: модель и листы. */
export async function transparentNpc({ ydd, ytd, opacity, work, native }) {
  const model = await alphaModel(ydd);
  const sheets = await alphaDictionary({
    ytd,
    opacity,
    work,
    native,
    families: sheetFamilies(model.changed),
  });
  return {
    ydd: model.bytes,
    ytd: sheets.bytes,
    shaders: model.changed.length,
    skipped: model.skipped,
    sheets: sheets.changed,
  };
}

/* ------------------------------------------------------------- надпись */

const escapeXml = (text) =>
  String(text).replace(
    /[<>&"']/g,
    (char) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[char],
  );

/** Картинка надписи для плитки метки (квадрат, текст с обводкой — читается на любом фоне). */
export async function labelPng(
  text,
  { hex = "#ffffff", background = "#101418" } = {},
) {
  const lines = String(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3);
  if (!lines.length) throw refusal("NPC_LABEL", "Надпись пуста.");
  const longest = Math.max(...lines.map((line) => line.length));
  const size = Math.max(
    14,
    Math.min(46, Math.floor(224 / Math.max(3, longest * 0.62))),
  );
  const lineHeight = Math.round(size * 1.2);
  const top = 128 - ((lines.length - 1) * lineHeight) / 2;
  const tspans = lines
    .map(
      (line, index) =>
        `<text x="128" y="${top + index * lineHeight}" font-size="${size}" text-anchor="middle" dominant-baseline="middle" fill="${hex}" stroke="#000" stroke-width="1.4" font-family="Segoe UI, Arial, sans-serif" font-weight="700">${escapeXml(line)}</text>`,
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect x="6" y="6" width="244" height="244" rx="28" fill="${background}" fill-opacity="0.82" stroke="${hex}" stroke-width="5"/>${tspans}</svg>`;
  return sharp(Buffer.from(svg), { density: 144 })
    .resize(256, 256)
    .png()
    .toBuffer();
}

/** Высота головы над началом педа: самая высокая точка голов и волос в осях модели (Y вверх, как отдаёт `readDrawable`). */
export function headTop(drawables) {
  let top = -Infinity;
  for (const drawable of drawables) {
    if (!HEAD_DRAWABLES.includes(drawable.hash >>> 0)) continue;
    for (const mesh of drawable.meshes)
      for (let at = 1; at < mesh.positions.length; at += 3)
        if (mesh.positions[at] > top) top = mesh.positions[at];
  }
  return Number.isFinite(top) ? top : null;
}

/**
 * Модель с надписью над головой: плоская метка из двух перекрещённых плоскостей (`buildMarkerMesh`) в голове, лист — `emblemAtlasDds`.
 * `options`: `text`, `hex`, `height` (метры над головой), `size` (сторона таблички), `power` (свечение листа).
 */
export async function labelNpc({
  ydd,
  native,
  work,
  text,
  hex = "#ffd23c",
  height = 0.45,
  size = 0.9,
  power = 1,
  pole = true,
}) {
  await fs.mkdir(work, { recursive: true });
  const before = readDrawable(ydd, { inflateRaw: inflateRawNode, kind: "ydd" });
  const top = headTop(before.drawables);
  if (top === null)
    throw refusal(
      "NPC_LABEL",
      "В модели нет головы (`head_000_r`): метку класть некуда.",
    );
  const anchor =
    before.drawables.find(
      (drawable) => drawable.hash >>> 0 === jenkinsHash("head_000_r") >>> 0,
    ) ||
    before.drawables.find((drawable) =>
      HEAD_DRAWABLES.includes(drawable.hash >>> 0),
    );
  const mesh = buildMarkerMesh({
    height,
    size,
    pole,
    base: top,
    poleUv: EMBLEM_POLE_UV,
  });
  const atlas = await emblemAtlasDds(
    { hex, opacity: 1 },
    await labelPng(text, { hex }),
  );
  const texture = path.join(work, "label.dds");
  await fs.writeFile(texture, atlas);
  const inputFile = path.join(work, "head.ydd");
  const outputFile = path.join(work, "head-out.ydd");
  const requestFile = path.join(work, "head.json");
  await fs.writeFile(inputFile, ydd);
  await fs.writeFile(
    requestFile,
    JSON.stringify({
      format: "astral.animal-model",
      version: 1,
      input: inputFile,
      output: outputFile,
      marker: {
        drawable: anchor.hash >>> 0,
        positions: mesh.positions,
        uvs: mesh.uvs,
        indices: mesh.indices,
        texture,
        emissive: power,
      },
      glow: null,
    }),
  );
  const answer = await native("patch-animal-model", {
    input: requestFile,
    output: outputFile,
  });
  const patched = await fs.readFile(outputFile);
  const after = readDrawable(patched, {
    inflateRaw: inflateRawNode,
    kind: "ydd",
  });
  const meshes = (model) =>
    model.drawables.reduce((sum, drawable) => sum + drawable.meshes.length, 0);
  if (
    after.drawables.length !== before.drawables.length ||
    meshes(after) <= meshes(before)
  )
    throw refusal(
      "NPC_LABEL",
      "Метка в модель не легла: сеток не прибавилось.",
    );
  return { bytes: patched, top, answer, drawable: anchor.hash >>> 0 };
}

/* -------------------------------------------------------- подмена модели */

/** Файлы другого педа под именами этого: `{ ydd, yft, ytd, ymt }` → правки вложенного архива. */
export function donorEdits(modelId, donor) {
  return ["ydd", "yft", "ytd", "ymt"].map((ext) => {
    const bytes = donor[ext];
    if (!bytes?.length)
      throw refusal("NPC_DONOR", `У подставляемой модели нет файла .${ext}.`);
    return { name: `${modelId}.${ext}`, bytes };
  });
}
