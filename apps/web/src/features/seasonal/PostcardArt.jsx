import { useId } from "react";

// Рисунки мест для открытки-раскрытки: небольшой рисунок на левой половине, по слову места из `task.target`. Только SVG в палитре
// «Тихой ночи» (линия — цвет текста, акцент — золото праздника, красный — шапка): это иллюстрация задания, а не кадр игры.
// Классы красок лежат в `seasonal.css` (`.xa-*`); цвета не вшиты в разметку, поэтому тема и акцент их не ломают.

const GunArt = () => (
  <>
    <path className="xa-f xa-s" d="M52 84 L84 80 L84 104 L52 112 Z" />
    <rect className="xa-f xa-s" x="84" y="78" width="70" height="26" rx="4" />
    <rect className="xa-f xa-s" x="154" y="84" width="52" height="8" rx="2" />
    <rect className="xa-s" x="204" y="82" width="8" height="12" rx="2" />
    <path className="xa-f xa-s" d="M104 104 H118 L113 136 H98 Z" />
    <path className="xa-f xa-s" d="M132 104 H146 L141 126 H128 Z" />
    <rect className="xa-f xa-s" x="98" y="68" width="40" height="10" rx="5" />
    <path className="xa-s" d="M106 78 v-4 M130 78 v-4" />
    <path
      className="xa-a"
      d="M222 88 h16 M230 80 v16 M224 82 l12 12 M236 82 l-12 12"
    />
  </>
);

const MapArt = ({ id }) => (
  <>
    <clipPath id={id}>
      <circle cx="120" cy="90" r="60" />
    </clipPath>
    <circle className="xa-f xa-s" cx="120" cy="90" r="60" />
    <g clipPath={`url(#${id})`}>
      <path
        className="xa-s"
        d="M52 70 L120 62 L190 84 M64 120 L124 96 L186 112 M96 36 L104 90 L92 146 M146 40 L138 94 L152 144"
      />
      <path className="xa-bluef" d="M150 100 q22 -6 40 6 v40 h-46 z" />
      <path
        className="xa-greenf"
        d="M58 96 q14 -12 30 -4 l-4 24 q-16 6 -28 -2 z"
      />
    </g>
    <circle className="xa-s xa-a" cx="120" cy="90" r="60" />
    <path className="xa-af" d="M120 98 l-10 -24 a10 10 0 1 1 20 0 z" />
    <circle className="xa-hole" cx="120" cy="72" r="4" />
  </>
);

const WorldMapArt = () => (
  <>
    <path
      className="xa-f xa-s"
      d="M44 52 L96 40 L148 56 L200 42 V132 L148 146 L96 130 L44 142 Z"
    />
    <path className="xa-s" d="M96 40 V130 M148 56 V146" />
    <path
      className="xa-s xa-a"
      strokeDasharray="3 7"
      d="M62 118 Q92 70 124 96 T184 66"
    />
    <path className="xa-af" d="M184 66 l-8 -18 a8 8 0 1 1 16 0 z" />
    <circle className="xa-hole" cx="184" cy="48" r="3" />
    <circle className="xa-a xa-s" cx="62" cy="118" r="5" />
  </>
);

const ClothingArt = () => (
  <>
    <path
      className="xa-f xa-s"
      d="M84 52 L104 42 Q120 56 136 42 L156 52 L186 80 L164 98 L156 88 V140 H84 V88 L76 98 L54 80 Z"
    />
    <path className="xa-s" d="M104 42 Q120 66 136 42" />
    <path
      className="xa-s xa-a"
      strokeDasharray="3 5"
      d="M90 130 H150 M158 92 L184 78"
    />
    <path className="xa-r" d="M120 22 v10 M120 22 a5 5 0 1 1 5 5" />
  </>
);

const SoundArt = () => (
  <>
    {[26, 52, 78, 40, 96, 62, 112, 70, 50, 84, 34, 58, 24].map((h, index) => (
      <rect
        className={index % 4 === 2 ? "xa-af" : "xa-f xa-s"}
        key={index}
        x={50 + index * 11.5}
        y={90 - h / 2}
        width="7"
        height={h}
        rx="3.5"
      />
    ))}
    <path className="xa-s" d="M44 90 H204" strokeDasharray="1 6" />
  </>
);

const SkyArt = () => (
  <>
    <path className="xa-s" d="M40 118 H208" />
    <path className="xa-f xa-s" d="M78 118 a42 42 0 0 1 84 0 z" />
    <path
      className="xa-a"
      d="M120 56 v-14 M84 70 l-10 -10 M156 70 l10 -10 M64 96 H50 M176 96 h14"
    />
    <path
      className="xa-s"
      d="M52 132 H100 M116 132 H184 M70 146 H150"
      strokeDasharray="1 6"
    />
    <path
      className="xa-f xa-s"
      d="M178 40 a16 16 0 1 0 14 24 a12 12 0 1 1 -14 -24 z"
    />
  </>
);

const ReticleArt = () => (
  <>
    <circle className="xa-s" cx="120" cy="90" r="46" />
    <path
      className="xa-s xa-a"
      d="M120 30 v28 M120 122 v28 M60 90 h28 M152 90 h28"
    />
    <circle className="xa-af" cx="120" cy="90" r="4" />
    <path
      className="xa-s"
      d="M88 58 l6 6 M152 58 l-6 6 M88 122 l6 -6 M152 122 l-6 -6"
    />
  </>
);

const StreakArt = () => (
  <>
    <path className="xa-s xa-a" d="M44 136 L196 60" />
    <path
      className="xa-s"
      strokeDasharray="14 10"
      d="M54 118 L206 44 M40 152 L172 86"
    />
    <circle className="xa-af" cx="204" cy="56" r="6" />
    <path className="xa-s" d="M204 36 v10 M224 56 h-10 M218 42 l-8 8" />
  </>
);

