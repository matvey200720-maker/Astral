import { useEffect, useState } from "react";
import {
  getPackLeftovers,
  restorePackLeftovers,
  verifyPackLeftovers,
} from "../../api.js";
import Button from "../../components/ui/Button.jsx";
import { ShieldCheck, Warning } from "../../components/ui/icons.jsx";
import { useTr } from "../../locales/ui.js";
import { leftoverMode, leftoverNames, storeName } from "./leftovers-view.js";

/*
 * «В игре остались изменения, которых нет в библиотеке» (20.12.2026): паки игры, что отличаются от штатных, а записи о них в Astral нет (заменёнка со старой беты после чистой установки).
 * Их не видели ни «Вернуть GTA V без модов», ни проверка файлов: оба идут по записям. Строка ставится рядом с остальными заметками библиотеки; без приложения или без находок её нет.
 * «Вернуть штатные» меняет паки только во второй папке Astral и только штатными из оригинальной папки игры; когда оригинал сам изменён, вернуть может только магазин — тогда кнопка
 * открывает его проверку файлов (`pack-leftovers/pack-leftover-service.js`).
 */
export default function LibraryLeftovers({ gameTargetId, refreshKey = "" }) {
  const tr = useTr();
  const [view, setView] = useState(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState(null);

  useEffect(() => {
    if (!gameTargetId) {
      setView(null);
      return undefined;
    }
    let cancelled = false;
    getPackLeftovers({ targetId: gameTargetId })
      .then((next) => {
        if (!cancelled) setView(next);
      })
      .catch(() => {
        if (!cancelled) setView(null);
      });
    return () => {
      cancelled = true;
    };
  }, [gameTargetId, refreshKey]);

  const mode = leftoverMode(view, outcome);
  if (!mode) return null;

  const restore = async () => {
    setBusy(true);
    try {
      const result = await restorePackLeftovers({ targetId: gameTargetId });
      setOutcome(result);
      if (result) setView(result);
    } catch {
      /* Вызов не дошёл (замок мастерской, сбой связи): строка не молчит — «не удалось вернуть», файлы остались как были. */
      setOutcome({
        ok: false,
        reason: "failed",
        restored: [],
        failed: (view?.packs || []).map((pack) => pack.name),
      });
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    setBusy(true);
    try {
      setOutcome(await verifyPackLeftovers({ targetId: gameTargetId }));
    } finally {
      setBusy(false);
    }
  };

  if (mode === "done")
    return (
      <section
        className="ui-panel workshop-library-drift"
        role="status"
        data-drift="leftovers-done"
      >
        <ShieldCheck aria-hidden="true" />
        <div>
          <b>
            {tr("Возвращено файлов: {count}").replace(
              "{count}",
              String(outcome.restored.length),
            )}
          </b>
        </div>
      </section>
    );

  const store = storeName(view.verify?.store);
  const canOpenVerify = view.verify?.kind === "url";
  const failed = outcome?.failed?.length || 0;
  return (
    <section
      className="ui-panel workshop-library-drift"
      role="status"
      data-drift="leftovers"
      data-mode={mode}
    >
      <Warning aria-hidden="true" />
      <div>
        <b>{tr("В игре остались изменения, которых нет в библиотеке")}</b>
        <p>
          {mode === "restore"
            ? tr(
                "Эти файлы игры отличаются от штатных, а записей о них в Astral нет: например, заменёнка одежды из старой версии. «Вернуть GTA V без модов» и проверка их не видели. «Вернуть штатные» заменит их штатными из оригинальной папки игры.",
              )
            : tr(
                "Эти файлы игры отличаются от штатных, а записей о них в Astral нет. Оригинальную папку игры Astral не меняет: вернуть их может только проверка файлов в магазине.",
              )}
        </p>
        <p>
          {tr("Паки игры: {names}").replace(
            "{names}",
            leftoverNames(view.packs),
          )}
        </p>
        {outcome?.reason === "game-running" ? (
          <p>{tr("Закройте GTA V: пока игра запущена, её файлы заняты.")}</p>
        ) : null}
        {failed ? (
          <p>
            {tr(
              "Не удалось вернуть файлов: {count}, они остались как были",
            ).replace("{count}", String(failed))}
          </p>
        ) : null}
        {outcome?.restored?.length ? (
          <p>
            {tr("Возвращено файлов: {count}").replace(
              "{count}",
              String(outcome.restored.length),
            )}
          </p>
        ) : null}
        {mode === "verify" && !canOpenVerify ? (
          <p>
            {tr(
              "Проверьте целостность файлов GTA V в {store} и откройте библиотеку снова.",
            ).replace("{store}", store)}
          </p>
        ) : null}
      </div>
      {mode === "restore" ? (
        <Button variant="secondary" disabled={busy} onClick={restore}>
          {busy ? tr("Возвращаю…") : tr("Вернуть штатные")}
        </Button>
      ) : canOpenVerify ? (
        <Button variant="secondary" disabled={busy} onClick={verify}>
          {tr("Проверить файлы в {store}").replace("{store}", store)}
        </Button>
      ) : null}
    </section>
  );
}
