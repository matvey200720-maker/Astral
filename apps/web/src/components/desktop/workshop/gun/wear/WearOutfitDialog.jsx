import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TShirt } from "../../../../ui/icons.jsx";
import Button from "../../../../ui/Button.jsx";
import Dialog from "../../../../ui/Dialog.jsx";
import ClothingInstallDialog from "../../../catalog/ClothingInstallDialog.jsx";
import ReplacePairRow from "../../../clothing/ReplacePairRow.jsx";
import { cancelItemShooterIntent, prepareItemShooter } from "../../../clothing/item-shots.js";
import TattooPaintParts from "../../../catalog/TattooPaintParts.jsx";
import { TattooRetiredNote } from "../../../catalog/TattooPaintDialog.jsx";
import OutfitTargetPicture from "./OutfitTargetPicture.jsx";
import { useTattooPartChoices } from "../../../../../features/clothing/tattoo-parts.js";
import { shownTargetName } from "../../../../../features/clothing/item-title.js";
import { currentUiLanguage, tr, useTr } from "../../../../../locales/ui.js";
import { pluralWord } from "../../../../../plural.js";
import { count, fill, trKey } from "../gun-copy.js";
import { initialChoices, outfitInstalls, outfitPending, writeOutfitChoice } from "./wear-outfit.js";
import { outfitClashes } from "./wear-packs.js";
import "./wear-studio.css";

/*
 * «3 вещи» комплекта: слово — своё, как в заголовке списка («Вещи комплекта» — «Outfit items», «Teile des Outfits», «Articles de la tenue»).
 * Ключ «вещь|вещи|вещей» для него не годится: он общий с «{items} сервера» в названии работы (`useSkinInstall.js`), и у en и de там «server item»
 * и «Serverstück». Формы — [одна, несколько, много]; у языков с двумя формами вторая и третья совпадают.
 */
const OUTFIT_ITEM_WORDS = Object.freeze({
  ru: ["вещь", "вещи", "вещей"],
  uk: ["річ", "речі", "речей"],
  en: ["item", "items", "items"],
  de: ["Teil", "Teile", "Teile"],
  pl: ["przedmiot", "przedmioty", "przedmiotów"],
  fr: ["article", "articles", "articles"],
});
const itemsText = (amount) => `${amount} ${pluralWord(amount, OUTFIT_ITEM_WORDS[currentUiLanguage()] ?? OUTFIT_ITEM_WORDS.ru)}`;

/*
 * «Установить комплект» (ТЗ 29.10.2026-d, голос владельца): окно «Применить» на комплекте, собранном в мастерской. По строке на каждую
 * изменённую вещь: справа — наша заменёнка (кадр покрашенной вещи), слева — «?», пока не выбрано, какую вещь GTA она заменит. Щелчок
 * по «?» открывает то же окно «Сделать заменёнку» с сеткой вещей GTA этого вида и пола (`ClothingInstallDialog`, а не его копию);
 * выбранная вещь встаёт на место «?», между ними — стрелка, как в «Библиотеке → Одежда». «Установить» гаснет и пишет, сколько
 * вещей осталось выбрать; у каждой строки стоит отметка «ставить» (включена по умолчанию, ТЗ 30.10.2026): снял отметку — строка в установку не идёт.
 *
 * Ставит вещи не это окно, а студия (`onInstall`): тем же путём заменёнок одежды, что одиночное «Применить», по очереди установок.
 */

/* Имя вещи для глаз: название на языке окна (`shown`); `name` у вещи игры — русское имя Desktop (установка, крой), показывать его нельзя (17.11.2026). */
const shownOf = (row) => row.shown || row.name;
/* Ключ строки окна: место, у второй и дальше замены в месте — `место~id` (`wear-rows.js`). Выбор, пропуск и окно выбора — по нему. */
const keyOf = (row) => row.key || row.slot;

