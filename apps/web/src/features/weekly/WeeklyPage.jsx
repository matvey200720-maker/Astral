import "./weekly.css";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowSquareOut,
  CaretLeft,
  CaretRight,
  Check,
  Lock,
} from "../../components/ui/icons.jsx";
import Button from "../../components/ui/Button.jsx";
import { tr, useTr } from "../../locales/ui.js";
import { trFill } from "../../locales/tr-fill.js";
import { openLink } from "../../components/desktop/settings/open-link.js";
import { communityLinks } from "../../components/desktop/desktopShellDefaults.js";
import { coverFor } from "../../utils/catalogMedia.js";
import { coverThumbUrl } from "../../utils/cover-thumb.js";
import { modCardKickerParts } from "../../catalog-utils.js";
import { cardWideCopy } from "../catalog/card-wide-copy.js";
import { prizeGunCount } from "../catalog/prize-pack.js";
import { isAuthorUnknown, modAuthor } from "../catalog/catalog-authors.js";
import ModName from "../../components/desktop/catalog/ModName.jsx";
import { dataLangOf } from "../../components/desktop/catalog/data-lang.js";
import { SideGlyph } from "./weekly-glyphs.jsx";
import {
  stepWeeklyVariant,
  useWeeklyVariant,
  weeklyVariantLabel,
} from "./weekly-variant.js";
import { cardsWord, countdown, shortDay, unopenedWord } from "./weekly-copy.js";
import {
  WEEKLY_SIDES,
  flipWeeklyCard,
  refreshWeekly,
  unopenedCount,
  useWeekly,
} from "./weekly-store.js";

/*
 * «Витрина недели» (макет «Итог: витрина над корзиной», 05.12.2026): каждую неделю три мода бустерам сервера Discord и три —
 * поддержавшим проект; смена в понедельник 00:00 по Москве (время даёт сервер). Карты лежат рубашкой вверх; открыть их может
 * только своя сторона: буст — карты буста, поддержка — карты поддержки. Перевёрнутая карта — карточка каталога: обложка во
 * всю карту, имя на ней, «Открыть» ведёт на настоящую страницу мода (там «Установить» по обычной логике).
 *
 * История копится, только пока статус активен; закончился — моды остаются в каталоге, но «Недоступно» до нового буста или
 * поддержки. Что открыто и что в истории, решает сервер (`GET /api/v1/app/weekly`, главный процесс — `weekly-client.js`).
 */

const SUPPORTERS_URL = `${import.meta.env?.VITE_MODOVIK_SITE_URL || "https://astral-mods.online"}/supporters`;

const SIDE_NAME = { boost: "Буст", support: "Поддержка" };
const ENDED = {
  boost: "Буст закончился {0}",
  support: "Поддержка закончилась {0}",
};
const ENDED_NOTE = {
  boost: "Буст закончился {0} — история закрыта, пока не забустите снова",
  support:
    "Поддержка закончилась {0} — история закрыта, пока не поддержите снова",
};
const OPEN_THESE = {
  boost: "Чтобы открыть эти карты, забустьте сервер",
  support: "Чтобы открыть эти карты, поддержите проект",
};
// Наклон и подъём карт веером: три — как в макете, две и одна — спокойнее.
const FAN = {
  1: [[0, 0]],
  2: [
    [-4, 4],
    [4, 4],
  ],
  3: [
    [-7, 12],
    [0, -8],
    [7, 12],
  ],
};

const pad = (value) => String(value).padStart(2, "0");
// Карты веером наклонены: рамка повёрнутой карты выше прямой (333 против 308 px), хотя сами карты одного размера.
const FANNED = "row-height";

// Ганпак по самому паку, а не по наличию частей: у редукса части тоже есть, но это не стволы.
const isGunpack = (mod) =>
  mod?.domain?.weapon?.pack === true ||
  mod?.catalogSubcategory === "Ганпаки" ||
  [mod?.catalogSlot, mod?.slot].includes("gunpack");

/** Строка под именем: «18 стволов · @автор», у остального — раздел каталога и автор. */
function summaryOf(mod, language) {
  const guns = isGunpack(mod) ? prizeGunCount(mod) : 0;
  const what = guns
    ? cardWideCopy(language).weapons(guns)
    : modCardKickerParts(mod, "", language).text;
  const name = isAuthorUnknown(mod) ? "" : modAuthor(mod);
  const handle = name
    ? name.startsWith("@")
      ? name
      : `@${name.replace(/\s+/g, "")}`
    : "";
  return [what, handle].filter(Boolean).join(" · ");
}

