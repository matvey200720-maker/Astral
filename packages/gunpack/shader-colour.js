/*
 * Цвет ствола по шейдеру материала (06.11.2026, 68 карточек «3D ≠ обложка»): лист отражения и сила свечения — то, что обложка берёт из шейдера, а GLB брал не так.
 *
 * Лист отражения (Medya New GP — 33 карточки, goodnessGUNPAKC — 6).
 *
 * У шейдеров `reflect` и `*_reflect` диффуз — ровный чёрный лист, а цвет автор кладёт в `EnvironmentSampler` (у Medya `32145321`, ткань на 2716×1812): игра прибавляет лист к цвету по направлению
 * отражения, умножив на `reflectivePower`. Кадр обложки делает это по взгляду (`reflectLayerShader`, `workshop/gun/lighting.js`); у GLB отражения нет, там цвет детали — одна краска. Правило общее:
 * материал с чёрным диффузом и названным листом отражения красится цветом этого листа. Цвет листа — среднее по его пикселям с весом светлоты (ткань: свет несёт цвет, тень почти чёрная), в линейном
 * свете, умноженное на силу отражения × усиление кадра (не выше единицы: сила выше выжгла бы лист в белое, и цвета автора не осталось бы).
 */
import { ENVIRONMENT_SAMPLER, joaat } from "@modovik/rage-drawable";
import { isBlackSheet } from "./crude-model.js";

/**
 * Усиление слоя отражения: 1 — игра показывает лист × `reflectivePower` без добавки (замер 19.12, заходы run-gun/run-gun-stock, сюжет, 13:00, EXTRASUNNY, свет кадра
 * по белому корпусу ≈ 1). Места замера, у всех сила 0,45:
 *   - проволока Mini SMG (Vampkiss, лист reflectbase): 0,37 у игры, а лист с весом светлоты × 0,45 = 0,40;
 *   - верх прицела и приклада Special Carbine MK2 (White Lowpolly, светлая полоса листа 0,78): 0,31 у игры, а 0,45 × 0,78 = 0,35;
 *   - магазин того же ствола (тёмная часть листа): 0,009 у игры, а 0,45 × 0,005…0,02 ≈ 0,002…0,009;
 *   - лиловые прожилки Pink Heavy Sniper MK2 в руках (лист relix123): 0,25 у игры (169/123/145), лист × 0,45 = 0,36, при 2,6 — 0,80 (почти белые).
 * Отношение «игра / лист × сила» по трём стволам — 0,68…0,98: точнее единицы кадры число не дают, 2,6 они исключают.
 * Прежнее 2,6 (02.11, «с игрой не сверялись») упиралось в потолок: проволока выходила 0,86–0,89, вдвое светлее игры. «Гаснет до чёрного» у Medya New GP
 * при голой силе — так и в игре: лист отражения не светит сам, он × сила.
 * Кадр обложки берёт лист по взгляду (`reflectLayerShader`), и у листа с яркой полосой (Special Carbine) он видит не ту часть, что игра: у игры верх светлый,
 * бока тёмные, у кадра всё ровно-серое. Это разметка листа, а не усиление: усиление тут не поможет.
 */
export const REFLECT_GAIN = 1;

/** Потолок силы слоя: лист отражения не светлее самого себя (коэффициент отражения ≤ 1). */
export const REFLECT_CEILING = 1;

/**
 * Сила свечения шейдеров `emissive*` в кадре и в GLB: 0,4 цвета диффуза. Кадр обложки (`gunpack-scene.js`) светит так: «сильнее — и цветной ствол выгорает в пастель, а кадр должен показывать цвет
 * автора, а не пересвет»; GLB писал свечение на 1,0, и в «3D» неоновая зелёная линия выходила бледно-лаймовой, красная — оранжевой.
 * Замер 19.12 (заходы run-gun/run-gun-stock) числа не дал: розовый корпус Pink Heavy Sniper MK2 (whitedds, emissive ×1) в руках упирается в 255 (у игры
 * 249/231/235, в замерных окнах от 17 до 85 % пикселей с каналом выше 250), а на земле игра рисует другую модель автора (основную, не _hi: красный лист × 16). Число прежнее.
 */
export const EMISSIVE_STRENGTH = 0.4;

