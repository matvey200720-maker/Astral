/*
 * Детали моделей помещений, которых в игре не видно.
 *
 * «Изолента» Rockstar (`*_ducttape`, текстура 4×4 пурпурного цвета) лежит в
 * моделях помещений, чтобы прятать свет в щелях между панелями; в кадре игры
 * её нет. Редактор магазинов скрывает её по тому же признаку
 * (`HIDDEN_TEXTURE` в `apps/desktop/src/recolor-shops-scene.js`); редактор
 * интерьеров брал модель целиком и показывал пурпурную полосу в зале 24/7.
 */
const HIDDEN_NAME = /ducttape/i;

const namesOf = (material) => [material?.name, material?.map?.name];

/**
 * Скрывает сетки с такой деталью в модели (`visible = false`: геометрия и
 * материал остаются, меш просто не рисуется). Возвращает, сколько скрыто.
 */
export function hideUnseenMeshes(model) {
  let hidden = 0;
  model?.traverse?.((object) => {
    if (!object.isMesh || !object.material) return;
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    if (
      !materials.some((material) =>
        namesOf(material).some((name) => HIDDEN_NAME.test(String(name || ""))),
      )
    )
      return;
    object.visible = false;
    hidden += 1;
  });
  return hidden;
}
