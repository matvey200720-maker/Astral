/*
 * Значок «!» у пункта «Удаления объектов», который убирает укрытие (владелец 13.12.2026: «у кустов сделай
 * пометку восклицательного знака, и если наводишься — менюшка, где написано, что на игровых проектах вас за
 * это могут заблокировать»). Какие пункты — `@modovik/optimizer/part-risk.js`, слова — `optimizer-copy.js`.
 *
 * Значок стоит прямо за именем пункта и не переключает его: плитка целиком — переключатель, поэтому щелчок
 * по значку гасится здесь. Подсказка открывается тремя путями: мышью — наведением; клавиатурой — когда плитка
 * получила фокус с клавиатуры (отдельная остановка Tab внутри переключателя была бы кнопкой в кнопке, и
 * читалка её не видит; те же слова она читает в подписи плитки); пальцем — нажатием на значок, закрывается
 * нажатием мимо, Esc или прокруткой. Живёт порталом в хосте наложений: плитку и список режет `overflow`.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Warning } from "../../../ui/icons.jsx";
import "./optimizer-risk.css";

const TIP_WIDTH = 280;
const EDGE = 12;
const GAP = 8;

const overlayHost = () =>
  document.querySelector("[data-desktop-overlay-host]") ||
  document.querySelector(".desktop-app") ||
  document.body;
const isFinger = (event) =>
  event.pointerType === "touch" || event.pointerType === "pen";

/** Плитка получила фокус с клавиатуры, а не щелчком мыши. */
export function isKeyboardFocus(element) {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

export default function OptimizerRiskMark({
  text,
  label,
  focused = false,
  onDismiss = null,
}) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [place, setPlace] = useState(null);
  const finger = useRef(false);
  const anchor = useRef(null);
  const tip = useRef(null);
  const open = hover || pinned || focused;
  const width = Math.min(TIP_WIDTH, window.innerWidth - EDGE * 2);

  /* Под значком, по центру, не за краем окна; снизу нет места — над ним. */
  const measure = useCallback(() => {
    const mark = anchor.current;
    if (!mark) return;
    const rect = mark.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const left = Math.max(
      EDGE,
      Math.min(center - width / 2, window.innerWidth - width - EDGE),
    );
    const height = tip.current?.offsetHeight || 0;
    const below = rect.bottom + GAP;
    const above = rect.top - GAP - height;
    const flip = below + height > window.innerHeight - EDGE && above >= EDGE;
    setPlace({ left, top: flip ? above : below, arrow: center - left, flip });
  }, [width]);

  useLayoutEffect(() => {
    if (open) measure();
    else setPlace(null);
  }, [open, measure]);

  useEffect(() => {
    if (!open) return undefined;
    const close = () => {
      setHover(false);
      setPinned(false);
    };
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      /* Esc закрывает подсказку, а не окно под ней. */
      event.stopPropagation();
      close();
      onDismiss?.();
    };
    const onDown = (event) => {
      if (!anchor.current?.contains(event.target)) setPinned(false);
    };
    const onScroll = () => {
      close();
      measure();
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", measure);
    };
  }, [open, measure, onDismiss]);

  return (
    <>
      <span
        ref={anchor}
        className={`optimization-risk${open ? " is-open" : ""}`}
        role="img"
        aria-label={label}
        data-risk="cover"
        onPointerDown={(event) => {
          finger.current = isFinger(event);
        }}
        onPointerEnter={(event) => {
          if (!isFinger(event)) setHover(true);
        }}
        onPointerLeave={() => setHover(false)}
        onClick={(event) => {
          /* Плитка — переключатель: значок её не нажимает. */
          event.stopPropagation();
          event.preventDefault();
          if (finger.current) setPinned((was) => !was);
        }}
      >
        <Warning aria-hidden="true" />
      </span>
      {open &&
        createPortal(
          <div
            ref={tip}
            role="tooltip"
            className={`optimization-risk-tip${place?.flip ? " is-above" : ""}`}
            style={{
              left: place?.left ?? 0,
              top: place?.top ?? 0,
              width,
              visibility: place ? undefined : "hidden",
              "--risk-arrow": `${place?.arrow ?? 20}px`,
            }}
          >
            {text}
          </div>,
          overlayHost(),
        )}
    </>
  );
}
