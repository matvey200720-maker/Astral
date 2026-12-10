import { useId, useState } from "react";
import Button from "../../components/ui/Button.jsx";
import { trFill } from "../../locales/tr-fill.js";
import { useTr } from "../../locales/ui.js";
import {
  installPrizeMod,
  primaryMod,
  prizeGroups,
  prizeMods,
  prizeText,
} from "./prize-mods.js";
import { useSeasonActions } from "./season-context.js";
import { Check, GiftIcon } from "./season-icons.jsx";

// Приз календаря — один–три ганпака в день. «Забрать в каталог» закрывает окно: все моды дня уже в каталоге игрока («мои
// подарки», фильтр «Уникальные»).
//
// Один ганпак: два варианта — превью рядом, и нажатие на превью выбирает, какой поставит «Поставить в игру» внизу справа (по
// умолчанию основной — без глушителя). Баг #0015 (3.12.2026): раньше превью были картинками, «с глушителем» из окна было не
// поставить — «оно просто не нажимается».
//
// Несколько ганпаков (25.11.2026): стволы у них почти те же, а на стволе в игре живёт один мод, поэтому ставится ОДИН
// выбранный: у каждого блока своя «Поставить в игру», у наших — тот вариант, что выбран в блоке (по умолчанию без глушителя,
// выбор — нажатием на превью). Внизу остаётся только «Забрать в каталог», она забирает весь день.

function Cover({ src }) {
  const [broken, setBroken] = useState(false);
  return src && !broken ? (
    <img
      className="xmas-mod-cover"
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      draggable="false"
      onError={() => setBroken(true)}
    />
  ) : (
    <span className="xmas-mod-cover is-empty" aria-hidden="true">
      <GiftIcon size={28} />
    </span>
  );
}

const IDLE = Object.freeze({ kind: "idle" });
// ключ ганпака внутри дня — первый его мод: он стоит ровно в одной группе
const packKey = (group) => group.mods[0].id;

/**
 * Установка приза: состояние живёт у окна, потому что превью и кнопки лежат в разных местах окна. У нескольких ганпаков своё
 * состояние и выбранный вариант у каждого блока.
 */
export function usePrizeInstall(prize, language) {
  const { installMod, findMod } = useSeasonActions();
  const mods = prizeMods(prize);
  const groups = prizeGroups(prize);
  const main = primaryMod(mods);
  const [phases, setPhases] = useState({});
  const [chosen, setChosen] = useState({});
  const phaseOf = (key) => phases[key] || IDLE;
  const pickedOf = (group) =>
    group.mods.find((mod) => mod.id === chosen[packKey(group)]) ||
    primaryMod(group.mods);
  const pick = (group, id) =>
    setChosen((now) => ({ ...now, [packKey(group)]: id }));

  const run = async (key, mod, options) => {
    if (!mod || phaseOf(key).kind === "busy") return;
    const note = (phase) => setPhases((now) => ({ ...now, [key]: phase }));
    note({ kind: "busy" });
    const answer = await installPrizeMod(mod, {
      prize,
      install: installMod,
      language,
      catalogMod: findMod?.(mod.id) || null,
      ...options,
    });
    note(
      answer.ok
        ? {
            kind: "done",
            name: options?.label || prizeText(mod.title, language),
          }
        : { kind: "failed", reason: answer.reason },
    );
  };
  // один ганпак: выбранный вариант (по умолчанию основной — без глушителя)
  const install = () =>
    run("day", groups.length === 1 ? pickedOf(groups[0]) : main);
  // один из нескольких: выбранный в блоке; строка «Загрузок» и ответ называют ганпак, а у наших — и вариант
  const installPack = (group) => {
    const mod = pickedOf(group);
    const title = prizeText(group.title, language);
    return run(packKey(group), mod, {
      peers: group.mods,
      label:
        group.mods.length > 1
          ? `${title} · ${prizeText(mod.title, language)}`
          : title,
    });
  };
  const phase = phaseOf("day");
  return {
    mods,
    groups,
    main,
    phase,
    busy: phase.kind === "busy",
    install,
    phaseOf: (group) => phaseOf(packKey(group)),
    pickedOf,
    pick,
    installPack,
  };
}

/** Ответ установки: «отправлено» или отказ словами. */
function Answer({ phase }) {
  const tr = useTr();
  if (phase.kind === "failed")
    return (
      <p className="xmas-reveal-error" role="alert">
        {
          {
            unpublished: tr("Этот пак ещё не опубликован. Загляните позже."),
            offline: tr("Нет связи с облаком. Проверьте интернет и повторите."),
            denied: tr(
              "Право на скачивание не выдано. Войдите заново и повторите.",
            ),
          }[phase.reason ?? "denied"]
        }
      </p>
    );
  if (phase.kind !== "done") return null;
  return (
    <p className="xmas-mods-done" role="status">
      <Check size={14} width={2} />
      {tr("Отправлено в «Загрузки»: {0}").replace("{0}", phase.name)}
    </p>
  );
}

