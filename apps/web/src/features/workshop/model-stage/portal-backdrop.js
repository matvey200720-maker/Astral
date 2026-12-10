/*
 * Подложка за порталами наружу (интерьеры серверов): в игре за такими проёмами мир, а у кадра интерьера его нет, и там была чёрная пустота.
 * Все многоугольники — одной сеткой; она рисуется первой и глубину не пишет, поэтому видна только там, где кадр иначе пуст, и ничего не
 * заслоняет (дверь, чья створка заходит за плоскость портала, остаётся целой). Лучи щелчка и выбора её не видят, в данные сцены она не
 * кладётся — стартовый вид её тоже не видит. Точки — в осях сцены (Z вверх, как у кадра интерьера).
 */
import * as THREE from "three";

/** Запасной цвет: за порталом, когда неба игры взять нельзя, и ниже горизонта. */
export const BACKDROP_COLOUR = 0x0b0e13;

/** Сетка подложки по порталам ответа сцены (`{ room, corners: [[x, y, z], …] }`) или `null`, если рисовать нечего. */
export function createPortalBackdrop(portals, colour = BACKDROP_COLOUR) {
  const flat = [];
  for (const { corners = [] } of portals || [])
    for (let k = 1; k + 1 < corners.length; k += 1)
      flat.push(...corners[0], ...corners[k], ...corners[k + 1]);
  if (!flat.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(flat, 3));
  const material = new THREE.MeshBasicMaterial({
    color: colour,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  /* Раньше пола и ловца тени (-3 и -2): всё прочее ложится поверх. */
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  mesh.userData.portalBackdrop = true;
  mesh.raycast = () => {};
  return mesh;
}

export function disposePortalBackdrop(mesh) {
  mesh?.geometry.dispose();
  mesh?.material.dispose();
}
