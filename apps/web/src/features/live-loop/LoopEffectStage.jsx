import { memo, useMemo } from "react";
import { emptySlot, slotOf } from "../catalog/part-covers/fx-frame-cover.js";
import FxKillLoopStage from "./FxKillLoopStage.jsx";
import FxLoopStage from "./FxLoopStage.jsx";

/*
 * Живая петля с эффектом автора из файлов части (`loop-preview-source.js`): один рисовальщик на «Полный предпросмотр» (`size="full"`, органы кадра) и на карточку каталога (`size="card"`,
 * без органов, общий контекст окна). `data` — ответ `loadLoopPreview`: у трассера картинка следа (`dds`) или профиль, у попаданий зоны, у килла проект. `loop` — `useFxLoop` того же режима.
 */
function LoopEffectStage({ data, loop, base = null, size = "full", controls = true, share = false, zone = "body", onZone = null, onView = null, onDistance = null, onStatus = null, fallback = null, source = null, createStage, createPlayer }) {
  const mode = data.mode;
  /* След: картинка автора из файла части на штатном размере слота; «без трассера» — прозрачный слот. */
  const slot = useMemo(() => {
    if (mode !== "tracer") return null;
    if (data.off) return emptySlot(base);
    return data.dds ? slotOf(data.dds, base) : null;
  }, [mode, data.dds, data.off, base]);
  const common = { loop, size, controls, share, onView, onDistance, onStatus, fallback, source, createStage, createPlayer };
  if (mode === "kill") return <FxKillLoopStage project={data.project} {...common} />;
  if (mode === "hit") return <FxLoopStage mode="hit" zone={zone} onZone={onZone} zones={data.zones} base={base} {...common} />;
  return <FxLoopStage mode="tracer" slot={slot} tracer={data.profile} base={base} {...common} />;
}

export default memo(LoopEffectStage);
