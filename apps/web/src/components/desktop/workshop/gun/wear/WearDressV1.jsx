import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { sourceLabel } from "@modovik/gun-studio";
import {
  ArrowCounterClockwise,
  ArrowRight,
  Check,
  FloppyDisk,
  FolderOpen,
  Package,
  PaintBrush,
  PencilSimple,
  Plus,
  TShirt,
  Trash,
} from "../../../../ui/icons.jsx";
import Button from "../../../../ui/Button.jsx";
import { APPLY_DONE_MS } from "../../../../ui/EditorActions.jsx";
import SegmentedControl from "../../../../ui/SegmentedControl.jsx";
import TextField from "../../../../ui/TextField.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Fine,
  V1Layers,
  V1ResetBar,
  V1Row,
  V1RowEye,
  V1Syllables,
} from "../../../../ui/v1/index.js";
import { currentUiLanguage, tr, useTr } from "../../../../../locales/ui.js";
import { pluralWord } from "../../../../../plural.js";
import { count, fill, trKey } from "../gun-copy.js";
import { gameSearchNames } from "../clothing-models.js";
import TileImage from "../TileImage.jsx";
import { dataLangOf } from "../../../catalog/data-lang.js";
import {
  filterByGender,
  filterVariants,
  searchVariants,
} from "./wear-slots.js";
import { packPlaceClash } from "./wear-packs.js";
import { activeRowOf, parseRowKey, placeRowsOf, rowKey } from "./wear-rows.js";
import "./wear-dress-v1.css";

/*
 * Мастерская одежды «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/gear/clothing/V1*.png`). Режим «одеть»: вместо колонки слотов слева и панели слота — один список «Что на персонаже».
 *
 * - Строка — место (шапка, очки, верх…) с надетой вещью. Нажал — строка раскрывается вниз: поиск, «Все · Игра · Каталог», галерея «Вещь»
 *   («Загрузить своё» первой, дальше вещи плитками, листаются сами, без «Показать ещё»), галерея «Цвет» (расцветки картинками), «Тонкая
 *   настройка» (кисть — правка вещи, свои цвета, заводской вид). Открыть строку = открыть место в студии (`onOpenSlot`):
 *   персонаж в кадре тот же, сцена не пересобирается.
 * - «⋯» строки: Цвет (раскрыть её цвета) · Вернуть как было (правки вещи) · Удалить (снять с персонажа).
 * - «Всё сразу» сверху: весь комплект — снять всё, сохранить весь комплект, установить комплект.
 * - «Добавить вещь или аксессуар» — карточка над списком: «Место игры» (места, что ещё свободны) и «Ещё одна замена» (занятые места:
 *   олимпийка и водолазка — обе «Верх», венок вместо цепочки и рожки — оба «Аксессуары»; альфа 154, п. 16). У места с несколькими
 *   заменами — строка на замену (`wear-rows.js`): раскрыта и на персонаже выбранная, что заменить в игре — у каждой своё в окне комплекта.
 * - «Сохранить как пак» внизу — карточка пака: каждая вещь на своё место, имя, «Сохранить пак»; ниже — сохранённые паки: «Надеть и
 *   поставить» (вещи пака встают на персонажа и уходят в «Установить комплект» с запомненными местами) и «Удалить пак».
 *
 * Ставит вещи студия тем же путём, что «Применить» (`installOutfit`), движок установки пак не трогает. Прежняя панель слота — `WearSlotPanel.jsx`.
 */

const FIRST = 24;
const MORE = 24;
const HOVER_WARM_MS = 120;
const EMPTY = new Map();

const cx = (...parts) => parts.filter(Boolean).join(" ");

/* Подписи сравниваются без регистра и «ё»: «Левая рука» и «левая рука» — одно и то же. */
const fold = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е");

/* «+ Своя тату» — первой плиткой сетки тату (`WearTattoosV1`): кисть, эмблема или надпись прямо на теле. `onAdd(раздел)` — своя тату новой строкой
   тела (слово владельца 11.12.2026: «моя татуировка добавится, я её могу удалить»). */
const ownTattoo = (onAdd) => ({
  label: tr("Своя тату"),
  hint: tr("кистью на теле"),
  title: tr("Своя тату: нарисовать на теле кистью, эмблемой или надписью"),
  onClick: (section) => onAdd(section),
});

/*
 * Строка «Тела персонажа» (слово владельца 11.12.2026): глаз — показать или спрятать (спрятанное не уходит и в игру), карандаш — дорисовать своё
 * в редакторе росписи, «Вернуть как было» — у тату со своим поверх, корзинка — снять. Скрытая строка приглушена, плашки «скрыто» нет.
 */
