import { DownloadSimple, PencilSimpleLine, X } from "../../components/ui/icons.jsx";
import { formatSize } from "../../catalog-utils.js";
import { tr } from "../../locales/ui.js";
import { trFill } from "../../locales/tr-fill.js";
import { useLiveQueueItem } from "../downloads/live-progress.js";

/*
 * Список корзины «По видам» (владелец выбрал 15.12.2026 из трёх вариантов): позиции разложены по тому, как ставятся, у группы — строка пояснения.
 *   «Одним нажатием» — моды и части модов, их ставит «Установить всё»;
 *   «Нужен выбор цели» — одежда и работы одежды: сперва окно выбора цели;
 *   «Со своей карточки» — сборки: «Установить» открывает карточку;
 *   «Работы мастерской» — свои работы (и удалённые): файлы уже на компьютере.
 * Строка: обложка, имя (кнопка — карточка или редактор), вид и вес или состояние, значки «Установить» и «Убрать»; ход установки — тонкая полоса под строкой.
 * Позицию собирает `CartPanel.jsx`: `{ id, group, title, kicker, sizeBytes, cover, state, queueRow, openTitle, openAria, install, open, remove }`, `group` — mod | clothing | card | work | gone.
 */

/* Подписи групп — словарные ключи: переводятся в месте отрисовки. */
const GROUPS = [
  ["mod", "Одним нажатием", "«Установить всё» поставит их разом."],
  ["clothing", "Нужен выбор цели", "Перед установкой спросим, на что ставить."],
  ["card", "Со своей карточки", "«Установить» откроет карточку сборки."],
  ["work", "Работы мастерской", "Уже на компьютере, качать нечего."],
];
const groupOf = (item) => (item.group === "gone" ? "work" : item.group);

/* Состояние позиции: установлена, ставится (с долей) или ждёт в очереди. Ход — живой, из склада хода очереди. */
function useItemState(item, locale) {
  const live = useLiveQueueItem(item.queueRow || null);
  if (item.state === "installed") return { label: tr("Уже установлено"), percent: null, busy: false };
  if (!item.queueRow) return { label: "", percent: null, busy: false };
  if (!live?.started) return { label: tr("В очереди"), percent: null, busy: true };
  const percent = Math.max(0, Math.min(100, Math.round(Number(live.progress) || 0)));
  const share = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(percent / 100);
  return { label: `${tr("Ставится")} · ${share}`, percent, busy: true };
}

function KindRow({ item, locale, busy }) {
  const state = useItemState(item, locale);
  const gone = item.group === "gone";
  const meta = state.label || [item.kicker, item.sizeBytes ? formatSize(item.sizeBytes, locale) : ""].filter(Boolean).join(" · ");
  return (
    <li className={`cart-row${gone ? " is-deleted" : ""}`} data-kind={item.kind} data-state={state.busy ? "busy" : item.state || undefined}>
      <span className={`cart-row-cover${item.cover ? "" : " is-glyph"}`} aria-hidden="true">
        {item.cover ? <img src={item.cover} alt="" loading="lazy" decoding="async" draggable="false" /> : item.glyph ? <PencilSimpleLine /> : null}
      </span>
      <span className="cart-row-copy">
        {gone ? (
          <b>{item.title}</b>
        ) : (
          <button type="button" className="cart-row-name" title={item.openTitle} aria-label={item.openAria} onClick={item.open}>
            {item.title}
          </button>
        )}
        {meta ? <small>{meta}</small> : null}
      </span>
      <span className="cart-row-actions">
        {gone ? null : (
          <button type="button" className="cart-row-icon cart-row-install" aria-label={trFill("Установить: {0}", item.title)} title={tr("Установить")} disabled={busy || Boolean(item.state)} onClick={item.install}>
            <DownloadSimple aria-hidden="true" />
          </button>
        )}
        <button type="button" className="cart-row-icon cart-row-remove" aria-label={trFill("Убрать из корзины: {0}", item.title)} title={tr("Убрать из корзины")} onClick={item.remove}>
          <X aria-hidden="true" />
        </button>
      </span>
      {state.busy ? (
        <span className="cart-row-meter" aria-hidden="true">
          <span style={{ inlineSize: `${state.percent ?? 0}%` }} />
        </span>
      ) : null}
    </li>
  );
}

export default function CartKindList({ items, locale, busy }) {
  return GROUPS.map(([key, title, hint]) => {
    const rows = items.filter((item) => groupOf(item) === key);
    if (!rows.length) return null;
    return (
      <section className="cart-group" key={key} data-group={key}>
        <header>
          <h3>{tr(title)}</h3>
          <span className="cart-group-count">{rows.length}</span>
        </header>
        <p className="cart-group-hint">{tr(hint)}</p>
        <ul className="cart-list">
          {rows.map((item) => (
            <KindRow key={item.id} item={item} locale={locale} busy={busy} />
          ))}
        </ul>
      </section>
    );
  });
}
