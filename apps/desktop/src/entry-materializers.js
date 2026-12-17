/*
 * Сборщики записей update.rpf, которые установщик складывает из слоёв.
 *
 * Трассер, текстура ядра эффектов, звуковой банк, кровь и метаданные звука
 * не лежат в пакете готовым файлом: запись собирается у игрока из его
 * собственного файла и всех установленных слоёв. Пересобирает архив не
 * только установка мода — ещё подготовка оружейного и одежного DLC и папки
 * Astral, большая карта, залазы, арена, радуга, — и каждому такому месту
 * нужен полный набор сборщиков: без одного из них пересборка споткнётся о
 * чужой слой, которого этот шаг даже не касался.
 *
 * Поэтому набор регистрируется в движке установки как набор по умолчанию —
 * при первом импорте этого файла, который главный процесс делает при
 * запуске. Вызов, передающий свой сборщик, по-прежнему главнее.
 */
import { setDefaultEntryMaterializers } from "@modovik/install-engine";
/* Там же регистрируются чтение и пересборка основы update.rpf: перебазирование
   держит её без записей Astral, и сборщикам ниже нужен файл игры, а не наш. */
import "./direct-base-tools.js";
/*
 * Сборщики — переходники: настоящий модуль грузится на первом вызове (30.10.2026). Каждый тянет за собой редакторы (трассер — сборку эффектов и их правила на
 * ~600 КБ исходников), а старт главного процесса держит все модули в памяти до конца, хотя собираются записи только при установке и снятии мода. Переходник
 * ведёт себя как сам сборщик: все они асинхронные, аргументы и результат — те же. Модуль грузится один раз (кэш `import()`), следующие вызовы идут без задержки.
 */
/* С переходником едут `withoutLayers` (очистка основы) и `overrides` (установка). */
const lazy = (load, name) => {
  const run = async (...args) => (await load())[name](...args);
  for (const key of ["withoutLayers", "overrides"]) run[key] = async (...args) => (await load())[name][key]?.(...args);
  return run;
};

export const ENTRY_MATERIALIZERS = Object.freeze({
  tracerMaterializer: lazy(() => import("./tracer-composer.js"), "materializeTracerEntry"),
  ptfxTextureMaterializer: lazy(() => import("./ptfx-texture-composer.js"), "materializePtfxTextureEntry"),
  awcMaterializer: async (...args) => (await import("./audio-composer.js")).materializeAwcEntry(...args),
  bloodRoutingMaterializer: lazy(() => import("./bloodfx-composer.js"), "materializeBloodRoutingEntry"),
  audioRelMaterializer: async (...args) => (await import("./audio-rel-composer.js")).materializeAudioRelEntry(...args),
  weaponsMetaMaterializer: async (...args) => (await import("./weapons-meta-composer.js")).materializeWeaponsMetaEntry(...args),
  timecycleMaterializer: async (...args) => (await import("./timecycle-composer.js")).materializeTimecycleEntry(...args),
  audioChunkMaterializer: async (...args) => (await import("./audio-chunk-composer.js")).materializeAudioChunkEntry(...args),
  clipRowsMaterializer: lazy(() => import("./ptfx-clip-rows.js"), "materializeClipRowsEntry"),
  packContentMaterializer: async (...args) => (await import("./clothing-pack-place.js")).readPackContentXml(...args),
  /* Слой слотов звука в audioconfig.dat4.rel под банки паков (`audio-slots.js`, 20.11.2026). */
  audioSlotSettler: async (...args) => (await import("./audio-slots.js")).settleAudioSlots(...args),
  /* Сторож моделей-пустышек на пути каталога и редуксов (`model-safety-guard.js`, 21.11.2026). */
  modelSafetyGuard: async (...args) => (await import("./model-safety-guard.js")).guardModelEntry(...args),
  /* Цифры HP и брони мини-карты автора — шрифтом с цифрами (`minimap-digit-font-guard.js`, 13.12.2026). */
  minimapDigitFontGuard: async (...args) => (await import("./minimap-digit-font-guard.js")).guardMinimapDigitFonts(...args),
  /* Мод каталога под облегчённую игру — ужатыми текстурами тем же шагом (`slim-install-cut.js`, 16.12.2026). */
  slimTextureCut: async (...args) => (await import("./closed-part/part-05.js")).slimTextureCut(...args),
});

setDefaultEntryMaterializers(ENTRY_MATERIALIZERS);
