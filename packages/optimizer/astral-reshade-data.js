/*
 * Данные «Astral ReShade» (15.12.2026, только альфа) для установщика и вкладки. Вынесены из `reshade.js` (16.12.2026,
 * круг C11): тот входит в граф канала прежней вкладки (`reshade-ipc.js`, потолок в `tests/lazy-channel-graphs.test.js`),
 * а эти данные нужны только там, где есть Astral ReShade.
 */
import {
  NEUTRAL_LOOK,
  RESHADE_PRESETS,
  UNIFORM_ORDER,
  reshadePresetLook,
  reshadePresetTechniques,
  techniqueFile,
} from "./reshade.js";

/*
 * Дополнение с панелью в игре, файл его правил и два шрифта панели — рядом с ReShade (все `*.addon64` из папки ReShade он грузит сам,
 * строка в `[ADDON]` не нужна). Файлы едут в поставке Astral (`resources/astral-reshade`), а не в пакете DLSS 5.
 */
export const RESHADE_ASTRAL_FILES = Object.freeze({
  addon: "astral.addon64",
  /* Правила дополнения: какие вызовы игры — прицел, интерфейс, небо. Дополнение читает его при запуске. */
  rules: "astral-rules.json",
  fontRegular: "AstralInter-Regular.ttf",
  fontSemiBold: "AstralInter-SemiBold.ttf",
});
export const RESHADE_ASTRAL_FILE_NAMES = Object.freeze(
  Object.values(RESHADE_ASTRAL_FILES),
);
/* Данные карточных пресетов для дополнения: не из поставки, а из кода приложения в момент установки (`astralPresetsJson`). */
export const RESHADE_ASTRAL_PRESETS_FILE = "astral-presets.json";
/* Указатель текстур игры человека — строится при установке (`astral-live-index.js`). */
export const RESHADE_ASTRAL_LIVE_INDEX_FILE = "astral-live-index.json";

/* Шрифты панели в `ReShade.ini`: раздел [STYLE] (с пустой строкой после) встаёт в `reshadeIni(…, { style })` у мест с Astral. */
export const ASTRAL_STYLE_LINES = Object.freeze([
  "[STYLE]",
  `Font=${RESHADE_ASTRAL_FILES.fontRegular}`,
  `LatinFont=${RESHADE_ASTRAL_FILES.fontRegular}`,
  `EditorFont=${RESHADE_ASTRAL_FILES.fontSemiBold}`,
  "FontSize=15",
  "EditorFontSize=15",
  "",
]);

/*
 * Данные карточных пресетов «Картинки» для дополнения Astral ReShade (15.12.2026): ни пресеты, ни числа в дополнении не
 * зашиты — оно читает этот файл рядом с собой. Собирается из тех же данных, что и `reshadePresetIni`
 * (`RESHADE_PRESETS`, `reshadePresetTechniques`, `reshadePresetLook`, `techniqueFile`), чтобы не разъезжаться с кодом.
 * `neutral` — числа Astral.fx без пресета, `presets` — только карточки «Картинки»; стили мира сюда не входят, ими
 * по-прежнему управляет ini. Дополнение управляет лишь техниками Astral.fx и их числами.
 */
export function astralPresetsData() {
  const uniforms = (look) => ({
    "Astral.fx": Object.fromEntries(
      UNIFORM_ORDER.map((name) => [name, look[name]]),
    ),
  });
  return {
    schema: 1,
    neutral: uniforms(NEUTRAL_LOOK),
    presets: RESHADE_PRESETS.map((item) => ({
      id: item.id,
      techniques: reshadePresetTechniques(item.id).map(
        (technique) => `${technique}@${techniqueFile(technique)}`,
      ),
      uniforms: uniforms(reshadePresetLook(item.id)),
    })),
  };
}

/** Текст `astral-presets.json`: UTF-8 без BOM, отступ в два пробела, перевод строки в конце. */
export const astralPresetsJson = () =>
  `${JSON.stringify(astralPresetsData(), null, 2)}\n`;
