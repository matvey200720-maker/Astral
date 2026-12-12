/*
 * Галерея вариантов внутри раскрытой строки V1 (круг 2, правка 2): первая плитка — «+ Своя» (своя модель, текстура, рисунок, звук),
 * дальше готовые варианты картинками. Картинки настоящие — их даёт редактор (кадр окна, CDN, обложка каталога); плитка без картинки
 * показывает значок (`icon`). Список полный, без «Показать ещё»: длинный — прокручивает панель.
 *
 * Своя картинка места (слово владельца 10.12, альфа 154, п. 5 — правило всех мастерских; эталон — «Лого», кадр
 * alpha154-fb-11: «Вот такую реализацию оставляем… это как раз идеально»): плитки «+ Своя картинка» (первая, сама открывает
 * выбор файла) · «Как в игре» («Без лого») · загруженная картинка с её именем, выбрана. Своя картинка у места одна: загрузил
 * другую — плитка своей картинки меняется на новую (прежнюю запись убирает студия, `workshop-studio/own-assets.js`). У своей
 * картинки в углу корзинка (видна при наведении и с клавиатуры): нажал — убрано сразу, без вопроса, выбор — на «Как в игре».
 *
 * «Загрузить своё» (слово владельца 10.12 — правило всех мастерских; ведущая 11.12 после переписи альфы 155: «слово одно»): у плитки,
 * что грузит своё — файл (`upload`), вещь из игры, свою модель или вещь (`own` с такой подписью), — надпись одна, «Загрузить своё»,
 * а что именно грузится — второй строкой мелко («картинка», «из игры», «модель»). Подпись мастерской сводится к этому слову
 * (`v1LoadKind`); подпись без пары («Читаем…») встаёт второй строкой как есть. Плитки своего значения («+ Свой цвет», «+ Свой размер»,
 * «+ Свой текст») ничего не грузят и остаются со своей подписью.
 *
 * Вещь в плитке — целиком (слово владельца 10.12, альфа 154, п. 15: «модели вылазят за плитку или обрезаны»): снимок модели,
 * ствола, вещи вписывается по габаритам с полями (`fit="contain"`, по умолчанию). Заливать плитку целиком (`fit="cover"`) — только
 * узору и текстуре, которые и так бесконечны. Плитку, где вещь обрезана или вылезла за рамку, ловит `__astralAudit` (`tile-overflow`).
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { tr, useTr } from "../../../locales/ui.js";
import { Check, Plus, Trash } from "../icons.jsx";
import {
  V1SyllableMeasure,
  V1Syllables,
  measureV1Syllables,
} from "./V1Syllables.jsx";
import "./v1.css";

const cx = (...parts) => parts.filter(Boolean).join(" ");
const textOf = (value) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

/*
 * Мерка подписей последней галереи окна по размеру плитки (`md` / `lg`). Соседняя галерея той же панели — та же строка подписи и тот же
 * шрифт, поэтому первая отрисовка новой галереи берёт её готовой. Раньше каждая галерея мерила себя в слоевом эффекте: `clientWidth` и
 * `getComputedStyle` посреди фиксации досчитывали стиль и раскладку всех плиток разом, а сама мерка тут же вызывала вторую отрисовку всех
 * плиток (профиль 12.12.2026, студия звуков ×4: `measureV1Syllables` — 126 мс на «раскрыть» строку «Всё сразу», 162 мс на строку ствола).
 * С меркой в руках галерея не меряет сама: её проверит наблюдатель размера сразу после первой раскладки, когда та уже посчитана (дёшево), и,
 * если ширина другая, поправит ещё до отрисовки (`flushSync`). Мерки нет (первая галерея окна, галерея скрыта) — меряет по-старому.
 */
const lastMeasures = new Map();
const sameMeasure = (a, b) =>
  a?.room === b?.room && a?.family === b?.family && a?.size === b?.size;

/* Подписи плиток «своё», что грузят, → слово второй строки. Строки — литералами для словаря; считается при отрисовке (язык мог смениться).
   Подпись со строчной («своя картинка» у скалолазания, завода, групповых меток; «своя эмблема» у животных) — та же плитка: перевод у неё
   свой, поэтому пара записана обоими видами, а не сравнением без регистра. */