// Превью вариантов ганпака. Два и больше — переключатель (обычные радиокнопки: стрелки и Tab работают сами), нажатие на превью
// выбирает, что встанет по кнопке; выбранный — в акцентной рамке. Один — просто картинка: выбирать нечего.
function Variants({ mods, picked, title, language, onPick }) {
  const name = useId();
  const two = mods.length > 1;
  return (
    <div
      className={`xmas-mod-grid${two ? "" : " is-single"}`}
      role={two ? "radiogroup" : undefined}
      aria-label={
        two ? trFill("Какой вариант поставить: {0}", title) : undefined
      }
    >
      {mods.map((mod) =>
        two ? (
          <label
            className={`xmas-mod is-choice${mod === picked ? " is-main" : ""}`}
            key={mod.id}
          >
            <input
              type="radio"
              name={name}
              checked={mod === picked}
              onChange={() => onPick(mod.id)}
            />
            <Cover src={mod.cover} />
            <span className="xmas-mod-name" data-audit-ignore="caps">
              {prizeText(mod.title, language)}
            </span>
          </label>
        ) : (
          <figure className="xmas-mod" key={mod.id}>
            <Cover src={mod.cover} />
            <figcaption className="xmas-mod-name" data-audit-ignore="caps">
              {prizeText(mod.title, language)}
            </figcaption>
          </figure>
        ),
      )}
    </div>
  );
}

// Блок одного из нескольких ганпаков дня: название и своя кнопка в строке, под ними превью с выбором варианта.
function Pack({ group, state, language }) {
  const tr = useTr();
  const title = prizeText(group.title, language);
  const phase = state.phaseOf(group);
  const busy = phase.kind === "busy";
  const picked = state.pickedOf(group);
  return (
    <section className="xmas-pack" aria-label={title}>
      <div className="xmas-pack-head">
        {/* названия паков и модов — как у автора, часто прописными: исключение сверки, как у имён в каталоге */}
        <h4 className="xmas-pack-title" data-audit-ignore="caps">
          {title}
        </h4>
        <Button
          size="sm"
          variant="secondary"
          icon={<GiftIcon size={16} />}
          disabled={busy}
          ariaLabel={trFill("Поставить в игру: {0}", title)}
          onClick={() => state.installPack(group)}
        >
          {busy ? tr("Готовлю загрузку…") : tr("Поставить в игру")}
        </Button>
      </div>
      <Variants
        mods={group.mods}
        picked={picked}
        title={title}
        language={language}
        onPick={(id) => state.pick(group, id)}
      />
      <Answer phase={phase} />
    </section>
  );
}

/** Превью ганпаков дня: один — как был, несколько — блоками со своей кнопкой; ответ установки под своим местом. */
export default function PrizeMods({ state, language }) {
  const tr = useTr();
  const { mods, groups, main, phase } = state;

  if (groups.length > 1)
    return (
      <div className="xmas-mods is-many">
        {groups.map((group) => (
          <Pack
            group={group}
            state={state}
            language={language}
            key={group.mods[0].id}
          />
        ))}
        <p className="xmas-mods-note">
          {tr(
            "Все ганпаки дня лежат в каталоге под фильтром «Уникальные»: поставить любой можно и в другой день",
          )}
        </p>
      </div>
    );

  // один ганпак: превью с выбором варианта, кнопка — в ряду внизу справа (`PrizeActions`)
  const group = groups[0];
  const picked = group ? state.pickedOf(group) : main;
  return (
    <div className="xmas-mods">
      <Variants
        mods={group?.mods || mods}
        picked={picked}
        title={prizeText(group?.title, language)}
        language={language}
        onPick={(id) => group && state.pick(group, id)}
      />
      {(group?.mods || mods).length > 1 && picked && (
        <p className="xmas-mods-note">
          {tr("В игру встанет «{0}», второй вариант ждёт в каталоге").replace(
            "{0}",
            prizeText(picked.title, language),
          )}
        </p>
      )}
      <Answer phase={phase} />
    </div>
  );
}

/**
 * Ряд кнопок забранного подарка, внизу справа: «Забрать в каталог» (закрыть окно; забирает весь день) и, когда ганпак один,
 * правее «Поставить в игру» (главная). У нескольких ганпаков кнопки установки стоят у каждого блока.
 */
export function PrizeActions({ state, onClose }) {
  const tr = useTr();
  const { groups, main, busy, install } = state;
  return (
    <div className="xmas-card-actions">
      <Button variant="secondary" onClick={onClose}>
        {tr("Забрать в каталог")}
      </Button>
      {groups.length <= 1 && (
        <Button
          variant="primary"
          icon={<GiftIcon size={18} />}
          disabled={!main || busy}
          onClick={install}
        >
          {busy ? tr("Готовлю загрузку…") : tr("Поставить в игру")}
        </Button>
      )}
    </div>
  );
}
