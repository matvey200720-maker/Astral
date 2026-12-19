/*
 * Дырка от пули на теле жертвы в кадре попадания (18.12.2026): печь обложек и живая петля карточки (`frame-hit-fx.js`, общий код обоих).
 *
 * В игре после пули в грудь на майке остаётся рана системы повреждений педа, а не частица эффекта: вид повреждения называет запись bloodfx.dat на кость
 * и класс оружия (`damageName`, грудь из рифла — `BulletLarge`), его слои и размеры — `peddamage.xml`. Части «Эффекты попаданий» эти файлы не трогают,
 * поэтому рана у всех авторов штатная — та, что в игре игрока. Данные — из игры игрока: печь кладёт их в базу (`fx-cover-base.js: readFxCoverWound`), окно
 * приложения читает тем же мостом, что 3D-сцена боя (`combat-bodies.js: loadCombatDecalData`). Листов игры в поставке нет; данных нет — дырки нет.
 *
 * Слои вида BulletLarge в `peddamage.xml` и что из них рисуется:
 *   • `WoundTexture` — `pd_wound_sheet` (сетка 2 × 8, кадры 0–5), `WoundMinSize…WoundMaxSize` 2,3…3,1: тёмное ядро дырки. Рисуется. Маска — наибольшее
 *     из красного (ободок) и синего (тело) каналов клетки; кадр у пули карточки — `woundFrame`;
 *   • `SplatterTexture` — синий канал `pd_soak_splat` (сетка 4 × 4, кадры 0–7), `SplatterMinSize…MaxSize` 15…20, слабо (`SplatterIntensityWet` 0,1):
 *     середина брызг лежит под ядром, за ним — рваный край, точки и лучи в 1–2 см. Рисуется той же смесью и цветом, что ядро;
 *   • `SoakTexture` и `SoakTextureGravity` — зелёный канал `pd_soak_splat`, пропитка 10→16 и 15→25 за 5 с: на эталонах к 0,6 с её нет (майка вокруг
 *     дырки чистая), не рисуется.
 *
 * Что взято с эталонов игры (заход 17.12.2026, 35 пуль штатной игры и пяти авторов, 8,7 м; числа — `tests/fixtures/hit-wound-game.json`), а не из файлов:
 *   • размер ядра: сторона клетки — `WOUND_SIDE_OF_SIZE` × размер (контур клеток 0–5 ложится на дырки игры при размере 2,97 см в медиане);
 *   • размер каймы: сторона клетки — `SPLATTER_SIDE_OF_SIZE` × размер (подгонка потемнения колец вокруг дырки игры к листу, 19.12);
 *   • поворот: RotationType `kAutoDetectRotation` угла не даёт, на эталонах дырки повёрнуты как угодно — угол по жребию;
 *   • место: дырка на 6,9 см выше точки попадания и на 0,75 см правее для стрелка — `WOUND_SHIFT`, свойство сцены карточки (мишень и грудь те же);
 *   • появление: по точным часам игры дырка полная уже на первом кадре после пули (0,03 с) — `WOUND_FADE`;
 *   • цвет: шейдер повреждений игры (`damage_blits`) не разобран, поэтому слой умножает цвет экрана под собой на долю `WOUND_TINT` прямой смесью с маской
 *     (`WOUND_MASK_GAIN`, `SPLATTER_MASK_GAIN`); доля — середина дырки игры к майке (58/22/24 на 224/215/184). Блеск крови (`BloodSpecExponent` 256,
 *     `BloodSpecIntensity` 1, `BloodFresnel`, `BloodReflection` в шапке `peddamage.xml`) не рисуется — открыто.
 * Дырка лежит на поверхности тела, лицом к стрелку, и прячется картой глубины кадра, как частицы (со спины жертвы её не видно).
 */
import * as THREE from "three";
import {
  damageByName,
  dryness,
  frameUv,
  parsePedDamage,
  sheetFrame,
  splatterOnBodySize,
  woundRecord,
  woundSize,
} from "../combat-stage/combat-decals-data.js";
import { seededUnit } from "../combat-stage/combat-schedule.js";

