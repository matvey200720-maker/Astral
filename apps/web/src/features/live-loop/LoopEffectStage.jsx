import { memo, useEffect, useMemo, useState } from "react";
import { weaponGroupOf } from "@modovik/fx-loops/weapon-groups.js";
import { emptySlot, slotOf } from "../catalog/part-covers/fx-frame-cover.js";
import { authorHitBase } from "./author-hit-base.js";
import FxKillLoopStage from "./FxKillLoopStage.jsx";
import FxLoopStage from "./FxLoopStage.jsx";

/*
 * Живая петля с эффектом автора из файлов части (`loop-preview-source.js`): один рисовальщик на «Полный предпросмотр» (`size="full"`, органы кадра) и на карточку каталога (`size="card"`,
 * без органов, общий контекст окна). `data` — ответ `loadLoopPreview`: у трассера картинка следа (`dds`) или профиль, у попаданий зоны, у килла проект. `loop` — `useFxLoop` того же режима.
 */

/** Трассер под запись: тот, что ляжет на её ствол; нет такого — тот, у кого больше стволов выбранной группы; нет и его — основной (`data`). */
export function lookForLoop(data, loop) {
  const looks = data.looks || [];
  const inGroup = (look) => look.weapons.filter((weapon) => weaponGroupOf(weapon) === loop?.weapon).length;
  const onStick = looks.find((look) => inGroup(look) && look.weapons.includes(loop?.entry?.weapon));
  if (onStick) return onStick;
  const most = [...looks].sort((a, b) => inGroup(b) - inGroup(a))[0];
  return most && inGroup(most) ? most : data;
}

/*
 * База сцены попаданий с правилом автора из кита (`author-hit-base.js`). Пока она собирается, играет база игрока: клона автора в ней нет, и зона молчит, а не рисует чужое.
 */
function useAuthorBase(base, card) {
  const [made, setMade] = useState(null);
  useEffect(() => {
    if (!card || !base) return undefined;
    let alive = true;
    authorHitBase(base, card).then(
      (result) => alive && setMade({ from: base, card, base: result.base || null }),
      () => alive && setMade({ from: base, card, base: null }),
    );
    return () => {
      alive = false;
    };
  }, [base, card]);
  return card && made?.from === base && made.card === card && made.base ? made.base : base;
}

function LoopEffectStage({ data, loop, base = null, size = "full", controls = true, share = false, zone = "body", onZone = null, onWeapon = null, onView = null, onDistance = null, onStatus = null, fallback = null, source = null, createStage, createPlayer }) {
  const mode = data.mode;
  const authored = useAuthorBase(base, data.authorHit?.card ?? null);
  const look = mode === "tracer" ? lookForLoop(data, loop) : null;
  /* След: картинка автора из файла части на штатном размере слота; «без трассера» — прозрачный слот. */
  const slot = useMemo(() => {
    if (mode !== "tracer") return null;
    if (look.off) return emptySlot(base);
    return data.dds ? slotOf(data.dds, base) : null;
  }, [mode, data.dds, look?.off, base]);
  const common = { loop, size, controls, share, onWeapon, onView, onDistance, onStatus, fallback, source, createStage, createPlayer };
  if (mode === "kill") return <FxKillLoopStage project={data.project} {...common} />;
  if (mode === "hit") return <FxLoopStage mode="hit" zone={zone} onZone={onZone} zones={data.zones} base={authored} {...common} />;
  return <FxLoopStage mode="tracer" slot={slot} tracer={look.profile} base={base} {...common} />;
}

export default memo(LoopEffectStage);
