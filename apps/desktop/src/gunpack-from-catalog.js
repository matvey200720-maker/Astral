import { createHash } from "node:crypto";
import { downloadSignedPackage } from "@modovik/install-engine";
import { weaponAttachPoints } from "@modovik/rpf-inspector/weapon-attachments";
import { defaultMagazineModel, weaponByModel } from "@modovik/rpf-inspector/weapon-identity";
import path from "node:path";
import * as fsp from "node:fs/promises";

/*
 * «Взять в «Мои паки»» ствола каталога. С 07.12.2026 (слово владельца: «выбрать из другого ганпака» — пулемёт на карабин) ствол можно взять ПОД ДРУГОЙ ствол
 * игры: `input.as = { from, to }` — модель донора (`w_mg_combatmg`) и ствол, на который он встаёт (`w_ar_carbinerifle`). Файлы донора переименовываются под цель
 * (`w_mg_combatmg.ydr` → `w_ar_carbinerifle.ydr`, `_hi.ydr`, `.ytd`, `+hi.ytd`), и пак в студии — обычный пак карабина: красится, вшивает обвесы и ставится
 * общим путём ствола пака, без своего пути установки. Внутри файлов ничего не меняется: скелет донора (рукоять `Gun_GripR`, кости обвесов `WAP*`) остаётся
 * его, поэтому в руках модель держится так, как её держит автор; имена текстур в .ydr и в .ytd — донора и сходятся между собой, а словарь текстур игра
 * ищет по имени модели (`w_ar_carbinerifle.ytd`).
 *
 * Магазин. Штатный магазин игра вешает на кость `WAPClip` всегда, и это магазин ЦЕЛИ (`w_ar_carbinerifle_mag1`). Чтобы на пулемёте не висел магазин карабина:
 *  1) магазин донора из пакета переименовывается в магазин цели;
 *  2) нет его в пакете — штатный магазин донора берётся из игры игрока (`deps.gameParts`) и тоже переименовывается;
 *  3) у донора в игре магазина-обвеса нет вовсе (помповый дробовик, тазер: в таблице его обвесов нет места `WAPClip`) — магазин цели из игры кладётся
 *     без треугольников (`hideMagazineModel`, как у своей .glb): модель донора целая и без него, а магазину цели на ней негде висеть;
 *  4) игры нет или чтение не вышло — магазин цели остаётся штатным, ответ говорит об этом (`magazine: "stock"`), окно пишет словами.
 */

const CATALOG_DIR = "gunpacks-catalog";
const PARTIAL_SUFFIX = ".partial";
const KEY_LENGTH = 24;
const TITLE_LIMIT = 80;
const ID_LENGTH = [1, 96];
const MODEL_EXTENSIONS = ".ydr .ytd .yft .rpf".split(" ");
const WEAPON_MODEL = /^w_[a-z]{2}_[a-z0-9_]{1,60}$/;
/* Продолжение имени после модели: расширение, `_hi`, `+hi`, `_mag1`… */
const AFTER_STEM = /^[._+]/;
const WIPE = { recursive: true, force: true };

// Символы, которые остаются в имени папки; всё остальное — разрыв (один пробел).
const TITLE_CHAR = new RegExp("[\\p{L}\\p{N}_+.,()'&-]", "u");
const ID_HEAD = new RegExp("[A-Za-z0-9]");
const ID_BODY = new RegExp("^[A-Za-z0-9._-]*$");
const LEADING_DOTS = new RegExp("^\\.+");

const refusal = (code, message) => Object.assign(new Error(message), { code });

// Уборка, которая не обязательна: любой сбой молча проглатывается.
const quietly = async (work) => {
  try {
    await work();
  } catch {
    // хвост можно оставить
  }
};

const textField = (source, key) => String(source?.[key] || "");

function readIdentity(input) {
  const manifest = input?.manifest;
  const [id, version] = ["id", "version"].map((key) => textField(manifest, key));
  const idRules = [
    () => id.length >= ID_LENGTH[0],
    () => id.length <= ID_LENGTH[1],
    () => ID_HEAD.test(id[0]),
    () => ID_BODY.test(id),
  ];
  if (version === "" || !idRules.every((rule) => rule())) {
    throw refusal("GUNPACK_CATALOG", "У этого ствола каталога нет пакета.");
  }
  return { id, version };
}

/* Есть ли у ствола в игре магазин-обвес: место `WAPClip` в таблице его обвесов. */
const hasClip = (model) => weaponAttachPoints(model).some((point) => String(point.bone).toLowerCase() === "wapclip");

