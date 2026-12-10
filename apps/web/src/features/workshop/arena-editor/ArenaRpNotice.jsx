/*
 * Строка над панелью мастерской арены (09.12.2026): на GTA 5 RP арена едет контейнером `update.rpf` частью файлов, и человек ставил её ~4 минуты, не зная, что часть работы в игре не появится
 * (зал, звезда, полотна у арок, вид вдали). Пока режим RP для мест включён (ответ приложения, `rageRpModeOn("places")`) и выбран сервер GTA 5 RP, окно до «Применить» говорит словами, что видно и что нет
 * (`arena-rp-preview.js` — расчёт, `arena-rp-notice.js` — слова). Режим выключен, другой сервер, в работе нечего ставить — строки нет.
 */
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { arenaRpPreview } from "@modovik/climb-contract/recolor/arena-rp-preview";
import { useTr } from "../../../locales/ui.js";
import { rageRpModeOn, refreshRageMp } from "../install-queue/rage-pack.js";
import { arenaRpNoticeText } from "./arena-rp-notice.js";

export default function ArenaRpNotice({ project }) {
  useTr();
  const [on, setOn] = useState(() => rageRpModeOn("places"));
  useEffect(() => {
    let alive = true;
    void refreshRageMp().then(() => {
      if (alive) setOn(rageRpModeOn("places"));
    });
    return () => {
      alive = false;
    };
  }, []);
  /* Расчёт разбирает всю работу: на ползунке он не должен тормозить кадр. */
  const settled = useDeferredValue(project);
  const preview = useMemo(
    () => (on ? arenaRpPreview(settled) : null),
    [on, settled],
  );
  const text = arenaRpNoticeText(preview);
  if (!text) return null;
  return (
    <div className="arena-rp-notice" role="note">
      <p className="arena-hint">{text}</p>
    </div>
  );
}
