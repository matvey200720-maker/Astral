/*
 * «Удаление объектов» (каталог → Оптимизация, владелец 13.12.2026): плотный список переключателей без картинок. Включил пункт — Astral убирает
 * эти объекты из игры или упрощает их; выключил — штатное возвращается. Каждый пункт ставится сам и уходит в игру сразу (очередь
 * установки, `use-objects-model.js`), ничего про установку здесь не решается: список читает то, что стоит, и нажатия отдаёт очереди.
 *
 * Сверху — плашка «включённый пункт убирает эти объекты из игры»: так владелец просил объяснить людям, что пункт не «улучшает», а
 * убирает. Ниже — поиск и «Только включённые», потом группы по смыслу (`objects-groups.js`): у группы счётчик и свой общий переключатель,
 * у пункта — плитка с переключателем, меткой «+FPS», статусом очереди и словами отказа (`PartTile` — та же, что была в окне «Что входит»).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  OPTIMIZATION_FPS,
  OPTIMIZATION_LAYER_MAP,
} from "@modovik/optimizer/layers.js";
import { localizedText } from "@modovik/optimizer";
import Button from "../../../components/ui/Button.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Switch from "../../../components/ui/Switch.jsx";
import TextField from "../../../components/ui/TextField.jsx";
import { PickGrid } from "../../../components/ui/PickTile.jsx";
import {
  ArrowUUpLeft,
  ArrowUUpRight,
  Check,
  Prohibit,
  Warning,
} from "../../../components/ui/icons.jsx";
import { useTr } from "../../../locales/ui.js";
import {
  PartTile,
  partText,
} from "../../../components/desktop/workshop/optimizer/OptimizationPartsDialog.jsx";
import { fillCopy } from "../../../components/desktop/workshop/optimizer/optimizer-copy.js";
import { takeOptimizerFocus } from "../../workshop/optimizer-focus.js";
import { OBJECT_GROUPS, cardOfObjectPart } from "./objects-groups.js";
import { useObjectsModel } from "./use-objects-model.js";
import "../../../components/desktop/workshop/optimizer/optimizer-frame.css";
import "./optimization-page.css";

/* Метка прироста кадров у слоя: «+FPS» или «немного FPS» — те же слова, что у слоёв мода (`OPTIMIZATION_FPS`). */
function fpsTag(part, locale) {
  const fps = part.kind === "layer" ? OPTIMIZATION_LAYER_MAP[part.id]?.fps : "";
  return fps ? localizedText(OPTIMIZATION_FPS[fps], locale) : "";
}

function Warn() {
  const tr = useTr();
  return (
    <aside className="ocat-warn" role="note" aria-labelledby="ocat-warn-title">
      <Warning className="ocat-warn-mark" aria-hidden="true" />
      <div className="ocat-warn-copy">
        <h2 id="ocat-warn-title">
          {tr("Включённый пункт убирает эти объекты из игры")}
        </h2>
        <ul>
          <li>
            {tr(
              "Включили пункт — Astral убирает эти объекты из игры или упрощает их. Выключили — в игру возвращается штатное.",
            )}
          </li>
          <li>
            {tr(
              "Каждый пункт уходит в игру сразу: игра при этом должна быть закрыта, а ход виден в «Загрузках».",
            )}
          </li>
          <li>
            {tr(
              "Включённые раньше остаются на месте. Вернуть всё как было — «Выключить всё», последнее нажатие отменяет Ctrl+Z.",
            )}
          </li>
        </ul>
      </div>
    </aside>
  );
}

function Summary({ model }) {
  const tr = useTr();
  const { copy, supported, history, inGame, total } = model;
  return (
    <div className="opf-summary ocat-summary">
      <span className="opf-history">
        <button
          type="button"
          className="opf-icon"
          disabled={!history.canUndo}
          onClick={history.undo}
          aria-label={tr("Отменить действие")}
          title={tr("Отменить действие")}
        >
          <ArrowUUpLeft />
        </button>
        <button
          type="button"
          className="opf-icon"
          disabled={!history.canRedo}
          onClick={history.redo}
          aria-label={tr("Повторить действие")}
          title={tr("Повторить действие")}
        >
          <ArrowUUpRight />
        </button>
      </span>
      <span
        className="opf-pill"
        data-on={supported && inGame > 0 ? "true" : undefined}
      >
        {supported && inGame > 0 && (
          <i aria-hidden="true">
            <Check weight="bold" />
          </i>
        )}
        {supported
          ? fillCopy(copy.status, { count: inGame, total })
          : copy.desktopOnly}
      </span>
      <Button
        variant="secondary"
        size="sm"
        icon={<Prohibit />}
        disabled={!model.canOffAll}
        onClick={model.offAll}
      >
        {copy.offAll}
      </Button>
    </div>
  );
}