/* Части тела в окне комплекта (голос владельца 01.11.2026: «вместе с одеждой каждая татуировка у него бы по отдельности предлагалось поменяться»): те же строки, что в «Куда поставить татуировки». */
function OutfitTattoos({ tattoos, gameRoot, onChoice }) {
  useTr();
  const state = useTattooPartChoices({ parts: tattoos.parts, project: tattoos.project, gender: tattoos.gender, gameRoot, readInks: tattoos.readInks, memo: tattoos.memo || null });
  const { picks, retired, pending, waiting, status, error } = state;
  /* Пока тату читаются, выбора ещё нет: окно это знает и не отдаёт «Установить» (`pending`), иначе комплект ушёл бы без них. «?» на строке тату держит «Установить», как «?» на строке вещи (`waiting`). */
  useEffect(() => onChoice({ picks, retired, pending, waiting }), [picks, retired, pending, waiting, onChoice]);
  return (
    <section className="tattoo-set-dialog wear-outfit-tattoos" aria-label={tr("Куда поставить татуировки")}>
      <h3>{tr("Куда поставить татуировки")}</h3>
      {pending && <p className="tattoo-set-status">{tr("Читаю тату вашей игры…")}</p>}
      {!pending && status === "no-game" && <p className="tattoo-set-status is-problem">{tr("Игра не найдена: татуировки ставятся на тату из вашей GTA V. Укажите папку игры в настройках.")}</p>}
      {status === "error" && <p className="tattoo-set-status is-problem">{error || tr("Тату игры не прочитались.")}</p>}
      {status === "ready" && <TattooPaintParts parts={tattoos.parts} project={tattoos.project} gender={tattoos.gender} state={state} />}
      {!pending && !waiting && <TattooRetiredNote retired={retired} />}
    </section>
  );
}

/*
 * «Вариант 1» (только альфа, `guard`): две вещи комплекта на одну вещь игры — отказ до установки: «Установить» гаснет, строка состояния говорит, какие
 * две и на что (вторая молча перезаписала бы первую). Без `guard` окно прежнее.
 */
