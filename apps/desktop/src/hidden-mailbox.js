/*
 * Ящик скрытого окна (16.12.2026, жалоба: «долго был в свёрнутом положении, при включении очень долго думал, при этом шла загрузка модов»).
 *
 * Установка шлёт ход окну до десяти раз в секунду на каждую операцию (`progress-throttle.js`). Пока окно свёрнуто, никто эти кадры не видит,
 * а окно всё равно принимает каждый, раскладывает по складу хода и будит подписанные части оболочки: за час свёрнутого окна — десятки тысяч сообщений
 * на каждую установку. Теперь главный процесс не шлёт в скрытое окно кадр за кадром: в ящике лежит последний кадр каждой задачи и этапа, а при
 * разворачивании окну отдаётся то, что осталось (`follow`). Всё, что окно видит после этого, — как раньше, живым потоком.
 *
 * Что значит «последний»: ключ — канал, номер операции и этап. Смена этапа и итоговый кадр не пропадают (у каждого этапа остаётся свой последний
 * кадр), а порядок доставки — по времени последнего кадра ключа, так что самый свежий кадр всегда уходит последним.
 *
 * Операция, которая за время сна кончилась или отменилась, окну уже не нужна: её итог пришёл ответом вызова, а запоздалый кадр хода создал бы в окне
 * строку-призрак. Такие кадры при выдаче отбрасываются (`live`).
 */

/** Каналы, где каждый кадр — полное состояние задачи, а не событие: пропущенные промежуточные кадры окну не нужны. */
export const COALESCED_CHANNEL_NAMES = [
  "INSTALL_PROGRESS",
  "WORKSHOP_PROGRESS",
  "WORKSHOP_INSTALL_PROGRESS",
  "OPTIMIZATION_PROGRESS",
  "STORAGE_PROGRESS",
];

/** Сколько разных ключей держит ящик одного окна; лишние самые старые уходят (задач и этапов столько не бывает). */
export const MAX_KEYS = 256;

const ID_FIELDS = ["operationId", "id", "jobId", "taskId"];
const STAGE_FIELDS = ["phase", "stage", "step"];
const NUL = "\u0000";

const pickText = (data, fields) => {
  for (const field of fields) {
    const value = data?.[field];
    if (typeof value === "string" || typeof value === "number")
      return String(value);
  }
  return "";
};

/** Ключ кадра: канал, номер операции и этап. Кадры без номера и этапа сливаются в один на канал (общее состояние). */
export const mailboxKey = (channel, data) =>
  data && typeof data === "object"
    ? [channel, pickText(data, ID_FIELDS), pickText(data, STAGE_FIELDS)].join(
        NUL,
      )
    : channel;

const alive = (contents) => {
  try {
    return (
      Boolean(contents) &&
      typeof contents.send === "function" &&
      !contents.isDestroyed?.()
    );
  } catch {
    return false;
  }
};

class HiddenMailbox {
  #shown = () => true;
  #live = () => true;
  #now = () => Date.now();
  #coalesced = new Set();
  #boxes = new Map();
  #reports = new Map();

  /**
   * `shown(contents)` — видит ли человек это окно (развёрнуто и не скрыто); `live(channel, data)` — нужен ли ещё кадр (его операция идёт);
   * `channels` — какие каналы склеиваются (имена каналов, не ключи); `now` — часы. Пока не настроен, ящик шлёт всё сразу.
   */
  configure({ shown, live, channels, now } = {}) {
    if (typeof shown === "function") this.#shown = shown;
    if (typeof live === "function") this.#live = live;
    if (typeof now === "function") this.#now = now;
    if (channels) this.#coalesced = new Set(channels);
    return this;
  }

  /** Склеивается ли канал в скрытом окне. */
  coalesces(channel) {
    return this.#coalesced.has(channel);
  }

