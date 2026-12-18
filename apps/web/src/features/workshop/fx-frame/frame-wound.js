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
 *     из красного (ободок) и синего (тело) каналов клетки;
 *   • `SplatterTexture` — синий канал `pd_soak_splat` (сетка 4 × 4, кадры 0–7), `SplatterMinSize…MaxSize` 15…20, слабо (`SplatterIntensityWet` 0,1):
 *     рваная кайма из тёмных точек вокруг ядра. Рисуется;
 *   • `SoakTexture` и `SoakTextureGravity` — зелёный канал `pd_soak_splat`, пропитка 10→16 и 15→25 за 5 с: на эталонах к 0,6 с её нет (майка вокруг
 *     дырки чистая), не рисуется.
 *
 * Что взято с эталонов игры (заход 17.12.2026, 35 пуль штатной игры и пяти авторов, 8,7 м; числа — `tests/fixtures/hit-wound-game.json`), а не из файлов:
 *   • размер ядра: сторона клетки — `WOUND_SIDE_OF_SIZE` × размер (контур клеток 0–5 ложится на дырки игры при размере 2,97 см в медиане);
 *   • размер каймы: сторона клетки — `SPLATTER_SIDE_OF_SIZE` × размер (90 % точек каймы игры — в 4 см от середины, на листе — в 0,2 стороны клетки);
 *   • поворот: RotationType `kAutoDetectRotation` угла не даёт, на эталонах дырки повёрнуты как угодно — угол по жребию;
 *   • место: дырка на 6,9 см выше точки попадания и на 0,75 см правее для стрелка — `WOUND_SHIFT`, свойство сцены карточки (мишень и грудь те же);
 *   • появление: на первом кадре эталона (0,11 с) дырка уже есть и темнеет до полной к ~0,3 с — `WOUND_FADE`;
 *   • цвет: шейдер повреждений игры (`damage_blits`) не разобран, поэтому слой умножает кадр под собой на цвет `WOUND_TINT` прямой смесью с маской
 *     (`WOUND_MASK_GAIN`); цвет подобран по середине дырки игры (58/21/24 на майке 224/215/184).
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
   поперечник 4,89 см в медиане пяти пуль против 4,82 см в игре (прежний замер «3,0 см» — первая проба до этой стороны, файл kiln-gray.json 18.12 01:55). 2,2 подобрано, в файле этого нет. */
export const WOUND_SIDE_OF_SIZE = 2.2;
/* Сторона клетки `pd_soak_splat` к размеру брызг из `peddamage.xml`. По эталонам: 90 % точек каймы — в 4 см от середины дырки, на листе 90 % брызг — в 0,15–0,3
   стороны клетки; при 15…20 см сторона 1,3 × размер даёт на плите печи 3,8 см в медиане пяти пуль. Подобрано, в файле этого нет. */
export const SPLATTER_SIDE_OF_SIZE = 1.3;
/* Доля полной дырки в миг попадания и время, к которому она полная, с. В файлах игры этого нет (`BloodFadeStartTime` — исчезновение, не появление), это замер:
   у эталонов (35 пуль) середина дырки к майке 0,49/0,38/0,38 на 0,13 с, 0,39/0,24/0,25 на 0,2 с, 0,28/0,12/0,14 на 0,3 с при полном 0,26/0,10/0,13 — прямая
   смесь с долей 0,69 → 0,82 → 1. Прямая через эти точки: 0,45 в миг попадания, полная к 0,3 с. На плите печи (5 пуль) — 0,50/0,33/0,31, 0,40/0,23/0,22,
   0,27/0,15/0,15. */
export const WOUND_FADE = Object.freeze({ start: 0.45, full: 0.3 });
/* Во сколько раз маска ядра сильнее значения клетки листа. Тоже замер, а не файл: у клетки пятно мягкое, и без усиления край дырки печи был светлее
   игры (к майке 0,69/0,62/0,56 против 0,57/0,47/0,45 на 0,3 с), а середина не доходила до полного цвета; при 2 — 0,51/0,41/0,39 в медиане 5 пуль. */
export const WOUND_MASK_GAIN = 2;
/* Множитель кадра там, где маска слоя полная (цвет HDR-кадра перед сведением). Подобран по эталонам: середина ядра игры 57/22/25, край 121/94/77, тёмные
   точки каймы 189/171/139 на майке 224/215/184; на плите печи (медиана пяти пуль) — 55/25/23, 109/78/67, 193/177/150. У каймы свой, бурый: при её слабой маске
   цвет ядра давал розовую дымку. */
export const WOUND_TINT = Object.freeze([0.045, 0.002, 0.0064]);
export const SPLATTER_TINT = Object.freeze([0.002, 0.0006, 0.00015]);
/* Каналы листа, из которых слой берёт маску, и цвет слоя. */
const PICK = Object.freeze({ wound: [1, 0, 1], splatter: [0, 0, 1] });
const TINT = Object.freeze({ wound: WOUND_TINT, splatter: SPLATTER_TINT });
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
  const cell = (sheet, salt) => {
    const flip = { u: sheet.flipU && seededUnit(seed + salt + 3) > 0.5, v: sheet.flipV && seededUnit(seed + salt + 5) > 0.5 };
    return frameUv(sheetFrame(sheet, 0, seed + salt), sheet, flip);
  };
  const layers = [{ layer: "wound", side: WOUND_SIDE_OF_SIZE * woundSize(damage, seed), uv: cell(damage.wound, 0) }];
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
   полном 0,26/0,10/0,13 — доля по каждому каналу одна. Прежняя смесь степенью маски на полпути гасила зелёный и синий много сильнее красного, и дырка
   на подходе была бордовой без тёмной середины. Кайма (`SplatterIntensityWet` 0,1) остаётся степенью: прямой смесью при силе 0,1 она темнила бы на 10 %,
   а тёмные точки каймы игры — 0,84/0,80/0,76 майки; как игра усиливает её, файлы не говорят. Мипмап — почти верхний уровень (смещение −3): клетка 64–128 точек ложится в 12–50
   точек кадра, обычный уровень размывал рваный край в гладкий, и кадр листа 4 (щит с углом) на плите читался кругом (по подгонке контура — кадр 0). */
const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform vec4 uCell;
uniform vec3 uPick;
uniform vec3 uTint;
uniform float uOpacity;
uniform float uPower;
uniform float uGain;
varying vec2 vUv;
void main() {
  vec3 sheet = texture2D(uMap, uCell.xy + vUv * uCell.zw, -3.0).rgb * uPick;
  float mask = clamp(max(sheet.r, max(sheet.g, sheet.b)) * uGain, 0.0, 1.0) * uOpacity;
  gl_FragColor = vec4(uPower > 0.5 ? pow(uTint, vec3(mask)) : pow(mix(vec3(1.0), pow(uTint, vec3(1.0 / 2.2)), mask), vec3(2.2)), 1.0);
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
      uTint: { value: new THREE.Vector3(...TINT[layer]) },
      uOpacity: { value: 0 },
      uPower: { value: layer === "splatter" ? 1 : 0 },
      uGain: { value: layer === "splatter" ? 1 : WOUND_MASK_GAIN },
    },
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
