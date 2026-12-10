/*
 * Неподвижные сетки общей сцены: мировую матрицу считают один раз. `matrixAutoUpdate = false` мало — корень сцены каждый кадр пересобирает
 * свою матрицу и заставляет всё дерево перемножать мировые заново (замер 01.12.2026 при ×4: ~9 мс кадра). Кто двинет такую сетку, тот сам
 * вернёт ей `matrixWorldAutoUpdate` и пересчитает матрицу.
 */
export function freezeStatic(objects) {
  for (const object of objects) {
    if (object.matrixWorldAutoUpdate === false) continue;
    object.updateWorldMatrix(true, false);
    object.matrixAutoUpdate = false;
    object.matrixWorldAutoUpdate = false;
  }
}
