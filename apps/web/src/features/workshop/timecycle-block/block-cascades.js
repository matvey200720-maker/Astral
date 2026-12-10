/*
 * Каскады тени солнца в кадре квартала: устройство — как у игры.
 *
 * Что взято из игры:
 * - число каскадов — 4 (`dir_shadow_num_cascades` штатного таймцикла, во всех часах всех погод);
 * - выбор каскада — шейдер приёма тени (`cascadeshadows_rendering.fxc`): точка переводится в пространство каждого
 *   каскада, берётся первый по порядку (от ближнего), в квадрат которого она попала, с полем 1,5 текселя от края;
 *   не попала ни в один — тени нет. Смешения каскадов по глубине камеры у игры нет.
 *
 * Чего в файлах игры нет (ставит код: масштаб и сдвиг каскада в `csmshader`) — дальности каскадов. Они здесь свои
 * (`CASCADE_FAR`), ДО ОТЛАДЧИКА: снятые в игре границы каскадов заменят их.
 *
 * Как сделано в three: последний, дальний каскад — прежняя карта солнца вокруг камеры (`block-view.js`), цвет
 * солнца — только у него. Ближние каскады — отдельные лампы с тенью и чёрным цветом, сразу перед солнцем в списке
 * ламп. Материалы квартала получают свой кусок шейдера света (`takeCascadeShadows`): тень солнца берётся из первого
 * каскада, куда попала точка. Материал без этого куска (чужой шейдер) видит всё как раньше: чёрные лампы света
 * не добавляют, солнце — со своей прежней картой.
 */

import * as THREE from "three";

/** Число каскадов — таймцикл игры (`dir_shadow_num_cascades`). */
export const SHADOW_CASCADES = 4;
/** Поле у края каскада, тексели: шейдер приёма тени игры (`0.5 · (1 − 1,5 · тексель)`). */
export const CASCADE_EDGE_TEXELS = 1.5;
/** Дальние концы трёх ближних каскадов, м вдоль взгляда камеры (ДО ОТЛАДЧИКА: в файлах игры дальностей нет). */
export const CASCADE_FAR = Object.freeze([15, 50, 140]);
/**
 * Сторона карты ближнего каскада, тексели. В файлах игры её нет (ставит код по настройке «Качество теней»). Замер
 * 30.11 на тени столба в ~36 м (кадр стенда, 14:00): с каскадами 1024 тень уже полная — темнее асфальта в 1,57 раза,
 * с 2048 — в 1,62 раза, на глаз то же. Карта больше не нужна: та же сторона, что у солнца.
 */
export const CASCADE_MAP = Object.freeze({ low: 0, medium: 1024, high: 2048 });

const SHADOW_LINE =
  "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;";
const DECLARE_LINE = "DirectionalLightShadow directionalLightShadow;";
const SHADOW_CALL = SHADOW_LINE.slice(SHADOW_LINE.indexOf("( directLight.visible"), -1);

const CASCADE_PICK = `#if ( NUM_DIR_LIGHT_SHADOWS == ASTRAL_SHADOW_CASCADES )
		{
			vec3 cascadePoint = vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w;
			vec2 cascadeEdge = abs( cascadePoint.xy - 0.5 );
			float cascadeLimit = 0.5 - ASTRAL_CASCADE_EDGE / directionalLightShadow.shadowMapSize.x;
			if ( ! cascadeTaken && max( cascadeEdge.x, cascadeEdge.y ) < cascadeLimit && cascadePoint.z >= 0.0 && cascadePoint.z <= 1.0 ) {
				cascadeTaken = true;
				cascadeShadow = ${SHADOW_CALL};
			}
		}
		#if ( UNROLLED_LOOP_INDEX == ASTRAL_SHADOW_CASCADES - 1 )
		directLight.color *= cascadeShadow;
		#endif
		#else
		${SHADOW_LINE}
		#endif`;

