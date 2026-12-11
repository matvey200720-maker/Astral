import { Fragment, createContext, useContext } from "react";
import { SOFT_HYPHEN, softHyphens } from "../soft-hyphens.js";

/**
 * Подпись плитки с переносами по слогам (слово владельца 11.12, «Мастерская звуков»: «Импульсны/й» рвался без дефиса).
 * Правило для всех плиток V1: слово либо влезает целиком, либо ломается по слогу с дефисом — посреди слова без дефиса никогда.
 *
 * Места переноса — от `softHyphens`, но в тексте мягкого дефиса нет: между слогами стоит пустой `.ui-v1-shy`, а сам U+00AD
 * рисует лист (`::before`). Текст узла, имя для чтеца и поиск по тексту остаются прежними («Импульсный»).
 *
 * Место переноса получает только слово шире строки подписи. Иначе браузер, заполняя строку, режет и слово, которое целиком
 * встало бы на следующую («Без выс-/трела», p32 11.12). Ширину строки и шрифт мерит галерея (`V1SyllableMeasure`); без её
 * мерки (плитка вне галереи, галерея скрыта) — самая узкая строка плитки V1 и шрифт документа. Нечем мерить слово (нет
 * холста, как в тестах) — подпись сплошным текстом, как до переносов.
 */
export const V1SyllableMeasure = createContext(null);

/* Запас на округление: холст и строка могут разойтись на доли пикселя. */
const SLACK = 1;
/* Строка подписи самой узкой плитки V1 (колонка 66 px) с запасом. */
const NARROWEST = 60;

let fallback = null;
// Мерка без галереи: самая узкая строка, кегль подписи и шрифт документа.
function documentMeasure() {
  if (fallback || typeof document === "undefined" || !document.body)
    return fallback;
  const root = getComputedStyle(document.documentElement);
  fallback = {
    room: NARROWEST,
    size: root.getPropertyValue("--astral-text-micro").trim() || "11px",
    family: getComputedStyle(document.body).fontFamily,
    spacing: "0px",
    weight: "400",
  };
  return fallback;
}

let pen = null;
let penOf = null;
// Ширина слова тем шрифтом, что у подписи; нет холста — null.
function wordWidth(word, font, spacing) {
  const Canvas = globalThis.OffscreenCanvas;
  if (typeof Canvas !== "function") return null;
  if (penOf !== Canvas) {
    pen = new Canvas(1, 1).getContext("2d");
    penOf = Canvas;
  }
  if (!pen) return null;
  pen.font = font;
  if ("letterSpacing" in pen) pen.letterSpacing = spacing || "0px";
  return pen.measureText(word).width;
}

function fitsWhole(word, given, weight, inset) {
  const measure = given?.room ? given : documentMeasure();
  if (!measure?.room) return true;
  const width = wordWidth(
    word,
    `${weight ?? measure.weight} ${measure.size} ${measure.family}`,
    measure.spacing,
  );
  return width === null || width <= measure.room - inset - SLACK;
}

/** `weight` — начертание подписи, если оно не как у обычной (выбранная, своя); `inset` — поля рамки вокруг надписи (px). */
export function V1Syllables({ text, weight, inset = 0 }) {
  const measure = useContext(V1SyllableMeasure);
  if (typeof text !== "string") return text ?? null;
  const words = text.split(" ").map((word) => {
    const parts = softHyphens(word).split(SOFT_HYPHEN);
    return parts.length > 1 && !fitsWhole(word, measure, weight, inset)
      ? parts
      : word;
  });
  if (words.every((word) => typeof word === "string")) return text;
  return words.map((word, index) => (
    <Fragment key={index}>
      {index > 0 ? " " : null}
      {typeof word === "string"
        ? word
        : word.map((part, at) => (
            <Fragment key={at}>
              {at > 0 ? (
                <span className="ui-v1-shy" aria-hidden="true" />
              ) : null}
              {part}
            </Fragment>
          ))}
    </Fragment>
  ));
}

/** Мерка подписей галереи: ширина строки подписи и её шрифт (по первой подписи). Нет подписи или она скрыта — null. */
export function measureV1Syllables(gallery) {
  const name = gallery?.querySelector(".ui-v1-tile-name");
  const room = name ? Math.floor(name.clientWidth) : 0;
  if (!room) return null;
  const style = getComputedStyle(name);
  return {
    room,
    size: style.fontSize,
    family: style.fontFamily,
    spacing: style.letterSpacing === "normal" ? "0px" : style.letterSpacing,
    weight: getComputedStyle(gallery).fontWeight,
  };
}
