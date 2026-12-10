/*
 * Каталог окну — разницей (catalog-0812). Каталог на 13 000 модов через IPC —
 * десятки мегабайт: главный процесс их сериализует, окно разбирает и
 * перерисовывает главную, и на первом запуске так было каждые 1,5 с.
 * Теперь окно получает весь каталог один раз, а дальше — только изменившиеся
 * моды (`@modovik/contracts/catalog-delta`) к тому каталогу, что ему уже
 * отдали (`base` — его `revision`). Не сошлась основа — окно спрашивает
 * каталог целиком (`apps/web/src/api.js`).
 *
 *   announce(catalog) — каталог событием: целиком или разницей; каталог тот
 *                       же — события нет;
 *   answer(catalog, known) — ответ на запрос окна: окно сказало, какой
 *                       каталог у него (`known` — его `revision`), и получает
 *                       разницу к нему или каталог целиком. `known` нет
 *                       (запрос ушёл раньше первого события) — разница к
 *                       последнему отданному: события идут окну по тому же
 *                       каналу раньше ответа. Не легла — окно спрашивает с `0`
 *                       и получает каталог целиком (номера начинаются с 1).
 *                       У окна уже этот каталог — пустая разница, а не весь
 *                       каталог ещё раз (perf-catalog-ui-0912);
 *   head(catalog, known, limit) / part(revision, from, limit) — тот же ответ
 *                       частями (perf-catalog-ui-0912). Целый каталог окно
 *                       разбирает одной задачей: копия IPC и копия моста в
 *                       мир страницы — ~620 мс замершего окна на 13 000 модах
 *                       при каждом запуске. Голова — ответ `answer` с первыми
 *                       `limit` модами и `part: { total }`; остальное окно
 *                       берёт по куску на кадр (`part`) с того же снимка.
 *                       Разница и маленький каталог идут, как у `answer`.
 */
import { catalogDelta } from "@modovik/contracts/catalog-delta";

/* Модов в части: ~0,05 мс разбора на мод в окне (стенд 09.12, 13 129 модов — 620 мс), часть — ~12 мс, меньше кадра 60 Гц. */
export const CATALOG_PART = 250;
const MAX_PART = 5000;

const sizeOf = (limit) =>
  Number.isSafeInteger(limit) && limit > 0
    ? Math.min(limit, MAX_PART)
    : CATALOG_PART;

export function createCatalogWindowFeed({ send }) {
  /* Последний каталог, отданный окну: событием или ответом. */
  let shown = null;
  /* Последний каталог, который окно берёт частями: части режутся с этого снимка, даже если следом пришёл новый. */
  let parted = null;

  function deltaFrom(base, catalog) {
    const delta = catalogDelta(base.catalog, catalog);
    if (!delta) return null;
    /* Разница не меньше каталога (закрытый каталог взамен открытого — снять все моды): каталог целиком короче и проще. */
    if (
      delta.changed &&
      delta.upserts.length + delta.removed.length >= catalog.mods.length
    )
      return null;
    return { ...delta, base: base.revision, revision: catalog.revision };
  }

  function answer(catalog, known) {
    if (!catalog || typeof catalog.revision !== "number") return catalog;
    /* Окно спрашивает каталог, который у него уже есть (второй запрос за сеанс — мастерская оружия, выбор вещи одежды): пустая разница. */
    if (
      shown &&
      known === shown.revision &&
      catalog.revision === shown.revision &&
      Array.isArray(catalog.mods)
    ) {
      const count = catalog.mods.length;
      return {
        delta: true,
        changed: false,
        count,
        upserts: [],
        removed: [],
        order: count ? [count] : [],
        fields: {},
        dropFields: [],
        base: known,
        revision: known,
      };
    }
    /* Первый запуск: окно спросило каталог до первых страниц и получило их событиями — в конце ему нужен только хвост, а не 13 000 модов ещё раз. */
    const base =
      shown &&
      (known === shown.revision || known === null) &&
      shown.revision < catalog.revision
        ? shown
        : null;
    const delta = base ? deltaFrom(base, catalog) : null;
    if (!shown || catalog.revision > shown.revision)
      shown = { revision: catalog.revision, catalog };
    return delta || catalog;
  }

  return {
    announce(catalog) {
      if (!catalog || typeof catalog.revision !== "number") {
        send(catalog);
        return;
      }
      /* Старый каталог пришёл позже нового (локальная добавка готовится в своём темпе): окно его всё равно не положило бы поверх. */
      if (shown && catalog.revision <= shown.revision) return;
      const delta = shown ? deltaFrom(shown, catalog) : null;
      if (delta && !delta.changed) return;
      shown = { revision: catalog.revision, catalog };
      send(delta || catalog);
    },
    answer,
    head(catalog, known, limit) {
      const payload = answer(catalog, known);
      const size = sizeOf(limit);
      if (
        !payload ||
        payload.delta === true ||
        typeof payload.revision !== "number" ||
        !Array.isArray(payload.mods) ||
        payload.mods.length <= size
      )
        return payload;
      parted = payload;
      return {
        ...payload,
        mods: payload.mods.slice(0, size),
        part: { total: payload.mods.length },
      };
    },
    part(revision, from, limit) {
      /* Снимка нет (окно спрашивает чужой номер) — пустая часть: окно возьмёт каталог одним ответом. */
      if (!parted || parted.revision !== revision)
        return { revision, mods: [], part: { from, total: 0 } };
      const total = parted.mods.length;
      return {
        revision,
        mods: parted.mods.slice(from, from + sizeOf(limit)),
        part: { from, total },
      };
    },
  };
}