/* Сторона клетки `pd_wound_sheet` к размеру раны из `peddamage.xml`: размер — радиус, и чуть больше. По эталонам: при подгонке контура клеток 0–5 к 35 дыркам
   игры (площадь та же, поворот и отражения любые) сторона выходит 2 × 2,97 см в медиане при среднем размере файла 2,7 см; на плите печи 2,2 × размер даёт
   поперечник 4,89 см в медиане пяти пуль против 4,82 см в игре (прежний замер «3,0 см» — первая проба до этой стороны, файл kiln-gray.json 18.12 01:55). 2,2 подобрано, в файле этого нет.
   Замер плиты 19.12 линейкой (см. `FRAGMENT`): на обложке 2,9 точки на см, а не 2,62; по ней поперечник печи 4,50 см (кадр 1, размер 2,53) против 4,61–4,81
   в медиане игры, то есть «дырка крупнее игры» была мерой, а не стороной. Сторону не трогал. */
export const WOUND_SIDE_OF_SIZE = 2.2;
/* Сторона клетки `pd_soak_splat` к размеру брызг из `peddamage.xml` (15…20). Замер 19.12 по точным часам (15 пуль спереди: run-gp-3, run-vx-1, run-smx-1):
   ядро без каймы за 3 см от середины дырки ничего не темнит, значит потемнение колец 2,5…6 см у игры — кайма (7–8 % у края ядра, 2–3 % на 3,5 см, меньше 1 %
   дальше 4 см). Среднее синего канала клеток 0–7 по радиусу ложится на эти кольца при стороне 19,25 / 20,5 / 20,25 см (0,03 / 0,13 / 0,45 с) и силе
   0,17–0,195 (`SPLATTER_MASK_GAIN`); кайма — той же смесью и тем же цветом, что ядро. Сторона 1,15 × размер — 20,1 см в среднем. Прежняя кайма (1,3 × размер,
   степенью маски почти чёрным цветом) при силе 0,1 темнила кадр вдвое (0,002^0,1 = 0,54) и давала бурое крыло: 5–6 % на 4…4,5 см против 0,5–1,5 % у игры.
   Подобрано, в файле стороны нет. Тёмные точки каймы (темнее на 7 %) до 19.12 гасило сведение кадра (см. `FRAGMENT`): на 3 см 1 % против 38 % у того же
   кадра листа, взятого точкой на сетке кадра игры (мера плиты 2,9 точки на см); с долей в цветах экрана — 37 % (у игры 27 % в медиане 15 пуль, кадр
   каймы у неё по жребию из 0–7). */
export const SPLATTER_SIDE_OF_SIZE = 1.15;
/* Доля полной дырки в миг попадания и время, к которому она полная, с. В файлах игры этого нет (`BloodFadeStartTime` — исчезновение, не появление), это замер
   по точным часам (заходы GRAY run-gp-3 и run-gp-1 одной пулей, 10 пуль спереди, возраст кадра — часы игры): на первом кадре после пули (0,03 с) середина дырки
   к майке уже 0,32/0,16/0,19 в медиане при 0,26/0,11/0,14 на 0,6 с; у пуль, где частицы эффекта не идут поверх раны, — 0,22…0,36 по красному сразу и так
   до конца. Посветление на 0,06–0,2 с (до 0,6–0,7 у части пуль) — светлая пыль эффекта поверх раны, а не рана: оно бывает не у всех пуль и уходит к 0,3 с.
   Прежняя дорожка (0,45 → полная к 0,3 с) снята с заходов 17.12, у которых время пересчитывалось множителем, и приняла уход пыли за проявление раны.
   Дырка полная сразу. */
export const WOUND_FADE = Object.freeze({ start: 1, full: 0.03 });
/* Во сколько раз маска ядра сильнее значения клетки листа: 1, клетка как есть. Прежнее усиление 2 (до 19.12) возмещало сжатие сведения кадра (см. смесь
   у `FRAGMENT`): с умножением HDR край дырки печи был светлее игры, хотя лист тот же. Открыто: край ядра печи (кольцо R/2…R) темнее игры — 0,42/0,34/0,35
   майки против 0,55/0,46/0,45 на 0,45 с. Это не сглаживание пути печи (край печи круче, чем у игры): синий канал кадра 1 листа сплошной до 0,35 стороны
   и падает к нулю к 0,42, а тёмное у игры к краю убывает. Порога или альфа-теста у слоя раны в `peddamage.xml` нет (есть `WoundBumpAdjust` в шапке). */