const BurstArt = () => (
  <>
    <circle className="xa-f xa-s" cx="120" cy="90" r="22" />
    <path
      className="xa-s xa-a"
      d="M120 34 v22 M120 124 v22 M64 90 h22 M154 90 h22 M80 50 l16 16 M160 50 l-16 16 M80 130 l16 -16 M160 130 l-16 -16"
    />
    <circle className="xa-af" cx="120" cy="90" r="6" />
  </>
);

const TypeArt = () => (
  <>
    <text className="xa-text" x="64" y="118" fontSize="84" fontWeight="700">
      A
    </text>
    <text
      className="xa-text xa-text-a"
      x="128"
      y="118"
      fontSize="62"
      fontWeight="700"
    >
      a
    </text>
    <path className="xa-s" d="M52 130 H196" />
    <path className="xa-s xa-a" d="M52 52 H196" strokeDasharray="2 6" />
  </>
);

const HpArt = () => (
  <>
    <rect className="xa-f xa-s" x="46" y="76" width="148" height="28" rx="14" />
    <rect className="xa-af" x="52" y="82" width="102" height="16" rx="8" />
    <path
      className="xa-r"
      d="M120 54 c-10 -14 -30 -4 -22 10 l22 18 l22 -18 c8 -14 -12 -24 -22 -10 z"
    />
  </>
);

const CatalogArt = () => (
  <>
    {[
      [58, 46],
      [128, 46],
      [58, 98],
      [128, 98],
    ].map(([x, y], index) => (
      <rect
        className={index === 3 ? "xa-f xa-s xa-a" : "xa-f xa-s"}
        key={index}
        x={x}
        y={y}
        width="54"
        height="40"
        rx="7"
      />
    ))}
    <path className="xa-s" d="M66 70 h30 M136 70 h30 M66 122 h30" />
    <path className="xa-af" d="M142 112 h26 v20 h-26 z M155 112 v20" />
    <path
      className="xa-r"
      d="M155 112 q-10 -10 -3 -14 q5 -2 3 14 q-2 -16 3 -14 q7 4 -3 14"
    />
  </>
);

const WorkshopArt = () => (
  <>
    <rect className="xa-f xa-s" x="46" y="48" width="148" height="88" rx="10" />
    <path className="xa-s" d="M62 76 H178 M62 100 H178 M62 124 H178" />
    <circle className="xa-af" cx="96" cy="76" r="7" />
    <circle className="xa-f xa-s xa-a" cx="146" cy="100" r="7" />
    <circle className="xa-af" cx="116" cy="124" r="7" />
  </>
);

const ChatArt = () => (
  <>
    <path
      className="xa-f xa-s"
      d="M54 52 H150 a10 10 0 0 1 10 10 V92 a10 10 0 0 1 -10 10 H100 L78 122 V102 H54 a10 10 0 0 1 -10 -10 V62 a10 10 0 0 1 10 -10 z"
    />
    <path
      className="xa-f xa-s xa-a"
      d="M178 82 H196 a10 10 0 0 1 10 10 V112 a10 10 0 0 1 -10 10 H190 V142 L170 122 H140 a10 10 0 0 1 -10 -10"
    />
    <circle className="xa-af" cx="70" cy="77" r="4" />
    <circle className="xa-af" cx="98" cy="77" r="4" />
    <circle className="xa-af" cx="126" cy="77" r="4" />
  </>
);

const GiftArt = () => (
  <>
    <rect className="xa-f xa-s" x="64" y="82" width="112" height="62" rx="6" />
    <rect className="xa-f xa-s" x="56" y="64" width="128" height="22" rx="6" />
    <path
      className="xa-a"
      d="M120 64 V144 M120 64 q-18 -24 -30 -12 q-6 12 30 12 q36 0 -30 -24"
    />
  </>
);

const ART = {
  "catalog:gunpack": GunArt,
  "catalog:selective": GunArt,
  "workshop:gun-studio": GunArt,
  "catalog:sounds": SoundArt,
  "catalog:clothing": ClothingArt,
  "workshop:clothing": ClothingArt,
  "catalog:minimap": MapArt,
  "workshop:minimap": MapArt,
  "workshop:worldmap": WorldMapArt,
  "catalog:timecycle": SkyArt,
  "workshop:timecycle": SkyArt,
  "catalog:fonts": TypeArt,
  "catalog:reticle": ReticleArt,
  "workshop:reticle": ReticleArt,
  "catalog:tracers": StreakArt,
  "workshop:tracers": StreakArt,
  "catalog:kill-effect": BurstArt,
  "workshop:kill-effect": BurstArt,
  "catalog:hit-effect": BurstArt,
  "workshop:hit-effect": BurstArt,
  "catalog:effects": BurstArt,
  "workshop:effects": BurstArt,
  "workshop:target-hp": HpArt,
  catalog: CatalogArt,
  workshop: WorkshopArt,
  discord: ChatArt,
};

/** Рисунок места задания по `task.target`; слово, которого нет в списке, — рисунок страницы, а страницы нет — подарок. */
export default function PostcardArt({ target }) {
  const id = `xa-${useId().replace(/[^\w-]/g, "")}`;
  const key = String(target ?? "");
  const Art = ART[key] ?? ART[key.split(":")[0]] ?? GiftArt;
  return (
    <svg
      className="xmas-art"
      viewBox="0 0 240 180"
      aria-hidden="true"
      focusable="false"
    >
      <Art id={id} />
    </svg>
  );
}
