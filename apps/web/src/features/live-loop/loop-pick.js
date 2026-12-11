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
 * @returns {{ entry: object|null, weapon: string, view: string|undefined, distance: string|undefined, choices: { weapons: string[], views: string[], distances: string[] } }}
 */
export function pickLoop(all, { weaponGroups = null, weapon = "", view: wantedView, distance: wantedDistance } = {}) {
  const gun = pickWeaponGroup(all, { modGroups: weaponGroups, wanted: weapon });
  const { views } = loopChoices(gun.entries);
  const view = chooseView(wantedView || undefined, views);
  const { distances } = loopChoices(gun.entries, { view });
  const distance = chooseDistance(wantedDistance || undefined, distances);
  const entry = gun.entries.find((item) => viewOf(item) === view && (!distance || item.distance === distance)) || null;
  return { entry, weapon: gun.group, view, distance, choices: { weapons: gun.groups, views, distances } };
}
