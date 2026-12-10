/*
 * Отказ «архив игры заполнен до предела» (06.12.2026, журнал игрока: одежда в update.rpf на 4,24 ГБ из 4 ГиБ формата): семейство
 * `archive-full` в `utils/installFailure.js` вместо английской фразы движка «The archive is too large for the RPF7 table of contents.».
 * Там же строка хода «Освобождаю место в архиве игры…» (дороги и растительность уезжают в полосы). Русская строка → [uk, en, de, pl]; французский — `fr/zone-archive-full-0612.js`.
 */

export const zoneArchiveFull0612 = {
  /* Ход установки, пока дороги и растительность уезжают из update.rpf в полосы (`dependent-words.js: ROOM_LABEL`). */
  "Освобождаю место в архиве игры…": [
    "Звільняю місце в архіві гри…",
    "Making room in the game archive…",
    "Schaffe Platz im Spielarchiv…",
    "Zwalniam miejsce w archiwum gry…",
  ],
  "Архив игры заполнен до предела": [
    "Архів гри заповнений до межі",
    "The game archive is full",
    "Das Spielarchiv ist voll",
    "Archiwum gry jest pełne",
  ],
  "Один архив GTA V вмещает не больше 4 ГБ, а моды Astral в нём (обычно это update.rpf: дороги, растительность, арены, ганпаки, одежда) уже заняли почти всё место. Удалите в «Загрузках» моды, которыми не пользуетесь, — начните с крупных — и нажмите «Повторить». В игру ничего не записано.":
    [
      "Один архів GTA V вміщує не більше 4 ГБ, а моди Astral у ньому (зазвичай це update.rpf: дороги, рослинність, арени, ганпаки, одяг) уже зайняли майже все місце. Видаліть у «Завантаженнях» моди, якими не користуєтеся, — почніть із великих — і натисніть «Повторити». У гру нічого не записано.",
      "One GTA V archive holds no more than 4 GB, and the Astral mods in it (usually update.rpf: roads, vegetation, arenas, gun packs, clothing) have already taken almost all of it. In Downloads, remove the mods you don’t use — start with the big ones — and press “Retry”. Nothing was written to the game.",
      "Ein GTA-V-Archiv fasst höchstens 4 GB, und die Astral-Mods darin (meist update.rpf: Straßen, Vegetation, Arenen, Gunpacks, Kleidung) belegen schon fast alles. Entferne unter „Downloads“ die Mods, die du nicht nutzt — zuerst die großen — und drücke „Wiederholen“. Ins Spiel wurde nichts geschrieben.",
      "Jedno archiwum GTA V mieści najwyżej 4 GB, a mody Astral w nim (zwykle update.rpf: drogi, roślinność, areny, gunpacki, ubrania) zajęły już prawie całe miejsce. Usuń w „Pobranych” mody, których nie używasz — zacznij od dużych — i naciśnij „Ponów”. Nic nie zostało zapisane w grze.",
    ],
};
