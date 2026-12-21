import "./mod-card-wide.css";
import "./card-gallery.css";
import "./card-poster-motion.css";
import {
  Fragment,
  Suspense,
  createContext,
  lazy,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ImageSquare, PencilSimpleLine } from "../../../../ui/icons.jsx";
import Button from "../../../../ui/Button.jsx";
import DetailTopbar from "../../../../ui/DetailTopbar.jsx";
import EditorSkeleton from "../../../../ui/EditorSkeleton.jsx";
import Skeleton from "../../../../ui/Skeleton.jsx";
import { tr, useTr } from "../../../../../locales/ui.js";
import {
  isCatalogBundle,
  variantSiblings,
} from "../../../../../catalog-utils.js";
import { cardProjectsOf } from "../../../../../features/catalog/card-projects.js";
import { cardWideCopy } from "../../../../../features/catalog/card-wide-copy.js";
import { packBrowseCopy } from "../../../../../features/catalog/pack-browse-copy.js";
import { useCatalogFavorites } from "../../../../../features/catalog/use-catalog-favorites.js";
import { hasPartPackage } from "../../../../../features/catalog/part-workshop.js";
import { partKindOf } from "../../../../../features/catalog/part-kind.js";
import { useComponentChoice } from "../../../../../features/catalog/bundles/component-actions.js";
import { modEditor } from "../../../../../features/catalog/mod-editor.js";
import { isReduxPack } from "../../../../../features/catalog/redux-gallery.js";
import {
  isGrantedMod,
  isPrizeGunpack,
  prizeGunCount,
} from "../../../../../features/catalog/prize-pack.js";
import { isCatalogWork } from "../../../../../features/workshop/works/catalog-work.js";
import { useLoopAvailability } from "../../../../../features/live-loop/useLoopAvailability.js";
import { loopAvailabilityKnown } from "../../../../../features/live-loop/loop-availability.js";
import { LOOP_PREVIEW_MODES, loopCardModeOfPart, modsWantLoops, ownEffectRefused, useKnownWeaponGroups, useOwnEffectRefusals } from "../../../../../features/live-loop/loop-preview-source.js";
import { usePreviewPoster } from "../../../../../features/live-loop/loop-poster.js";
import { canPreviewMod, previewKindOfMod } from "../../../../../features/catalog/preview/preview-entry.js";
import { packContentsCopy } from "../../../../../features/catalog/pack-contents-copy.js";
import { soundWeaponRows } from "../../../../../features/catalog/sound-rows.js";
import { soundDetailEntry } from "../../../../../features/catalog/sound-detail.js";
import { soundRow } from "../../../../../features/catalog/sound-packs.js";
import { humanFailure } from "../../../../../utils/installFailure.js";
import {
  PLACED_ART_PX,
  pageThumbUrl,
} from "../../../../../utils/cover-thumb.js";
import ModShareLink from "../../ModShareLink.jsx";
import { modComponentsLabel } from "../../modActionCopy.js";
import ModSounds, { soundCopy } from "../../ModSounds.jsx";
import { bundleComponentTotal } from "../modCardFacts.js";
import { soundRowFacts } from "../sound-row-facts.js";
import { isClothingCard } from "../ModCardParts.jsx";
import { ModelView } from "../ModelWindow.jsx";
import ModComponents, { hasComponents } from "../ModComponents.jsx";
import ModPlaced from "../ModPlaced.jsx";
import ModVariantSwitch from "../ModVariantSwitch.jsx";
import { modColoursOf } from "../../../../../features/clothing/colour-mapping.js";
import ClothingColourPick from "../../../clothing/ClothingColourPick.jsx";
import { ActionNotes, ActionRow, ActionsProvider } from "./WideActions.jsx";
import CardFeed from "./CardFeed.jsx";
import CardGallery from "./CardGallery.jsx";
/* Не по `import()`: отдельный кусок со своими стилями давал вторую отрисовку и пересчёт стилей всей страницы на открытии (замер ×4, 13.12). */
import SoundDetail from "./sound-detail/SoundDetail.jsx";
import { useLivingSlides } from "./living-slides.js";
import CardHead from "./CardHead.jsx";
import { SideDrawer } from "./CardOverlay.jsx";
import { PlayerBody } from "./CardPlayers.jsx";
import { RowPlay, RowStudio } from "./WideRowButtons.jsx";
import { usePickReturn } from "../use-pick-return.js";
import { useFrameColour } from "./use-frame-colour.js";
import {
  WIDE_GUN,
  WIDE_PLAIN,
  WIDE_REDUX,
  WIDE_SOUND,
  gunScene,
  gunSelection,
  liveTargetOf,
  loopFirstScene,
  loopFrameKey,
  posterOf,
  previewTargetOf,
  serverVariants,
  soundSelection,
  stageIndexOf,
  toggledOff,
  weaponTiles,
} from "./wide-model.js";

/*
 * Живой вид кадра — правилом, а не списком разделов (владелец 18.12.2026, одно замечание четыре раза за час — оружие, прицел, мини-карта, таймцикл:
 * «предпросмотр не просил нажатие»). У кадра есть живой вид — он встаёт сам при открытии карточки и при переходе на кадр, без ▶ и без ■; Esc уходит странице
 * («назад»), если сам вид его не забрал (полёт по залу). Все виды, что дают кадру `previewFor`:
 *   mod    — живой вид самого мода (`previewKindOfMod`: прицел, мини-карта, большая карта, таймцикл, место и работа растительности…) — сам;
 *   part   — живой вид части редукса (те же виды и петли эффектов) — сам;
 *   model  — 3D ствола (ганпак, одиночный ган) — сам;
 *   person — примерка одежды на персонаже — по щелчку: Desktop собирает персонажа из игры человека (секунды работы и сотни МБ), а цвет вещи выбирают до неё;
 *   player — ролик, YouTube, сутки таймцикла роликом — по щелчку: звук и трафик без спроса, у них свой ▶ «Смотреть видео».
 * Виды, что встают сами, отмечают свой первый показанный кадр, и плитка входа держится до него (`tileWait`).
 */
