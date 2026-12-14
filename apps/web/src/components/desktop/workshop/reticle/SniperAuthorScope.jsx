import { lazy, Suspense, useEffect, useState } from "react";
import Button from "../../../ui/Button.jsx";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import { StageBar } from "../../../ui/StageOverlay.jsx";
import { tr, useTr } from "../../../../locales/ui.js";

const ReticleGfxLive = lazy(() => import("../../../../features/catalog/preview/ReticleGfxLive.jsx"));

/*
 * Оптика автора в мастерской прицела (решение лида 07.12.2026, п. 3). Работа из части «Прицел на снайперку» несёт ссылку на
 * `hud_reticle.gfx` автора (`authorFile` в модуле `sniper-scope`), и в игру уходит его оптика байт в байт — нарисованная Astral оптика
 * и её ползунки здесь врут. Поэтому у снайперки такой работы ползунков нет, а в кадре сам файл автора исполняет проигрыватель
 * (`ReticleGfxLive`, `@modovik/gfx/player`), только кадры снайперок.
 *
 * Файл окно читает тем же путём, что и при открытии части (`readPartFiles`), и сверяет sha256 со ссылкой: пакет обновился — кадр не
 * показывает чужую оптику, а просит открыть часть заново. Локальный пакет (`local`) по ссылке не перечитать — сказано, что не загрузилось.
 */

/* Оптика снайперок в словах проигрывателя (`RETICLE_WEAPONS`): тяжёлая первой, как у кадра мастерской («Хевик», «Снайперка»). */
const SCOPE_WEAPONS = Object.freeze([
  { value: "heavy-sniper", label: "Хевик" },
  { value: "sniper", label: "Снайперка" },
]);

const defaultRead = async (partId) =>
  (await import("../../../../features/catalog/part-workshop.js")).readPartFiles({ id: partId }, "sniper-crosshair");

const sha256Hex = async (bytes) => {
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

/**
 * Файл автора по ссылке: `{ state: "ready", gfx }`, `"changed"` — в пакете уже другой файл, `"failed"` — не прочитался.
 */
export async function loadSniperAuthorFile(link, read = defaultRead) {
  if (!link?.partId || !link?.sha256 || link.local) return { state: "failed", gfx: null };
  let files;
  try {
    files = await read(link.partId);
  } catch {
    return { state: "failed", gfx: null };
  }
  for (const file of files || []) {
    const bytes = file?.bytes instanceof Uint8Array ? file.bytes : null;
    if (bytes && (await sha256Hex(bytes)) === link.sha256) return { state: "ready", gfx: bytes };
  }
  return { state: files?.length ? "changed" : "failed", gfx: null };
}

const linkKey = (link) => (link ? `${link.partId}\u0000${link.version}\u0000${link.sha256}\u0000${link.local === true}` : "");

/** Файл автора для кадра и панели; пока читается — `"loading"`. */
export function useSniperAuthorFile(link, read = defaultRead) {
  const key = linkKey(link);
  const [found, setFound] = useState({ key: "", state: "loading", gfx: null });
  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    loadSniperAuthorFile(link, read).then((result) => {
      if (alive) setFound({ key, ...result });
    });
    return () => {
      alive = false;
    };
    /* Ссылка сравнивается по ключу: новый объект той же ссылки файл заново не читает. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, read]);
  return found.key === key ? found : { key, state: "loading", gfx: null };
}

/* Строка состояния в панели (не поверх кадра, как у остальных редакторов). */
const STATUS = Object.freeze({
  loading: () => tr("Загружаю…"),
  changed: () => tr("Файлы автора обновились — откройте часть заново."),
  failed: () => tr("Оптику автора не показать, файл части не загрузился."),
});

export function SniperAuthorPanel({ state, playFailed = false }) {
  useTr();
  const status = playFailed ? "failed" : state;
  return (
    <section className="ui-panel fx-section" aria-label={tr("Оптика автора")}>
      <p className="fx-hint">
        {tr("Оптика автора мода ставится как в его файле, настроек у неё нет. Обычный прицел остаётся тот, что стоит в игре.")}
      </p>
      {status !== "ready" && (
        <p className="fx-hint" role="status">
          {STATUS[status]?.()}
        </p>
      )}
    </section>
  );
}

export function SniperAuthorStage({ gfx, onFail = null }) {
  useTr();
  const [chosen, setChosen] = useState("heavy-sniper");
  const [weapons, setWeapons] = useState([]);
  const [hits, setHits] = useState(0);
  const options = SCOPE_WEAPONS.filter((item) => weapons.includes(item.value));
  const weapon = options.some((item) => item.value === chosen) ? chosen : (options[0]?.value ?? chosen);
  return (
    <div className="reticle-stage" data-frost="off">
      <div className="reticle-scene">
        <figure
          className="reticle-screen reticle-author-screen"
          aria-label={tr("Оптика из hud_reticle.gfx мода, как её проигрывает игра")}
        >
          {gfx && (
            <Suspense fallback={null}>
              <ReticleGfxLive gfx={gfx} weapon={weapon} hits={hits} onWeapons={setWeapons} onFail={onFail} />
            </Suspense>
          )}
        </figure>
      </div>
      {options.length > 0 && (
        <StageBar line className="reticle-stage-bar">
          {options.length > 1 && (
            <SegmentedControl
              className="reticle-scope-tabs"
              label={tr("Какая оптика в кадре")}
              size="sm"
              value={weapon}
              onChange={setChosen}
              options={options.map((item) => ({ value: item.value, label: tr(item.label) }))}
            />
          )}
          <Button variant="ghost" size="sm" onClick={() => setHits((count) => count + 1)}>
            {tr("Попадание")}
          </Button>
        </StageBar>
      )}
    </div>
  );
}
