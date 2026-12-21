import {
  cloneElement,
  createElement,
  useEffect,
  useRef,
  useState,
} from "react";
import { CaretDown, CaretRight, Check, WeaponModelGlyph } from "../../../../ui/icons.jsx";
import Button from "../../../../ui/Button.jsx";
import Checkbox from "../../../../ui/Checkbox.jsx";
import SelectionMark from "../../../../ui/SelectionMark.jsx";
import { tr } from "../../../../../locales/ui.js";
import { ROW_ART_PX } from "../../../../../utils/cover-thumb.js";
import { useTileThumb } from "../../../../../utils/tile-thumb.js";
import { partFace, partIcon } from "../part-face.jsx";
import { componentGroupTitle, focusedKey, useComponentEntries } from "../ModContents.jsx";
import { InstallAll } from "../MappingSet.jsx";
import { mappingSetWords } from "../../../../../features/catalog/mapping-sets.js";
import { RowPen, RowPlay, RowStudio } from "./WideRowButtons.jsx";
import { gunTitle, stageIndexOf } from "./wide-model.js";
import useWholeRows from "./use-whole-rows.js";

/*
 * Панель компонентов карточки «Пульт» (ганпак, редукс, пак звуков): заголовок с «10 · отмечено 10», строки — превью 62×35, название и семейство, карандаш (где он есть) и
 * тумблер. Нажатие на строку показывает её кадр на сцене (у части редукса без кадра, но с предпросмотром, открывает предпросмотр); строка кадра на сцене подсвечена. Панель
 * занимает остаток высоты правой колонки и листается внутри. Строки — те же записи, что в окне «Компоненты» (`useComponentEntries`): у редукса отметка — настоящий выбор
 * частей (`useComponentChoice`: выключенная часть при установке пропускается), у ганпака — галочки стволов (`gunSelection`), у пака звуков — галочки звуков (`soundSelection`).
 * Большого окна «Компоненты» у редукса нет (20.12.2026): всё, что умело оно, — в меню «Изменить» строки (`PartRowTools`, `ComponentChoiceActions`); у ганпака и пака звуков значок окна стоит в заголовке панели.
 */

/* Картинка строки — прямоугольник с малым углом по токену, не овал и не плашка (владелец, 22.11.2026: «Не надо закруглять их»). Вырезанный ствол — кадр модели на прозрачном
   фоне, как он стоит: без плиты и без обложки пака. У части без картинки — тот же прямоугольник со значком вида внутри.
   Пустого места нет (слово владельца «пустое не оставлять»): пока картинка не пришла или не придёт вовсе, в ячейке стоит спокойный значок вида; картинка встаёт поверх, когда
   загрузилась, значок в тот же кадр уходит — мигания нет. Грузится сразу, не лениво: диагностика 22.11.2026 показала, что `loading="lazy"` внутри панели не стартует (все 10 картинок
   стояли «не загружены» 24 с, после `eager` пришли за секунды); картинки строк — мелкие превью, строк десятки, а не сотни. */
function RowArt({ face, hint = "" }) {
  const src = useTileThumb(face.cover || "", ROW_ART_PX);
  const image = useRef(null);
  const [shown, setShown] = useState(false);
  /* Значок уходит, только когда картинка ЗАГРУЖЕНА И РАСКОДИРОВАНА (`decode()`): иначе между «пришла» и «нарисована» ячейка на миг пуста. Без `decode` (тесты) — сразу. */
  const reveal = (node) => {
    if (!node) return;
    if (typeof node.decode !== "function") {
      setShown(node.complete !== false);
      return;
    }
    if (!(node.complete && node.naturalWidth > 0)) {
      setShown(false);
      return;
    }
    node.decode().then(
      () => setShown(true),
      () => setShown(false),
    );
  };
  useEffect(() => {
    // Картинка могла прийти из кэша раньше, чем React повесил `onLoad`.
    reveal(image.current);
  }, [src]);
  return (
    <span
      className={`xw-row-art${face.fit === "contain" ? " is-contain" : ""}${src && shown ? " is-shown" : ""}`}
      title={hint || undefined}
      aria-hidden="true"
    >
      {!(src && shown) && face.media}
      {src && (
        <img
          ref={image}
          src={src}
          alt=""
          data-photo=""
          draggable="false"
          loading="eager"
          decoding="async"
          fetchPriority="low"
          onLoad={(event) => reveal(event.currentTarget)}
          onError={() => setShown(false)}
        />
      )}
    </span>
  );
}

