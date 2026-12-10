/*
 * Одна операция на запись архива (журнал игрока 05.12.2026, релиз 1.0.19).
 *
 * Скин бронежилета трижды подряд не встал: «RPF staged validation failed: x64/data/cdimages/scaleform_generic.rpf/hud_reticle.gfx».
 * Помощник RPF (`ValidateArchive`) так отказывает, когда после сборки записи нет, хотя её писали, или она есть, хотя её удаляли. Ровно
 * это даёт запрос, где одна и та же запись идёт дважды — запись и удаление (опыт K105 движка) — или два одинаковых пути, отличающихся
 * регистром или косой чертой: помощник сводит их в одну запись архива без регистра, а проверяет каждую операцию отдельно.
 *
 * Здесь такие операции сводятся до сборки: путь сравнивается так, как его находит помощник (без регистра, `\` = `/`). Из нескольких
 * остаётся последняя пишущая (живой слой: запись в игре нужна), удаление — только если пишущих нет. Порядок остальных операций прежний.
 * Сведённое отдаётся списком: вызывающий пишет его в след установки.
 *
 * Отказ проверки помощника, если он всё же пришёл, несёт в стеке (его пишет журнал приложения, окно — нет) операции по этой записи:
 * по ним видно, слой какой работы удалял, а какой писал, и не лежат ли в основе две записи с одним именем (опыт K106).
 */

/** Путь записи, как его находит помощник RPF: без регистра, `\` = `/`, без повторных и крайних косых. */
export function composeEntryKey(entry) {
  return String(entry || "")
    .replace(/\\/g, "/")
    .replace(/\/{2,}/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase();
}

/**
 * Сводит операции с одним путём записи. Отдаёт `{ operations, collapsed }`: `operations` — по одной на путь, в прежнем порядке;
 * `collapsed` — `[{ entry, kept: { action, modId }, dropped: [{ entry, action, modId }] }]` (пусто — сводить было нечего).
 */
export function collapseSameEntryOperations(operations) {
  const list = Array.isArray(operations) ? operations : [];
  const groups = new Map();
  for (const operation of list) {
    const key = composeEntryKey(operation?.entry);
    const group = groups.get(key);
    if (group) group.push(operation);
    else groups.set(key, [operation]);
  }
  if (groups.size === list.length) return { operations: list, collapsed: [] };
  const winners = new Set();
  const collapsed = [];
  for (const group of groups.values()) {
    const writes = group.filter((operation) => operation?.action !== "delete");
    const kept = (writes.length ? writes : group).at(-1);
    winners.add(kept);
    if (group.length > 1)
      collapsed.push({
        entry: kept.entry,
        kept: { action: kept.action, modId: kept.modId ?? null },
        dropped: group
          .filter((operation) => operation !== kept)
          .map((operation) => ({
            entry: operation.entry,
            action: operation.action,
            modId: operation.modId ?? null,
          })),
      });
  }
  return {
    operations: list.filter((operation) => winners.has(operation)),
    collapsed,
  };
}

/** Строка следа о сведённых операциях (по-русски, для журнала поддержки). */
export function collapsedOperationsLine(collapsed) {
  return (collapsed || [])
    .map(
      ({ entry, kept, dropped }) =>
        `${entry}: оставлено ${kept.action} (${kept.modId || "?"}), снято ${dropped.map((item) => `${item.action} (${item.modId || "?"})${item.entry !== entry ? ` «${item.entry}»` : ""}`).join(", ")}`,
    )
    .join("; ");
}

const STAGED_REFUSAL =
  /RPF staged validation failed: (.+?)(?: \(код выхода помощника: \d+\))?$/m;

/**
 * Отказ проверки помощника — в стек ошибки дописываются операции по этой записи (журнал приложения пишет стек, окно показывает только
 * сообщение). Прочие ошибки и ошибки без стека не трогаются. Отдаёт ту же ошибку.
 */
export function explainStagedRefusal(error, operations, { base = "" } = {}) {
  const match = STAGED_REFUSAL.exec(String(error?.message || ""));
  if (!match || typeof error?.stack !== "string") return error;
  const key = composeEntryKey(match[1]);
  const same = (operations || []).filter(
    (operation) => composeEntryKey(operation?.entry) === key,
  );
  const described = same.length
    ? same
        .map(
          (operation) =>
            `${operation.action}${operation.allowMissing ? " (можно без записи)" : ""} от ${operation.modId || "?"}${operation.entry !== match[1] ? ` «${operation.entry}»` : ""}`,
        )
        .join(", ")
    : "в запросе нет — запись затронута соседней операцией";
  const note = `    сборка: операции по ${match[1]}: ${described}; всего операций ${(operations || []).length}${base ? `; основа ${base}` : ""}`;
  try {
    error.stack = `${error.stack}\n${note}`;
  } catch {
    /* Стек только для чтения — след не обязателен. */
  }
  return error;
}
