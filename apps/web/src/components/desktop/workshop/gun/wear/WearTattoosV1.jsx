/*
 * Тату игры на вкладке «Тело» мастерской одежды V1 (11.12.2026, кадр владельца к альфе 155: «вот тут вот дизайн в одежде подфиксить вот эти моменты»).
 * Прежняя сетка (`ClothingTattooPicker`) ставила три ряда выбора подряд — «Татуировки / Грим / Блэкворк», «Все / Торс / Руки / Ноги» и «По частям тела»,
 * — а под ними ещё подпись «Торс 327»; плитки — на светло-серой подложке, «+ Своя тату» — одна в своём ряду. Здесь один выбор «где на теле»
 * (торс, руки, ноги, грим, блэкворк), подпись раздела — только когда разделов в сетке несколько (левая и правая рука, виды грима), «+ Своя тату»
 * — первой плиткой той же сетки, плитки — как у вещей V1 (`.ui-v1-tile`), подложка тёмная со светлым пятном под рисунком: тёмная тушь видна,
 * тема не режется. Прежняя сетка остаётся у прежней мастерской (релиз и бета).
 */

import { useMemo, useState } from "react";
import { CaretDown, CaretUp, Check, Plus } from "../../../../ui/icons.jsx";
import { V1Syllables } from "../../../../ui/v1/V1Syllables.jsx";
import Button from "../../../../ui/Button.jsx";
import SegmentedControl from "../../../../ui/SegmentedControl.jsx";
import { tr, useTr } from "../../../../../locales/ui.js";
import {
  useFoundGameRoot,
  useGameTattooList,
} from "../../../../../features/clothing/tattoo-set.js";
import {
  BLACKWORK_SECTIONS,
  BLACKWORK_TILES,
} from "../../../../../features/clothing/blackwork.js";
import {
  tattooSource,
  tattooTitle,
} from "../../../../../features/clothing/tattoo-names.js";
import {
  TattooPicture,
  facingWord,
  tattooPrice,
  tattooRows,
  tattooSectionLabel,
  tattooZoneLabel,
  useGridPortion,
  useTattooPictureMemory,
} from "../../../clothing/ClothingTattooPicker.jsx";
import BlackworkTilePicture from "../../../clothing/BlackworkTilePicture.jsx";
import { dataLangOf } from "../../../catalog/data-lang.js";

const EMPTY = Object.freeze([]);

/* Где на теле: части тела у татуировок, грим (лицо и шея) и блэкворк — одним рядом. */
export const TATTOO_SECTIONS_V1 = Object.freeze([
  { value: "torso", label: "Торс", kind: "tattoo", zone: "torso" },
  { value: "arms", label: "Руки", kind: "tattoo", zone: "arms" },
  { value: "legs", label: "Ноги", kind: "tattoo", zone: "legs" },
  { value: "makeup", label: "Грим", kind: "makeup", zone: "all" },
  { value: "blackwork", label: "Блэкворк", kind: "blackwork", zone: "all" },
]);

const fold = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/ё/g, "е");

/**
 * Строки сетки раздела: подписи частей тела остаются, только если частей в сетке несколько. Поиск («Название или номер») ищет по всем тату
 * и гриму игры, а не только по выбранной части тела: имя знают, а где оно набито — нет.
 */
export function sectionRows(
  tattoos,
  { section = "torso", gender = "male", query = "" } = {},
) {
  const chosen =
    TATTOO_SECTIONS_V1.find((item) => item.value === section) ||
    TATTOO_SECTIONS_V1[0];
  const rows = String(query).trim()
    ? [
        ...tattooRows(tattoos, {
          gender,
          kind: "tattoo",
          zone: "all",
          order: "zones",
          query,
        }),
        ...tattooRows(tattoos, {
          gender,
          kind: "makeup",
          zone: "all",
          order: "zones",
          query,
        }),
      ]
    : tattooRows(tattoos, {
        gender,
        kind: chosen.kind,
        zone: chosen.zone,
        order: "zones",
        query,
      });
  const zones = rows.filter((row) => row.type === "zone").length;
  return zones > 1 ? rows : rows.filter((row) => row.type !== "zone");
}

function OwnTile({ own, section }) {
  if (!own) return null;
  return (
    <button
      type="button"
      className="ui-v1-tile is-own"
      onClick={() => own.onClick(section)}
      disabled={own.disabled}
      title={own.title || own.label}
    >
      <span className="ui-v1-tile-image" aria-hidden="true">
        <Plus />
        {own.hint ? <small>{own.hint}</small> : null}
      </span>
      <span className="ui-v1-tile-name">
        + <V1Syllables text={own.label} />
      </span>
    </button>
  );
}

function Heading({ title, count }) {
  return (
    <div className="wear-v1-tattoo-zone">
      <span>{title}</span>
      <small>{count}</small>
    </div>
  );
}

