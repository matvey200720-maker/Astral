import "./seasonal.css";
import "./winter.css";
import { FrostLayer } from "./Frost.jsx";
import { Flake } from "./Flake.jsx";
import Garland from "./Garland.jsx";
import { useSeason } from "./season.js";
import SeasonSprite from "./SeasonSprite.jsx";
import Snow from "./Snow.jsx";
import SnowDrift from "./SnowDrift.jsx";

// Зимний слой заставки запуска и экрана пробуждения (22.11.2026): лежит между вуалью и знаком, поэтому снег идёт за знаком и словами.
// Иней по четырём углам окна, гирлянда под строкой заголовка (как в окне), мягкий сугроб у нижнего края, вокруг знака — венец из
// пяти снежинок (внизу, где стоят слова заставки, венец открыт — 25.11.2026); снег падает как в окне. Клики не ловит. Ходом заставки
// не управляет: на готовности окна она уходит и уносит слой.
const CROWN = [0, 60, 120, 240, 300];

export default function SplashWinter() {
  const season = useSeason();
  if (!season.on) return null;
  return (
    <div className="xw-splash" aria-hidden="true">
      <SeasonSprite />
      <Snow className="xw-splash-snow" single />
      <FrostLayer seed="splash" strong corners={["tl", "tr", "bl", "br"]} />
      {season.garland && <Garland className="xmas-garland-splash" />}
      <div className="xw-splash-crown">
        {CROWN.map((turn, spoke) => (
          <Flake
            seed={spoke}
            size={(turn / 60) % 2 ? 17 : 24}
            className="xw-splash-flake"
            style={{ "--turn": `${turn}deg` }}
            key={turn}
          />
        ))}
      </div>
      <div className="xw-splash-drift">
        <SnowDrift seed="splash" height={26} />
      </div>
    </div>
  );
}