export const WOUND_MASK_GAIN = 1;
/* То же у каймы: 2. Замер, а не файл: потемнение колец 2,5…6 см у игры ложится на синий канал клеток `pd_soak_splat` при силе 0,17–0,195 (19.12), а файл даёт
   `SplatterIntensityWet` 0,1 (она идёт в `uOpacity`); 0,1 × 2 × 0,86 (доля цвета по майке) = 0,172. */
export const SPLATTER_MASK_GAIN = 2;
/* Доля цвета экрана под дыркой там, где маска полная, у ядра и каймы: середина дырки игры к майке на 0,45 с — 58/22/24 на 224/215/184 (15 пуль, разброс
   46…67 / 18…34 / 23…32), 0,26/0,10/0,13. С 19.12 это доля в цветах экрана, а не множитель HDR-кадра: прежний 0,029/0,0009/0,0036 был подобран под сжатие
   сведения. Открыто: середина печи 60/34/33, зелёный и синий светлее игры на ~10 — свет, который ложится на кадр после дырки (второе свечение поверх
   свечения игры на фото), не разобран. */
export const WOUND_TINT = Object.freeze([0.26, 0.1, 0.13]);
/* Каналы листа, из которых слой берёт маску. */
const PICK = Object.freeze({ wound: [1, 0, 1], splatter: [0, 0, 1] });
/* Где дырка против точки попадания, м: вверх по телу и вправо для стрелка. В игре наклейка раны ложится не в точку входа пули: на эталонах 8,7 м спереди
   (35 пуль штатной игры и пяти авторов) пуля идёт через кость груди, кровь эффекта рождается на её линии, а дырка — на 6,9 см выше (6,0…7,8) и на 0,75 см
   правее (0…1,7); при пуле под 45° — тоже ~8 см выше. Игра переносит попадание в текстуру повреждений через цилиндр торса (`peddamage.xml`,
   `CylinderInfoSets` → `torsoInfo`: ось от бёдер к голове, `baseOffset`/`topOffset`, `push` −0,2 и `pushAreas`) и развёртку повреждений модели педа;
   как именно эти числа сдвигают точку, файлы не говорят (это код игры), поэтому сдвиг — замер, а не вывод: свойство сцены попадания карточек, у неё мишень
   и грудь всегда те же, что у эталонов. На плите печи (5 пуль) середина дырки — на 6,7 см выше и 0,9 см правее, чем без сдвига. */
export const WOUND_SHIFT = Object.freeze({ up: 0.069, right: 0.0075 });
/* На сколько дырка ближе к стрелку, чем поверхность тела по карте глубины, м: иначе она тонет в теле (у петель глубина неточна на сантиметры). */
const WOUND_LIFT = 0.03;
/* Дырок разом (в разных местах тела). */
const MAX_WOUNDS = 12;
/* Класс оружия петель и сцен попадания — рифл. */
const WEAPON_CLASS = "RIFLE_ASSAULT";

/* Кадры ядра, которые берёт карточка: два первых кадра листа вида (`WoundTexture` `FrameMin`, у `BulletLarge` — круглые 0 и 1). Игра берёт кадр по жребию
   из всех `FrameMin…FrameMax` (у вида нет анимации, `AnimationFrameCount` 0): при подгонке контура клеток к 35 дыркам эталонов 17.12 встречены все шесть
   кадров 0–5, но 0 и 1 — у 24 из 35 (6 и 18; кадры 2–5 — 5, 2, 2, 2). Ровный жребий по 0–5 у разовой пули карточки (зерно одно) давал всегда кадр 4 —
   щит с углом, 5,9 см против 4,6 см в медиане 15 пуль игры на 0,45 с (с кадром 1 — 5,0 см); карточка показывает одну пулю, и она должна быть той, что
   в игре чаще всего. */
export const WOUND_CARD_FRAMES = 2;