export default function WearTattoosV1({
  gameRoot = "",
  /* Поиск строки «Тело». */
  query = "",
  gender = "male",
  /* Ключи тату на теле. */
  picked = EMPTY,
  /* Какое тату сейчас ложится на тело. */
  busy = "",
  onPick,
  /* «+ Своя тату»: `{ label, hint, title, onClick }` — первой плиткой сетки. */
  own = null,
}) {
  useTr();
  useTattooPictureMemory();
  const { root, detecting } = useFoundGameRoot(gameRoot);
  const { status, tattoos, error } = useGameTattooList(root);
  const [section, setSection] = useState("torso");
  /* Группы блэкворка, раскрытые по «Показать ещё». */
  const [opened, setOpened] = useState(() => new Set());
  const chosen = useMemo(() => new Set(picked), [picked]);
  const blackwork = section === "blackwork";
  const rows = useMemo(
    () =>
      blackwork ? EMPTY : sectionRows(tattoos, { section, gender, query }),
    [tattoos, section, gender, query, blackwork],
  );
  const { limit, more, needsMore } = useGridPortion(
    rows.length,
    `${query}|${section}|${status}`,
  );
  const needle = fold(query);
  const blackTiles = useMemo(
    () =>
      BLACKWORK_TILES.filter(
        (item) => !needle || fold(tr(item.title)).includes(needle),
      ),
    [needle],
  );
  const toggleGroup = (id) =>
    setOpened((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const tile = ({ key, on, title, name, picture, onClick }) => (
    <button
      key={key}
      type="button"
      className={`ui-v1-tile wear-v1-tattoo${on ? " is-on" : ""}`}
      aria-pressed={on}
      aria-busy={busy === key}
      aria-label={title}
      disabled={Boolean(busy)}
      lang={dataLangOf(title)}
      title={title}
      onClick={onClick}
    >
      <span className="ui-v1-tile-image">
        {picture}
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

  /* Что под рядом выбора: плитки или слово, почему их нет. «+ Своя тату» стоит первой в любом случае — рисовать можно и без игры. */
  let body;
  let note = "";
  if (blackwork) {
    body = BLACKWORK_SECTIONS.flatMap((group) => {
      const tiles = blackTiles.filter((item) => item.section === group.id);
      if (!tiles.length) return [];
      const further = tiles.filter((item) => item.more);
      const held =
        Boolean(needle) || further.some((item) => chosen.has(item.key));
      const open = held || opened.has(group.id);
      const shown = open ? tiles : tiles.filter((item) => !item.more);
      return [
        <Heading key={group.id} title={tr(group.title)} count={tiles.length} />,
        ...shown.map((item) =>
          tile({
            key: item.key,
            on: chosen.has(item.key),
            title: tr(item.title),
            name: tr(item.title),
            picture: (
              <span className="wear-tattoo-pic" data-has-picture="">
                <BlackworkTilePicture item={item} gender={gender} />
              </span>
            ),
            onClick: () => onPick?.(item),
          }),
        ),
        ...(further.length && !held
          ? [
              <div key={`${group.id}:more`} className="wear-v1-tattoo-more">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={open ? <CaretUp /> : <CaretDown />}
                  aria-expanded={open}
                  onClick={() => toggleGroup(group.id)}
                >
                  {open
                    ? tr("Скрыть")
                    : `${tr("Показать ещё ·")} ${further.length}`}
                </Button>
              </div>,
            ]
          : []),
      ];
    });
    if (!body.length)
      note = tr("По запросу «{query}» тату нет.").replace("{query}", query);
  } else if (detecting) note = tr("Ищу игру…");
  else if (status === "no-game")
    note = tr("Тату игры Astral читает из папки GTA V — укажи её в «Моделях».");
  else if (status === "error")
    note = tr("Тату игры не прочитались: {error}").replace("{error}", error);
  else if (status !== "ready") note = tr("Ищу тату в игре…");
  else if (!rows.length)
    note = query
      ? tr("По запросу «{query}» тату нет.").replace("{query}", query)
      : tr("В игре нет тату этой зоны.");
  else
    body = rows.slice(0, limit).map((row) => {
      if (row.type === "zone")
        return (
          <Heading
            key={row.key}
            title={tattooSectionLabel(row.zone)}
            count={row.count}
          />
        );
      const { tattoo } = row;
      const name = tattooTitle(tattoo);
      const title = [
        name,
        tattooSource(tattoo),
        [tattooZoneLabel(tattoo.zone), facingWord(tattoo.facing)]
          .filter(Boolean)
          .join(" · "),
        tattooPrice(tattoo),
      ]
        .filter(Boolean)
        .join(" · ");
      return tile({
        key: row.key,
        on: chosen.has(row.key),
        title,
        name,
        picture: (
          <TattooPicture
            gameRoot={root}
            tattooKey={row.key}
            zone={tattoo.zone}
          />
        ),
        onClick: () => onPick?.(tattoo),
      });
    });

  return (
    <div className="wear-v1-tattoos" role="group" aria-label={tr("Тату игры")}>
      <SegmentedControl
        label={tr("Где на теле")}
        size="sm"
        className="wear-v1-tattoo-where"
        options={TATTOO_SECTIONS_V1.map(({ value, label }) => ({
          value,
          label: tr(label),
        }))}
        value={section}
        onChange={setSection}
      />
      <div className="ui-v1-gallery is-lg wear-v1-tattoo-grid">
        <OwnTile own={own} section={section} />
        {body}
        {note ? (
          <p className="wear-v1-note wear-v1-tattoo-note">{note}</p>
        ) : null}
        {!blackwork && needsMore ? (
          <span ref={more} className="wear-v1-tattoo-tail" aria-hidden="true" />
        ) : null}
      </div>
    </div>
  );
}
