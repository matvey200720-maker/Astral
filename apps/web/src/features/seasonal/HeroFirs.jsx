import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Flake } from "./Flake.jsx";
import { LineGrove } from "./LineFir.jsx";
import {
  groundLine,
  placeFlakes,
  placeGroves,
  visibleMedia,
} from "./hero-firs-layout.js";

// Контурные ёлки, снежинки и линия сугроба героя главной. Герой листает пять модов, и у каждого свой заголовок и свой кадр, поэтому
// свободное место меряется заново после каждой смены: по раскладке (offset*, без сдвигов анимации въезда), а не по экранным
// прямоугольникам. Слой лежит под подписью и мимо мыши. На слайде с картинкой во весь герой слой гаснет целиком.
function layoutRect(node, host) {
  let x = 0;
  let y = 0;
  let element = node;
  while (element && element !== host) {
    x += element.offsetLeft;
    y += element.offsetTop;
    element = element.offsetParent;
  }
  return { x, y, w: node.offsetWidth, h: node.offsetHeight };
}
const rectsOf = (host, selector) =>
  [...host.querySelectorAll(selector)]
    .map((node) => layoutRect(node, host))
    .filter((rect) => rect.w > 0 && rect.h > 0);

// Кадр «вещь на чёрном» вписан `contain`: занято только место самой картинки, а не весь её блок. У картинки во весь герой — null.
function mediaRect(host) {
  const node = host.querySelector(
    ".editorial-featured-media.is-current:is(.is-render, .is-map, .is-wave)",
  );
  if (!node) return null;
  const kind = ["wave", "map", "render"].find((name) =>
    node.classList.contains(`is-${name}`),
  );
  const box = layoutRect(node, host);
  if (!box.w || !box.h) return null;
  const { naturalWidth: nw, naturalHeight: nh } = node;
  if (!nw || !nh) return visibleMedia(box, kind);
  const scale = Math.min(box.w / nw, box.h / nh);
  const w = nw * scale;
  const h = nh * scale;
  return visibleMedia(
    { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h },
    kind,
  );
}

export function readHero(host) {
  return {
    width: host.offsetWidth,
    height: host.offsetHeight,
    copy: rectsOf(
      host,
      ".editorial-featured-bottom:not(.is-previous) .editorial-featured-copy > *, .editorial-featured-empty > *",
    ),
    head: rectsOf(
      host,
      ".astral-home-top-left > *, .astral-home-community > *",
    ),
    pager: rectsOf(host, ".astral-home-pager")[0] || null,
    media: mediaRect(host),
  };
}

const keyOf = (spot) =>
  `${spot.slot}:${spot.x}:${spot.y}:${spot.height}:${spot.grove}`;
const signature = (scene) =>
  [
    scene.width,
    scene.height,
    ...scene.spots.map(keyOf),
    ...scene.flakes.map((flake) => `${flake.index}:${flake.x}:${flake.y}`),
  ].join("|");
const EMPTY = { width: 0, height: 0, spots: [], flakes: [], on: false };

export default function HeroFirs({ host }) {
  const [scene, setScene] = useState(EMPTY);
  useLayoutEffect(() => {
    let timer = 0;
    const measure = () => {
      timer = 0;
      const hero = readHero(host);
      // картинка во весь герой: слой гаснет, а нарисованное остаётся под ним до следующего слайда с предметом
      if (!hero.media) {
        setScene((prev) => (prev.on ? { ...prev, on: false } : prev));
        return;
      }
      const spots = placeGroves(hero);
      const next = {
        width: hero.width,
        height: hero.height,
        spots,
        flakes: placeFlakes(hero, spots),
        on: true,
      };
      setScene((prev) =>
        prev.on && signature(prev) === signature(next) ? prev : next,
      );
    };
    const queue = () => {
      if (!timer) timer = window.setTimeout(measure, 140);
    };
    measure();
    const mutations = new MutationObserver(queue);
    mutations.observe(host, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "src"],
    });
    const sizes =
      typeof ResizeObserver === "function" ? new ResizeObserver(queue) : null;
    sizes?.observe(host);
    // картинка кадра приезжает позже разметки: без неё занятое место кадра не измерить
    host.addEventListener("load", queue, true);
    document.fonts?.ready?.then(queue);
    return () => {
      window.clearTimeout(timer);
      mutations.disconnect();
      sizes?.disconnect();
      host.removeEventListener("load", queue, true);
    };
  }, [host]);

  return createPortal(
    <div
      className={`xw-hero-firs${scene.on ? "" : " is-off"}`}
      aria-hidden="true"
    >
      {scene.spots.length > 0 && (
        <svg
          className="xw-hero-ground"
          width={scene.width}
          height={scene.height}
          viewBox={`0 0 ${scene.width} ${scene.height}`}
          focusable="false"
        >
          <path d={groundLine(scene.width, scene.height)} />
        </svg>
      )}
      {scene.spots.map((spot) => (
        <LineGrove
          key={keyOf(spot)}
          seed={`hero-${spot.slot}`}
          grove={spot.grove}
          height={spot.height}
          ground={false}
          className={`is-${spot.slot}`}
          style={{ left: spot.x, top: spot.y }}
        />
      ))}
      {scene.flakes.map((flake) => (
        <Flake
          key={flake.index}
          seed={flake.index}
          size={flake.size}
          className="xw-hero-flake"
          style={{
            left: flake.x,
            top: flake.y,
            rotate: `${flake.tilt}deg`,
          }}
        />
      ))}
    </div>,
    host,
  );
}