/** Под какой ствол взять донора: `{ from, to, fromMag, toMag, fromClip }` или `null` — ствол берётся под своим именем. */
function readRename(input) {
  const as = input?.as;
  if (as == null) return null;
  const [from, to] = ["from", "to"].map((key) => String(as?.[key] || "").trim().toLowerCase());
  if (!WEAPON_MODEL.test(from) || !WEAPON_MODEL.test(to) || !weaponByModel(to)) {
    throw refusal("GUNPACK_CATALOG_AS", "Этот ствол Astral не знает — модель на него не поставить.");
  }
  if (from === to) return null;
  return { from, to, fromMag: defaultMagazineModel(from), toMag: defaultMagazineModel(to), fromClip: hasClip(from) };
}

/**
 * Имя файла донора под целью; `null` — файл не нужен (магазин донора у цели без магазина). Чужие файлы (обвесы `w_at_*`) — как есть.
 * Штатный магазин сверяется по таблице магазинов раньше модели: у части стволов он зовётся не `<ствол>_mag1`.
 */
export function renamedForTarget(name, rename) {
  if (!rename) return name;
  const lower = String(name).toLowerCase();
  const starts = (stem) => Boolean(stem) && lower.startsWith(stem) && AFTER_STEM.test(lower.slice(stem.length));
  if (starts(rename.fromMag)) return rename.toMag ? rename.toMag + lower.slice(rename.fromMag.length) : null;
  if (starts(rename.from)) return rename.to + lower.slice(rename.from.length);
  return name;
}

// Название из имени ствола: отрезки допустимых знаков через один пробел, без точек в начале.
function folderTitle(raw, fallback) {
  const marked = [...String(raw || "")].map((ch) => (TITLE_CHAR.test(ch) ? ch : "\n"));
  const title = marked.join("").split("\n").filter(Boolean).join(" ").replace(LEADING_DOTS, "");
  return title.slice(0, TITLE_LIMIT) || fallback;
}

const isPresent = (target) =>
  Promise.resolve()
    .then(() => fsp.stat(target))
    .then(
      () => true,
      () => false,
    );

const isModelName = (name) => {
  const folded = name.toLowerCase();
  return MODEL_EXTENSIONS.some((ext) => folded.endsWith(ext));
};

// Имя занимается первым файлом; повтор без учёта регистра пропускается.
const claimName = (taken, name) => {
  const before = taken.size;
  taken.add(name.toLowerCase());
  return taken.size > before;
};

const isInstallable = (item) => item?.source && item.action !== "delete";

async function downloadModels(input, deps, rename) {
  const { manifest } = input;
  const download = deps.download || downloadSignedPackage;
  const request = {
    manifest,
    baseUrl: String(input.baseUrl || ""),
    publicKey: deps.publicKey,
    stateDir: deps.stateDir,
    downloadsDir: deps.downloadsDir || null,
    allowInsecureLocalhost: Boolean(deps.allowInsecureLocalhost),
    allowedHosts: deps.allowedHosts ?? null,
    onProgress: deps.onProgress || null,
  };
  const downloaded = await download(request);
  const root = path.resolve(downloaded.packageRoot);
  const taken = new Set();
  // Выбранный список — как есть: у не-массива `.filter` даёт TypeError платформы.
  const candidates = (downloaded.manifest?.files || manifest.files || []).filter(isInstallable);
  const models = candidates.flatMap((item) => {
    const from = path.resolve(root, item.source);
    const name = renamedForTarget(path.basename(String(item.entry || item.source)), rename);
    const wanted = Boolean(name) && from.startsWith(root + path.sep) && isModelName(name) && claimName(taken, name);
    return wanted ? [{ from, name }] : [];
  });
  if (!models.length) throw refusal("GUNPACK_CATALOG_EMPTY", "В пакете этого мода нет моделей оружия.");
  return models;
}

async function copyInto(partial, models) {
  for (const model of models) {
    if (model.bytes) await fsp.writeFile(path.join(partial, model.name), model.bytes);
    else await fsp.copyFile(model.from, path.join(partial, model.name));
  }
}

/* Файлы магазина из игры игрока: `[{ name, bytes }]`, пусто — не вышло (игры нет, ствол неполный). */
async function gameMagazine(input, deps, model, magazine) {
  if (!deps.gameParts || !input.gameRoot || !magazine) return [];
  const request = { gameRoot: String(input.gameRoot), model, parts: [{ bone: "WAPClip", component: { model: magazine } }] };
  const files = await Promise.resolve()
    .then(() => deps.gameParts(request))
    .catch(() => []);
  return (Array.isArray(files) ? files : []).filter((file) => file?.bytes && isModelName(String(file.name || "")));
}

