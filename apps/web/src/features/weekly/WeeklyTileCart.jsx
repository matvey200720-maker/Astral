import CartButton from "../cart/CartButton.jsx";
import { useWeeklyInfo } from "./weekly-store.js";

/*
 * Корзина на плитке каталога у карты «Витрины недели» (05.12.2026): пока буст или поддержка активны — обычная, закончились — её
 * нет, как и «Установить» на странице мода (`WideActions.jsx`, «Недоступно»). Плитка берёт этот значок только у `weeklyPick`,
 * остальные плитки на витрину не подписываются.
 */
export default function WeeklyTileCart({ mod }) {
  const weekly = useWeeklyInfo(mod.id);
  if (weekly && !weekly.available) return null;
  return <CartButton mod={mod} compact />;
}