function BodyRow({ item, onBody }) {
  const name = item.title;
  const named = (words) => fill(tr(words), { name });
  return (
    <li className={item.visible === false ? "is-off" : undefined}>
      {onBody.onVisible ? (
        <V1RowEye
          visible={item.visible !== false}
          name={name}
          onChange={(next) => onBody.onVisible(item.key, next)}
        />
      ) : null}
      <span>
        <b lang={dataLangOf(name)} title={name}>
          {name}
        </b>
        {/* Своя тату кистью зовётся частью тела: «Левая рука / Левая рука» — подпись не повторяет имя. */}
        {item.zone && fold(item.zone) !== fold(name) ? (
          <small>
            {item.over ? `${item.zone} · ${tr("своё поверх")}` : item.zone}
          </small>
        ) : item.over ? (
          <small>{tr("своё поверх")}</small>
        ) : null}
      </span>
      {onBody.onEditRow ? (
        <Button
          variant="ghost"
          size="sm"
          icon={<PencilSimple />}
          aria-label={named("Дорисовать: {name}")}
          title={named("Дорисовать: {name}")}
          onClick={() => onBody.onEditRow(item.key)}
        />
      ) : null}
      {item.over && onBody.onResetRow ? (
        <Button
          variant="ghost"
          size="sm"
          icon={<ArrowCounterClockwise />}
          aria-label={named("Вернуть как было: {name}")}
          title={named("Вернуть как было: {name}")}
          onClick={() => onBody.onResetRow(item.key)}
        />
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        icon={<Trash />}
        aria-label={named("Снять с тела: {name}")}
        title={named("Снять с тела: {name}")}
        onClick={() => onBody.onRemove(item.key)}
      />
    </li>
  );
}

/* «6 вещей» на персонаже: слова свои, как в окне комплекта (`WearOutfitDialog.jsx`) — ключ «вещь|вещи|вещей» словаря значит «вещь сервера». */
const ITEM_WORDS = Object.freeze({
  ru: ["вещь", "вещи", "вещей"],
  uk: ["річ", "речі", "речей"],
  en: ["item", "items", "items"],
  de: ["Teil", "Teile", "Teile"],
  pl: ["przedmiot", "przedmioty", "przedmiotów"],
  fr: ["article", "articles", "articles"],
});
const itemsText = (amount) =>
  `${amount} ${pluralWord(amount, ITEM_WORDS[currentUiLanguage()] ?? ITEM_WORDS.ru)}`;

/** Картинка плитки: снимок вещи, пока его нет — силуэт (`aria-busy`), не прочиталась — силуэт с причиной. */
function Picture({ item, thumbs, failure }) {
  const picture = item.preview || thumbs.get(item.id);
  if (picture)
    return (
      <TileImage
        key={picture}
        src={picture}
        blank={({ retrying }) => (
          <span
            className="wear-v1-blank"
            aria-busy={retrying ? "true" : undefined}
          >
            <TShirt weight="duotone" />
          </span>
        )}
      />
    );
  return (
    <span
      className={cx("wear-v1-blank", failure && "is-failed")}
      aria-busy={failure ? undefined : "true"}
      title={failure || undefined}
    >
      <TShirt weight="duotone" />
    </span>
  );
}

/**
 * Галерея вещей места: «Загрузить своё» первой (общая плитка мастерских V1, правило владельца 10.12: надпись одна, что грузится —
 * второй строкой, «вещь»; .glb с ПК — в подсказке), вещи плитками. Видимые — сразу, следующие подгружаются, когда низ галереи доехал до края
 * панели (без «Показать ещё»). Снимки просит только для показанных плиток; мышь задержалась на плитке — вещь готовится заранее.
 */
/* «Загрузить своё»: «+» и надпись — в пунктирной рамке, что грузится (`own.kind`, «вещь») — подписью плитки, как у `V1Gallery`. */
function LoadTile({ own }) {
  const kind = own.kind || tr("вещь");
  const name = tr("Загрузить своё: {0}").replace("{0}", kind);
  return (
    <button
      type="button"
      className="ui-v1-tile is-own is-load"
      onClick={own.onClick}
      disabled={own.disabled}
      aria-label={name}
      title={own.title || name}
    >
      <span className="ui-v1-tile-image" aria-hidden="true">
        <Plus />
        <b className="ui-v1-tile-load">
          <V1Syllables text={tr("Загрузить своё")} />
        </b>
      </span>
      <span className="ui-v1-tile-name" aria-hidden="true">
        <V1Syllables text={kind} />
      </span>
    </button>
  );
}

export function ItemGallery({
  label,
  note,
  items,
  activeId,
  thumbs,
  thumbFailures,
  onNeedThumbs,
  onSelect,
  onHoverItem,
  own,
  picked = null,
  badgeOf = null,
  /* Галочка в углу плитки (вкладка места, альфа 154, п. 17): `added` — вещи, что уже добавлены в пак, `onTick(item, on)` — добавить
     или убрать. Щелчок по самой плитке — что решит звавший (у вкладки места: раскрыть строку вещи или добавить её, `tileChoice`). */
  added = null,
  onTick = null,
  /* Своя вещь (.glb с ПК) — корзина в углу плитки вместо галочки: в пак она не идёт, щелчок открывает её в правке. */
  onRemoveOwn = null,
}) {
  useTr();
  const [limit, setLimit] = useState(FIRST);
  const tail = useRef(null);
  const shown = useMemo(() => items.slice(0, limit), [items, limit]);
  useEffect(() => setLimit(FIRST), [items]);
  useEffect(() => {
    const missing = shown.filter(
      (item) => !item.preview && !thumbs.has(item.id),
    );
    if (missing.length) onNeedThumbs?.(missing);
  }, [shown, thumbs, onNeedThumbs]);
  useEffect(() => {
    const node = tail.current;
    if (
      !node ||
      items.length <= limit ||
      typeof IntersectionObserver !== "function"
    )
      return undefined;
    const watch = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting))
          setLimit((value) => value + MORE);
      },
      { rootMargin: "240px 0px" },
    );
    watch.observe(node);
    return () => watch.disconnect();
  }, [items.length, limit]);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const hover = (item) => {
    window.clearTimeout(timer.current);
    if (item && onHoverItem)
      timer.current = window.setTimeout(() => onHoverItem(item), HOVER_WARM_MS);
  };
  const press = (item) => {
    window.clearTimeout(timer.current);
    if (item && onHoverItem) onHoverItem(item, true);
  };
  return (
    <div className="ui-v1-field wear-v1-gallery">
      <div className="ui-v1-field-head">
        <span title={label}>{label}</span>
        {note ? <em title={note}>{note}</em> : null}
      </div>
      <div className="ui-v1-gallery is-lg" role="group" aria-label={label}>
        {own ? <LoadTile own={own} /> : null}
        {shown.map((item) => {
          const on = picked ? picked.has(item.id) : item.id === activeId;
          const name = tr(item.name);
          const badge = badgeOf ? badgeOf(item) : "";
          const tile = (
            <button
              key={item.id}
              type="button"
              className={cx("ui-v1-tile", on && "is-on")}
              aria-pressed={on}
              aria-label={name}
              title={name}
              onClick={() => onSelect(item)}
              onPointerEnter={
                onHoverItem && !on ? () => hover(item) : undefined
              }
              onPointerLeave={onHoverItem ? () => hover(null) : undefined}
              onPointerDown={
                onHoverItem && !on
                  ? (event) => event.button === 0 && press(item)
                  : undefined
              }
            >
              <span className="ui-v1-tile-image">
                <Picture
                  item={item}
                  thumbs={thumbs}
                  failure={thumbFailures.get(item.id)}
                />
                {badge ? (
                  <span className="ui-v1-tile-badge">{badge}</span>
                ) : null}
                {on && !onTick ? (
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
          if (item.source === "custom" && onRemoveOwn)
            return (
              <div key={item.id} className="wear-v1-pick">
                {tile}
                <button
                  type="button"
                  className="wear-v1-tick is-drop"
                  aria-label={fill(tr("Убрать свою вещь: {name}"), { name })}
                  title={tr("Убрать свою вещь")}
                  onClick={() => onRemoveOwn(item)}
                >
                  <Trash aria-hidden="true" />
                </button>
              </div>
            );
          if (!onTick) return tile;
          const inPack = Boolean(added?.has(item.id));
          return (
            <div key={item.id} className="wear-v1-pick">
              {tile}
              <button
                type="button"
                className={cx("wear-v1-tick", inPack && "is-on")}
                aria-pressed={inPack}
                aria-label={fill(
                  inPack
                    ? tr("Убрать из пака: {name}")
                    : tr("Добавить в пак: {name}"),
                  { name },
                )}
                title={inPack ? tr("Убрать из пака") : tr("Добавить в пак")}
                onClick={() => onTick(item, !inPack)}
              >
                {inPack ? (
                  <Check aria-hidden="true" />
                ) : (
                  <Plus aria-hidden="true" />
                )}
              </button>
            </div>
          );
        })}
      </div>
      {items.length > limit ? (
        <span ref={tail} className="wear-v1-tail" aria-hidden="true" />
      ) : null}
    </div>
  );
}

/** «Тонкая настройка» надетой вещи: кисть (вход в правку), заводской вид, свои цвета деталей с «Вернуть как было». */
export function WearFine({
  defaultOpen = false,
  onEdit = null,
  editDisabled = false,
  onResetFactory = null,
  resetDisabled = false,
  edits = null,
  onRevertEdit = null,
}) {
  useTr();
  return (
    <V1Fine count={2 + (edits?.length || 0)} defaultOpen={defaultOpen}>
      <div className="wear-v1-fine-actions">
        {onEdit ? (
          <Button
            variant="secondary"
            size="sm"
            icon={<PaintBrush />}
            disabled={editDisabled}
            title={tr("Кисть, узор, надпись, прозрачность — правка вещи")}
            onClick={onEdit}
          >
            {tr("Кисть")}
          </Button>
        ) : null}
        {onResetFactory ? (
          <Button
            variant="ghost"
            size="sm"
            icon={<ArrowCounterClockwise />}
            disabled={resetDisabled}
            onClick={onResetFactory}
          >
            {tr("Заводской вид")}
          </Button>
        ) : null}
      </div>
      {edits?.length && onRevertEdit
        ? edits.map((item) => (
            <V1Field
              key={item.name}
              label={item.title}
              value={count(item.layers, trKey("слой|слоя|слоёв"))}
              wide
            >
              <Button
                variant="ghost"
                size="sm"
                icon={<ArrowCounterClockwise />}
                onClick={() => onRevertEdit(item.name)}
              >
                {tr("Вернуть как было")}
              </Button>
            </V1Field>
          ))
        : null}
    </V1Fine>
  );
}

/** Расцветки надетой вещи плитками: у вещи каталога — картинка расцветки или её цвет, у вещи игры — снимок в этой расцветке. */
export function ColourGallery({ colours }) {
  useTr();
  if (!colours?.variants?.length) return null;
  const index = Math.max(
    0,
    colours.variants.findIndex((item) => item.letter === colours.current),
  );
  return (
    <div className="ui-v1-field wear-v1-gallery">
      <div className="ui-v1-field-head">
        <span>{tr("Цвет")}</span>
        <em>
          {fill(tr("Цвет {n} из {total}"), {
            n: index + 1,
            total: colours.variants.length,
          })}
        </em>
      </div>
      <div
        className="ui-v1-gallery is-md"
        role="group"
        aria-label={tr("Расцветки вещи")}
      >
        {colours.variants.map((item, place) => {
          const on = place === index;
          const name = fill(tr("Цвет {n}"), { n: place + 1 });
          const lostNote = item.lost
            ? tr(
                "своей текстуры у этого цвета нет — на модели другая расцветка",
              )
            : "";
          const swatch = /^#[0-9a-f]{3,8}$/i.test(String(item.swatch || ""))
            ? item.swatch
            : "";
          return (
            <button
              key={item.key}
              type="button"
              className={cx(
                "ui-v1-tile",
                on && "is-on",
                item.lost && "is-lost",
              )}
              aria-pressed={on}
              aria-label={lostNote ? `${name}: ${lostNote}` : name}
              title={[name, item.setLabel, lostNote]
                .filter(Boolean)
                .join(" · ")}
              onClick={() => colours.onPick(item.letter)}
            >
              <span
                className="ui-v1-tile-image"
                style={swatch ? { background: swatch } : undefined}
              >
                {item.image ? (
                  <img
                    src={item.image}
                    alt=""
                    draggable="false"
                    loading="lazy"
                    decoding="async"
                  />
                ) : swatch ? null : (
                  <b>{place + 1}</b>
                )}
                {on ? (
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
        })}
      </div>
    </div>
  );
}

/** Картинка строки места: адрес снимка или силуэт. */
export const rowThumb = (image) =>
  image ? (
    <img src={image} alt="" draggable="false" loading="lazy" decoding="async" />
  ) : (
    <span className="wear-v1-blank">
      <TShirt weight="duotone" />
    </span>
  );

const NO_METER = {
  subscribe: () => () => {},
  read: () => null,
  readFailure: () => "",
};

/* «Установлено» держится 1,5 с, как у «Применить» (`EditorActions`). */
function useBriefDone(done) {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!done) {
      setExpired(false);
      return undefined;
    }
    const timer = setTimeout(() => setExpired(true), APPLY_DONE_MS);
    return () => clearTimeout(timer);
  }, [done]);
  return done && !expired;
}

/*
 * «Установить комплект» с ходом на самой кнопке (правка 9, слово владельца 10.12): нажал — «Идёт установка…» и заливка
 * (бегущая полоса, пока вещи готовятся и ждут очереди), потом «Установлено» на 1,5 с; отказ — «Не удалось», причина в
 * подсказке. Ход — `outfit.meter` из студии (`outfit-progress.js`): все вещи комплекта, а не одна.
 */
function OutfitInstallButton({ outfit }) {
  const meter = outfit.meter || NO_METER;
  const share = useSyncExternalStore(meter.subscribe, meter.read, meter.read);
  const failure = useSyncExternalStore(
    meter.subscribe,
    meter.readFailure,
    meter.readFailure,
  );
  const working = typeof share === "number" && share < 100;
  const done = useBriefDone(share === 100);
  const failed = !working && !done && Boolean(failure);
  /* Пустой выбор «что заменит» установку не останавливает: окно комплекта подсвечивает вещь без цели и даёт выбрать её тут же (11.12.2026). */
  return (
    <Button
      variant="primary"
      size="sm"
      className="wear-v1-outfit-install"
      disabled={(outfit.installDisabled && !working) || done}
      title={
        working
          ? tr("Подробности — в «Загрузках»")
          : failed
            ? failure
            : outfit.installTitle
      }
      progress={working ? Math.max(0, share) : null}
      aria-busy={working || undefined}
      onClick={working ? undefined : outfit.onInstall}
    >
      {working
        ? tr("Идёт установка…")
        : done
          ? tr("Установлено")
          : failed
            ? tr("Не удалось")
            : tr("Установить комплект")}
    </Button>
  );
}

/* Тело закрытой строки: блок V1 рисует тело только у раскрытой, а пустое (`null`) делает строку нераскрываемой — щелчок не открыл бы её. */
const CLOSED_BODY = <></>;
const EMPTY_ROWS = Object.freeze({});

export default function WearDressV1({
  slots,
  worn,
  /* Несколько замен в одном месте (`wear-rows.js`): `{ слот: { active, rows } }` у мест с двумя и больше строками. */
  placeRows = EMPTY_ROWS,
  openSlot,
  onOpenSlot,
  /* Выбрать строку места (`slot`, `rowId`): её вещь — на персонаже, её правки — в студии. Без него строки места не переключаются. */
  onOpenRow = null,
  /* Ещё одна замена в занятом месте: новая строка, вещь выбирается её галереей. */
  onAddRow = null,
  /* Вид по образцу Мастерской анимаций (альфа 154, п. 17): `"all"` — вкладка «Все» (добавленные всех мест строками без тела, нажатие —
     на вкладку места, `onGoRow(slot, rowId, edit)`; пак и «Установить комплект»), `"body"` — вкладка «Тело» (одна строка тату).
     По умолчанию — прежний список «Что на персонаже». */
  mode = "list",
  onGoRow = null,
  describeWorn,
  variants,
  activeId,
  thumbs = EMPTY,
  thumbFailures = EMPTY,
  onNeedThumbs = null,
  onSelect,
  onHoverItem = null,
  origins = null,
  gameSearching = false,
  gameNote = "",
  slotWords = null,
  onChooseGame = null,
  gender = "male",
  colours = null,
  wornImage = "",
  onUpload = null,
  onEdit = null,
  editDisabled = false,
  onResetFactory = null,
  resetDisabled = true,
  edits = null,
  onRevertEdit = null,
  onUnwear,
  gameGrid = null,
  onBody = null,
  outfit,
  packs,
}) {
  useTr();
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState("");
  /* Открытая не-место строка: «add» — «+ Добавить вещь или аксессуар», «pack» — «Сохранить как пак», «all» — «Всё сразу». */
  const [card, setCard] = useState("");
  const [packName, setPackName] = useState("");
  const [refusal, setRefusal] = useState("");
  const fineOpen = useRef(null);
  /* Карандаш строки, что ещё не раскрыта: сначала её место и строка встают в студию, редактор открывается, когда она раскрылась. */
  const editAfterOpen = useRef("");

  /* Новое место — поиск и раздел прежнего не переезжают. */
  useEffect(() => {
    setQuery("");
    setChosen("");
  }, [openSlot]);

  const titleOf = (id) => slots.find((slot) => slot.id === id)?.title || id;
  const fullOf = (id) =>
    slots.find((slot) => slot.id === id)?.full || titleOf(id);
  /* Строки мест: у места — его замены по порядку (`placeRowsOf`), у открытого пустого места — одна пустая строка. Тело — своей строкой. */
  const placeEntries = slots.flatMap((slot) => {
    if (slot.id === "tattoos") return [{ slot, row: null, key: "tattoos" }];
    const rows = placeRowsOf(placeRows, slot.id, worn[slot.id] || "");
    const shown = rows.length
      ? rows
      : slot.id === openSlot
        ? [{ id: activeRowOf(placeRows, slot.id), item: "" }]
        : [];
    return shown.map((row, index) => ({
      slot,
      row,
      key: rowKey(slot.id, row.id),
      index,
      many: shown.length > 1,
    }));
  });
  const entries =
    mode === "body"
      ? placeEntries.filter((entry) => entry.slot.id === "tattoos")
      : mode === "all"
        ? placeEntries.filter(
            (entry) => entry.slot.id === "tattoos" || entry.row?.item,
          )
        : placeEntries;
  const wornRows = placeEntries.filter((entry) => entry.row?.item);
  const freeSlots = slots.filter(
    (slot) => slot.id !== "tattoos" && !worn[slot.id] && !placeRows[slot.id],
  );
  /* Занятые места — для «ещё одной замены» в «Добавить»: олимпийка и водолазка, обе «Верх». */
  const busySlots = onAddRow
    ? slots.filter(
        (slot) =>
          slot.id !== "tattoos" && (worn[slot.id] || placeRows[slot.id]),
      )
    : [];
  const openId = collapsed
    ? null
    : card === "all"
      ? "all"
      : card
        ? `card:${card}`
        : openSlot && openSlot !== "tattoos"
          ? rowKey(openSlot, activeRowOf(placeRows, openSlot))
          : openSlot;

  const originList = useMemo(() => (origins?.length ? origins : []), [origins]);
  const filters = useMemo(
    () => [
      { value: "all", label: tr("Все") },
      ...originList.map((origin) => ({
        value: origin.value,
        label: origin.label,
      })),
    ],
    [originList],
  );
  const filter = chosen || "all";
  const grids = useMemo(
    () =>
      filterByGender(variants, gender).filter(
        (item) => item.source !== "custom",
      ),
    [variants, gender],
  );
  const searched = useMemo(
    () =>
      searchVariants(grids, query, (item) => [
        item.name,
        tr(item.name),
        ...gameSearchNames(item),
        tr(sourceLabel(item.source)),
      ]),
    [grids, query],
  );
  const pool = useMemo(
    () =>
      filterVariants(searched, filter, originList).filter(
        (item) => !(gameGrid && item.body),
      ),
    [searched, filter, originList, gameGrid],
  );
  /* Вещи строк этого места (надетая и другие замены) — в начале галереи, по порядку строк: что человек поставил, то наверху. Порядок
     снимается, когда строка открылась, и не меняется от щелчка по плитке — плитка не уезжает из-под мыши. */
  const placeItems = useMemo(
    () =>
      openSlot && openSlot !== "tattoos"
        ? placeRowsOf(placeRows, openSlot, worn[openSlot] || "")
            .map((row) => row.item)
            .filter(Boolean)
        : [],
    [placeRows, openSlot, worn],
  );
  const [pinned, setPinned] = useState({ key: null, ids: [] });
  if (pinned.key !== openId) setPinned({ key: openId, ids: placeItems });
  const shownPool = useMemo(() => {
    const ids = [...new Set(pinned.ids)].filter((id) =>
      pool.some((item) => item.id === id),
    );
    if (!ids.length) return pool;
    const first = ids.map((id) => pool.find((item) => item.id === id));
    return [...first, ...pool.filter((item) => !ids.includes(item.id))];
  }, [pool, pinned]);
  const counts = useMemo(() => {
    const game = grids.filter((item) => item.source === "game").length;
    return { game, catalog: grids.length - game };
  }, [grids]);
  const galleryNote = [
    counts.game ? fill(tr("{n} в игре"), { n: counts.game }) : "",
    counts.catalog ? fill(tr("{n} в каталоге"), { n: counts.catalog }) : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const openRow = (id) => {
    setRefusal("");
    if (id === null) {
      setCard("");
      setCollapsed(true);
      return;
    }
    setCollapsed(false);
    if (id === "all" || id.startsWith("card:")) {
      setCard(id === "all" ? "all" : id.slice("card:".length));
      return;
    }
    setCard("");
    const { slot, id: rowId } = parseRowKey(id);
    if (onOpenRow && (placeRows[slot] || rowId !== "main"))
      onOpenRow(slot, rowId);
    else onOpenSlot(slot);
  };

  /* Карандаш строки вещи (альфа 154, п. 16): редактор вещи сразу на «Эмблемах и картинках» — своя картинка, поставить щелчком, размер,
     поворот; рисунок и надписи — там же, своими строками. */
  const editRow = (key) => {
    if (!onEdit) return;
    if (key === openId) {
      onEdit("stickers");
      return;
    }
    editAfterOpen.current = key;
    openRow(key);
  };

  /* Строка раскрылась после карандаша — редактор. */
  useEffect(() => {
    if (!editAfterOpen.current || editAfterOpen.current !== openId) return;
    editAfterOpen.current = "";
    onEdit?.("stickers");
  });

  const startAdd = () => {
    setCollapsed(false);
    setRefusal("");
    setCard((current) => (current === "add" ? "" : "add"));
  };
  const startPack = () => {
    setCollapsed(false);
    setRefusal("");
    setPackName((current) => current || tr("Мой пак"));
    setCard((current) => (current === "pack" ? "" : "pack"));
  };
  /* Вещь на другое место: место — свободное, выбрал — строка места открыта, вещь выбирается её галереей. */
  const addPlace = (id) => {
    setCard("");
    setCollapsed(false);
    onOpenSlot(id);
  };
  /* Ещё одна замена в занятом месте: новая строка открыта, вещь выбирается её галереей, а что она заменит в игре — в «Установить комплект». */
  const addRow = (id) => {
    setCard("");
    setCollapsed(false);
    onAddRow?.(id);
  };

  const savePack = () => {
    const outcome = packs.onSave(packName.trim() || tr("Мой пак"));
    if (!outcome?.ok) {
      const clash = outcome?.clash;
      setRefusal(
        clash
          ? fill(
              tr(
                "«{a}» и «{b}» в игре — одно место: в пак встанет только одна из них. Снимите одну.",
              ),
              {
                a: clash.a || titleOf(clash.slot),
                b: clash.b || titleOf(clash.other),
              },
            )
          : tr(
              "Пак не сохранился: на персонаже нет вещей, что ставятся в игру",
            ),
      );
      return;
    }
    setRefusal("");
    setCard("");
  };

  const packRows = wornRows.map(({ slot, row, key }) => {
    const info = describeWorn(slot.id, row.item, key);
    return { slot, info, key };
  });
  const packClash = packPlaceClash(
    packRows.map(({ slot, info }) => ({
      slot: slot.id,
      name: info?.name || "",
      choice: info?.targets?.length ? { targets: info.targets } : null,
    })),
  );

  const tattooCount = onBody?.items?.length || 0;
  const wornCount = wornRows.length;

  /* Строка места: надетая вещь (или «ничего не надето» у только что открытого места). У места с несколькими заменами — строка на замену,
     раскрыта выбранная (она и на персонаже). */
  const placeRow = ({ slot, row, key, index = 0, many = false }) => {
    const id = slot.id;
    const tattoos = id === "tattoos";
    const wornId = row?.item || "";
    const listed = mode !== "all";
    const open =
      listed &&
      id === openSlot &&
      (tattoos || activeRowOf(placeRows, id) === (row?.id || "main"));
    const info = tattoos ? null : wornId ? describeWorn(id, wornId, key) : null;
    const image = open && wornImage ? wornImage : info?.image || "";
    const meta = tattoos
      ? tattooCount
        ? fill(tr("тату на теле: {n}"), { n: tattooCount })
        : tr("Тату игры, каталога и сервера")
      : info
        ? [info.name, info.note].filter(Boolean).join(" · ")
        : tr("Ничего не надето");
    const menu = tattoos
      ? {
          onReset:
            tattooCount && onBody?.onRemoveAll ? onBody.onRemoveAll : undefined,
        }
      : wornId
        ? {
            onColor: () => {
              if (!listed) {
                onGoRow?.(id, row?.id || "main");
                return;
              }
              openRow(key);
              fineOpen.current = "colour";
            },
            onReset:
              open && onResetFactory && !resetDisabled
                ? onResetFactory
                : undefined,
            onRemove: () => onUnwear(id, row?.id || "main"),
          }
        : null;
    return (
      <V1Row
        key={key}
        id={key}
        title={
          tattoos
            ? tr("Тело персонажа")
            : many
              ? `${slot.title} · ${index + 1}`
              : slot.title
        }
        tooltip={
          tattoos ? undefined : `${slot.full}${info ? ` · ${info.name}` : ""}`
        }
        meta={meta}
        thumb={
          tattoos ? (
            <span className="wear-v1-blank">{slot.icon}</span>
          ) : (
            rowThumb(image)
          )
        }
        changed={open && Boolean(edits?.length)}
        tools={
          !tattoos && wornId && onEdit ? (
            <Button
              variant="ghost"
              size="sm"
              className="ui-v1-row-more wear-v1-row-edit"
              icon={<PencilSimple aria-hidden="true" />}
              disabled={open && editDisabled}
              ariaLabel={fill(tr("Свои логотипы и рисунок: {name}"), {
                name: info?.name || slot.title,
              })}
              title={tr("Свои логотипы, рисунок и надписи на вещи")}
              onClick={() =>
                listed
                  ? editRow(key)
                  : onGoRow?.(id, row?.id || "main", "stickers")
              }
            />
          ) : null
        }
        menu={menu}
        onPick={listed ? undefined : () => onGoRow?.(id, row?.id || "main")}
        /* «Все»: «что заменить» не ворота п. 13 (11.12.2026, владелец) — «Установить комплект» открывает окно, там вещь без цели подсвечена. */
      >
        {!listed ? null : open ? (
          <div className="wear-v1-body">
            {/* Расцветки надетой вещи — над галереей вещей (альфа 154, п. 16: «варианты — цвета обуви — сверху, а не внизу»): галерея
                вещей листается сама и уносила «Цвет» всё ниже. */}
            {wornId ? <ColourGallery colours={colours} /> : null}
            {/* Тело: что уже на теле — первым, поиск — над сеткой, которую он ищет (кадр владельца к альфе 155, 11.12.2026). */}
            {tattoos && tattooCount > 0 ? (
              <ul className="wear-v1-body-list" aria-label={tr("На теле")}>
                {onBody.items.map((item) => (
                  <BodyRow key={item.key} item={item} onBody={onBody} />
                ))}
              </ul>
            ) : null}
            <div className="wear-v1-search">
              <TextField
                aria-label={tr("Название или номер")}
                placeholder={tr("Название или номер")}
                type="search"
                value={query}
                onChange={setQuery}
              />
              {!gameGrid && filters.length > 1 ? (
                <SegmentedControl
                  label={tr("Откуда модель")}
                  size="sm"
                  className="wear-v1-filter"
                  options={filters}
                  value={filter}
                  onChange={setChosen}
                />
              ) : null}
            </div>
            {tattoos ? (
              gameGrid ? (
                /* «+ Своя» первой плиткой сетки тату, как у вещей: своя тату рисуется кистью прямо на теле. Отдельным рядом она стояла
                   одна, справа пустота во всю ширину. */
                gameGrid(
                  query,
                  onBody?.onOwn
                    ? ownTattoo(onBody.onOwn)
                    : onEdit
                      ? ownTattoo(() => onEdit())
                      : null,
                )
              ) : (
                <>
                  {onEdit ? (
                    <div
                      className="ui-v1-gallery is-lg"
                      role="group"
                      aria-label={tr("Своя тату")}
                    >
                      <button
                        type="button"
                        className="ui-v1-tile is-own"
                        onClick={onEdit}
                        title={tr(
                          "Своя тату: нарисовать на теле кистью, эмблемой или надписью",
                        )}
                      >
                        <span className="ui-v1-tile-image" aria-hidden="true">
                          <Plus />
                          <small>{tr("кистью на теле")}</small>
                        </span>
                        <span className="ui-v1-tile-name">
                          + <V1Syllables text={tr("Своя тату")} />
                        </span>
                      </button>
                    </div>
                  ) : null}
                </>
              )
            ) : (
              <>
                {gameSearching && !counts.game ? (
                  <p className="wear-v1-note">{tr("Ищу вещи в игре…")}</p>
                ) : null}
                {gameNote && !counts.game && !gameSearching ? (
                  <p className="wear-v1-note">{gameNote}</p>
                ) : null}
                {onChooseGame ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<FolderOpen />}
                    onClick={onChooseGame}
                  >
                    {tr("Указать папку GTA V")}
                  </Button>
                ) : null}
                <ItemGallery
                  label={tr("Вещь")}
                  note={galleryNote}
                  items={shownPool}
                  activeId={activeId}
                  thumbs={thumbs}
                  thumbFailures={thumbFailures}
                  onNeedThumbs={onNeedThumbs}
                  onHoverItem={onHoverItem}
                  own={
                    onUpload
                      ? {
                          kind: tr("вещь"),
                          onClick: onUpload,
                          title: tr("Своя вещь: .glb с ПК"),
                        }
                      : null
                  }
                  badgeOf={(item) =>
                    item.source === "catalog" ? tr("каталог") : ""
                  }
                  onSelect={onSelect}
                />
                {pool.length === 0 && !gameSearching ? (
                  <p className="wear-v1-note">
                    {query
                      ? fill(tr("По запросу «{query}» вещей нет."), { query })
                      : filter === "catalog"
                        ? slotWords?.empty ||
                          tr("В каталоге вещей этой категории пока нет.")
                        : filter === "game" && slotWords?.game
                          ? slotWords.game
                          : tr("Здесь пока пусто.")}
                  </p>
                ) : null}
                {wornId ? (
                  <WearFine
                    defaultOpen={fineOpen.current === "fine"}
                    onEdit={onEdit}
                    editDisabled={editDisabled}
                    onResetFactory={onResetFactory}
                    resetDisabled={resetDisabled}
                    edits={edits}
                    onRevertEdit={onRevertEdit}
                  />
                ) : null}
              </>
            )}
          </div>
        ) : (
          CLOSED_BODY
        )}
      </V1Row>
    );
  };

  const savedPacks = packs?.list || [];

  return (
    <div className="wear-v1" data-wear-v1={mode}>
      <V1Layers
        title={mode === "list" ? tr("Что на персонаже") : null}
        count={mode === "list" ? itemsText(wornCount) : null}
        label={mode === "body" ? tr("Тело персонажа") : undefined}
        /* «Все»: строки мест не раскрываются (ведут на вкладку места) — раскрываются только «Всё сразу» и карточки. */
        open={mode === "all" && !card ? null : openId}
        onOpenChange={openRow}
        /* Низ как у остальных мастерских V1: «Изменено: N» и «Вернуть всё». «Тело» — тату на теле, «Вернуть всё» снимает их все;
           «Все» — замены всех мест, «Вернуть всё» снимает весь комплект (в игре встают её вещи). Под ним — «Сохранить как пак». */
        footer={
          mode === "body" ? (
            <V1ResetBar
              changed={tattooCount}
              onResetAll={onBody?.onRemoveAll || null}
            />
          ) : (
            <>
              {mode === "all" ? (
                <V1ResetBar
                  changed={wornCount}
                  onResetAll={outfit?.onUnwearAll || null}
                />
              ) : null}
              <Button
                variant="secondary"
                size="md"
                className="wear-v1-pack-button"
                icon={<Package />}
                onClick={startPack}
                disabled={wornCount === 0}
                title={tr("Сохранить как пак: пак помнит места игры")}
              >
                {tr("Сохранить как пак")}
              </Button>
            </>
          )
        }
      >
        {mode === "list" &&
        card === "add" &&
        (freeSlots.length || busySlots.length) ? (
          <V1Row
            id="card:add"
            title={tr("Добавить вещь или аксессуар")}
            meta={tr("место игры → вещь")}
            thumb={<Plus />}
          >
            <div className="wear-v1-body">
              {freeSlots.length ? (
                <div className="ui-v1-field">
                  <div className="ui-v1-field-head">
                    <span>{tr("Место игры")}</span>
                    <em>{tr("свободные места персонажа")}</em>
                  </div>
                  <div
                    className="wear-v1-chips"
                    role="group"
                    aria-label={tr("Место игры")}
                  >
                    {freeSlots.map((slot) => (
                      <Button
                        key={slot.id}
                        variant="secondary"
                        size="sm"
                        title={slot.full}
                        onClick={() => addPlace(slot.id)}
                      >
                        {slot.title}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}
              {busySlots.length ? (
                <div className="ui-v1-field">
                  <div className="ui-v1-field-head">
                    <span>{tr("Ещё одна замена")}</span>
                    <em>{tr("в занятом месте: другая вещь игры")}</em>
                  </div>
                  <div
                    className="wear-v1-chips"
                    role="group"
                    aria-label={tr("Ещё одна замена")}
                  >
                    {busySlots.map((slot) => (
                      <Button
                        key={slot.id}
                        variant="secondary"
                        size="sm"
                        icon={<Plus aria-hidden="true" />}
                        title={fill(
                          tr(
                            "Ещё одна замена в месте «{place}»: своя вещь на другую вещь игры",
                          ),
                          { place: slot.full },
                        )}
                        onClick={() => addRow(slot.id)}
                      >
                        {slot.title}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}
              <p className="wear-v1-note">
                {tr("Выбранная вещь встаёт новой строкой в список.")}
              </p>
            </div>
          </V1Row>
        ) : null}
        {card === "pack" ? (
          <V1Row
            id="card:pack"
            title={tr("Сохранить как пак")}
            meta={tr("пак помнит места игры")}
            thumb={<Package />}
          >
            <div className="wear-v1-body">
              <TextField
                aria-label={tr("Название пака")}
                placeholder={tr("Название пака")}
                value={packName}
                onChange={setPackName}
                maxLength={80}
              />
              <ul className="wear-v1-pack" aria-label={tr("Мой пак")}>
                {packRows.map(({ slot, info, key }) => (
                  <li key={key}>
                    <span className="wear-v1-pack-thumb">
                      {rowThumb(info?.image)}
                    </span>
                    <span className="wear-v1-pack-name">
                      <b title={info?.name || ""}>{info?.name || ""}</b>
                    </span>
                    <ArrowRight aria-hidden="true" />
                    <span className="wear-v1-pack-place">
                      <b
                        title={
                          info?.target || tr("место выберете при установке")
                        }
                      >
                        {info?.target || tr("место выберете при установке")}
                      </b>
                      <small>{slot.title}</small>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="wear-v1-note">
                {tr(
                  "Пак помнит места: при установке вещи встанут на них сами.",
                )}
              </p>
              {packClash || refusal ? (
                <p className="wear-v1-note is-problem" role="alert">
                  {refusal ||
                    fill(
                      tr(
                        "«{a}» и «{b}» в игре — одно место: в пак встанет только одна из них. Снимите одну.",
                      ),
                      {
                        a: packClash.a || titleOf(packClash.slot),
                        b: packClash.b || titleOf(packClash.other),
                      },
                    )}
                </p>
              ) : null}
              <div className="wear-v1-pack-actions">
                <Button variant="ghost" size="sm" onClick={() => setCard("")}>
                  {tr("Отмена")}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<FloppyDisk />}
                  disabled={!packRows.length || Boolean(packClash)}
                  onClick={savePack}
                >
                  {tr("Сохранить пак")}
                </Button>
              </div>
            </div>
          </V1Row>
        ) : null}
        {mode === "body" ? null : (
          <V1AllAtOnce
            id="all"
            summary={tr("Весь комплект: снять, сохранить, установить")}
          >
            <div className="wear-v1-body">
              <div className="wear-v1-fine-actions">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Trash />}
                  disabled={wornCount === 0}
                  onClick={outfit.onUnwearAll}
                >
                  {tr("Снять всё")}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<FloppyDisk />}
                  onClick={outfit.onSave}
                >
                  {tr("Сохранить весь комплект")}
                </Button>
                <OutfitInstallButton outfit={outfit} />
              </div>
              {savedPacks.length ? (
                <div className="ui-v1-field">
                  <div className="ui-v1-field-head">
                    <span>{tr("Мои паки")}</span>
                    <em>{savedPacks.length}</em>
                  </div>
                  <ul
                    className="wear-v1-pack is-saved"
                    aria-label={tr("Мои паки")}
                  >
                    {savedPacks.map((pack) => (
                      <li key={pack.id}>
                        <span className="wear-v1-pack-thumb">
                          <Package />
                        </span>
                        <span className="wear-v1-pack-name">
                          <b title={pack.name}>{pack.name}</b>
                          <small
                            title={pack.items
                              .map((item) => fullOf(item.slot))
                              .join(" · ")}
                          >
                            {pack.items
                              .map((item) => titleOf(item.slot))
                              .join(" · ")}
                          </small>
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          title={tr(
                            "Надеть пак на персонажа и открыть «Установить комплект»",
                          )}
                          onClick={() => packs.onWear(pack)}
                        >
                          {tr("Надеть и поставить")}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Trash />}
                          aria-label={fill(tr("Удалить пак «{name}»"), {
                            name: pack.name,
                          })}
                          title={fill(tr("Удалить пак «{name}»"), {
                            name: pack.name,
                          })}
                          onClick={() => packs.onRemove(pack.id)}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </V1AllAtOnce>
        )}
        {mode === "body" ? null : <V1Divider />}
        {mode === "all" && !wornCount ? (
          <p className="wear-v1-note">
            {tr(
              "Пак пуст: откройте место слева и отметьте вещи галочкой — каждая встанет своей строкой.",
            )}
          </p>
        ) : null}
        {entries.map(placeRow)}
        {/* Мест нет ни свободных, ни для ещё одной замены — строка «Добавить» не раскрывается в один текст (сторож «dead-row» каркаса V1): кнопка гаснет и говорит почему. */}
        {mode === "list" ? (
          <V1AddRow
            label={
              freeSlots.length || busySlots.length
                ? tr("Добавить вещь или аксессуар")
                : tr("Все места уже заняты: смените вещь в её строке")
            }
            icon={<Plus aria-hidden="true" />}
            onClick={startAdd}
            disabled={!freeSlots.length && !busySlots.length}
          />
        ) : null}
      </V1Layers>
    </div>
  );
}
