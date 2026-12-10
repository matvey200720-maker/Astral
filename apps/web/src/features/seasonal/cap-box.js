// Замер блока под снежную шапку — те же правила, что у шапок сайта: радиусы верхних углов, место внутри хозяина с долями точки
// и свободное место над блоком до того, что видно у соседа сверху (у прозрачной строки это низ букв).

// Радиус из вычисленного стиля: «12px», «999px» (пилюля) или «50%»; больше половины блока CSS его не рисует.
export function radiusOf(value, w, h) {
  const first = String(value).split(" ")[0];
  const parsed = parseFloat(first) || 0;
  const px = first.endsWith("%") ? (parsed * w) / 100 : parsed;
  return Math.round(Math.min(px, w / 2, h / 2) * 10) / 10;
}

// Блок со своим видимым телом — фоном, рамкой, тенью — или картинка и орган: его низ и есть низ того, что видно.
function painted(node) {
  if (
    /^(IMG|VIDEO|CANVAS|SVG|BUTTON|INPUT|SELECT|TEXTAREA)$/i.test(node.nodeName)
  )
    return true;
  const style = getComputedStyle(node);
  return (
    !/rgba\([^)]*, 0\)|transparent|^$/.test(style.backgroundColor) ||
    !["none", ""].includes(style.backgroundImage) ||
    !["none", ""].includes(style.boxShadow) ||
    (parseFloat(style.borderBottomWidth) > 0 &&
      style.borderBottomStyle !== "none")
  );
}

function inkBottom(node) {
  const whole = node.getBoundingClientRect().bottom;
  if (painted(node)) return whole;
  let bottom = -Infinity;
  const walk = (element) => {
    for (const child of element.childNodes) {
      if (child.nodeType === 3 && child.textContent.trim()) {
        const range = document.createRange();
        range.selectNodeContents(child);
        for (const rect of range.getClientRects?.() || [])
          bottom = Math.max(bottom, rect.bottom);
      } else if (child.nodeType === 1) {
        if (painted(child))
          bottom = Math.max(bottom, child.getBoundingClientRect().bottom);
        else walk(child);
      }
    }
  };
  walk(node);
  return bottom === -Infinity ? whole : Math.min(whole, bottom);
}

// Свободное место над блоком — до ближайшего соседа сверху, что перекрывает его по ширине; блок у самого верха своей обёртки
// смотрит и на соседей обёртки.
export function lookAbove(edge) {
  const box = edge.getBoundingClientRect();
  let from = edge;
  for (let level = 0; from && level < 3; level += 1) {
    let gap = Infinity;
    let above = null;
    let node = from.previousElementSibling;
    for (
      let seen = 0;
      node && seen < 16;
      seen += 1, node = node.previousElementSibling
    ) {
      const other = node.getBoundingClientRect();
      if (!other.width || !other.height || box.top - other.bottom < -1)
        continue;
      if (
        Math.min(box.right, other.right) - Math.max(box.left, other.left) <
        box.width * 0.2
      )
        continue;
      if (
        /\bx(w|mas)-/.test(node.getAttribute("class") || "") ||
        /absolute|fixed/.test(getComputedStyle(node).position)
      )
        continue;
      const own = box.top - inkBottom(node);
      if (own < gap) {
        gap = own;
        above = node;
      }
    }
    const wrap = from.parentElement;
    if (above || !wrap || box.top - wrap.getBoundingClientRect().top > 4)
      return { gap, above };
    from = wrap;
  }
  return { gap: Infinity, above: null };
}

const fine = (value) => Math.round(value * 100) / 100;
// Прямоугольник на экране совпадает с вёрсткой — значит, блок не увеличен и не наклонён, и его дробные размеры точны.
const plain = (node, box) =>
  Math.abs(box.width - node.offsetWidth) < 1 &&
  Math.abs(box.height - node.offsetHeight) < 1;

const px = (value) => (/px$/.test(value) ? parseFloat(value) : Number.NaN);

// Размеры блока в его собственных точках, без наклона и масштаба: из вычисленного стиля. Рамка на экране при малом масштабе (блок
// на кадр сжат, например, при появлении) чуть меньше настоящей и, взятая оттуда, оставила бы шапку уже блока насовсем — ширина
// вёрстки не меняется, и наблюдатель размера молчит. `offsetWidth` округляет до целого и сдвигал бы правую дугу на полточки.
function layoutSize(node, style) {
  let w = px(style.width);
  let h = px(style.height);
  if (!(w > 0) || !(h > 0)) return null;
  if (style.boxSizing === "content-box") {
    const sum = (...names) =>
      names.reduce((total, name) => total + (px(style[name]) || 0), 0);
    w += sum(
      "paddingLeft",
      "paddingRight",
      "borderLeftWidth",
      "borderRightWidth",
    );
    h += sum(
      "paddingTop",
      "paddingBottom",
      "borderTopWidth",
      "borderBottomWidth",
    );
  }
  // сходится с целыми вёрстки — значит, это тот же блок, а не строчный или схлопнутый
  if (
    Math.abs(w - node.offsetWidth) > 0.51 ||
    Math.abs(h - node.offsetHeight) > 0.51
  )
    return null;
  return { w: fine(w), h: fine(h) };
}

// Где лежит кромка `edge` внутри хозяина: абсолютный слой считается от внутреннего края рамки хозяина. Где можно, меряем с
// долями точки: на целых точках край снега отходил бы от кромки больше чем на точку.
export function measureCap(host, edge) {
  const own = edge === host;
  const style = getComputedStyle(edge);
  const box = edge.getBoundingClientRect();
  const exact = box.width > 0 && plain(edge, box);
  const size = layoutSize(edge, style);
  const w = size ? size.w : exact ? fine(box.width) : edge.offsetWidth;
  const h = size ? size.h : exact ? fine(box.height) : edge.offsetHeight;
  let left = own ? -host.clientLeft : edge.offsetLeft;
  let top = own ? -host.clientTop : edge.offsetTop;
  if (!own && exact && ["none", ""].includes(style.transform)) {
    const frame = edge.offsetParent || host;
    const base = frame.getBoundingClientRect();
    if (base.width > 0 && plain(frame, base)) {
      left = fine(box.left - base.left - frame.clientLeft + frame.scrollLeft);
      top = fine(box.top - base.top - frame.clientTop + frame.scrollTop);
    }
  }
  const { gap } = lookAbove(edge);
  return {
    w,
    h,
    rl: radiusOf(style.borderTopLeftRadius, w, h),
    rr: radiusOf(style.borderTopRightRadius, w, h),
    // потолок высоты из листа
    cap: parseFloat(style.getPropertyValue("--xm-max")) || 0,
    room: Math.round(Math.min(gap, 60)),
    left,
    top,
  };
}
