/*
 * Облачный каталог окна (catalog-0812): главный процесс присылает каталог
 * целиком один раз, а дальше — только разницу (`delta: true`, `base` —
 * `revision` каталога, к которому она). Здесь хранится последний целый
 * каталог; разница ложится на него, и подписчики получают каталог целиком,
 * как раньше, но неизменившиеся моды в нём — те же объекты. Не сошлась
 * основа (окно пропустило событие, перезагрузилось) — каталог спрашивается
 * целиком.
 *
 * Целый каталог окно берёт частями, по куску на кадр (perf-catalog-ui-0912):
 * одним ответом 13 000 модов разбираются одной задачей (копия IPC и копия
 * моста в мир страницы) — ~620 мс замершего окна на каждом запуске.
 * Подписчики и `load()` получают каталог целиком, когда пришла последняя
 * часть. Главный процесс без частей (`getCloudCatalogPart` нет) — каталог
 * одним ответом, как раньше. Разница, пришедшая событием, пока каталог едет,
 * ложится после него, а не спрашивает каталог ещё раз.
 */
import { applyCatalogDelta } from "@modovik/contracts/catalog-delta";

const NEED_FULL = Symbol("need-full");
/* Если кадра нет (окно свёрнуто, кадры не рисуются), следующая часть всё равно идёт — по таймеру. */
const FRAME_WAIT_MS = 50;

const nextFrame = () =>
  new Promise((resolve) => {
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      resolve();
    };
    if (typeof requestAnimationFrame === "function")
      requestAnimationFrame(() => setTimeout(go, 0));
    setTimeout(go, FRAME_WAIT_MS);
  });

/* Каталог целиком (или разница к `known`) — частями, если главный процесс так умеет. */
async function fetchCatalog(desktop, known) {
  if (typeof desktop.getCloudCatalogPart !== "function")
    return desktop.getCloudCatalog(known);
  const head = await desktop.getCloudCatalogPart(known, 0);
  if (!head?.part || !Array.isArray(head.mods)) return head;
  const { part, ...rest } = head;
  const mods = head.mods;
  while (mods.length < part.total) {
    await nextFrame();
    const piece = await desktop.getCloudCatalogPart(head.revision, mods.length);
    /* Снимка частей у главного процесса уже нет — каталог одним ответом. */
    if (!piece?.mods?.length || piece.revision !== head.revision)
      return desktop.getCloudCatalog(0);
    for (const mod of piece.mods) mods.push(mod);
  }
  return { ...rest, mods };
}

export function createCloudCatalogFeed({ bridge }) {
  /* Последний целый каталог: `{ revision, catalog }`. */
  let held = null;
  const listeners = new Set();
  let unsubscribe = null;
  /* Каталог целиком уже спрошен после разницы, которая не легла: второй такой же запрос не нужен. */
  let recovering = null;
  /* Сколько запросов каталога в пути и разницы, пришедшие, пока окно ждёт свой каталог. */
  let loading = 0;
  let waiting = [];

  function accept(payload) {
    if (!payload || typeof payload !== "object") return payload;
    if (payload.delta === true) {
      /* Пустая разница к каталогу окна (окно спросило тот, что у него уже есть): тот же объект, без перерисовки. */
      if (
        held &&
        payload.changed === false &&
        payload.base === held.revision &&
        payload.revision === held.revision
      )
        return held.catalog;
      if (!held || held.revision !== payload.base) return NEED_FULL;
      const next = applyCatalogDelta(held.catalog, payload);
      if (!next) return NEED_FULL;
      next.revision = payload.revision;
      held = { revision: payload.revision, catalog: next };
      return next;
    }
    if (
      typeof payload.revision === "number" &&
      (!held || payload.revision > held.revision)
    ) {
      held = { revision: payload.revision, catalog: payload };
    }
    return payload;
  }

  async function load() {
    const desktop = bridge();
    loading += 1;
    try {
      let result = accept(
        await fetchCatalog(desktop, held ? held.revision : null),
      );
      /* `0` — «у окна ничего нет»: номера каталогов начинаются с 1, и главный процесс отвечает каталогом целиком. */
      if (result === NEED_FULL) result = accept(await fetchCatalog(desktop, 0));
      if (result === NEED_FULL)
        throw new Error("Каталог не собрался из разницы.");
      return result;
    } finally {
      loading -= 1;
      /* Отложенные разницы — после того, как ответ дошёл до того, кто спрашивал. */
      if (!loading && waiting.length) setTimeout(flush, 0);
    }
  }

  function emit(catalog) {
    for (const listener of [...listeners]) listener(catalog);
  }

  /*
   * Разница не легла (окно пропустило событие): каталог спрашивается один раз,
   * а разницы, пришедшие, пока ответ идёт, отбрасываются — ответ не старше
   * них. Подписчики получают ответ, только если он и есть каталог окна: более
   * старый ответ (событие успело раньше) им не нужен.
   */
  function recover() {
    recovering ||= load()
      .then((result) => {
        if (held && result === held.catalog) emit(result);
      })
      .catch(() => {})
      .finally(() => {
        recovering = null;
      });
  }

  function take(payload) {
    if (payload?.delta === true) {
      /* Разница к каталогу не новее того, что уже в окне: ей нечего добавить. */
      if (held && payload.revision <= held.revision) return;
      /* Своего каталога ещё нет, а он уже едет: разница к нему ляжет, когда он придёт. */
      if (!held && loading && !recovering) {
        waiting.push(payload);
        return;
      }
    }
    const result = accept(payload);
    if (result !== NEED_FULL) emit(result);
    else recover();
  }

  function flush() {
    if (loading) return;
    const list = waiting;
    waiting = [];
    for (const payload of list) take(payload);
  }

  function subscribe(listener) {
    listeners.add(listener);
    unsubscribe ||= bridge()?.onCloudCatalog?.(take) || null;
    return () => {
      listeners.delete(listener);
      if (listeners.size || !unsubscribe) return;
      unsubscribe();
      unsubscribe = null;
    };
  }

  return { load, subscribe, accept };
}
