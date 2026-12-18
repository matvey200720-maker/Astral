/*
 * Чтение NPC для окна «NPC» (13.12.2026) — функции потока чтения игры (`game-read-host.js`): главный процесс игру не
 * читает. Каждая функция — `(запрос, context, stateDir, extra)`, как у остальных читателей (`animals/animal-reads.js`).
 *
 *   listNpc — какие модели каталога есть в файлах игры, чем их можно заменить (другие педы того же пака) и сколько весит
 *             вложенный архив, который уйдёт в `update.rpf` целиком;
 *   readNpc — тело одного педа одним GLB (сетки и листы из его же файлов; с `donor` — тело подставляемой модели), листы,
 *             которые красит перекраска, и раскладка вариаций (сколько сочетаний игра выберет сама).
 *
 * Только чтение: игра и файлы человека не меняются. Читается слой, который игра смонтирует последним (дополнение выше
 * базы): так видно ровно то, что увидит игра.
 */

import path from "node:path";
import zlib from "node:zlib";
import {
  decodeTextureRef,
  findTexture,
  normalMapRgba,
  readDrawable,
  readTextureDictionary,
} from "@modovik/rage-drawable";
import { drawableToGlb } from "@modovik/rage-drawable/glb";
import { inflateRawNode } from "@modovik/rpf7/node";
import { readerCall } from "../game-archive-reader.js";
import { provisionArchiveSupport } from "../loader-provisioner.js";
import { encodePngFast } from "../png-fast.js";
import { humanizeAnimation } from "../animations/animation-catalog.js";
import { skeletonOfFragment } from "../animations/ped-skeleton.js";
import { clothingArchiveTools } from "../clothing-models.js";
import { lazyModule } from "../lazy-import.js";
import {
  animationFits,
  animationSources,
  scenarioUsers,
} from "./npc-animation.js";
import {
  AMBIENT_CLIP_ARCHIVE,
  NPC_FILE_EXTENSIONS,
  effectiveLayer,
  genderOfPed,
  layerEntryAt,
  npcModelById,
  overlayTarget,
} from "./npc-models.js";
import { catalogFor, listedModels, modelOf } from "./npc-catalog.js";
import { pinnedParts, placeOfDrawable } from "./npc-wardrobe.js";
import { silhouetteOfMeshes } from "./custom/preview.js";
import { variationChoices } from "./npc-variation.js";

const refusal = (code, message) => Object.assign(new Error(message), { code });

/* Снятие дорожки (движок анимаций, кэш, чтение словаря) подгружается при первом вызове: список и тело педа его не зовут. */
const trackModule = lazyModule(
  () => import("../animations/animation-track.js"),
);
const idleModule = lazyModule(() => import("../animations/idle-track.js"));

/* Пустышки игры (четырёхугольник на пустой компонент) — от трёх до восьми вершин; тело — сотни. */
export const MIN_BODY_VERTICES = 24;
/* Большие листы окну не нужны: 1024 по длинной стороне — глаз не отличит, а GLB не раздувается. */
const MAX_TEXTURE = 1024;
const DIFFUSE_SHEET = /_diff_/i;
const PAINT_SHEET = /^(uppr|lowr)_diff_/i;
const MODEL_ID = /^[a-z0-9_]{3,48}$/;

function gameRootOf(input) {
  const gameRoot = String(input?.gameRoot || "");
  if (!gameRoot || !path.isAbsolute(gameRoot))
    throw refusal("NPC_GAME", "Выберите папку GTA V Legacy.");
  return gameRoot;
}

/** Читатель архивов игры: в потоке — общий (`readerCall` держит архивы открытыми), в проверках — подставной. */
async function readerFor(gameRoot, stateDir, extra) {
  if (extra?.reader) return extra.reader;
  const support = await provisionArchiveSupport({ stateDir }).catch(() => null);
  const keys = support?.directory || "";
  return {
    has: (at) => readerCall(gameRoot, keys, "has", [at]),
    read: (at) => readerCall(gameRoot, keys, "read", [at]),
    list: (at) => readerCall(gameRoot, keys, "list", [at]),
    sizeOf: (at) => readerCall(gameRoot, keys, "sizeOf", [at]),
  };
}

