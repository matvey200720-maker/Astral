/*
 * Задача «подготовить чужую модель» для пула тяжёлой работы (`heavy-work-jobs.js`, 14.12.2026): разбор `.glb`,
 * подгонка, упрощение, веса, части. Секунды работы на одном ядре — в главном процессе она замораживала бы окно,
 * поэтому её считает поток-работник, а если поток не поднялся — главный процесс тем же кодом.
 *
 * Вход — байты файла и то, что дал `readNpcFrame` (кости педа, пол). Ответ — только простые данные и
 * типизированные массивы: `{ parts, report, preview, pivot, diffuse }`. `diffuse` (17.12.2026) — лист цвета для игры,
 * DDS основного материала: «Применить» кладёт его в `.ytd` педа (`own-build.js`), а сама картинка файла дальше не нужна.
 * Сам файл нигде не лежит.
 */

import { NPC_OUTPUT_LIMITS } from "./limits.js";
import { prepareCustomModel } from "./prepare.js";
import { buildDiffuse, dominantMaterial } from "./texture.js";

const bytesOf = (value) =>
  value instanceof Uint8Array
    ? value
    : new Uint8Array(
        value.buffer || value,
        value.byteOffset || 0,
        value.byteLength ?? value.length,
      );

/** `sharp` читает картинки файла; нет его (проверки) — лист из цвета материала. */
const loadSharp = () =>
  import("sharp").then(
    (module) => module.default || module,
    () => null,
  );

export async function npcCustomPrepareJob({
  glb,
  frame,
  height = 1,
  texture = NPC_OUTPUT_LIMITS.texture.default,
  sharp,
}) {
  const { parts, report, preview, pivot, model, triangleMaterials } =
    prepareCustomModel(bytesOf(glb), frame.bones, {
      gender: frame.gender,
      height,
    });
  const dominant = dominantMaterial(model.materials, triangleMaterials);
  const diffuse = await buildDiffuse({
    material: model.materials[dominant.index],
    images: model.images,
    sharp: sharp === undefined ? await loadSharp() : sharp,
    size: texture,
  });
  /* Остальные материалы в лист пока не входят (атлас — следующий шаг): человек должен знать. */
  if (dominant.others > 0) report.warnings.push("single-sheet");
  return {
    parts,
    report,
    preview,
    pivot,
    diffuse: {
      bytes: diffuse.bytes,
      width: diffuse.width,
      height: diffuse.height,
      format: diffuse.format,
      source: diffuse.source,
    },
  };
}
