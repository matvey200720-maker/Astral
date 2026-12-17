/*
 * Черновик проекта сжатым, когда хранилище окна переполнено (16.12.2026).
 *
 * Черновик — полная копия проекта для восстановления после сбоя, их до четырёх, и читает их
 * один модуль (`storage.js`). Модули проекта в самом списке проектов сжимать нельзя: тот ключ
 * читают напрямую библиотека, обложки и «Мои работы». Поэтому сжимаем здесь: крупный модуль
 * (`modules[id]` от `PACK_MODULE_FROM` знаков) ложится как `{ "$packed": "z1:" + base64(deflate(UTF-8)) }`
 * — тот же вид, что у снимка «Моих работ» (`packWorkState`, `features/workshop/works/workshop-works.js`).
 * Читаются оба вида; наружу проект всегда выходит развёрнутым.
 *
 * Сжимаем только при нехватке места: deflate мегабайтного модуля — десятки миллисекунд, а черновик
 * пишется при каждой правке.
 */

import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

const PACKED_MARK = "z1:";
const PACKED_KEY = "$packed";
/* Модуль короче этого сжимать не стоит: выигрыш — единицы килобайт, а разворачивать его при каждом чтении. */
export const PACK_MODULE_FROM = 16 * 1024;

const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function toBase64(bytes) {
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

function fromBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let at = 0; at < binary.length; at += 1)
    bytes[at] = binary.charCodeAt(at);
  return bytes;
}

const isPackedModule = (value) =>
  isObject(value) &&
  typeof value[PACKED_KEY] === "string" &&
  value[PACKED_KEY].startsWith(PACKED_MARK);

/** Проект со сжатыми крупными модулями; сжимать нечего — тот же проект. */
export function packProjectModules(project) {
  const modules = project?.modules;
  if (!isObject(modules)) return project;
  let changed = false;
  const next = {};
  for (const [id, value] of Object.entries(modules)) {
    const text =
      isObject(value) && !isPackedModule(value) ? JSON.stringify(value) : "";
    if (text.length >= PACK_MODULE_FROM) {
      next[id] = {
        [PACKED_KEY]:
          PACKED_MARK + toBase64(deflateSync(strToU8(text), { level: 6 })),
      };
      changed = true;
    } else next[id] = value;
  }
  return changed ? { ...project, modules: next } : project;
}

/** Проект с развёрнутыми модулями; битый сжатый модуль — исключение (читающий решает, что с ним делать). */
export function unpackProjectModules(project) {
  const modules = project?.modules;
  if (!isObject(modules) || !Object.values(modules).some(isPackedModule))
    return project;
  const next = {};
  for (const [id, value] of Object.entries(modules)) {
    next[id] = isPackedModule(value)
      ? JSON.parse(
          strFromU8(
            inflateSync(
              fromBase64(value[PACKED_KEY].slice(PACKED_MARK.length)),
            ),
          ),
        )
      : value;
  }
  return { ...project, modules: next };
}
