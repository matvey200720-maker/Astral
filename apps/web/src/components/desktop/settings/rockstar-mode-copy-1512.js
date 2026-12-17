/*
 * Режим Rockstar, правка 15.12.2026 (разбор: лаунчер Rockstar перекачивал update2.rpf при каждом запуске). Порядок языков
 * тот же, что в `rockstar-mode-copy.js`: ru, uk, en, de, pl, fr. Файл подмешивается в таблицу журнала одной строкой.
 *
 *   LOG_1512 — код журнала `write:kept-original`: в игре остался файл, что режим записал оригиналом, а основа движка другая.
 */

export const LOG_1512 = {
  "write:kept-original": [
    "{rel}: в игре остался файл Rockstar ({size} байт) — модов в этом архиве нет, другую основу Astral в игру не кладу",
    "{rel}: у грі залишився файл Rockstar ({size} байт) — модів у цьому архіві немає, іншу основу Astral у гру не кладу",
    "{rel}: the Rockstar file stays in the game ({size} bytes) — this archive has no mods, Astral does not put a different base in its place",
    "{rel}: die Rockstar-Datei bleibt im Spiel ({size} Bytes) — dieses Archiv hat keine Mods, Astral legt keine andere Basis an ihre Stelle",
    "{rel}: w grze zostaje plik Rockstar ({size} B) — w tym archiwum nie ma modów, Astral nie kładzie w jego miejsce innej bazy",
    "{rel}\u00a0: le fichier Rockstar reste dans le jeu ({size} octets) — cette archive n'a pas de mods, Astral ne met pas une autre base à sa place",
  ],
};
