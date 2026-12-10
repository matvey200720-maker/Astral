import { useLayoutEffect, useRef } from "react";
import {
  RailBadge,
  RailTip,
} from "../../components/desktop/navigation/rail-glyphs.jsx";
import { tr, useTr } from "../../locales/ui.js";
import { DiamondHeartGlyph } from "./weekly-glyphs.jsx";
import { unopenedCount, useWeekly, weeklyShown } from "./weekly-store.js";

/*
 * Кнопка «Витрина недели» в нижней группе рейки, прямо над корзиной (макет «Итог: витрина над корзиной», 05.12.2026): стоит у
 * всех и всегда, если облако отдаёт витрину. Облако без витрины (edge до выкладки её сервера) — кнопки нет, а не пустой значок;
 * до первого ответа кнопка стоит, только если облако с витриной уже отвечало раньше (`weeklyShown`). Число в углу — сколько открытых карт этой недели ещё не перевёрнуто; без буста и поддержки числа нет.
 * «Подарок дня» адвента встаёт над этой кнопкой (`GiftButton.jsx`).
 *
 * Рейка (`DesktopNavigation.jsx`) отдаёт свою страницу, закрыта ли область справа (загрузки, настройки) и переход с движением
 * значка; горит кнопка, когда открыта сама витрина. Задержку появления (`--rail-index`) кнопка берёт у корзины под собой: они
 * въезжают вместе.
 */
export default function WeeklyRailButton({
  page,
  covered = false,
  navigateWithMotion,
}) {
  useTr();
  const ref = useRef(null);
  const weekly = useWeekly();
  const { data, flipped } = weekly;
  const shown = weeklyShown(weekly);
  const count = unopenedCount(data, flipped);
  const active = !covered && page === "weekly";
  const label = tr("Витрина недели");

  useLayoutEffect(() => {
    const node = ref.current;
    const index =
      node?.nextElementSibling?.style.getPropertyValue("--rail-index");
    if (index) node.style.setProperty("--rail-index", index);
  }, [shown]);

  if (!shown) return null;
  return (
    <button
      type="button"
      ref={ref}
      className={`sidebar-weekly-button${active ? " active" : ""}${count > 0 ? " has-unopened" : ""}`}
      onClick={(event) =>
        navigateWithMotion?.(event, "weekly", "is-nav-icon-pop")
      }
      aria-label={count > 0 ? `${label}: ${count}` : label}
      aria-current={active ? "page" : undefined}
    >
      <span className="weekly-rail-glow" aria-hidden="true" />
      <DiamondHeartGlyph className="weekly-rail-glyph" />
      {count > 0 && <RailBadge count={count} className="is-weekly" />}
      <RailTip label={label} />
    </button>
  );
}
