/*
 * «Снаружи»: листы, что берут не только это здание (`exterior.sharedSheets` реестра: лист → `"city"` или имена соседних моделей). Такой лист в кадре и в
 * списке есть, но не красится: установка переписывает файл, где он лежит, и перекрасила бы все здания, что его берут. Установка проверяет это сама
 * (`apps/desktop/src/server-interiors/exterior.js`). У любого «Снаружи» не красится и всё, чего нет на частях здания: окружение в круге установка не
 * кладёт (`planExterior`: лист не части — «не часть здания»). Запись реестра с `guardAround` и малым кругом — лишь образец такого здания.
 * Строки — ключи словаря.
 */
export const SHARED_CITY_NOTE =
  "Этот лист общий с городом: правка перекрасила бы его по всей карте.";
export const SHARED_NEAR_NOTE =
  "Этот лист общий с соседними зданиями: правка перекрасила бы и их.";
export const SHARED_CAPTION = "Общий — не красится";
export const SHARED_ITEM_NOTE =
  "Часть листов этой вещи общие с городом или соседними зданиями: они не красятся.";

export const SHARED_AROUND_NOTE =
  "Это лист окружения, а не здания: установка его не красит.";
export const SHARED_AROUND_CAPTION = "Окружение — не красится";

/**
 * Листы самого здания в кадре «Снаружи»: те, что носят его части (с номером). Остальное в круге — окружение. Пропсы сервера (`exterior.serverProps`: столбики,
 * банкоматы, кусты у казино) в кадре тоже вещи с номером, но частями здания для установки не считаются (`planExterior` берёт модели корпуса, пропсов в его
 * частях нет), поэтому их листы здания не принадлежат: `serverProps` — множество имён таких моделей (строчные), лист, что носит ещё и часть корпуса, остаётся.
 * Кадра ещё нет (нет сеток) — `null`: не запирается ничего. Кадр есть, а частей здания в нём нет (место не назвало здание) — пустое множество: всё в круге —
 * окружение (баг владельца 05.12.2026: у больницы GTA 5 RP частей не было, замок не ставился, и «Покраска» красила полгорода).
 */
export function buildingSheetsOf(asset, serverProps = null) {
  if (!asset?.meshes?.length) return null;
  const names = new Set();
  const skip = serverProps?.size ? serverProps : null;
  for (const mesh of asset?.meshes || []) {
    if (!Number.isInteger(mesh?.entity)) continue;
    if (skip) {
      const part = asset.parts?.[mesh.part];
      if (skip.has(String(part?.model || part?.name || "").toLowerCase())) continue;
    }
    const name = String(
      asset.materials?.[mesh.material]?.name || "",
    ).toLowerCase();
    if (name) names.add(name);
  }
  return names;
}

/**
 * Замок листа: `{ note, caption }` или `null`, если лист свой (или здание без списка). `building` — листы частей здания (`buildingSheetsOf`); пока
 * кадр не пришёл (`null`), по нему не запирается; пустое множество — частей здания в кадре нет, запирается всё.
 */
export function sharedSheetLock(shared, name, building = null) {
  if (!shared) return null;
  const key = String(name || "").toLowerCase();
  const owners = Object.hasOwn(shared, key) ? shared[key] : null;
  if (!owners)
    return building && !building.has(key)
      ? { note: SHARED_AROUND_NOTE, caption: SHARED_AROUND_CAPTION }
      : null;
  return {
    note: owners === "city" ? SHARED_CITY_NOTE : SHARED_NEAR_NOTE,
    caption: SHARED_CAPTION,
  };
}
