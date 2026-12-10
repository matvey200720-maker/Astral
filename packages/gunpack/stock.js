// Штатные стволы ганпака: ствол — копия игры, только когда все его файлы модели
// и текстур по хэшу содержимого есть в базе чистой игры.
import { shotFiles } from "./roles.js";

const SHAPE_ROLES = new Set(["model", "model-hi", "texture", "texture-hi"]);

// Модели и текстуры игры — ресурсы RSC7: хэш снимается по распакованному телу.
// Каждому вызову hashEntry — свой объект настроек.
const resourceOptions = () => ({ resource: true });

// Что сверять: свои модели и текстуры, а без них — одна отделка (_luxe, _camoN).
function comparedFiles(weapon) {
  const list = weapon.files || [];
  if (!Array.isArray(list)) throw new TypeError("Файлы ствола должны быть списком.");
  const shape = list.filter((entry) => SHAPE_ROLES.has(entry.role));
  return shape.length > 0 ? shape : shotFiles(weapon);
}

// Ствол штатный? Файлы читаются по очереди; первый чужой хэш останавливает чтение.
async function isGameCopy(files, { read, hashEntry, stock }) {
  for (const entry of files) {
    const hash = hashEntry(await read(entry.path), resourceOptions());
    if (!stock.has(hash)) return false;
  }
  return true;
}

export async function stockModels(variant, { read, hashEntry, stock } = {}) {
  const models = new Set();
  const baseReady = Boolean(stock?.size) && typeof hashEntry === "function";
  if (!baseReady) return models;

  const base = { read, hashEntry, stock };
  for (const weapon of variant?.weapons || []) {
    const files = comparedFiles(weapon);
    if (files.length > 0 && (await isGameCopy(files, base))) models.add(weapon.model);
  }
  return models;
}

/*
 * Побайтный повтор внутри варианта (04.12.2026, REFLEX GUN PACK: `w_ar_specialcarbinemk2` — те же байты, что `w_ar_specialcarbine`): автор положил одну модель
 * в два места. Ствол, чьи файлы модели и текстур по хэшу содержимого те же, что у ствола выше по списку, — тот же скин второй раз. Ответ — модель повтора → модель,
 * которую он повторяет; без `hashEntry` сверять нечем — пусто.
 */
export async function repeatedModels(variant, { read, hashEntry } = {}) {
  const repeats = new Map();
  if (typeof hashEntry !== "function") return repeats;
  const firstOf = new Map();
  for (const weapon of variant?.weapons || []) {
    if (weapon.kind === "parts") continue;
    const files = comparedFiles(weapon);
    if (files.length === 0) continue;
    const prints = [];
    for (const entry of files) prints.push(`${entry.role}:${hashEntry(await read(entry.path), resourceOptions())}`);
    const key = prints.sort().join("|");
    const first = firstOf.get(key);
    if (first && first !== weapon.model) repeats.set(weapon.model, first);
    else firstOf.set(key, weapon.model);
  }
  return repeats;
}
