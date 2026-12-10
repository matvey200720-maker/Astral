import { useEffect } from "react";

// Снег «спадает» (владелец 22.11): с шапки изредка срывается небольшой ком и падает вниз перед карточкой. Раз в 8–20 с на экран, не на каждую
// карточку и только пока окно в фокусе, снег включён и движение не выключено. Ком — узел внутри сугроба: сам по себе мимо мыши и раскладки.
const EDGE = 22;

function drop(bank, fixed = null) {
  const box = bank.getBoundingClientRect();
  if (box.width < 120) return null;
  // стенд съёмки (`window.__xwClump`) гасит случайные срывы, чтобы кадры «до, в полёте, после» были об одном коме
  if (!fixed && window.__xwNoAutoClump) return null;
  const clump = document.createElement("i");
  clump.className = "xw-clump";
  const size = fixed?.size ?? 9 + Math.random() * 7;
  const x = fixed?.x ?? 40 + Math.random() * (box.width - 80);
  clump.style.cssText = `left:${x}px;top:${EDGE - 3}px;width:${size}px;height:${size}px`;
  bank.append(clump);
  const sway = fixed?.sway ?? (Math.random() - 0.5) * 14;
  const fall = fixed?.fall ?? 70 + Math.random() * 60;
  const run = clump.animate(
    [
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      {
        transform: `translate(${sway * 0.3}px,8px) scale(1.08)`,
        opacity: 1,
        offset: 0.22,
      },
      {
        transform: `translate(${sway * 0.7}px,${fall * 0.62}px) scale(0.82)`,
        opacity: 0.95,
        offset: 0.66,
      },
      { transform: `translate(${sway}px,${fall}px) scale(0.55)`, opacity: 0 },
    ],
    {
      duration: fixed?.duration ?? 1700 + Math.random() * 500,
      easing: "cubic-bezier(.42,0,.9,.7)",
    },
  );
  const done = () => clump.remove();
  run.onfinish = done;
  run.oncancel = done;
  return { x: box.left + x, y: box.top + (EDGE - 3) * (box.height / 52) };
}

const visibleBanks = () =>
  [...document.querySelectorAll(".xw-bank")].filter((bank) => {
    const box = bank.getBoundingClientRect();
    return (
      box.width > 120 && box.top > 70 && box.top < window.innerHeight - 120
    );
  });

// Только стенд (vite dev): роняет ком с `pick`-го видимого сугроба по заданным числам и отдаёт точку срыва в окне.
if (import.meta.env?.DEV && typeof window !== "undefined") {
  window.__xwClump = (pick = 0) => {
    const banks = visibleBanks();
    if (!banks.length) return null;
    const bank = banks[((pick % banks.length) + banks.length) % banks.length];
    const box = bank.getBoundingClientRect();
    return drop(bank, {
      size: 17,
      x: box.width * 0.45,
      sway: 6,
      fall: 110,
      duration: 2600,
    });
  };
}

/** Включено — таймер выбирает на экране случайный сугроб и роняет с него ком. */
export function useClumps(enabled) {
  useEffect(() => {
    if (!enabled) return undefined;
    let timer = 0;
    const next = () => {
      timer = window.setTimeout(
        () => {
          const banks = visibleBanks();
          if (banks.length && document.visibilityState === "visible")
            drop(banks[Math.floor(Math.random() * banks.length)]);
          next();
        },
        8000 + Math.random() * 12000,
      );
    };
    // первый ком — через несколько секунд после открытия экрана, чтобы его заметили
    timer = window.setTimeout(() => {
      const banks = [...document.querySelectorAll(".xw-bank")];
      if (banks.length) drop(banks[Math.floor(Math.random() * banks.length)]);
      next();
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [enabled]);
}
