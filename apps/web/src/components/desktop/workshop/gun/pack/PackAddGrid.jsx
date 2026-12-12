/*
 * «Добавить оружие» в ганпаке, вариант 1 мастерской (только альфа; слово владельца 10.12.2026, альфа 154, п. 15 и 17 — эталон
 * раскладки «Мастерская анимаций»): слева — разделы стволов колонкой, здесь — сетка стволов GTA крупными плитками (картинка и имя,
 * как «Какой ствол в паке»), сверху поиск; справа сцена с висящими стволами не пропадает.
 *
 * Галочки: плитка без галочки — щелчок добавляет ствол в пак (и он сразу повисает в сцене), с галочкой — убирает. Ствол с правками
 * сеткой не убирается — щелчок показывает его в паке крупно: покраску стирает только корзина в его строке.
 *
 * Плитки — того же вида, что у `V1Gallery` (`ui-v1-tile`), но с несколькими отмеченными сразу: у галереи каркаса выбор один.
 */

import { memo, useCallback, useDeferredValue, useMemo, useRef } from "react";
import { Check, Crosshair } from "../../../../ui/icons.jsx";
import TextField from "../../../../ui/TextField.jsx";
import { V1Syllables } from "../../../../ui/v1/V1Syllables.jsx";
import { count, fill, trKey, uiLanguage } from "../gun-copy.js";
import { tr, useTr } from "../../../../../locales/ui.js";

const ALL = "all";

const normalize = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .trim();

/*
 * Плитка не перерисовывается, если с ней ничего не случилось: добавка и корзина меняют одну плитку из сотни (замер 12.12: каждая из ~100 плиток
 * рисовалась на каждый щелчок по три раза). `language` — только чтобы плитка пересобралась со сменой языка: подписи читает `tr`.
 */
const GunTile = memo(function GunTile({ item, inPack, edited, onToggle }) {
  const name = tr(item.title);
  const hint = !inPack
    ? tr("Добавить в ганпак")
    : edited
      ? tr("Есть правки — показать в паке; убрать — корзиной в строке")
      : tr("Убрать из ганпака");
  return (
    <button
      type="button"
      className={`ui-v1-tile${inPack ? " is-on" : ""}`}
      aria-pressed={inPack}
      title={`${name} — ${hint}`}
      data-slot={item.id}
      onClick={() => onToggle(item.id)}
    >
      <span className="ui-v1-tile-image" data-fit="contain">
        {item.image ? (
          <img src={item.image} alt="" loading="lazy" decoding="async" />
        ) : (
          <Crosshair weight="duotone" aria-hidden="true" />
        )}
        {edited ? (
          <span className="ui-v1-tile-badge">{tr("есть правки")}</span>
        ) : null}
        {inPack ? (
          <span className="ui-v1-tile-check" aria-hidden="true">
            <Check />
          </span>
        ) : null}
      </span>
      <span className="ui-v1-tile-name">
        <V1Syllables text={name} />
      </span>
    </button>
  );
});

/* `query`/`onQuery` — строка поиска живёт у доски: каркас собирает панель раздела заново, а поиск переживает смену раздела. */
export default function PackAddGrid({
  groups,
  tab = ALL,
  query = "",
  onQuery,
  slots,
  touched,
  onAdd,
  onRemove,
  onShow,
}) {
  useTr();
  const needle = normalize(useDeferredValue(query));
  const inPack = useMemo(() => new Set(slots), [slots]);
  const edited = useMemo(() => new Set(touched), [touched]);
  const shown = useMemo(
    () =>
      groups
        .filter((group) => tab === ALL || group.id === tab)
        .map((group) => ({
          ...group,
          items: needle
            ? group.items.filter((item) =>
                normalize(
                  `${item.title} ${tr(item.title)} ${item.hint || ""} ${item.id}`,
                ).includes(needle),
              )
            : group.items,
        }))
        .filter((group) => group.items.length),
    [groups, tab, needle],
  );
  const heading =
    tab === ALL
      ? tr("Все стволы")
      : tr(groups.find((group) => group.id === tab)?.title || "");
  const total = shown.reduce((sum, group) => sum + group.items.length, 0);
  const language = uiLanguage();
  /* Один обработчик на все плитки: свежие списки и действия он берёт из последнего показа. */
  const latest = useRef(null);
  latest.current = { inPack, edited, onAdd, onRemove, onShow };
  const toggle = useCallback((slot) => {
    const {
      inPack: stand,
      edited: changed,
      onAdd: add,
      onRemove: remove,
      onShow: show,
    } = latest.current;
    if (!stand.has(slot)) add(slot);
    else if (changed.has(slot)) show(slot);
    else remove(slot);
  }, []);
  return (
    <section className="gun-pack-add" aria-label={tr("Добавить оружие")}>
      {/* Заголовок и поиск стоят на месте, листается только сетка. */}
      <div className="gun-pack-add-top">
        <header className="gun-pack-add-head">
          <b>{heading}</b>
          <small>
            {count(total, trKey("ствол|ствола|стволов"))} ·{" "}
            {fill(tr("в паке: {n}"), { n: slots.length })}
          </small>
        </header>
        <TextField
          className="gun-pack-add-search"
          type="search"
          label={tr("Найти ствол")}
          placeholder={tr("Название ствола")}
          value={query}
          onChange={(value) =>
            onQuery?.(
              typeof value === "string" ? value : (value?.target?.value ?? ""),
            )
          }
        />
      </div>
      <div className="gun-pack-add-scroll">
        {shown.length ? (
          shown.map((group) => (
            <div className="ui-v1-field" key={group.id}>
              {tab === ALL ? (
                <div className="ui-v1-field-head">
                  <span>{tr(group.title)}</span>
                  <em>{group.items.length}</em>
                </div>
              ) : null}
              <div className="ui-v1-gallery is-lg">
                {group.items.map((item) => (
                  <GunTile
                    key={item.id}
                    item={item}
                    inPack={inPack.has(item.id)}
                    edited={edited.has(item.id)}
                    language={language}
                    onToggle={toggle}
                  />
                ))}
              </div>
            </div>
          ))
        ) : (
          <p className="gun-hint" role="note">
            {tr("Ничего не нашлось")}
          </p>
        )}
      </div>
    </section>
  );
}