/* Имена-заглушки вместо текстуры (те же, что отсеивает `rage-drawable/glb.js`): слоя за ними нет, и терять нечего. */
const NO_TEXTURE_NAME = /^(none|givemechecker|checker|null)$/i;

/* Лист отражения идёт в кадр и в GLB только под чёрным диффузом: у цветного цвет автора и так есть, а отражения вроде `reflectivePower` 40 у Sakura (`spec_reflect`) без формулы игры выжгли бы его в белое. */

/** Имя листа отражения материала (`EnvironmentSampler`) или пустая строка. */
export function environmentName(material) {
  const name = (material?.samplers || []).find((item) => item.sampler >>> 0 === ENVIRONMENT_SAMPLER && item.texture)?.texture;
  return name && !NO_TEXTURE_NAME.test(name) ? name : "";
}

/*
 * Слой пены (04.12.2026, ганпак «Flow Wave»): часть ствола на шейдере воды `water_riverfoam` (или `water_terrainfoam`) — оболочка поверх корпуса с одним листом
 * `FoamSampler`; цвета у неё нет, кроме этого листа. Общая таблица ролей `rage-drawable` лист пены не знает (она же у перекрасок, интерьеров и карт), и без
 * правила часть шла в кадр серой заглушкой, а ворота снимали ствол как «без текстуры». Правило — только то, что записано в файле: лист пены становится листом
 * цвета части, а его альфа — прозрачностью слоя поверх ствола (`alphaMode: "blend"`). Из параметров шейдера в файле автора — лист и `RippleSpeed` (скорость бега
 * листа по времени, в неподвижном кадре его нет); оттенка, масштаба и сдвига у шейдера пены в файле нет, глубина сцены и время игры в кадр не идут.
 */
const FOAM_SAMPLER = joaat("FoamSampler") >>> 0;
const FOAM_SHADERS = new Set(
  ["water_riverfoam", "water_terrainfoam"].flatMap((name) => [
    joaat(name) >>> 0,
    joaat(`${name}.sps`) >>> 0,
  ]),
);

/** Имя листа пены материала (`FoamSampler` у шейдера пены воды) или пустая строка. */
export function foamName(material) {
  const shaders = [material?.shaderHash, material?.shaderFileHash].map(
    (hash) => Number(hash) >>> 0,
  );
  if (!shaders.some((hash) => FOAM_SHADERS.has(hash))) return "";
  const name = (material?.samplers || []).find(
    (item) => item.sampler >>> 0 === FOAM_SAMPLER && item.texture,
  )?.texture;
  return name && !NO_TEXTURE_NAME.test(name) ? name : "";
}

/*
 * Шейдер воды у оружия (05.12.2026, стенд Flow Wave в сюжете): корпус всех четырёх стволов пака стоит на `water_riverfoam`, ведро отрисовки 6. В игре его нет:
 * сквозь корпус видно небо, остаются только части на `normal_spec` (ведро 0). Кадр карточки рисует такую часть слоем пены, значит, карточка показала бы то,
 * чего в игре нет. Признак — имя шейдера `water_*` (по имени, по хэшу имени или файла `.sps`) либо ведро отрисовки воды.
 */
export const WATER_BUCKET = 6;
const WATER_NAMES = [
  "water_riverfoam",
  "water_terrainfoam",
  "water_river",
  "water_riverlod",
  "water_riverocean",
  "water_rivershallow",
  "water_shallow",
  "water_fountain",
  "water_poolenv",
  "water_decal",
  "water_mesh",
];
const WATER_BY_HASH = new Map(
  WATER_NAMES.flatMap((name) => [
    [joaat(name) >>> 0, name],
    [joaat(`${name}.sps`) >>> 0, name],
  ]),
);

/** Шейдер воды у части модели: его имя (`water_riverfoam`; неизвестное имя — как записано, с ведром) или пустая строка. */
export function waterShader(material) {
  if (!material) return "";
  const named = [material.shader, material.shaderFile]
    .map((value) => String(value ?? "").replace(/\.sps$/i, ""))
    .find((value) => /^water_/i.test(value));
  if (named) return named.toLowerCase();
  const hashed = [material.shaderHash, material.shaderFileHash]
    .map((hash) => WATER_BY_HASH.get(Number(hash) >>> 0))
    .find(Boolean);
  if (hashed) return hashed;
  return Number(material.renderBucket) === WATER_BUCKET
    ? `${material.shader || "шейдер без имени"} (ведро ${WATER_BUCKET})`
    : "";
}

