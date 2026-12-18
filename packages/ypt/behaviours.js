/*
 * Раздвоенные поведения частиц в словаре эффектов (17.12.2026).
 *
 * У правила частиц пять списков поведений: «все» и четыре списка этапов, и этапы ссылаются на те же поведения, что список «все». Список свойств
 * поведения (кадры размера, цвета, скорости) указывает внутрь самого поведения. Помощник RPF до правки `YptBehaviourTwins.cs` мог прочитать поведение
 * дважды и записать его так же: список «все» держит один экземпляр, этапы — второй, а свойства первого ведут внутрь второго. С таким ядром GTA V
 * закрывается на загрузке сюжета. Здесь это видно по байтам, без помощника: набор с такой частью сборщик не выпускает.
 */
import { openResource, pointerAt, readCString, readPointerList, YPT_VERSION_LEGACY } from "./resource.js";

const PARTICLE_DICTIONARY = 0x38;
const DICTIONARY_LIST = 0x30;
const PARTICLE_NAME = 0x120;
const ALL_BEHAVIOURS = 0x128;
const PHASE_BEHAVIOURS = Object.freeze([0x138, 0x148, 0x158, 0x168]);
const BEHAVIOUR_KIND = 0x8;
const BEHAVIOUR_PROPS = 0x10;

/* Элементы списка указателей: смещения в данных, -1 — указатель наружу. */
function listed(resource, offset) {
  const { entries, count } = readPointerList(resource, offset);
  const from = resource.at(entries);
  return from < 0 ? [] : Array.from({ length: count }, (_, index) => pointerAt(resource, from + index * 8));
}

/**
 * Раздвоенные поведения словаря эффектов (Legacy, байты `*.ypt`): `[{ particle, kind, why }]`, пусто — словарь здоров. `kind` — хэш вида поведения,
 * `why`: `phase` — поведение этапа не из списка «все», `props` — свойство указывает внутрь другого поведения того же правила или мимо поведений.
 */
export function splitYptBehaviours(input) {
  const resource = openResource(input);
  if (resource.version !== YPT_VERSION_LEGACY) throw new Error(`Словарь эффектов версии ${resource.version} не поддерживается; ожидается Legacy 68.`);
  const root = resource.at(resource.root);
  const dictionary = root < 0 ? -1 : pointerAt(resource, root + PARTICLE_DICTIONARY);
  if (dictionary < 0) return [];
  const found = [];
  for (const particle of listed(resource, dictionary + DICTIONARY_LIST)) {
    if (particle < 0) continue;
    const all = listed(resource, particle + ALL_BEHAVIOURS).filter((at) => at >= 0);
    const phases = [...new Set(PHASE_BEHAVIOURS.flatMap((offset) => listed(resource, particle + offset)))].filter((at) => at >= 0);
    const starts = [...new Set([...all, ...phases])].sort((left, right) => left - right);
    /* Чьё свойство: поведение, которое начинается последним перед ним. */
    const ownerOf = (at) => starts.findLast((start) => start <= at) ?? -1;
    const note = (at, why) =>
      found.push({
        particle: readCString(resource, resource.view.getBigUint64(particle + PARTICLE_NAME, true)) ?? "",
        kind: resource.view.getUint32(at + BEHAVIOUR_KIND, true).toString(16),
        why,
      });
    for (const at of phases) if (!all.includes(at)) note(at, "phase");
    for (const at of all) if (listed(resource, at + BEHAVIOUR_PROPS).some((prop) => prop < 0 || ownerOf(prop) !== at)) note(at, "props");
  }
  return found;
}
