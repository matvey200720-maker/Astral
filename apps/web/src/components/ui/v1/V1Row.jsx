/*
 * Строка слоя V1 (слово владельца 10.12.2026, правка 4: «ночной свет раскрываешь — ниже настройки, это user-friendly»).
 *
 * Нажал на строку — она раскрывается вниз на месте, настройки слоя под ней (`children`); нажал ещё раз — сворачивается. Справа «⋯» —
 * «Цвет», «Вернуть как было», «Удалить»; у штатной вещи игры (`menu.stock`) вместо «Удалить» — «Скрыть» (у скрытой — «Показать»).
 * Всё в одну строку: длинное название и подпись — многоточием, полный текст — в подсказке.
 *
 * Глаз (слово владельца 10.12.2026, альфа 154: «важное такое правило»): у строки, которую можно скрыть, между шевроном и «⋯» стоит
 * кнопка-глаз — нажал, скрыл; нажал ещё раз, показал. У скрытой глаз перечёркнут, строка приглушена, плашки «скрыто» нет. Других
 * выключателей у строк нет: глаз — единственный разрешённый (правило круга 2 «без выключателей» он меняет только для видимости).
 */
import { memo, useId, useLayoutEffect, useRef, useState } from "react";
import { tr, useTr } from "../../../locales/ui.js";
import { dataLangOf } from "../../desktop/catalog/data-lang.js";
import Button from "../Button.jsx";
import MenuButton from "../MenuButton.jsx";
import {
  ArrowCounterClockwise,
  CaretDown,
  DotsThree,
  Eye,
  EyeSlash,
  Lightning,
  Palette,
  Trash,
} from "../icons.jsx";
import { PanelHelpContext } from "../panel-help.js";
import { V1Help, V1HelpNote, useV1HelpSink } from "./V1Help.jsx";
import { useManualShut } from "./fold.js";
import { useV1Layers } from "./V1Layers.jsx";
import { useV1RequiredRow } from "./required.js";
import { sameRowProps, v1HasBody, v1Live } from "./row-same.js";
import "./v1.css";

const cx = (...parts) => parts.filter(Boolean).join(" ");
const textOf = (value) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

/**
 * Пункты «⋯» строки. Пункт без обработчика не показывается.
 * `menu`: `{ onColor, onReset, onRemove, onHide, onShow, stock, hidden, extra: [{ value, label, icon, danger, onSelect }] }`.
 */
export function v1MenuOptions(menu) {
  if (!menu) return [];
  const options = [];
  if (menu.onColor)
    options.push({
      value: "color",
      label: tr("Цвет"),
      icon: <Palette aria-hidden="true" />,
      run: menu.onColor,
    });
  if (menu.onReset)
    options.push({
      value: "reset",
      label: tr("Вернуть как было"),
      icon: <ArrowCounterClockwise aria-hidden="true" />,
      run: menu.onReset,
    });
  for (const item of menu.extra || [])
    options.push({ ...item, run: item.onSelect });
  if (menu.stock) {
    if (menu.hidden && menu.onShow)
      options.push({
        value: "show",
        label: tr("Показать"),
        icon: <Eye aria-hidden="true" />,
        run: menu.onShow,
      });
    else if (menu.onHide)
      options.push({
        value: "hide",
        label: tr("Скрыть"),
        icon: <EyeSlash aria-hidden="true" />,
        run: menu.onHide,
      });
  } else if (menu.onRemove) {
    options.push({
      value: "remove",
      label: tr("Удалить"),
      icon: <Trash aria-hidden="true" />,
      danger: true,
      run: menu.onRemove,
    });
  }
  return options;
}

/** «⋯» строки: меню порталом в слой окна, пункты — `v1MenuOptions`. */
export function V1RowMenu({ menu, name }) {
  useTr();
  const options = v1MenuOptions(menu);
  if (options.length === 0) return null;
  const label = name
    ? tr("Действия: {0}").replace("{0}", name)
    : tr("Действия");
  return (
    <MenuButton
      className="ui-v1-row-menu"
      buttonClassName="ui-v1-row-more"
      menuClassName="ui-v1-menu"
      options={options}
      icon={<DotsThree aria-hidden="true" />}
      trailing={null}
      variant="ghost"
      align="end"
      ariaLabel={label}
      title={label}
      onSelect={(value) =>
        options.find((option) => option.value === value)?.run?.()
      }
    />
  );
}

