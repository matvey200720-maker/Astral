/*
 * Свои паки Astral и клиент RAGE MP (GTA 5 RP) в отчёте о падении.
 *
 * «Вне проверенного на RAGE MP» (решение ведущей 09.12.2026): паки, которые в GTA 5 RP в живой игре не проверялись. Запрета нет, но при падении RAGE MP поддержка должна сразу видеть,
 * что из такого стоит у человека. Список — по номерам работ библиотеки; пополняется, когда пак проверен (или найден виновным).
 *
 * «Известный вылет» (17.12.2026): «Деревья» и «Растительность» перешли из «не проверено» сюда. У игрока на общей папке «(Astral)» клиент RAGE MP падал на загрузке через 1–3 минуты, а после снятия этих
 * двух работ игра запустилась; тот же вылет и та же подпись были 09.12 на втором ПК владельца (бисекция сошлась на деревьях). Подпись: access violation в memmove (VCRUNTIME140), вызвал
 * `multiplayer.dll`, ранняя загрузка. Падение с такой подписью и с этими работами в игре отчёт называет их вместо «мод не определён» и советует «Убрать из игры» (`journal.js`).
 * «Применить» этих работ на папке RAGE MP теперь отказывает (`apps/desktop/src/rage-trees-veg-guard.js`); отчёт нужен тем, у кого они встали раньше.
 */

/** Семейство → подпись в отчёте. Номер работы или её название должны подойти под шаблон. */
export const UNVERIFIED_ON_RAGE_MP = Object.freeze([
  { match: /^local-legacy-servint-/i, label: "Интерьеры серверов" },
  { match: /^local-legacy-arena(mod)?-/i, label: "Арены" },
  { match: /airship/i, label: "Дирижабли" },
]);

/** Семейства с известным вылетом на RAGE MP (подпись — `isRageEarlyMemmoveCrash`). */
export const KNOWN_CRASH_ON_RAGE_MP = Object.freeze([
  { match: /^local-legacy-tree/i, label: "Деревья" },
  { match: /^local-legacy-vegetation/i, label: "Растительность" },
]);

/** Вылет ранней загрузки: процесс прожил не дольше этого (клиент пишет метку падения в миллисекундах от старта; падения были на 66-й, 130-й, 164-й секунде). */
export const KNOWN_CRASH_EARLY_SEC = 600;

function familiesOf(table, installed) {
  const found = new Map();
  for (const mod of Array.isArray(installed) ? installed : []) {
    const family = table.find(
      (entry) =>
        entry.match.test(String(mod?.modId || "")) ||
        entry.match.test(String(mod?.title || "")),
    );
    if (family) found.set(family.label, (found.get(family.label) || 0) + 1);
  }
  return [...found].map(([label, count]) => ({ label, count }));
}

const listOf = (families) =>
  families.map(({ label, count }) => `${label} (${count})`).join(", ");

/** `installed` — записи установки (`modId`, `title`). Возвращает `[{ label, count }]` по семействам, что стоят; пусто — ничего непроверенного. */
export const unverifiedOnRageMp = (installed) =>
  familiesOf(UNVERIFIED_ON_RAGE_MP, installed);

/** Строка для отчёта поддержки; `null`, если нечего перечислять. */
export function unverifiedOnRageMpLine(installed) {
  const list = unverifiedOnRageMp(installed);
  return list.length ? `вне проверенного на RAGE MP: ${listOf(list)}` : null;
}

/** Работы с известным вылетом на RAGE MP, что стоят: `[{ label, count }]`; пусто — таких нет. */
export const knownCrashOnRageMp = (installed) =>
  familiesOf(KNOWN_CRASH_ON_RAGE_MP, installed);

/** Строка для отчёта поддержки; `null`, если таких работ нет. */
export function knownCrashOnRageMpLine(installed) {
  const list = knownCrashOnRageMp(installed);
  return list.length ? `известный вылет на RAGE MP: ${listOf(list)}` : null;
}

/**
 * Падение с подписью «Деревьев» и «Растительности»: клиент RAGE MP поймал access violation (c0000005) в memmove из VCRUNTIME140, первым в цепочке стоит `multiplayer.dll`, и это ранняя загрузка —
 * процесс прожил не дольше `KNOWN_CRASH_EARLY_SEC` или игра в этот миг была в стартовом скрипте без сети (`crashcontext.log`). Смещение внутри `multiplayer.dll` не сверяется: оно меняется со сборкой клиента.
 * @param {{ reason?: { code?: string, params?: object }, uptimeSec?: number|null, crashContext?: { scripts?: string[], networkOpen?: boolean|null }|null }} [input]
 */
export function isRageEarlyMemmoveCrash({
  reason,
  uptimeSec = null,
  crashContext = null,
} = {}) {
  const params = reason?.params;
  if (reason?.code !== "client-exception" || !params) return false;
  if (!/^(?:0x)?c0000005$/i.test(String(params.exception || ""))) return false;
  if (!/^multiplayer\.dll$/i.test(String(params.module || ""))) return false;
  if (!/^vcruntime\d*\.dll$/i.test(String(params.fault || ""))) return false;
  const uptime = Number.isFinite(uptimeSec)
    ? uptimeSec
    : Number.isFinite(params.uptimeSec)
      ? params.uptimeSec
      : null;
  if (uptime !== null && uptime <= KNOWN_CRASH_EARLY_SEC) return true;
  const scripts = Array.isArray(crashContext?.scripts)
    ? crashContext.scripts
    : [];
  return scripts.includes("startup") && crashContext?.networkOpen !== true;
}
