/*
 * Облака купола как в игре (05.12.2026): два прохода перед кадром неба, перенос шейдера `sky_system` игры (`sky-dome-data.js` — откуда данные).
 *
 * 1. Лист перлина (блок 108 `sky_system.fxc`): полноэкранный проход по `baseperlinnoise3channel`, три октавы — по каналу текстуры на октаву, координата
 *    `((uv − 0,5) · noiseScale + 0,5) / 128 + noisePhase`, шаг октавы `noiseFrequency`, вес вдвое меньше; сумма `· 0,285714 + 0,5` = n.
 *    Выход: x = smoothstep(порог − мягкость, порог + мягкость, n), y — то же со сдвигом `noiseDensityOffset`, z = n.
 * 2. Развёртка купола (вершинный шейдер купола, блоки 0–47): модель `skydome.ydd` рисуется той же камерой, что и небо, в лист с плавающей точкой:
 *    xy — uv0 модели, zw — uv0, сдвинутый к солнцу на `cloud_offset · 0,1 · (1 − |2uv − 1|²)` (выборка «тени» облака). Каждый пиксель неба
 *    берёт свои uv отсюда (`texelFetch`): развёртка купола нелинейна (у горизонта uv бегут быстрее), её не вывести формулой — только моделью.
 *    Второй лист того же прохода: вторая развёртка модели · 64 — координата `ditherSampler` (VS купола: o5.xy = uv1 · 64).
 * Сам купол (блоки 55–100: детали `noise16_p`, плотность, цвет) — в шейдере неба, `cloudDeck` (`sky-renderer.js`); дизеринг
 * `(dither − 0,5) · 0,0001` к цвету купола после тумана — там же.
 *
 * Не перенесено (нет в файлах игры, задаёт код игры): размер листа перлина (взят 512 × 512), сдвиги прокрутки `speedConstants` (для кадра — 0).
 */

const PERLIN_SIZE = 512;
/** Купол рисуется на этом радиусе: дальше ближней плоскости (`NEAR`), направление от радиуса не зависит. */
const DOME_RADIUS = 1000;
/** Отметка «купола в пикселе нет» (uv модели — от 0 до 1). */
export const DOME_EMPTY = -10;

const FULLSCREEN_VERTEX = `#version 300 es
out vec2 vUv;
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/* Блок 108: NoiseSampler = baseperlinnoise3channel, cb12[27].w — частота, cb12[28] — масштаб, порог, мягкость, сдвиг плотности, cb12[29].xy — фаза. */
const PERLIN_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uNoise;
uniform float uFrequency;
uniform float uScale;
uniform float uThreshold;
uniform float uSoftness;
uniform float uDensityOffset;
uniform vec2 uPhase;
out vec4 outColour;

float ramp(float low, float high, float value) {
  float t = clamp((value - low) / max(high - low, 1e-6), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

void main() {
  vec2 uv = ((vUv - 0.5) * uScale + 0.5) * 0.0078125 + uPhase;
  float sum = 0.0;
  float weight = 1.0;
  for (int octave = 0; octave < 3; octave++) {
    vec3 signed = (texture(uNoise, uv).rgb - 0.5) * 2.0;
    sum += signed[octave] * weight;
    uv *= uFrequency;
    weight *= 0.5;
  }
  float n = sum * 0.285714 + 0.5;
  float low = uThreshold - uSoftness;
  float high = uThreshold + uSoftness;
  outColour = vec4(ramp(low, high, n), ramp(low + uDensityOffset, high + uDensityOffset, n), n, 0.0);
}`;

/* Вершинный шейдер купола: o1.xy = uv, o1.zw = uv − (sunDirection.xy − взгляд.xy) · cloudConstants2.y · 0,1 · (1 − |2uv − 1|²). */
const DOME_VERTEX = `#version 300 es
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec2 aUv1;
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec2 uProjection;
uniform vec3 uSunDirection;
uniform float uCloudOffset;
out vec4 vUv;
out vec2 vDither;
void main() {
  vec3 world = aPosition * ${DOME_RADIUS.toFixed(1)};
  vec3 look = normalize(aPosition);
  vec2 edge = aUv * 2.0 - 1.0;
  float rim = 1.0 - dot(edge, edge);
  vUv = vec4(aUv, aUv - (uSunDirection.xy - look.xy) * (uCloudOffset * 0.1) * rim);
  vDither = aUv1 * 64.0;
  float x = dot(world, uRight);
  float y = dot(world, uUp);
  float z = dot(world, uForward);
  gl_Position = vec4(x * uProjection.x, y * uProjection.y, z - 2.0, z);
}`;