const CASCADE_DECLARE = `${DECLARE_LINE}
	#if ( NUM_DIR_LIGHT_SHADOWS == ASTRAL_SHADOW_CASCADES )
	bool cascadeTaken = false;
	float cascadeShadow = 1.0;
	#endif`;

/**
 * Кусок шейдера света с выбором каскада — из куска three (`lights_fragment_begin`). Нет в нём ровно одной строки тени
 * солнца или её объявления (другая версия three) — `null`: материалы тогда не трогаются.
 */
export function cascadeLightsChunk(chunk = THREE.ShaderChunk.lights_fragment_begin) {
  const text = String(chunk || "");
  if (text.split(SHADOW_LINE).length !== 2 || text.split(DECLARE_LINE).length !== 2) return null;
  return text.replace(DECLARE_LINE, CASCADE_DECLARE).replace(SHADOW_LINE, CASCADE_PICK);
}

const CASCADE_CHUNK = cascadeLightsChunk();
const patched = new WeakSet();
const DEFAULT_KEY = THREE.Material.prototype.customProgramCacheKey;

/**
 * Материал берёт тень солнца из каскадов. Свой `onBeforeCompile` материала (мех, земля, полосы света) сохраняется и
 * идёт первым; ключ программы — прежний с пометкой, чтобы программа без каскадов не досталась ему из кэша.
 * @returns {boolean} материал переведён сейчас
 */
export function takeCascadeShadows(material) {
  if (!CASCADE_CHUNK || !material?.isMaterial || patched.has(material)) return false;
  patched.add(material);
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  const ownKey = key === DEFAULT_KEY ? () => before.toString() : () => key.call(material);
  material.onBeforeCompile = function cascadeShadows(shader, renderer) {
    before.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>", CASCADE_CHUNK);
  };
  material.customProgramCacheKey = () => `${ownKey()}|cascades`;
  material.defines = Object.assign(material.defines || {}, {
    ASTRAL_SHADOW_CASCADES: SHADOW_CASCADES,
    ASTRAL_CASCADE_EDGE: CASCADE_EDGE_TEXELS.toFixed(2),
  });
  material.needsUpdate = true;
  return true;
}

const _corner = new THREE.Vector3();
const _centre = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();

/**
 * Квадрат каскада для куска взгляда камеры от `from` до `to` м: шар вокруг восьми углов куска, сторона квадрата —
 * его поперечник. Центр сдвинут на целый тексель поперёк света: при сдвиге камеры край тени не дрожит.
 * @param {THREE.PerspectiveCamera} camera
 * @param {number} from
 * @param {number} to
 * @param {number[]} direction — к солнцу, в осях сцены
 * @param {number} mapSize — сторона карты каскада, тексели
 * @returns {{ centre: THREE.Vector3, half: number }}
 */
export function fitCascade(camera, from, to, direction, mapSize) {
  camera.updateMatrixWorld();
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const corners = [];
  for (const depth of [from, to]) {
    const y = depth * tan;
    const x = y * camera.aspect;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      corners.push(_corner.set(sx * x, sy * y, -depth).applyMatrix4(camera.matrixWorld).clone());
    }
  }
  _centre.set(0, 0, 0);
  for (const point of corners) _centre.add(point);
  _centre.multiplyScalar(1 / corners.length);
  const half = Math.max(...corners.map((point) => point.distanceTo(_centre)));
  const texel = (2 * half) / Math.max(1, mapSize);
  _basis.lookAt(_z.set(...direction), _x.set(0, 0, 0), THREE.Object3D.DEFAULT_UP);
  _basis.extractBasis(_x, _y, _z);
  const across = Math.floor(_centre.dot(_x) / texel) * texel - _centre.dot(_x);
  const up = Math.floor(_centre.dot(_y) / texel) * texel - _centre.dot(_y);
  const centre = _centre.clone().addScaledVector(_x, across).addScaledVector(_y, up);
  return { centre, half };
}