/* Строка панели «Состав» (макет владельца 21.11.2026): флажок слева, картинка, название и вид под ним, справа кнопка («Изменить», ▶). Выключенная часть — пунктиром и словами «Выключено, останется как в игре». */
function Row({ row, selected, canShow, onShow, preview }) {
  const previewable = Boolean(preview?.can(row.key));
  const { check } = row;
  const off = Boolean(check) && !check.checked;
  const act = canShow
    ? onShow
    : previewable
      ? () => preview.open(row.key)
      : undefined;
  const copy = (
    <>
      <b title={[row.fullName, row.meta].filter(Boolean).join(" — ") || undefined}>{row.title}</b>
      {(off || row.sub) && (
        <small>{off ? tr("Выключено, останется как в игре") : row.sub}</small>
      )}
    </>
  );
  return (
    <li
      className={`xw-row xw-comp${off ? " is-off" : ""}${row.installed ? " is-installed" : ""}${selected ? " is-selected" : ""}`}
      data-row={row.key}
    >
      {row.separate ? null : check ? (
        <span className="xw-comp-check" title={check.hint || undefined}>
          <Checkbox
            ariaLabel={check.label}
            checked={check.checked}
            disabled={check.disabled}
            onChange={check.onChange}
          />
        </span>
      ) : (
        <span className="xw-comp-check is-fixed" aria-hidden="true">
          <SelectionMark on />
        </span>
      )}
      {row.face && <RowArt face={row.face} hint={row.hint} />}
      {act ? (
        <button
          type="button"
          className="xw-row-name is-pick"
          aria-pressed={selected}
          title={previewable && !canShow ? tr("Предпросмотр") : undefined}
          onClick={act}
        >
          {copy}
        </button>
      ) : (
        <span className="xw-row-name">{copy}</span>
      )}
      {row.installed && (
        <Check
          className="xw-row-mark"
          weight="bold"
          aria-label={tr("Установлено")}
        />
      )}
      {row.play}
      {row.pen}
      {row.menu}
    </li>
  );
}

/* Картинки стволов — все или ни одной (владелец, 22.11.2026): у каждого ствола пака есть снятая модель — стоят у всех, на прозрачном фоне; нет хотя бы у одного — строки без
   картинок вовсе, а не вперемешку с пустыми местами и обложкой пака. */
const gunFaceOf = (row) => {
  const face = partFace(row.mod);
  return row.weapon?.render && face.cover
    ? {
        ...face,
        fit: "contain",
        media: createElement(WeaponModelGlyph, { weight: "regular" }),
      }
    : null;
};

// Строки ганпака: ствол — его имя и вид; тумблер есть, пока в паке достаточно стволов, которые ставятся отдельно.
export function gunRows(view, selection, onToggleGun, pen) {
  const faces = selection.rows.map(gunFaceOf);
  const withArt = faces.every(Boolean);
  return selection.rows.map((row, index) => {
    const title = gunTitle(row, view.mod.name);
    return {
      key: row.id,
      face: withArt ? faces[index] : null,
      title,
      sub: row.weapon.look || "",
      installed: view.parts.installed.includes(row.id),
      pen: pen ? pen(row, title) : null,
      check: selection.toggles
        ? {
            checked: row.on,
            disabled: row.locked,
            hint: row.locked ? tr("Ставится только с паком") : "",
            label: `${tr("Ставить")}: ${title}`,
            onChange: (on) => onToggleGun(row.id, on),
          }
        : null,
    };
  });
}

/* Строка без выбора по компоненту (нет слота): то же «Изменить» с остальным меню строки. */
function RowTray({ tools }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" className={`xw-comp-btn${open ? " is-active" : ""}`} aria-expanded={open} onClick={() => setOpen((now) => !now)}>
        {tr("Изменить")}
      </Button>
      {open && (
        <div className="xw-comp-tray" role="group" aria-label={tr("Заменить компонент")}>
          {tools}
        </div>
      )}
    </>
  );
}

/* Строки редукса: записи вида «Компоненты» без развёрнутых групп. Отдельные моды того же поста (ганпак к редуксу; сборка их не ставит) стоят в конце без галочки, «Отдельно от сборки»:
   прежде их можно было открыть и поставить только в большом окне «Компоненты», которого у редукса больше нет. */
