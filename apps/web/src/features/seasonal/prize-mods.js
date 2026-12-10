import { getCloudDownloadGrant } from "../../api.js";
import { recordDesktopCatalogDownload } from "../telemetry/index.js";

// Моды приза календаря (необязательный `prize.mods`: упорядоченный список `{ id, title, cover }`, главный процесс уже сверил его
// форму, `advent-client.js`). Пак в каталоге скрыт и карточки у него нет, поэтому имя и картинку «Загрузкам» даёт сам приз.

/** Слово из `title`: строка одна на все языки, объект — шесть языков (нет нужного — русский). */
export const prizeText = (title, language) =>
  typeof title === "string" ? title : title?.[language] || title?.ru || "";

// Основной вариант — первый мод списка: у наших зимних ганпаков сервер кладёт первым «Без глушителя» (контракт winter-site
// 20.11.2026: mods[0] — основной, mods[1] — «С глушителем»; обычный вид ствола, вариант с глушителем игрок ставит из каталога).
// Его ставит кнопка «Поставить в игру»; у чужого ганпака мод один.
export const primaryMod = (mods) => mods[0];

/** Моды приза в порядке сервера; приз без списка — пустой массив (приз-заглушка). */
export const prizeMods = (prize) =>
  Array.isArray(prize?.mods) ? prize.mods : [];

/**
 * Ганпаки дня по порядку показа (договор 25.11.2026, главный процесс уже сверил форму): у группы своё название и 1–2 мода. Групп
 * нет — один блок со всеми модами дня и названием приза, как раньше. Приз без модов — пусто.
 */
export function prizeGroups(prize) {
  const mods = prizeMods(prize);
  if (!mods.length) return [];
  const byId = new Map(mods.map((mod) => [mod.id, mod]));
  const groups = (Array.isArray(prize?.groups) ? prize.groups : [])
    .map((group) => ({
      title: group.title,
      mods: group.mods.map((id) => byId.get(id)).filter(Boolean),
    }))
    .filter((group) => group.mods.length);
  return groups.length ? groups : [{ title: prize.title, mods }];
}

/**
 * Почему не дали поставить: `unpublished` (пак ещё не опубликован), `offline` (нет связи с облаком), `denied` (право на
 * скачивание не выдано). Главный процесс отдаёт окну только текст отказа, поэтому разбор идёт по словам.
 */
export function grantFailureKind(error) {
  const text = String(error?.message || error || "");
  if (/CATALOG_CLOSED|недоступен для установки|not[ _-]?found|404/i.test(text))
    return "unpublished";
  if (
    /unreachable|Нет связи с облаком|network|fetch failed|ECONN|ETIMEDOUT|ENOTFOUND|offline/i.test(
      text,
    )
  )
    return "offline";
  return "denied";
}

/**
 * Поставить мод приза так же, как мод каталога: сам мод каталога, а пока каталог окна его ещё не получил — право на
 * скачивание → очередь «Загрузок» оболочки (`install` — её `installOnce`). Гранта нет — отказ словами, в очередь ничего не уходит. Строка очереди берёт имя и картинку из приза;
 * у мода без обложки картинка — обложка соседнего мода приза (`coverFallback`), как у части сборки без своей.
 */
export async function installPrizeMod(
  mod,
  { prize, install, language, peers = null, label = "", catalogMod = null },
) {
  if (typeof install !== "function") return { ok: false, reason: "denied" };
  // Мод уже в каталоге игрока — ставится ровно тем путём, что кнопка карточки: оболочка сама берёт право на скачивание и
  // применяет свои правила (набор ганпака, проверка уже установленного, выбор цели у одежды).
  if (catalogMod) {
    await install(catalogMod);
    return { ok: true };
  }
  let grant;
  try {
    grant = await getCloudDownloadGrant(mod.id);
  } catch (error) {
    return {
      ok: false,
      reason:
        typeof navigator !== "undefined" && navigator.onLine === false
          ? "offline"
          : grantFailureKind(error),
    };
  }
  recordDesktopCatalogDownload(mod.id);
  // без своей обложки — картинка соседа по ганпаку (без групп — по призу)
  const fallback =
    (peers || prizeMods(prize)).find((item) => item.cover)?.cover || "";
  await install({
    id: mod.id,
    name: label || prizeText(mod.title, language),
    cover: mod.cover || undefined,
    ...(!mod.cover && fallback ? { coverFallback: fallback } : {}),
    packageStatus: "ready",
    manifest: grant.manifest,
    packageBaseUrl: grant.packageBaseUrl,
    sizeBytes: grant.bytes,
    artifactSha256: grant.sha256,
    signingKeyId: grant.signingKeyId,
  });
  return { ok: true };
}
