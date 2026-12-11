import { useEffect, useRef } from "react";
import { MINIMAP_WIDGET_LABELS } from "../MinimapPreview.jsx";
import { useMinimapCopy } from "../minimap-lang.js";
import { tr, useTr } from "../../../../locales/ui.js";
import { SCREEN_NUDGE, SCREEN_NUDGE_LARGE } from "./screen-indicator.js";
import {
  SCREEN_MAP_ID,
  moveScreenGroup,
  nextScreenGroup,
  screenBoxOf,
  screenFrameOf,
  screenPickIds,
} from "./screen-move.js";

/*
 * Кадр «Где стоят» в виде V1 при «Двигать по экрану» (владелец, 11.12.2026 ~00:55).
 *
 * Каждый элемент — полосы HP и брони, значки, цифры и сама мини-карта — лежит на кадре прозрачной коробкой ровно своего размера
 * (`screenBoxOf`). Щелчок берёт элемент, и его тут же можно тянуть; Ctrl (⌘) + щелчок добавляет элемент к выбору или убирает из
 * него, и выбранные тянутся вместе. Пунктир — только у выбранных: большой рамки вокруг всей группы HP нет. Щелчок по пустому
 * месту кадра снимает выбор (`onClear` у слоя).
 *
 * Протяжка идёт черновиком (`onDraft`) — кадр показывает его, а в проект и историю сдвиг уходит одним шагом на отпускании
 * (`onMove`); стрелки (0,01 экрана, с Shift — 0,05) двигают выбор сразу. Выбор элемента HP отдаётся и панели (`onSelect`): поля
 * «по горизонтали / по вертикали» правят тот же элемент. Строку «Где стоят» выбор не закрывает.
 */

const ARROW_STEPS = Object.freeze({
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
});

const percent = (value) => `${value * 100}%`;
const vitalsOf = (ids) => ids.filter((id) => id !== SCREEN_MAP_ID);

/**
 * @param {object} props
 * @param {object} props.config проект, как его показывает кадр (с черновиком сдвига)
 * @param {object} props.baseConfig проект без черновика: от него считается сдвиг
 * @param {object} props.screen экран игры, под которым показан кадр (`minimapPreviewScreen`)
 * @param {string[]} props.group выбранные (`"map"` — мини-карта)
 * @param {(ids: string[]) => void} props.onGroup новый выбор
 * @param {string|null} [props.selected] элемент, взятый в панели
 * @param {(id: string) => void} [props.onSelect] элемент HP взят на кадре
 * @param {(move: object|null) => void} props.onDraft черновик сдвига; `null` — протяжка кончилась
 * @param {(move: object, label: string) => void} props.onMove сдвиг, который уходит в проект
 */
