/*
 * Разбор работы один раз на объект (12.12.2026, «когда выбираю цвет, редактор невероятно лагает»).
 *
 * Редактор перекраски держит работу как неизменяемое состояние, а подпанели, кадр, подписи и «Применить» берут из неё
 * облик через `atmLookOf(project, …)`, `changedAtmTypes(project)` и им подобные — и каждая такая функция разбирает всю
 * работу заново. На каждый цвет, отданный палитрой, это сотни полных разборов одного и того же объекта (в профиле у
 * «Банкоматов» — больше половины времени перетаскивания). Здесь результат разбора запоминается на сам объект-вход:
 * тот же объект — тот же результат, новый объект (правка, чтение с диска) — новый разбор.
 *
 * Условие: разобранную работу и её вход не меняют на месте — состояние редактора неизменяемо (`useSkyHistory`), а
 * установщик получает копию разбора. Запоминается только по объекту; примитивы и пустое разбираются как раньше.
 *
 * Под тестами (vitest, `NODE_ENV=test`) условие проверяется само: запомненный результат замораживается вглубь, правка
 * его на месте падает там, где она сделана; вход, изменившийся после разбора, роняет следующий вызов. В сборке окна
 * этих проверок нет — `globalThis.process` в нём не заведён.
 */
const stores = new WeakMap();

/**
 * @param owner  — функция-обёртка, у которой своё хранилище
 * @param input  — объект, на который запоминаем
 * @param key    — остальные (простые) аргументы одной строкой, чтобы «здание А» и «здание Б» не смешались
 * @param compute — сам разбор
 */
export function remembered(owner, input, key, compute) {
  if (input === null || typeof input !== "object") return compute();
  let store = stores.get(owner);
  if (!store) {
    store = new WeakMap();
    stores.set(owner, store);
  }
  let byKey = store.get(input);
  if (!byKey) {
    byKey = new Map();
    store.set(input, byKey);
  }
  const known = byKey.get(key);
  if (known) {
    if (TESTING) assertUntouched(known.sign, input, owner);
    return known.result;
  }
  const sign = TESTING ? signatureOf(input) : null;
  const result = compute();
  if (TESTING) {
    assertUntouched(sign, input, owner);
    deepFreeze(result);
  }
  byKey.set(key, { result, sign });
  return result;
}

/* --- проверки под тестами --- */

const TESTING =
  Boolean(globalThis.process?.env?.VITEST) ||
  Boolean(globalThis.process?.env?.NODE_TEST_CONTEXT) ||
  globalThis.process?.env?.NODE_ENV === "test";

function signatureOf(input) {
  try {
    return JSON.stringify(input);
  } catch {
    return null;
  }
}

function assertUntouched(before, input, owner) {
  if (before === null || before === undefined) return;
  if (signatureOf(input) !== before)
    throw new Error(
      `remembered: работу изменили на месте после разбора (${owner.name || "разбор"}) — запомненный результат устарел; правь копию`,
    );
}

function deepFreeze(value, seen = new WeakSet()) {
  if (value === null || typeof value !== "object" || seen.has(value))
    return value;
  const proto = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && proto !== Object.prototype && proto !== null)
    return value;
  seen.add(value);
  for (const name of Reflect.ownKeys(value)) deepFreeze(value[name], seen);
  return Object.freeze(value);
}
