// Мини-карта так, как её ведёт игра: фильм `minimap.gfx` исполняется сам (классы `MINIMAP`, `Colour`, `TweenStarLite`),
// а «игра» зовёт его методы теми же словами и в том же порядке. Разбор — `docs/minimap-gfx-live.md`.
import { readGfx } from "../file.js";
import { GfxMovie } from "./stage.js";
import { AsObject, AsFunction } from "./avm1-vm.js";

/* Глубина контейнера полос в корне: выше `CONTENT` (0) и `BOUNDING_BOX` (1), которые ставит `INITIALISE`. */
const HEALTH_CONTAINER_DEPTH = 1000;
/* `SETUP_HEALTH_ARMOUR(1)` — малая карта (`HEALTH_ARMOUR_ABILITY_SMALL`), 2 — развёрнутая (`…_BIG`), 3 — гольф. */
export const MINIMAP_HEALTH_TYPE = Object.freeze({ small: 1, big: 2, golf: 3 });

/**
 * `bytes` — файл `minimap.gfx`; опции:
 *   `hudColour(name, id) → [r, g, b, a] | null` — цвет HUD игры по имени (`HUD_COLOUR_GREEN`), ответ на GET_HUD_COLOUR;
 *   `type` — `small` | `big`; `multiplayer` — полоса способности скрыта, как в онлайне и на RP (по умолчанию да);
 *   `health`, `armour` — начальные 0…100.
 */
/**
 * Имя цвета HUD по номеру (`6` → `HUD_COLOUR_RED`): номера — статические поля классов `HudColour` / `HudColourLite` самого файла.
 * Читается лениво, при первом `GET_HUD_COLOUR`, когда классы уже заведены.
 */
export function hudColourNames(getMovie) {
  let names = null;
  return (id) => {
    if (!names) {
      names = new Map();
      const movie = getMovie();
      for (const path of ["com.rockstargames.ui.utils.HudColour", "com.rockstargames.ui.utils.HudColourLite"]) {
        const holder = movie.vm.lookupVariable({ scope: [movie.root], target: movie.root, self: movie.root }, path);
        if (!(holder instanceof AsObject)) continue;
        for (const [key, value] of holder.props) if (key.startsWith("HUD_COLOUR_") && typeof value === "number" && !names.has(value)) names.set(value, key);
      }
    }
    return names.get(id) ?? null;
  };
}

export function createMinimapMovie(bytes, options = {}) {
  const gfx = readGfx(bytes);
  const hudName = hudColourNames(() => movie);
  const movie = new GfxMovie(gfx, {
    ...options,
    hudColour: (id) => options.hudColour?.(hudName(id), id) ?? null,
  });
  const state = { health: options.health ?? 100, armour: options.armour ?? 0, started: false };

  function start() {
    if (state.started) return;
    state.started = true;
    movie.start();
    const create = movie.root.get("createEmptyMovieClip", movie.vm);
    const container = create instanceof AsFunction ? movie.vm.invoke(create, movie.root, ["healthContainer", HEALTH_CONTAINER_DEPTH]) : null;
    movie.call("REGISTER_HEALTH_ARMOUR", container);
    movie.call("SETUP_HEALTH_ARMOUR", MINIMAP_HEALTH_TYPE[options.type] ?? MINIMAP_HEALTH_TYPE.small);
    movie.call("MULTIPLAYER_IS_ACTIVE", options.multiplayer !== false, false);
    movie.call("SET_PLAYER_HEALTH", state.health, false, 100, false);
    movie.call("SET_PLAYER_ARMOUR", state.armour, false, 100);
  }

  return {
    gfx,
    movie,
    start,
    get health() {
      return state.health;
    },
    get armour() {
      return state.armour;
    },
    /** Здоровье 0…100; меньше прежнего и `damage` — игра показывает урон (`showDamage`). */
    setHealth(value, { damage = true } = {}) {
      const next = Math.max(0, Math.min(100, Math.round(value)));
      const lost = next < state.health;
      state.health = next;
      movie.call("SET_PLAYER_HEALTH", next, !lost, 100, lost && damage);
    },
    setArmour(value) {
      const next = Math.max(0, Math.min(100, Math.round(value)));
      const added = next > state.armour;
      state.armour = next;
      movie.call("SET_PLAYER_ARMOUR", next, added, 100);
    },
    /** Мигание полосы здоровья (игра включает его при малом HP и выключает сама). */
    flashHealth(on) {
      movie.call("FLASH_HEALTH_BAR", Boolean(on));
    },
    /** Вспышка урона по краю карты (`SET_HEALTH_DAMAGE_VISIBLE`). */
    damageFlash(on = true, fadeMs = 0) {
      movie.call("SET_HEALTH_DAMAGE_VISIBLE", Boolean(on), fadeMs);
    },
    tick: () => movie.tick(),
    call: (method, ...args) => movie.call(method, ...args),
    notes: () => [...movie.notes],
  };
}