const LIVE_VIEWS = Object.freeze({ mod: "auto", part: "auto", model: "auto", person: "click", player: "click" });
const AUTO_VIEWS = new Set(Object.keys(LIVE_VIEWS).filter((type) => LIVE_VIEWS[type] === "auto"));
/*
 * 3D ствола встаёт сам (владелец 18.12.2026: «чтобы сразу когда нажимаешь на карточку любого гана или гп там карточка оружия была уже 3d моделькой»), но не
 * в тот же такт, что кадр сменился: при быстром листании холст и модель не заводятся на каждом пролетевшем кадре. Пока ждёт и пока модель едет — картинка слайда.
 */
const MODEL_SETTLE_MS = 200;

/*
 * Страница мода — «карточки» (21.11.2026, макет владельца «Да, очень хорошо, делаем такой дизайн»); до этого — карточка «Пульт» с правой панелью. Одна раскладка на все виды модов.
 *
 *   сверху:  «←», путь и справа «Установить», карандаш (если он есть у этого мода), сердечко, корзина, «Скопировать ссылку»;
 *   галерея: большой кадр и край следующего, листается плавно (`CardGallery`); у сборок, редуксов и звуков первым стоит видео; нажатие на кадр — предпросмотр по виду мода;
 *   название и теги, одна строка об авторе (`CardHead`);
 *   разделитель и лента «Подборка модов» (`CardFeed`).
 *
 * Карандаш. У набора (сборка, редукс, ганпак, пак звуков) открывает панель справа «Состав»: части с тумблерами, «В редактор» там, где редактор часть умеет, внизу «Установить N из M».
 * У одиночного мода (одежда, прицел, эффекты, трассеры) ведёт сразу в редактор мастерской. Если мод редактором не поддерживается, карандаша нет вовсе.
 *
 * Предпросмотр (`openEntry`, слово владельца 06.12.2026: «просто нажимать на картинку, и он должен быть сразу в этой картинке без доп окна»): нажатие на кадр запускает его вид прямо в
 * кадре галереи, того же размера, на месте картинки — ролик, YouTube и сутки играют; одежда — на персонаже в 3D; ствол — 3D-моделью; миникарта, прицел, таймцикл, арена, место и живая
 * петля эффекта — их живым видом. Есть только картинка — картинка и остаётся, окна нет. Esc, «Остановить предпросмотр» или другой кадр снимают вид (он отпускает видеочип сам), и на месте
 * снова картинка. Строка панели «Состав» запускает вид части так же, в кадре: панель закрывается, кадр части становится текущим.
 *
 * Данные и логика установки те же, что у «Пульта»: `view` страницы мода, `describePage`, `useModInstall`, `useBundleInstall`, `useComponentChoice` — меняется только то, где это стоит.
 */

const InlinePreview = lazy(
  () => import("../../../../../features/catalog/preview/InlinePreview.jsx"),
);
const WideComponents = lazy(() => import("./WideComponentsPanel.jsx"));

const HIDDEN = { display: "none" };

// Окно поверх страницы (диалог, подложка оверлейного хоста): Esc — его, вид в кадре не снимается (как у «назад», `DetailTopbar`).
const WINDOW_OPEN = "[role='dialog'], .desktop-overlay-host [role='presentation']";

/* Метка живого вида в кадре по его роду (`previewKindOfMod`): слова раздела каталога; у места своего слова нет — общая метка. */
const LIVE_KIND_WORDS = Object.freeze({
  minimap: "minimap",
  timecycle: "timecycle",
  crosshair: "crosshair",
  arenas: "arenas",
  tracer: "tracers",
  hit: "hit-effects",
  kill: "kill-effects",
});
const liveKindLabel = (kind, language) =>
  packContentsCopy(language).kinds?.[LIVE_KIND_WORDS[kind]] ||
  tr("Живой предпросмотр");

/* Esc снимает вид в кадре. Вид может забрать Esc себе, пока ему есть что закрыть раньше (полёт по залу арены: первый Esc выходит из полёта, второй снимает вид), — страж
   `registerEscape`, как у окна `PreviewWindow`. Клавишу ловим в фазе перехвата: страница под видом по этому Esc «назад» не уходит.
   Вид, что встаёт сам (`stoppable` ложно), Esc не снимает: Esc, который вид не забрал себе, уходит странице, как на кадре-картинке. */