/**
 * Подходит ли модель как замена: тот же пол (`genderOfPed`: по имени `a_m_y_…`, `s_f_y_…`, у сюжетных — по списку). Животные
 * (`a_c_…`) и чужой пол отпадают: скелет и анимации остаются педа игры, а у зверя и у другого пола скелет другой.
 */
export function donorFits(gender, stem) {
  return Boolean(gender) && genderOfPed(stem) === gender;
}

/** Модели того же вложенного архива, у которых есть все четыре файла и тот же пол: ими можно заменить этот пед. */
export async function donorsOf(reader, model) {
  const layer = effectiveLayer(model);
  const listed = await reader
    .list(`${layer.label}:${layer.nested}`)
    .catch(() => []);
  const byStem = new Map();
  for (const at of listed) {
    const name = String(at).split("/").pop();
    const match = /^([a-z0-9_]+)\.(ydd|yft|ytd|ymt)$/.exec(name);
    if (!match) continue;
    byStem.set(match[1], [...(byStem.get(match[1]) || []), match[2]]);
  }
  return [...byStem.entries()]
    .filter(
      ([stem, extensions]) =>
        stem !== model.id &&
        donorFits(model.gender, stem) &&
        NPC_FILE_EXTENSIONS.every((extension) =>
          extensions.includes(extension),
        ),
    )
    .map(([stem]) => stem)
    .sort();
}

/**
 * Список: все люди-NPC игры (каталог по файлам: `npc-catalog.js`) и вес заплатки у каждого. Заплатка — целый вложенный архив,
 * один на всех педов этого архива: `overlay` и `archiveBytes` у них общие, окно по `archive` (цель заплатки) группирует педов,
 * которым вместе нужна одна заплатка, и берёт заменителей из того же архива.
 */
export async function listNpc(input, context, stateDir, extra = {}) {
  const gameRoot = gameRootOf(input);
  const reader = await readerFor(gameRoot, stateDir, extra);
  const catalog = await catalogFor(reader, gameRoot, {
    fresh: true,
    cacheable: !extra.reader,
  });
  const weights = new Map();
  const weightOf = async (layer) => {
    const target = overlayTarget(layer);
    if (!weights.has(target))
      weights.set(target, {
        /* Что уже лежит в `update.rpf` по цели заплатки: размер записи или `null`. Решает, чья это заплатка, служба. */
        overlayBytes: await reader
          .sizeOf?.(`update:${target}`)
          .catch(() => null),
        archiveBytes: await reader
          .sizeOf?.(`${layer.label}:${layer.nested}`)
          .catch(() => null),
      });
    return { target, ...weights.get(target) };
  };
  const models = [];
  for (const model of listedModels(catalog)) {
    const layer = effectiveLayer(model);
    /* Из каталога — файлы на месте по построению; проверенные, которых в описи нет, спрашиваем у игры. */
    const present = catalog.models.has(model.id)
      ? true
      : await reader
          .has(layerEntryAt(layer, `${model.id}.ydd`))
          .catch(() => false);
    const weight = present
      ? await weightOf(layer)
      : {
          target: overlayTarget(layer),
          overlayBytes: null,
          archiveBytes: null,
        };
    models.push({
      id: model.id,
      gender: model.gender,
      present,
      /* Есть ли у педа стоячая анимация, которую можно заменить (вкладка «Анимация»). */
      animation: Boolean(npcModelById(model.id)?.idle),
      archive: weight.target,
      overlay: { target: weight.target, bytes: weight.overlayBytes ?? null },
      archiveBytes: weight.archiveBytes ?? null,
    });
  }
  /* Общий архив анимаций: что в `update.rpf` по его цели сейчас (чья это запись — решает служба). */
  const clipsBytes = await reader
    .sizeOf?.(`update:${AMBIENT_CLIP_ARCHIVE.overlay}`)
    .catch(() => null);
  return {
    models,
    found: models.filter((item) => item.present).length,
    clips: {
      target: AMBIENT_CLIP_ARCHIVE.overlay,
      bytes: clipsBytes ?? null,
    },
  };
}

/** Файлы модели слоя, который читает игра: `{ ydd, yft, ytd, ymt }` (нет файла — `null`). */
export async function modelFiles(reader, model, fileModelId = model.id) {
  const layer = effectiveLayer(model);
  const files = {};
  for (const extension of NPC_FILE_EXTENSIONS)
    files[extension] =
      (await reader
        .read(layerEntryAt(layer, `${fileModelId}.${extension}`))
        .catch(() => null)) || null;
  return files;
}