/**
 * Магазин цели у взятого донора (см. шапку): `{ files, magazine }` — что дописать в папку пака и откуда магазин.
 * `pack` — магазин донора из пакета, `game` — магазин донора из игры, `hidden` — магазин цели спрятан, `stock` — остался штатный цели, `none` — у цели магазина нет.
 */
async function targetMagazine(input, deps, rename, models) {
  if (!rename?.toMag) return { files: [], magazine: "none" };
  if (models.some((model) => model.name.startsWith(`${rename.toMag}.`))) return { files: [], magazine: "pack" };
  if (rename.fromMag && rename.fromClip) {
    const taken = new Set(models.map((model) => model.name));
    const files = (await gameMagazine(input, deps, rename.from, rename.fromMag)).flatMap((file) => {
      const name = renamedForTarget(path.basename(file.name), rename);
      return name && !taken.has(name) && claimName(taken, name) ? [{ name, bytes: file.bytes }] : [];
    });
    return files.some((file) => file.name.startsWith(`${rename.toMag}.`)) ? { files, magazine: "game" } : { files: [], magazine: "stock" };
  }
  const own = (await gameMagazine(input, deps, rename.to, rename.toMag)).find((file) => path.basename(file.name).toLowerCase() === `${rename.toMag}.ydr`);
  const hide = deps.hideMagazine || (async (bytes) => (await import("./weapon-own-model.js")).hideMagazineModel(bytes));
  const hidden = own ? await Promise.resolve(hide(own.bytes)).catch(() => null) : null;
  return hidden?.bytes ? { files: [{ name: `${rename.toMag}.ydr`, bytes: hidden.bytes }], magazine: "hidden" } : { files: [], magazine: "stock" };
}

const magazineNote = (folder) => path.join(path.dirname(folder), "magazine.txt");

async function placeModels(folder, models, extra = null) {
  const partial = folder + PARTIAL_SUFFIX;
  await fsp.rm(partial, WIPE);
  await fsp.mkdir(partial, { recursive: true });
  try {
    await copyInto(partial, models);
    if (extra) await copyInto(partial, extra.files);
    /* Откуда магазин — при повторном «взять» папка уже есть, и ответ должен сказать то же, что в первый раз. Рядом с папкой пака, а не в ней: студия читает папку целиком. */
    if (extra) await fsp.writeFile(magazineNote(folder), extra.magazine);
    await fsp.rename(partial, folder);
  } catch (error) {
    await quietly(() => fsp.rm(partial, WIPE));
    throw error;
  }
}

async function openInStudio(deps, folder) {
  try {
    return await deps.studio.open({ paths: [folder], onProgress: deps.onProgress });
  } catch (error) {
    if (error?.code === "GUNPACK_NO_WEAPONS") await fsp.rm(path.dirname(folder), WIPE);
    throw error;
  }
}

/* Донор под другим стволом — своя папка: тот же ствол, взятый под своим именем, остаётся отдельным паком. */
const catalogKey = (id, version, rename) =>
  createHash("sha256")
    .update(rename ? `${id}@${version}>${rename.to}` : `${id}@${version}`)
    .digest("hex")
    .slice(0, KEY_LENGTH);

const MAGAZINE_STATES = new Set(["pack", "game", "hidden", "stock", "none"]);

async function placedMagazine(folder) {
  const text = await fsp.readFile(magazineNote(folder), "utf8").catch(() => "");
  return MAGAZINE_STATES.has(text.trim()) ? text.trim() : "stock";
}

export async function takeCatalogWeapon(input, deps) {
  const { id, version } = readIdentity(input);
  const rename = readRename(input);
  const folder = path.join(deps.stateDir, CATALOG_DIR, catalogKey(id, version, rename), folderTitle(input.name, id));

  if (!(await isPresent(folder))) {
    const models = await downloadModels(input, deps, rename);
    if (rename && !models.some((model) => model.name.startsWith(`${rename.to}.`))) {
      throw refusal("GUNPACK_CATALOG_AS", "В пакете этого мода нет модели ствола — поставить её на другой ствол нечего.");
    }
    await placeModels(folder, models, rename ? await targetMagazine(input, deps, rename, models) : null);
  }
  const pack = { ...(await openInStudio(deps, folder)), catalogId: id };
  if (!rename) return pack;
  return { ...pack, donor: { from: rename.from, to: rename.to, magazine: await placedMagazine(folder) } };
}
