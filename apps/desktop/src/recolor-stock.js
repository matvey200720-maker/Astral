/*
 * На RP место собирается поверх файлов других работ Astral (`withNeighbours`). Если редукс заменил модель своей и
 * нашего листа в ней нет, красить и убирать нечего: вблизи молча оставались чужой рисунок и штатные буквы, а вдали
 * вставало наше (случай игрока, 19.12.2026; тот же приём у «Билбордов»). Наша работа поставлена позже и главнее —
 * берётся штатный файл (`game.stockRead`: `null`, когда имя никем не занято).
 */
import { resourceRefs } from "./recolor-sheets.js";

const lower = (value) => String(value || "").toLowerCase();

function parts(bytes, fileName) {
  try {
    return resourceRefs(new Uint8Array(bytes), fileName);
  } catch {
    return { refs: [] };
  }
}

/** Листы самого файла (словарь или вшитые в модель): их красят. */
export const paintedSheets = (bytes, fileName) =>
  parts(bytes, fileName).refs.map((ref) => lower(ref.name));

/** Листы, которыми модель нарисована (материалы): по ним убирают буквы, щитки и тени. */
export const shownSheets = (bytes, fileName) =>
  (parts(bytes, fileName).drawables || [])
    .flatMap((drawable) =>
      drawable.meshes.map((mesh) => lower(mesh.material?.textures?.diffuse)),
    )
    .filter(Boolean);

export const everySheet = (bytes, fileName) => [
  ...paintedSheets(bytes, fileName),
  ...shownSheets(bytes, fileName),
];

export const among = (textures) => {
  const wanted = new Set([...textures].map(lower));
  return (sheet) => wanted.has(sheet);
};

/** Копия соседа, пока в ней есть все наши листы штатного файла; иначе штатный. */
export async function readOverNeighbour(
  game,
  at,
  wanted = () => true,
  sheets = paintedSheets,
) {
  const bytes = await game.read(at);
  if (!game.stockRead) return bytes;
  const stock = await game.stockRead(at).catch(() => null);
  if (!stock) return bytes;
  const name = String(at).split("/").pop();
  const have = new Set(bytes ? sheets(bytes, name) : []);
  return bytes &&
    sheets(stock, name).every((sheet) => !wanted(sheet) || have.has(sheet))
    ? bytes
    : stock;
}
