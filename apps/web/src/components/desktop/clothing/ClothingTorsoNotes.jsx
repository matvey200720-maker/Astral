import { reachClass } from "@modovik/clothing/torso-fit";
import { tr, useTr } from "../../../locales/ui.js";

/*
 * Руки под вещью (09.12.2026, владелец: «в игре у вещи пропадают предплечья»). Игра ставит под каждый верх свой торс: у длинного рукава он без рук. Заменёнка меняет только файл
 * верха, так что короткий рукав на месте длинного оставляет руку голой — видно сквозь тело. Окно прячет такие места (`state.torso.cut`), а здесь говорит, что и почему: до установки,
 * а не после захода в игру. У мест без магазинной меты торс неизвестен — об этом тоже сказано прямо.
 */
const SLEEVE_WORDS = Object.freeze({
  none: "без рукавов",
  short: "короткий рукав",
  long: "длинный рукав",
});

export default function ClothingTorsoNotes({
  state,
  className = "clothing-item-note",
}) {
  useTr();
  const torso = state?.torso;
  if (!torso) return null;
  const words = SLEEVE_WORDS[reachClass(torso.reach)];
  return (
    <>
      {words && (
        <p className={className} role="note">
          {tr(
            "Крой этой вещи: {model}. Ставь её на вещь с таким же рукавом — иначе в игре пропадут предплечья.",
          ).replace("{model}", tr(words))}
        </p>
      )}
      {torso.cut > 0 && words && (
        <p className={className} role="note">
          {tr(
            "Из них {count} — из-за рук: у твоей вещи {model}, а игра ставит под них торс с закрытыми руками — предплечья пропадут.",
          )
            .replace("{count}", torso.cut)
            .replace("{model}", tr(words))}
        </p>
      )}
      {torso.guessed > 0 && words && (
        <p className={className} role="note">
          {tr(
            "У {count} из них торс не прочитан, а оценён по рукаву самой вещи игры: у вещей базовой игры магазинной меты нет.",
          ).replace("{count}", torso.guessed)}
        </p>
      )}
      {state.torsoUnsure > 0 && words && reachClass(torso.reach) !== "long" && (
        <p className={className} role="note">
          {tr(
            "Выбрано место с неизвестным торсом: у твоей вещи {model}, и предплечья на нём могут пропасть. Посмотри в игре или выбери место с известным торсом.",
          ).replace("{model}", tr(words))}
        </p>
      )}
      {torso.unknown > 0 && (
        <p className={className} role="note">
          {tr(
            "Не проверено вещей: {count}. Торс игры под ними неизвестен, и твоя вещь на них может остаться без предплечий — посмотри в игре.",
          ).replace("{count}", torso.unknown)}
        </p>
      )}
    </>
  );
}
