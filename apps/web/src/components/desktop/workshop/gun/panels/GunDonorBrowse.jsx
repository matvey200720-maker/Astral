import { useEffect, useMemo, useRef, useState } from "react";
import { tr, useTr } from "../../../../../locales/ui.js";
import * as Icons from "../../../../ui/icons.jsx";
import Button from "../../../../ui/Button.jsx";
import ChoiceTile from "../../../../ui/ChoiceTile.jsx";
import { fill } from "../gun-copy.js";
import { createHoverWarm } from "../model-file-warm.js";
import TileImage from "../TileImage.jsx";
import {
  catalogDonorPacks,
  donorGunGroups,
  donorShelf,
  searchDonorGuns,
  searchDonorPacks,
  weaponKindName,
} from "../gun-donors.js";

/*
 * «Выбрать из другого ганпака» (слово владельца 07.12.2026; вид — его же слово вечером 07.12): выбор прямо в сетке плиток панели «Модели», без окна над
 * мастерской. Панель (`GunViewPanel.jsx`) отдаёт этому режиму свою строку поиска (`renderSearch`) и место сетки моделей.
 *
 * Шаг 1 — ганпаки каталога плитками того же вида, что модели: обложка, название, число стволов; поиск над сеткой — по названию пака и видам оружия в нём.
 * Шаг 2 — стволы выбранного пака: кадр ствола из каталога и вид оружия («Пулемёт»); поиск — по стволам. Щелчок по стволу — его модель со скином автора
 * встаёт на ствол мастерской (`onPick`), и панель возвращается к моделям, где донор уже стоит плиткой.
 * Над сеткой — «← Модели» (выйти из выбора) или «← Все ганпаки» (к пакам, их поиск и страница не сбрасываются) и где ты: «Ганпаки каталога» или название пака.
 * Стволы — двумя группами (`donorGunGroups`): сначала того же рода, что ствол мастерской, другой род — в конце под своим заголовком.
 *
 * Мышь задержалась на стволе — его готовая модель читается в кэш заранее (`model-file-warm.js`), как у плиток «Из каталога»: щелчок ставит её быстрее.
 */

const PAGE = 6;
const STEP = 24;

function Cover({ src, Glyph }) {
  const blank = ({ retrying }) => (
    <span className="gun-model-blank" aria-busy={retrying ? true : undefined}>
      <Glyph weight="duotone" />
    </span>
  );
  if (!src) return blank({ retrying: false });
  return <TileImage key={src} src={src} blank={blank} />;
}

function Pager({ total, limit, onMore, onFold }) {
  const hasMore = total > limit;
  const canFold = limit > PAGE && total > PAGE;
  if (!hasMore && !canFold) return null;
  return (
    <div className="gun-row">
      {hasMore && (
        <Button
          variant="secondary"
          size="sm"
          icon={<Icons.CaretDown />}
          onClick={onMore}
        >
          {fill(tr("Показать ещё · {N}"), { N: total - limit })}
        </Button>
      )}
      {canFold && (
        <Button
          variant="ghost"
          size="sm"
          icon={<Icons.CaretUp />}
          onClick={onFold}
        >
          {tr("Свернуть список")}
        </Button>
      )}
    </div>
  );
}

function PackGrid({
  packs,
  query,
  limit,
  activePackId,
  onOpen,
  onMore,
  onFold,
}) {
  if (!packs.length)
    return (
      <p className="gun-hint" role="note">
        {query
          ? fill(tr("По запросу «{query}» ганпаков нет."), { query })
          : tr("В каталоге пока нет ганпаков со стволами.")}
      </p>
    );
  return (
    <>
      <div
        className="ui-choice-grid gun-models gun-donor-packs"
        role="group"
        aria-label={tr("Ганпаки каталога")}
      >
        {packs.slice(0, limit).map((pack) => (
          <ChoiceTile
            key={pack.id}
            selected={pack.id === activePackId}
            media={<Cover src={pack.cover} Glyph={Icons.Package} />}
            title={pack.name}
            meta={fill(tr("Стволов: {N}"), { N: pack.guns.length })}
            onClick={() => onOpen(pack.id)}
          />
        ))}
      </div>
      <Pager
        total={packs.length}
        limit={limit}
        onMore={onMore}
        onFold={onFold}
      />
    </>
  );
}

function GunTiles({ guns, label, targetSlot, activeModId, onPick, hoverWarm }) {
  return (
    <div
      className="ui-choice-grid gun-models gun-donor-guns"
      role="group"
      aria-label={label}
    >
      {guns.map((gun) => {
        const warmEntry = { source: "catalog", url: gun.mod.model };
        const same = donorShelf(gun.model) === targetSlot;
        return (
          <ChoiceTile
            key={gun.id}
            selected={gun.id === activeModId}
            media={<Cover src={gun.cover} Glyph={Icons.Crosshair} />}
            title={weaponKindName(gun.model, gun.mod)}
            meta={same ? tr("Тот же вид, что у ствола") : null}
            tooltip={gun.mod.name}
            onClick={() => onPick(gun.mod)}
            onPointerEnter={() => hoverWarm.enter(warmEntry)}
            onPointerLeave={hoverWarm.leave}
            onPointerDown={(event) =>
              event.button === 0 && hoverWarm.press(warmEntry)
            }
          />
        );
      })}
    </div>
  );
}