const loadKinds = () => [
  [[tr("Своя картинка"), tr("своя картинка")], tr("картинка")],
  [[tr("Свой из игры")], tr("из игры")],
  [[tr("Своя модель")], tr("модель")],
  [[tr("Своя вещь")], tr("вещь")],
  [[tr("Свой узор из картинки")], tr("узор")],
  [[tr("Своя эмблема"), tr("своя эмблема")], tr("эмблема")],
];

/**
 * Что грузит плитка «своё»: слово второй строки под «Загрузить своё» или null (плитка ничего не грузит — «+ Свой цвет»).
 * `upload` — плитка выбора файла: грузит всегда; её подпись без пары встаёт как есть, без подписи — «картинка».
 */
export function v1LoadKind(label, { upload = false } = {}) {
  const text = textOf(label);
  const known = loadKinds().find(([said]) => said.includes(text));
  if (known) return known[1];
  if (!upload) return null;
  return text && text !== tr("Загрузить своё") ? text : tr("картинка");
}

/* Лицо плитки «Загрузить своё»: «+» и надпись — в пунктирной рамке, что грузится — подписью плитки. Рамка малой плитки
   (от 66 px) узкая (кадр ведущей 11.12, uk «Завантажити»): длинное слово ломается только по слогу с дефисом (V1Syllables).
   Надпись в рамке — полужирная (650) и уже подписи на рамку с полями (`FRAME_INSET`), подпись того, что грузится, — 500. */
const FRAME_INSET = 7;
function LoadFace({ kind }) {
  return (
    <>
      <span className="ui-v1-tile-image" aria-hidden="true">
        <Plus />
        <b className="ui-v1-tile-load">
          <V1Syllables
            text={tr("Загрузить своё")}
            weight={650}
            inset={FRAME_INSET}
          />
        </b>
      </span>
      <span className="ui-v1-tile-name" aria-hidden="true">
        <V1Syllables text={kind} weight={500} />
      </span>
    </>
  );
}

const loadLabel = (kind) => tr("Загрузить своё: {0}").replace("{0}", kind);

function TileImage({ image, icon }) {
  if (typeof image === "string" && image)
    return (
      <img
        src={image}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
      />
    );
  if (image) return image;
  return icon || null;
}

/**
 * Галерея.
 * - `label` — подпись над плитками («Отделка», «Модель», «Цвет неба»); `note` — справа серым («узоры (18)»).
 * - `items`: `[{ id, label, image (адрес или узел), icon, title, badge, disabled, fit }]`; `value` — id выбранной; `onChange(id)`.
 * - `fit`: `"contain"` (вещь целиком, с полями; по умолчанию) или `"cover"` (узор, текстура заливают плитку); у плитки — своё `fit`.
 * - `own`: `{ label, onClick, title, disabled }` — первая плитка «+ Своя»; `null` — без неё. Подпись по умолчанию «Своя». Подпись того,
 *   что грузится («Свой из игры», «Своя модель», «Своя вещь»), делает её плиткой «Загрузить своё» (`v1LoadKind`).
 * - `upload`: `{ onFiles(files), accept = "image/*", label = "Своя картинка", kind, title, disabled }` — первая плитка «Загрузить
 *   своё»: сама открывает выбор файла и отдаёт выбранный файл (`[File]`); `kind` — что грузится второй строкой (без него — из
 *   `label`, по умолчанию «картинка»). Свой выбор (окно системы) — `onPick()` вместо
 *   `onFiles`. С `upload` плитка `own` не рисуется (`own` — та же плитка, когда выбор файла у редактора свой).
 * - `mine`: `{ id, label, image, title }` — своя картинка места (одна; её имя — подпись плитки). Встаёт сразу за «Как в игре»
 *   (`stockId`), без него — сразу за «+». `onRemove(id, { wasSelected, fallback })` — корзинка в углу. Убрали выбранную —
 *   лучше сбросить выбор на `fallback` той же правкой, что убирает файл. Не сбросили — галерея позовёт `onChange(fallback)`
 *   сама, но не тем же тактом, а когда картинка ушла из `mine` (иначе второй вызов собрался бы из старых props и вернул
 *   удалённое — находка design-hud 10.12). `stockId` по умолчанию — первый из `items`. Список (`[…]`) тоже принимается, но у
 *   места своя картинка одна.
 * - `size`: `"md"` (плитка от 66 px) или `"lg"` (от 88 px).
 */
