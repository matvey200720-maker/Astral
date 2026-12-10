/*
 * «Интерьеры Majestic RP» — листы кадра (ТЗ 29.10.2026-e, п. 3): что в помещении можно править по самому листу.
 *
 * Лист — то, что игра называет текстурой: у записи материала сцены это `info.name` (игровое имя строчными). Правится лист из файлов самого
 * интерьера (`info.surface` проставляет главный процесс только им: их красит установщик, `project-interiors/scene.js`) и 27 покрытий казино;
 * штатные вещи игры общие с игрой и не красятся ни в кадре, ни в игре. Тени и зеркала не листы для правки: щелчок их пропускает. Наклейки с рисунком
 * своих файлов (`info.decalSheet`: плашки, вывески — «квадратики» казино, жалоба тестера 02.12.2026) — лист только у интерьеров серверов (`{ decals: true }`):
 * их установщик красит лист по имени, а установщик «Интерьеров Majestic RP» — только листы поверхностей, там наклейка не лист. Так же — надписи и свет своих
 * файлов без роли поверхности (`info.ownSheet`: табличка VIP казино, ТЗ владельца 03.12.2026).
 *
 * Чистые функции, без React и three: ими пользуются и щелчок по кадру, и подсветка, и список в панели.
 */

import { CASINO_COVERINGS, isCasinoCovering } from "./majestic-interiors-data.js";

/** Имя правимого листа записи материала сцены или пустая строка — править нечего. `decals` — и наклейки своих файлов (интерьеры серверов). */
export function editableSheet(info, { decals = false } = {}) {
  const name = String(info?.name || "").toLowerCase();
  if (!name || info.dirt || info.mirror) return "";
  if (info.decal) return decals && info.decalSheet ? name : "";
  if (info.surface || isCasinoCovering(name)) return name;
  return decals && info.ownSheet ? name : "";
}

/** Что подсветить в кадре для листа: каждое его место. `null` — лист не назван. */
export const sheetAimSpec = (name) => {
  const key = String(name || "").toLowerCase();
  return key ? { where: (info) => String(info?.name || "").toLowerCase() === key } : null;
};

/**
 * Облик листа со своей картинкой в кадре (`own` — ответ `sheetFrameLook` с ключом `picture`): текстура из хранилища окна; пока она не прочитана — `null`, и лист рисуется
 * как в игре (картинка не приезжает мгновенно, а кадр не ждёт).
 */
export function framePictureLook(own, info, textures) {
  const map = textures?.get(own?.picture);
  if (!map) return null;
  /* Своя текстура кадра — `texture`: `map` у облика значит «какой лист сцены брать» (`orbit-stage.js`), её картинка листа не подменит. */
  return { emission: info?.emissive ? (info.emission ?? 0.6) : 0, colour: own.colour, texture: map };
}

const COVERING_LABELS = new Map(CASINO_COVERINGS.map((item) => [item.tex, item.label]));

/** Русская подпись листа из описи казино (её переводят в месте отрисовки) или `""` — у листа только игровое имя. */
export const sheetLabel = (name) => COVERING_LABELS.get(String(name || "").toLowerCase()) || "";

/**
 * Листы загруженной сцены, что можно править: по одному на имя, по возрастанию имени. `{ name, colour, surface, area, place, entry }` (`area` — площадь по ролям, `place` — то же, но у склеенных вещей пака по крупным плоскостям) — `entry` запись
 * текстуры сцены (`{ game, texture }`, по ней главный процесс отдаёт картинку листа) или `null`, если листа-картинки нет (плашка). `decal` — наклейка своих
 * файлов, `overlay` — надпись или свет своих файлов без роли (только с `{ decals: true }`, как у `editableSheet`): в группы простого режима они не входят.
 */
export function sheetsOfAsset(asset, options = {}) {
  const found = new Map();
  for (const material of asset?.materials || []) {
    const name = editableSheet(material, options);
    if (!name || found.has(name)) continue;
    const entry = material.texture == null ? null : asset.textures?.[material.texture] || null;
    found.set(name, { name, colour: material.colour || "#9a958c", surface: material.surface || "", area: material.roleArea || null, place: material.placeArea || null, entry, ...(material.decal ? { decal: true } : {}), ...(!material.decal && !material.surface && material.ownSheet ? { overlay: true } : {}) });
  }
  return [...found.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
