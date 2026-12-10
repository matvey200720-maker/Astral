/*
 * Петли FX-редакторов заранее (08.12, слово владельца: «ждать 16 секунд, чтобы скачалось, запустил те же трейсеры — это чересчур долго»). Пока человек на
 * полке редуксов и редактор не открыт (`useWorkshopEditors.jsx`), окно просит локальный API положить на диск петли, которые откроют редакторы: «Трейсеры»,
 * «Эффекты попадания», «Килл-эффект», «Эффекты попадания на экране». Выбор тот же, что у редакторов (`useFxLoop`: запомненный ракурс и расстояние; у попаданий —
 * зона по умолчанию «в голову»), файлы те же, что качает проигрыватель полного предпросмотра: `loop.json`, `color-1920.ivf`, `depth.bin`.
 *
 * Байты окну не нужны: `/api/fx-loops/warm/…` отвечает 204, когда файл на диске. API качает его в полосе прогрева — не больше четырёх соединений и только когда
 * окно ничего не просит (`apps/api/src/cdn-parts.js`); открыл человек редактор — его файлы идут первыми, а начатый прогревом файл становится его просьбой.
 * Файлы по одному, трейсеры первыми; перед каждым — сторож (`createWarmGate`): игра, «Загрузки», окно не на виду. Один раз за сеанс окна; сбой — на
 * следующем заходе на полку снова.
 */
import {
  DEPTH_FILE_NAME,
  colorFileName,
  loopChoices,
  viewOf,
} from "@modovik/fx-loops/format.js";
import { ATTENTION_PASSIVE, getAttention } from "../../attention.js";
import { workshopWarmBlocked } from "../../api.js";
import { prewarmAllowed, trackInput } from "../../components/ui/idle-gate.js";
import { rememberedValue } from "../../section-memory.js";
import { shellHoldReason } from "../hibernation/useShellHibernation.js";
import { workshopInstallsWriting } from "../workshop/install-queue/queue.js";
import { chooseDistance, chooseView } from "../workshop/fx-frame/useFxScene.js";
import { loopSource, loopWarmUrl } from "./loop-source.js";

/* Что откроет каждый редактор: режим, кость и запомненный ракурс/расстояние (ключи — как у самих редакторов). Порядок — порядок прогрева. */
export const WARM_EDITORS = Object.freeze([
  {
    mode: "tracer",
    view: () => rememberedValue("fxFrame:tracer:view", ""),
    distance: () => rememberedValue("fxFrame:tracer:distance", ""),
  },
  /* Зона попаданий по умолчанию — «в голову» (`EffectsStudio`), кость — как `BONE_OF_ZONE.head`. */
  {
    mode: "hit",
    bone: "head",
    view: () => rememberedValue("fxFrame:hit:view", ""),
    distance: () => rememberedValue("fxFrame:hit:distance", ""),
  },
  { mode: "kill", view: () => rememberedValue("killEffect:frameView", "") },
  {
    mode: "screen-hit",
    view: () =>
      rememberedValue("screen-hits:view", "third") === "first"
        ? "first"
        : "third",
  },
]);
const PLATE_FILES = Object.freeze([
  "loop.json",
  colorFileName("full"),
  DEPTH_FILE_NAME,
]);

/* Игру спрашиваем у главного процесса (список процессов) не чаще этого. */
const GAME_EVERY_MS = 15_000;
/* Через сколько проверять снова: окно и человек меняются быстро, загрузки и игра — нет. */
export const WARM_RECHECK_MS = Object.freeze({
  window: 1_000,
  downloads: 5_000,
  game: 5_000,
});

/**
 * Сторож прогрева (08.12, ведущая). Прогрев не идёт, пока:
 *   - в «Загрузках» качается или ставится (причина сна оболочки, установки мастерской): канал им;
 *   - окно не на виду или без фокуса, человек трогает окно, открыт редактор или окно диалога (`prewarmAllowed`). Спячка наступает после 8 минут без
 *     фокуса, а прогрев встаёт сразу, как фокус ушёл: во сне ничего не качается;
 *   - запущена игра или клиент сервера: любая GTA V, FiveM, alt:V, RAGE MP (главный процесс, не чаще раза в 15 с).
 * Ответ — причина ждать (`"downloads"`, `"window"`, `"game"`) или `null`: можно.
 */
export function createWarmGate({
  held = () => Boolean(shellHoldReason() || workshopInstallsWriting()),
  allowed = () => prewarmAllowed() && getAttention() !== ATTENTION_PASSIVE,
  game = workshopWarmBlocked,
  now = () => performance.now(),
} = {}) {
  let askedAt = -Infinity;
  let playing = false;
  return async () => {
    if (held()) return "downloads";
    if (!allowed()) return "window";
    if (now() - askedAt >= GAME_EVERY_MS) {
      playing = await game();
      askedAt = now();
    }
    return playing ? "game" : null;
  };
}

/** Запись, которую откроет редактор (как `useFxLoop`), или `null`. */
export function pickWarmEntry(
  all,
  { view: wantedView, distance: wantedDistance } = {},
) {
  const choices = loopChoices(all);
  const view = chooseView(wantedView || undefined, choices.views);
  const distance = chooseDistance(
    wantedDistance || undefined,
    loopChoices(all, { view }).distances,
  );
  return (
    all.find(
      (item) =>
        viewOf(item) === view && (!distance || item.distance === distance),
    ) || null
  );
}

/**
 * @param {object} [options]
 * @param {ReturnType<typeof loopSource>} [options.source]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {typeof WARM_EDITORS} [options.editors]
 * @param {() => Promise<string | null>} [options.gate] — сторож перед каждым файлом (`createWarmGate`); по умолчанию — всегда можно
 * @param {(ms: number) => Promise<void>} [options.wait]
 * @returns {Promise<{ warmed: number, failed: number }>}
 */
export async function warmLoops({
  source = loopSource(),
  fetchImpl = (...args) => fetch(...args),
  editors = WARM_EDITORS,
  gate = async () => null,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  let warmed = 0;
  let failed = 0;
  const seen = new Set();
  for (const editor of editors) {
    const all = await source
      .list({ mode: editor.mode, bone: editor.bone })
      .catch(() => []);
    const entry = pickWarmEntry(all, {
      view: editor.view?.(),
      distance: editor.distance?.(),
    });
    if (!entry) continue;
    for (const name of PLATE_FILES) {
      const sha = entry.files[name]?.sha256;
      if (!sha || seen.has(sha)) continue;
      seen.add(sha);
      for (let why = await gate(); why; why = await gate())
        await wait(WARM_RECHECK_MS[why] ?? WARM_RECHECK_MS.window);
      const ok = await fetchImpl(loopWarmUrl(entry, name), {
        cache: "no-store",
        priority: "low",
      })
        .then((response) => response.ok)
        .catch(() => false);
      if (ok) warmed += 1;
      else failed += 1;
    }
  }
  return { warmed, failed };
}

let warming = null;
/** Прогрев на сеанс окна: идёт один; не удался (сеть, API) — следующий заход на полку попробует снова. */
export function warmFxLoops(options) {
  if (warming) return warming;
  trackInput();
  warming = warmLoops({ gate: createWarmGate(), ...options })
    .catch(() => ({ warmed: 0, failed: 1 }))
    .then((outcome) => {
      if (outcome.failed) warming = null;
      return outcome;
    });
  return warming;
}

/* Для тестов: прогрев сеанса забыт. */
export function forgetFxLoopsWarm() {
  warming = null;
}
