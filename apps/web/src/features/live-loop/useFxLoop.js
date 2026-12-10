/*
 * Петля для режима редактора или карточки (`docs/fx-loops.md`): список петель из манифеста и выбранная запись. Как `useFxScene`, но без загрузки плит: их ведёт
 * проигрыватель (`FxLoopStage`). Состояния:
 *
 *   off     — выключено (`enabled: false`);
 *   listing — читаем манифест (хозяин пока показывает прежнее: кадры сцен v1 / прежнюю сцену);
 *   none    — для режима петель нет (SET пуст, набор не выложен, CDN недоступен) — всё остаётся как было;
 *   ready   — `entry` выбрана.
 *
 * `bone`, `view`, `distance` выбирают петлю так же, как у сцен (`chooseView`, `chooseDistance`): желаемого нет — соседнее; что есть — в `choices`, по нему
 * редактор рисует переключатели «Вблизи / Вдали» и «Ракурс кадра» (их нет, пока выбирать не из чего).
 */
import { useEffect, useMemo, useState } from "react";
import { loopChoices, viewOf } from "@modovik/fx-loops/format.js";
import { chooseDistance, chooseView } from "../workshop/fx-frame/useFxScene.js";
import { loopSource } from "./loop-source.js";

const EMPTY = Object.freeze([]);

export function useFxLoop({ mode, bone, view: wantedView, distance: wantedDistance, enabled = true, source = null }) {
  const [list, setList] = useState({ key: "", all: EMPTY });
  const key = `${mode}|${bone || ""}`;
  const loops = source || loopSource();

  useEffect(() => {
    if (!enabled) return undefined;
    let current = true;
    loops
      .list({ mode, bone })
      .then((all) => current && setList({ key, all }))
      .catch(() => current && setList({ key, all: EMPTY }));
    return () => {
      current = false;
    };
  }, [enabled, loops, key, mode, bone]);

  const all = list.key === key ? list.all : EMPTY;
  const choices = useMemo(() => loopChoices(all), [all]);
  const view = chooseView(wantedView, choices.views);
  const distances = useMemo(() => loopChoices(all, { view }).distances, [all, view]);
  const distance = chooseDistance(wantedDistance, distances);
  const entry = useMemo(() => all.find((item) => viewOf(item) === view && (!distance || item.distance === distance)) || null, [all, view, distance]);
  const listed = list.key === key;
  let status = "listing";
  if (!enabled) status = "off";
  else if (listed) status = entry ? "ready" : "none";
  return { status, entry, view, distance, choices: { views: choices.views, distances } };
}
