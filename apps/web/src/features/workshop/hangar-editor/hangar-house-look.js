/*
 * Мастерская ангара — «Дом» внутри ангара: облик дома в кадре.
 * Договор крючка (общий у частей А, Б): `(project, info, look) → look` — облик материала кадра после предыдущих частей; `info` — материал сцены (`sheet`, `group`, `colour`).
 *
 * Тон листа — та же арифметика, что у установщика: цвет и опорная яркость листа даёт `hangarHouseSheetLook` договора (`hangar-house.js`). Чистки листа нет ни здесь, ни у установщика
 * (`look.clean === false`): у блоков и стекла дома нет ржавчины стен ангара, рисунок штатного листа остаётся целиком. Листы дома в кадре — материалы нутра без группы: штатный облик у них
 * «как есть», тон кладёт этот крючок. Цоколь «Снаружи» (тот же лист `im_wall_brick_38` в модели корпуса, группа outside) сюда не попадает: его красит облик «Снаружи».
 */
import { HANGAR_CLEAN_LOOK } from "@modovik/climb-contract/recolor/hangar-clean";
import { hangarHouseRoofSheet, hangarHouseSheetLook } from "@modovik/climb-contract/recolor/hangar-house";

/* Быстрые цвета стен дома: светлые, тёплые и яркие. */
export const HANGAR_HOUSE_WALLS_SWATCHES = Object.freeze(["#bebcb6", "#e9ecef", "#8d949c", "#3d4a5c", "#1b1d22", "#7a7457", "#a4161a", "#1f5fae", "#3f6b4f", "#f2c200"]);
/* Быстрые цвета крыши: штатный цвет гофры первым, серые, тёмные и яркие. */
export const HANGAR_HOUSE_ROOF_SWATCHES = Object.freeze(["#b6bfb8", "#8d949c", "#3d4a5c", "#1b1d22", "#7a7457", "#a4161a", "#1f5fae", "#3f6b4f", "#f2c200"]);
/* Быстрые цвета окон: голубые, серые и тёмные. */
export const HANGAR_HOUSE_WINDOWS_SWATCHES = Object.freeze(["#7f9bb3", "#8d949c", "#3d4a5c", "#1b1d22", "#1f5fae", "#3f6b4f", "#a4161a", "#f2c200"]);

export function hangarHouseFrameLook(project, info, look) {
  if (!look || look.visible === false) return look;
  /* Крыша домика — шесть треугольников гофры «Снаружи» в своей сетке сцены (`house: "roof"`, `hangar-house.js`). Свой цвет у «Крыши» — тон по светотени листа с чисткой, как у стен «Снаружи» и как у установщика
     (облик «Снаружи» им перебит, в том числе отделка); не задан — облик «Снаружи», как был. */
  if (info?.house === "roof") {
    const roof = hangarHouseRoofSheet();
    const house = roof ? hangarHouseSheetLook(project, roof.name) : null;
    if (!house) return look;
    return { colour: look.colour, tint: { colour: house.colour, ref: house.ref, brightness: house.brightness }, clean: HANGAR_CLEAN_LOOK, decals: look.decals };
  }
  if (look.tint) return look;
  /* Только материал нутра: у корпуса тот же лист блоков — цоколь, его красит «Снаружи». */
  if (info?.group === "outside" || info?.group === "inside" || info?.group === "floor") return look;
  const house = hangarHouseSheetLook(project, info?.sheet);
  if (!house) return look;
  return { ...look, tint: { colour: house.colour, ref: house.ref, brightness: house.brightness } };
}