/**
 * Глаз строки: `{ visible, set(next), can }` или null (у строки глаза нет).
 * Своё `visible` (true/false) с `onVisibleChange(next)` — главное; без них глаз берётся из `menu` штатной вещи игры: `menu.stock` с
 * `onHide`/`onShow`, видна ли — `!menu.hidden`. `can` — есть ли чем ответить на нажатие (нет обработчика — кнопка неактивна).
 */
export function v1RowEye({ visible, onVisibleChange, menu } = {}) {
  if (typeof visible === "boolean" && onVisibleChange)
    return { visible, set: onVisibleChange, can: true };
  if (menu?.stock && (menu.onHide || menu.onShow)) {
    const shown = !menu.hidden;
    return {
      visible: shown,
      set: (next) => (next ? menu.onShow : menu.onHide)?.(),
      can: Boolean(shown ? menu.onHide : menu.onShow),
    };
  }
  return null;
}

/* Плашку «скрыто» глаз заменяет: у строки с глазом её не рисуем, даже если группа ещё передаёт её в `tag`. */
const HIDDEN_WORDS = ["скрыто", "скрыт", "скрыта", "скрыты"];
const saysHidden = (tag) =>
  typeof tag === "string" &&
  HIDDEN_WORDS.some((word) => tag === word || tag === tr(word));

/*
 * Строка-вещь (слово владельца 10.12, альфа 154, п. 14 — правило всех мастерских): модели деревьев, варианты, паки, модели.
 * В строке кнопка по состоянию: «Установить» / «Снять»; нажатие кладёт вещь в план «Ждут «Применить»» и ничего не качает,
 * ставится по «Применить». Пока вещь в плане — плашка «в плане» («снимется») и «Отменить». Подписи — литералами для словаря.
 */
const V1_ROW_ACTION_STATES = [
  "available",
  "installed",
  "plan-install",
  "plan-remove",
];

function actionLook(state) {
  switch (state) {
    case "installed":
      return {
        label: tr("Снять"),
        aria: tr("Снять: {0}"),
        tag: tr("установлено"),
        run: "onRemove",
      };
    case "plan-install":
      return {
        label: tr("Отменить"),
        aria: tr("Отменить: {0}"),
        tag: tr("в плане"),
        run: "onCancel",
        planned: true,
      };
    case "plan-remove":
      return {
        label: tr("Отменить"),
        aria: tr("Отменить: {0}"),
        tag: tr("снимется"),
        run: "onCancel",
        planned: true,
      };
    default:
      return {
        label: tr("Установить"),
        aria: tr("Установить: {0}"),
        tag: null,
        run: "onInstall",
      };
  }
}

/**
 * Кнопка-действие строки-вещи. `action`: `{ state, onInstall, onRemove, onCancel, disabled, title }`;
 * `state` — `"available"` (не стоит → «Установить»), `"installed"` (стоит → «Снять»), `"plan-install"` / `"plan-remove"`
 * (в плане «Ждут «Применить»» → «Отменить»). Нажатие не раскрывает строку и не выбирает её.
 */
export function V1RowAction({ action, name = "" }) {
  useTr();
  const state = V1_ROW_ACTION_STATES.includes(action?.state)
    ? action.state
    : "available";
  const look = actionLook(state);
  const run = action?.[look.run];
  const label = look.aria.replace("{0}", name || look.label);
  return (
    <Button
      variant={state === "available" ? "secondary" : "ghost"}
      size="sm"
      className={cx("ui-v1-row-action", look.planned && "is-planned")}
      ariaLabel={label}
      title={action?.title || label}
      disabled={Boolean(action?.disabled) || !run}
      data-action-state={state}
      onClick={(event) => {
        event.stopPropagation();
        run?.();
      }}
    >
      {look.label}
    </Button>
  );
}

/** Плашка состояния строки-вещи: «установлено», «в плане», «снимется» (у «Установить» — нет). */
export const v1RowActionTag = (action) =>
  action ? actionLook(action.state).tag : null;

