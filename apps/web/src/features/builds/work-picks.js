import { useRememberedState } from "../../section-memory.js";

/*
 * Отметки у работ мастерской в «Новой сборке» (слово владельца 17.12.2026: «нельзя галочку убрать… чтобы можно было галочки убирать из работы
 * мастерской, если ты не хочешь, чтобы они ставились»). Раньше у строки работы стояла нарисованная галочка без действия: работа шла в сборку
 * всегда. Теперь отметки те же, что у модов (`use-new-build-picks.js`, `use-code-picks.js`): хранится то, что СНЯТО, новая работа отмечена сама,
 * «Выбрать все / Снять все» трогают и работы.
 *
 * Снятая работа не входит никуда: ни в код и состав сборки, ни в её обложку, ни в цифры «что войдёт». Работа определяется «дорожкой» —
 * видом, а у видов «по стволу» ещё и стволом/вещью (`work-lanes.js`): так снимается и работа, что стоит в игре, и её же сохранённая копия из «Моих работ».
 */

/** Ключи самих работ карточки: карточка из нескольких слитых (`mergeWorkCards`) снимается и ставится целиком. */
export const itemsOfCard = (card) =>
  card?.parts?.length ? card.parts : card ? [card] : [];

/** Ключ отметки у записи: у стоящей работы — её ключ, у работы из кода — код записи. */
export const pickKeyOf = (work) => String(work?.code || work?.key || "");

const NONE = Object.freeze(new Set());

/**
 * Отметки у карточек работ, что стоят в игре. `cards` — карточки окна (`installedWorkCards`).
 * `{ enabledKeys, selection, skippedKeys, reset }`: `selection` — тот же вид, что у модов (`{ enabledKeys, onToggle, onSetAll }`),
 * `skippedKeys` — ключи стоящих работ, что в сборку не идут.
 */
export function useNewWorkPicks(cards) {
  const [unticked, setUnticked] = useRememberedState(
    "builds:new-works-unticked",
    () => new Set(),
  );
  const keys = cards.map(pickKeyOf);
  const enabledKeys = new Set(keys.filter((key) => !unticked.has(key)));
  const toggle = (key) =>
    setUnticked((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const setAll = (on) => setUnticked(new Set(on ? [] : keys));
  const skippedKeys = new Set(
    cards
      .filter((card) => !enabledKeys.has(pickKeyOf(card)))
      .flatMap((card) => itemsOfCard(card).map((item) => item.key)),
  );
  return {
    enabledKeys,
    selection: { enabledKeys, onToggle: toggle, onSetAll: setAll },
    skippedKeys: skippedKeys.size ? skippedKeys : NONE,
    reset: () => setUnticked(new Set()),
  };
}
