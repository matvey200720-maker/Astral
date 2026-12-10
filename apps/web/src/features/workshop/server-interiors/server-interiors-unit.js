/*
 * Какой интерьер каталога проектов стоит за записью реестра «Интерьеры серверов».
 * Каталог (`scan.js`) называет интерьер номером `p<hex>` (наименьший хеш MLO), его папка — `dir`. Запись реестра хранит этот номер
 * (`interiorId`); если его нет или он не нашёлся — берётся интерьер, чья папка называет пак записи.
 */

const norm = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

export function unitOfInterior(units, interior) {
  if (!interior || !Array.isArray(units)) return null;
  if (interior.interiorId) {
    const byId = units.find((unit) => unit.id === interior.interiorId);
    if (byId) return byId;
  }
  const pack = norm(interior.pack);
  if (!pack) return null;
  return units.find((unit) => norm(unit.dir).includes(pack)) || null;
}
