/*
 * «Убрать товар» (слово владельца 15.12.2026): в редакторе «Интерьеры» товар с полок пропадает в кадре, а пункт «Магазины» в
 * «Оптимизации» каталога включается тем же нажатием — это один список слоёв (`shelf-*`), второго нет.
 *
 * Состояние оптимизации не читается и не показывается: включение идемпотентно (`toggleOptimizationParts` ставит только то, что
 * ещё не стоит и не ждёт в очереди). Выключение в редакторе оптимизацию не трогает: тот же пункт мог включить человек сам, ради
 * скорости — снимается он в каталоге.
 *
 * Модули оптимизации подгружаются по `import()` в момент нажатия: кадру и редактору они не нужны.
 */
import {
  shopGoodsGroupsOf,
  shopGroupItems,
} from "@modovik/climb-contract/recolor/shops";

/** Id группы «Магазины» в списке «Удаления объектов» каталога. */
export const SHELF_OPTIMIZATION_GROUP = "shops";

/** Вещей-товара у помещения: бутылки, журналы, сигареты, коробки и одежда на вешалках. */
export const goodsCountOf = (interiorId) =>
  shopGoodsGroupsOf(interiorId).reduce(
    (sum, group) => sum + shopGroupItems(interiorId, group).length,
    0,
  );

/**
 * Включить в «Оптимизации» пункт «Магазины» — все слои `shelf-*` разом. Моста в окне нет (браузер, песочница) — ничего не ставится.
 *
 * @param {{ language?: string, label: string, onNotice?: (text: string, kind: string) => void }} input `label` — как называть пункт
 *   в уведомлении (уже на языке окна).
 * @returns {Promise<{ queued: boolean }>}
 */
export async function queueShelfOptimization({
  language = "ru",
  label,
  onNotice,
}) {
  const [api, sync, storage, objects, cards, optimizer, copyModule, failure] =
    await Promise.all([
      import("../../../api.js"),
      import("../../../components/desktop/workshop/optimizer/optimizer-sync.js"),
      import("../../../components/desktop/workshop/optimizer/optimizer-storage.js"),
      import("../../catalog/optimization/objects-groups.js"),
      import("@modovik/optimizer/cards.js"),
      import("@modovik/optimizer"),
      import("../../../components/desktop/workshop/optimizer/optimizer-copy.js"),
      import("../../../utils/installFailure.js"),
    ]);
  if (!api.hasDesktopBridge() || !api.optimizationLayersSupported())
    return { queued: false };
  const locale = ["ru", "uk", "en", "de", "pl", "fr"].includes(language)
    ? language
    : "ru";
  const copy = copyModule.optimizerCopyFor(locale);
  const parts =
    objects.OBJECT_GROUPS.find((entry) => entry.id === SHELF_OPTIMIZATION_GROUP)
      ?.parts || [];
  const applied = storage.readAppliedOptimizer();
  /* Часть списка ставится работой своей карточки: одно нажатие на карточку. */
  const byCard = new Map();
  for (const part of parts) {
    const card = cards.optimizationCardOf(part.id);
    if (card) byCard.set(card, [...(byCard.get(card) || []), part]);
  }
  /* «Игра запущена» — словами раздела (как у списка в каталоге): переключить снова. */
  const running = failure.failureWords({ kind: "game-running" }, "ru").reason;
  const reasonOf = (message) =>
    String(message || "").startsWith(running)
      ? copy.gameRunning
      : String(message || "");
  let queued = false;
  for (const [card, own] of byCard) {
    const { changed, done } = sync.toggleOptimizationParts({
      card,
      on: true,
      parts: own,
      applied,
      title: optimizer.localizedText(card.title, locale),
      editor: copy.editor,
      locale,
    });
    if (changed.length) queued = true;
    void done?.then((result) => {
      if (result.cancelled) return;
      onNotice?.(
        result.ok
          ? copy.doneOn.replaceAll("{title}", label)
          : copy.failed
              .replaceAll("{title}", label)
              .replaceAll("{reason}", reasonOf(result.message)),
        result.ok ? "success" : "error",
      );
    });
  }
  return { queued };
}
