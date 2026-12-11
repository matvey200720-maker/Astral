/*
 * Чужой bloodfx.dat в update.rpf игрока (09.12.2026): строки вне секций и чужие секции Astral не читает и не правит, а вкладка «Эффекты попадания» открывается — раньше она
 * падала целиком («Данные bloodfx.dat вне секции»). Окно один раз на файл говорит, сколько строк пропущено (`EffectsStudio.jsx`, `skippedBloodFxLines` из `@modovik/bloodfx`).
 * Русская строка → [uk, en, de, pl]; французский — `fr/zone-bloodfx-lenient-0912.js`. Число строк — в конце фразы: склонять слово «строк» не нужно.
 */
export const zoneBloodfxLenient0912 = {
  "В файле строк вне секций: {n}. Astral их не трогает, они остаются как есть.": [
    "У файлі рядків поза секціями: {n}. Astral їх не чіпає, вони залишаються як є.",
    "Lines outside sections in the file: {n}. Astral does not touch them, they stay as they are.",
    "Zeilen außerhalb der Abschnitte in der Datei: {n}. Astral lässt sie unberührt, sie bleiben unverändert.",
    "Wierszy poza sekcjami w pliku: {n}. Astral ich nie rusza, zostają bez zmian.",
  ],
};
