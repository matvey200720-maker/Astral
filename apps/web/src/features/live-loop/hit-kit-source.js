import { HIT_KIT_ID, hitKitDescriptor, hitKitPath, parseHitKitManifest } from "@modovik/fx-loops/hit-kit.js";

/*
 * Кит ядра автора для живой петли попаданий (`packages/fx-loops/hit-kit.js`): окно спрашивает локальный API (`apps/api/src/fx-hit-kits.js`), тот качает с CDN, сверяет
 * размер и sha256 с манифестом набора и кладёт в вечный кэш. Дескриптор — `domain.hitKit` записи части `{ id, sha256 }`.
 *
 * Любая неудача (набора нет, кита нет, сеть, не тот размер) — `null`: петля остаётся при прежнем, штатные клоунские шаблоны в неё не идут (`loop-preview-source.js`).
 */

export const FX_HIT_KITS_API = "/api/fx-hit-kits";
const TIMEOUT_MS = 60_000;

const kitUrl = (descriptor, base) => `${base}/kit/${descriptor.id}?sha=${descriptor.sha256}`;
const fileUrl = (id, name, sha256, base) => `${base}/file/${hitKitPath(id, encodeURIComponent(name))}?sha=${sha256}`;

async function pull(fetchImpl, url, what) {
  const response = await fetchImpl(url, { credentials: "omit", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${what}: ${response.status}`);
  return response;
}

const loaded = new Map();

/** Файлы кита `[{ name, bytes }]` по дескриптору части; `null` — кита нет или он не скачался. Один ответ на кит. */
export function loadHitKit(descriptor, { fetchImpl = (...args) => fetch(...args), base = FX_HIT_KITS_API } = {}) {
  const wanted = hitKitDescriptor(descriptor);
  if (!wanted || !HIT_KIT_ID.test(wanted.id)) return Promise.resolve(null);
  const key = `${wanted.id}|${wanted.sha256}`;
  if (!loaded.has(key)) {
    const job = (async () => {
      const kit = parseHitKitManifest({ schema: 1, kits: [await (await pull(fetchImpl, kitUrl(wanted, base), "кит")).json()] }).kits[0];
      if (kit.id !== wanted.id || kit.sha256 !== wanted.sha256) throw new Error("кит: не тот");
      return Promise.all(
        Object.entries(kit.files).map(async ([name, file]) => {
          const bytes = new Uint8Array(await (await pull(fetchImpl, fileUrl(kit.id, name, file.sha256, base), name)).arrayBuffer());
          if (bytes.byteLength !== file.bytes) throw new Error(`${name}: размер ${bytes.byteLength}, в описи ${file.bytes}`);
          return { name, bytes };
        }),
      );
    })().catch(() => {
      loaded.delete(key);
      return null;
    });
    loaded.set(key, job);
  }
  return loaded.get(key);
}

/** Только для тестов. */
export const forgetHitKits = () => loaded.clear();