export default function WearOutfitDialog({ rows, tattoos = null, gameRoot = "", mods, storage = globalThis.localStorage, onClose, onInstall, guard = false }) {
  useTr();
  /* Части тела: пока окно их не прочитало, выбора нет. */
  const [tattooChoice, setTattooChoice] = useState(() => ({ picks: [], retired: [], pending: Boolean(tattoos), waiting: 0 }));
  const { picks: tattooPicks, retired: tattooRetired, pending: tattoosReading, waiting: tattoosWaiting } = tattooChoice;
  /* Вещи открываются с выбором, который окно помнит: что человек выбирал раньше и не поставил (`row.draft`, черновик комплекта), иначе — нынешняя замена вещи, стоящей в игре (`row.installed`, `installedChoice`).
     Выбранное считается выбранным, человек меняет его по желанию, а «осталось N» — только про те, у которых места ещё нет. */
  const [choices, setChoices] = useState(() => initialChoices(rows));
  const [selections, setSelections] = useState({});
  const [skipped, setSkipped] = useState(() => new Set());
  const [picking, setPicking] = useState("");
  const pending = outfitPending(rows, choices, skipped) + tattoosWaiting;
  const installs = useMemo(() => outfitInstalls(rows, choices, skipped), [rows, choices, skipped]);
  const clashes = useMemo(() => (guard ? outfitClashes(rows, choices, skipped) : []), [guard, rows, choices, skipped]);
  /* В одном месте бывает несколько замен: в споре называется вещь строки, а у вещей разных мест — само место, как было. */
  const titleOfSlot = (key) => {
    const row = rows.find((item) => keyOf(item) === key);
    if (!row) return key;
    return rows.some((item) => item !== row && item.slot === row.slot) ? shownOf(row) : row.title;
  };
  const clashText = clashes.length
    ? fill(tr("«{a}» и «{b}» встают на одну вещь игры «{target}»: выберите другую для одной из них или пропустите её"), {
        a: titleOfSlot(clashes[0].slots[0]),
        b: titleOfSlot(clashes[0].slots[1]),
        target: shownTargetName(clashes[0].target),
      })
    : "";
  const open = rows.find((row) => keyOf(row) === picking) || null;

  const toggleSkip = (slot) =>
    setSkipped((current) => {
      const next = new Set(current);
      if (next.has(slot)) next.delete(slot);
      else next.add(slot);
      return next;
    });

  /* Занятые вещи: «Применить» окна выбора отдаёт согласие заменить (`replace`) — оно едет в установку вместе с выбором. */
  const confirmPick = (choice) => {
    const next = { targets: choice.targets || [], server: choice.server, replace: choice.replace || [] };
    setChoices((current) => ({ ...current, [picking]: next }));
    /* Выбор переживает закрытие окна и перезапуск: в черновик комплекта, под ключом вещи. */
    if (open?.draftKey) writeOutfitChoice(storage, open.draftKey, next);
    setPicking("");
  };

  const status = clashText
    ? clashText
    : pending
    ? fill(tr("Выберите, какую вещь заменит каждая: осталось {n}"), { n: pending })
    : tattoosReading
      ? tr("Читаю тату вашей игры…")
      : installs.length
        ? fill(tr("Всё выбрано — ставим {items}"), { items: itemsText(installs.length) })
        : tattooPicks.length
          ? fill(tr("Всё выбрано — ставим тату: {n}"), { n: tattooPicks.length })
          : tattooRetired.length
            ? fill(tr("Всё выбрано — снимаем тату: {n}"), { n: tattooRetired.length })
            : tr("Нечего ставить: все вещи пропущены");
  const nothing = installs.length === 0 && tattooPicks.length === 0 && tattooRetired.length === 0;
  /*
   * «Применить» одежды ведёт сюда (11.12.2026, владелец: «нажимаю Применить — высветится менюшка, где неустановленная одежда, подсветится, где
   * надо поставить заменёнку»): первая вещь без цели — в фокусе и на виду, её «?» выбирает цель тут же. Один раз, при открытии: дальше фокус ведёт человек.
   */
  const firstMissingShown = useRef(false);
  const rowsList = useCallback((node) => {
    if (!node || firstMissingShown.current) return;
    firstMissingShown.current = true;
    /* Кадр спустя: окно ставит фокус на себя, а этот — поверх. */
    const later = globalThis.requestAnimationFrame || ((run) => setTimeout(run, 0));
    later(() => {
      const pick = node.querySelector(".wear-outfit-row.is-missing .wear-outfit-from");
      if (!pick?.isConnected) return;
      pick.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      pick.focus?.({ preventScroll: true });
    });
  }, []);

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        /* Закрывается только «Отменой» или установкой: щелчок мимо окна не теряет выбранное. */
        dismissible={false}
        showClose={false}
        title={tr("Установить комплект")}
        kicker={itemsText(rows.length)}
        className="wear-outfit-dialog"
        size="wide"
        status={
          <span className={`wear-outfit-status${pending || clashText ? " is-waiting" : ""}`} role="status">
            {status}
          </span>
        }
        actions={
          <>
            <Button variant="ghost" onClick={onClose}>
              {tr("Отмена")}
            </Button>
            <Button
              variant="primary"
              disabled={pending > 0 || nothing || tattoosReading || Boolean(clashText)}
              title={clashText || (pending ? fill(tr("Сначала выберите, какую вещь заменит каждая: осталось {n}"), { n: pending }) : tattoosReading ? tr("Читаю тату вашей игры…") : undefined)}
              onClick={() => onInstall(installs, tattooPicks, tattooRetired)}
            >
              {pending > 0 ? fill(tr("Установить · осталось {n}"), { n: pending }) : tr("Установить комплект")}
            </Button>
          </>
        }
      >
        <ul ref={rowsList} className="wear-outfit-rows" aria-label={tr("Вещи комплекта")}>
          {rows.map((row) => {
            const rowKey = keyOf(row);
            const chosen = choices[rowKey]?.targets?.[0] || null;
            const skip = skipped.has(rowKey);
            /* Выбор не тронут: он тот самый, что стоит в игре (`row.installed`). Сменили вещь в окне выбора — пометка уходит. */
            const inGame = Boolean(chosen && row.installed && choices[rowKey]?.targets === row.installed.targets);
            /* Выбор тот самый, что человек делал раньше и не поставил (`row.draft`): пометка, чтобы было видно, что он не новый. */
            const remembered = Boolean(chosen && !inGame && row.draft && choices[rowKey]?.targets === row.draft.targets);
            return (
              <ReplacePairRow
                key={rowKey}
                slot={row.slot}
                on={!skip}
                installable={row.installable}
                checkLabel={fill(tr("Ставить «{name}»"), { name: row.title })}
                onToggle={() => toggleSkip(rowKey)}
                title={row.title}
                note={
                  <>
                    {shownOf(row)}
                    {row.layers ? ` · ${count(row.layers, trKey("слой|слоя|слоёв"))}` : ""}
                  </>
                }
                chosen={Boolean(chosen)}
                /* Ставится, а цели нет: строка подсвечена, «?» выбирает цель прямо здесь. */
                missing={!chosen && !skip && row.installable && !row.reason}
                from={
                  chosen ? (
                    <OutfitTargetPicture chosen={chosen} gender={row.wear?.gender || "male"} />
                  ) : null
                }
                fromLabel={
                  chosen
                    ? fill(tr("Заменяет «{name}» — выбрать другую вещь"), { name: shownTargetName(chosen) })
                    : fill(tr("Выбрать, какую вещь GTA заменит «{name}»"), { name: shownOf(row) })
                }
                fromTitle={chosen ? shownTargetName(chosen) : tr("Выбрать вещь GTA, на место которой встанет заменёнка")}
                onIntent={row.wear ? prepareItemShooter : null}
                onIntentCancel={row.wear ? cancelItemShooterIntent : null}
                onPick={() => setPicking(rowKey)}
                to={row.cover ? <img src={row.cover} alt="" loading="lazy" decoding="async" /> : <TShirt aria-hidden="true" />}
                meta={
                  row.reason ? (
                    tr(row.reason)
                  ) : skip ? (
                    tr("Не ставим")
                  ) : chosen ? (
                    <>
                      {shownTargetName(chosen)}
                      {inGame ? <small>{row.installed.recolour ? tr("Уже стоит в игре · расцветка меняется") : tr("Уже стоит в игре")}</small> : null}
                      {remembered ? <small>{tr("Выбрано раньше")}</small> : null}
                    </>
                  ) : (
                    tr("Заменяемая вещь не выбрана")
                  )
                }
              />
            );
          })}
        </ul>
        {tattoos && <OutfitTattoos tattoos={tattoos} gameRoot={gameRoot} onChoice={setTattooChoice} />}
      </Dialog>
      {open && (
        <ClothingInstallDialog
          mod={{ id: `work:outfit-${keyOf(open)}`, name: shownOf(open), tags: [] }}
          mods={mods}
          work={{
            key: `outfit:${keyOf(open)}`,
            name: shownOf(open),
            cover: open.cover,
            slot: open.slot,
            wear: open.wear,
            base: open.base,
            names: open.names,
            shape: null,
            /* Прежний пакет этой же вещи окно выбора не считает чужой заменёнкой на её же месте (как у одиночного «Применить»: `own`). */
            own: open.installed?.own || [],
            tattoo: false,
            /* «Вариант 1» (`guard`): вещь можно поставить на любое место тела — разделы в окне, слово владельца 11.12.2026. */
            anyPlace: guard,
            /* Модель вещи каталога: по ней окно считает рукав и помечает места, где у верха пропадут предплечья. */
            model: guard ? (mods || []).find((mod) => String(mod.id) === String(open.itemId))?.model || "" : "",
            selection: selections[keyOf(open)] || null,
            onSelection: (next) => setSelections((current) => ({ ...current, [keyOf(open)]: next })),
          }}
          onClose={() => setPicking("")}
          onConfirm={confirmPick}
        />
      )}
    </>
  );
}