function GunGrid({ pack, query, targetSlot, activeModId, onPick }) {
  const hoverWarm = useMemo(() => createHoverWarm(), []);
  useEffect(() => hoverWarm.dispose, [hoverWarm]);
  const shown = useMemo(
    () => ({ ...pack, guns: searchDonorGuns(pack.guns, query) }),
    [pack, query],
  );
  if (!shown.guns.length)
    return (
      <p className="gun-hint" role="note">
        {fill(tr("По запросу «{query}» стволов нет."), { query })}
      </p>
    );
  const { own, other, otherClose } = donorGunGroups(shown, targetSlot);
  const tiles = { targetSlot, activeModId, onPick, hoverWarm };
  const otherTitle = otherClose
    ? tr("Ближний бой и метательное")
    : tr("Огнестрельное");
  return (
    <>
      {own.length > 0 && (
        <GunTiles
          guns={own}
          label={fill(tr("Стволы ганпака «{name}»"), { name: pack.name })}
          {...tiles}
        />
      )}
      {other.length > 0 && (
        <section className="gun-donor-group" aria-label={otherTitle}>
          <h3 className="gun-donor-group-title">{otherTitle}</h3>
          <GunTiles guns={other} label={otherTitle} {...tiles} />
        </section>
      )}
    </>
  );
}

/**
 * @param {object} props
 * @param {object[]} props.items моды раздела «Ганпаки» каталога (каталог студии и весь раздел, `donorPickerItems`)
 * @param {string} props.slotId полка ствола мастерской (`carbine-rifle`)
 * @param {string} props.activeModId мод модели, что стоит на стволе сейчас (если она из каталога)
 * @param {(mod: object) => void} props.onPick выбран ствол пака
 * @param {() => void} props.onExit «← Модели»: назад к сетке моделей без выбора
 * @param {(field: { label: string, placeholder: string, value: string, onChange: (text: string) => void }) => import("react").ReactNode} props.renderSearch
 *   строка поиска панели «Модели» с этим полем
 */
export default function GunDonorBrowse({
  items,
  slotId,
  activeModId = "",
  onPick,
  onExit,
  renderSearch,
}) {
  useTr();
  const packs = catalogDonorPacks(items);
  const [packId, setPackId] = useState("");
  const [packQuery, setPackQuery] = useState("");
  const [gunQuery, setGunQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const found = useMemo(
    () => searchDonorPacks(packs, packQuery),
    [packs, packQuery],
  );
  const open = packId ? packs.find((pack) => pack.id === packId) || null : null;
  const activePackId = activeModId
    ? packs.find((pack) => pack.guns.some((gun) => gun.id === activeModId))
        ?.id || ""
    : "";

  /* Кнопка, по которой пришли, пропала из панели: фокус — на «← Модели» / «← Все ганпаки», а не в никуда. */
  const nav = useRef(null);
  useEffect(() => {
    nav.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [packId]);

  const search = open
    ? renderSearch({
        label: tr("Найти ствол"),
        placeholder: tr("Название"),
        value: gunQuery,
        onChange: setGunQuery,
      })
    : renderSearch({
        label: tr("Найти ганпак"),
        placeholder: tr("Название пака или вид оружия"),
        value: packQuery,
        onChange: (text) => {
          setPackQuery(text);
          setLimit(PAGE);
        },
      });

  return (
    <>
      {search}
      <div className="gun-donor-nav" ref={nav}>
        <Button
          variant="ghost"
          size="sm"
          icon={<Icons.ArrowLeft />}
          onClick={
            open
              ? () => {
                  setPackId("");
                  setGunQuery("");
                }
              : onExit
          }
        >
          {open ? tr("Все ганпаки") : tr("Модели")}
        </Button>
        <span className="gun-donor-where">
          <b>{open ? open.name : tr("Ганпаки каталога")}</b>
          {open && (
            <small>{fill(tr("Стволов: {N}"), { N: open.guns.length })}</small>
          )}
        </span>
      </div>
      {open ? (
        <GunGrid
          pack={open}
          query={gunQuery}
          targetSlot={slotId}
          activeModId={activeModId}
          onPick={onPick}
        />
      ) : (
        <PackGrid
          packs={found}
          query={packQuery}
          limit={limit}
          activePackId={activePackId}
          onOpen={setPackId}
          onMore={() => setLimit((value) => value + STEP)}
          onFold={() => setLimit(PAGE)}
        />
      )}
    </>
  );
}
