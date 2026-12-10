import { memo } from "react";

// Общие градиенты праздничного набора: один раз на окно (id не повторяются), рисунки ссылаются на них через url(#…). Спрайт
// не display:none, а нулевого размера: иначе градиенты из скрытого SVG в браузерах не работают.
// Диоды гирлянд: синий, зелёный, красный, жёлтый, бирюзовый, розовый, фиолетовый, оранжевый (`LED_TONES`).
const BULBS = [
  ["#d6ecff", "#58a8ff", "#2563d6"],
  ["#dcffe3", "#4fd673", "#1f8f45"],
  ["#ffd6d6", "#ff5a5f", "#c22733"],
  ["#fff6cf", "#ffd45a", "#d39614"],
  ["#d4fff8", "#3fe0d0", "#139a8f"],
  ["#ffe0f1", "#ff7ac3", "#c93a87"],
  ["#ecdfff", "#a97cff", "#6c41c9"],
  ["#ffe6cc", "#ff9433", "#c96010"],
];
const Stops = ({ colours }) =>
  colours.map(([offset, colour, opacity]) => (
    <stop
      offset={offset}
      stopColor={colour}
      stopOpacity={opacity}
      key={offset}
    />
  ));

// memo (perf-nav 09.12.2026): слой украшений перерисовывается на каждую правку страницы (`SeasonDecor` следит за DOM), а этот
// рисунок от неё не зависит — без memo каждый переход заново собирал сотни его узлов.
function SeasonSprite() {
  return (
    <svg
      className="xmas-sprite"
      width="0"
      height="0"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id="xs-snow"
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="-18"
          x2="0"
          y2="10"
        >
          <Stops
            colours={[
              [0, "#fbfdff"],
              [0.5, "#eef4fc"],
              [0.8, "#d3e0f2"],
              [1, "#aec2e0"],
            ]}
          />
        </linearGradient>
        <linearGradient
          id="xs-lip"
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2="0"
          y2="14"
        >
          <Stops
            colours={[
              [0, "#ffffff"],
              [0.6, "#f2f7fe"],
              [1, "#d3e0f2"],
            ]}
          />
        </linearGradient>
        <linearGradient
          id="xs-orbit"
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2="0"
          y2="24"
        >
          <Stops
            colours={[
              [0, "#fbfdff"],
              [0.55, "#eef4fc"],
              [1, "#aec2e0"],
            ]}
          />
        </linearGradient>
        <linearGradient id="xs-ice" x1="0" y1="0" x2="0" y2="1">
          <Stops
            colours={[
              [0, "#f2f8ff", 0.96],
              [0.55, "#cfe2fa", 0.82],
              [1, "#9fc0ea", 0.55],
            ]}
          />
        </linearGradient>
        {/* пласт на кромке карточки и свис кома (`Snowbank.jsx`) — те же цвета, что у шапок сайта */}
        <linearGradient id="xs-cap-snow" x1="0" y1="0" x2="0" y2="1">
          <Stops
            colours={[
              [0, "#ffffff"],
              [0.48, "#f4f8fe"],
              [0.8, "#e1eaf8"],
              [1, "#c9d7ef"],
            ]}
          />
        </linearGradient>
        <linearGradient id="xs-cap-lobe" x1="0" y1="0" x2="0" y2="1">
          <Stops
            colours={[
              [0, "#d2def2"],
              [0.4, "#f3f8fe"],
              [1, "#b4c6e6"],
            ]}
          />
        </linearGradient>
        <linearGradient id="xs-drift" x1="0" y1="0" x2="0" y2="1">
          <Stops
            colours={[
              [0, "#f8fbff"],
              [0.45, "#e2ebf8"],
              [1, "#b2c4e2"],
            ]}
          />
        </linearGradient>
        <linearGradient id="xs-drift-mid" x1="0" y1="0" x2="0" y2="1">
          <Stops
            colours={[
              [0, "#d4e0f3"],
              [1, "#a6bbdc"],
            ]}
          />
        </linearGradient>
        <linearGradient id="xs-drift-back" x1="0" y1="0" x2="0" y2="1">
          <Stops
            colours={[
              [0, "#9db3d6"],
              [1, "#6a82ad"],
            ]}
          />
        </linearGradient>
        {BULBS.map(([glass, body, edge], index) => (
          <radialGradient
            id={`xg-b${index}`}
            cx=".42"
            cy=".55"
            r=".62"
            key={`b${index}`}
          >
            <Stops
              colours={[
                [0, glass],
                [0.55, body],
                [1, edge],
              ]}
            />
          </radialGradient>
        ))}
        {BULBS.map(([, body], index) => (
          <radialGradient id={`xg-g${index}`} key={`g${index}`}>
            <Stops
              colours={[
                [0, body, 0.55],
                [0.4, body, 0.18],
                [1, body, 0],
              ]}
            />
          </radialGradient>
        ))}
        <linearGradient id="xgf-box" x1="0" y1="0" x2="0" y2="1">
          <Stops
            colours={[
              [0, "#e5414c"],
              [1, "#a92434"],
            ]}
          />
        </linearGradient>
        <linearGradient id="xgf-lid" x1="0" y1="0" x2="0" y2="1">
          <Stops
            colours={[
              [0, "#ff6268"],
              [1, "#d23441"],
            ]}
          />
        </linearGradient>
        <linearGradient id="xgf-rib" x1="0" y1="0" x2="1" y2="0">
          <Stops
            colours={[
              [0, "#c9922f"],
              [0.5, "#ffe3a0"],
              [1, "#c9922f"],
            ]}
          />
        </linearGradient>
      </defs>
    </svg>
  );
}

export default memo(SeasonSprite);