const DOME_FRAGMENT = `#version 300 es
precision highp float;
in vec4 vUv;
in vec2 vDither;
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outDither;
void main() {
  outColour = vUv;
  outDither = vec4(vDither, 0.0, 1.0);
}`;

function program(gl, vertex, fragment) {
  const made = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ].map(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
    return shader;
  });
  gl.linkProgram(made);
  const linked = gl.getProgramParameter(made, gl.LINK_STATUS);
  const log = linked ? "" : shaders.map((shader) => gl.getShaderInfoLog(shader)).concat(gl.getProgramInfoLog(made)).filter(Boolean).join(" | ");
  for (const shader of shaders) gl.deleteShader(shader);
  if (!linked) {
    gl.deleteProgram(made);
    throw new Error(`купол неба: шейдер не собрался (${log || "link"})`);
  }
  return made;
}

/** Текстура со всеми уровнями из файла, с повтором — как сэмплеры купола (`mode_default`). */
function levelsTexture(gl, texture) {
  const handle = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, handle);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  texture.levels.forEach((level, index) => {
    gl.texImage2D(gl.TEXTURE_2D, index, gl.RGBA8, level.width, level.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, level.rgba);
  });
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, texture.levels.length - 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, texture.levels.length > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return handle;
}

/** Лист прохода: `formats` — по формату на выход шейдера (`COLOR_ATTACHMENT0…`); `textures[i]` — лист выхода i, `texture` — первый. */
function renderTarget(gl, width, height, formats, filter, wrap) {
  const textures = formats.map((format) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return texture;
  });
  gl.bindTexture(gl.TEXTURE_2D, null);
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  const attachments = textures.map((texture, index) => {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, texture, 0);
    return gl.COLOR_ATTACHMENT0 + index;
  });
  gl.drawBuffers(attachments);
  const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const target = { texture: textures[0], textures, framebuffer, width, height };
  if (!complete) {
    dropTarget(gl, target);
    return null;
  }
  return target;
}

function dropTarget(gl, target) {
  if (!target) return;
  gl.deleteFramebuffer(target.framebuffer);
  for (const texture of target.textures) gl.deleteTexture(texture);
}

/** Ключ листа перлина: лист пересобирается, только когда меняются его числа или текстура шума. */
const perlinKey = (noise, version) =>
  [version, noise.frequency, noise.scale, noise.threshold, noise.softness, noise.densityOffset, noise.phase?.[0] ?? 0, noise.phase?.[1] ?? 0].join("|");

/**
 * Проход облаков купола на контексте неба. Без `EXT_color_buffer_float` (лист развёртки — 32-битные uv) прохода нет: `null`, облаков купола в кадре нет —
 * нарисованных вместо них тоже.
 */