const dimensions = (drawables) => {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const drawable of drawables)
    for (const mesh of drawable.meshes)
      for (let at = 0; at + 2 < mesh.positions.length; at += 3)
        for (let axis = 0; axis < 3; axis += 1) {
          const value = mesh.positions[at + axis];
          if (value < min[axis]) min[axis] = value;
          if (value > max[axis]) max[axis] = value;
        }
  return Number.isFinite(min[0]) ? { min, max } : null;
};

/**
 * Пед для окна: `{ id, source, glb, parts, bounds, recolour, variation, files }`. `donor` — id подставляемой модели того же
 * пака: тогда читается она (под именем этого педа в игре будут лежать её файлы).
 */
export async function readNpc(input, context, stateDir, extra = {}) {
  const gameRoot = gameRootOf(input);
  const donor = String(input?.donor || "").toLowerCase();
  if (donor && !MODEL_ID.test(donor))
    throw refusal("NPC_DONOR", "Недопустимое имя подставляемой модели.");
  const reader = await readerFor(gameRoot, stateDir, extra);
  const model = await modelOf(reader, input?.id, {
    gameRoot,
    cacheable: !extra.reader,
  });
  if (!model) throw refusal("NPC_UNKNOWN", "Такого педа нет в списке.");
  const source = donor || model.id;
  if (donor && !(await donorsOf(reader, model)).includes(donor))
    throw refusal("NPC_DONOR", "Такой модели нет в архиве этого педа.");
  const files = await modelFiles(reader, model, source);
  if (!files.ydd || !files.ytd)
    throw refusal("NPC_MISSING", "Файлов этого педа нет в вашей игре.");
  /* Скелет педа — из его же `.yft`: по нему окно ставит кости в позу анимации. Нет скелета (файл не читается) — пед стоит в позе привязки, как раньше. */
  let rig = null;
  if (files.yft)
    try {
      rig = skeletonOfFragment(files.yft);
    } catch {
      rig = null;
    }
  let parsed;
  try {
    parsed = readDrawable(files.ydd, {
      inflateRaw: inflateRawNode,
      kind: "ydd",
      skin: Boolean(rig),
    });
  } catch (error) {
    throw refusal(
      "NPC_MODEL",
      `Модель ${source}.ydd не читается: ${String(error?.message || error)}`,
    );
  }
  /* Файл держит все вещи педа сразу (две-три на часть тела): в кадр идёт по одной на часть — первая, как у «Закрепить вид» (`npc-wardrobe.js`). Пустышка (первая вещь части — четырёхугольник «ничего») остаётся пустой: следующую вещь на её место не ставим. */
  const look = pinnedParts(
    parsed.drawables.map((drawable) => ({
      hash: drawable.hash,
      vertices: drawable.meshes.reduce(
        (sum, mesh) => sum + (mesh.positions?.length || 0) / 3,
        0,
      ),
      shaders: [
        ...new Set(
          drawable.meshes.map((mesh) => mesh.material?.shader).filter(Boolean),
        ),
      ],
      drawable,
    })),
  );
  const picked = look.parts
    .map((part, index) => ({ part, name: look.shown[index] }))
    .filter(({ part }) => part.vertices >= MIN_BODY_VERTICES);
  const parts = picked.map(({ part }) => part);
  if (!parts.length)
    throw refusal("NPC_BODY", "В модели педа не нашлось тела.");
  const dictionary = readTextureDictionary(files.ytd, {
    inflateRaw: inflateRawNode,
  });
  const lookups = new Map();
  const pictureOf = (name) => {
    const key = String(name || "").toLowerCase();
    if (!key) return null;
    if (!lookups.has(key)) {
      const ref = findTexture(key, [dictionary]);
      let picture = null;
      if (ref?.format && ref.complete)
        try {
          picture = {
            ...decodeTextureRef(ref, { maxSize: MAX_TEXTURE }),
            format: ref.format,
          };
        } catch {
          picture = null;
        }
      lookups.set(key, picture);
    }
    return lookups.get(key);
  };
  const glb = await drawableToGlb(
    {
      name: source,
      meshes: parts.flatMap((part) => part.drawable.meshes),
      embeddedTextures: [],
    },
    {
      textureFor: (material, role) => {
        const picture = pictureOf(material?.textures?.[role]);
        if (!picture) return null;
        if (role === "normal")
          return {
            width: picture.width,
            height: picture.height,
            rgba: normalMapRgba(picture.rgba, picture.format),
          };
        return role === "diffuse" ? picture : null;
      },
      materialName: (material) =>
        material?.textures?.diffuse || material?.shader || "npc",
      encodePng: encodePngFast,
      name: source,
      vertexColours: false,
      ...(rig ? { skeleton: rig.skeleton } : {}),
    },
  );
  const sheets = [];
  for (const texture of dictionary)
    if (
      DIFFUSE_SHEET.test(texture.name) &&
      texture.width >= 16 &&
      texture.height >= 16
    )
      sheets.push({
        name: texture.name,
        width: texture.width,
        height: texture.height,
        format: texture.format,
        paintable: PAINT_SHEET.test(texture.name),
      });
  let variation = null;
  if (files.ymt)
    try {
      variation = variationChoices(files.ymt, {
        inflateRaw: (bytes) => zlib.inflateRawSync(bytes),
      });
    } catch {
      variation = null;
    }
  return {
    id: model.id,
    source,
    gender: model.gender,
    glb: glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength),
    parts: parts.map((part) => ({
      hash: part.hash,
      vertices: part.vertices,
      shaders: part.shaders,
    })),
    /* Что стоит в кадре: `<часть>_<номер>` по вещам, и сколько вещей в файле всего (остальные в кадр не идут). */
    shown: picked.map(({ name }) => name).filter(Boolean),
    drawables: parsed.drawables.length,
    bounds: dimensions(parts.map((part) => part.drawable)),
    /* Теги костей скелета педа (`bone_<номер>_<тег>` в GLB): дорожки анимаций называют кости тегами. Пусто — скелета нет, анимации не на чем. */
    tags: rig ? rig.tags : [],
    recolour: { textures: sheets.filter((sheet) => sheet.paintable) },
    sheets,
    variation,
    files: Object.fromEntries(
      NPC_FILE_EXTENSIONS.map((extension) => [
        extension,
        files[extension]?.length ?? 0,
      ]),
    ),
  };
}

