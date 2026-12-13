/*
 * Проверка своей модели человека до подмены (проверка редактора NPC, 12.12.2026). Игру не читает и не пишет: смотрит четыре файла
 * — `.ydd` (части тела), `.yft` (скелет и физика), `.ytd` (листы), `.ymt` (описание частей) — и называет, что игра не примет.
 *
 * Подмена идёт под именами парковщика (`s_m_y_valet_01.*`): запись педа в `peds.meta` остаётся его — пол, набор анимаций, отношения,
 * поэтому у своей модели тот же пол и тот же скелет, что у модели игры. Скелет — главное: анимации играют по тегам костей, а модель
 * получает вес только от костей скелета этого педа; кость, которой нет в скелете игры, тянет вершину в никуда.
 *
 *   checkNpcModel({ files, referenceBones? }) → { ok, errors, warnings, facts }
 *
 * `referenceBones` — теги костей скелета педа игры (`animations/ped-skeleton.js::readPedSkeleton`); без них скелет сверяется только по
 * структуре (читается ли, сколько костей, нет ли повторов).
 */

import { readDrawable, readTextureDictionary } from "@modovik/rage-drawable";
import { inflateRawNode } from "@modovik/rpf7/node";
import { jenkinsHash } from "@modovik/ypt";

const RSC7 = 0x37435352;
/* Части педа, что игра ищет по хэшу имени (`<часть>_<номер>_<r|u>`). Другой хэш — игра такую часть не выберет. */
const COMPONENTS = [
  "head",
  "berd",
  "hair",
  "uppr",
  "lowr",
  "hand",
  "feet",
  "teef",
  "accs",
  "task",
  "decl",
  "jbib",
];
const COMPONENT_BY_HASH = new Map(
  COMPONENTS.flatMap((component) =>
    ["r", "u"].flatMap((suffix) =>
      Array.from({ length: 40 }, (_, index) => [
        jenkinsHash(
          `${component}_${String(index).padStart(3, "0")}_${suffix}`,
        ) >>> 0,
        `${component}_${String(index).padStart(3, "0")}_${suffix}`,
      ]),
    ),
  ),
);
/* Шейдеры педа, которые игра берёт для тела; всё чужое (`default`, `vehicle_*`) на человеке не рисуется как надо. */
const PED_SHADER = /^ped(_|$)/;
const LIMITS = Object.freeze({
  drawables: 32,
  vertices: 20000,
  textureEdge: 1024,
  textures: 96,
  bytes: 24 * 1024 * 1024,
  bones: 256,
});
const DIFFUSE_NAME =
  /^(head|berd|hair|uppr|lowr|hand|feet|teef|accs|task|decl|jbib)_diff_\d{3}_[a-z](_[a-z]{2,3})?$/i;

const isPowerOfTwo = (value) => value > 0 && (value & (value - 1)) === 0;

function header(bytes) {
  return bytes.length >= 16 && bytes.readUInt32LE(0) === RSC7;
}

