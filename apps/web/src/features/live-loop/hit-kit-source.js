import { HIT_KIT_ID, hitKitDescriptor, hitKitPath, parseHitKitManifest } from "@modovik/fx-loops/hit-kit.js";

/*
 * Кит ядра автора для живой петли попаданий (`packages/fx-loops/hit-kit.js`): окно спрашивает локальный API (`apps/api/src/fx-hit-kits.js`), тот качает с CDN, сверяет
 * размер и sha256 с манифестом набора и кладёт в вечный кэш. Дескриптор — `domain.hitKit` записи части `{ id, sha256 }`.
 *
 * Любая неудача (набора нет, кита нет, сеть, не тот размер) после нескольких заходов — `null` и строка в журнале окна: петля остаётся при прежнем, штатные клоунские шаблоны в неё не идут (`loop-preview-source.js`).
 */

export const FX_HIT_KITS_API = "/api/fx-hit-kits";
const TIMEOUT_MS = 60_000;

/* Свой набор части (`set` дескриптора); без него API берёт набор сборки. */
const ofSet = ({ set }) => (set ? `&set=${set}` : "");
const kitUrl = (descriptor, base) => `${base}/kit/${descriptor.id}?sha=${descriptor.sha256}${ofSet(descriptor)}`;
const fileUrl = (descriptor, name, sha256, base) => `${base}/file/${hitKitPath(descriptor.id, encodeURIComponent(name))}?sha=${sha256}${ofSet(descriptor)}`;

async function pull(fetchImpl, url, what) {
  const response = await fetchImpl(url, { credentials: "omit", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${what}: ${response.status}`);
  return response;
}

const loaded = new Map();

/*
 * Кит едет по сети (локальный API → CDN): разовый сбой — не «кита нет» (16.12.2026). Свежий API читает манифест набора с CDN, и когда CDN не ответил,
 * отвечает 404 тем же словом, что и «кита нет»; окно раньше молча делало из этого `null`, и слайд попаданий TEIKO на первом показе говорил «свои частицы
 * автора: предпросмотр их пока не показывает», а через минуту на том же окне играл. Теперь — столько заходов с такой паузой (как `game-backdrop.js`), каждый сбой
 * пишется в журнал окна (`console.warn`), и только после последнего — `null` и тот же честный отказ. Пока заходы идут, вид стоит на загрузке.
 */
const ATTEMPTS = 3;
const PAUSE_MS = 2000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pullKit(fetchImpl, wanted, base) {
  const kit = parseHitKitManifest({ schema: 1, kits: [await (await pull(fetchImpl, kitUrl(wanted, base), "кит")).json()] }).kits[0];
  if (kit.id !== wanted.id || kit.sha256 !== wanted.sha256) throw new Error("кит: не тот");
  return Promise.all(
    Object.entries(kit.files).map(async ([name, file]) => {
      const bytes = new Uint8Array(await (await pull(fetchImpl, fileUrl(wanted, name, file.sha256, base), name)).arrayBuffer());
      if (bytes.byteLength !== file.bytes) throw new Error(`${name}: размер ${bytes.byteLength}, в описи ${file.bytes}`);
      return { name, bytes };
    }),
  );
}

/**
 * Файлы кита `[{ name, bytes }]` по дескриптору части; `null` — кита нет или он не скачался за `ATTEMPTS` заходов. Один ответ на кит.
 * `pause` — пауза между заходами (тесты), `warn` — журнал окна.
 */
export function loadHitKit(descriptor, { fetchImpl = (...args) => fetch(...args), base = FX_HIT_KITS_API, pause = sleep, warn = (...args) => console.warn(...args) } = {}) {
  const wanted = hitKitDescriptor(descriptor);
  if (!wanted || !HIT_KIT_ID.test(wanted.id)) return Promise.resolve(null);
  const key = `${wanted.id}|${wanted.sha256}`;
  if (!loaded.has(key)) {
    const job = (async () => {
      for (let attempt = 1; ; attempt += 1) {
        try {
          return await pullKit(fetchImpl, wanted, base);
        } catch (error) {
          const reason = error?.message || String(error);
          warn(`[попадания] кит ${wanted.id} не загрузился (заход ${attempt} из ${ATTEMPTS}): ${reason}`);
          if (attempt === ATTEMPTS) throw error;
          await pause(PAUSE_MS * attempt);
        }
      }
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