/** Минутные часы для обратного отсчёта: страница открыта — шаг раз в полминуты. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function Countdown({ nextChangeAt }) {
  const now = useNow();
  const left = countdown(nextChangeAt, now);
  return (
    <div className="wk-countdown">
      <span className="wk-countdown-label">{tr("сменится через")}</span>
      <span className="wk-chip">{trFill("{0} дн", pad(left.days))}</span>
      <span className="wk-chip">{trFill("{0} ч", left.hours)}</span>
      <span className="wk-chip">{trFill("{0} мин", left.minutes)}</span>
    </div>
  );
}

function Tabs({ data, flipped, tab, onTab, language }) {
  return (
    <div className="wk-tabs" role="tablist" aria-label={tr("Витрина недели")}>
      {WEEKLY_SIDES.map((side) => {
        const open = data.status[side];
        const ended = !open && data.lastSeen[side];
        const left = open ? unopenedCount(data, flipped, side) : 0;
        const label = ended
          ? trFill(ENDED[side], shortDay(language, ended))
          : `${tr(SIDE_NAME[side])} · ${
              left
                ? unopenedWord(language, left)
                : cardsWord(
                    language,
                    open
                      ? data.current[side].mods.length
                      : data.current[side].count,
                  )
            }`;
        return (
          <button
            type="button"
            role="tab"
            key={side}
            id={`wk-tab-${side}`}
            aria-controls="wk-stage"
            aria-selected={tab === side}
            className={`wk-tab${tab === side ? " is-active" : ""}`}
            data-side={side}
            data-open={open || undefined}
            onClick={() => onTab(side)}
          >
            <SideGlyph side={side} className="wk-tab-glyph" />
            {label}
            {!open && <Lock className="wk-tab-lock" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

function CardBack({ side, open, onFlip }) {
  const face = (
    <>
      <span className="wk-ring">
        <SideGlyph side={side} size={40} />
      </span>
      <span className="wk-back-word">
        {open ? (
          tr("Перевернуть")
        ) : (
          <>
            <Lock aria-hidden="true" />
            {tr("Закрыто")}
          </>
        )}
      </span>
    </>
  );
  return open ? (
    <button
      type="button"
      className="wk-card is-back is-open"
      data-side={side}
      data-audit-ignore={FANNED}
      onClick={onFlip}
    >
      {face}
    </button>
  ) : (
    <div
      className="wk-card is-back is-closed"
      data-side={side}
      data-audit-ignore={FANNED}
    >
      {face}
    </div>
  );
}

/** Цвета карты места: «‹ подпись N/M ›», выбор запоминается на группу и общий с каталогом. */
function VariantStep({ choice }) {
  const { variants, shown } = choice;
  const index = Math.max(
    0,
    variants.findIndex((variant) => variant.id === shown?.id),
  );
  const label = weeklyVariantLabel(shown);
  return (
    <div className="wk-variant" role="group" aria-label={tr("Вариант")}>
      <button
        type="button"
        className="wk-variant-step"
        aria-label={tr("Предыдущий вариант")}
        onClick={() => stepWeeklyVariant(choice, -1)}
      >
        <CaretLeft aria-hidden="true" />
      </button>
      <span className="wk-variant-label" title={label} aria-live="polite">
        {label}
      </span>
      <span className="wk-variant-count">
        {index + 1}/{variants.length}
      </span>
      <button
        type="button"
        className="wk-variant-step"
        aria-label={tr("Следующий вариант")}
        onClick={() => stepWeeklyVariant(choice, 1)}
      >
        <CaretRight aria-hidden="true" />
      </button>
    </div>
  );
}

function CardFront({
  mod: card,
  allMods,
  side,
  installed,
  fresh,
  onSelect,
  language,
}) {
  // Место недели — одна карта на группу вариантов: показывается выбранный цвет, «Открыть» ведёт на него.
  const choice = useWeeklyVariant(card, allMods, installed);
  const mod = choice.shown;
  const cover = mod ? coverThumbUrl(coverFor(mod)) : "";
  const name = mod?.name || "";
  return (
    <article
      className={`wk-card is-front${fresh ? " is-fresh" : ""}`}
      data-side={side}
      data-audit-ignore={FANNED}
      aria-label={name || undefined}
    >
      <div
        className="wk-front-cover"
        style={cover ? { backgroundImage: `url('${cover}')` } : undefined}
      >
        {mod && installed.includes(mod.id) && (
          <span className="wk-front-done">
            <Check aria-hidden="true" />
            {tr("Установлено")}
          </span>
        )}
        {/* Карты веером повёрнуты (±7°): прямые рамки имени и строки под ним пересекаются только из-за наклона, а не на глаз. */}
        {mod && (
          <div className="wk-front-text" data-audit-ignore="text-overlap">
            {choice.variants.length > 1 && <VariantStep choice={choice} />}
            <b lang={dataLangOf(name)}>
              <ModName name={name} />
            </b>
            <small lang={dataLangOf(name)}>{summaryOf(mod, language)}</small>
          </div>
        )}
      </div>
      <button
        type="button"
        className="wk-card-open"
        disabled={!mod}
        onClick={() => mod && onSelect?.(mod)}
      >
        {tr("Открыть")}
      </button>
    </article>
  );
}