/** `files` — `{ ydd, yft, ytd, ymt }` (Buffer). */
export function checkNpcModel({ files, referenceBones = null }) {
  const errors = [];
  const warnings = [];
  const facts = {};
  const need = (ext) => {
    const bytes = files?.[ext];
    if (!bytes?.length) {
      errors.push(`нет файла .${ext}`);
      return null;
    }
    if (bytes.length > LIMITS.bytes)
      errors.push(`.${ext} больше ${LIMITS.bytes / 1048576} МБ`);
    if (!header(Buffer.from(bytes)))
      errors.push(`.${ext}: не файл ресурса игры (нет заголовка RSC7)`);
    return Buffer.from(bytes);
  };
  const ydd = need("ydd");
  const yft = need("yft");
  const ytd = need("ytd");
  if (!files?.ymt?.length)
    warnings.push(
      "нет файла .ymt: у игры он описывает, какие части и расцветки у педа есть; без него случайный облик не соберётся",
    );
  else if (!header(Buffer.from(files.ymt)))
    warnings.push(".ymt не похож на ресурс игры");

  let drawables = [];
  if (ydd) {
    try {
      drawables = readDrawable(ydd, {
        inflateRaw: inflateRawNode,
        kind: "ydd",
      }).drawables;
    } catch (error) {
      errors.push(
        `.ydd не читается: ${String(error?.message || error).slice(0, 120)}`,
      );
    }
  }
  facts.drawables = drawables.length;
  if (drawables.length > LIMITS.drawables)
    errors.push(`частей тела ${drawables.length}, больше ${LIMITS.drawables}`);
  const wanted = new Set();
  let vertices = 0;
  for (const drawable of drawables) {
    const hash = drawable.hash >>> 0;
    if (!COMPONENT_BY_HASH.has(hash))
      warnings.push(
        `часть ${hash}: имя не из набора педа (head_000_r, uppr_001_u…): игра её не выберет`,
      );
    for (const mesh of drawable.meshes) {
      vertices += (mesh.positions?.length || 0) / 3;
      const shader = String(mesh.material?.shader || "");
      if (shader && !PED_SHADER.test(shader))
        errors.push(
          `часть ${COMPONENT_BY_HASH.get(hash) || hash}: шейдер «${shader}» не для человека (нужны ped, ped_hair_*, ped_alpha…)`,
        );
      const diffuse = mesh.material?.textures?.diffuse;
      if (diffuse) wanted.add(String(diffuse).toLowerCase());
      else if (PED_SHADER.test(shader))
        warnings.push(
          `часть ${COMPONENT_BY_HASH.get(hash) || hash}: у детали нет листа цвета`,
        );
    }
  }
  facts.vertices = vertices;
  if (vertices > LIMITS.vertices)
    errors.push(`вершин ${vertices}, больше ${LIMITS.vertices}`);

  let sheets = [];
  if (ytd) {
    try {
      sheets = readTextureDictionary(ytd, { inflateRaw: inflateRawNode });
    } catch (error) {
      errors.push(
        `.ytd не читается: ${String(error?.message || error).slice(0, 120)}`,
      );
    }
  }
  facts.textures = sheets.length;
  if (sheets.length > LIMITS.textures)
    errors.push(`листов ${sheets.length}, больше ${LIMITS.textures}`);
  const have = new Set(sheets.map((sheet) => sheet.name.toLowerCase()));
  for (const name of wanted)
    if (!have.has(name))
      errors.push(`у детали лист «${name}», а в .ytd его нет`);
  for (const sheet of sheets) {
    if (!sheet.complete)
      errors.push(`лист «${sheet.name}» не полон (ступени не дочитаны)`);
    if (sheet.width > LIMITS.textureEdge || sheet.height > LIMITS.textureEdge)
      errors.push(
        `лист «${sheet.name}» ${sheet.width}×${sheet.height}: больше ${LIMITS.textureEdge}`,
      );
    if (!isPowerOfTwo(sheet.width) || !isPowerOfTwo(sheet.height))
      errors.push(
        `лист «${sheet.name}» ${sheet.width}×${sheet.height}: сторона не степень двойки`,
      );
    if (
      /_diff_/i.test(sheet.name) &&
      !DIFFUSE_NAME.test(sheet.name) &&
      !/^long_hair/i.test(sheet.name)
    )
      warnings.push(
        `лист «${sheet.name}»: имя не по образцу «uppr_diff_000_a_uni» — игра выбирает расцветку по нему`,
      );
  }

  let bones = [];
  if (yft) {
    try {
      bones = readDrawable(yft, {
        inflateRaw: inflateRawNode,
      }).drawables.flatMap((drawable) => drawable.bones || []);
    } catch (error) {
      errors.push(
        `.yft не читается: ${String(error?.message || error).slice(0, 120)}`,
      );
    }
  }
  facts.bones = bones.length;
  if (yft && !bones.length) errors.push(".yft: в нём нет скелета");
  if (bones.length > LIMITS.bones)
    errors.push(`костей ${bones.length}, больше ${LIMITS.bones}`);
  const tags = bones.map((bone) => Number(bone.tag));
  if (new Set(tags).size !== tags.length)
    errors.push(".yft: у костей повторяются теги");
  if (referenceBones?.length && tags.length) {
    const known = new Set(referenceBones.map(Number));
    const foreign = tags.filter((tag) => !known.has(tag));
    facts.foreignBones = foreign.length;
    if (foreign.length)
      errors.push(
        `в скелете ${foreign.length} костей, которых нет у скелета педа игры: анимации по ним не заиграют, вес вершин уйдёт мимо`,
      );
    const missing = referenceBones.filter((tag) => !tags.includes(Number(tag)));
    if (missing.length)
      warnings.push(
        `у скелета педа игры ${missing.length} костей, которых нет в вашей модели: их анимация пропадёт`,
      );
  } else if (tags.length)
    warnings.push(
      "скелет сверен только по структуре: теги костей педа игры не переданы",
    );
  return { ok: !errors.length, errors, warnings, facts };
}