/**
 * Скелет и контур педа для «Своей модели» (14.12.2026): кости из `.yft` (имя, тег, родитель, матрица — обычными
 * числами) и контур штатной модели низкой детализации спереди. Чужую модель по ним подгоняет `custom/prepare.js`;
 * контур окно ставит рядом со своим. Только чтение.
 */
export async function readNpcFrame(input, context, stateDir, extra = {}) {
  const gameRoot = gameRootOf(input);
  const reader = await readerFor(gameRoot, stateDir, extra);
  const model = await modelOf(reader, input?.id, {
    gameRoot,
    cacheable: !extra.reader,
  });
  if (!model) throw refusal("NPC_UNKNOWN", "Такого педа нет в списке.");
  const files = await modelFiles(reader, model);
  if (!files.ydd || !files.yft)
    throw refusal("NPC_MISSING", "Файлов этого педа нет в вашей игре.");
  let bones;
  let meshes;
  try {
    bones = readDrawable(files.yft, {
      inflateRaw: inflateRawNode,
    }).drawables.flatMap((drawable) => drawable.bones || []);
    const parsed = readDrawable(files.ydd, {
      inflateRaw: inflateRawNode,
      kind: "ydd",
      lod: "low",
    });
    meshes = parsed.drawables
      .filter((drawable) => {
        const place = placeOfDrawable(drawable);
        return (
          place?.number === 0 &&
          ["head", "uppr", "lowr"].includes(place.component)
        );
      })
      .flatMap((drawable) => drawable.meshes);
  } catch (error) {
    throw refusal(
      "NPC_MODEL",
      `Модель ${model.id} не читается: ${String(error?.message || error)}`,
    );
  }
  if (!bones.length || !meshes.length)
    throw refusal("NPC_BODY", "В модели педа не нашлось тела.");
  return {
    id: model.id,
    gender: model.gender,
    bones: bones.map((bone) => ({
      name: String(bone.name || ""),
      tag: Number(bone.tag),
      parent: bone.parent,
      matrix: Array.from(bone.matrix, Number),
    })),
    silhouette: silhouetteOfMeshes(meshes),
  };
}