function Stage({
  data,
  flipped,
  tab,
  byId,
  allMods,
  installed,
  onSelect,
  language,
}) {
  const [fresh, setFresh] = useState(() => new Set());
  const open = data.status[tab];
  const ids = open ? data.current[tab].mods : [];
  const count = open ? ids.length : data.current[tab].count;
  const fan = FAN[count] || FAN[3];
  const anyOpen = WEEKLY_SIDES.some((side) => data.status[side]);
  const both = WEEKLY_SIDES.every((side) => data.status[side]);
  const ended = !open && data.lastSeen[tab];

  const flip = (id) => {
    setFresh((value) => new Set(value).add(id));
    flipWeeklyCard(id);
  };

  let note = null;
  if (open && count > 0)
    note = (
      <p className="wk-note">
        {both
          ? tr("Вкладки переключаются: открывайте карты буста и поддержки")
          : tr(
              "Нажмите на карту — она перевернётся. «Открыть» ведёт на страницу мода, как в каталоге, там «Установить»",
            )}
      </p>
    );
  else if (!open) {
    const text = ended
      ? trFill(ENDED_NOTE[tab], shortDay(language, ended))
      : anyOpen
        ? tr(OPEN_THESE[tab])
        : tr("Чтобы открыть карты, забустьте сервер или поддержите проект");
    const sides = anyOpen && !ended ? [tab] : WEEKLY_SIDES;
    note = (
      <div className="wk-ask">
        <span>{text}</span>
        {sides.includes("boost") && (
          <Button
            variant="secondary"
            size="sm"
            className="wk-ask-button"
            data-side="boost"
            icon={<SideGlyph side="boost" />}
            trailing={<ArrowSquareOut aria-hidden="true" />}
            onClick={() => openLink(communityLinks.discord)}
          >
            {tr("Забустить в Discord")}
          </Button>
        )}
        {sides.includes("support") && (
          <Button
            variant="secondary"
            size="sm"
            className="wk-ask-button"
            data-side="support"
            icon={<SideGlyph side="support" />}
            trailing={<ArrowSquareOut aria-hidden="true" />}
            onClick={() => openLink(SUPPORTERS_URL)}
          >
            {tr("Поддержать проект")}
          </Button>
        )}
      </div>
    );
  }

  return (
    <section
      id="wk-stage"
      className="wk-stage"
      data-side={tab}
      data-open={open || undefined}
      role="tabpanel"
      aria-labelledby={`wk-tab-${tab}`}
    >
      <div className="wk-fan">
        {count === 0 && (
          <p className="wk-history-empty wk-week-empty">
            {tr("Карты этой недели ещё не выложены")}
          </p>
        )}
        {Array.from({ length: count }, (_, index) => {
          const [tilt, lift] = fan[index] || [0, 0];
          const style = {
            "--wk-tilt": `${tilt}deg`,
            "--wk-lift": `${lift}px`,
            "--wk-delay": `${index * 0.8}s`,
          };
          const id = ids[index];
          const key = id || `closed-${index}`;
          return (
            <div className="wk-slot" style={style} key={key}>
              {open && flipped.ids.includes(id) ? (
                <CardFront
                  mod={byId.get(id)}
                  allMods={allMods}
                  side={tab}
                  installed={installed}
                  fresh={fresh.has(id)}
                  onSelect={onSelect}
                  language={language}
                />
              ) : (
                <CardBack side={tab} open={open} onFlip={() => flip(id)} />
              )}
            </div>
          );
        })}
      </div>
      {note}
    </section>
  );
}

/** Плитка истории: карта места прошлой недели показывает выбранный цвет её группы. */
function HistoryTile({
  card,
  allMods,
  side,
  available,
  installed,
  onSelect,
  language,
}) {
  const { shown: mod } = useWeeklyVariant(card, allMods, installed);
  const cover = coverThumbUrl(coverFor(mod));
  const name = mod.name || "";
  return (
    <article
      className={`wk-tile${available ? "" : " is-locked"}`}
      data-side={side}
      aria-label={name || undefined}
    >
      <div
        className="wk-tile-cover"
        style={{ backgroundImage: `url('${cover}')` }}
      >
        <span className="wk-tile-side">
          <SideGlyph side={side} size={12} />
        </span>
        {installed.includes(mod.id) && (
          <span
            className="wk-tile-done"
            role="img"
            aria-label={tr("Установлено")}
          >
            <Check aria-hidden="true" />
          </span>
        )}
        <div className="wk-tile-text">
          <b lang={dataLangOf(name)}>
            <ModName name={name} />
          </b>
          <small lang={dataLangOf(name)}>{summaryOf(mod, language)}</small>
        </div>
      </div>
      {available ? (
        <button
          type="button"
          className="wk-tile-open"
          onClick={() => onSelect?.(mod)}
        >
          {tr("Открыть")}
        </button>
      ) : (
        <button type="button" className="wk-tile-open" disabled>
          <Lock aria-hidden="true" />
          {tr("Недоступно")}
        </button>
      )}
    </article>
  );
}

