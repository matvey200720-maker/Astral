import { useEffect, useMemo, useRef, useState } from "react";
import { sourceLabel } from "@modovik/gun-studio";
import { FolderOpen, PencilSimple, Trash } from "../../../../ui/icons.jsx";
import Button from "../../../../ui/Button.jsx";
import SegmentedControl from "../../../../ui/SegmentedControl.jsx";
import TextField from "../../../../ui/TextField.jsx";
import {
  V1Divider,
  V1Field,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../../ui/v1/index.js";
import { tr, useTr } from "../../../../../locales/ui.js";
import { fill } from "../gun-copy.js";
import { gameSearchNames } from "../clothing-models.js";
import {
  filterByGender,
  filterVariants,
  searchVariants,
} from "./wear-slots.js";
import { activeRowOf, placeRowsOf, rowKey } from "./wear-rows.js";
import {
  ColourGallery,
  ItemGallery,
  WearFine,
  rowThumb,
} from "./WearDressV1.jsx";
import "./wear-dress-v1.css";

/*
 * Вкладка места мастерской одежды по образцу Мастерской анимаций (альфа 154, п. 17: «слева вкладки, в середине сетка с поиском, справа
 * предпросмотр… сделать везде»). Середина каркаса — эта колонка:
 *
 * - «Добавлено» сверху: каждая добавленная вещь места — своя строка в порядке добавления (вид, карандаш → свои логотипы, корзина).
 *   Выбранная — на персонаже, под ней её «Цвет» и «Тонкая настройка». Строки — замены места (`wear-rows.js`).
 * - Ниже поиск, «Все · Игра · Каталог» и сетка: «Загрузить своё» первой, добавленные — сразу за ней (порядок снят при открытии вкладки
 *   и от щелчка не меняется), дальше остальные. Галочка в углу плитки — добавить в пак или убрать; щелчок по плитке — раскрыть её строку,
 *   а не добавленную — добавить своей строкой (11.12.2026: щелчок больше не переписывает вещь выбранной строки, `tileChoice`). На персонаже —
 *   раскрытая строка, в сетке выделена она же.
 *
 * Что каждая добавленная заменит в игре — по «Применить» (окно комплекта), как у одной вещи.
 */

/* Тело невыбранной строки: строка раскрывается (и выбирается), а рисовать нечего — она не на персонаже. */
const CLOSED = <></>;

export default function WearPlaceV1({
  slot,
  worn = "",
  placeRows = {},
  describeWorn,
  onOpenRow,
  onUnwear,
  onEdit = null,
  editDisabled = false,
  variants,
  activeId,
  thumbs,
  thumbFailures,
  onNeedThumbs = null,
  onSelect,
  onTick,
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
  onResetFactory = null,
  resetDisabled = false,
  edits = null,
  onRevertEdit = null,
  /* Окно «что заменит в игре» для строки (ключ строки): выбор пишется в черновик комплекта, «Установить комплект» берёт его. */
  onPickTarget = null,
  /* Свои вещи (.glb с ПК) — сразу за «Загрузить своё»: щелчок открывает в правке (на персонажа своя модель не надевается), корзина убирает. */
  onOpenOwn = null,
  onRemoveOwn = null,
  /* «Вернуть всё» низа (как у остальных мастерских V1): снять все замены места — в игре встанет своя вещь места. */
  onResetAll = null,
  /* Склейка «несколько своих вещей на одной вещи игры» под расцветками выбранной строки (`combo/WearComboRows.jsx`, 11.12.2026, только альфа): `({ slot, wornId, row }) => узел`. */
  combo = null,
}) {
  useTr();
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState("");
  const activeRow = activeRowOf(placeRows, slot.id);
  const added = placeRowsOf(placeRows, slot.id, worn)
    .filter((row) => row.item)
    .map((row) => ({ ...row, key: rowKey(slot.id, row.id) }));
  const addedIds = new Set(added.map((row) => row.item));
  /* «Изменено: N» — замены места и слои краски надетой вещи; без замен её слои в игру не идут и не считаются. */
  const layerTotal = (edits || []).reduce(
    (sum, edit) => sum + (edit.layers || 0),
    0,
  );
  const changed = added.length ? added.length + layerTotal : 0;
  /* Порядок «добавленные сразу за «Загрузить своё»» снимается при открытии вкладки: щелчок и галочка плитку из-под мыши не уносят. */
  const [pinned] = useState(() => added.map((row) => row.item));
  /* Карандаш у невыбранной строки: сначала строка встаёт на персонажа и в студию, редактор — когда она стала выбранной. */
  const editAfter = useRef("");
  useEffect(() => {
    if (!editAfter.current || editAfter.current !== activeRow) return;
    editAfter.current = "";
    onEdit?.("stickers");
  });

  /* Источники сравниваются по содержимому: GunStudio строит их заново на каждую отрисовку, а новый список сбрасывает догрузку сетки. */
  const originsKey = JSON.stringify(origins?.length ? origins : []);
  const originList = useMemo(() => JSON.parse(originsKey), [originsKey]);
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
  /* Зависит от того, есть ли обработчик, а не от его самого: GunStudio даёт новую стрелку на каждую отрисовку, а новый список вещей
     сбрасывает догрузку сетки на первые плитки (на 2560×1440 под сеткой оставалась пустая половина панели). */
  const showOwn = Boolean(onOpenOwn);
  const ownItems = useMemo(
    () =>
      showOwn
        ? searchVariants(
            variants.filter((item) => item.source === "custom"),
            query,
            (item) => [item.name, tr(item.name)],
          ).reverse()
        : [],
    [variants, query, showOwn],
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
    () => filterVariants(searched, filter, originList),
    [searched, filter, originList],
  );
  const shownPool = useMemo(() => {
    const ids = [...new Set(pinned)].filter((id) =>
      pool.some((item) => item.id === id),
    );
    if (!ids.length) return [...ownItems, ...pool];
    const first = ids.map((id) => pool.find((item) => item.id === id));
    return [
      ...ownItems,
      ...first,
      ...pool.filter((item) => !ids.includes(item.id)),
    ];
  }, [pool, pinned, ownItems]);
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

  const addedRow = (row, index) => {
    const on = row.id === activeRow;
    const info = describeWorn(slot.id, row.item, row.key);
    const name = info?.name || row.item;
    const image = on && wornImage ? wornImage : info?.image || "";
    return (
      <V1Row
        key={row.key}
        id={row.key}
        title={name}
        tooltip={[slot.full, name, info?.target].filter(Boolean).join(" · ")}
        meta={[
          added.length > 1 ? `${slot.title} · ${index + 1}` : slot.title,
          info?.note,
          info?.target
            ? fill(tr("вместо «{name}»"), { name: info.target })
            : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        thumb={rowThumb(image)}
        changed={on && Boolean(edits?.length)}
        open={on}
        onOpenChange={(next) => {
          if (next && !on) onOpenRow(slot.id, row.id);
        }}
        tools={
          <>
            {onEdit ? (
              <Button
                variant="ghost"
                size="sm"
                className="ui-v1-row-more wear-v1-row-edit"
                icon={<PencilSimple aria-hidden="true" />}
                disabled={on && editDisabled}
                ariaLabel={fill(tr("Свои логотипы и рисунок: {name}"), {
                  name,
                })}
                title={tr("Свои логотипы, рисунок и надписи на вещи")}
                onClick={() => {
                  if (on) {
                    onEdit("stickers");
                    return;
                  }
                  editAfter.current = row.id;
                  onOpenRow(slot.id, row.id);
                }}
              />
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              className="ui-v1-row-more wear-v1-row-drop"
              icon={<Trash aria-hidden="true" />}
              ariaLabel={fill(tr("Убрать из пака: {name}"), { name })}
              title={tr("Убрать из пака")}
              onClick={() => onUnwear(slot.id, row.id)}
            />
          </>
        }
      >
        {/*
          Тело у невыбранной строки тоже есть (раскрыть — выбрать её). «Что заменит в игре» — главная кнопка строки, но не ворота п. 13
          (11.12.2026, владелец): «Применить» с пустым выбором открывает окно комплекта, там вещь без цели подсвечена и выбирается тут же.
        */}
        {on ? (
          <div className="wear-v1-body">
            {info?.canPick && onPickTarget ? (
              <V1Field
                label={tr("Что заменит в игре")}
                value={info.target || ""}
                wide
              >
                <Button
                  variant={info.needsTarget ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => onPickTarget(row.key)}
                >
                  {info.target ? tr("Сменить") : tr("Выбрать вещь игры")}
                </Button>
              </V1Field>
            ) : null}
            <ColourGallery colours={colours} />
            {combo
              ? combo({ slot: slot.id, wornId: row.item, row: row.key })
              : null}
            <WearFine
              onEdit={onEdit}
              editDisabled={editDisabled}
              onResetFactory={onResetFactory}
              resetDisabled={resetDisabled}
              edits={edits}
              onRevertEdit={onRevertEdit}
            />
          </div>
        ) : (
          CLOSED
        )}
      </V1Row>
    );
  };

  return (
    <div className="wear-v1" data-wear-v1="place">
      <V1Layers
        label={fill(tr("Что заменить: {place}"), { place: slot.full })}
        open={null}
        footer={<V1ResetBar changed={changed} onResetAll={onResetAll} />}
      >
        {added.length ? (
          <>
            <V1Divider title={tr("Добавлено")} />
            {added.map((row, index) => addedRow(row, index))}
          </>
        ) : (
          <p className="wear-v1-note">
            {tr(
              "Отметьте вещи галочкой или щелчком по плитке: каждая встанет своей строкой вместо вещи игры, раскрытая — на персонаже.",
            )}
          </p>
        )}
        <V1Divider title={tr("Вещи")} />
        <div className="wear-v1-body">
          <div className="wear-v1-search">
            <TextField
              aria-label={tr("Название или номер")}
              placeholder={tr("Название или номер")}
              type="search"
              value={query}
              onChange={setQuery}
            />
            {filters.length > 1 ? (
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
            onHoverItem={
              onHoverItem
                ? (item, pressed) =>
                    item.source === "custom"
                      ? undefined
                      : onHoverItem(item, pressed)
                : null
            }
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
              item.source === "catalog"
                ? tr("каталог")
                : item.source === "custom"
                  ? tr("своя")
                  : ""
            }
            onSelect={(item) =>
              item.source === "custom" ? onOpenOwn?.(item) : onSelect(item)
            }
            onRemoveOwn={onRemoveOwn}
            added={addedIds}
            onTick={onTick}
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
        </div>
      </V1Layers>
    </div>
  );
}
