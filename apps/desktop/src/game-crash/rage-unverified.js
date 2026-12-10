/*
 * «Вне проверенного на RAGE MP» (решение ведущей 09.12.2026): свои паки Astral, которые в GTA 5 RP (RAGE MP) в живой игре не проверялись. Запрета нет — причина падения 09.12 не доказана, — но
 * при падении RAGE MP поддержка должна сразу видеть, что из такого стоит у человека. Список — по номерам работ библиотеки; пополняется, когда пак проверен (или найден виновным).
 */

/** Семейство → подпись в отчёте. Номер работы или её название должны подойти под шаблон. */
export const UNVERIFIED_ON_RAGE_MP = Object.freeze([
  { match: /^local-legacy-servint-/i, label: "Интерьеры серверов" },
  { match: /^local-legacy-arena(mod)?-/i, label: "Арены" },
  { match: /^local-legacy-tree/i, label: "Деревья" },
  { match: /airship/i, label: "Дирижабли" },
]);

/** `installed` — записи установки (`modId`, `title`). Возвращает `[{ label, count }]` по семействам, что стоят; пусто — ничего непроверенного. */
export function unverifiedOnRageMp(installed) {
  const found = new Map();
  for (const mod of Array.isArray(installed) ? installed : []) {
    const family = UNVERIFIED_ON_RAGE_MP.find(
      (entry) =>
        entry.match.test(String(mod?.modId || "")) ||
        entry.match.test(String(mod?.title || "")),
    );
    if (family) found.set(family.label, (found.get(family.label) || 0) + 1);
  }
  return [...found].map(([label, count]) => ({ label, count }));
}

/** Строка для отчёта поддержки; `null`, если нечего перечислять. */
export function unverifiedOnRageMpLine(installed) {
  const list = unverifiedOnRageMp(installed);
  return list.length
    ? `вне проверенного на RAGE MP: ${list.map(({ label, count }) => `${label} (${count})`).join(", ")}`
    : null;
}
