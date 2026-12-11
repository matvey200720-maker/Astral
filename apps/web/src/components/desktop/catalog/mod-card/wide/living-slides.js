import { useCallback, useMemo, useRef, useState } from "react";

/*
 * Мёртвые слайды (владелец, 09.12.2026): картинка, что не загрузилась и после повторов, и ролик, которого на YouTube больше нет, из ленты уходят.
 * Без сети не убирается ничего (это не слайд мёртвый), и последний кадр ленты остаётся всегда: пустой галереи вместо серого места не будет.
 */

const alive = (all, dead) => all.filter((entry) => !dead.has(entry.key));

/**
 * `[кадры ленты, убрать(key)]`. `setActive` — номер текущего кадра ленты: ушёл кадр левее — текущий остаётся тем же.
 */
export function useLivingSlides(all, setActive) {
  const gone = useRef(new Set());
  const [dead, setDead] = useState(gone.current);
  const items = useMemo(() => {
    const left = alive(all, dead);
    return left.length ? left : all;
  }, [all, dead]);
  const drop = useCallback(
    (key) => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const before = alive(all, gone.current);
      const at = before.findIndex((entry) => entry.key === key);
      if (at < 0 || before.length < 2) return;
      gone.current = new Set(gone.current).add(key);
      setDead(gone.current);
      setActive((current) => (at < current ? current - 1 : current));
    },
    [all, setActive],
  );
  return [items, drop];
}
