import "./seasonal.css";
import { useRef } from "react";
import { useFrameGate } from "../../attention.js";
import Button from "../../components/ui/Button.jsx";
import { useTr } from "../../locales/ui.js";
import {
  claimedCount,
  giftState,
  openCalendar,
  useAdvent,
} from "./advent-store.js";
import { Chevron, GiftIcon } from "./season-icons.jsx";

// Полоса календаря под героем главной: плитка подарка, «День N из 31 · забрано K» и 31 отрезок по дням. Данные те же, что у
// кнопки в шапке (их спрашивает `SeasonLayer`); «Забрать» открывает календарь.
export default function SeasonStrip() {
  const tr = useTr();
  // Сегмент «сегодня» мигает без конца; пока окно не в фокусе или полоса не на экране, мигание стоит (`is-paused`); пока закрыта
  // страница главной, его останавливает лист (`.desktop-content[aria-hidden]`): бесконечная анимация в скрытой странице держала
  // композитор в кадрах на всех остальных экранах.
  const ref = useRef(null);
  const live = useFrameGate(ref);
  const advent = useAdvent();
  const state = giftState(advent);
  const { data } = advent;
  const headline = {
    waiting: tr("Задание дня ждёт"),
    ready: tr("Задание выполнено — заберите подарок"),
    claimed: tr("Сегодняшний подарок уже забран"),
    offline: tr("Нет связи с облаком"),
    signedout: tr("Войдите, чтобы забирать подарки"),
  }[state];
  const sub = data?.today
    ? tr("День {0} из 31 · забрано {1}")
        .replace("{0}", data.today)
        .replace("{1}", claimedCount(data))
    : tr("С 1 по 31 декабря — подарок каждый день");
  return (
    <section
      ref={ref}
      className={`xmas-strip${live ? "" : " is-paused"}`}
      aria-label={tr("Адвент-календарь")}
    >
      <span className="xmas-strip-tile">
        <GiftIcon size={22} />
      </span>
      <div className="xmas-strip-copy">
        <b>{headline || tr("Адвент-календарь")}</b>
        <span>{sub}</span>
      </div>
      <div className="xmas-strip-days">
        <div className="xmas-segs" aria-hidden="true">
          {Array.from({ length: 31 }, (_, index) => (
            <i
              className={`is-${data?.days[index].state ?? "future"}`}
              key={index}
            />
          ))}
        </div>
        <div className="xmas-strip-ends" aria-hidden="true">
          <span>{tr("1 декабря")}</span>
          <span>{tr("31 декабря")}</span>
        </div>
      </div>
      <Button
        size="sm"
        variant={state === "ready" ? "primary" : "secondary"}
        trailing={<Chevron size={16} width={1.9} />}
        onClick={openCalendar}
      >
        {state === "ready"
          ? tr("Забрать")
          : state === "waiting"
            ? tr("Открыть")
            : tr("Календарь")}
      </Button>
    </section>
  );
}
