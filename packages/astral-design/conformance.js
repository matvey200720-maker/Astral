// Сверка живого экрана: обход документа, вычисленные стили и размеры против словаря продукта.
// Модуль ничего не меняет и не ходит в сеть: auditDocument возвращает отчёт, summarize сворачивает его.

export const RADIUS_SCALE = [0, 4, 8, 12, 16, 22, 28];
export const RADIUS_FREEFORM = new Set(["999px", "50%"]);
/* Шкала лаунчера с 16.11.2026: 11 · 12 · 14 · 16 · 18 · 22 · 26 · 30 (`apps/web/src/styles/tokens.css`) и прежние 13 · 15 · 17 · 20 · 24 · 28 · 34 — их допускаем,
   пока зоны переводят свои литералы `font-size: 13px` на токены; потом прежние числа выпадают из списка, и аудит назовёт каждый такой текст. */
export const TYPE_SCALE = [11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 26, 28, 30, 34];
export const TYPE_MIN = 11;
export const DURATION_SCALE = [0, 100, 160, 180, 220];
export const DURATION_RESPONSE_MAX = 320;
export const HIT_TARGET_MIN = 28;
export const HIT_TARGET_HARD_MIN = 24;

// ---------------------------------------------------------------- словарь

const words = (line) => line.split(" ");

const ORGANS = [
  ...words("button tab menuitem menuitemradio switch checkbox radio link").map((role) => `[role='${role}']`),
  ...words("button summary a[href] input select textarea [tabindex]:not([tabindex='-1'])"),
].join(", ");

const RADIUS_TOKENS = ["xs", "sm", "", "lg", "xl", "2xl"].map((size) => (size ? `--astral-radius-${size}` : "--astral-radius"));
const RADIUS_HOLDERS = words(".desktop-app .product-onboarding .astral-first-run .astral-site").join(", ");
const CORNERS = words("TopLeft TopRight BottomRight BottomLeft").map((corner) => `border${corner}Radius`);

const OWN_CLASS_WORDS = words(
  "ui-button ui-segment ui-toggle ui-rail-arrow ui-menu ui-check ui-switch card tile tab chip crumb row item thumb swatch stage canvas close",
);
const CAPS_EXEMPT = new Set(words("CODE KBD SAMP VAR"));
const DIALOG_ROLES = new Set(words("dialog alertdialog menu"));
const POPUP_ROLES = new Set(words("menu listbox tooltip"));
const POPUP_CLASS_WORDS = words("menu popover dropdown");
const PICTURE_TAGS = new Set(words("img canvas video picture svg"));
const DURATION_UNITS = [["ms", 1], ["s", 1000]];
const SEVERITY_ORDER = words("error warn info");

// ---------------------------------------------------------------- малые помощники

const tenth = (n) => Math.round(n * 10) / 10;
const px = (n) => `${tenth(n)}px`;
const joinUnique = (list) => (list.length ? [...new Set(list)].join(", ") : null);
const bump = (table, key) => {
  table[key] = (table[key] || 0) + 1;
};
const isLetter = (ch) => /\p{L}/u.test(ch);
const trimmed = (el, name) => (el.getAttribute(name) || "").trim();
const clipsAxis = (value) => Boolean(value) && value !== "visible";
const leadClass = (cls) => cls.trim().split(/\s+/)[0];
const related = (a, b) => a.contains(b) || b.contains(a);

function* climb(el, withSelf = false) {
  for (let node = withSelf ? el : el.parentElement; node; node = node.parentElement) yield node;
}

const ownText = (el) =>
  Array.from(el.childNodes)
    .filter((node) => node.nodeType === 3)
    .map((node) => node.nodeValue)
    .join("")
    .trim();