/** Кадр листа ядра на попадание: один из `WOUND_CARD_FRAMES` первых кадров вида, по жребию зерна. */
export function woundFrame(sheet, seed) {
  const min = Math.floor(sheet.frameMin);
  const count = Math.max(1, Math.min(WOUND_CARD_FRAMES, Math.floor(sheet.frameMax) - min + 1));
  return min + Math.min(count - 1, Math.floor(seededUnit(seed + 19) * count));
}

/** Доля полной дырки в `age` с после попадания. */
export function woundFade(age) {
  return Math.min(1, WOUND_FADE.start + ((1 - WOUND_FADE.start) * Math.max(age, 0)) / WOUND_FADE.full);
}

/* Байты листа: из моста Desktop приходит `ArrayBuffer`, из базы печи — `Uint8Array`. */
const bytesOf = (data) =>
  data instanceof ArrayBuffer ? new Uint8Array(data) : ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(0);

/** Лист пустой (автор убрал раны: 4 × 4 чёрных точек у kl0my и GRAY v2) — слоя в игре нет. */
export function sheetBlank(sheet) {
  const bytes = sheet?.data ? bytesOf(sheet.data) : null;
  if (!bytes?.length) return true;
  for (const value of bytes) if (value > 8) return false;
  return true;
}

/* Лист слоя вида: тот, что назван в `peddamage.xml`, если он прочитан и не пустой. */
function layerSheet(data, layer, expected) {
  const name = String(layer?.texture || "").toLowerCase();
  if (name !== expected) return null;
  const sheet = data?.sheets?.[name];
  return sheetBlank(sheet) ? null : sheet;
}

/**
 * Что нужно дырке из данных игры `{ pedDamage, sheets: { pd_wound_sheet, pd_soak_splat } }` и текста bloodfx.dat: вид повреждения входа и листы ядра
 * и каймы. `null` — дырки в игре нет (вида нет в `peddamage.xml`, лист ядра пустой) или данных нет; кайма — `null`, если её листа нет.
 */
export function woundKind(data, bloodfx, zone = "body") {
  if (!data?.pedDamage) return null;
  const pedDamage = parsePedDamage(data.pedDamage);
  const record = woundRecord(bloodfx, { zone, weaponClass: WEAPON_CLASS });
  const name = record?.entry?.damage;
  /* Без записи bloodfx берётся вид пули по умолчанию; названный, но не описанный в peddamage.xml вид игра не рисует. */
  const damage = name ? pedDamage?.damages?.get(String(name).toLowerCase()) || null : damageByName(pedDamage, null);
  const sheet = layerSheet(data, damage?.wound, "pd_wound_sheet");
  if (!sheet) return null;
  return { damage, sheet, splatter: layerSheet(data, damage.splatter, "pd_soak_splat") };
}

/**
 * Место и вид дырки на попадание: центр, поворот (рад), слои `{ layer, side, uv }` (сторона квадрата в метрах, клетка листа с отражениями).
 * `origin` — точка на теле, `direction` — от тела к стрелку.
 */
export function woundPlace({ origin, direction, damage, seed, splatter = false }) {
  const cell = (sheet, salt, frame = sheetFrame(sheet, 0, seed + salt)) => {
    const flip = { u: sheet.flipU && seededUnit(seed + salt + 3) > 0.5, v: sheet.flipV && seededUnit(seed + salt + 5) > 0.5 };
    return frameUv(frame, sheet, flip);
  };
  const layers = [{ layer: "wound", side: WOUND_SIDE_OF_SIZE * woundSize(damage, seed), uv: cell(damage.wound, 0, woundFrame(damage.wound, seed)) }];
  if (splatter) layers.push({ layer: "splatter", side: SPLATTER_SIDE_OF_SIZE * splatterOnBodySize(damage, seed), uv: cell(damage.splatter, 29) });
  /* Вверх — по миру (тело в кадрах стоит), вправо — для стрелка: вверх × направление к стрелку. Пуля сверху или снизу — без сдвига вбок. */
  const length = Math.hypot(...direction) || 1;
  const toShooter = direction.map((value) => value / length);
  const side = [-toShooter[1], toShooter[0], 0];
  const sideLength = Math.hypot(side[0], side[1]);
  const right = sideLength > 0.05 ? side.map((value) => value / sideLength) : [0, 0, 0];
  return {
    centre: origin.map((value, axis) => value + toShooter[axis] * WOUND_LIFT + right[axis] * WOUND_SHIFT.right + (axis === 2 ? WOUND_SHIFT.up : 0)),
    angle: seededUnit(seed + 31) * Math.PI * 2,
    layers,
  };
}

