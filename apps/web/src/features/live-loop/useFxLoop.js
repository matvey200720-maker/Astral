/*
 * Петля для режима редактора или карточки (`docs/fx-loops.md`): список петель из манифеста и выбранная запись. Как `useFxScene`, но без загрузки плит: их ведёт
 * проигрыватель (`FxLoopStage`). Состояния:
 *
 *   off     — выключено (`enabled: false`);
 *   listing — читаем манифест (хозяин пока показывает прежнее: кадры сцен v1 / прежнюю сцену);
 *   none    — для режима петель нет (SET пуст, набор не выложен, CDN недоступен) — всё остаётся как было;
 *   ready   — `entry` выбрана.
 *
 * `weaponGroups` (группы оружия мода), `weapon` (выбранная вкладка), `bone`, `view`, `distance` выбирают петлю (`loop-pick.js`): желаемого нет — соседнее;
 * что есть — в `choices`, по нему редактор рисует переключатели «Оружие в кадре», «Вблизи / Вдали» и «Ракурс кадра» (их нет, пока выбирать не из чего).
 *
 * `neighbours` — записи, что откроют остальные вкладки оружия: крючок для предзагрузки, чтобы смена вкладки не ждала сети.
 */
import { useEffect, useMemo, useState } from "react";
import { loopAxes, pickLoop } from "./loop-pick.js";
import { loopSource } from "./loop-source.js";

const EMPTY = Object.freeze([]);
const union = (a, b) => [...new Set([...(a || []), ...(b || [])])];

export function useFxLoop({ mode, bone, axisBones = null, weaponGroups = null, weapon: wantedWeapon, view: wantedView, distance: wantedDistance, enabled = true, source = null }) {
  const [list, setList] = useState({ key: "", mode: "", all: EMPTY });
  const key = `${mode}|${bone || ""}`;
  const loops = source || loopSource();

  useEffect(() => {
    if (!enabled) return undefined;
    let current = true;
    loops
      .list({ mode, bone })
      .then((all) => current && setList({ key, mode, all }))
      .catch(() => current && setList({ key, mode, all: EMPTY }));
    return () => {
      current = false;
    };
  }, [enabled, loops, key, mode, bone]);

  /*
   * `axisBones` — кости всех зон, что хозяин даёт выбрать: оси строки выбора считаются по записям их всех (`loopAxes`), чтобы состав кнопок не менялся от зоны.
   * Список режима без кости читается из того же манифеста (сети больше нет).
   */
  const bonesKey = bone && Array.isArray(axisBones) ? axisBones.join(",") : "";
  const [wide, setWide] = useState({ key: "", all: EMPTY });
  const wideKey = bonesKey ? `${mode}|${bonesKey}` : "";
  useEffect(() => {
    if (!enabled || !wideKey) return undefined;
    let current = true;
    const bones = bonesKey.split(",");
    loops
      .list({ mode })
      .then((every) => current && setWide({ key: wideKey, all: every.filter((entry) => bones.includes(entry.bone)) }))
      .catch(() => current && setWide({ key: wideKey, all: EMPTY }));
    return () => {
      current = false;
    };
  }, [enabled, loops, wideKey, mode, bonesKey]);
  const wideAll = wide.key === wideKey && wideKey ? wide.all : EMPTY;

  /* Сменили зону (кость) того же режима — пока читается новый список, держим прежний: вид не снимается и не мигает пустым местом. */
  const listed = list.key === key || (list.mode === mode && list.all.length > 0);
  const all = listed ? list.all : EMPTY;
  /* Список групп приходит новым массивом на каждой отрисовке хозяина: выбор пересчитывается, только когда сменился состав. «Любое» и «никакое» различаются. */
  const groupsKey = Array.isArray(weaponGroups) ? weaponGroups.join(",") : null;
  const picked = useMemo(() => {
    const wanted = { weaponGroups: groupsKey === null ? null : groupsKey.split(",").filter(Boolean), weapon: wantedWeapon, view: wantedView, distance: wantedDistance };
    const own = pickLoop(all, wanted);
    const axes = loopAxes(wideAll.length ? wideAll : all, wanted);
    own.choices = { ...own.choices, allWeapons: union(axes.weapons, own.choices.weapons), allViews: union(axes.views, own.choices.allViews), allDistances: union(axes.distances, own.choices.allDistances) };
    const neighbours = own.choices.weapons.filter((group) => group !== own.weapon).map((group) => pickLoop(all, { ...wanted, weapon: group }).entry).filter(Boolean);
    return { ...own, neighbours };
  }, [all, wideAll, groupsKey, wantedWeapon, wantedView, wantedDistance]);
  let status = "listing";
  if (!enabled) status = "off";
  else if (listed) status = picked.entry ? "ready" : "none";
  return { status, ...picked };
}