/** Глаз строки: «Скрыть: имя» у видимой, «Показать: имя» у скрытой; Enter и пробел — как нажатие. */
export function V1RowEye({
  visible,
  onChange,
  name,
  disabled = false,
  controls,
}) {
  useTr();
  const label = name
    ? (visible ? tr("Скрыть: {0}") : tr("Показать: {0}")).replace("{0}", name)
    : visible
      ? tr("Скрыть")
      : tr("Показать");
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cx("ui-v1-row-eye", !visible && "is-off")}
      icon={
        visible ? <Eye aria-hidden="true" /> : <EyeSlash aria-hidden="true" />
      }
      ariaLabel={label}
      title={label}
      disabled={disabled}
      data-visible={visible ? "true" : "false"}
      aria-controls={controls}
      onClick={() => onChange?.(!visible)}
    />
  );
}

/*
 * Открыта ли строка: своё `open`, иначе список вокруг (`layer` — `{ open, toggle }` от `V1Row`), иначе своё состояние.
 *
 * Как в «Фотошопе» (слово владельца 11.12.2026): щелчок по заголовку уже раскрытой строки сворачивает её — и тогда, когда раскрытием
 * распоряжается родитель (выбранная на персонаже строка, открытая строка списка), а он закрытие не принял: `open` остаётся «да», потому что
 * строка по-прежнему выбрана. Строка сворачивается сама (`shut`) и держится свёрнутой, пока родитель не поменяет своё слово
 * (выбрал другую строку, закрыл и открыл снова); следующий щелчок по заголовку раскрывает её обратно, ничего у родителя не прося.
 */
function useRowOpen(id, given, layer, onOpenChange) {
  const [own, setOwn] = useState(false);
  const base = given !== undefined ? given : layer ? layer.open : own;
  const [open, setShut] = useManualShut(base);
  const toggle = () => {
    const next = !open;
    if (next && base) {
      /* Выбранная и свёрнутая вручную строка раскрывается обратно: родитель и так считает её открытой. */
      setShut(false);
    } else {
      if (given === undefined && !layer) setOwn(next);
      if (given === undefined && layer) layer.toggle(id);
      if (!next) setShut(true);
    }
    onOpenChange(next);
  };
  return [open, toggle];
}

/* Раскрытую строку (нажатием или щелчком в кадре) панель подвозит к себе: шапка строки не уходит под край. Первый показ — без движения. */
function useRevealOnOpen(rowRef, open) {
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (open)
      rowRef.current?.scrollIntoView?.({
        block: "nearest",
        behavior: "smooth",
      });
  }, [open, rowRef]);
}

/**
 * Строка слоя.
 * - `id` — ключ строки в списке; `title` — имя; `meta` — вторая строка («Отделка · Цвет · …»); `thumb` — картинка 34×34 (узел или адрес).
 * - `titleData` — имя пришло данными (табло сервера, ник, название мода), а не из словаря: пишется как есть, сторож капса и языка
 *   его не судит (`data-audit-ignore="caps"`, `lang` по тексту).
 * - `swatch` — цвет справа (CSS-цвет); `count` — «×4»; `tag` — плашка («применено», «скрыт»); `changed` — точка «есть правки».
 * - `state`: `"hidden"` (скрыто) или `"removed"` (удалено) — строка тише, имя зачёркнуто у удалённой.
 * - `visible` / `onVisibleChange(next)` — глаз между шевроном и «⋯» (`v1RowEye`); у штатной вещи игры глаз встаёт сам из
 *   `menu.stock` + `onHide`/`onShow`. Скрытая глазом строка приглушена сама (`state` не нужен), плашка «скрыто» не рисуется.
 * - `menu` — пункты «⋯» (`v1MenuOptions`); `tools` — свои кнопки перед глазом и «⋯».
 * - `action` — строка-вещь (п. 14): `{ state, onInstall, onRemove, onCancel }` — кнопка «Установить» / «Снять» / «Отменить»
 *   между `tools` и глазом, плашка состояния («установлено», «в плане», «снимется») сама, если `tag` не задан. Нажатие на саму
 *   строку — `onPick` (показать вещь в предпросмотре), без раскрытия. Порядок в шапке везде один: шеврон · «?» · tools · действие · глаз · «⋯».
 * - `help` — подсказка строки (строка или список): «?» у заголовка, между шевроном и `tools`. Туда же встают подсказки разделов
 *   раскрытого тела (`SectionHeading`, `ListGroup`, `ItemsPanel` без заголовка) — отдельной строки под один «?» нет (п. 9).
 * - `open` / `onOpenChange` — управляемо; без них решает список (`V1Layers`).
 * - `children` — тело раскрытой строки: галерея (`V1Gallery`), цвет, «Тонкая настройка» (`V1Fine`). Рисуется, только когда открыта.
 * - `onPick` — нажатие на строку (кроме раскрытия): выбрать объект в кадре.
 * - `required` — `{ missing, label }`: в строке обязательный выбор (п. 13 альфы 154, «не настроил — покажи где»). Пока он пуст,
 *   «Применить» не идёт: строка раскрывается, панель подвозит место, фокус на поле, одна красная вспышка; подпись `label`
 *   («Выберите стволы») — у места (`V1Required` / `V1Part required` в теле) или под шапкой. Устройство — `required.js`.
 * - Что умеет нажатие на строку — в `data-row-action` (`open` / `pick` / `none`): строку без раскрытия, без выбора и без кнопок в
 *   шапке ловит сторож `__astralAudit` (`dead-row`, п. 8 альфы 154: строк без функции не бывает).
 * - Строка, в которой не поменялось ничего видимого, не перерисовывается (`row-same.js`): обработчики она берёт из последних
 *   пропсов, поэтому их можно передавать новыми на каждый показ списка.
 */