/** Размеры записей `update.rpf` по целям заплаток: `{ sizes: { <цель>: байты | null } }`. Только чтение. */
export async function probeNpc(input, context, stateDir, extra = {}) {
  const gameRoot = gameRootOf(input);
  const reader = await readerFor(gameRoot, stateDir, extra);
  const sizes = {};
  for (const target of Array.isArray(input?.targets)
    ? input.targets.slice(0, 16)
    : []) {
    if (
      !/^[a-z0-9_@.\-/]+$/i.test(String(target)) ||
      String(target).includes("..")
    )
      continue;
    sizes[target] =
      (await reader.sizeOf(`update:${target}`).catch(() => null)) ?? null;
  }
  return { sizes };
}

/** Анимация педа: что он играет, стоя без дела, чем её можно заменить и кто ещё в игре играет ту же (сценарии). */
export async function readNpcAnimation(input, context, stateDir, extra = {}) {
  const gameRoot = gameRootOf(input);
  const model = npcModelById(input?.id);
  if (!model) throw refusal("NPC_UNKNOWN", "Такого педа нет в списке.");
  if (!model.idle) return { id: model.id, idle: null, sources: [], users: [] };
  const reader = await readerFor(gameRoot, stateDir, extra);
  return {
    id: model.id,
    idle: {
      dictionary: model.idle.dictionary,
      name: humanizeAnimation(model.idle.dictionary.replace(/\.ycd$/, ""), ""),
    },
    sources: await animationSources(reader, model),
    users: await scenarioUsers(reader, model.idle.clipSet),
  };
}

/* Версия дорожки NPC в ключе кэша: другая — снимается заново. */
const NPC_TRACK_BUILD = "n1";

/**
 * Дорожка анимации педа для кадра окна: `{ id, dictionary, own, track }`. `source` — словарь `amb@world_human_…@base.ycd` из архива `clip_amb@.rpf`
 * (клип `base`; та самая анимация, что уйдёт в игру вместо стоячей); без него — то, что пед играет сам, стоя без дела (`model.idle`).
 * У педа без стоячей анимации в каталоге — покой свободного персонажа того же пола (`idle-track.js`): все люди игры стоят на одном скелете, а в позе
 * привязки (руки в стороны) пед не стоит. `track` — `{ fps, duration, frames, tags, rotations, mover }`: повороты костей по кадрам, как у окна «Анимации».
 * Только чтение: игра и файлы человека не меняются.
 */
export async function readNpcTrack(input, context, stateDir, extra = {}) {
  const gameRoot = gameRootOf(input);
  const model = npcModelById(input?.id);
  if (!model) throw refusal("NPC_UNKNOWN", "Такого педа нет в списке.");
  const source = String(input?.source || "").toLowerCase();
  if (source && !animationFits(model, source))
    throw refusal("NPC_ANIMATION", "Эта анимация не подходит этому педу.");
  const tools = {
    ...clothingArchiveTools(stateDir),
    ...(extra.tools || {}),
  };
  const dictionary = source || model.idle?.dictionary || "";
  if (!dictionary) {
    const { readIdleTrack } = await idleModule();
    return {
      id: model.id,
      dictionary: "",
      own: true,
      track: await readIdleTrack(
        { gameRoot, gender: model.gender },
        stateDir,
        context,
        tools,
      ),
    };
  }
  const { bakeTrack, dictionaryFile, readCachedTrack, writeCachedTrack } =
    await trackModule();
  const key = `npc:${NPC_TRACK_BUILD}:${dictionary}`;
  const entry = {
    source: "game",
    archive: AMBIENT_CLIP_ARCHIVE.label,
    entry: `${AMBIENT_CLIP_ARCHIVE.nested}/${dictionary}`,
    clip: source ? "base" : model.idle.clip,
  };
  const cached = await readCachedTrack(stateDir, gameRoot, key);
  if (cached) return { id: model.id, dictionary, own: !source, track: cached };
  const file = await dictionaryFile(
    entry,
    { gameRoot, stateDir },
    context,
    tools,
  );
  /* Без корневого движения: пед стоит на месте, а копия словаря с ним — перепаковка и лишние байты в кэше. */
  const baked = await bakeTrack(file, entry.clip, context, tools, {
    travel: false,
  });
  const track = { ...baked, mover: baked.mover || new Float32Array(0) };
  delete track.travel;
  await writeCachedTrack(stateDir, gameRoot, key, track).catch(() => {});
  return { id: model.id, dictionary, own: !source, track };
}
