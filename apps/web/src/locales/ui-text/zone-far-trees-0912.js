/*
 * Дальние деревья и пальмы при нехватке места (09.12.2026): общий цвет деревьев на GTA 5 RP едет в update.rpf одним набором, и вместе с дальними листами (модели вдали со встроенными листами) он не всегда
 * влезает. Тогда ставится набор без них, дальние деревья остаются штатными, а в ряду установки стоит эта строка (`features/workshop/install-queue/tasks/rp-update-notes.js`, `farCardsNote`).
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-far-trees-0912.js`.
 * «Дальние деревья» — название единицы дальней листвы общего цвета (`tree-far`) в строке «На GTA 5 RP видно: …. Не видно: ….» (`rp-partial-words.js`).
 */
export const zoneFarTrees0912 = {
  "Дальние деревья": [
    "Далекі дерева",
    "Distant trees",
    "Entfernte Bäume",
    "Odległe drzewa",
  ],
  "Дальние деревья не перекрашены: мало места в архиве игры.": [
    "Далекі дерева не перефарбовані: мало місця в архіві гри.",
    "Distant trees are not recoloured: there is not enough room in the game archive.",
    "Entfernte Bäume sind nicht umgefärbt: Im Spielarchiv ist zu wenig Platz.",
    "Odległe drzewa nie zostały przemalowane: w archiwum gry jest za mało miejsca.",
  ],
};
