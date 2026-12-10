/*
 * Скрытая установка ствола с донором (09.12.2026): «Применить» на экране «Ганпак» брала донора в «Мои паки» только в редакторе, а безэкранный путь отдавал текст подсказки кнопки как «причину отказа».
 * Теперь донор берётся и там; отказы — настоящая причина, коротко: в паке нет модели ствола и у модели свои текстуры.
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-gun-donor-apply-0912.js`.
 */

export const zoneGunDonorApply0912 = {
  "в паке не нашлось модели этого ствола": [
    "у паку не знайшлося моделі цього ствола",
    "the pack has no model for this weapon",
    "im Paket gibt es kein Modell für diese Waffe",
    "w paczce nie ma modelu tej broni",
  ],
  "у этой модели свои текстуры — покраска в игру не встаёт": [
    "у цієї моделі свої текстури — фарбування у гру не ставиться",
    "this model has its own textures — the paint does not go into the game",
    "dieses Modell hat eigene Texturen – die Lackierung wird nicht ins Spiel übernommen",
    "ten model ma własne tekstury — malowanie nie trafia do gry",
  ],
};
