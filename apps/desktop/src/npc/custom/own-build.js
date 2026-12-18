/*
 * «Своя модель» NPC: от подготовленных частей до файлов педа (17.12.2026, этап 2б). Функция потока сборки заплаток
 * (`npc-package.js`): игру не трогает, правит только частную копию файлов педа.
 *
 *   • `.ydd` — части `head`/`uppr`/`lowr` первой вещи заменяются своими, причёски прячутся (команда хоста `build-ped-model`;
 *     скелет и всё остальное остаются штатными, поэтому анимации и поведение педа не меняются);
 *   • `.ytd` — листы цвета, нормали и блеска первой вещи каждой части заменяются нашими: лист цвета — из файла игрока
 *     (`diffuse` из задачи `npc-custom-prepare`), нормаль — «плоская», блеск — средний штатный (штатные листы рассчитаны на
 *     штатную развёртку и на чужую лягут шумом). Семейство листов заменяется целиком командой движка `ytd-texture-set`;
 *   • `.yft` не меняется; `.ymt` закрепляет вариацию (это делает вызывающий: у своей модели «второй вещи» нет).
 *
 * Образцы пройдены в игре 15.12.2026 (парковщик со скелетом Mixamo и человечек без скелета, оба видны, стоят и ходят).
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { readDrawable, readTextureDictionary } from "@modovik/rage-drawable";
import { inflateRawNode } from "@modovik/rpf7/node";
import { placeOfDrawable } from "../npc-wardrobe.js";
import { pedModelRequest } from "./request.js";
import { flatNormalDds, neutralSpecDds } from "./texture.js";

const refusal = (code, message) => Object.assign(new Error(message), { code });
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const PARTS = Object.freeze(["head", "uppr", "lowr"]);
const LEVELS = Object.freeze(["high", "medium", "low"]);

/** Хэши вещей педа, которые заменяются: первая (№ 0) вещь частей тела, и вещи-причёски, которые прячутся. */
export function replacedHashes(ydd) {
  const stock = readDrawable(ydd, {
    inflateRaw: inflateRawNode,
    kind: "ydd",
    lod: "high",
    skin: true,
  });
  const hashes = { hide: [] };
  for (const drawable of stock.drawables) {
    const place = placeOfDrawable(drawable);
    if (!place || place.number !== 0) continue;
    if (PARTS.includes(place.component))
      hashes[place.component] = drawable.hash >>> 0;
    else if (place.component === "hair") hashes.hide.push(drawable.hash >>> 0);
  }
  return hashes;
}

/** Проверка готовой модели чтением обратно: у каждого уровня есть треугольники, веса целы, кости в пределах скелета. */
export function checkBuiltModel(ydd, hashes, boneCount) {
  const mine = [hashes.head, hashes.uppr, hashes.lowr];
  for (const level of LEVELS) {
    const parsed = readDrawable(ydd, {
      inflateRaw: inflateRawNode,
      kind: "ydd",
      lod: level,
      skin: true,
    });
    let triangles = 0;
    let maxBone = 0;
    let badWeights = 0;
    for (const drawable of parsed.drawables) {
      if (drawable.lod !== level || !mine.includes(drawable.hash >>> 0))
        continue;
      for (const mesh of drawable.meshes) {
        triangles += mesh.indices.length / 3;
        const skin = mesh.skin;
        if (!skin) continue;
        for (let v = 0; v < skin.joints.length / 4; v += 1) {
          let sum = 0;
          for (let k = 0; k < 4; k += 1) {
            sum += skin.weights[v * 4 + k];
            if (skin.weights[v * 4 + k] > 0)
              maxBone = Math.max(maxBone, skin.joints[v * 4 + k]);
          }
          if (Math.abs(sum - 1) > 0.02) badWeights += 1;
        }
      }
    }
    if (!triangles || badWeights || (boneCount && maxBone >= boneCount))
      throw refusal(
        "NPC_OWN_BUILD",
        `Готовая модель не прошла проверку (уровень ${level}: треугольников ${triangles}, плохих весов ${badWeights}, кость ${maxBone}).`,
      );
  }
}