/** Материал со слоем пены: `{ …материал, textures: { …, diffuse: лист пены }, alphaMode: "blend", foamSheet }`; без листа пены (или со своим листом цвета) — тот же объект. */
export function foamLayer(material) {
  const sheet = foamName(material);
  if (!sheet || material.textures?.diffuse) return material;
  return {
    ...material,
    textures: { ...material.textures, diffuse: sheet },
    alphaMode: "blend",
    foamSheet: sheet,
  };
}

/** Меши модели со слоем пены (`foamLayer`): материал один на все меши, где он стоит; меши без пены — те же объекты. */
export function withFoamLayers(meshes) {
  const layered = new Map();
  return (meshes || []).map((mesh) => {
    const material = mesh?.material;
    if (!material) return mesh;
    if (!layered.has(material)) layered.set(material, foamLayer(material));
    const result = layered.get(material);
    return result === material ? mesh : { ...mesh, material: result };
  });
}

/** Сила слоя в кадре: `reflectivePower` по величине (у goodnessGUNPAKC −0,7), не выше единицы, не записана — единица; затем усиление, но не выше потолка `REFLECT_CEILING` (одно правило с кадром и GLB). */
export function reflectStrength(power) {
  const own = Number.isFinite(power) ? Math.min(1, Math.abs(power)) : 1;
  return Math.min(REFLECT_CEILING, own * REFLECT_GAIN);
}

const toLinear = (value) => {
  const unit = value / 255;
  return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
};

/**
 * Цвет листа отражения: линейный [r, g, b] 0–1 — среднее по пикселям с весом светлоты, умноженное на `strength` (не выше единицы), или `null`, если лист чёрный или не читается. Прозрачный пиксель листа не отражает
 * ничего: цвет берётся с учётом альфы (у Body_E в mokujin и goodnessGUNPAKC RGB белый, а альфа ≈ 0 везде, кроме рамки: слоя нет, ствол чёрный, а не белый).
 * Выборка — около 4096 точек, как у `isBlackSheet`.
 */
export function reflectSheetColour(image, strength = 1) {
  if (!image?.rgba || !(image.width > 0 && image.height > 0)) return null;
  const step = Math.max(1, Math.floor(Math.sqrt((image.width * image.height) / 4096)));
  const sum = [0, 0, 0];
  let weight = 0;
  for (let y = 0; y < image.height; y += step)
    for (let x = 0; x < image.width; x += step) {
      const at = (y * image.width + x) * 4;
      const linear = [toLinear(image.rgba[at]), toLinear(image.rgba[at + 1]), toLinear(image.rgba[at + 2])];
      const light = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
      const opacity = image.rgba[at + 3] / 255;
      for (let channel = 0; channel < 3; channel += 1) sum[channel] += linear[channel] * opacity * light;
      weight += light;
    }
  if (!(weight > 0)) return null;
  const scale = Math.min(1, Math.max(0, strength));
  return sum.map((value) => Math.min(1, (value / weight) * scale));
}

/**
 * Модель со цветом из листа отражения: меши с чёрным диффузом и названным листом отражения получают материал `{ …материал, colour: [r, g, b, 1], reflectSheet }` (цвет — для `baseColorFactor` GLB,
 * `reflectSheet` — имя листа). `texture(name)` — картинка по имени (то же, что `weaponModel(...).texture`). Остальные меши и материалы — как были, тот же объект.
 */
export function withReflectColours(drawable, texture) {
  const painted = new Map();
  const meshes = (drawable?.meshes || []).map((mesh) => {
    const material = mesh?.material;
    if (!material || mesh.invertedHull) return mesh;
    if (painted.has(material)) return painted.get(material) ? { ...mesh, material: painted.get(material) } : mesh;
    const sheet = environmentName(material);
    const diffuse = material.textures?.diffuse;
    let result = null;
    if (sheet && diffuse && isBlackSheet(texture(diffuse))) {
      const colour = reflectSheetColour(texture(sheet), reflectStrength(material.reflectivePower));
      if (colour) result = { ...material, colour: [...colour, 1], reflectSheet: sheet };
    }
    painted.set(material, result);
    return result ? { ...mesh, material: result } : mesh;
  });
  return { ...drawable, meshes };
}