/* Лист → текстура: строки снизу вверх (так их ждёт `frameUv`), каналы как есть. */
function sheetTexture({ width, height, data }) {
  const source = bytesOf(data);
  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const from = ((height - 1 - y) * width + x) * 3;
      const to = (y * width + x) * 4;
      out[to] = source[from];
      out[to + 1] = source[from + 1];
      out[to + 2] = source[from + 2];
      out[to + 3] = 255;
    }
  const texture = new THREE.DataTexture(out, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
/* Умножение кадра под слоем: 1 вне пятна, `uTint` там, где маска полная, между ними — прямой смесью (наклейка с прозрачностью) в гамме экрана 2,2: замер
   эталонов — 8-битный кадр, и прямая в нём, а не в линейном свете (смесь в линейном свете на плите давала край светлее игры). У эталонов игры середина
   дырки, пока темнеет (0,13 → 0,2 → 0,3 с), идёт по прямой от майки к полному цвету: к майке 0,49/0,38/0,38 → 0,39/0,24/0,25 → 0,28/0,12/0,14 при
   полном 0,26/0,10/0,13 — доля по каждому каналу одна (по точным часам это уход пыли эффекта с полной раны, см. `WOUND_FADE`; смесь от этого не зависит:
   край дырки игры, где маска неполная, — 0,55/0,44/0,43 майки, тот же серо-бурый тон, без бордового). Прежняя смесь степенью маски на полпути гасила зелёный и синий много сильнее красного, и дырка
   на подходе была бордовой без тёмной середины. Кайма — та же смесь (см. `SPLATTER_SIDE_OF_SIZE`). Мипмап — почти верхний уровень (смещение −3): клетка
   64–128 точек ложится в 12–50 точек кадра, обычный уровень размывал рваный край в гладкий, и кадр листа 4 (щит с углом) на плите читался кругом.
   Смесь — в цветах экрана, а не в HDR (19.12). Печь кладёт фото под кадр через обратную кривую сведения (`ptfx-renderer.js`, BACKDROP_FRAGMENT), а наклейка
   умножает HDR-кадр (DstColor × цвет): после сведения плечо кривой на светлой майке гасит слабое затемнение. Проверка лесенкой (маска 0,6 × (1 − r) на
   кайме, 19.12): при маске 0,24 печь давала 0,895/0,860/0,838 майки против 0,820/0,781/0,788 по смеси, при 0,57 — 0,692/0,582/0,562 против
   0,576/0,485/0,502; на экран доходило 0,6–0,9 задуманного (меньше всего — у слабого затемнения), и тёмные точки каймы (маска 0,1–0,3) пропадали. Фильтр листа, мипмап, вырез обложки и свечение
   на точки не влияют (замер 19.12). Поэтому на плите печи слой читает цвет фото под собой и ставит множитель HDR так, чтобы после сведения вышла доля
   `WOUND_TINT`: wanted / under в HDR той же кривой. Лесенка после правки — в пределах 0,015 от смеси дальше 1 см от середины (0,03 в середине). Она же —
   линейка плиты: 2,9 точки обложки на см, а не 2,62, как считалось. Без фото (3D-сцена) — прежнее умножение. */
const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform vec4 uCell;
uniform vec3 uPick;
uniform vec3 uTint;
uniform float uOpacity;
uniform float uGain;
uniform sampler2D uPhoto;
uniform vec4 uPhotoRect;
uniform vec3 uPlate;
uniform vec4 uFilmic0;
uniform vec4 uFilmic1;
uniform float uGamma;
uniform vec2 uScreen;
uniform float uOnPlate;
varying vec2 vUv;
/* Цвет экрана → HDR кадра: та же кривая, что у фона (ptfx-renderer.js, BACKDROP_FRAGMENT), без экспозиции — в отношении она сокращается. */
float inverseFilmic(float display) {
  float a = uFilmic0.x, b = uFilmic0.y, c = uFilmic0.z, d = uFilmic0.w;
  float e = uFilmic1.x, f = uFilmic1.y, w = uFilmic1.z;
  float white = (w * (a * w + c * b) + d * e) / (w * (a * w + b) + d * f) - e / f;
  float y = pow(clamp(display, 0.0, 0.9999), uGamma) * white + e / f;
  float qa = a * (y - 1.0);
  float qb = b * (y - c);
  float qc = d * (f * y - e);
  float disc = max(qb * qb - 4.0 * qa * qc, 0.0);
  float x = abs(qa) < 1e-8 ? -qc / qb : (-qb - sqrt(disc)) / (2.0 * qa);
  return max(x, 0.0);
}
void main() {
  vec3 sheet = texture2D(uMap, uCell.xy + vUv * uCell.zw, -3.0).rgb * uPick;
  float mask = clamp(max(sheet.r, max(sheet.g, sheet.b)) * uGain, 0.0, 1.0) * uOpacity;
  vec3 share = mix(vec3(1.0), uTint, mask);
  vec3 factor = pow(share, vec3(2.2));
  if (uOnPlate > 0.5) {
    vec2 local = (gl_FragCoord.xy / uScreen - uPhotoRect.xy) / uPhotoRect.zw;
    vec3 colour = uPlate;
    if (local.x >= 0.0 && local.x <= 1.0 && local.y >= 0.0 && local.y <= 1.0) {
      vec4 photo = texture2D(uPhoto, local);
      colour = mix(uPlate, photo.rgb, photo.a);
    }
    vec3 under = vec3(inverseFilmic(colour.r), inverseFilmic(colour.g), inverseFilmic(colour.b));
    vec3 wanted = vec3(inverseFilmic(colour.r * share.r), inverseFilmic(colour.g * share.g), inverseFilmic(colour.b * share.b));
    factor = wanted / max(under, vec3(1e-5));
  }
  gl_FragColor = vec4(factor, 1.0);
}
`;

function layerMaterial(map, uv, layer) {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uMap: { value: map },
      uCell: { value: new THREE.Vector4(uv.offset[0], uv.offset[1], uv.repeat[0], uv.repeat[1]) },
      uPick: { value: new THREE.Vector3(...PICK[layer]) },
      uTint: { value: new THREE.Vector3(...WOUND_TINT) },
      uOpacity: { value: 0 },
      uGain: { value: layer === "splatter" ? SPLATTER_MASK_GAIN : WOUND_MASK_GAIN },
      /* Кадр под дыркой: рисовальщик подставляет свои (`ptfx-renderer.js`, `plateSpace`); без фото — прежнее умножение HDR. */
      uPhoto: { value: null },
      uPhotoRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uPlate: { value: new THREE.Vector3(0, 0, 0) },
      uFilmic0: { value: new THREE.Vector4(0.22, 0.3, 0.1, 0.2) },
      uFilmic1: { value: new THREE.Vector4(0.01, 0.3, 4, 0) },
      uGamma: { value: 2.2 },
      uScreen: { value: new THREE.Vector2(1, 1) },
      uOnPlate: { value: 0 },
    },
    userData: { plateSpace: true },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    side: THREE.DoubleSide,
  });
}

const Z = new THREE.Vector3(0, 0, 1);

/** Дырки попаданий кадра: `strike` на пулю, `step` — время, `objects()` — сетки для `renderer.setSceneObjects`. */
export function createFrameWounds() {
  let data = null;
  let bloodfx = "";
  let kinds = new Map();
  const textures = new Map();
  let live = [];
  let asked = "";
  const plane = new THREE.PlaneGeometry(1, 1);

  function dispose(item) {
    for (const mesh of item.meshes) mesh.material.dispose();
  }
  function clear() {
    for (const item of live) dispose(item);
    live = [];
  }
  function adopt(next) {
    data = next || null;
    kinds = new Map();
  }
  function kindOf(zone) {
    if (!kinds.has(zone)) kinds.set(zone, woundKind(data, bloodfx, zone));
    return kinds.get(zone);
  }
  function textureOf(sheet) {
    if (!textures.has(sheet)) {
      /* Листов два (ядро и кайма); новые данные игры приходят с `setBase`, который уже убрал все дырки. */
      if (textures.size >= 2) {
        for (const texture of textures.values()) texture.dispose();
        textures.clear();
      }
      textures.set(sheet, sheetTexture(sheet));
    }
    return textures.get(sheet);
  }

  return {
    /**
     * База эффектов кадра: `base.wound` — данные раны из игры (печь), иначе окно приложения читает их по `base.gameRoot` мостом Desktop. Пока они идут,
     * дырок нет; придут — будут у следующих пуль.
     */
    setBase(base) {
      bloodfx = String(base?.bloodfx || "");
      clear();
      const gameRoot = base?.wound === undefined ? String(base?.gameRoot || "") : "";
      if (!gameRoot) {
        asked = "";
        adopt(base?.wound);
        return;
      }
      if (asked === gameRoot && data) {
        kinds = new Map();
        return;
      }
      asked = gameRoot;
      adopt(null);
      import("../combat-stage/combat-bodies.js")
        .then((module) => (module.combatDecalsReadable() ? module.loadCombatDecalData({ gameRoot }) : null))
        .then((value) => {
          if (asked === gameRoot) adopt(value);
        })
        .catch(() => {});
    },
    /** Пуля попала в тело: `origin` — точка на поверхности, `direction` — от тела к стрелку. `true` — дырка будет. */
    strike({ origin, direction, zone = "body", seed = 1, lag = 0 }) {
      const kind = kindOf(zone);
      if (!kind) return false;      const place = woundPlace({ origin, direction, damage: kind.damage, seed, splatter: Boolean(kind.splatter) });
      const centre = new THREE.Vector3(...place.centre);
      /* Очередь сцены бьёт в одну точку: дырка уже есть — вторая поверх лишь затемнила бы её, в игре пули ложатся рядом, а не в одну точку. */
      if (live.some((item) => item.meshes[0].position.distanceTo(centre) < place.layers[0].side / 2)) return false;
      const normal = new THREE.Vector3(...direction).normalize();
      const up = Math.abs(normal.z) > 0.95 ? new THREE.Vector3(0, 1, 0) : Z;
      const right = new THREE.Vector3().crossVectors(up, normal).normalize();
      const facing = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, new THREE.Vector3().crossVectors(normal, right), normal));
      facing.multiply(new THREE.Quaternion().setFromAxisAngle(Z, place.angle));
      const meshes = place.layers.map(({ layer, side, uv }, index) => {
        const mesh = new THREE.Mesh(plane, layerMaterial(textureOf(layer === "wound" ? kind.sheet : kind.splatter), uv, layer));
        mesh.quaternion.copy(facing);
        mesh.position.copy(centre);
        mesh.scale.setScalar(side);
        mesh.renderOrder = -1 - index;
        mesh.frustumCulled = false;
        mesh.userData.layer = layer;
        return mesh;
      });
      live.push({ meshes, damage: kind.damage, age: lag });
      while (live.length > MAX_WOUNDS) dispose(live.shift());
      this.step(0);
      return true;
    },
    /** Время идёт: `true`, пока какая-то дырка ещё темнеет. */
    step(dt) {
      let changed = false;
      for (const item of live) {
        item.age += dt;
        const fade = woundFade(item.age);
        for (const mesh of item.meshes) {
          const intensity = mesh.userData.layer === "wound" ? item.damage.woundIntensity : item.damage.splatterIntensity;
          mesh.material.uniforms.uOpacity.value = fade * dryness(item.age, intensity);
        }
        if (item.age - dt < WOUND_FADE.full) changed = true;
      }
      return changed;
    },
    reset: clear,
    objects: () => live.flatMap((item) => item.meshes),
    get count() {
      return live.length;
    },
    dispose() {
      clear();
      plane.dispose();
      for (const texture of textures.values()) texture.dispose();
      textures.clear();
    },
  };
}
