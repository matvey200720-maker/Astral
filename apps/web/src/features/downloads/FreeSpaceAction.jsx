import { useState } from "react";
import { desktopHost } from "../../api.js";
import { formatSize, sizeUnits } from "../../catalog-utils.js";
import Button from "../../components/ui/Button.jsx";
import { detailedStorageCopy } from "../../components/desktop/settings/storage-copy.js";
import { currentUiLanguage, useTr } from "../../locales/ui.js";
import { describeInstallFailure } from "../../utils/installFailure.js";
import "./hung-game.css";

/*
 * «Очистить кэш сейчас» под отказом «мало места» (журнал игрока 27.11.2026: диск C: забит, а человеку не говорилось, что занимает
 * место и что его освободит). Кнопка — та же, что в «Настройки → Хранилище»: скачанные пакеты и брошенные копии Astral, моды, работы
 * мастерской и откат остаются (`IPC.CLEAR_CACHE`). Только по нажатию; сам Astral ничего не удаляет. Сколько освобождено — словами
 * после уборки: заранее это число неизвестно.
 */
export const isNoSpaceRefusal = (text) =>
  describeInstallFailure({ message: String(text || "") }, "ru")?.kind ===
  "no-space";

export default function FreeSpaceAction({ text, onBusy = undefined }) {
  useTr();
  const [phase, setPhase] = useState("idle");
  const [freed, setFreed] = useState(0);
  const host = desktopHost();
  if (!isNoSpaceRefusal(text) || !host?.clearCache) return null;
  const language = currentUiLanguage();
  const copy = detailedStorageCopy[language] || detailedStorageCopy.en;

  async function clear() {
    if (phase === "working") return;
    setPhase("working");
    onBusy?.(true);
    try {
      const before = Number((await host.getStorageStatus?.())?.usedBytes) || 0;
      const result = await host.clearCache();
      const after = Number(result?.usedBytes) || 0;
      const tidied = Math.max(0, Number(result?.tidiedBytes) || 0);
      setFreed(Math.max(0, before - after) + tidied);
      setPhase("done");
    } catch {
      setPhase("failed");
    } finally {
      onBusy?.(false);
    }
  }

  return (
    <div className="hung-game free-space-action">
      {phase === "done" ? (
        <p role="status">
          {copy.clearedSize(
            formatSize(freed, language) || `0 ${sizeUnits(language).mb}`,
          )}
        </p>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          disabled={phase === "working"}
          onClick={clear}
        >
          {copy.clear}
        </Button>
      )}
    </div>
  );
}