function History({ data, byId, allMods, installed, onSelect, language }) {
  const anyOpen = WEEKLY_SIDES.some((side) => data.status[side]);
  const items = [];
  const seen = new Set();
  for (const entry of data.history)
    for (const id of entry.mods) {
      const key = `${entry.side}:${id}`;
      const mod = byId.get(id);
      if (seen.has(key) || !mod) continue;
      seen.add(key);
      items.push({
        key,
        id,
        mod,
        side: entry.side,
        available: data.status[entry.side],
      });
    }
  const note =
    !anyOpen && items.length
      ? tr(
          "собрано за время буста или поддержки · снова откроется, когда они вернутся",
        )
      : tr("моды недель, когда у вас был буст или поддержка");
  return (
    <section className="wk-history" aria-labelledby="wk-history-title">
      <div className="wk-history-head">
        <h2 id="wk-history-title">{tr("История")}</h2>
        <span>{note}</span>
      </div>
      {items.length ? (
        <div className="wk-history-grid">
          {items.map(({ key, mod, side, available }) => (
            <HistoryTile
              key={key}
              card={mod}
              allMods={allMods}
              side={side}
              available={available}
              installed={installed}
              onSelect={onSelect}
              language={language}
            />
          ))}
        </div>
      ) : (
        <p className="wk-history-empty">
          <Lock aria-hidden="true" />
          {tr(
            "История начнётся с недели, когда вы забустите сервер или поддержите проект",
          )}
        </p>
      )}
    </section>
  );
}

export default function WeeklyPage({
  mods = [],
  catalogMods = [],
  installed = [],
  onSelect,
  language = "ru",
}) {
  useTr();
  const { phase, data, flipped } = useWeekly();
  const [picked, setPicked] = useState(null);
  useEffect(() => {
    void refreshWeekly();
  }, []);
  const byId = useMemo(() => {
    const map = new Map();
    for (const mod of [...(catalogMods || []), ...(mods || [])])
      if (mod?.id) map.set(mod.id, mod);
    return map;
  }, [mods, catalogMods]);
  // Каталог без повторов: из него берутся цвета карт (варианты группы, которые сервер открыл месту).
  const allMods = useMemo(() => [...byId.values()], [byId]);
  const ready = Array.isArray(installed) ? installed : [];

  if (!data)
    return (
      <div
        className="desktop-page wk-page"
        aria-busy={phase === "loading" || phase === "idle" || undefined}
      >
        <header className="wk-head">
          <h1>{tr("Витрина недели")}</h1>
        </header>
        {phase === "signedout" || phase === "offline" ? (
          <p className="wk-history-empty">
            {phase === "signedout"
              ? tr("Войдите в Astral, чтобы открыть витрину")
              : tr("Нет связи с облаком")}
          </p>
        ) : (
          <section className="wk-stage is-waiting" aria-hidden="true">
            <div className="wk-fan">
              {FAN[3].map(([tilt, lift], index) => (
                <div
                  className="wk-slot"
                  key={index}
                  style={{
                    "--wk-tilt": `${tilt}deg`,
                    "--wk-lift": `${lift}px`,
                  }}
                >
                  <div className="wk-card is-back is-closed" />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );

  const tab =
    picked ?? WEEKLY_SIDES.find((side) => data.status[side]) ?? "boost";
  return (
    <div className="desktop-page wk-page">
      <header className="wk-head">
        <h1>
          {data.week
            ? trFill("Витрина недели · неделя {0}", data.week)
            : tr("Витрина недели")}
        </h1>
        <Countdown nextChangeAt={data.nextChangeAt} />
      </header>
      <Tabs
        data={data}
        flipped={flipped}
        tab={tab}
        onTab={setPicked}
        language={language}
      />
      <Stage
        data={data}
        flipped={flipped}
        tab={tab}
        byId={byId}
        allMods={allMods}
        installed={ready}
        onSelect={onSelect}
        language={language}
      />
      <History
        data={data}
        byId={byId}
        allMods={allMods}
        installed={ready}
        onSelect={onSelect}
        language={language}
      />
    </div>
  );
}
