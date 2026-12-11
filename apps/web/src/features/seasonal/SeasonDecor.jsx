import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { hold } from "../../components/ui/useHolds.js";
import { createPortal } from "react-dom";
import { primeAnchors, useAnchored } from "./anchor.js";
import { useEditorRoomOpen } from "../../components/ui/useEditorRoom.js";
import { useAttentionAllows } from "../../attention.js";
import { useMotionEnabled } from "../../motion-preference.js";
import { Wreath } from "./FirDecor.jsx";
import HeroFirs from "./HeroFirs.jsx";
import LineFir from "./LineFir.jsx";
import { useClumps } from "./clumps.js";
import RailSpiral from "./RailSpiral.jsx";
import { CornerGrove, HostGarland } from "./Strands.jsx";
import Ambient from "./Ambient.jsx";
import { Flake } from "./Flake.jsx";
import Frost from "./Frost.jsx";
import OrbitSnow from "./OrbitSnow.jsx";
import { useSeason } from "./season.js";
import SeasonSettingsCard from "./SeasonSettingsCard.jsx";
import SeasonSprite from "./SeasonSprite.jsx";
import SeasonStrip from "./SeasonStrip.jsx";
import Snow from "./Snow.jsx";
import { seedOf } from "./snow-kit.js";
import SnowCap from "./SnowCap.jsx";
import Snowbank from "./Snowbank.jsx";
import WindowKit from "./WindowKit.jsx";
import EditorWinter from "./EditorWinter.jsx";
import SnowDrift from "./SnowDrift.jsx";
import { targetOf } from "./target-index.js";
import { TARGETS } from "./winter-targets.js";

// Украшения, которые цепляются к чужим экранам без правок их разметки: что куда цепляется — `winter-targets.js`.
const SELECTOR = TARGETS.map((target) => target.selector).join(",");
// Без зимы (вне сезона или выключатель в «Внешнем виде») слой рисует одну карточку выключателей — и ищет тогда только её. Прокрутка каталога правит
// DOM на каждом шаге, и поиск всех целей с `matches` по каждой, наблюдатель видимости на карточках и перерисовка по нему шли и с выключенной
// зимой: ~59 мс на секунду рывка сетки (perf-catalog-ui-0912).
const QUIET_SELECTOR = TARGETS.filter((target) => target.kind === "settings")
  .map((target) => target.selector)
  .join(",");
// запись цели для элемента: `target-index.js` (не `find` с `matches` по всему списку)
const specOf = targetOf;

let counter = 0;
const names = new WeakMap();
const nameOf = (element) => {
  if (!names.has(element)) names.set(element, `host${(counter += 1)}`);
  return names.get(element);
};
// Панель с текстом у верхней кромки: свисы заходят на её лицо всего на несколько точек (`Snowbank.jsx`).
const PANEL_LIP = 0.3;

// Место в тесной стопке одинаковых карточек (`stack: true`): снег только у верхней, как на сайте.
const placeOf = (element, spec) =>
  spec.stack
    ? element.previousElementSibling?.matches(spec.selector)
      ? "lower"
      : "top"
    : "";

// Где живёт шапка панели: панель, обрезающая содержимое, отдаёт купол родителю (иначе от него осталась бы одна губа на тексте).
const clips = (element) => {
  const style = getComputedStyle(element);
  return [style.overflowX, style.overflowY].some(
    (value) => value === "hidden" || value === "clip" || value === "auto",
  );
};

// Seed от id карточки: тот же снег у той же карточки при любой перерисовке окна.
const seedOfCard = (element) =>
  element.dataset.modId ||
  element.dataset.id ||
  element.getAttribute("aria-label") ||
  element.querySelector("h3, .selective-tile-name")?.textContent?.trim() ||
  nameOf(element);
const same = (a, b) =>
  a.length === b.length && a.every((item, index) => item === b[index]);

