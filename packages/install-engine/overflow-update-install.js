import { applyOverflowPlacement } from "./overflow-placement.js";

/*
 * Переполнение update.rpf (16.12.2026, `overflow-placement.js`): перевод разобранного пакета каталога — часть его контейнеров
 * уезжает в `update2.rpf` или полосу-подпакет, остальное остаётся в `update.rpf`. Зовётся из `installPackageBatch` ПОСЛЕ проверки
 * подписи и формы манифеста (`checkPackage`) и после оружия, одежды и наложений, как они: подпись и строгая форма проверяются на
 * том манифесте, что подписан (цель `update/update.rpf`), а переписываются только `target` и путь записи уже принятого пакета.
 * Движок записи не отличает такой пакет от пакета, собранного мастерской для носителя (`roads-carrier-manifest-trust.js`).
 *
 * `route` — `{ moves, note?(строка) }` приложения (`moves` — ответ `planOverflow`, `overflow-route.js`); `null` — режим выключен,
 * пакеты не меняются (по умолчанию, как у всех людей сегодня). Раскладку считает приложение до проверки места, один раз на всю
 * установку: проверка места и этот перевод видят одни и те же файлы.
 *
 * Права пакета те же, что у пакета каталога: `astral-content-rpf-v1` и `direct-update-entries-v1` у него уже есть (иначе контейнеров
 * в `update.rpf` не было бы); добавлять нечего.
 */

/** `checked` — пакеты после `checkPackage`. Ответ: `{ checked, moved }`, `moved` — сколько файлов переписано. */
export function translateCheckedOverflow({ checked, route = null }) {
  if (!route || !Array.isArray(route.moves) || !route.moves.length)
    return { checked, moved: 0 };
  let total = 0;
  const out = checked.map((item) => {
    const { parsed } = item;
    const result = applyOverflowPlacement({
      files: parsed.files,
      modId: parsed.id,
      moves: route.moves,
    });
    if (!result.moved) return item;
    total += result.moved;
    const places = [
      ...new Set(
        route.moves
          .filter((move) => move.modId === parsed.id)
          .map((move) => move.carrier),
      ),
    ];
    route.note?.(
      `Переполнение update.rpf: пакет ${parsed.id} — ${result.moved} файлов уходят в ${places.join(", ")}, остальное остаётся в update.rpf.`,
    );
    return { ...item, parsed: { ...parsed, files: result.files } };
  });
  return { checked: out, moved: total };
}
