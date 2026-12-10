// Значки праздничного слоя — те же линии, что на доске направления «Тихая ночь» (gen/common.py, ICONS): 24×24, штрих 1,7.
const Line = ({ size = 16, width = 1.7, children, ...rest }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...rest}
  >
    {children}
  </svg>
);

export const Gift = (props) => (
  <Line {...props}>
    <rect x="3.5" y="8.5" width="17" height="4" rx="1" />
    <path d="M5 12.5v7a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5v-7" />
    <path d="M12 8.5V21" />
    <path d="M12 8.5c-1.5-3.5-5.5-4-5.5-1.5 0 1.5 2.5 1.5 5.5 1.5z" />
    <path d="M12 8.5c1.5-3.5 5.5-4 5.5-1.5 0 1.5-2.5 1.5-5.5 1.5z" />
  </Line>
);
export const Check = (props) => (
  <Line {...props}>
    <path d="M5 12.5 10 17.5 19 7.5" />
  </Line>
);
export const Lock = (props) => (
  <Line {...props}>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Line>
);
export const Dash = (props) => (
  <Line {...props}>
    <path d="M8 12h8" />
  </Line>
);
export const Chevron = (props) => (
  <Line {...props}>
    <path d="m9 6 6 6-6 6" />
  </Line>
);
export const Clock = (props) => (
  <Line {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Line>
);
export const Sparkle = (props) => (
  <Line {...props}>
    <path d="M12 3c.6 4.2 1.8 5.4 6 6-4.2.6-5.4 1.8-6 6-.6-4.2-1.8-5.4-6-6 4.2-.6 5.4-1.8 6-6z" />
  </Line>
);

// Значок подарка v2 (кнопка «Подарок дня», дверцы календаря): коробка, лента и бант с градиентами из общего спрайта.
// Рисунок — gift() из gen/kit.js доски.
export const GiftIcon = ({ size = 20 }) => (
  <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
    <rect x="6" y="15" width="20" height="13" rx="2.2" fill="url(#xgf-box)" />
    <rect x="4.5" y="10.5" width="23" height="6" rx="2" fill="url(#xgf-lid)" />
    <rect x="14" y="10.5" width="4" height="17.5" fill="url(#xgf-rib)" />
    <path
      d="M16 10.4 C 13 4.5 7.5 5.6 8.4 8.8 C 9.1 11 13 10.8 16 10.4 Z M16 10.4 C 19 4.5 24.5 5.6 23.6 8.8 C 22.9 11 19 10.8 16 10.4 Z"
      fill="url(#xgf-rib)"
      stroke="#a87418"
      strokeWidth=".6"
    />
    <rect x="4.5" y="15" width="23" height="1.4" fill="#7c1724" opacity=".35" />
    <path
      d="M7 18 L7 26"
      stroke="#fff"
      strokeOpacity=".22"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);