export function V1Gallery({
  label = null,
  note = null,
  items = [],
  value,
  onChange,
  own = null,
  upload = null,
  mine = null,
  onRemove,
  stockId,
  size = "md",
  fit = "contain",
  className = "",
}) {
  useTr();
  const ownLabel = own ? own.label || tr("Своя") : null;
  const ownKind = own ? v1LoadKind(ownLabel) : null;
  const galleryRef = useRef(null);
  const refocus = useRef(null);
  const pending = useRef(null);
  const fallback = stockId !== undefined ? stockId : items[0]?.id;
  const pictures = [].concat(mine || []).filter(Boolean);
  const stockAt = items.findIndex((item) => item.id === fallback);
  const head = items.slice(0, stockAt + 1);
  const tail = items.slice(stockAt + 1);
  /* Ширина строки подписи и её шрифт — для переносов по слогам только у слов шире строки (V1Syllables). Мерка соседней галереи — сразу
     (`lastMeasures`), иначе мерим до кадра; заново — когда меняется ширина галереи (колонки `1fr` растут с панелью). */
  const [measure, setMeasure] = useState(() => lastMeasures.get(size) ?? null);
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const shown = useRef(measure);
  shown.current = measure;
  useLayoutEffect(() => {
    const gallery = galleryRef.current;
    if (!gallery) return undefined;
    const take = (urgent) => {
      const next = measureV1Syllables(gallery);
      if (next) lastMeasures.set(sizeRef.current, next);
      /* Та же мерка, что на экране, — перерисовывать нечего (и принудительный сброс очереди не нужен). */
      if (sameMeasure(shown.current, next)) return;
      if (urgent) flushSync(() => setMeasure(next));
      else setMeasure(next);
    };
    const inherited = lastMeasures.has(sizeRef.current);
    if (!inherited) take(false);
    /* Шрифт подгрузился после мерки — перемерить слова тем же шрифтом (холст до загрузки меряет запасным). Событием, а не
       `document.fonts.ready`: чтение `ready` у загруженных шрифтов принудительно пересчитывает стили (профиль студии звуков ×4:
       `get ready` 97 мс на раскрытии «Всё сразу», 59 мс — на строке), а решённый `ready` ещё и тут же перерисовывал все плитки
       впустую и не ловил шрифт, который начнёт грузиться после первой раскладки. */
    let live = true;
    const fontSet = document.fonts;
    const refont = () => {
      if (live) setMeasure((last) => (last ? { ...last } : last));
    };
    fontSet?.addEventListener?.("loadingdone", refont);
    /* Наблюдатель зовёт сразу после первой раскладки: у галереи с чужой меркой это проверка, и поправка идёт до отрисовки. */
    let first = inherited;
    const watch =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            take(first);
            first = false;
          })
        : null;
    watch?.observe(gallery);
    return () => {
      live = false;
      fontSet?.removeEventListener?.("loadingdone", refont);
      watch?.disconnect();
    };
  }, []);
  /* После удаления фокус встаёт на плитку на том же месте (или на предыдущую), а не теряется. */
  useEffect(() => {
    if (refocus.current === null) return;
    const tiles = galleryRef.current?.querySelectorAll(".ui-v1-tile") || [];
    (tiles[refocus.current] || tiles[tiles.length - 1])?.focus?.();
    refocus.current = null;
  }, [pictures.length]);
  /* Выбранную убрали, а редактор выбор не сбросил: сбрасываем на «Как в игре», когда картинка ушла из props, — уже из свежих. */
  useEffect(() => {
    const wait = pending.current;
    if (!wait || pictures.some((picture) => picture.id === wait.id)) return;
    pending.current = null;
    if (value === wait.id) onChange?.(wait.fallback);
  });
  const remove = (id, event) => {
    const tiles = [
      ...(galleryRef.current?.querySelectorAll(".ui-v1-tile") || []),
    ];
    const tile =
      event.currentTarget.parentElement?.querySelector(".ui-v1-tile");
    refocus.current = Math.max(0, tiles.indexOf(tile));
    const wasSelected = id === value;
    pending.current =
      wasSelected && fallback !== undefined && fallback !== id
        ? { id, fallback }
        : null;
    onRemove?.(id, { wasSelected, fallback });
  };
  const tile = (item, extra = "") => {
    const on = value !== undefined && item.id === value;
    const name = textOf(item.label);
    /* Подпись режется после второй строки — полное имя всегда в подсказке, и тогда, когда у плитки своё пояснение. */
    const note = textOf(item.title);
    const tip =
      note && name && !note.includes(name) ? `${name}\n${note}` : note || name;
    return (
      <button
        key={item.id}
        type="button"
        className={cx("ui-v1-tile", on && "is-on", extra)}
        aria-pressed={on}
        disabled={item.disabled}
        title={tip || undefined}
        onClick={() => onChange?.(item.id)}
      >
        <span className="ui-v1-tile-image" data-fit={item.fit || fit}>
          <TileImage image={item.image} icon={item.icon} />
          {item.badge ? (
            <span className="ui-v1-tile-badge">{item.badge}</span>
          ) : null}
          {on ? (
            <span className="ui-v1-tile-check" aria-hidden="true">
              <Check />
            </span>
          ) : null}
        </span>
        <span className="ui-v1-tile-name">
          <V1Syllables text={item.label} weight={on ? 650 : undefined} />
        </span>
      </button>
    );
  };
  return (
    <div className={cx("ui-v1-field", className)}>
      {label || note ? (
        <div className="ui-v1-field-head">
          {label ? (
            <span title={textOf(label) || undefined}>{label}</span>
          ) : null}
          {note ? <em title={textOf(note) || undefined}>{note}</em> : null}
        </div>
      ) : null}
      <V1SyllableMeasure.Provider value={measure}>
        <div
          ref={galleryRef}
          className={cx("ui-v1-gallery", `is-${size}`)}
          role="group"
          aria-label={textOf(label) || undefined}
        >
          {upload ? (
            <V1UploadTile upload={upload} />
          ) : own ? (
            <button
              type="button"
              className={cx("ui-v1-tile is-own", ownKind && "is-load")}
              onClick={own.onClick}
              disabled={own.disabled}
              aria-label={ownKind ? loadLabel(ownKind) : undefined}
              title={
                own.title ||
                (ownKind ? loadLabel(ownKind) : textOf(ownLabel)) ||
                undefined
              }
            >
              {ownKind ? (
                <LoadFace kind={ownKind} />
              ) : (
                <>
                  <span className="ui-v1-tile-image" aria-hidden="true">
                    <Plus />
                  </span>
                  <span className="ui-v1-tile-name">
                    + <V1Syllables text={ownLabel} weight={650} />
                  </span>
                </>
              )}
            </button>
          ) : null}
          {head.map((item) => tile(item))}
          {pictures.map((item) => {
            const name = textOf(item.label) || tr("Своя картинка");
            const removeLabel = tr("Удалить: {0}").replace("{0}", name);
            return (
              <div key={item.id} className="ui-v1-tile-slot">
                {tile({ ...item, label: item.label || name }, "is-mine")}
                {onRemove ? (
                  <button
                    type="button"
                    className="ui-v1-tile-trash"
                    aria-label={removeLabel}
                    title={removeLabel}
                    onClick={(event) => remove(item.id, event)}
                  >
                    <span aria-hidden="true">
                      <Trash />
                    </span>
                  </button>
                ) : null}
              </div>
            );
          })}
          {tail.map((item) => tile(item))}
        </div>
      </V1SyllableMeasure.Provider>
    </div>
  );
}

/** Плитка «Загрузить своё»: нажатие открывает выбор файла (или `upload.onPick()`), выбранный файл уходит в `upload.onFiles`. */
export function V1UploadTile({ upload }) {
  useTr();
  const inputRef = useRef(null);
  const kind = upload.kind || v1LoadKind(upload.label, { upload: true });
  const pick = () => {
    if (upload.onPick) upload.onPick();
    else inputRef.current?.click();
  };
  return (
    <>
      <button
        type="button"
        className="ui-v1-tile is-own is-upload is-load"
        onClick={pick}
        disabled={upload.disabled}
        aria-label={loadLabel(kind)}
        title={upload.title || loadLabel(kind)}
      >
        <LoadFace kind={kind} />
      </button>
      {upload.onPick ? null : (
        <input
          ref={inputRef}
          type="file"
          className="ui-v1-upload-input"
          accept={upload.accept ?? "image/*"}
          multiple={upload.multiple === true}
          tabIndex={-1}
          aria-hidden="true"
          hidden
          onChange={(event) => {
            const files = [...(event.target.files || [])];
            event.target.value = "";
            if (files.length) upload.onFiles?.(files);
          }}
        />
      )}
    </>
  );
}