export function ScreenPick({
  config,
  baseConfig,
  screen,
  group,
  onGroup,
  selected = null,
  onSelect = null,
  onDraft,
  onMove,
}) {
  useTr();
  const copy = useMinimapCopy();
  const dragRef = useRef(null);
  const frame = screenFrameOf(config, screen);
  const ids = screenPickIds(config);
  const present = group.filter((id) => ids.includes(id));

  /* Элемент, взятый в панели (список «Рядом с прицелом»), становится выбором и на кадре. Первый показ выбор не трогает: пунктира
     нет, пока человек сам ничего не взял. */
  const seen = useRef(selected);
  useEffect(() => {
    if (selected === seen.current) return;
    seen.current = selected;
    if (selected && ids.includes(selected) && !group.includes(selected))
      onGroup([selected]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const pickVital = (id) => {
    if (id && id !== SCREEN_MAP_ID) {
      seen.current = id;
      onSelect?.(id);
    }
  };
  const movedLabel = (picked) => {
    if (picked.length > 1)
      return tr("Выбранные элементы сдвинуты вместе ({0})").replace(
        "{0}",
        String(picked.length),
      );
    return picked[0] === SCREEN_MAP_ID
      ? tr("Перемещена мини-карта")
      : copy.widgetMoved(MINIMAP_WIDGET_LABELS[picked[0]]);
  };
  const nudgedLabel = (picked) => {
    if (picked.length > 1)
      return tr("Выбранные элементы сдвинуты вместе ({0})").replace(
        "{0}",
        String(picked.length),
      );
    return picked[0] === SCREEN_MAP_ID
      ? tr("Мини-карта сдвинута с клавиатуры")
      : copy.widgetNudged(MINIMAP_WIDGET_LABELS[picked[0]]);
  };

  const start = (event, id) => {
    if (event.button !== 0) return;
    const layer = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!layer?.width || !layer?.height) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.focus?.({ preventScroll: true });
    const toggle = event.ctrlKey || event.metaKey;
    let picked;
    let collapse = false;
    if (toggle) {
      picked = nextScreenGroup(present, id, true);
      onGroup(picked);
      /* Убрали из выбора — тянуть нечего; панели достаётся последний оставшийся элемент HP. */
      if (!picked.includes(id)) {
        pickVital(vitalsOf(picked).at(-1));
        return;
      }
      pickVital(id);
    } else if (present.includes(id)) {
      /* Взяли один из выбранных — тянется весь выбор; щелчок без движения оставит только его. */
      picked = present;
      collapse = present.length > 1;
      pickVital(id);
    } else {
      picked = [id];
      onGroup(picked);
      pickVital(id);
    }
    dragRef.current = {
      id,
      picked,
      collapse,
      layer,
      startX: event.clientX,
      startY: event.clientY,
      last: null,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const move = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    event.stopPropagation();
    const result = moveScreenGroup(baseConfig, {
      ids: drag.picked,
      dx: (event.clientX - drag.startX) / drag.layer.width,
      dy: (event.clientY - drag.startY) / drag.layer.height,
      screen,
    });
    drag.last = result.map || result.widgets ? result : null;
    onDraft(drag.last);
  };
  const stop = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    event.stopPropagation();
    dragRef.current = null;
    onDraft(null);
    if (drag.last) onMove(drag.last, movedLabel(drag.picked));
    else if (drag.collapse) onGroup([drag.id]);
  };
  const nudge = (event, id) => {
    const direction = ARROW_STEPS[event.key];
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    const picked = present.includes(id) ? present : [id];
    if (!present.includes(id)) {
      onGroup(picked);
      pickVital(id);
    }
    const step = event.shiftKey ? SCREEN_NUDGE_LARGE : SCREEN_NUDGE;
    const result = moveScreenGroup(baseConfig, {
      ids: picked,
      dx: direction[0] * step,
      dy: direction[1] * step,
      screen,
    });
    if (result.map || result.widgets) onMove(result, nudgedLabel(picked));
  };

  return ids.map((id) => {
    const box = screenBoxOf(config, frame, id);
    if (!box) return null;
    const isPicked = present.includes(id);
    const name =
      id === SCREEN_MAP_ID
        ? tr("Мини-карта на экране: перетащите или двигайте стрелками")
        : copy.widgetDrag(MINIMAP_WIDGET_LABELS[id]);
    return (
      <button
        key={id}
        type="button"
        className={`mmc-pick${id === SCREEN_MAP_ID ? " is-map" : ""}${isPicked ? " is-picked" : ""}`}
        data-pick={id}
        aria-label={name}
        title={name}
        aria-pressed={isPicked}
        style={{
          left: percent(box.left),
          top: percent(box.top),
          width: percent(box.right - box.left),
          height: percent(box.bottom - box.top),
        }}
        /* Коробка — ровно место элемента на экране игры, а не кнопка интерфейса: значок, цифры и полоса бывают меньше мишени и
           ложатся друг на друга, и это суть кадра. Мишень шире самой коробки (`::after`). */
        data-audit-ignore="hit-target covered"
        onPointerDown={(event) => start(event, id)}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={stop}
        onKeyDown={(event) => nudge(event, id)}
      />
    );
  });
}
