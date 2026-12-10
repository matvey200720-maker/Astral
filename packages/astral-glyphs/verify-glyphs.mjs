#!/usr/bin/env node
// Линтер знаков Astral: читает JSX-файлы набора как текст и сверяет рисунок
// с чертёжным регламентом (решётка 0.75, живая область 3..21, штрих 1.5).
import { readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const GRID = 0.75;
const SLACK = 1e-9;
const MIN_RADIUS = 1.5;
const MIN_MARK = 3;
const LIVE_MIN = 3 - GRID;
const LIVE_MAX = 21 + GRID;
const NAME_WIDTH = 24;
const WRAPPER_FILES = new Set(["Glyph.jsx", "phosphor.jsx"]);
const ROOT = "<Glyph {...props}>";
const BLOCK_HEAD = "export function ";

const IMPORT_LINE = /import \{\s*Glyph\s*\} from "\.\/Glyph\.jsx"/;
const PATH_TOKEN = /[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g;
const POINT_NUMBER = /-?\d*\.?\d+/g;

// Запреты ищутся по тексту тела (комментарии тоже), не больше одного сообщения на правило.
const BANS = [
  [/strokeWidth=/, "a stroke weight inside a glyph — the set has one weight, and it lives in the wrapper"],
  [/viewBox=/, "a viewBox inside a glyph — the canvas lives in the wrapper"],
  [/strokeLinecap=|strokeLinejoin=/, "a cap or join override — round is the only ending in the set"],
  [/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/, "a colour value — everything is currentColor"],
  [/opacity=|fillOpacity=|strokeOpacity=/, "an opacity — a glyph is solid or it is absent"],
  [/style=/, "an inline style"],
  [
    /<(?:defs|linearGradient|radialGradient|filter|clipPath|mask|text|image|use)\b/,
    "a construct outside the drawing vocabulary",
  ],
  [/<svg\b/, "a nested svg — draw inside <Glyph>"],
  [/<ellipse\b/, "an <ellipse> — use <circle> or a path arc"],
  [/transform=/, "a transform — orientation variants come from the CSS utility, not from a second drawing"],
  [/dangerouslySetInnerHTML|new\x20Function|eval\(/, "executable markup"],
];

// Команды пути: сколько чисел берёт каждая.
const PATH_ARITY = new Map([
  ["M", 2],
  ["L", 2],
  ["H", 1],
  ["V", 1],
  ["C", 6],
  ["Q", 4],
  ["A", 7],
  ["Z", 0],
]);

const isNameChar = (ch) => (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || (ch >= "0" && ch <= "9") || ch === "-";
const isWord = (token) => /^[A-Za-z]$/.test(token);

function onGrid(value) {
  if (!Number.isFinite(value)) return false;
  const steps = value / GRID;
  return Math.abs(steps - Math.round(steps)) < SLACK;
}

// ---------- чтение текста: блоки знаков, теги, атрибуты ----------

// Знак — «export function Имя(props) {» и всё до первой «}» в начале строки.
function* glyphBlocks(text) {
  let cursor = 0;
  let from = text.indexOf(BLOCK_HEAD);
  while (from !== -1) {
    let at = from + BLOCK_HEAD.length;
    const nameStart = at;
    while (at < text.length && /[A-Za-z0-9_]/.test(text[at])) at += 1;
    const nameEnd = at;
    if (nameEnd > nameStart && text.startsWith("(props)", at)) {
      at += "(props)".length;
      while (at < text.length && /\s/.test(text[at])) at += 1;
      if (text[at] === "{") {
        const close = text.indexOf("\n}", at + 1);
        if (close === -1) return;
        yield {
          name: text.slice(nameStart, nameEnd),
          body: text.slice(at + 1, close),
          marked: text.slice(cursor, from).includes("@compact"),
        };
        cursor = close + 2;
        from = text.indexOf(BLOCK_HEAD, cursor);
        continue;
      }
    }
    from = text.indexOf(BLOCK_HEAD, from + 1);
  }
}

// Теги из строчных букв: отдаёт тройки [имя, текст атрибутов, самозакрыт ли тег].
function* lowerTags(body) {
  let open = body.indexOf("<");
  while (open !== -1) {
    let nameEnd = open + 1;
    while (nameEnd < body.length && body[nameEnd] >= "a" && body[nameEnd] <= "z") nameEnd += 1;
    const gt = nameEnd > open + 1 ? body.indexOf(">", nameEnd) : -1;
    if (gt === -1) {
      open = body.indexOf("<", open + 1);
      continue;
    }
    const closed = body[gt - 1] === "/";
    yield [body.slice(open + 1, nameEnd), body.slice(nameEnd, closed ? gt - 1 : gt), closed];
    open = body.indexOf("<", closed ? gt + 1 : open + 1);
  }
}

// Числовые и красочные поля, которые проверка читает как строки: значение выражением (d={…}) ей недоступно.
const MEASURED_FIELDS = new Set(["d", "points", "x", "y", "width", "height", "rx", "cx", "cy", "r", "x1", "y1", "x2", "y2", "fill", "stroke"]);

// Имена измеряемых полей, записанных выражением: name={…}
function expressionFields(text) {
  const names = [];
  for (const piece of text.split("={").slice(0, -1)) {
    let start = piece.length;
    while (start > 0 && isNameChar(piece[start - 1])) start -= 1;
    const name = piece.slice(start);
    if (MEASURED_FIELDS.has(name) && !names.includes(name)) names.push(name);
  }
  return names;
}

// Пары имя="значение": имя — латинские буквы, цифры (x1, y2) и дефис, значение — до следующей кавычки.
function readAttributes(text) {
  const attrs = new Map();
  let floor = 0;
  let eq = text.indexOf('="');
  while (eq !== -1) {
    let start = eq;
    while (start > floor && isNameChar(text[start - 1])) start -= 1;
    const end = text.indexOf('"', eq + 2);
    if (end === -1) break;
    if (start < eq) {
      attrs.set(text.slice(start, eq), text.slice(eq + 2, end));
      floor = end + 1;
      eq = text.indexOf('="', floor);
    } else {
      eq = text.indexOf('="', eq + 1);
    }
  }
  return attrs;
}

// ---------- лист знака: замечания, охват, счётчики ----------

function newSheet() {
  const sheet = {
    notes: [],
    dots: [],
    shapes: 0,
    marks: 0,
    solid: 0,
    say: (text) => sheet.notes.push(text),
    reach: (x, y) => sheet.dots.push([x, y]),
  };
  return sheet;
}

function extentOf(dots) {
  const fold = (pick, pivot, init) => dots.reduce((acc, dot) => pivot(acc, dot[pick]), init);
  return {
    left: fold(0, Math.min, Infinity),
    right: fold(0, Math.max, -Infinity),
    top: fold(1, Math.min, Infinity),
    bottom: fold(1, Math.max, -Infinity),
  };
}

// Таблица «условие → сообщение» применяется к контексту фигуры.
function applyRules(sheet, rules, ctx) {
  for (const [applies, describe] of rules) {
    if (applies(ctx)) sheet.say(describe(ctx));
  }
}

// ---------- правила заливки и обводки (общие для фигур) ----------

const PAINT_RULES = [
  [
    ({ fill }) => fill !== undefined && fill !== "currentColor",
    ({ tag, fill }) => `<${tag}> fill="${fill}" — the only fill is currentColor`,
  ],
  [
    ({ fill, stroke }) => fill === "currentColor" && stroke !== "none",
    ({ tag }) => `<${tag}> is filled without stroke="none" — a solid mass is never outlined`,
  ],
  [
    ({ stroke }) => stroke !== undefined && stroke !== "none",
    ({ tag, stroke }) => `<${tag}> stroke="${stroke}" — colour comes from the wrapper`,
  ],
];

// ---------- фигуры с числовыми полями: круг, прямоугольник, линия ----------

// Поле нужно и должно лежать на решётке: две строки таблицы на поле.
const fieldRules = (...names) =>
  names.flatMap((name) => [
    [({ attrs }) => !attrs.has(name), ({ tag }) => `<${tag}> is missing ${name}`],
    [
      ({ attrs }) => attrs.has(name) && !onGrid(Number(attrs.get(name))),
      ({ tag, attrs }) => `<${tag}> ${name}=${attrs.get(name)} is off the 0.75 grid`,
    ],
  ]);

// Радиус угла прямоугольника: штрих и сплошная масса различаются.
const cornerOf = (attrs) =>
  attrs.get("fill") === "currentColor"
    ? { radius: 2.25, note: "a solid mass carries the outer radius, 2.25" }
    : { radius: 1.5, note: "a stroked box carries the drawing radius, 1.5" };

const GAUGES = new Map([
  [
    "circle",
    {
      rules: [
        ...fieldRules("cx", "cy", "r"),
        [
          ({ num }) => num("r") < MIN_RADIUS - SLACK,
          ({ tag, num }) => `<${tag}> r=${num("r")} is under the 1.5-unit minimum`,
        ],
      ],
      corners: (num) => [
        [num("cx") - num("r"), num("cy") - num("r")],
        [num("cx") + num("r"), num("cy") + num("r")],
      ],
    },
  ],
  [
    "rect",
    {
      rules: [
        ...fieldRules("x", "y", "width", "height"),
        [
          ({ attrs }) => attrs.has("rx") && Number(attrs.get("rx")) !== cornerOf(attrs).radius,
          ({ tag, attrs }) => `<${tag}> rx=${attrs.get("rx")} — ${cornerOf(attrs).note}`,
        ],
        [
          ({ num }) => Math.min(num("width"), num("height")) < MIN_MARK - SLACK,
          ({ tag, num }) => `<${tag}> is ${num("width")}×${num("height")}, thinner than the 3-unit minimum`,
        ],
      ],
      corners: (num) => [
        [num("x"), num("y")],
        [num("x") + num("width"), num("y") + num("height")],
      ],
    },
  ],
  [
    "line",
    {
      rules: [
        ...fieldRules("x1", "y1", "x2", "y2"),
        [
          ({ num }) => Math.hypot(num("x2") - num("x1"), num("y2") - num("y1")) < MIN_MARK - SLACK,
          ({ tag }) => `<${tag}> is shorter than the 3-unit minimum`,
        ],
      ],
      corners: (num) => [
        [num("x1"), num("y1")],
        [num("x2"), num("y2")],
      ],
    },
  ],
]);

function measureGauged(sheet, tag, attrs, gauge) {
  const num = (name) => Number(attrs.get(name));
  applyRules(sheet, gauge.rules, { tag, attrs, num });
  sheet.marks += 1;
  for (const [x, y] of gauge.corners(num)) sheet.reach(x, y);
}

// ---------- ломаные и многоугольники ----------

function measurePoints(sheet, tag, attrs) {
  const numbers = (attrs.get("points") ?? "").match(POINT_NUMBER) ?? [];
  for (let at = 0; at < numbers.length; at += 2) {
    const [x, y] = [numbers[at], numbers[at + 1]].map((text) => (text === undefined ? undefined : Number(text)));
    if (!(onGrid(x) && onGrid(y))) sheet.say(`<${tag}> point ${x},${y} is off the 0.75 grid`);
    sheet.reach(x, y);
  }
  sheet.marks += 1;
}

// ---------- путь ----------

const stray = (token) => `stray number "${token}" outside a command`;

// Флаги дуги в сжатой записи SVG — по одному знаку, и могут идти слитно друг с другом и с числом после них
// («0 01 21 12», «0 0121 12»): слитное число на месте флага делится на флаг и остаток.
function splitArcFlags(numbers) {
  const out = [];
  const queue = [...numbers];
  while (queue.length > 0) {
    const token = queue.shift();
    const slot = out.length % 7;
    const glued = (slot === 3 || slot === 4) && token.length > 1 && (token[0] === "0" || token[0] === "1") && /[\d.]/.test(token[1]);
    if (glued) {
      out.push(token[0]);
      queue.unshift(token.slice(1));
    } else {
      out.push(token);
    }
  }
  return out;
}

// Сначала весь путь превращается в команды; первая ошибка разбора — единственный итог пути.
function parsePath(d) {
  const segments = [];
  for (const token of d.match(PATH_TOKEN) ?? []) {
    if (isWord(token)) segments.push({ word: token, raw: [] });
    else if (segments.length === 0) segments.push({ word: null, raw: [token] });
    else segments[segments.length - 1].raw.push(token);
  }

  const steps = [];
  for (const segment of segments) {
    const { word } = segment;
    const raw = word === "A" ? splitArcFlags(segment.raw) : segment.raw;
    if (word === null) return { halt: stray(raw[0]) };
    const size = PATH_ARITY.get(word.toUpperCase());
    if (size === undefined) {
      return { halt: `command "${word}" is not in the allowed set M L H V C Q A Z` };
    }
    if (word !== word.toUpperCase()) {
      return { halt: `relative command "${word}" — every coordinate is absolute` };
    }
    if (size === 0) {
      if (raw.length > 0) return { halt: stray(raw[0]) };
      steps.push({ word, args: [] });
      continue;
    }
    if (raw.length === 0 || raw.length % size !== 0) {
      return { halt: `command "${word}" carries ${raw.length} numbers, not a multiple of ${size}` };
    }
    const values = raw.map(Number);
    for (let from = 0; from < values.length; from += size) {
      steps.push({ word, args: values.slice(from, from + size) });
    }
  }
  return { steps };
}

// Где у команды промежуточные точки и конец (пары индексов в её числах).
const ANCHORS = new Map([
  ["M", { through: [], end: [0, 1] }],
  ["L", { through: [], end: [0, 1] }],
  ["C", { through: [[0, 1], [2, 3]], end: [4, 5] }],
  ["Q", { through: [[0, 1]], end: [2, 3] }],
  ["A", { through: [], end: [5, 6] }],
]);

const notFlag = (value) => value !== 0 && value !== 1;
const badRadius = (value) => !onGrid(value) || value < MIN_RADIUS;
const radiusText = (axis) => (value) => `arc ${axis}=${value} is off the 0.75 grid or under the 1.5 minimum radius`;

// Проверки аргументов дуги в порядке вывода: [номер числа, что не так, сообщение].
const ARC_CHECKS = [
  [0, badRadius, radiusText("rx")],
  [1, badRadius, radiusText("ry")],
  [2, (value) => value !== 0, (value) => `arc rotation ${value} — only 0 is allowed`],
  [3, notFlag, (value) => `arc large-arc flag is ${value}`],
  [4, notFlag, (value) => `arc sweep flag is ${value}`],
];

// Обходит путь; геометрию возвращает только если путь разобрался до конца.
function walkPath(d, say) {
  const parsed = parsePath(d);
  if (parsed.halt !== undefined) {
    say(parsed.halt);
    return null;
  }

  const cover = [];
  let marks = 0;
  let here = [0, 0];
  let leg = [];

  const closeLeg = () => {
    if (leg.length === 2) {
      const run = Math.hypot(leg[1][0] - leg[0][0], leg[1][1] - leg[0][1]);
      if (run < MIN_MARK - SLACK) {
        say(`a standalone mark is ${run.toFixed(2)} units long, under the 3-unit minimum`);
      }
    }
    leg = [];
  };
  const touch = (x, y) => {
    if (!(onGrid(x) && onGrid(y))) say(`coordinate ${x},${y} is off the 0.75 grid`);
    cover.push([x, y]);
    here = [x, y];
  };
  const land = (x, y) => {
    touch(x, y);
    leg.push([x, y]);
  };

  for (const { word, args } of parsed.steps) {
    if (word === "Z") {
      closeLeg();
      continue;
    }
    if (word === "H" || word === "V") {
      const [x, y] = word === "H" ? [args[0], here[1]] : [here[0], args[0]];
      land(x, y);
      continue;
    }
    if (word === "M") {
      closeLeg();
      marks += 1;
    }
    if (word === "A") {
      for (const [at, flawed, text] of ARC_CHECKS) {
        if (flawed(args[at])) say(text(args[at]));
      }
    }
    const { through, end } = ANCHORS.get(word);
    for (const [i, j] of through) touch(args[i], args[j]);
    land(args[end[0]], args[end[1]]);
  }
  closeLeg();
  return { cover, marks };
}

function measurePath(sheet, attrs) {
  const d = attrs.get("d");
  if (d === undefined) return;
  const walked = walkPath(d, sheet.say);
  if (walked === null) return;
  sheet.marks += walked.marks;
  for (const [x, y] of walked.cover) sheet.reach(x, y);
}

const isShape = (tag) => GAUGES.has(tag) || tag === "path" || tag === "polyline" || tag === "polygon";

function measureShape(sheet, tag, attrs) {
  const gauge = GAUGES.get(tag);
  if (gauge !== undefined) measureGauged(sheet, tag, attrs, gauge);
  else if (tag === "path") measurePath(sheet, attrs);
  else measurePoints(sheet, tag, attrs);
}

// ---------- проверка одного знака ----------

// Допустимый размах: [нижняя граница, верхняя граница, подсказка].
const SPAN_REGULAR = [16.5, 19.5, "the set is drawn to 18 ±1.5"];
const SPAN_COMPACT = [12, 19.5, "a @compact mark is drawn 12..19.5"];

function inspectGlyph({ name, body, compact }) {
  const sheet = newSheet();

  const upfront = [
    [!/^Glyph[A-Z]/.test(name), `the export is named ${name}; every glyph is Glyph<Meaning>`],
    [!body.includes(ROOT), "the root is not <Glyph {...props}> — props and className must reach the svg"],
    ...BANS.map(([pattern, text]) => [pattern.test(body), text]),
  ];
  for (const [fired, text] of upfront) {
    if (fired) sheet.say(text);
  }

  for (const [tag, rest, closed] of lowerTags(body)) {
    if (!isShape(tag)) continue;
    if (!closed) {
      sheet.say(`<${tag}> is not self-closing — write it as <${tag} … /> so it can be measured`);
      continue;
    }
    const attrs = readAttributes(rest);
    const expressions = expressionFields(rest);
    for (const name of expressions) {
      sheet.say(`<${tag}> ${name} is an expression, not a string — write ${name}="…" so it can be measured`);
    }
    if (tag === "path" && !attrs.has("d") && !expressions.includes("d")) sheet.say("<path> is missing d");
    const paint = { tag, fill: attrs.get("fill"), stroke: attrs.get("stroke") };
    sheet.shapes += 1;
    if (paint.fill === "currentColor") sheet.solid += 1;
    applyRules(sheet, PAINT_RULES, paint);
    measureShape(sheet, tag, attrs);
  }

  const ceilings = [
    [sheet.shapes, 5, (n) => `${n} elements, over the ceiling of 5`],
    [sheet.marks, 6, (n) => `${n} separate marks, over the ceiling of 6`],
    [sheet.solid, 1, (n) => `${n} solid masses — a glyph carries at most one`],
  ];
  for (const [count, limit, describe] of ceilings) {
    if (count > limit) sheet.say(describe(count));
  }

  if (sheet.dots.length > 0) {
    const { left, top, right, bottom } = extentOf(sheet.dots);
    if ([left, top].some((v) => v < LIVE_MIN) || [right, bottom].some((v) => v > LIVE_MAX)) {
      sheet.say(`the drawing runs to ${left},${top}..${right},${bottom}, outside the 3..21 live area`);
    }
    const span = Math.max(right - left, bottom - top);
    const [low, high, hint] = compact ? SPAN_COMPACT : SPAN_REGULAR;
    if (span < low || span > high) sheet.say(`the long side measures ${span.toFixed(2)}; ${hint}`);
  }
  return sheet;
}

function sizeRow(name, sheet, compact) {
  const { left, top, right, bottom } = extentOf(sheet.dots);
  const fixed = (value) => value.toFixed(2).padStart(5);
  return [
    `  ${name.padEnd(NAME_WIDTH)} ${fixed(right - left)} × ${fixed(bottom - top)}`,
    `   marks ${sheet.marks}  solid ${sheet.solid}`,
    compact ? "  @compact" : "",
  ].join("");
}

function reviewFile(label, text) {
  const failures = [];
  const rows = [];
  if (!IMPORT_LINE.test(text)) {
    failures.push(`${label}: does not import { Glyph } from "./Glyph.jsx"`);
  }
  const glyphs = Array.from(glyphBlocks(text));
  if (glyphs.length === 0) {
    failures.push(`${label}: exports no glyph in the form "export function GlyphName(props)"`);
  }
  // Отметка @compact принадлежит имени: она действует на все знаки файла с этим именем.
  const compactNames = new Set(glyphs.filter((glyph) => glyph.marked).map((glyph) => glyph.name));
  for (const glyph of glyphs) {
    const compact = compactNames.has(glyph.name);
    const sheet = inspectGlyph({ ...glyph, compact });
    if (sheet.dots.length > 0) rows.push(sizeRow(glyph.name, sheet, compact));
    for (const note of sheet.notes) failures.push(`${label} → ${glyph.name}: ${note}`);
  }
  return { rows, failures };
}

const directory = resolve(process.argv[2] ?? join(import.meta.dirname, "src"));
const files = readdirSync(directory).filter(
  (entry) => entry.endsWith(".jsx") && !WRAPPER_FILES.has(entry),
);

let violations = 0;
for (const entry of files) {
  const path = join(directory, entry);
  const label = basename(path);
  const { rows, failures } = reviewFile(label, readFileSync(path, "utf8"));
  if (rows.length > 0) {
    console.log(label);
    for (const row of rows) console.log(row);
  }
  for (const failure of failures) console.error(`FAIL ${failure}`);
  violations += failures.length;
}

if (violations > 0) {
  console.error("");
  console.error(`${violations} ${violations === 1 ? "violation" : "violations"} of the Astral glyph canon.`);
  process.exitCode = 1;
} else {
  console.log("");
  console.log(
    `Glyph canon OK: ${files.length} families, one canvas, stroke 1.5, grid 0.75, live area 3..21.`,
  );
}