// Полоса календаря встаёт в поток сразу за баннером. Высоту баннера главная считает по размеру ленты, и вставку она не
// заметила бы: лента на один кадр меняет высоту, и расчёт идёт заново с полосой на месте.
function StripSlot({ hero }) {
  const [slot] = useState(() =>
    Object.assign(document.createElement("div"), {
      className: "xmas-strip-slot",
    }),
  );
  useLayoutEffect(() => {
    hero.after(slot);
    const latest = hero.parentElement?.querySelector(".editorial-latest");
    let frame = 0;
    if (latest) {
      latest.style.minHeight = `${latest.offsetHeight + 1}px`;
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          latest.style.minHeight = "";
        });
      });
    }
    return () => {
      cancelAnimationFrame(frame);
      if (latest) latest.style.minHeight = "";
      slot.remove();
    };
  }, [hero, slot]);
  return createPortal(<SeasonStrip />, slot);
}

// Сугроб внутри хозяина у нижнего края; хозяину без позиции (боковая рейка) её даёт `useAnchored`.
function DriftHost({ element, seed, height }) {
  useAnchored(element);
  return createPortal(<SnowDrift seed={seed} height={height} clip />, element);
}

// Где лежит иней: у карточки-витрины, где подпись стоит под кадром (`frostIn` записи цели, «Сборки»), — в самом кадре; иначе светлая
// кромка инея шла по всей карточке и слева от подписи спускалась линией ниже кадра (владелец, 10.12.2026). Кадра нет — на карточке.
const frostHostOf = (element, spec) =>
  (spec.frostIn && element.querySelector(spec.frostIn)) || element;

// Вид инея по записи цели: true — карточка (узор у каждой третьей), "strong" — крупный кадр, "quiet" — окно, "rim" — только кромка.
const frostVariant = (frost) =>
  frost === true
    ? "sparse"
    : frost === "rim"
      ? "rim"
      : frost === "quiet"
        ? "quiet"
        : "two";

// Корень страницы, которую приложение держит в документе скрытой, пока открыта другая.
const HIDDEN_PAGE = '.desktop-content[aria-hidden="true"]';

// Падающий снег на экранах каталога: один слой на окно (position: fixed под строкой заголовка, поверх страницы, мимо мыши).
// Он не лежит в самой странице: страница каталога бывает в несколько экранов высотой, и слой в её размер весил бы десятки МБ.
// Снег идёт в два слоя по глубине: дальний и средний — за страницей (виден в просветах между карточками, карточки его закрывают), ближний —
// поверх неё, крупные размытые хлопья проходят перед карточками.
const BACK = ["far", "mid"];
const FRONT = ["near"];

// Ближний снег лежит внутри прокручиваемой колонки (`.desktop-main`), первым её ребёнком, на липком узле нулевой высоты (`.xmas-snow-hold`,
// `seasonal.css`): он стоит на месте экрана, как и прежний `position: fixed`, но принадлежит прокрутке колонки. Холст поверх колонки вне её
// (раньше — прямой ребёнок окна) композитор считает слоем, который может перехватить жест, и спрашивает у главного потока, какую
// область прокручивать (`FindScrollTargetOnMainThread` в трассе): прокрутка на каждой странице начиналась с главного потока
// (perf-catalog-ui 09.12.2026). Липкий узел входит в ту же цепочку прокрутки, и цель находит сам композитор.
// `undefined` — узел ещё не поставлен (первый кадр), `null` — колонки нет (тесты, другая раскладка): тогда снег ложится в окно, как раньше.
function useColumnSnowHost() {
  const [host, setHost] = useState(undefined);
  useLayoutEffect(() => {
    const column = document.querySelector(".desktop-app > .desktop-main");
    if (!column) {
      setHost(null);
      return undefined;
    }
    const node = document.createElement("div");
    node.className = "xmas-snow-hold";
    node.setAttribute("aria-hidden", "true");
    column.prepend(node);
    setHost(node);
    return () => node.remove();
  }, []);
  return host;
}

function ScreenSnow() {
  const root = document.querySelector(".desktop-app");
  const host = useColumnSnowHost();
  if (!root) return null;
  return (
    <>
      {createPortal(
        <Snow className="xmas-snow-screen is-back" single layers={BACK} />,
        root,
      )}
      {host === undefined
        ? null
        : createPortal(
            <Snow
              className={`xmas-snow-screen${host ? " is-held" : ""}`}
              single
              layers={FRONT}
            />,
            host || root,
          )}
    </>
  );
}

