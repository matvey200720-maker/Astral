import { tr } from "../../locales/ui.js";
import { burstPlanOfWeapons } from "./sound-burst.js";
import { isSoundMod, soundPackMembers, soundRow } from "./sound-packs.js";

/*
 * Какой звук играет полоска голоса на карточке звукового мода (владелец, 05.12.2026: «все звуки в одном стиле» — плитка каталога и лента
 * «Подборка модов» показывают звук той же полоской, что и большой кадр страницы мода). У пака — найденный поиском звук, иначе первый звук
 * его состава со своим файлом; у одиночного звука — его первый файл. Очередь выстрелов — в темпе стволов звука (`burstPlanOfWeapons`).
 * Не звуковой мод или играть нечего — `null`: карточка рисует обложку, как раньше.
 */
// Подпись полоски — стволы звука на языке окна (нет перевода — название из каталога), без стволов — имя самого звука.
const playable = (one) => {
  const row = soundRow(one);
  if (!row.sound) return null;
  const guns = row.weapons.map(({ name, catalog }) => tr(name) || catalog).filter(Boolean).join(", ");
  return {
    url: row.sound.url,
    label: guns || row.sound.title || row.sound.name || one.name,
    burst: burstPlanOfWeapons(row.weapons),
  };
};

export function cardSoundOf(mod, mods, hitId = "") {
  if (!isSoundMod(mod)) return null;
  const members = soundPackMembers(mod, mods);
  const hit = hitId ? members.find((one) => one.id === hitId) : null;
  for (const one of [hit, mod, ...members]) {
    const found = one ? playable(one) : null;
    if (found) return found;
  }
  return null;
}
