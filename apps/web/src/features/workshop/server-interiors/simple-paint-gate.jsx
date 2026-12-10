/*
 * «Интерьеры серверов», простой режим: «Обновляю…» на перекраске группы без тяжёлого кадра щелчка (02.12.2026, замер в настоящем Electron: щелчок по цвету группы — синхронная
 * перерисовка всего дерева редактора только ради флага `isPending`, при ×4 около 115 мс из 320–370 мс кадра щелчка).
 *
 * `useTransition` сидел в большом хуке `useServerSimpleMode`, поэтому смена его флага перерисовывала весь редактор. Теперь флаг живёт в крошечном компоненте `PaintBusy`:
 * щелчок сразу зажигает «Обновляю…» (перерисовывается только он), сама правка работы идёт переходом на следующем кадре — после отрисовки надписи (`afterPaint`) — и надпись
 * гаснет, когда переход лёг. Нет компонента на экране (тест хука, панель закрыта) — правка идёт переходом сразу, как раньше.
 */

import { startTransition as plainTransition, useEffect, useState, useTransition } from "react";
import { tr, useTr } from "../../../locales/ui.js";

/** Выполнить после того, как браузер отрисовал кадр: `requestAnimationFrame`, затем задача (иначе работа шла бы до отрисовки надписи). */
export function afterPaint(run) {
  if (typeof requestAnimationFrame !== "function") {
    setTimeout(run, 0);
    return;
  }
  requestAnimationFrame(() => setTimeout(run, 0));
}

/** Ворота перекраски: `paint(work)` — «Обновляю…» сразу и `work` переходом со следующего кадра; без показанной надписи — `work` переходом сразу. */
export function createPaintGate() {
  let face = null;
  return {
    bind(next) {
      face = next;
    },
    paint(work) {
      if (!face) {
        plainTransition(work);
        return;
      }
      const shown = face;
      shown.arm();
      afterPaint(() => {
        /* Надпись ушла с экрана, пока ждали кадр: работа всё равно идёт, но уже без неё. */
        if (face === shown) shown.run(work);
        else plainTransition(work);
      });
    },
  };
}

/** Надпись «Обновляю…»: свой флаг ожидания и своя перерисовка, редактор вокруг не трогается. */
export function PaintBusy({ gate }) {
  useTr();
  const [armed, setArmed] = useState(false);
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    if (!gate) return undefined;
    const face = {
      arm: () => setArmed(true),
      run: (work) => {
        startTransition(work);
        setArmed(false);
      },
    };
    gate.bind(face);
    return () => gate.bind(null);
  }, [gate, startTransition]);
  if (!armed && !pending) return null;
  return (
    <p className="fx-hint" role="status">
      {tr("Обновляю…")}
    </p>
  );
}