// Открытые окна для правила «гирлянда не уходит под окна» (`winter.css`) — метками на окне приложения, а не `:has()` по
// всему окну: тот браузер перепроверял бы на каждую правку (`has-invalidation.test.jsx`).
const OPEN_WINDOWS =
  ".desktop-overlay-host > .ui-dialog-backdrop:not(.is-kept)";
// у панелей у рейки (корзина, настройки) гирлянды стоят поверх; под прочими окнами гаснут
const RAIL_PANELS = ".cart-drawer-backdrop, .settings-window-backdrop";
/* Окно, припаркованное скрытым (Dialog keep: настройки после прогрева). Украшения в нём не ставятся, пока его не открыли (08.12):
   прогрев настроек через 10 с после старта открывает окно кусками, высота панелей растёт на каждый кусок, и шапка снега в
   невидимом окне мерилась и перерисовывала свой svg 7–11 раз в секунду (замер стенда: «ResizeObserver measure 6,7/с» на
   Главной). Открытие снимает `is-kept` и `aria-hidden` в одной правке — слой видит её сразу и ставит украшения тем же ходом. */
const KEPT_WINDOW = ".ui-dialog-backdrop.is-kept";

/* Правки внутри svg и холстов редакторов слой не замечает (10.12.2026, большая карта: зум лагает). Сцена карты
   перестраивает свой svg на ключевых кадрах колеса, и каждый такой пакет правок будил поиск целей по всему документу
   (17 мс за 3 с колеса при ×4). Целей украшений там нет: все они — блоки страницы (`winter-targets.js`). `[data-season-skip]` —
   пометка холста редактора. Появился или ушёл сам холст — это правка его родителя, её слой видит, как прежде. */
const INERT = "svg, [data-season-skip]";
const inert = (record) => {
  const node = record.target;
  const element = node?.nodeType === 1 ? node : node?.parentElement;
  return Boolean(element?.closest(INERT));
};

function useWindowMarks() {
  const held = useRef(new Map());
  const mark = useCallback((name, on) => {
    const drop = held.current.get(name);
    if (!on) {
      drop?.();
      held.current.delete(name);
      return;
    }
    const app = document.querySelector(".desktop-app");
    if (app && !drop) held.current.set(name, hold(app, name));
  }, []);
  useEffect(() => {
    const own = held.current;
    return () => {
      own.forEach((drop) => drop());
      own.clear();
    };
  }, []);
  return useCallback(() => {
    const open = [...document.querySelectorAll(OPEN_WINDOWS)];
    mark("xw-window-open", open.length > 0);
    mark(
      "xw-modal-open",
      open.some((backdrop) => !backdrop.matches(RAIL_PANELS)),
    );
  }, [mark]);
}