function reduxRows(built, separate) {
  const rows = built.entries.map((entry) => ({
    separate: separate.has(entry.key),
    key: entry.key,
    face: entry.face,
    title: entry.title,
    fullName: entry.fullName || "",
    /* Откуда кадр (мини-карту под полосами рисует Astral): слово только в подсказке у картинки строки, подписи на кадре нет (CLAUDE.md, «Что показывать нельзя»). */
    hint: entry.hint || "",
    /* Что за строка, когда это не ясно из названия («Остальные файлы» — файлы автора без своего раздела): подсказкой у названия; у отдельных частей слова уже во второй строке. */
    meta: separate.has(entry.key) ? "" : entry.meta || "",
    /* Замена и отключение видны в строке: «Заменён частью другой сборки · …», «Отключён: …». Иначе вторая строка — только размер (владелец 16.12.2026: слово вида
       под именем было чужим — «Зоны · 377 КБ» у звуков и оптимизации, «Маппинг · 32 МБ» у кусков маппинга; у строк, названных видом, его и так нет). */
    sub: separate.has(entry.key)
      ? [entry.meta, entry.weight].filter(Boolean).join(" · ")
      : entry.note || [entry.aside, "weight" in entry ? entry.weight : entry.sub].filter(Boolean).join(" · ") || null,
    installed: Boolean(entry.installed),
    /* «Изменить» открывает меню строки: заменить часть, править, а ещё открыть, поставить только её, версии, слой (`rowTools`, `PartRowTools`) — всё, что умело большое окно «Компоненты». */
    menu: entry.menu ? (
      cloneElement(entry.menu, { menu: "tray", tools: entry.rowTools || null })
    ) : entry.rowTools ? (
      <RowTray tools={entry.rowTools} />
    ) : entry.onOpen ? (
      <Button variant="secondary" size="sm" className="xw-comp-btn" onClick={entry.onOpen}>
        {entry.openLabel || tr("Открыть")}
      </Button>
    ) : null,
    group: entry.group || "",
    mappingSet: entry.mappingSet || null,
    check: entry.check
      ? {
          checked: entry.check.checked,
          disabled: false,
          hint: "",
          label: entry.check.label,
          onChange: entry.check.onChange,
        }
      : null,
  }));
  return [...rows.filter((row) => !row.separate), ...rows.filter((row) => row.separate)];
}

/*
 * Группы строк (интерьеры, куски маппинга, 16.12.2026): перед первой строкой группы — заголовок «Маппинг · 6 частей» со стрелкой и галочкой «все сразу», строки группы
 * видны, пока она раскрыта. У маппинга в заголовке ещё «Поставить весь маппинг» значком. Счёт «N из M» идёт по строкам, а не по заголовкам.
 */
export function withGroupHeads(rows, { opened, onToggle, language, parts }) {
  const out = [];
  rows.forEach((row, index) => {
    if (row.group && rows[index - 1]?.group !== row.group) {
      const members = rows.filter((one) => one.group === row.group);
      const checks = members.map((one) => one.check).filter(Boolean);
      const title = componentGroupTitle(row.group, members.length, language);
      out.push({
        key: `group:${row.group}`,
        head: true,
        group: row.group,
        title,
        opened: opened.has(row.group),
        onToggle: () => onToggle(row.group),
        check: checks.length
          ? { checked: checks.every((one) => one.checked), mixed: checks.some((one) => one.checked), disabled: false, hint: "", label: title, onChange: (on) => checks.forEach((one) => one.onChange(on)) }
          : null,
        tools:
          row.mappingSet && parts ? (
            <InstallAll pieces={row.mappingSet} parts={parts} words={mappingSetWords(language)} compact />
          ) : null,
      });
    }
    if (!row.group || opened.has(row.group)) out.push(row);
  });
  return out;
}

function GroupHead({ row }) {
  const { check } = row;
  return (
    <li className="xw-row xw-comp xw-group" data-row={row.key} data-group={row.group}>
      {check ? (
        <span className="xw-comp-check">
          <Checkbox ariaLabel={check.label} checked={check.checked} mixed={check.mixed} onChange={check.onChange} />
        </span>
      ) : null}
      <button type="button" className="xw-row-name is-pick xw-group-head" aria-expanded={row.opened} onClick={row.onToggle}>
        {row.opened ? <CaretDown weight="bold" aria-hidden="true" /> : <CaretRight weight="bold" aria-hidden="true" />}
        <b>{row.title}</b>
      </button>
      {row.tools}
    </li>
  );
}

function Rows({ rows, items, current, onShow, preview, focusKey = "" }) {
  /* Список листается внутри панели: в покое нижняя строка видна целиком, до подвала — зазор. */
  const list = useRef(null);
  useWholeRows(list, ":scope > li", [rows.length]);
  /* Вернулись из каталога («Из каталога», `use-pick-return.js`): панель открывается на строке слота, который только что заменили. */
  useEffect(() => {
    if (!focusKey) return;
    const row = [...(list.current?.children ?? [])].find((one) => one.dataset.row === focusKey);
    row?.scrollIntoView?.({ block: "nearest" });
  }, [focusKey]);
  return (
    <ul className="xw-rows" role="list" ref={list}>
      {rows.map((row) =>
        row.head ? (
          <GroupHead key={row.key} row={row} />
        ) : (
        <Row
          key={row.key}
          row={row}
          selected={
            current === `part:${row.key}` || current === `weapon:${row.key}`
          }
          canShow={stageIndexOf(items, row.key) >= 0}
          onShow={() => onShow(row.key)}
          preview={preview}
        />
        ),
      )}
    </ul>
  );
}