/* «Пришли с оптимизации мода»: что он меняет — словами, его слои помечены, «назад» — к его странице. */
function FromMod({ focus, copy }) {
  if (!focus) return null;
  return (
    <section className="ocat-from" role="note">
      <p>
        {fillCopy(copy.fromModNote, {
          name: focus.source,
          facts: focus.facts.join("; ").toLowerCase(),
        })}
      </p>
      {focus.back && (
        <Button variant="secondary" size="sm" onClick={focus.back}>
          {fillCopy(copy.backTo, { name: focus.source })}
        </Button>
      )}
    </section>
  );
}

function Group({ entry, parts, model, focus }) {
  const tr = useTr();
  const { copy, locale, supported } = model;
  const title = tr(entry.title);
  const all = entry.parts;
  const count = all.filter(model.isOn).length;
  const allOn = count === all.length;
  const toggleAll = () => model.pressParts(all, !allOn, title);
  return (
    <section
      className="opf-card ocat-group"
      data-group={entry.id}
      aria-label={title}
    >
      <header className="opf-card-head">
        <div>
          <h3>{title}</h3>
          <span>{fillCopy(copy.partsCount, { count, total: all.length })}</span>
        </div>
        <Switch
          checked={allOn}
          disabled={!supported}
          label={`${allOn ? copy.disable : copy.enable}: ${title}`}
          onChange={toggleAll}
        />
      </header>
      <PickGrid
        label={title}
        className="optimization-parts-grid ocat-objects-grid"
      >
        {parts.map((part) => (
          <PartTile
            key={`${part.kind}:${part.id}`}
            card={cardOfObjectPart(part)}
            part={part}
            title={title}
            locale={locale}
            copy={copy}
            on={model.isOn(part)}
            disabled={!supported}
            onToggle={(_card, on) =>
              model.pressParts([part], on, partText(part, locale).title)
            }
            fromMod={focus?.layers.includes(part.id) ? focus.source || " " : ""}
            extraTags={[fpsTag(part, locale)].filter(Boolean)}
            status={model.statusOf(part)}
          />
        ))}
      </PickGrid>
    </section>
  );
}

export default function ObjectsPage({ onNotice = null }) {
  const tr = useTr();
  const model = useObjectsModel({ onNotice });
  const { copy, locale } = model;
  const [focus] = useState(takeOptimizerFocus);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState("all");
  const root = useRef(null);

  /* С оптимизации мода — к первой его части: список длинный, а человек пришёл за ней. */
  useEffect(() => {
    if (!focus) return;
    root.current
      ?.querySelector(".optimization-part-tile.is-from-mod")
      ?.scrollIntoView?.({ block: "center" });
  }, [focus]);

  const needle = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      OBJECT_GROUPS.map((entry) => ({
        entry,
        parts: entry.parts.filter((part) => {
          if (shown === "on" && !model.isOn(part)) return false;
          if (!needle) return true;
          const text = partText(part, locale);
          return `${text.title} ${text.summary} ${tr(entry.title)}`
            .toLowerCase()
            .includes(needle);
        }),
      })).filter((group) => group.parts.length),
    // `tr` меняется вместе с языком, `model.isOn` — с очередью и записями.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [needle, shown, locale, model.isOn, tr],
  );

  return (
    <div className="ocat-page ocat-objects" ref={root}>
      <header className="catalog-main-head ocat-head">
        <div className="catalog-main-heading">
          <h1 className="catalog-title">{tr("Удаление объектов")}</h1>
          <p className="catalog-main-status">
            {tr(
              "Выберите, без чего играть легче: каждый пункт включается отдельно",
            )}
          </p>
        </div>
        <Summary model={model} />
      </header>
      <Warn />
      <FromMod focus={focus} copy={copy} />
      <div className="ocat-tools">
        <TextField
          className="ocat-search"
          value={query}
          onChange={setQuery}
          placeholder={tr("Найти пункт")}
          aria-label={tr("Найти пункт")}
        />
        <SegmentedControl
          label={tr("Какие пункты показать")}
          value={shown}
          onChange={setShown}
          options={[
            { value: "all", label: tr("Все") },
            { value: "on", label: tr("Включённые") },
          ]}
        />
      </div>
      {groups.length ? (
        groups.map(({ entry, parts }) => (
          <Group
            key={entry.id}
            entry={entry}
            parts={parts}
            model={model}
            focus={focus}
          />
        ))
      ) : (
        <p className="ocat-empty">
          {shown === "on" && !needle
            ? tr("Пока ничего не включено")
            : tr("Ничего не нашлось")}
        </p>
      )}
    </div>
  );
}
