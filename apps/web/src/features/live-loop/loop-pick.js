/*
 * Какую петлю показать из записей режима (и кости): сначала оружие, потом ракурс и расстояние (`docs/fx-loops.md`). Одна функция на редакторы, «Полный
 * предпросмотр», карточку (`useFxLoop`) и прогрев (`loop-warm.js`): прогревается ровно то, что откроется.
 *
 * Оружие — группой (`packages/fx-loops/weapon-groups.js`): берётся запись группы мода; записи нужной группы в наборе нет — запасная `rifle`. Вкладки
 * (`choices.weapons`) — только группы мода со своей записью: чужой ствол под вкладкой не показывается.
 */
import { loopChoices, viewOf } from "@modovik/fx-loops/format.js";
import { pickWeaponGroup } from "@modovik/fx-loops/weapon-groups.js";
import { chooseDistance, chooseView } from "../workshop/fx-frame/useFxScene.js";

/**
 * @param {object[]} all — записи манифеста одного режима (`loopSource().list`)
 * @param {{ weaponGroups?: string[]|null, weapon?: string, view?: string, distance?: string }} [wanted] — `weaponGroups`: группы оружия мода (`null` —
 *   любое оружие); `weapon`: выбранная вкладка (группа)
 * @returns {{ entry: object|null, weapon: string, view: string|undefined, distance: string|undefined, choices: { weapons: string[], views: string[], distances: string[], allViews: string[], allDistances: string[] } }}
 */
/**
 * Оси строки выбора по записям `all` всех зон, что можно выбрать (`useFxLoop` `axisBones`): стволы, ракурсы и расстояния, что бывают хоть при каком выборе.
 * Строка держит по ним постоянный состав кнопок (`FxLoopStage`, `steadyOptions`): «В голову» у мода без записи пистолета в голову не убирает вкладку пистолета,
 * а делает её неактивной (17.12.2026, «ряд прыгает»).
 * @returns {{ weapons: string[], views: string[], distances: string[] }}
 */
export function loopAxes(all, { weaponGroups = null } = {}) {
  const { choices } = pickLoop(all, { weaponGroups });
  return { weapons: choices.weapons, views: choices.allViews, distances: choices.allDistances };
}

export function pickLoop(all, { weaponGroups = null, weapon = "", view: wantedView, distance: wantedDistance } = {}) {
  const gun = pickWeaponGroup(all, { modGroups: weaponGroups, wanted: weapon });
  const { views } = loopChoices(gun.entries);
  const view = chooseView(wantedView || undefined, views);
  const { distances } = loopChoices(gun.entries, { view });
  /*
   * Все ракурсы и расстояния, что бывают у стволов мода при любом выборе: строка выбора держит их места постоянными (`FxLoopStage`, `steadyOptions`), а не
   * теряет группу на пистолете или на виде от лица жертвы (17.12.2026, «прыгает»).
   */
  const every = gun.groups.flatMap((group) => (group === gun.group ? gun.entries : pickWeaponGroup(all, { modGroups: weaponGroups, wanted: group }).entries));
  const { views: allViews, distances: allDistances } = loopChoices(every.length ? every : gun.entries);
  const distance = chooseDistance(wantedDistance || undefined, distances);
  const entry = gun.entries.find((item) => viewOf(item) === view && (!distance || item.distance === distance)) || null;
  return { entry, weapon: gun.group, view, distance, choices: { weapons: gun.groups, views, distances, allViews, allDistances } };
}
