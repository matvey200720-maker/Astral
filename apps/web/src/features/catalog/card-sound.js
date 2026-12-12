import { tr } from "../../locales/ui.js";
import { soundPackProfile } from "./sound-pack-profile.js";

/*
 * Какой звук играет полоска голоса на карточке звукового мода (владелец, 05.12.2026: «все звуки в одном стиле» — плитка каталога и лента
 * «Подборка модов» показывают звук той же полоской, что и большой кадр страницы мода). У пака — найденный поиском звук, иначе звук
 * одного и того же ствола у всех паков (`soundPackProfile`: карабин, штурмовая, пистолет…), чтобы волны плиток были сравнимы, а не «первый
 * попавшийся звук у каждого» (владелец 12.12.2026: «все плитки одинаковые»); у одиночного звука — его первый файл. Очередь выстрелов —
 * в темпе стволов звука. Не звуковой мод или играть нечего — `null`: карточка рисует обложку, как раньше. `profile` — паспорт пака для плитки.
 */
// Подпись полоски — стволы звука на языке окна (нет перевода — название из каталога), без стволов — имя самого звука.
const labelOf = (part) => {
  const guns = part.row.weapons.map(({ name, catalog }) => tr(name) || catalog).filter(Boolean).join(", ");
  return guns || part.row.sound?.title || part.row.sound?.name || part.mod.name;
};

export function cardSoundOf(mod, mods, hitId = "") {
  const profile = soundPackProfile(mod, mods, hitId);
  if (!profile) return null;
  const { signature } = profile;
  return { url: signature.url, label: labelOf(signature), burst: signature.burst, profile };
}