function Panel({ title, rows, items, current, onShow, preview, focusKey = "", children }) {
  return (
    <section className="xw-card xw-components" aria-label={title}>
      <Rows
        rows={rows}
        items={items}
        current={current}
        onShow={onShow}
        preview={preview}
        focusKey={focusKey}
      />
      {children}
    </section>
  );
}

/** Панель ганпака: строки и «обвесы и звуки — только целым паком» при неполном выборе. */
export function GunComponents({
  view,
  selection,
  items,
  current,
  onToggleGun,
  onShow,
  pen,
}) {
  const rows = gunRows(view, selection, onToggleGun, pen);
  return (
    <Panel
      title={tr("Компоненты ганпака")}
      rows={rows}
      items={items}
      current={current}
      onShow={onShow}
    >
      {selection.toggles && !selection.all && (
        <p className="xw-components-note">
          {tr("Обвесы и звуки пака ставятся только целым паком")}
        </p>
      )}
    </Panel>
  );
}

/** Панель редукса и тумблер «Оставить мой таймцикл» (выключает компонент «Таймцикл»: он при установке пропускается). */
export function ReduxComponents({
  view,
  items,
  current,
  onShow,
  onPreview,
  onEntries,
  onCounts,
}) {
  const built = useComponentEntries(view);
  /* Раскрытые группы строк: в покое свёрнуты. */
  const [opened, setOpened] = useState(() => new Set());
  const toggleGroup = (id) =>
    setOpened((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  // Записи панели уходят карточке, а с ними сколько частей включено из скольких: «Установить 7 из 8» в шапке и внизу панели «Состав».
  useEffect(() => {
    if (!built) return;
    onEntries?.(built.entries);
    const separate = new Set(
      built.shown.filter((tile) => tile.separate).map((tile) => tile.mod.id),
    );
    const rows = reduxRows(built, separate).filter((row) => !row.separate);
    onCounts?.({
      total: rows.length,
      marked: rows.filter((row) => !row.check || row.check.checked).length,
    });
  });
  if (!built) return null;
  const separate = new Set(
    built.shown.filter((tile) => tile.separate).map((tile) => tile.mod.id),
  );
  const rows = withGroupHeads(reduxRows(built, separate), { opened, onToggle: toggleGroup, language: view.language, parts: view.parts });
  /* Тумблера «Оставить мой таймцикл» в панели больше нет (владелец, 22.11.2026: без переключателей): то же делает флажок строки «Таймцикл». */
  return (
    <Panel
      title={tr("Части редукса")}
      rows={rows}
      items={items}
      current={current}
      onShow={onShow}
      preview={onPreview}
      focusKey={focusedKey(built.shown, view.pickedSlot)}
    >
      {built.overlays}
    </Panel>
  );
}

/** Строки пака звуков: оружие, длина выстрела, ▶, карандаш в студию звука на этом стволе, галочка. `facts(item)` — `soundRowFacts`, `selection` — `soundSelection`. */
function soundRows({ selection, onToggle, play, pen }) {
  /* Как у стволов: картинки стоят у всех звуков пака или нет ни у одного. */
  const withArt = selection.rows.every((row) => row.facts.picture);
  return selection.rows.map((row) => {
    const { item, facts } = row;
    const Icon = partIcon(item.part);
    return {
      key: row.id,
      face: withArt
        ? {
            cover: facts.picture,
            fit: "contain",
            media: createElement(Icon, { weight: "regular" }),
          }
        : null,
      title: <span data-no-translate="">{facts.name}</span>,
      sub: facts.length || "",
      installed: false,
      play: facts.url ? play(facts) : null,
      pen: pen(item, facts),
      check: selection.toggles
        ? {
            checked: row.on,
            disabled: false,
            hint: "",
            label: `${tr("Ставить")}: ${facts.name}`,
            onChange: (on) => onToggle(row.id, on),
          }
        : null,
    };
  });
}

/** Панель пака звуков. */
export function SoundComponents({
  selection,
  items,
  current,
  onToggle,
  onShow,
  play,
  pen,
}) {
  const rows = soundRows({ selection, onToggle, play, pen });
  return (
    <Panel
      title={tr("Звуки мода")}
      rows={rows}
      items={items}
      current={current}
      onShow={onShow}
    />
  );
}

export { RowPen, RowPlay, RowStudio };