export default function SeasonDecor() {
  const season = useSeason();
  // В редакторах и студиях мастерской падающего снега нет: там работают (страница мастерской держит и полки, и редакторы).
  const editing = useEditorRoomOpen();
  const motion = useMotionEnabled();
  const attentive = useAttentionAllows("decor");
  useClumps(season.on && season.snow && motion && attentive && !editing);
  const [seen, setSeen] = useState([]);
  const visible = useRef(new Set());
  const [shown, setShown] = useState([]);
  const [screens, setScreens] = useState([]);
  const markWindows = useWindowMarks();
  const selector = season.on ? SELECTOR : QUIET_SELECTOR;

  // Находит хозяев: после каждой пачки правок DOM, не чаще раза в 150 мс.
  useEffect(() => {
    let timer = 0;
    const watcher =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries)
                entry.isIntersecting
                  ? visible.current.add(entry.target)
                  : visible.current.delete(entry.target);
              // Прокрутка будит наблюдатель на каждой кромке: набор часто тот же, и новый массив перерисовал бы слой и все украшения зря.
              const next = [...visible.current].filter(
                (element) => element.isConnected,
              );
              setShown((prev) => (same(prev, next) ? prev : next));
            },
            { rootMargin: "400px" },
          )
        : null;
    const watched = new Set();
    const scan = () => {
      timer = 0;
      markWindows();
      // `skip` записи цели: внутри таких блоков эта запись ничего не цепляет (карточка обновления остаётся без снега)
      const found = [...document.querySelectorAll(selector)].filter(
        (element) => {
          if (element.closest(KEPT_WINDOW)) return false;
          const skip = specOf(element)?.skip;
          return !skip || !element.closest(skip);
        },
      );
      const fresh = [];
      for (const element of found) {
        if (watched.has(element)) continue;
        watched.add(element);
        fresh.push(element);
        if (watcher) watcher.observe(element);
        else visible.current.add(element);
      }
      // Позиции новых хозяев — одним проходом чтения, до того как украшения начнут писать в DOM (см. `anchor.js`).
      primeAnchors(fresh);
      for (const element of [...watched]) {
        if (element.isConnected) continue;
        watched.delete(element);
        visible.current.delete(element);
        watcher?.unobserve(element);
      }
      setSeen((prev) => (same(prev, found) ? prev : found));
      // Страница каталога остаётся в документе скрытой, когда человек ушёл на другой экран (`aria-hidden` на её корне): снег на
      // окно идёт только пока открыта сама страница, иначе он падал бы на «Библиотеке» и в «Настройках» (замер 14.11).
      const open = found.filter(
        (element) =>
          specOf(element)?.kind === "screen" && !element.closest(HIDDEN_PAGE),
      );
      setScreens((prev) => (same(prev, open) ? prev : open));
      if (!watcher) {
        const next = [...visible.current].filter(
          (element) => element.isConnected,
        );
        setShown((prev) => (same(prev, next) ? prev : next));
      }
    };
    const queue = () => {
      if (!timer) timer = window.setTimeout(scan, 150);
    };
    // Окно и панель получают снег и гирлянду в том же кадре, в каком появились, а не через паузу (владелец 25.11: «без резкого
    // перехода»); остальные правки страницы копятся.
    // и припаркованное окно, которое открыли или спрятали: его `aria-hidden` меняется вместе с `is-kept`
    const opened = (records) =>
      records.some((record) =>
        record.type === "attributes"
          ? record.target.classList?.contains("ui-dialog-backdrop")
          : record.target.matches?.(".desktop-overlay-host") &&
            [...record.addedNodes].some((node) =>
              node.classList?.contains("ui-dialog-backdrop"),
            ),
      );
    scan();
    const mutations = new MutationObserver((records) => {
      if (records.every(inert)) return;
      if (!opened(records)) return queue();
      window.clearTimeout(timer);
      scan();
    });
    mutations.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-hidden"],
    });
    // Сетка перестраивается в другое число колонок: соседи и зазоры меняются без правок DOM.
    window.addEventListener("resize", queue);
    return () => {
      window.clearTimeout(timer);
      mutations.disconnect();
      window.removeEventListener("resize", queue);
      watcher?.disconnect();
    };
  }, [markWindows, selector]);

  const hosts = useMemo(
    () =>
      seen.filter((element) => {
        const spec = specOf(element);
        if (spec?.kind !== "cap") return Boolean(spec);
        return shown.includes(element);
      }),
    [seen, shown],
  );
  // Панель «Загрузки» закрывает страницу целиком: слой окна под ней никто не видит, и он не рисуется.
  const covered = seen.some((element) =>
    ["pagesnow", "backsnow"].includes(specOf(element)?.kind),
  );
  const onScreen = screens.length > 0 && !covered && !editing;
  // Открыта панель у рейки: гирлянда рейки переезжает в слой окон над затемнением и не обрывается о край панели.
  const railLift = seen.some(
    (element) =>
      specOf(element)?.rail &&
      element.isConnected &&
      !element.closest(".is-kept"),
  )
    ? document.querySelector("[data-desktop-overlay-host]")
    : null;
  const railRaise = seen.some(
    (element) => specOf(element)?.raise && element.isConnected,
  );
  return (
    <>
      {createPortal(<SeasonSprite />, document.body)}
      {season.on && <Ambient root={document.querySelector(".desktop-app")} />}
      {onScreen && season.on && <ScreenSnow />}
      {hosts.map((element) => {
        const spec = specOf(element);
        // Класс сменился после попадания в список: описания у элемента больше нет, украшать нечего.
        if (!spec) return null;
        return (
          <Fragment key={nameOf(element)}>
            {spec.kind === "cap" && season.on && (
              <>
                {spec.bank === false ? (
                  <SnowCap
                    host={element}
                    seed={seedOfCard(element)}
                    outline={spec.outline}
                    thickness={spec.thickness}
                    ice={spec.ice}
                  />
                ) : spec.panel && clips(element) && element.parentElement ? (
                  <Snowbank
                    host={element.parentElement}
                    anchor={element}
                    place={placeOf(element, spec)}
                    seed={seedOfCard(element)}
                    thickness={spec.thickness}
                    ice={spec.ice}
                    lip={PANEL_LIP}
                  />
                ) : (
                  <Snowbank
                    host={element}
                    seed={seedOfCard(element)}
                    place={placeOf(element, spec)}
                    outline={spec.outline}
                    thickness={spec.thickness}
                    ice={spec.ice}
                    sink={spec.sink}
                    whole={spec.whole}
                    lip={spec.panel ? PANEL_LIP : 0}
                  />
                )}
                {spec.frost && (
                  <Frost
                    host={frostHostOf(element, spec)}
                    seed={seedOfCard(element)}
                    strong={spec.frost === "strong"}
                    variant={frostVariant(spec.frost)}
                  />
                )}
              </>
            )}
            {spec.kind === "hero" && season.on && (
              <>
                {/* верх героя — прямо под гирляндой окна, а снег на гирлянды не кладём (владелец 26.11): сугроб на этой
                    кромке есть, только когда гирлянда выключена в настройках */}
                {!season.garland && (
                  <Snowbank
                    host={element}
                    seed="hero"
                    thickness={9}
                    ice={false}
                  />
                )}
                <Frost host={element} seed="hero" strong />
                <HeroFirs host={element} />
                {season.calendarOn && <StripSlot hero={element} />}
              </>
            )}
            {spec.kind === "drift" && season.on && (
              <DriftHost
                element={element}
                seed={seedOfCard(element)}
                height={spec.height}
              />
            )}
            {spec.kind === "editor" && season.on && (
              <EditorWinter body={element} />
            )}
            {spec.kind === "settings" &&
              season.decor &&
              createPortal(<SeasonSettingsCard />, element)}
            {spec.kind === "wreath" &&
              season.on &&
              createPortal(
                <Wreath size={48} className="xmas-wreath-title" />,
                element,
              )}
            {spec.kind === "pagesnow" &&
              season.on &&
              createPortal(<Snow className="xmas-snow-page" single />, element)}
            {(spec.kind === "drawer" || spec.kind === "window") &&
              season.on && (
                <WindowKit
                  host={element}
                  spec={spec}
                  seed={seedOfCard(element)}
                  garland={season.garland}
                />
              )}
            {spec.kind === "backsnow" && season.on && (
              <>
                {createPortal(
                  <Snow className="xmas-snow-back" single />,
                  element,
                )}
                {spec.kit && (
                  <WindowKit
                    host={element}
                    spec={{ kind: "window", ...spec.kit }}
                    seed={seedOfCard(element)}
                    garland={season.garland}
                  />
                )}
              </>
            )}
            {spec.kind === "orbit" && season.on && <OrbitSnow host={element} />}
            {spec.kind === "screen" && spec.corner && season.on && (
              <CornerGrove host={element} />
            )}
            {spec.kind === "garland" && season.on && season.garland && (
              <HostGarland host={element} edge={spec.edge} inset={spec.inset} />
            )}
            {spec.kind === "rail" && season.on && (
              <>
                <DriftHost element={element} seed="rail" height={9} />
                {season.garland && !editing && (
                  <RailSpiral
                    host={element}
                    lift={railLift}
                    raise={railRaise}
                  />
                )}
              </>
            )}
            {spec.kind === "fir" &&
              season.on &&
              createPortal(
                <LineFir
                  seed={seedOfCard(element)}
                  className={spec.className}
                />,
                element,
              )}
            {spec.kind === "frost" && season.on && (
              <Frost
                host={element}
                seed={seedOfCard(element)}
                strong={spec.frost === "strong"}
                variant={frostVariant(spec.frost)}
                avoid={spec.avoid}
              />
            )}
            {spec.kind === "flake" &&
              season.on &&
              createPortal(
                <Flake
                  seed={seedOf(seedOfCard(element))}
                  size={22}
                  className="xw-empty-flake"
                />,
                element,
              )}
          </Fragment>
        );
      })}
    </>
  );
}
