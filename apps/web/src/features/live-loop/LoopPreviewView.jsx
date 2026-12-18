import { useCallback, useEffect, useRef, useState } from "react";
import { BONE_OF_ZONE } from "../workshop/fx-frame/frame-shot-plan.js";
import { prefetchPtfxBase, usePtfxBase } from "../../components/desktop/workshop/ptfx/ptfx-base-store.js";
import { useRememberedState } from "../../section-memory.js";
import { tr, useTr } from "../../locales/ui.js";
import LoopEffectStage from "./LoopEffectStage.jsx";
import { useFxLoop } from "./useFxLoop.js";

/*
 * Живой вид «Полного предпросмотра» части-эффекта (трассер, попадания, килл-эффект): запись из игры идёт петлёй, эффект автора рисует Astral поверх (`docs/fx-loops.md`, `LoopEffectStage`).
 * Данные — ровно то, что нужно рисовальщику (`loop-preview-source.js`): картинка следа, зоны попаданий, проект килла. Вкладка оружия, ракурс и расстояние помнятся теми же ключами, что в редакторе.
 *
 * Вид отвечает окну (`PreviewWindow`) один раз: `onReady` — первый кадр петли на экране; `onFail(слова)` — петли нет или она не открылась: окно снимает вид и оставляет фото.
 * Пока манифест читается, вид молчит (на месте фото и загрузчик окна): пустых плашек нет.
 */

const ZONE_BONES = Object.freeze(Object.values(BONE_OF_ZONE));

function Gone({ onFail, words }) {
  useEffect(() => {
    onFail?.(words);
  }, [onFail, words]);
  return null;
}

export default function LoopPreviewView({ data, onReady, onFail }) {
  useTr();
  const mode = data.mode;
  const ptfx = usePtfxBase();
  useEffect(() => {
    prefetchPtfxBase();
  }, []);
  const [zone, setZone] = useState("body");
  const [rememberedWeapon, setRememberedWeapon] = useRememberedState(`fxFrame:${mode}:weapon`, "");
  const [rememberedView, setRememberedView] = useRememberedState(`fxFrame:${mode}:view`, "");
  const [rememberedDistance, setRememberedDistance] = useRememberedState(`fxFrame:${mode}:distance`, "");
  const loop = useFxLoop({
    mode,
    bone: mode === "hit" ? BONE_OF_ZONE[zone] || "chest" : undefined,
    /* Оси строки выбора — по записям всех зон: состав кнопок не меняется от «В тело» / «В голову». */
    axisBones: mode === "hit" ? ZONE_BONES : null,
    weaponGroups: data.weaponGroups,
    weapon: rememberedWeapon || undefined,
    view: rememberedView || undefined,
    distance: rememberedDistance || undefined,
  });

  const answered = useRef(false);
  const onStatus = useCallback(
    (status) => {
      if (answered.current || status.status !== "ready") return;
      answered.current = true;
      onReady?.();
    },
    [onReady],
  );

  if (loop.status === "listing" || loop.status === "off") return null;
  if (loop.status === "none") return <Gone onFail={onFail} words={tr("Живой записи из игры для этого эффекта пока нет")} />;
  return (
    <div className="pv-loop">
      <LoopEffectStage
        data={data}
        loop={loop}
        base={ptfx.base}
        size="full"
        controls
        zone={zone}
        onZone={setZone}
        onWeapon={setRememberedWeapon}
        onView={setRememberedView}
        onDistance={setRememberedDistance}
        onStatus={onStatus}
        fallback={<Gone onFail={onFail} words={tr("Живую запись из игры открыть не удалось — предпросмотра нет")} />}
      />
    </div>
  );
}
