/*
 * Строка про нагрузку у «Вылета» и «Вспышки» (замечание ведущей 27.11.2026):
 * сколько частиц в воздухе у самого нагруженного ствола — вспышка и вылет
 * вместе, против одного потолка — и что сделает установка: ужмёт вылет, потом
 * число частиц вспышки, а пару «форма + ствол», что не помещается и в
 * минимуме, пропустит. Числа считает `muzzleLoads` (`burst-model.js`) тем же
 * расчётом, что и установка, но по таблице окна: темп ствола окно берёт из
 * таблицы студии (`WEAPON_SOUND_MAP.rpm`), штатную вспышку — из
 * `STUDIO_MUZZLE_STOCK`, а установка — из `<TimeBetweenShots>` и ядра игрока.
 * Поэтому окно может обещать «без ужатия», а установка ужмёт: об этом строка
 * под числом.
 */

import { findStudioTracerWeapon } from "@modovik/tracer-contract";
import { tr, useTr } from "../../../../locales/ui.js";

const comma = (value) => String(value).replace(".", ",");
const weaponName = (weapon) => {
  const found = findStudioTracerWeapon(weapon);
  return found ? tr(found.label) : weapon;
};

/**
 * @param {object} props
 * @param {ReturnType<import("./burst-model.js").muzzleLoads>} props.loads
 */
export default function LoadNote({ loads }) {
  useTr();
  const { worst, refused, unknown } = loads;
  const { load, settled } = worst;
  const both = load.flash > 0 && load.burst > 0;
  return (
    <>
      <p className="fx-hint" data-testid="burst-load">
        {tr("В воздухе около {alive} частиц при {rate} выстр./с")
          .replace("{alive}", String(load.alive))
          .replace("{rate}", comma(worst.rate))}
        {both
          ? ` · ${tr("вспышка {flash} + вылет {burst}")
              .replace("{flash}", String(load.flash))
              .replace("{burst}", String(load.burst))}`
          : ""}
        {!settled.floor && settled.alive !== load.alive
          ? ` · ${tr("станет около {after}").replace("{after}", String(settled.alive))}`
          : ""}
        {worst.known
          ? ""
          : ` · ${tr("темп ствола установка прочитает из игры")}`}
      </p>
      <p className="fx-hint" data-testid="load-estimate">
        {tr(
          "Число — оценка по таблице окна; итог установка считает по файлам вашей игры.",
        )}
      </p>
      {settled.burst?.clamped && (
        <p className="fx-hint" role="note" data-testid="burst-clamped">
          {tr(
            "Слишком много для такого темпа: установка ужмёт до {count} шт. за выстрел и {life} с жизни — больше {cap} частиц игре не нужно.",
          )
            .replace("{count}", String(settled.burst.count))
            .replace("{life}", comma(settled.burst.life))
            .replace("{cap}", String(settled.cap))}
        </p>
      )}
      {settled.flashClamped && (
        <p className="fx-hint" role="note" data-testid="flash-clamped">
          {tr(
            "Слишком много для такого темпа: установка ужмёт число частиц вспышки до ×{count} — больше {cap} частиц игре не нужно.",
          )
            .replace("{count}", comma(settled.flashCount))
            .replace("{cap}", String(settled.cap))}
        </p>
      )}
      {refused.length > 0 && (
        <p className="fx-hint is-warning" role="note" data-testid="burst-heavy">
          {tr(
            "Эта пара «форма + ствол» тяжела даже в минимуме: установка её пропустит, у ствола останется штатная вспышка. Стволы: {weapons}. Выберите форму полегче или другой ствол.",
          ).replace(
            "{weapons}",
            refused.map((item) => weaponName(item.weapon)).join(", "),
          )}
        </p>
      )}
      {unknown.length > 0 && (
        <p className="fx-hint" role="note" data-testid="flash-unknown">
          {tr(
            "Сколько частиц даёт эта форма вспышки, посчитать нечем: в нагрузку она не вошла.",
          )}
        </p>
      )}
    </>
  );
}
