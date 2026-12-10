// Общий разбор ганпака для студии и конвейера публикации: опись, проверки, отпечатки стволов.
import { inflateSync } from "fflate";
import { readDrawable } from "@modovik/rage-drawable";
import { gunpackInventory } from "./inventory.js";
import { inspectWeapon, quickChecks } from "./checks.js";

const HOLLOW_TRIANGLES = 4;
/*
 * Модель, сжатая в точку, тоже пустая: наибольший размер её рамки (по вершинам) меньше 3,5 мм — десятой доли самой маленькой штатной детали
 * обвеса (компенсатор пистолета `w_at_pi_comp_2`, 3,6 см). Так авторы прячут прицел, не удаляя его: 928 треугольников в четырёх точках,
 * стволы-насадки со всеми вершинами в нуле. Сверено 04.12.2026 по 3539 моделям обвесов каталога: сжатые — до 0,7 мм, следующая — 3,6 см.
 */
const HOLLOW_SIZE = 0.0035;
const STOPPED_TEXT = "Разбор остановлен.";

export function inflateRawPortable(bytes) {
  return inflateSync(bytes);
}

export async function sha256Hex(bytes) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function trianglesOf(drawable) {
  let count = 0;
  for (const mesh of drawable?.meshes ?? []) count += (mesh.indices?.length ?? 0) / 3;
  return count;
}

// Наибольший размер рамки модели по вершинам, в метрах; без вершин — 0.
function sizeOf(drawable) {
  const bounds = drawable?.bounds;
  if (!bounds) return 0;
  return Math.max(...bounds.max.map((value, axis) => value - bounds.min[axis]));
}

const mainFileOf = ({ files }) =>
  files.find(({ role }) => role === "model") ??
  files.find(({ role }) => role === "model-hi") ??
  files[0];

// Состояние одного разбора: индекс записей дерева, опции и накопленные итоги.
class PackScan {
  #entries;
  #inflateRaw;
  #signal;
  #onProgress;

  constructor(entries, { inflateRaw, signal, onProgress }) {
    // Путь записи читается здесь один раз и раньше описи; при повторах выигрывает последняя запись.
    this.#entries = new Map(entries.map((entry) => [entry.path, entry]));
    this.#inflateRaw = inflateRaw;
    this.#signal = signal;
    this.#onProgress = onProgress;
    this.inspections = {};
    this.fingerprints = {};
  }

  #stopIfAborted() {
    const signal = this.#signal;
    if (signal?.aborted) throw signal.reason || new Error(STOPPED_TEXT);
  }

  #read = async (path) => {
    const entry = this.#entries.get(path);
    if (!entry) throw new Error(`В паке нет файла ${path}.`);
    return entry.read();
  };

  async passWeapons(inventory, deep) {
    const total = inventory.total;
    const onProgress = this.#onProgress;
    let done = 0;
    for (const variant of inventory.variants) {
      for (const weapon of variant.weapons) {
        this.#stopIfAborted();
        weapon.checks = quickChecks(weapon);
        if (!deep) continue;
        onProgress?.({ phase: "weapon", model: weapon.model, done, total });
        await this.#inspect(`${variant.key}|${weapon.model}`, weapon);
        done += 1;
      }
    }
  }

  async #inspect(key, weapon) {
    this.inspections[key] = await inspectWeapon(weapon, {
      read: this.#read,
      inflateRaw: this.#inflateRaw,
    });
    this.fingerprints[key] = await sha256Hex(await this.#read(mainFileOf(weapon).path));
  }

  /*
   * Скрытый обвес — тот, у которого все модели пустые (04.12.2026: строка описания о скрытых обвесах — только правда). Опись ставит «скрыт» по размеру
   * (≤ `HIDDEN_ATTACHMENT_BYTES`), а маленькая модель бывает настоящей: накладка на планку `w_at_railcover_01` — 74 вершины в 2 КБ, и у выложенного пака
   * описание говорило «автор скрыл 2 обвеса пустыми моделями». Разбор решает в обе стороны: все модели пустые — скрыт, хоть одна с геометрией — не скрыт;
   * модель, которая не разбирается, оставляет решение описи. Пустая — не больше `HOLLOW_TRIANGLES` треугольников или сжата в точку (`HOLLOW_SIZE`).
   */
  async passAttachments(inventory) {
    for (const variant of inventory.variants) {
      for (const attachment of variant.attachments ?? []) {
        attachment.hidden = await this.#hollowAttachment(attachment);
      }
    }
  }

  async #hollowAttachment(attachment) {
    this.#stopIfAborted();
    const models = attachment.files.filter(({ role }) => role === "model");
    if (models.length === 0) return attachment.hidden;
    let unread = false;
    for (const { path } of models) {
      const shape = this.#shape(await this.#read(path));
      if (shape === null) unread = true;
      else if (shape.triangles > HOLLOW_TRIANGLES && shape.size >= HOLLOW_SIZE)
        return false;
    }
    return unread ? attachment.hidden : true;
  }

  // Число треугольников и наибольший размер рамки модели или null, если она не разбирается.
  #shape(bytes) {
    try {
      const parsed = readDrawable(new Uint8Array(bytes), {
        inflateRaw: this.#inflateRaw,
      });
      const drawable = parsed.drawables[0];
      return { triangles: trianglesOf(drawable), size: sizeOf(drawable) };
    } catch {
      return null;
    }
  }
}

export async function scanGunpack(
  tree,
  { name = tree?.name || "", inflateRaw = inflateRawPortable, deep = true, signal, onProgress } = {},
) {
  const entries = tree?.files || [];
  const scan = new PackScan(entries, { inflateRaw, signal, onProgress });
  const inventory = gunpackInventory(entries, { name });
  await scan.passWeapons(inventory, deep);
  if (deep) await scan.passAttachments(inventory);
  return { inventory, inspections: scan.inspections, fingerprints: scan.fingerprints };
}

export async function variantDraftInputs(variant, scan) {
  const inspections = {};
  const weapons = {};
  for (const weapon of variant.weapons) {
    const key = `${weapon.variantKey ?? variant.key}|${weapon.model}`;
    const inspection = scan.inspections[key];
    if (inspection) inspections[weapon.model] = inspection;
    const fingerprint = scan.fingerprints[key];
    if (fingerprint) weapons[weapon.model] = fingerprint;
  }
  const parts = Object.values(weapons).sort();
  const pack = parts.length > 0 ? await sha256Hex(new TextEncoder().encode(parts.join("\n"))) : null;
  return { inspections, fingerprints: { pack, weapons } };
}