export function createDomeCloudPass(gl) {
  if (!gl.getExtension("EXT_color_buffer_float")) return null;
  const perlinProgram = program(gl, FULLSCREEN_VERTEX, PERLIN_FRAGMENT);
  const domeProgram = program(gl, DOME_VERTEX, DOME_FRAGMENT);
  const at = (made, name) => gl.getUniformLocation(made, name);
  const emptyVao = gl.createVertexArray();
  const state = { dome: null, mesh: null, noise: null, detail: null, dither: null, perlin: null, perlinKey: "", uv: null, version: 0 };

  const releaseDome = () => {
    if (state.mesh) {
      gl.deleteVertexArray(state.mesh.vao);
      for (const buffer of state.mesh.buffers) gl.deleteBuffer(buffer);
    }
    for (const texture of [state.noise, state.detail, state.dither]) if (texture) gl.deleteTexture(texture);
    state.mesh = state.noise = state.detail = state.dither = null;
  };

  function setDome(dome) {
    if (dome === state.dome) return;
    releaseDome();
    state.dome = dome || null;
    state.version += 1;
    state.perlinKey = "";
    if (!dome) return;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffers = [
      [0, dome.mesh.positions, 3],
      [1, dome.mesh.uvs, 2],
      [2, dome.mesh.uvs1, 2],
    ].map(([index, data, size]) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, size, gl.FLOAT, false, 0, 0);
      return buffer;
    });
    const indices = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, dome.mesh.index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    buffers.push(indices);
    const type = dome.mesh.index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    state.mesh = { vao, buffers, count: dome.mesh.index.length, type };
    state.noise = levelsTexture(gl, dome.textures.noise);
    state.detail = levelsTexture(gl, dome.textures.detail);
    state.dither = levelsTexture(gl, dome.textures.dither);
  }

  function drawPerlin(noise) {
    const key = perlinKey(noise, state.version);
    if (state.perlin && key === state.perlinKey) return state.perlin;
    state.perlin ??= renderTarget(gl, PERLIN_SIZE, PERLIN_SIZE, [gl.RGBA16F], gl.LINEAR, gl.REPEAT);
    if (!state.perlin) return null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, state.perlin.framebuffer);
    gl.viewport(0, 0, PERLIN_SIZE, PERLIN_SIZE);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(perlinProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, state.noise);
    gl.uniform1i(at(perlinProgram, "uNoise"), 0);
    gl.uniform1f(at(perlinProgram, "uFrequency"), noise.frequency);
    gl.uniform1f(at(perlinProgram, "uScale"), noise.scale);
    gl.uniform1f(at(perlinProgram, "uThreshold"), noise.threshold);
    gl.uniform1f(at(perlinProgram, "uSoftness"), noise.softness);
    gl.uniform1f(at(perlinProgram, "uDensityOffset"), noise.densityOffset);
    gl.uniform2f(at(perlinProgram, "uPhase"), noise.phase?.[0] ?? 0, noise.phase?.[1] ?? 0);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    state.perlinKey = key;
    return state.perlin;
  }

  function drawUv(width, height, view, sun, offset) {
    if (!state.uv || state.uv.width !== width || state.uv.height !== height) {
      dropTarget(gl, state.uv);
      state.uv = renderTarget(gl, width, height, [gl.RGBA32F, gl.RGBA32F], gl.NEAREST, gl.CLAMP_TO_EDGE);
    }
    if (!state.uv) return null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, state.uv.framebuffer);
    gl.viewport(0, 0, width, height);
    gl.clearColor(DOME_EMPTY, DOME_EMPTY, DOME_EMPTY, DOME_EMPTY);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.clearColor(0, 0, 0, 0);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(domeProgram);
    gl.uniform3f(at(domeProgram, "uForward"), ...view.forward);
    gl.uniform3f(at(domeProgram, "uRight"), ...view.right);
    gl.uniform3f(at(domeProgram, "uUp"), ...view.up);
    gl.uniform2f(at(domeProgram, "uProjection"), view.projection[0], view.projection[1]);
    gl.uniform3f(at(domeProgram, "uSunDirection"), sun[0], sun[1], sun[2]);
    gl.uniform1f(at(domeProgram, "uCloudOffset"), offset);
    gl.bindVertexArray(state.mesh.vao);
    gl.drawElements(gl.TRIANGLES, state.mesh.count, state.mesh.type, 0);
    gl.bindVertexArray(null);
    return state.uv;
  }

  /**
   * Листы кадра: `{ uv, perlin, detail, ditherUv, dither }` (текстуры) или `null`, когда купола нет. `noise` — числа прохода перлина (`frequency`, `scale`,
   * `threshold`, `softness`, `densityOffset`, `phase`), `sun` — направление солнца (оси игры), `offset` — `sky_cloud_offset`.
   */
  function draw(width, height, view, { noise, sun, offset }) {
    if (!state.dome || !state.mesh) return null;
    const perlin = drawPerlin(noise);
    const uv = perlin && drawUv(width, height, view, sun, offset);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!uv) return null;
    return { uv: uv.textures[0], perlin: perlin.texture, detail: state.detail, ditherUv: uv.textures[1], dither: state.dither };
  }

  function dispose() {
    releaseDome();
    dropTarget(gl, state.perlin);
    dropTarget(gl, state.uv);
    state.perlin = state.uv = null;
    gl.deleteVertexArray(emptyVao);
    gl.deleteProgram(perlinProgram);
    gl.deleteProgram(domeProgram);
  }

  return { setDome, draw, dispose, ready: () => Boolean(state.dome) };
}
