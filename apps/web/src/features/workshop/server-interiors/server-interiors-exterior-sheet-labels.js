/*
 * «Интерьеры серверов», снаружи: человеческие имена листов здания игры (27.11.2026). Материалы мира названы по-технически (`ch3_12_casinosign_01`,
 * `ls_dlc_vw_casino_gate_d`); имя собирается из известных слов (казино, ворота, окно, земля…) и номера, без служебных приставок.
 * Слова — русские данные, перевод — словарём окна в месте отрисовки (`tr`). Ни одного известного слова — имя остаётся как есть.
 */
import { tr } from "../../../locales/ui.js";

/* Английский корень в имени материала → русское слово; длинные корни раньше коротких. */
const WORDS = Object.freeze([
  ["carpark", "парковка"],
  ["parking", "парковка"],
  ["casino", "казино"],
  ["cassino", "казино"],
  ["window", "окно"],
  ["glass", "стекло"],
  ["ground", "земля"],
  ["gate", "ворота"],
  ["door", "дверь"],
  ["sign", "вывеска"],
  ["lettering", "буквы"],
  ["wall", "стена"],
  ["roof", "крыша"],
  ["tile", "плитка"],
  ["floor", "пол"],
  ["grass", "трава"],
  ["metal", "металл"],
  ["concrete", "бетон"],
  ["marble", "мрамор"],
  ["wood", "дерево"],
  ["plant", "растение"],
  ["bush", "куст"],
  ["tree", "дерево"],
  ["palm", "пальма"],
  ["road", "дорога"],
  ["asphalt", "асфальт"],
  ["fence", "ограда"],
  ["rail", "перила"],
  ["pool", "бассейн"],
  ["water", "вода"],
  ["sand", "песок"],
  ["dirt", "грунт"],
  ["rock", "камень"],
  ["stone", "камень"],
  ["brick", "кирпич"],
  ["carpet", "ковёр"],
  ["neon", "неон"],
  ["light", "свет"],
  ["lamp", "лампа"],
  ["emissive", "свечение"],
  ["tower", "башня"],
  ["terrace", "терраса"],
  ["facade", "фасад"],
  ["column", "колонна"],
  ["stairs", "лестница"],
  ["bench", "скамья"],
  ["curb", "бордюр"],
  ["pave", "тротуар"],
]);

const NOISE =
  /^(?:ch\d+|\d+|rsn|mc|hei|vw|dlc|ls|jd|gz|km|ag|im|hw\d+|rk|bj|bh\d+|am|ap\d+|v|a|b|c|d|em|dt|ml)$/;

/** Имя листа здания по-человечески (русская строка словаря) или пустая строка, если известных слов нет. */
export function exteriorSheetLabelRu(name) {
  const lower = String(name || "").toLowerCase();
  const found = [];
  for (const [root, word] of WORDS) {
    if (lower.includes(root) && !found.includes(word)) found.push(word);
  }
  if (!found.length) return "";
  const number = lower
    .split(/[_\s.-]+/)
    .filter((part) => /^\d{2,4}$/.test(part) && !NOISE.test(part))
    .pop();
  return number ? `${found.join(" ")} ${number}` : found.join(" ");
}

/** Имя листа снаружи на языке окна: каждое слово — через словарь. Пустая строка — имя оставляют техническим. */
export function exteriorSheetLabel(name) {
  const ru = exteriorSheetLabelRu(name);
  if (!ru) return "";
  const text = ru
    .split(" ")
    .map((part) => (/^\d+$/.test(part) ? part : tr(part)))
    .join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