function pathOf(el) {
  const named = typeof el.className === "string" && el.className;
  const classes = named ? `.${named.trim().split(/\s+/).slice(0, 3).join(".")}` : "";
  return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${classes}`;
}

// Цвет: все числа из rgb()/rgba() одним проходом; разделители проверяются по месту числа.
const COLOR_GAPS = [/^\s*$/, /^[\s,]+$/, /^[\s,]+$/, /^[\s,/]+$/];

function readColor(text) {
  const source = String(text ?? "");
  const head = /^\s*rgba?\(/i.exec(source);
  if (!head) return null;
  const nums = [];
  for (const [, gap, digits] of source.slice(head[0].length).matchAll(/([^\d.]*)([\d.]+)/g)) {
    if (nums.length === 4 || !COLOR_GAPS[nums.length].test(gap)) break;
    nums.push(parseFloat(digits));
  }
  if (nums.length < 3 || !nums.every(Number.isFinite)) return null;
  return { rgb: nums.slice(0, 3), a: nums.length === 4 ? nums[3] : 1 };
}

const LUMA_WEIGHTS = [0.2126, 0.7152, 0.0722];
const glow = (channel) => {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (rgb) => LUMA_WEIGHTS.reduce((sum, weight, i) => sum + weight * glow(rgb[i]), 0);
const contrastRatio = (one, two) => {
  const [hi, lo] = [luminance(one), luminance(two)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// ---------------------------------------------------------------- профиль элемента
// Всё, что правила узнают об элементе, считается лениво и один раз.

const DERIVED = {
  style: (p) => getComputedStyle(p.el),
  box: (p) => p.el.getBoundingClientRect(),
  text: (p) => ownText(p.el),
  organ: (p) => p.el.matches(ORGANS),
  cls: (p) => (typeof p.el.className === "string" ? p.el.className : ""),
  path: (p) => pathOf(p.el),
  ink: (p) => readColor(p.style.color),
  fill: (p) => readColor(p.style.backgroundColor),
  letters: (p) => Array.from(p.text).filter(isLetter),
  ignored: (p) => new Set(trimmed(p.el, "data-audit-ignore").split(/\s+/)),
  doc: (p) => p.el.ownerDocument,
  win: (p) => p.doc.defaultView,
  parent: (p) => p.el.parentElement && p.of(p.el.parentElement),
  lineage: (p) => Array.from(climb(p.el)).map(p.of),
};

function makeProfile(el, of) {
  const profile = { el, of };
  for (const [key, derive] of Object.entries(DERIVED)) {
    Object.defineProperty(profile, key, {
      configurable: true,
      get() {
        const value = derive(profile);
        Object.defineProperty(profile, key, { value });
        return value;
      },
    });
  }
  return profile;
}

function createProfiler() {
  const known = new Map();
  const profileOf = (el) => {
    if (!known.has(el)) known.set(el, makeProfile(el, profileOf));
    return known.get(el);
  };
  return profileOf;
}

// ---------------------------------------------------------------- правила
// Правило — это область (any/text/organ), массив вето-предикатов и функция-вердикт.
// Вердикт отвечает null, строкой-деталью или {severity, detail}.

const rule = (name, title, severity, scope, vetoes, verdict) => ({ name, title, severity, scope, vetoes, verdict });

const SCOPES = {
  any: () => true,
  text: (p) => p.text !== "",
  organ: (p) => p.organ,
};

const looksLikeBlock = (p) => parseFloat(p.style.borderTopWidth) > 0 || (p.fill !== null && p.fill.a > 0.02);
const centerOf = ({ left, top, width, height }) => [left + width / 2, top + height / 2];

function typographyRules() {
  const size = (p) => parseFloat(p.style.fontSize);
  const lastStep = () => TYPE_SCALE[TYPE_SCALE.length - 1];
  const lowercase = (ch) => ch.toLowerCase() === ch && ch.toUpperCase() !== ch;
  /* Код цвета без цифр («#FFFFFF» в поле цвета, p24 11.12) — тоже код, а не крик. */
  const codeLike = (p) => (/[0-9]/.test(p.text) && !/\s/.test(p.text)) || /^#[0-9a-f]{3,8}$/iu.test(p.text.trim());
  const hasLowercase = (p) => p.letters.some(lowercase);
  const noLongWord = (p) => !p.text.split(/\P{L}+/u).some((word) => word.length >= 5);
  const typedByHand = [codeLike, hasLowercase, noLongWord];

  return [
    rule("type-min", "Слишком мелкий текст", "error", "text", [], (p) => {
      const value = size(p);
      return Number.isFinite(value) && value < TYPE_MIN ? px(value) : null;
    }),
    rule(
      "type-scale",
      "Кегль мимо шкалы",
      "warn",
      "text",
      [(p) => Number.isNaN(size(p)), (p) => TYPE_SCALE.includes(Math.round(size(p))), (p) => size(p) > lastStep()],
      (p) => px(size(p)),
    ),
    rule(
      "caps",
      "Слово прописными",
      "warn",
      "text",
      [
        (p) => CAPS_EXEMPT.has(p.el.tagName),
        (p) => p.letters.length < 5,
        (p) => p.style.textTransform !== "uppercase" && typedByHand.some((reject) => reject(p)),
      ],
      (p) => p.text.slice(0, 40),
    ),
    rule(
      "clipped-text",
      "Подпись обрезана",
      "warn",
      "text",
      [
        (p) => p.box.width <= 2 && p.box.height <= 2,
        (p) => p.style.textOverflow === "ellipsis",
        (p) => Boolean(p.style.webkitLineClamp) && p.style.webkitLineClamp !== "none",
        (p) => p.style.overflow === "visible",
      ],
      (p) => {
        const hidden = p.el.scrollHeight - p.el.clientHeight;
        return hidden > 1 ? `${hidden}px не видно — «${p.text.slice(0, 24)}»` : null;
      },
    ),
  ];
}

function popupAround(el) {
  return Array.from(climb(el, true)).some((node) => {
    const cls = node.getAttribute("class") || "";
    return POPUP_ROLES.has(node.getAttribute("role")) || POPUP_CLASS_WORDS.some((word) => cls.includes(word));
  });
}

const nearestDialog = (el) => el.parentElement?.closest("[role='dialog'], dialog") ?? null;

// Организм у нижнего края: ниже обрезающей коробки и не достижим прокруткой.
function stranded(organ, host, edge) {
  const { win } = host;
  const scrollsIntoView = (ancestor) =>
    ["auto", "scroll"].includes(win.getComputedStyle(ancestor.el).overflowY) &&
    ancestor.box.top < edge - 2 &&
    ancestor.box.bottom <= edge + 2;
  const vetoes = [
    () => organ.box.width === 0 || organ.box.height === 0 || organ.box.top < edge - 2,
    () => {
      const st = win.getComputedStyle(organ.el);
      return st.visibility === "hidden" || st.display === "none";
    },
    () => organ.lineage.slice(0, organ.lineage.findIndex((a) => a.el === host.el)).some(scrollsIntoView),
  ];
  return !vetoes.some((veto) => veto());
}

function geometryRules() {
  const textField = (el) => el.tagName === "INPUT" || el.tagName === "TEXTAREA";
  const roomyLabel = (p) => {
    const label = p.el.closest("label");
    return Boolean(label) && Math.min(p.of(label).box.width, p.of(label).box.height) >= HIT_TARGET_MIN;
  };
  const slack = (margin) => {
    const m = parseFloat(margin);
    return m < 0 ? -m : 0;
  };
  const outside = (b, x, y) => x < b.left || x > b.right || y < b.top || y > b.bottom;
  const centerClipped = (p) => {
    const [x, y] = centerOf(p.box);
    return p.lineage.some((a) => {
      const st = p.win.getComputedStyle(a.el);
      return (clipsAxis(st.overflowX) || clipsAxis(st.overflowY)) && outside(a.box, x, y);
    });
  };
  const centerInWindow = (p) => {
    const [x, y] = centerOf(p.box);
    return x >= 0 && x < p.win.innerWidth && y >= 0 && y < p.win.innerHeight;
  };
  const frontOrgan = (p) => {
    const top = p.doc.elementFromPoint(...centerOf(p.box));
    if (!top || related(top, p.el)) return null;
    const over = top.closest(ORGANS);
    return over && !related(over, p.el) ? p.of(over) : null;
  };
  const coverVetoes = [
    (p, over) => popupAround(over.el),
    (p, over) => over.box.width * over.box.height > p.win.innerWidth * p.win.innerHeight * 0.4,
    (p, over) => nearestDialog(p.el) !== nearestDialog(over.el),
  ];
  const iconsOf = (el) => Array.from(el.children).filter((child) => child.localName === "svg" || child.localName === "img");
  const rowmates = (p) => {
    const family = leadClass(p.cls);
    return Array.from(kinOf(p.el))
      .filter((other) => typeof other.className === "string" && leadClass(other.className) === family)
      .map(p.of)
      /* Помеченный `data-audit-ignore="row-height"` не равняет соседей по себе (кнопка справки во время пульса: её размер на экране — масштаб, а не высота ряда). */
      .filter((other) => !other.ignored.has("row-height"))
      .filter((other) => !(other.box.width < 4 || other.box.height < 4 || Math.abs(other.box.top - p.box.top) > 4));
  };

  return [
    rule(
      "hit-target",
      "Мишень меньше пальца",
      "error",
      "organ",
      [
        (p) => p.el.tagName === "A" && String(p.style.display).startsWith("inline"),
        (p) => String(p.style.cursor).endsWith("-resize"),
        (p) => p.el.tagName === "INPUT" && p.box.width <= 2 && p.box.height <= 2,
        (p) => textField(p.el) && roomyLabel(p),
        (p) => Boolean(p.el.ownerSVGElement),
      ],
      (p) => {
        const w = p.el.offsetWidth || p.box.width;
        const h = p.el.offsetHeight || p.box.height;
        const side = Math.min(w, h);
        if (side >= HIT_TARGET_MIN) return null;
        return { severity: side < HIT_TARGET_HARD_MIN ? "error" : "warn", detail: `${Math.round(w)}×${Math.round(h)}` };
      },
    ),
    rule(
      "box-overflow",
      "Блок вылезает за свою ячейку",
      "warn",
      "any",
      [
        (p) => !p.parent || p.parent.el.tagName === "BODY",
        (p) => !looksLikeBlock(p) || ["absolute", "fixed"].includes(p.style.position),
        (p) => p.parent.style.overflowX !== "visible" || p.parent.style.display === "inline",
        (p) => p.parent.box.width < 40 || p.box.width < 40,
      ],
      (p) => {
        const right = p.box.right - p.parent.box.right - slack(p.style.marginRight);
        const left = p.parent.box.left - p.box.left - slack(p.style.marginLeft);
        const spill = Math.max(right, left);
        return spill > 2 ? `вылезает на ${Math.round(spill)}px за родителя` : null;
      },
    ),
    rule(
      "covered",
      "Кнопку перекрывает другая кнопка",
      "warn",
      "organ",
      [
        (p) => !p.win || typeof p.doc.elementFromPoint !== "function",
        (p) => p.box.width < 8 || p.box.height < 8,
        (p) => !centerInWindow(p),
        centerClipped,
      ],
      (p) => {
        const over = frontOrgan(p);
        if (over === null || coverVetoes.some((veto) => veto(p, over))) return null;
        return `центр под «${over.path}»`;
      },
    ),
    rule(
      "clipped",
      "Органы за краем без прокрутки",
      "error",
      "any",
      [
        (p) => !p.win,
        (p) => !["hidden", "clip"].includes(p.style.overflowY),
        (p) => p.el.clientHeight < 160 || p.el.scrollHeight - p.el.clientHeight < 24,
      ],
      (p) => {
        const edge = p.box.top + p.el.clientHeight;
        const lost = Array.from(p.el.querySelectorAll(ORGANS))
          .map(p.of)
          .filter((organ) => stranded(organ, p, edge));
        if (!lost.length) return null;
        return `${lost.length} орг. ниже края (${p.el.scrollHeight}px в ${p.el.clientHeight}px), первый — «${lost[0].path}»`;
      },
    ),
    rule(
      "row-height",
      "Однотипные карточки в ряду разной высоты",
      "warn",
      "any",
      [
        (p) => !p.el.parentElement || !p.cls,
        (p) => p.box.width < 16 || p.box.height < 16,
        (p) => Boolean(p.el.closest("[aria-hidden='true']")),
        (p) => !looksLikeBlock(p),
        /* Окно — слой, а не карточка ряда: окно выбора встаёт над окном комплекта на то же место (`top` один, высоты разные), и оба не соседи по ряду. */
        (p) => p.el.matches("[role='dialog'], [role='alertdialog'], [aria-modal='true'], dialog"),
      ],
      (p) => {
        const heights = rowmates(p).map((mate) => mate.box.height);
        if (heights.length < 2) return null;
        const tallest = Math.max(...heights);
        if (tallest - p.box.height <= 2) return null;
        return `${Math.round(p.box.height)}px при ${Math.round(tallest)}px у соседа в ряду`;
      },
    ),
    rule(
      "icon-center",
      "Значок не по центру кнопки",
      "warn",
      "organ",
      [
        (p) => p.el.tagName === "INPUT",
        (p) => (p.el.textContent || "").trim() !== "",
        (p) => iconsOf(p.el).length !== 1,
        /* Отметка в углу (`position: absolute`) — значок-метка, а не значок кнопки: так стоит галочка выбранного образца
           палитры V1 (как у плитки галереи), её место — угол, а не середина (перепись p16 v1-core 11.12.2026). */
        (p) => p.of(iconsOf(p.el)[0]).style.position === "absolute",
      ],
      (p) => {
        const [ix, iy] = centerOf(p.of(iconsOf(p.el)[0]).box);
        const [ox, oy] = centerOf(p.box);
        const [dx, dy] = [ix - ox, iy - oy];
        if (Math.abs(dx) <= 1.5 && Math.abs(dy) <= 1.5) return null;
        return `сдвиг ${dx.toFixed(1)}px по горизонтали, ${dy.toFixed(1)}px по вертикали`;
      },
    ),
  ];
}

// Соседи по ряду: дети родителя и дети «дядей».
function* kinOf(el) {
  const home = el.parentElement;
  yield* home.children;
  const grand = home.parentElement;
  for (const uncle of grand ? grand.children : []) {
    if (uncle !== home) yield* uncle.children;
  }
}

// Подложка под текстом: слои складываются сверху вниз, пока не станут непрозрачными.
function paperUnder(p) {
  let mixed = [0, 0, 0];
  let seen = 0;
  for (const layer of [p, ...p.lineage]) {
    const image = layer.style.backgroundImage;
    const media = Array.from(layer.el.children).some((child) => PICTURE_TAGS.has(child.localName));
    if ((image && image !== "none") || media) return null;
    const color = layer.fill;
    if (!color || color.a === 0) continue;
    const share = (1 - seen) * color.a;
    mixed = mixed.map((value, i) => value + share * color.rgb[i]);
    seen += share;
    if (seen >= 0.999) return mixed.map((value) => value / seen);
  }
  return null;
}

function colorRules() {
  const isLarge = (size, weight) => size >= 24 || (size >= 18.66 && weight >= 700);
  return [
    rule("contrast", "Текст не вычитывается", "warn", "text", [(p) => !p.ink || p.ink.a < 0.999], (p) => {
      const paper = paperUnder(p);
      if (!paper) return null;
      const weight = Math.trunc(parseFloat(p.style.fontWeight)) || 400;
      const need = isLarge(parseFloat(p.style.fontSize), weight) ? 3 : 4.5;
      const ratio = contrastRatio(p.ink.rgb, paper);
      if (ratio >= need) return null;
      return {
        severity: ratio < need - 1 ? "error" : "warn",
        detail: `${ratio.toFixed(2)}:1 при ${need}:1 — «${p.text.slice(0, 24)}»`,
      };
    }),
  ];
}

// Имя органа: первый непустой источник из списка (последний — метки `labels`).
const labelledText = (el) =>
  (el.getAttribute("aria-labelledby") || "")
    .split(/\s+/)
    .map((id) => (id ? el.ownerDocument.getElementById(id) : null))
    .filter(Boolean)
    .map((target) => trimmed(target, "aria-label") || (target.textContent || "").trim())
    .filter(Boolean)
    .join(" ");

const NAME_PROBES = [
  (el) => trimmed(el, "aria-label"),
  labelledText,
  (el) => (el.textContent || "").trim(),
  (el) => trimmed(el, "title"),
  (el) => (el.tagName === "INPUT" ? el.placeholder : ""),
  (el) => Boolean(el.labels && el.labels.length),
];

function organRules() {
  const buttonLike = (p) => p.el.tagName === "BUTTON" || p.el.getAttribute("role") === "button";
  // Родное слово — целое слово в имени класса: имя режется по «-» и «_», «tabs» и «arrow» не считаются «tab» и «row».
  const ownedClass = (p) =>
    p.cls
      .toLowerCase()
      .split(/\s+/)
      .some((name) => OWN_CLASS_WORDS.some((word) => `-${name.replaceAll("_", "-")}-`.includes(`-${word}-`)));
  const CONTROL_KINDS = new Map([
    [
      "button",
      {
        vetoes: [
          (p) => !p.text,
          ownedClass,
          (p) => p.el.getAttribute("role") === "tab" || Boolean(p.el.closest("[role='tablist']")),
        ],
        say: (p) => p.text.slice(0, 32),
      },
    ],
    [
      "range",
      { vetoes: [(p) => Boolean(p.el.closest(".ui-field, .ui-slider"))], say: () => "range вне .ui-slider" },
    ],
    [
      "checkbox",
      {
        vetoes: [
          (p) => p.cls.includes("ui-checkbox-input"),
          (p) => Boolean(p.el.closest(".ui-checkbox, .ui-switch, .ui-field")),
        ],
        say: () => "checkbox вне .ui-checkbox",
      },
    ],
  ]);
  const controlKind = (p) => {
    if (buttonLike(p)) return "button";
    return p.el.tagName === "INPUT" ? p.el.type : "";
  };
  const hidden = (p) => p.el.getAttribute("aria-hidden") === "true";

  return [
    rule("custom-control", "Свой орган вместо общего", "warn", "organ", [], (p) => {
      const kind = CONTROL_KINDS.get(controlKind(p));
      return kind && !kind.vetoes.some((veto) => veto(p)) ? kind.say(p) : null;
    }),
    rule(
      "nameless-control",
      "Орган без имени",
      "error",
      "organ",
      [hidden, (p) => NAME_PROBES.some((probe) => probe(p.el))],
      (p) => p.path,
    ),
    rule(
      "dialog-name",
      "Окно или меню без имени",
      "error",
      "any",
      [
        (p) => !DIALOG_ROLES.has(p.el.getAttribute("role")),
        hidden,
        (p) => Boolean(trimmed(p.el, "aria-label") || labelledText(p.el)),
      ],
      (p) => p.path,
    ),
    rule(
      "undo-missing",
      "Своё без «×»",
      "error",
      "any",
      [(p) => !p.el.matches(".ui-surface-picture.is-set"), (p) => Boolean(p.el.querySelector(".ui-surface-picture-clear"))],
      (p) => p.path,
    ),
  ];
}

// Шкала радиусов запоминается по значению data-radius, а не по документу.
let remembered = null;

function radiusScale(doc) {
  const html = doc.documentElement;
  const key = html.dataset.radius ?? "";
  if (remembered?.key === key) return remembered.scale;
  const style = getComputedStyle(doc.querySelector(RADIUS_HOLDERS) || html);
  const steps = RADIUS_TOKENS.map((token) => Math.round(parseFloat(style.getPropertyValue(token))));
  const scale = steps.every(Number.isFinite) ? [0, ...steps] : RADIUS_SCALE;
  remembered = { key, scale };
  return scale;
}

const toMillis = (piece) => {
  const unit = DURATION_UNITS.find(([suffix]) => piece.endsWith(suffix));
  return unit ? parseFloat(piece) * unit[1] : null;
};

function scaleRules() {
  return [
    rule("radius", "Радиус мимо шкалы", "warn", "any", [], (p) => {
      const scale = radiusScale(p.doc);
      const pill = Math.min(p.el.clientHeight, p.el.clientWidth) / 2 - 0.5;
      const odd = CORNERS.flatMap((corner) => String(p.style[corner] ?? "").split(/\s+/))
        .filter((part) => !RADIUS_FREEFORM.has(part) && !part.endsWith("%"))
        .map((part) => parseFloat(part))
        .filter((n) => Number.isFinite(n) && !(n >= pill) && !scale.includes(Math.round(n)))
        .map(px);
      return joinUnique(odd);
    }),
    rule("duration", "Длительность мимо шкалы", "info", "any", [], (p) => {
      const odd = String(p.style.transitionDuration ?? "")
        .split(",")
        .map((piece) => toMillis(piece.trim()))
        .filter((ms) => ms !== null && !(ms < 1) && !(ms > DURATION_RESPONSE_MAX))
        .map((ms) => Math.round(ms))
        .filter((whole) => !DURATION_SCALE.includes(whole))
        .map((whole) => `${whole}ms`);
      return joinUnique(odd);
    }),
  ];
}

// ---------------------------------------------------------------- текст на тексте и на плашке
// Владелец, 16.11.2026: «чтобы текст нигде не находил друг на друга, или не было, как будто текст стоит на каком-то тексте или на каком-то квадратике».
// Два случая: строки двух разных текстовых узлов (не предок и не потомок) пересекаются хотя бы на 4×4 px; строку текста частично, но не целиком, накрывает чужой непрозрачный
// блок (по `elementFromPoint` в углах строки). Скрытое, подсказки и поповеры, окна как отдельные слои, канвас и SVG, залипшие и закреплённые полосы (под ними страница уходит
// при прокрутке намеренно), анимация выхода и `data-audit-ignore="text-overlap"` в находки не идут.

const OVERLAP_MIN = 4;
const OVERLAP_EDGE = 2;
const OVERLAP_SKIP_TAGS = new Set(words("STYLE SCRIPT NOSCRIPT TEMPLATE TITLE TEXTAREA"));
const OVERLAP_PICTURE_TAGS = new Set(words("IMG VIDEO CANVAS"));
const POPUP_WORD = /(?:^|[-_])(?:popover|tooltip|dropdown|menu|popup|toast)(?:$|[-_])/i;
const EXIT_WORD = /(?:^|[-_])(?:leaving|closing|exiting)(?:$|[-_])/i;
const OPAQUE = 0.85;

const intersect = (a, b) => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});
const boxOf = (r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
const emptyBox = (b) => b.right - b.left < 1 || b.bottom - b.top < 1;
const wordsOf = (el) =>
  String(el.getAttribute("class") || "")
    .split(/\s+/)
    .filter(Boolean);
const quoted = (text) => `«${text.replace(/\s+/g, " ").trim().slice(0, 24)}»`;

// Слой, в котором лежит элемент: окно — свой слой, страница — общий (`null`). Наложение окна на страницу намеренное.
const layerOf = (el) => el.closest("[role='dialog'], [role='alertdialog'], dialog, [data-astral-audit-overlay]");

function isPopup(el) {
  return Array.from(climb(el, true)).some(
    (node) => POPUP_ROLES.has(node.getAttribute("role")) || node.hasAttribute("popover") || wordsOf(node).some((word) => POPUP_WORD.test(word)),
  );
}

const ignoredOverlap = (el) => Boolean(el.closest("[data-audit-ignore~='text-overlap']"));

// Содержимое, которое браузер не рисует при обычном `display`: свёрнутые «Подробности», `content-visibility: hidden` (размеры строк он при этом отдаёт).
// У `display: contents` своей коробки нет, и `checkVisibility` ответил бы «скрыто» про видимый текст — спрашиваем ближайшего предка с коробкой.
function skippedContent(el, of) {
  const boxed = Array.from(climb(el, true)).find((node) => of(node).style.display !== "contents");
  return typeof boxed?.checkVisibility === "function" && !boxed.checkVisibility();
}

// Строка, видимая человеку: вне скрытого, прозрачного, `aria-hidden`, выходящего, канваса и SVG.
function shownText(el, of) {
  if (OVERLAP_SKIP_TAGS.has(el.tagName) || el.closest("canvas, svg, [aria-hidden='true']")) return false;
  if (ignoredOverlap(el) || isPopup(el) || skippedContent(el, of)) return false;
  return Array.from(climb(el, true)).every((node) => {
    const st = of(node).style;
    return st.display !== "none" && st.visibility !== "hidden" && Number(st.opacity) !== 0 && !wordsOf(node).some((word) => EXIT_WORD.test(word));
  });
}

// Прямоугольник строки за вычетом того, что срезают обрезающие предки (`overflow` не `visible`); вышедшее из потока обрезают только его содержащие блоки.
function visibleBox(rect, el, of) {
  let box = boxOf(rect);
  let escaping = "";
  for (const node of climb(el, true)) {
    if (node.tagName === "BODY" || node.tagName === "HTML") break;
    const p = of(node);
    const st = p.style;
    if (escaping === "absolute" && (st.position !== "static" || (st.transform && st.transform !== "none"))) escaping = "";
    if (!escaping && (clipsAxis(st.overflowX) || clipsAxis(st.overflowY))) {
      const edge = p.box;
      const x = clipsAxis(st.overflowX);
      const y = clipsAxis(st.overflowY);
      box = intersect(box, {
        left: x ? edge.left : -Infinity,
        right: x ? edge.right : Infinity,
        top: y ? edge.top : -Infinity,
        bottom: y ? edge.bottom : Infinity,
      });
      if (emptyBox(box)) return null;
    }
    if (st.position === "fixed") break;
    if (st.position === "absolute" && !escaping) escaping = "absolute";
  }
  return box;
}

// Строки текстового узла: у браузера — по прямоугольнику на строку; без раскладки Range (jsdom) — коробка самого элемента.
function linesOf(node, el) {
  const range = el.ownerDocument.createRange();
  range.selectNodeContents(node);
  const rects = typeof range.getClientRects === "function" ? Array.from(range.getClientRects()) : [el.getBoundingClientRect()];
  return rects.filter((r) => r.width > 0 && r.height > 0);
}

function collectLines(root, of) {
  const walker = root.ownerDocument.createTreeWalker(root, 4);
  const lines = [];
  let order = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!/\S/.test(node.nodeValue)) continue;
    const el = node.parentElement;
    order += 1;
    if (!el || !shownText(el, of)) continue;
    for (const rect of linesOf(node, el)) {
      const box = visibleBox(rect, el, of);
      if (box && !emptyBox(box)) lines.push({ node, el, box, order, layer: layerOf(el) });
    }
  }
  return lines;
}

// Пары строк, что пересеклись: находка ложится на более позднюю по документу (она рисуется сверху). Сортировка по верху — каждая строка сравнивается только с теми, что рядом по высоте.
function textOnText(lines, found, of) {
  const sorted = [...lines].sort((a, b) => a.box.top - b.box.top);
  for (let i = 0; i < sorted.length; i += 1) {
    const a = sorted[i];
    for (let j = i + 1; j < sorted.length && sorted[j].box.top < a.box.bottom - OVERLAP_MIN; j += 1) {
      const b = sorted[j];
      if (a.node === b.node || related(a.el, b.el) || a.layer !== b.layer) continue;
      const cut = intersect(a.box, b.box);
      if (cut.right - cut.left < OVERLAP_MIN || cut.bottom - cut.top < OVERLAP_MIN) continue;
      if (hiddenByBar(a.el, b.el, cut, of) || hiddenByBar(b.el, a.el, cut, of)) continue;
      const [under, over] = a.order < b.order ? [a, b] : [b, a];
      if (!found.has(over.el)) found.set(over.el, `${quoted(over.node.nodeValue)} на ${quoted(under.node.nodeValue)}`);
    }
  }
}

// Надпись `barred` — в залипшей или закреплённой непрозрачной полосе, что целиком закрывает место пересечения с `other`: тот ушёл под неё при прокрутке
// и не виден (то же намеренное наложение, что у плашек в `textOnPlate`).
function hiddenByBar(barred, other, cut, of) {
  const bar = Array.from(climb(barred, true)).find((node) => ["fixed", "sticky"].includes(of(node).style.position) && plateOver(node, of));
  if (!bar || bar.contains(other)) return false;
  const box = of(bar).box;
  return box.left <= cut.left && box.top <= cut.top && box.right >= cut.right && box.bottom >= cut.bottom;
}

// Точки строки: углы с отступом и середины верхней и нижней кромок.
function probesOf(box) {
  const [l, t, r, b] = [box.left + OVERLAP_EDGE, box.top + OVERLAP_EDGE, box.right - OVERLAP_EDGE, box.bottom - OVERLAP_EDGE];
  if (r <= l || b <= t) return [];
  const mid = (l + r) / 2;
  return [
    [l, t],
    [r, t],
    [l, b],
    [r, b],
    [mid, t],
    [mid, b],
  ];
}

// Залипшая и закреплённая полоса поверх страницы — намеренное наложение: под ней текст уходит при прокрутке.
const pinned = (el) => Array.from(climb(el, true)).some((node) => ["fixed", "sticky"].includes(getComputedStyle(node).position));

// Непрозрачный блок: плотная заливка, картинка или кадр.
function plateOver(top, of) {
  if (OVERLAP_PICTURE_TAGS.has(top.tagName)) return true;
  const p = of(top);
  const image = p.style.backgroundImage;
  return Boolean(image && image !== "none") || (p.fill !== null && p.fill.a >= OPAQUE);
}

function textOnPlate(lines, doc, of, found) {
  if (typeof doc.elementFromPoint !== "function") return;
  const win = doc.defaultView;
  for (const line of lines) {
    if (found.has(line.el)) continue;
    const points = probesOf(line.box).filter(([x, y]) => x >= 0 && y >= 0 && x < win.innerWidth && y < win.innerHeight);
    if (points.length < 4) continue;
    let covered = 0;
    let blocker = null;
    for (const [x, y] of points) {
      const top = doc.elementFromPoint(x, y);
      if (!top || related(top, line.el) || !plateOver(top, of)) continue;
      if (isPopup(top) || ignoredOverlap(top) || layerOf(top) !== line.layer || pinned(top)) continue;
      covered += 1;
      blocker ??= top;
    }
    if (covered > 0 && covered < points.length) found.set(line.el, `${quoted(line.node.nodeValue)} частично под «${pathOf(blocker)}»`);
  }
}

// Один обход на проход сверки: перепись строк, пары, плашки.
let overlapRun = null;
let overlapRoot = null;

function overlapFindings(root, of) {
  if (overlapRun?.root === root) return overlapRun.found;
  const found = new Map();
  const lines = collectLines(root, of);
  textOnText(lines, found, of);
  textOnPlate(lines, root.ownerDocument, of, found);
  overlapRun = { root, found };
  return found;
}

function overlapRules() {
  return [
    rule(
      "text-overlap",
      "Текст наезжает на текст или на плашку",
      "error",
      "text",
      [(p) => !p.win, (p) => ignoredOverlap(p.el)],
      (p) => overlapFindings(overlapRoot ?? p.doc.body, p.of).get(p.el) ?? null,
    ),
  ];
}

// ---------------------------------------------------------------- прокрутка и колесо
// Владелец, 16.11.2026: «везде перепроверь, чтобы везде можно было листать колесиком вверх-вниз». Три случая:
//  1. `scroll`, содержимое не достать: коробка режет по вертикали (`overflow-y: hidden | clip`), а текст или орган под её нижним краем остался, и листать нечем — у коробки нет
//     своей прокрутки, предки её содержимое не сдвинут («Все значки игры»: низ сетки срезан, сетка не листается). Строка в `line-clamp` и с многоточием, свёрнутая коробка
//     (меньше 8 px высоты), скрытое и вложенная листаемая или режущая коробка (за свой край она отвечает сама) в находки не идут.
//  2. `scroll`, ловушка колеса: листаемая коробка с `overscroll-behavior: contain | none`, которой в эту сторону листать некуда, а страница над ней листается — колесо над ней
//     глотается. Настоящее колесо в песочнице не запускается (событие из страницы ничего не листает), поэтому цепочку прокрутки правило проходит само: от коробки вверх до первого
//     листателя, которому есть куда. Окна и меню (их фон страница не листает) идут мимо.
//  3. `scroll`, забор колеса: у элемента есть слушатель колеса без `passive` (запись ведёт `dev/ui-audit.js` в `window.__astralWheelTakers`), а явной метки `data-wheel`
//     (`zoom` — масштаб холста или карты, `step` — шаг ползунка, `strip` — лента) нет. Метка ставится на сам элемент или на предка и снимает все три случая.

const SCROLL_SLACK = 1;
const SCROLL_REACH_MIN = 12;
const SCROLL_FOLDED_MAX = 8;
const WHEEL_MARK = "[data-wheel]";
const SCROLL_HIDDEN_BOX = "[aria-hidden='true'], [inert], [hidden]";

const clipsY = (st) => st.overflowY === "hidden" || st.overflowY === "clip";
const scrollsY = (st) => st.overflowY === "auto" || st.overflowY === "scroll" || st.overflowY === "overlay";
const wheelMarked = (el) => Boolean(el.closest(WHEEL_MARK));

// Вертикальная часть `overscroll-behavior`: браузер отдаёт её отдельно, jsdom — только общей строкой («x y» или одно слово на обе оси).
function holdsWheelY(st) {
  const own = st.getPropertyValue("overscroll-behavior-y") || st.getPropertyValue("overscroll-behavior").trim().split(/\s+/).pop();
  return own === "contain" || own === "none";
}

const roomToScroll = (el, down) => (down ? el.scrollHeight - el.clientHeight - el.scrollTop > SCROLL_SLACK : el.scrollTop > SCROLL_SLACK);

// Первый предок (не страница), а затем страница, которым есть куда листать в эту сторону.
function nextScroller(el, of, down) {
  for (const node of climb(el)) {
    if (node.tagName === "BODY" || node.tagName === "HTML") continue;
    if (scrollsY(of(node).style) && roomToScroll(node, down)) return node;
  }
  const root = el.ownerDocument.scrollingElement || el.ownerDocument.documentElement;
  return roomToScroll(root, down) ? root : null;
}

// Первый текст или орган под нижним краем режущей коробки; его собственная режущая или листаемая коробка за него отвечает.
function cutOffBelow(el, p, of) {
  const edge = p.box.bottom;
  for (const node of el.querySelectorAll("*")) {
    const q = of(node);
    if (q.style.display === "none" || q.style.visibility === "hidden" || Number(q.style.opacity) === 0) continue;
    if (!(q.text || q.organ) || node.closest(SCROLL_HIDDEN_BOX)) continue;
    const { box } = q;
    if (box.width < 1 || box.height < 1 || box.bottom - edge <= SCROLL_REACH_MIN) continue;
    const owned = Array.from(climb(node)).find((above) => above === el || clipsY(of(above).style) || scrollsY(of(above).style));
    if (owned !== el) continue;
    return { node, hidden: Math.round(box.bottom - edge), text: q.text || node.getAttribute("aria-label") || q.path };
  }
  return null;
}

function scrollRules() {
  const wheelHome = (p) => wheelMarked(p.el) || layerOf(p.el) !== null || isPopup(p.el);
  const takers = (p) => p.win.__astralWheelTakers;

  return [
    rule(
      "scroll",
      "Прокрутка и колесо",
      "warn",
      "any",
      [
        (p) => !p.win || p.el.tagName === "BODY" || p.el.tagName === "HTML",
        (p) => !clipsY(p.style) && !(scrollsY(p.style) && holdsWheelY(p.style)) && !takers(p)?.has(p.el),
        (p) => wheelMarked(p.el),
      ],
      (p) => {
        if (takers(p)?.has(p.el)) return { severity: "info", detail: "слушатель колеса без метки data-wheel (zoom, step или strip)" };
        if (clipsY(p.style)) {
          if (p.box.height < SCROLL_FOLDED_MAX || p.el.scrollHeight - p.el.clientHeight <= SCROLL_REACH_MIN) return null;
          if (p.style.textOverflow === "ellipsis" || (p.style.webkitLineClamp && p.style.webkitLineClamp !== "none")) return null;
          if (p.el.closest(SCROLL_HIDDEN_BOX)) return null;
          const cut = cutOffBelow(p.el, p, p.of);
          return cut ? `${quoted(cut.text)} не видно: ещё ${cut.hidden}px под краем, листать нечем` : null;
        }
        if (wheelHome(p)) return null;
        const sides = [true, false].filter((down) => !roomToScroll(p.el, down) && nextScroller(p.el, p.of, down));
        if (!sides.length) return null;
        return `колесо ${sides.map((down) => (down ? "вниз" : "вверх")).join(" и ")} глотает список, а страница ещё листается`;
      },
    ),
  ];
}

const RULES = [...typographyRules(), ...geometryRules(), ...colorRules(), ...organRules(), ...scaleRules(), ...overlapRules(), ...scrollRules()];

// ---------------------------------------------------------------- проход по документу

// Элемент не считается экраном, если сработало любое из этих условий (порядок важен).
const SKIPPED_WHEN = [
  (p) => Boolean(p.el.closest("[data-astral-audit-overlay]")),
  (p) => p.style.display === "none" || p.style.visibility === "hidden",
  (p) => Number(p.style.opacity) === 0,
  (p) => Boolean(p.el.closest(".ui-dialog-backdrop.is-kept")),
  (p) => typeof p.el.checkVisibility === "function" && !p.el.checkVisibility(),
  (p) => p.box.width <= 0 || p.box.height <= 0,
];

// Показанные элементы корня по порядку документа; перепись пополняется по ходу.
function* screenOf(root, scale) {
  const profileOf = createProfiler();
  for (const el of root.querySelectorAll("*")) {
    const p = profileOf(el);
    if (SKIPPED_WHEN.some((skipped) => skipped(p))) continue;
    const corner = p.style.borderTopLeftRadius;
    if (corner && corner !== "0px") bump(scale.radii, corner);
    if (p.text) bump(scale.type, p.style.fontSize);
    // длительности переходов — в миллисекундах, как их называет правило «Длительность мимо шкалы»
    for (const piece of String(p.style.transitionDuration ?? "").split(",")) {
      const ms = toMillis(piece.trim());
      if (ms !== null && ms > 0) bump(scale.durations, `${Math.round(ms)}ms`);
    }
    yield p;
  }
}

// Исключение внутри правила — это «нет находки», а не обрушенный проход.
function judge(entry, p) {
  try {
    if (!SCOPES[entry.scope](p) || entry.vetoes.some((veto) => veto(p))) return null;
    return entry.verdict(p) ?? null;
  } catch {
    return null;
  }
}

function makeFinding(entry, verdict, p) {
  const { severity = entry.severity, detail } = typeof verdict === "string" ? { detail: verdict } : verdict;
  return {
    rule: entry.name,
    title: entry.title,
    severity,
    detail,
    selector: p.path,
    rect: [p.box.x, p.box.y, p.box.width, p.box.height].map((n) => Math.round(n)),
  };
}

// Серьёзность, затем имя правила; sort устойчив, поэтому внутри правила порядок документа.
const weightOf = (f) => `${SEVERITY_ORDER.indexOf(f.severity)} ${f.rule}`;
const byWeight = (a, b) => {
  const [wa, wb] = [weightOf(a), weightOf(b)];
  if (wa === wb) return 0;
  return wa < wb ? -1 : 1;
};

export function auditDocument(doc = document, options = {}) {
  const root = options.root || doc.body;
  const wanted = options.rules ? new Set(options.rules) : null;
  const active = RULES.filter((entry) => !wanted || wanted.has(entry.name));
  const scale = { radii: {}, type: {}, durations: {} };
  const found = [];

  overlapRun = null;
  overlapRoot = root;
  for (const p of screenOf(root, scale)) {
    for (const entry of active.filter((candidate) => !p.ignored.has(candidate.name))) {
      const verdict = judge(entry, p);
      if (verdict !== null) found.push(makeFinding(entry, verdict, p));
    }
  }

  found.sort(byWeight);
  const tally = found.reduce((counts, f) => ({ ...counts, [f.severity]: counts[f.severity] + 1 }), { error: 0, warn: 0, info: 0 });
  return { findings: options.limit ? found.slice(0, options.limit) : found, total: found.length, tally, scale };
}

// ---------------------------------------------------------------- сводка

const ranked = (table) => Object.entries(table).sort(([, a], [, b]) => b - a);

// Серьёзность группы повышается до самой серьёзной; неизвестное значение в сравнении не участвует.
function raised(current, incoming) {
  const rank = SEVERITY_ORDER.indexOf(incoming);
  return rank >= 0 && rank < SEVERITY_ORDER.indexOf(current) ? incoming : current;
}

export function summarize(report, samplesPerRule = 4) {
  const groups = new Map();
  for (const f of report.findings) {
    const group = groups.get(f.rule) ?? { rule: f.rule, title: f.title, severity: f.severity, count: 0, samples: [] };
    groups.set(f.rule, group);
    group.count += 1;
    group.severity = raised(group.severity, f.severity);
    if (group.samples.length < samplesPerRule) group.samples.push(`${f.selector} — ${f.detail}`);
  }
  return {
    tally: report.tally,
    total: report.total,
    rules: Array.from(groups.values()).sort((a, b) => b.count - a.count),
    radii: ranked(report.scale.radii),
    type: ranked(report.scale.type),
  };
}