  /** Отправка окну: видимому и обычные каналы — сразу, скрытому по склеиваемому каналу — в ящик. Вернёт `sent`, `held` или `lost` (окно ушло). */
  send(contents, channel, data) {
    if (!alive(contents)) return "lost";
    if (!this.#coalesced.has(channel) || this.#isShown(contents)) {
      return this.#deliver(contents, channel, data);
    }
    this.#hold(contents, channel, data);
    return "held";
  }

  #isShown(contents) {
    try {
      return Boolean(this.#shown(contents));
    } catch {
      return true;
    }
  }

  #deliver(contents, channel, data) {
    try {
      contents.send(channel, data);
      return "sent";
    } catch {
      return "lost";
    }
  }

  #boxOf(contents) {
    let box = this.#boxes.get(contents);
    if (!box) {
      box = { since: this.#now(), held: new Map(), seen: 0, replaced: 0 };
      this.#boxes.set(contents, box);
      if (typeof contents.once === "function")
        contents.once("destroyed", () => this.forget(contents));
    }
    return box;
  }

  #hold(contents, channel, data) {
    const box = this.#boxOf(contents);
    const key = mailboxKey(channel, data);
    box.seen += 1;
    if (box.held.delete(key)) box.replaced += 1;
    box.held.set(key, { channel, data });
    while (box.held.size > MAX_KEYS) {
      box.held.delete(box.held.keys().next().value);
      box.replaced += 1;
    }
  }

  /**
   * Окно стало видно: ящик уходит окну (кадры в порядке последнего прихода ключа), мёртвые операции отбрасываются.
   * Возвращает отчёт `{ seen, sent, replaced, stale, heldMs }` — сколько кадров пришло за время скрытия и сколько из них дошло.
   */
  flush(contents) {
    const box = this.#boxes.get(contents);
    if (!box) return null;
    this.#boxes.delete(contents);
    const report = {
      seen: box.seen,
      sent: 0,
      replaced: box.replaced,
      stale: 0,
      heldMs: Math.max(0, this.#now() - box.since),
    };
    if (!alive(contents))
      return report; /* окно ушло, пока спало: отдавать некому */
    for (const { channel, data } of box.held.values()) {
      if (!this.#isLive(channel, data)) {
        report.stale += 1;
      } else if (this.#deliver(contents, channel, data) === "sent") {
        report.sent += 1;
      }
    }
    this.#reports.set(contents, report);
    return report;
  }

  #isLive(channel, data) {
    try {
      return this.#live(channel, data) !== false;
    } catch {
      return true;
    }
  }

  /** Отчёт последней выдачи окну (один раз): для строки журнала «развернули → первый кадр». */
  takeReport(contents) {
    const report = this.#reports.get(contents) || null;
    this.#reports.delete(contents);
    return report;
  }

  /** Сколько кадров сейчас ждут в ящике окна (для проб и тестов). */
  pending(contents) {
    return this.#boxes.get(contents)?.held.size || 0;
  }

  forget(contents) {
    this.#boxes.delete(contents);
    this.#reports.delete(contents);
  }

  /**
   * Подписка на внимание к окну (`window-attention.js`): окно снова видно — ящик отдаётся ему. Вернёт отписку.
   * Подписываться надо раньше журнала разворачивания, чтобы он видел отчёт выдачи.
   */
  follow(
    attention,
    {
      shownOf = (snapshot) =>
        snapshot?.visible !== false && !snapshot?.minimized,
    } = {},
  ) {
    return attention.subscribe((snapshot, win) => {
      if (win?.webContents && shownOf(snapshot)) this.flush(win.webContents);
    });
  }
}

/** Ящик главного процесса: настраивается в `main.js`, до этого шлёт всё сразу. */
export const hiddenMailbox = new HiddenMailbox();

/** Фабрика для тестов: свой ящик, независимый от общего. */
export const createHiddenMailbox = (options) =>
  new HiddenMailbox().configure(options);

/** Отправка окну через общий ящик: прогресс скрытому окну склеивается, остальное уходит как было. */
export const sendToWindow = (contents, channel, data) =>
  hiddenMailbox.send(contents, channel, data);
