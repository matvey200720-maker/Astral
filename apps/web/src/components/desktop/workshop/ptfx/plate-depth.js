/*
 * Край заслонения у живой записи (`docs/fx-loops.md`): глубина в полном размере холста.
 *
 * Карта глубины петли — 240×135, одна её клетка на кадре 1920 — квадрат 8×8. Взятая ближайшим отсчётом, она резала дым за телом лесенкой из белых
 * квадратов (владелец, 17.12.2026: «пиксельно становится»). Цветной кадр при этом полный, поэтому силуэт уточняется по нему.
 *
 * У края предмета пиксель решает, на какой он стороне, по двум признакам:
 *   — расстояние: доля «предмета» среди девяти ближних клеток с весами квадратичного B-сплайна. Одна она даёт гладкую линию вместо ступенек;
 *   — цвет: на чьи клетки (5×5 вокруг) пиксель похож больше. Клетка на самом краю часто записана в предмет, а середина её — уже стена за ним (карту
 *     уменьшали вдвое в пользу ближнего), поэтому клетка внутри своей стороны весит больше крайней.
 * Частицу это не размывает: граница по-прежнему резкая, меняется только её место, и дальше соседней клетки она сдвинуться не может.
 *
 * `PLATE_DEPTH_CORE` написан на одних числах без векторов: тест (`plate-depth.test.js`) исполняет этот же текст, а не его копию.
 */

/** Разброс глубины в девяти клетках, с которого это край, а не наклон: 0,2 м или 5 % расстояния (мерка `halveDepth` кодировщика). */
export const PLATE_EDGE_METRES = 0.2;
export const PLATE_EDGE_SHARE = 0.05;
/** Цвет берётся пятью отсчётами: точка и четыре вокруг неё в этой доле клетки карты. */
export const PLATE_COLOUR_REACH = 0.2;

export const PLATE_DEPTH_CORE = /* glsl */ `
float splineWeight(float t) {
  float a = min(abs(t), 1.5);
  return a < 0.5 ? 0.75 - a * a : 0.5 * (1.5 - a) * (1.5 - a);
}

float refineDepth(float px, float py) {
  float cellX = floor(px);
  float cellY = floor(py);
  float metres[49];
  float nearest = 1000000.0;
  float farthest = 0.0;
  for (int j = 2; j <= 4; j++) {
    for (int i = 2; i <= 4; i++) {
      float d = depthAt(cellX + float(i - 3), cellY + float(j - 3));
      nearest = min(nearest, d);
      farthest = max(farthest, d);
    }
  }
  float edge = nearest + max(${PLATE_EDGE_METRES.toFixed(2)}, nearest * ${PLATE_EDGE_SHARE.toFixed(2)});
  if (farthest <= edge) return depthAt(cellX, cellY);
  takePixelColour();
  for (int j = 0; j < 7; j++) {
    for (int i = 0; i < 7; i++) metres[j * 7 + i] = depthAt(cellX + float(i - 3), cellY + float(j - 3));
  }
  float front = 0.0;
  float frontShare = 0.0;
  float behind = farthest;
  float behindWeight = 0.0;
  float frontAlike = 0.0;
  float frontCount = 0.0;
  float behindAlike = 0.0;
  float behindCount = 0.0;
  for (int j = 1; j <= 5; j++) {
    for (int i = 1; i <= 5; i++) {
      int at = j * 7 + i;
      bool isFront = metres[at] <= edge;
      float x = cellX + float(i - 3);
      float y = cellY + float(j - 3);
      float stepX = splineWeight(px - x - 0.5);
      float stepY = splineWeight(py - y - 0.5);
      float weight = stepX * stepY;
      if (isFront) {
        front += metres[at] * weight;
        frontShare += weight;
      } else if (weight > behindWeight) {
        behindWeight = weight;
        behind = metres[at];
      }
      float trust = 1.0;
      if ((metres[at - 1] <= edge) != isFront) trust *= 0.25;
      if ((metres[at + 1] <= edge) != isFront) trust *= 0.25;
      if ((metres[at - 7] <= edge) != isFront) trust *= 0.25;
      if ((metres[at + 7] <= edge) != isFront) trust *= 0.25;
      float farX = px - x - 0.5;
      float farY = py - y - 0.5;
      trust *= exp(-(farX * farX + farY * farY) * 0.3);
      float alike = exp(-colourGap(x, y) * 25.0) * trust;
      if (isFront) {
        frontAlike += alike;
        frontCount += trust;
      } else {
        behindAlike += alike;
        behindCount += trust;
      }
    }
  }
  float frontSide = 0.8 * frontShare * (frontAlike / max(frontCount, 0.0001) + 0.05);
  float behindSide = (1.0 - frontShare) * (behindAlike / max(behindCount, 0.0001) + 0.05);
  return frontSide > behindSide ? front / frontShare : behind;
}
`;

/** Проход: карта глубины и плита → метры вдоль взгляда на каждый пиксель холста (R32F). `uPhotoRect` — переворот плиты, как у фона. */
export const PLATE_DEPTH_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
uniform sampler2D uPhoto;
uniform sampler2D uDepth;
uniform vec4 uPhotoRect;
in vec2 vUv;
out vec4 outColour;

vec2 cells;
vec3 own;

vec3 photoTexel(vec2 uv) {
  return textureLod(uPhoto, (uv - uPhotoRect.xy) / uPhotoRect.zw, 0.0).rgb;
}
/* Цвет места, а не одной точки: иначе рисунок стены (гофра, сетка) рассыпает край на одиночные пиксели. */
vec3 photoAt(vec2 uv) {
  vec2 near = ${PLATE_COLOUR_REACH.toFixed(2)} / cells;
  vec3 corners = photoTexel(uv + vec2(-near.x, -near.y)) + photoTexel(uv + vec2(near.x, -near.y)) + photoTexel(uv + vec2(-near.x, near.y)) + photoTexel(uv + near);
  return (photoTexel(uv) * 2.0 + corners) / 6.0;
}
void takePixelColour() {
  own = photoAt(vUv);
}
float depthAt(float x, float y) {
  return texelFetch(uDepth, ivec2(clamp(vec2(x, y), vec2(0.0), cells - 1.0)), 0).r;
}
/* Квадрат разницы цвета пикселя и середины клетки. */
float colourGap(float x, float y) {
  vec3 gap = photoAt((clamp(vec2(x, y), vec2(0.0), cells - 1.0) + 0.5) / cells) - own;
  return dot(gap, gap);
}
${PLATE_DEPTH_CORE}
void main() {
  cells = vec2(textureSize(uDepth, 0));
  outColour = vec4(refineDepth(vUv.x * cells.x, vUv.y * cells.y), 0.0, 0.0, 1.0);
}
`;
