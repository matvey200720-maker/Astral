import { MINIMAP_SCENE } from "@modovik/minimap-contract";

/*
 * Полосы, дорожки, подложка и цифры мини-карты мода — так, как они лежат в её
 * `minimap.gfx` (25.10.2026, «мини-карта на превью — 1:1 как в игре»).
 *
 * Обложка части редукса раньше рисовала полосы редактором: пресет «полосы
 * вверху», демо-значения 100 и 50, цифры на своих местах. Теперь разбор файла
 * (`features/catalog/part-covers/minimap-gfx.js`, `buildLook`) отдаёт
 * прямоугольники сцены 191 × 136 точек — место, размер, поворот и цвет каждого
 * слоя, — а здесь они ложатся на сцену как есть. Ничего не выдумывается:
 * цифры есть, только если в файле есть текстовое поле и шрифт, который знает
 * игра; длину полосы и число в поле даёт одно значение, как и в игре
 * (`SET_PLAYER_HEALTH`).
 */

const percentX = (x) => `${(x / MINIMAP_SCENE.width) * 100}%`;
const percentY = (y) => `${(y / MINIMAP_SCENE.height) * 100}%`;
const colour = ([red, green, blue, alpha]) =>
  `rgba(${red}, ${green}, ${blue}, ${Math.round((alpha / 255) * 1000) / 1000})`;

/* Рамка слоя: центр и размеры лежат в точках сцены, поворот — вокруг центра. */
const boxStyle = (item) => ({
  left: percentX(item.x - item.width / 2),
  top: percentY(item.y - item.height / 2),
  width: percentX(item.width),
  height: percentY(item.height),
  transform: item.rotate ? `rotate(${item.rotate}deg)` : undefined,
});

/* Число 0…100 → доля полосы; игра кладёт то же число в `_xscale` и в поле. */
const share = (value) => Math.max(0, Math.min(100, Number(value) || 0));

/* Строка цифр шрифтом: `{ paths: [{ d, x }], width }` в единицах шрифта; знака нет в шрифте — null. */
function layoutDigits(face, text) {
  if (!face?.nominal) return null;
  const paths = [];
  let x = 0;
  let previous = "";
  for (const char of text) {
    const glyph = face.glyphs[char];
    if (!glyph) return null;
    x += face.kerning[`${previous}${char}`] || 0;
    paths.push({ d: glyph.path, x });
    x += glyph.advance;
    previous = char;
  }
  return { paths, width: x };
}

/* Цифры глифами шрифта игры (`digitGlyphs`, `minimap-digit-glyphs.js`): строка из контуров на базовой линии поля — так её ставит Scaleform (низ глифа на `верх текста + ascent`), выравнивание по полю без отступов. Шрифта игры нет — null, и цифры идут текстом окна. */
function glyphDigit(digit, value, glyphs) {
  const face = glyphs?.[digit.font];
  const line = layoutDigits(face, String(Math.round(value)));
  if (!line) return null;
  const scale = digit.size / face.nominal;
  const width = line.width * scale;
  const inner = [digit.x0 + digit.pad, digit.x1 - digit.pad];
  const left = { left: inner[0], right: inner[1] - width, center: (inner[0] + inner[1] - width) / 2 }[digit.align] ?? (inner[0] + inner[1] - width) / 2;
  const base = digit.top + face.ascent * scale;
  return (
    <g key={`digit-${digit.side}`} data-side={digit.side} fill={digit.color}>
      {line.paths.map((part, at) => (
        <path key={at} d={part.d} transform={`translate(${(left + part.x * scale).toFixed(3)} ${base.toFixed(3)}) scale(${scale.toFixed(5)})`} />
      ))}
    </g>
  );
}

/* Рисунок автора на месте ленты (`layer.drawing`, логотип): слои контуров в точках сцены, чёт-нечет, как их заливает Scaleform. */
function AuthoredDrawing({ layer, index }) {
  const [x0, y0, x1, y1] = layer.drawing.box;
  return (
    <svg
      className="mmc-authored-layer"
      aria-hidden="true"
      data-layer={index}
      viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`}
      preserveAspectRatio="none"
      style={{ left: percentX(x0), top: percentY(y0), width: percentX(x1 - x0), height: percentY(y1 - y0) }}
    >
      {layer.drawing.layers.map((part, at) => (
        <path key={at} d={part.d} fill={part.color} fillOpacity={part.alpha} fillRule="evenodd" />
      ))}
    </svg>
  );
}

export default function AuthoredVitals({ look, demo, digitGlyphs = null }) {
  const values = { health: share(demo?.health), armor: share(demo?.armor) };
  const drawn = look.digits.map((digit) => glyphDigit(digit, values[digit.side], digitGlyphs));
  const typed = look.digits.filter((_, at) => !drawn[at]);
  return (
    <>
      {look.layers.map((layer, index) =>
        layer.drawing ? (
          <AuthoredDrawing key={`layer-${index}`} layer={layer} index={index} />
        ) : (
          <i
            key={`layer-${index}`}
            className="mmc-authored-layer"
            aria-hidden="true"
            data-layer={index}
            style={{ ...boxStyle(layer), background: colour(layer.rgba) }}
          />
        ),
      )}
      {look.bars.map((bar) => (
        <i
          key={bar.side}
          className="mmc-authored-bar"
          aria-hidden="true"
          data-side={bar.side}
          style={boxStyle(bar)}
        >
          <b
            style={{
              width: `${values[bar.side]}%`,
              background: colour(bar.rgba),
            }}
          />
        </i>
      ))}
      {drawn.some(Boolean) && (
        <svg
          className="mmc-authored-glyphs"
          aria-hidden="true"
          viewBox={`0 0 ${MINIMAP_SCENE.width} ${MINIMAP_SCENE.height}`}
          preserveAspectRatio="none"
        >
          {drawn}
        </svg>
      )}
      {typed.map((digit) => (
        <b
          key={`digit-${digit.side}`}
          className={`mmc-authored-digit is-font-${digit.font === "$Font2" ? "regular" : "cond"}`}
          aria-hidden="true"
          data-side={digit.side}
          /* Кегль — число из поля `minimap.gfx`, а не подпись лаунчера. */
          data-audit-ignore="type-min type-scale"
          style={{
            left: percentX(digit.x0),
            width: percentX(digit.x1 - digit.x0),
            top: percentY(digit.y),
            fontSize: `calc(100cqw * ${digit.size / MINIMAP_SCENE.width})`,
            color: digit.color,
            textAlign: digit.align === "justify" ? "center" : digit.align,
          }}
        >
          {Math.round(values[digit.side])}
        </b>
      ))}
    </>
  );
}