function useLiveEscape(on, stop, stoppable = true) {
  const guard = useRef(null);
  const stopping = useRef(stop);
  stopping.current = stop;
  const registerEscape = useCallback((next) => {
    guard.current = next;
    return () => {
      if (guard.current === next) guard.current = null;
    };
  }, []);
  useEffect(() => {
    if (!on) return undefined;
    const onKey = (event) => {
      if (event.key !== "Escape" || document.querySelector(WINDOW_OPEN)) return;
      if (!stoppable) {
        if (!event.repeat && guard.current?.(event)) {
          event.stopPropagation();
          event.preventDefault();
        }
        return;
      }
      event.stopPropagation();
      if (event.repeat) return;
      if (guard.current?.(event)) {
        event.preventDefault();
        return;
      }
      stopping.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [on, stoppable]);
  return registerEscape;
}

/* ---------- карандаш: правка в мастерской ---------- */

export function EditButton({
  view,
  size = "sm",
  className = "xw-icon xw-tool",
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  // Вещь с несколькими расцветками: карандаш сперва спрашивает, какую править (владелец, 29.10.2026); с одной — ведёт сразу.
  const [picking, setPicking] = useState(false);
  const colours = useMemo(
    () =>
      isClothingCard(view.mod) ? modColoursOf(view.mod, view.language) : [],
    [view.mod, view.language],
  );
  if (!view.editor) return null;
  const edit = async (colour = "") => {
    if (busy) return;
    setBusy(true);
    setFailure("");
    try {
      await view.onEdit(typeof colour === "string" ? colour : "");
    } catch (error) {
      setFailure(
        humanFailure(error, view.language) || String(error?.message || ""),
      );
    } finally {
      setBusy(false);
    }
  };
  const hint =
    view.cardCopy.editor[view.editor.copyKey || view.editor.kind]?.hint ||
    view.cardCopy.edit;
  return (
    <>
      <Button
        variant="secondary"
        size={size}
        className={className}
        icon={<PencilSimpleLine />}
        ariaLabel={view.cardCopy.edit}
        title={hint}
        aria-busy={busy || undefined}
        disabled={busy}
        onClick={colours.length > 1 ? () => setPicking(true) : () => edit()}
      />
      {picking && (
        <ClothingColourPick
          mod={view.mod}
          colours={colours}
          onClose={() => setPicking(false)}
          onPick={(letter) => {
            setPicking(false);
            void edit(letter);
          }}
        />
      )}
      {failure && (
        <span className="xw-tool-failure" role="alert">
          {failure}
        </span>
      )}
    </>
  );
}

function ComponentsFallback() {
  return (
    <section className="xw-card xw-components is-loading" aria-hidden="true">
      <Skeleton className="xw-components-skeleton" />
    </section>
  );
}

/* ---------- кадры сцены ---------- */

// Кадры, которые рисует галерея: свои, а у таймцикла без ролика — лист суток.
function useSceneItems({ kind, page, loopPart, mod, refusals }) {
  return useMemo(() => {
    const scene = sceneOfPage({ kind, page });
    /* Одиночный трассер, попадания и килл-эффект с записанной петлёй: первым кадром сразу ролик, фото-обложек в ленте нет. */
    if (loopPart) return loopFirstScene({ scene, part: loopPart, cover: page.headCover });
    return refusals ? withRefusalNotes(scene, { kind, page, mod }) : scene;
    // `refusals` — счёт частей без петли (`useOwnEffectRefusals`): кадры пересобираются, когда о новой части это узнали.
  }, [kind, page, loopPart, mod, refusals]);
}

/* Кадр части, чьё попадание — свои частицы автора без кита: на нём обложка печи, а почему ролика нет — в подсказке кадра (`note`), не надписью на картинке. */
function withRefusalNotes(scene, { kind, page, mod }) {
  const partOf = (entry) => {
    if (kind === WIDE_PLAIN) return entry.item?.src && entry.item.src === page.headCover ? mod : null;
    if (kind !== WIDE_REDUX || !entry.key?.startsWith("part:")) return null;
    const id = entry.key.slice(5);
    return (Array.isArray(page.contents) ? page.contents : []).find((tile) => tile?.mod?.id === id)?.mod || null;
  };
  return scene.map((entry) => (ownEffectRefused(partOf(entry)) ? { ...entry, note: tr("Попадание этого мода — свои частицы автора: предпросмотр их пока не показывает") } : entry));
}

function sceneOfPage({ kind, page }) {
  const own =
    kind === WIDE_GUN
      ? gunScene({
          shelf: page.shelf,
          stageItems: page.stageItems,
          cover: page.headCover,
        })
      : page.stageItems;
  const clipFirst = own.find((entry) => entry.item.type === "clip");
  /* Таймцикл и эффекты: сразу ролик, кадров-скриншотов рядом нет (владелец, 15.11.2026). */
  const shots = page.motionOnly && clipFirst ? [clipFirst] : own;
  if (shots.length > 0) return shots;
  if (page.sky)
    return [
      {
        key: `sky:${page.sky.url}`,
        item: { type: "sky", src: page.sky.url, cycle: page.sky },
        name: "",
        model: "",
      },
    ];
  // Без кадров в галерее стоит обложка.
  if (page.headCover)
    return [
      {
        key: `cover:${page.headCover}`,
        item: { type: "image", src: page.headCover },
        name: "",
        model: "",
      },
    ];
  return [];
}

const PLAYED = new Set(["clip", "youtube", "video", "sky"]);

// Подпись ролика — та же, что у него в предпросмотре: сутки таймцикла, очередь карабина или ролик со звуком.
const clipName = (item) =>
  item.effect
    ? tr("Стрельба из карабина")
    : item.silent
      ? tr("Сутки таймцикла")
      : tr("Ролик со звуком");

/* ---------- панель «Состав» ---------- */

// Выбор компонентов сборки живёт на карточке, а не в панели: закрытая панель не должна терять слежение за ходом очереди (`ModComponents`).
const ChoiceContext = createContext(null);

function ChoiceHost({ view, onReturn, children }) {
  const choice = useComponentChoice({
    bundle: view.mod,
    catalog: view.rails?.allMods || [],
    parts: view.parts,
  });
  /* Возврат из каталога («Взять из другого редукса») забирает страница, а не окно «Компоненты»: панель «Состав» закрыта, пока человек ходил в каталог, и окна на странице нет.
     Выбор применяется сразу, панель открывается на сборке, а слот запоминается — окно «Компоненты» встанет на его запись. */
  const [pickedSlot, setPickedSlot] = useState("");
  usePickReturn({
    view,
    choice,
    onReturn: (slot) => {
      setPickedSlot(slot);
      onReturn?.(slot);
    },
  });
  const inner = useMemo(
    () => ({ ...view, choice, pickedSlot }),
    [view, choice, pickedSlot],
  );
  return (
    <ChoiceContext.Provider value={inner}>{children}</ChoiceContext.Provider>
  );
}

// Слова панели по виду набора: заголовок и подпись.
function drawerWords(view, packKind) {
  if (packKind === WIDE_GUN)
    return {
      title: tr("Стволы пака"),
      hint: tr(
        "Ставьте все или только нужные; любой можно открыть в студии оружия",
      ),
    };
  if (packKind === WIDE_SOUND)
    return {
      title: tr("Звуки пака"),
      hint: tr(
        "Ставьте все звуки или только нужные; любой можно открыть в студии звука",
      ),
    };
  return isReduxPack(view.mod)
    ? {
        title: tr("Состав редукса"),
        hint: tr("Что поставить, что заменить своим"),
      }
    : {
        title: tr("Состав сборки"),
        hint: tr("Оставьте нужное, остальное замените или выключите"),
      };
}

/* Окно «Компоненты» (3D, версии, полный список) — значок в шапке панели «Состав» ганпака и пака звуков. У редукса и сборки окна нет (слово владельца 20.12.2026: панель справа — хорошо, окно
   позади неё не нужно; оно и вставало позади, подложка окна ниже слоя панели): всё, что умело оно, — в меню «Изменить» строки (`PartRowTools`). */
function DrawerComponents({ view }) {
  const inner = useContext(ChoiceContext) ?? view;
  return <ModComponents view={inner} size="sm" reopen={false} />;
}

function DrawerBody({
  view,
  packKind,
  shown,
  selection,
  actions,
  onCounts,
  onEntries,
}) {
  const inner = useContext(ChoiceContext) ?? view;
  const { items, current, onShow, onPreview } = shown;
  if (packKind === WIDE_GUN)
    return (
      <Suspense fallback={<ComponentsFallback />}>
        <WideComponents
          kind={WIDE_GUN}
          view={view}
          selection={selection}
          items={items}
          current={current}
          onToggleGun={actions.toggleGun}
          onShow={onShow}
          pen={(row, title) =>
            view.parts.edit && modEditor(row.mod) ? (
              <RowStudio
                tip={title}
                onClick={() =>
                  view.parts.edit(row.mod, { pick: `weapon:${row.id}` })
                }
              />
            ) : null
          }
        />
      </Suspense>
    );
  if (packKind === WIDE_SOUND)
    return (
      <Suspense fallback={<ComponentsFallback />}>
        <WideComponents
          kind={WIDE_SOUND}
          view={view}
          selection={selection}
          items={items}
          current=""
          onToggle={actions.toggleSound}
          onShow={onShow}
          play={actions.play}
          pen={(item) =>
            view.parts.edit && modEditor(item.part) ? (
              <RowStudio
                tip={tr("Откроется студия звука на этом оружии")}
                onClick={() =>
                  view.parts.edit(
                    item.part,
                    item.weapon ? { weapon: item.weapon.id } : undefined,
                  )
                }
              />
            ) : null
          }
        />
      </Suspense>
    );
  return (
    <Suspense fallback={<ComponentsFallback />}>
      <WideComponents
        kind={WIDE_REDUX}
        view={inner}
        items={items}
        current={current}
        onShow={onShow}
        onPreview={onPreview}
        onCounts={onCounts}
        onEntries={onEntries}
      />
    </Suspense>
  );
}

/* ---------- карточка ---------- */

/* Пока код вида в кадре едет (в первый раз), на его месте тот же кадр, что был на слайде: сам слой вида чёрный. У вида петли — первый кадр её ролика. */
function LiveStill({ kind, part, poster }) {
  const mode = LOOP_PREVIEW_MODES.includes(kind) ? kind : "";
  const still = usePreviewPoster(mode, useKnownWeaponGroups(part, mode));
  const src = still.url || (still.status === "pending" ? "" : poster);
  return src ? <img className="xw-live-still" src={src} alt="" draggable="false" /> : null;
}

export default function WideCard({ view, page, kind, opening, pageRef }) {
  useTr();
  /* Какие режимы живой петли записаны (кнопка «Предпросмотр» у трассера, попаданий и килла и живой кадр карточки); пока манифест не прочитан — как раньше. Манифест читается,
     только если у мода или его частей есть вид с петлёй. */
  const loopsWanted = modsWantLoops([view.mod, ...(Array.isArray(page?.contents) ? page.contents : []).map((tile) => tile?.mod)]);
  useLoopAvailability(loopsWanted);
  /* Манифест петель ещё не ответил, а петля у мода может быть: картинка плитки на входе держится — запустится ли вид сам, пока неизвестно (`CardGallery`, `tileWait`). */
  const loopsUnknown = Boolean(loopsWanted) && !loopAvailabilityKnown();
  /* Попадание оказалось своими частицами автора без кита (`ownEffectRefused`): кадр части — снова её обложка, ролика и значка запуска нет. */
  const refusals = useOwnEffectRefusals();
  const copy = cardWideCopy(view.language);
  /* Режим петли у самого мода: у одиночной части-эффекта (не у сборки) с записанной петлёй — или пока манифест не ответил: тогда на кадре ждут постер ролика, а не фото. */
  const loopPart = kind === WIDE_PLAIN && loopCardModeOfPart(view.mod) ? view.mod : null;
  const scene = useSceneItems({ kind, page, loopPart, mod: view.mod, refusals });
  /* После «назад» из редактора выбранный ствол тот же, а не первый кадр (`editor-return.js`: выбор запоминается вместе с прокруткой). */
  const [active, setActive] = useState(() =>
    Math.max(
      0,
      scene.findIndex((entry) => entry.key === view.returnPick),
    ),
  );
  const [items, dropSlide] = useLivingSlides(scene, setActive);
  // Поверх страницы — только панель «Состав»; вид, запущенный в кадре галереи (`live`: ключ кадра, род вида и его данные), живёт на месте картинки.
  const [drawer, setDrawer] = useState(false);
  const [live, setLive] = useState(null);
  /* Кадр, на котором человек сам снял живой вид (■ или Esc): на нём вид сам больше не встаёт, пока кадр не сменят. */
  const [stoppedKey, setStoppedKey] = useState("");
  // Сколько частей сборки включено из скольких (приезжает из панели «Состав»): «Установить 7 из 8» в шапке и внизу панели.
  const [counts, setCounts] = useState(null);
  const entriesRef = useRef([]);
  const [off, setOff] = useState(() => new Set());
  const [offSounds, setOffSounds] = useState(() => new Set());
  const [favorites, toggleFavorite] = useCatalogFavorites();
  /* Один проигрыватель у кадра, списка «Звуки мода» и строк панели «Состав»: нажатый в кадре звук горит и в строке. */
  const soundScope = `mod-sounds:${view.mod.id || view.mod.name || ""}`;

  const tiles = useMemo(() => weaponTiles(page.contents), [page.contents]);
  const selection = useMemo(
    () => gunSelection(tiles, off, hasPartPackage),
    [tiles, off],
  );
  const trackCopy = soundCopy(view.language);
  const soundEntries = useMemo(
    () =>
      kind === WIDE_SOUND
        ? soundWeaponRows(page.contents).map((item) => ({
            id: item.key,
            item,
            facts: soundRowFacts(item, view, trackCopy, ""),
          }))
        : [],
    [kind, page.contents, view, trackCopy],
  );
  const soundSel = useMemo(
    () => soundSelection(soundEntries, offSounds),
    [soundEntries, offSounds],
  );
  /* Открытая карточка звуков (владелец 13.12.2026): звуки живут в своём блоке с выбором ствола, в галерее остаются только ролик и фото. */
  const detailEntries = useMemo(() => {
    if (kind !== WIDE_SOUND && !view.isSound) return [];
    const packed = soundEntries.map(soundDetailEntry).filter(Boolean);
    if (packed.length) return packed;
    /* Не пак (или у строк пака нет файла) — свой звук мода и стволы, названные у него. */
    return soundWeaponRows([{ mod: view.mod, sound: soundRow(view.mod) }])
      .map((item) => soundDetailEntry({ item, facts: soundRowFacts(item, view, trackCopy, "") }))
      .filter(Boolean);
  }, [kind, view, soundEntries, trackCopy]);
  const listening = detailEntries.length > 0;
  /* Обложка звукового мода — картинка волны: на её месте встаёт блок звуков. */
  const coverKey = listening ? items.find((entry) => entry?.item?.type === "image")?.key : undefined;
  const frames = useMemo(() => (coverKey ? items.filter((entry) => entry.key !== coverKey) : items), [coverKey, items]);
  const current = frames[Math.min(active, frames.length - 1)] ?? null;
  const frameColour = useFrameColour({
    mod: view.mod,
    current,
    cover: page.headCover,
    enabled: Boolean(page.clothing),
  });
  const like = {
    on: favorites.has(view.mod.id),
    toggle: () => toggleFavorite(view.mod.id),
  };

  const variants = useMemo(
    () => variantSiblings(view.mod, view.rails?.allMods ?? []),
    [view.mod, view.rails],
  );
  const servers = useMemo(
    () => serverVariants(variants, (variant) => cardProjectsOf(variant)),
    [variants],
  );
  const choice = view.plan.variantChoice;
  // Остальные версии (серые таймциклы и т. п.) — компактный выбор под тегами; версии по серверам стоят тегами-переключателями.
  const variantSwitch =
    choice && !servers ? <ModVariantSwitch view={view} /> : null;

  /* ---------- предпросмотр по виду мода ---------- */

  /* Что запускает нажатие на кадр (всё — в самом кадре): ролик, YouTube и сутки играют; одежда — на персонаже (если у вещи есть модель); мод с живым видом (миникарта, прицел, таймцикл) —
     он; ствол с моделью — 3D; часть редукса с видом — её вид; остальное — картинка остаётся картинкой. */
  const previewFor = (entry) => {
    if (!entry) return { type: "image" };
    if (PLAYED.has(entry.item.type)) return { type: "player" };
    if (page.clothing)
      return page.frameModel ? { type: "person" } : { type: "image" };
    const target =
      kind === WIDE_PLAIN && canPreviewMod(view.mod)
        ? { type: "mod" }
        : previewTargetOf({
            kind,
            current: entry,
            contents: page.contents,
            kindOfPart: previewKindOfMod,
          });
    return liveTargetOf({ current: entry, target }) ?? { type: "image" };
  };
  /* Живая петля на кадре части-эффекта (трассер, попадания, килл-эффект): часть кадра и режим, у которого есть записанная петля; иначе кадр остаётся картинкой. */
  const liveOf = (entry) => {
    if (loopPart && entry?.key === loopFrameKey(loopPart)) return loopPart;
    if (kind !== WIDE_REDUX || !entry?.key?.startsWith("part:")) return null;
    const own = page.contents.find((tile) => tile?.mod && `part:${tile.mod.id}` === entry.key);
    return own && loopCardModeOfPart(own.mod) ? own.mod : null;
  };
  /* Часть, чьё небо стоит на кадре городком: кадр, у которого есть живой вид таймцикла. Ролики и сутки (`PLAYED`) сюда не попадают. */
  const skyOf = (entry) => {
    const found = previewFor(entry);
    if (found.type === "mod") return previewKindOfMod(view.mod) === "timecycle" ? view.mod : null;
    return found.type === "part" && found.kind === "timecycle" ? found.part : null;
  };
  /* Пока вид едет в кадр, на его месте стоит фото кадра; у неба фото из игры не показывается (владелец, 14.12.2026). */
  const liveStillOf = (entry) => (skyOf(entry) ? "" : posterOf(entry.item, page.headCover));
  const badgeOf = (entry) => {
    const { item } = entry;
    if (item.type === "clip") return { play: true, label: clipName(item) };
    if (item.type === "youtube")
      return { play: true, label: tr("Обзор на YouTube") };
    if (item.type === "video")
      return { play: true, label: view.cardCopy.watchVideo };
    if (item.type === "sky")
      return { play: false, label: tr("Сутки таймцикла") };
    const found = previewFor(entry);
    if (found.type === "model")
      return { play: false, label: tr("3D-предпросмотр") };
    if (found.type === "person")
      return { play: false, label: tr("Примерка на персонаже") };
    if (found.type === "mod" || found.type === "part") {
      /* Вид встаёт сам (`autoKey`), значка ▶ на кадре нет (владелец, 17.12.2026). */
      return { play: false, live: true, label: tr("Живой предпросмотр") };
    }
    return null;
  };
  /* Нажатие на текущий кадр: его вид встаёт прямо в кадр; у просто фото вида нет — ничего не открывается. */
  const openEntry = (entry) => {
    if (!entry) return;
    const found = previewFor(entry);
    if (found.type === "image") return;
    setLive({ ...found, key: entry.key, entry, poster: liveStillOf(entry) });
  };
  const openAt = (index) => openEntry(frames[index]);
  /* Другой кадр — вид прежнего снимается: на месте снова картинка, сцена отпускает своё. */
  const choose = (index) => {
    setActive(index);
    setLive(null);
    setStoppedKey("");
  };
  const stopLive = useCallback(() => {
    setLive((now) => {
      if (now) setStoppedKey(now.key);
      return null;
    });
  }, []);
  /*
   * Кадр с петлёй эффекта (трассер, попадания, килл): живой вид встаёт сам, тем же путём, что по нажатию (`openEntry`), — владелец 17.12.2026: «чтобы
   * … сразу показывало и ему не надо было кликать еще». Петля карточки (`LoopCardFrame`) и вид читают одни и те же файлы части (`loadLoopPreview`, кэш
   * окна), а под запущенным видом петля карточки снимается (`CardGallery`: `live` у текущего кадра — null): сцена на кадре одна. Снятый человеком вид сам
   * не возвращается, пока кадр тот же.
   */
  /* Вид у кадра должен уже быть (`previewFor`): манифест петель приходит после первой отрисовки, и ключ появляется вместе с ним. */
  /*
   * Владелец 17.12.2026, «без ▶»: живой вид встаёт сам у каждого кадра с живым видом мода или части — небо, мини-карта, прицел, эффекты с петлёй и без
   * (прежде сам вставал только кадр с петлёй, остальные ждали щелчка по ▶ — слова 06.12 и 14.12 этим заменены). 18.12.2026 — общим правилом (`LIVE_VIEWS`):
   * 3D ствола тоже встаёт сам, чуть погодя (`MODEL_SETTLE_MS`) и тихо; ■ нет ни у одного вида, что встаёт сам. Снятый человеком вид (■ и Esc у примерки и
   * ролика) или отказавшая модель на том же кадре сами не встают.
   */
  const autoType = current && !opening && current.key !== stoppedKey ? previewFor(current).type : "image";
  const autoKey = AUTO_VIEWS.has(autoType) ? current.key : "";
  /* Вид прежнего кадра (вариант сменили, кадр ушёл) не считается: на новом кадре вид встаёт свой. */
  const liveKey = live?.key ?? "";
  useEffect(() => {
    if (!autoKey || liveKey === autoKey) return undefined;
    const entry = frames.find((item) => item.key === autoKey);
    if (!entry) return undefined;
    if (autoType !== "model") {
      openEntry(entry);
      return undefined;
    }
    const timer = window.setTimeout(() => openEntry(entry), MODEL_SETTLE_MS);
    return () => window.clearTimeout(timer);
    // openEntry и frames читаются свежими: запуск решает только ключ кадра и то, стоит ли вид.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoKey, liveKey]);
  /* Вид, что встаёт сам, снять нельзя (■ нет): Esc его не трогает и уходит странице; вид уходит только со сменой кадра. */
  const registerEscape = useLiveEscape(Boolean(live), stopLive, Boolean(live) && !AUTO_VIEWS.has(live.type));
  /* Модель ствола не открылась: вид снимается тихо, на кадре снова его картинка; сам на этом кадре он больше не встаёт, щелчок по кадру пробует ещё раз. */
  const failLive = useCallback((key) => {
    setLive((now) => (now?.key === key ? null : now));
    setStoppedKey(key);
  }, []);
  /* Картинка плитки держится до первого кадра вида, только если вид встанет сам (`autoKey`) или это ещё неизвестно; вид отказан — кадр со своей картинкой, как обычно. */
  const tileWait = loopsUnknown || Boolean(autoKey);

  // Строка панели «Состав» показывает свой кадр: панель закрывается, кадр части встаёт текущим, и его вид (если он есть) запускается в кадре.
  const showComponent = (id) => {
    const index = stageIndexOf(frames, id);
    if (index < 0) return;
    setActive(index);
    setLive(null);
    setDrawer(false);
    openAt(index);
  };
  const previewOf = (id) =>
    previewTargetOf({
      kind: WIDE_REDUX,
      current: { key: `part:${id}` },
      contents: page.contents,
      kindOfPart: previewKindOfMod,
    });
  const previewComponent = {
    can: (id) => Boolean(previewOf(id)),
    /* «Предпросмотр» строки — вид части в кадре: у части с кадром он встаёт текущим; у части без кадра вид встаёт в текущий кадр (на фото — его картинка). */
    open: (id) => {
      const wanted = previewOf(id);
      if (!wanted || items.length === 0) return;
      const own = stageIndexOf(items, id);
      const index = own >= 0 ? own : Math.min(active, items.length - 1);
      const entry = items[index];
      setActive(index);
      setDrawer(false);
      setLive({
        ...wanted,
        key: entry.key,
        entry,
        poster: liveStillOf(entry),
      });
    },
  };

  /* ---------- вид в кадре ---------- */

  const liveLabel = (found) => {
    if (found.type === "player") return badgeOf(found.entry)?.label || "";
    if (found.type === "person") return tr("Примерка на персонаже");
    if (found.type === "model") return tr("3D-предпросмотр");
    const kind = found.type === "mod" ? previewKindOfMod(view.mod) : found.kind;
    return liveKindLabel(kind, view.language);
  };
  const liveNode = (found) => {
    if (found.type === "player")
      return (
        <div className="xw-player">
          <PlayerBody view={view} entry={found.entry} page={page} />
        </div>
      );
    if (found.type === "person" || found.type === "model") {
      const person = found.type === "person";
      return (
        <div className="mod-model-stage">
          <ModelView
            model={person ? page.frameModel : found.model}
            preview={
              person
                ? found.entry?.item?.src || page.headCover
                : found.entry?.item?.src || ""
            }
            name={person ? view.mod.name : found.name || view.mod.name}
            kind={person ? "clothing" : "weapon"}
            language={view.language}
            mod={person ? view.mod : null}
            colour={person ? frameColour : ""}
            quiet={!person}
            onFail={person ? undefined : () => failLive(found.key)}
          />
        </div>
      );
    }
    const mod = found.type === "mod";
    const kind = mod ? previewKindOfMod(view.mod) : found.kind;
    if (!kind) return null;
    return (
      <Suspense fallback={<LiveStill kind={kind} part={mod ? view.mod : found.part} poster={found.poster} />}>
        <InlinePreview
          kind={kind}
          part={mod ? view.mod : found.part}
          language={view.language}
          poster={found.poster}
          registerEscape={registerEscape}
        />
      </Suspense>
    );
  };
  /* Вид стоит только на своём кадре и только пока страница видна (не открывается редактор). */
  const stage =
    live && !opening && current?.key === live.key
      ? {
          node: liveNode(live),
          label: liveLabel(live),
          kind: live.type === "part" ? live.kind : live.type,
          /* Какой вид сцены в кадре (`timecycle`, `arenas`…): у вида мода `kind` — просто «mod», а лист кадра должен знать, где у сцены свои органы. */
          view: live.type === "mod" ? previewKindOfMod(view.mod) : live.kind,
          /* У вида, что встаёт сам, кнопки ■ нет (владелец 18.12.2026): вид стоит, пока кадр не сменят. ■ — у примерки и ролика. */
          stoppable: !AUTO_VIEWS.has(live.type),
        }
      : null;

  /* ---------- слова тегов ---------- */

  const soundSummary = () => {
    const words = packBrowseCopy(view.language);
    const weapons = new Set(
      soundEntries.map((entry) => entry.item.weapon?.id).filter(Boolean),
    ).size;
    return [words.sounds(soundSel.total), weapons ? words.weapons(weapons) : ""]
      .filter(Boolean)
      .join(" · ");
  };
  const plainSummary = () => {
    if (page.sky || page.dayClip) return tr("сутки");
    if (page.motionOnly && current?.item.type === "clip") return tr("ролик");
    return "";
  };
  // Призовой пак: состава нет, а страница та же ганпаковая — вид и число стволов из данных самого пака (`prize-pack.js`).
  const prize = isPrizeGunpack(view.mod);
  const kicker =
    kind === WIDE_GUN || prize
      ? tr("Ганпак")
      : kind === WIDE_REDUX
        ? tr("Редукс")
        : view.kicker;
  const prizeGuns = prize ? prizeGunCount(view.mod) : 0;
  const summary = prize
    ? prizeGuns
      ? copy.weapons(prizeGuns)
      : ""
    : kind === WIDE_GUN
      ? copy.weapons(selection.total)
      : kind === WIDE_REDUX
        ? modComponentsLabel(
            bundleComponentTotal(view.mod, page.contents),
            view.language,
          )
        : kind === WIDE_SOUND
          ? soundSummary()
          : plainSummary();
  const title = page.shownName;

  /* ---------- карандаш ---------- */

  /* Набор — то, что собрано из частей: сборка каталога и редукс (части с тумблерами и заменой), ганпак (стволы), пак звуков. У остальных карандаш — сразу правка в мастерской. */
  const bundled = kind === WIDE_REDUX || isCatalogBundle(view.mod);
  const packKind = bundled
    ? hasComponents(view)
      ? WIDE_REDUX
      : null
    : kind === WIDE_GUN || kind === WIDE_SOUND
      ? kind
      : null;
  const packSelection =
    packKind === WIDE_GUN
      ? selection
      : packKind === WIDE_SOUND
        ? soundSel
        : null;
  const pencil = packKind ? (
    <Button
      variant="secondary"
      size="sm"
      className="xw-icon xw-tool"
      icon={<PencilSimpleLine />}
      ariaLabel={tr("Изменить состав")}
      title={tr("Изменить состав")}
      aria-haspopup="dialog"
      aria-expanded={drawer}
      onClick={() => setDrawer(true)}
    />
  ) : hasComponents(view) ? (
    <ModComponents view={view} size="sm" reopen={false} pencil />
  ) : (
    <EditButton view={view} />
  );

  /* «Как было»: у ганпака и звуков — все отмеченные снова; у сборки — включить выключенные части (замены остаются: их возвращает «Вернуть родную часть» в строке). */
  const resettable =
    packKind === WIDE_REDUX
      ? Boolean(counts && counts.marked < counts.total)
      : (packKind === WIDE_GUN || packKind === WIDE_SOUND) &&
        packSelection.toggles &&
        !packSelection.all;
  const reset = () => {
    setOff(new Set());
    setOffSounds(new Set());
    if (packKind === WIDE_REDUX)
      for (const entry of entriesRef.current)
        if (entry.check && !entry.check.checked) entry.check.onChange(true);
  };
  const words = packKind ? drawerWords(view, packKind) : null;
  // У сборки с выключенными частями кнопка говорит, сколько встанет: «Установить 7 из 8» (выключенные при установке пропускаются).
  const countCaption =
    packKind === WIDE_REDUX &&
    counts &&
    counts.marked > 0 &&
    counts.marked < counts.total
      ? copy.installSome(counts.marked, counts.total)
      : "";

  const gallery =
    frames.length > 0 ? (
      <CardGallery
        view={view}
        items={frames}
        active={active}
        onActive={choose}
        onOpen={openAt}
        badgeOf={badgeOf}
        liveOf={liveOf}
        tileWait={tileWait}
        skyOf={skyOf}
        cover={page.headCover}
        stage={stage}
        onStop={stopLive}
        onDead={dropSlide}
        kindLabel={kind === WIDE_REDUX || kind === WIDE_GUN ? kicker : packContentsCopy(view.language).kinds?.[LIVE_KIND_WORDS[previewKindOfMod(view.mod)]] || ""}
        /* Мини-карта и большая карта — тоже по рамке рисунка (18.12.2026): обложка 3 : 2 обрезкой в кадре 400 : 171 теряла верх и низ, живая карта встаёт в ту же рамку (`MinimapView`). */
        fit={Boolean(page.clothing) || (kind === WIDE_PLAIN && ["minimap", "large-map"].includes(partKindOf(view.mod)))}
      />
    ) : (
      <div
        className="xw-gallery is-empty"
        role="img"
        aria-label={view.copy.noMedia}
      >
        <ImageSquare aria-hidden="true" />
      </div>
    );

  const crumbs = [view.returnLabel, view.kicker].filter(Boolean).join(" · ");
  const body = (
    <>
      {opening && (
        <EditorSkeleton title={opening.title} label={opening.label} />
      )}
      <div
        ref={pageRef}
        className={`desktop-page catalog-product-page mod-wide${view.mediaClasses}`}
        style={opening ? HIDDEN : undefined}
        data-kind={kind}
        data-clothing={isClothingCard(view.mod) || undefined}
      >
        <DetailTopbar
          className="xw-topbar"
          backLabel={view.returnLabel}
          backIconOnly
          onBack={view.onBack}
          trail={
            crumbs ? (
              <span className="xw-crumbs" data-audit-ignore="caps">
                {crumbs}
              </span>
            ) : null
          }
          actions={
            <ActionRow
              layout="bar"
              // у подарка календаря и карты витрины сердечка нет, как и на плитке
              like={isGrantedMod(view.mod) ? null : like}
              caption={countCaption}
              lead={pencil}
              tail={
                // подарок календаря и карта витрины скрыты у всех, кроме получившего: по ссылке сайт мода не покажет
                isGrantedMod(view.mod) ? null : (
                  <ModShareLink modId={view.mod.id} copy={view.copy} compact />
                )
              }
            />
          }
        />
        <ActionNotes className="xw-notes-bar" />
        {listening ? (
          <SoundDetail
            entries={detailEntries}
            scope={soundScope}
            language={view.language}
            media={frames.length > 0 ? gallery : null}
            mediaKind={frames.some((entry) => PLAYED.has(entry.item.type)) ? "Ролик" : "Фото"}
          />
        ) : (
          gallery
        )}
        <CardHead
          view={view}
          servers={servers}
          kicker={kicker}
          summary={summary}
          title={title}
          sizeTag={
            isCatalogWork(view.mod)
              ? {
                  text: `${view.actionCopy.workFiles}: ${view.actionCopy.workFilesValue}`,
                  note: view.actionCopy.workFilesNote,
                }
              : null
          }
          extra={
            <>
              {variantSwitch}
              <ModPlaced
                placed={view.placed}
                cover={pageThumbUrl(page.headCover, PLACED_ART_PX)}
                modelOf={view.placedModelOf}
                onMove={view.onMovePlaced}
              />
              {/* Звуки самого мода (не пака): список дорожек с волной под названием. */}
              {!view.contents?.[0]?.sound && !(listening && (view.mod.audio?.length || 0) <= 1) && (
                <ModSounds
                  mod={view.mod}
                  language={view.language}
                  id="mod-detail-sounds"
                />
              )}
            </>
          }
        />
        <CardFeed view={view} />
        {drawer && packKind && (
          <SideDrawer
            label={words.title}
            title={words.title}
            hint={words.hint}
            extra={packKind === WIDE_REDUX ? null : <DrawerComponents view={view} />}
            onClose={() => setDrawer(false)}
            footer={
              <>
                {resettable && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="xw-reset"
                    onClick={reset}
                  >
                    {tr("Как было")}
                  </Button>
                )}
                <ActionRow layout="footer" caption={countCaption} />
              </>
            }
          >
            <DrawerBody
              view={view}
              packKind={packKind}
              selection={packSelection}
              onEntries={(entries) => {
                entriesRef.current = entries;
              }}
              onCounts={(next) =>
                setCounts((prev) =>
                  prev &&
                  prev.total === next.total &&
                  prev.marked === next.marked
                    ? prev
                    : next,
                )
              }
              shown={{
                items,
                current: current?.key,
                onShow: showComponent,
                onPreview: previewComponent,
              }}
              actions={{
                toggleGun: (id, on) =>
                  setOff((value) => toggledOff(value, id, on)),
                toggleSound: (id, on) =>
                  setOffSounds((value) => toggledOff(value, id, on)),
                play: (facts) => <RowPlay facts={facts} scope={soundScope} />,
              }}
            />
          </SideDrawer>
        )}
        <Fragment>{view.dialogs}</Fragment>
      </div>
    </>
  );

  const hosted = bundled ? (
    <ChoiceHost view={view} onReturn={() => setDrawer(true)}>
      {body}
    </ChoiceHost>
  ) : (
    body
  );
  return (
    <ActionsProvider view={view} kind={kind} selection={packSelection}>
      {hosted}
    </ActionsProvider>
  );
}
