/*
 * «Интерьеры серверов»: листы крупной вещи считаются вне кадра щелчка (`items-panel/item-element-prepare.js`); пока не готовы,
 * вещь отвечает «ещё нет», и страница вещи пишет «Считаю листы…». Мелкая вещь считается разом, как раньше: строка не мигает.
 * Сорвался счёт — вещь считается прежним путём.
 */

import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { prepareElementFacts } from "../items-panel/item-element-prepare.js";
import { elementFactsPending } from "../items-panel/item-elements.js";

/* Столько треугольников листы вещи считаются разом за несколько миллисекунд. */
export const SYNC_ITEM_TRIANGLES = 1500;

const trianglesByEntity = (asset) => {
  const counts = new Map();
  for (const mesh of asset?.meshes || [])
    counts.set(
      mesh.entity,
      (counts.get(mesh.entity) || 0) + (mesh.indices?.length || 0) / 3,
    );
  return counts;
};

/** `ready(номер)` — листы вещи можно читать сразу; `version` растёт, когда досчиталась очередная вещь. */
export function useServerElementFacts(asset) {
  const [version, setVersion] = useState(0);
  const triangles = useMemo(() => trianglesByEntity(asset), [asset]);
  /* Что про эту сцену уже известно: готовые, в очереди, сорвавшиеся. */
  const state = useMemo(
    () => ({ asset, done: new Set(), running: new Set() }),
    [asset],
  );
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const ready = useCallback(
    (entity) => {
      const { done, running } = state;
      if (!asset || done.has(entity)) return true;
      if (
        (triangles.get(entity) || 0) <= SYNC_ITEM_TRIANGLES ||
        !elementFactsPending(asset, entity)
      ) {
        done.add(entity);
        return true;
      }
      if (!running.has(entity)) {
        running.add(entity);
        const settle = () => {
          running.delete(entity);
          done.add(entity);
          /* Дорисовка органов и «Из чего» — переходом: React режет её на куски. */
          if (alive.current)
            startTransition(() => setVersion((now) => now + 1));
        };
        prepareElementFacts(asset, entity).then(settle, settle);
      }
      return false;
    },
    [asset, state, triangles],
  );
  return { ready, version };
}
