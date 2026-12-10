import { useEffect, useState } from "react";
import {
  DiscordLogo,
  SquaresFour,
  Wrench,
} from "../../components/ui/icons.jsx";
import { useTr } from "../../locales/ui.js";
import { prizeMods } from "./prize-mods.js";
import { dayDeadline, remainingParts, taskPlace } from "./task-places.js";

// Общее у двух видов открытки дня («панель» и «раскрытая открытка»): состояние двери, куда ведёт кнопка, подписи и время до
// конца дня по Москве. Вид выбирает `?xmas-card=b` (стенд, пока владелец не выбрал): без параметра — панель.

const WHERE = {
  catalog: ["Каталог", SquaresFour],
  workshop: ["Мастерская", Wrench],
  discord: ["Общий чат Discord", DiscordLogo],
};

/** Какой вид открытки просят в адресе: `b` — раскрытая открытка, всё остальное — панель. */
export function cardViewParam() {
  try {
    return new URLSearchParams(globalThis.location?.search).get("xmas-card") ===
      "b"
      ? "b"
      : "a";
  } catch {
    return "a";
  }
}

export function statusOf(door) {
  if (door.state === "claimed") return "claimed";
  if (door.state === "missed") return "missed";
  return door.task?.done ? "ready" : "waiting";
}

// До конца двери по Москве: часы окна, раз в полминуты; это подпись, забор и зачёт решает сервер.
function useRemaining(today, active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [active]);
  return active ? Math.max(0, dayDeadline(today, now) - now) : null;
}

/** Всё, что открытка пишет словами и где стоит её кнопка: одинаково для обоих видов. */
export function useCardCopy({ door, today }) {
  const tr = useTr();
  const { task, prize } = door;
  const status = statusOf(door);
  const place = taskPlace(task);
  const [where, Where] = WHERE[place.page] ?? WHERE.catalog;
  const left = useRemaining(today, status === "waiting" || status === "ready");
  const parts = left === null ? null : remainingParts(left);
  const mods = prizeMods(prize);
  return {
    status,
    place,
    Where,
    held: status === "claimed" && mods.length > 0,
    date: tr("{0} декабря").replace("{0}", door.day),
    chip: {
      waiting: tr("Задание ждёт"),
      ready: tr("Задание выполнено"),
      claimed: tr("Забрано"),
      missed: tr("День прошёл"),
    }[status],
    path:
      place.page === "discord"
        ? tr("Общий чат Discord")
        : [tr(where), ...place.path.map((word) => tr(word))].join(" → "),
    open: {
      catalog: tr("Открыть каталог"),
      workshop: tr("Открыть мастерскую"),
      discord: tr("Открыть Discord"),
    }[place.page],
    count:
      task.need > 1 && !task.done
        ? tr("{0} из {1}").replace("{0}", task.have).replace("{1}", task.need)
        : null,
    time: parts
      ? tr("До конца дня по Москве осталось {0}").replace(
          "{0}",
          parts.hours > 0
            ? tr("{0} ч {1} мин")
                .replace("{0}", parts.hours)
                .replace("{1}", parts.minutes)
            : tr("{0} мин").replace("{0}", parts.minutes),
        )
      : null,
  };
}