export function V1Row(props) {
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });
  const layers = useV1Layers();
  const layerOpen = layers ? layers.openId === props.id : null;
  return (
    <V1RowFace
      {...props}
      layerOpen={layerOpen}
      layerToggle={layers ? layers.toggle : null}
      openKnown={props.open !== undefined ? Boolean(props.open) : layerOpen}
      latest={latest}
    />
  );
}

/* Сама строка; `V1Row` даёт ей раскрытие от списка (`layerOpen`, `layerToggle`), `openKnown` для сравнения и `latest`. */
function V1RowFaceView({
  id,
  title,
  titleData = false,
  meta = null,
  thumb = null,
  swatch = null,
  count = null,
  tag = null,
  changed = false,
  state = null,
  visible,
  onVisibleChange,
  menu = null,
  tools = null,
  action = null,
  open: givenOpen,
  onPick,
  tooltip,
  help,
  required,
  kind = "layer",
  className = "",
  children,
  layerOpen,
  layerToggle,
  latest,
}) {
  useTr();
  const rowRef = useRef(null);
  const bodyId = useId();
  const helpId = useId();
  const needId = useId();
  /* Обработчики — из последних пропсов: строка, которую `memo` не перерисовал, не зовёт старое замыкание. */
  const call =
    (key) =>
    (...args) =>
      latest.current[key]?.(...args);
  const [open, toggle] = useRowOpen(
    id,
    givenOpen,
    layerToggle ? { open: layerOpen, toggle: layerToggle } : null,
    call("onOpenChange"),
  );
  const expandable = v1HasBody(children);
  const liveMenu = v1Live(menu, () => latest.current.menu);
  const liveAction = v1Live(action, () => latest.current.action);
  useRevealOnOpen(rowRef, open && expandable);
  const need = useV1RequiredRow(required, rowRef, open && expandable, () => {
    if (expandable && !open) toggle();
  });
  const helpSink = useV1HelpSink(help);
  const [helpOpen, setHelpOpen] = useState(false);
  useLayoutEffect(() => {
    if (!open) setHelpOpen(false);
  }, [open]);
  const helpShown = helpOpen && helpSink.lines.length > 0;
  const hint =
    tooltip ??
    ([textOf(title), textOf(meta)].filter(Boolean).join(" — ") || undefined);
  const name = textOf(title);
  const eye = v1RowEye({
    visible,
    onVisibleChange: onVisibleChange ? call("onVisibleChange") : undefined,
    menu: liveMenu,
  });
  const hidden = state === "hidden" || (eye !== null && !eye.visible);
  const statusTag = tag ?? v1RowActionTag(action);
  const shownTag = eye !== null && saysHidden(statusTag) ? null : statusTag;
  const planned = action ? Boolean(actionLook(action.state).planned) : false;
  const onHead = () => {
    latest.current.onPick?.(id);
    if (expandable) toggle();
  };
  const picture =
    typeof thumb === "string" ? (
      <img
        src={thumb}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
      />
    ) : (
      thumb
    );
  return (
    <div
      ref={rowRef}
      className={cx(
        "ui-v1-row",
        `is-${kind}`,
        open && expandable && "is-open",
        changed && "is-changed",
        hidden && state !== "removed" && "is-hidden",
        state === "removed" && "is-removed",
        need.flagged && "is-required-missing",
        planned && "is-planned",
        className,
      )}
      data-row-id={id}
      data-row-action={expandable ? "open" : onPick ? "pick" : "none"}
      data-row-state={action ? action.state || "available" : undefined}
      data-row-required={
        required ? (required.missing ? "missing" : "ok") : undefined
      }
    >
      <div className="ui-v1-row-head">
        <button
          type="button"
          className="ui-v1-row-toggle"
          aria-expanded={expandable ? open : undefined}
          aria-controls={expandable && open ? bodyId : undefined}
          aria-describedby={need.note ? needId : undefined}
          title={hint}
          onClick={onHead}
        >
          {picture ? (
            <span className="ui-v1-row-thumb" aria-hidden="true">
              {picture}
            </span>
          ) : null}
          <span className="ui-v1-row-copy">
            {titleData ? (
              <b data-audit-ignore="caps" lang={dataLangOf(name)}>
                {title}
              </b>
            ) : (
              <b>{title}</b>
            )}
            {meta ? <small>{meta}</small> : null}
          </span>
          {count !== null && count !== undefined ? (
            <span className="ui-v1-row-count">×{count}</span>
          ) : null}
          {shownTag ? (
            <span
              className="ui-v1-row-tag"
              title={typeof shownTag === "string" ? shownTag : undefined}
            >
              {shownTag}
            </span>
          ) : null}
          {swatch ? (
            <span
              className="ui-v1-row-swatch"
              style={{ background: swatch }}
              aria-hidden="true"
            />
          ) : null}
          {expandable ? (
            <CaretDown className="ui-v1-row-caret" aria-hidden="true" />
          ) : null}
        </button>
        <V1Help
          lines={helpSink.lines}
          open={helpShown}
          onOpenChange={setHelpOpen}
          noteId={helpId}
          className="ui-v1-row-help"
        />
        {tools ? <span className="ui-v1-row-tools">{tools}</span> : null}
        {action ? <V1RowAction action={liveAction} name={name} /> : null}
        {eye ? (
          <V1RowEye
            visible={eye.visible}
            onChange={eye.set}
            name={name}
            disabled={!eye.can}
          />
        ) : null}
        <V1RowMenu menu={liveMenu} name={name} />
      </div>
      {helpShown ? (
        <V1HelpNote
          id={helpId}
          lines={helpSink.lines}
          className="ui-v1-row-help-note"
        />
      ) : null}
      {need.note ? (
        <p
          id={needId}
          className="ui-v1-required-note ui-v1-row-required-note"
          role="alert"
        >
          {need.label}
        </p>
      ) : null}
      {expandable && open ? (
        <div
          className="ui-v1-row-body"
          id={bodyId}
          role="group"
          aria-label={name || undefined}
        >
          {need.provide(
            <PanelHelpContext.Provider value={helpSink.api}>
              {children}
            </PanelHelpContext.Provider>,
          )}
        </div>
      ) : null}
    </div>
  );
}

const V1RowFace = memo(V1RowFaceView, sameRowProps);

/**
 * «Всё сразу» — первая карточка списка: одно действие на всё (один цвет на все полоски, один баннер на все щиты).
 * `summary` — что внутри («Один цвет на все полоски»); `applied` — плашка «применено»; `children` — органы.
 */
export function V1AllAtOnce({
  id = "all",
  title,
  summary = null,
  applied = false,
  open,
  onOpenChange,
  children,
}) {
  useTr();
  return (
    <V1Row
      id={id}
      kind="all"
      title={title ?? tr("Всё сразу")}
      meta={summary}
      thumb={<Lightning aria-hidden="true" />}
      tag={applied ? tr("применено") : null}
      open={open}
      onOpenChange={onOpenChange}
    >
      {children}
    </V1Row>
  );
}

/* Хук для сцен, где строку открывает щелчок в кадре: раскрыть строку `id` в ближайшем списке. */
export function useOpenV1Row() {
  const layers = useV1Layers();
  return (id) => {
    if (layers && layers.openId !== id) layers.toggle(id);
  };
}