/** Имя листа семейства в словаре: сначала `<часть>_diff_000_a_*`, как у штатных, потом любой с тем же началом. */
function sheetName(names, part, kind, optional = false) {
  const patterns =
    kind === "diff"
      ? [
          new RegExp(`^${part}_diff_000_a_`, "i"),
          new RegExp(`^${part}_diff_000_`, "i"),
          new RegExp(`^${part}_diff_`, "i"),
        ]
      : [
          new RegExp(`^${part}_${kind}_000$`, "i"),
          new RegExp(`^${part}_${kind}_`, "i"),
        ];
  for (const pattern of patterns) {
    const found = names.find((name) => pattern.test(name));
    if (found) return found;
  }
  if (optional) return "";
  throw refusal(
    "NPC_OWN_BUILD",
    `В файле листов педа нет листа ${part}_${kind}: ставить модель некуда.`,
  );
}

/** Листы цвета, нормали и блеска трёх частей → наши; на выходе — новые байты `.ytd`. */
export async function ownSheets({ ytd, diffuse, native, work }) {
  const dictionary = readTextureDictionary(ytd, { inflateRaw: inflateRawNode });
  const names = dictionary.map((texture) => texture.name);
  const normal = flatNormalDds();
  const spec = neutralSpecDds();
  let current = ytd;
  let step = 0;
  for (const part of PARTS) {
    const families = [
      [`${part}_diff_`, sheetName(names, part, "diff"), diffuse],
      [`${part}_normal_`, sheetName(names, part, "normal", true), normal],
      [`${part}_spec_`, sheetName(names, part, "spec", true), spec],
    ];
    for (const [family, name, bytes] of families) {
      if (!name) continue;
      step += 1;
      const source = path.join(work, `${step}-${name}.dds`);
      const list = path.join(work, `.astral-ytd-${randomUUID()}.json`);
      const input = path.join(work, `in-${step}.ytd`);
      const output = path.join(work, `out-${step}.ytd`);
      await fs.writeFile(source, bytes);
      await fs.writeFile(
        list,
        JSON.stringify([{ texture: name, source, sha256: sha256(bytes) }]),
      );
      await fs.writeFile(input, current);
      try {
        const answer = await native("ytd-texture-set", {
          input,
          output,
          family,
          additions: list,
        });
        if (answer?.status !== "ready")
          throw refusal(
            "NPC_OWN_BUILD",
            "Движок не принял листы своей модели.",
          );
      } finally {
        await fs.rm(list, { force: true }).catch(() => {});
      }
      current = await fs.readFile(output);
    }
  }
  return current;
}

/**
 * Файлы педа со своей моделью. `files` — штатные `{ ydd, yft, ytd, ymt }`; `own` — то, что подготовила служба (`parts`, `diffuse`).
 * Ответ: `{ ydd, ytd }` (`yft` и `ymt` остаются за вызывающим).
 */
export async function buildOwnFiles({ id, files, own, native, work }) {
  if (!own?.parts || !own.diffuse?.bytes)
    throw refusal(
      "NPC_OWN_NONE",
      "Своя модель не подготовлена: выберите файл заново.",
    );
  await fs.mkdir(work, { recursive: true });
  const hashes = replacedHashes(files.ydd);
  if (!hashes.head || !hashes.uppr || !hashes.lowr)
    throw refusal(
      "NPC_OWN_BUILD",
      `У педа ${id} нет вещей head/uppr/lowr № 0: заменять нечего.`,
    );
  const source = path.join(work, `${id}.source.ydd`);
  await fs.writeFile(source, files.ydd);
  const requestPath = path.join(work, "request.json");
  await fs.writeFile(
    requestPath,
    JSON.stringify(pedModelRequest({ source, parts: own.parts, hashes })),
  );
  const yddPath = path.join(work, `${id}.ydd`);
  await native("build-ped-model", { input: requestPath, output: yddPath });
  const ydd = await fs.readFile(yddPath);
  /* Кости скелета педа: ни один вес готовой модели не может ссылаться за их число. */
  const boneCount = files.yft
    ? readDrawable(files.yft, { inflateRaw: inflateRawNode }).drawables.flatMap(
        (drawable) => drawable.bones || [],
      ).length
    : 0;
  checkBuiltModel(ydd, hashes, boneCount);
  const ytd = await ownSheets({
    ytd: files.ytd,
    diffuse: own.diffuse.bytes,
    native,
    work,
  });
  return { ydd, ytd };
}
