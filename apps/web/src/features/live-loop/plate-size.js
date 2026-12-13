/*
 * Какие плиты петли брать под кадр на экране (`docs/fx-loops.md`): малые 640 × 360 или большие 1920 × 1080. Решает ширина кадра в пикселях экрана
 * (ширина CSS × плотность), а не место показа: плитка сетки остаётся на 640, широкая карточка каталога (~1300 CSS) — на 1920, как «Полный предпросмотр».
 * Без этого карточка растягивала 640 на всю ширину, и до клика петля была мыльной (владелец, 12.12.2026).
 */
import { LOOP_SIZES } from "@modovik/fx-loops/format.js";

/* Плита 640 годится, пока кадр не шире её больше чем в 1,25 раза (800 точек экрана): дальше растяжение видно глазом. */
const STRETCH_MAX = 1.25;
/* Порядок плит по чёткости: подменяется только на более чёткую. */
const PLATE_RANK = Object.freeze({ card: 0, full: 1 });

/** Плотность экрана для холста петли: та же граница 2, что у рисовальщика (`FxLoopStage`, `resize`). */
export function screenPixelRatio() {
  const ratio = typeof window === "undefined" ? 1 : Number(window.devicePixelRatio) || 1;
  return Math.min(2, Math.max(1, ratio));
}

/**
 * Плиты под кадр шириной `cssWidth` при плотности `pixelRatio`. Ширина ещё не измерена (0) — малые: подмена на большие придёт, когда рамка встанет.
 * @param {number} cssWidth
 * @param {number} [pixelRatio]
 * @returns {"card"|"full"}
 */
export function plateForWidth(cssWidth, pixelRatio = 1) {
  const width = Math.max(0, Number(cssWidth) || 0);
  const ratio = Math.max(1, Number(pixelRatio) || 1);
  return width * ratio > LOOP_SIZES.card.width * STRETCH_MAX ? "full" : "card";
}

/**
 * Более чёткие плиты, чем `current`, если кадр их просит; иначе `null` (оставить как есть: обратно на малые не переходим, кадр уже чёткий).
 * @param {"card"|"full"} current
 * @param {number} cssWidth
 * @param {number} [pixelRatio]
 * @returns {"card"|"full"|null}
 */
export function sharperPlate(current, cssWidth, pixelRatio = 1) {
  const want = plateForWidth(cssWidth, pixelRatio);
  return PLATE_RANK[want] > (PLATE_RANK[current] ?? 0) ? want : null;
}
