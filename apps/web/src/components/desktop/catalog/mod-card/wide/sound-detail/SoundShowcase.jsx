import { memo, useEffect, useRef, useState } from "react";
import { FAMILY_LABELS } from "../../../../../../features/catalog/sound-pack-profile.js";
import { tr, useTr } from "../../../../../../locales/ui.js";
import FilterChips from "../../../../../ui/FilterChips.jsx";
import SoundStrip from "../../../../../ui/voice-strip/SoundStrip.jsx";
import {
  CaretLeft,
  CaretRight,
  Pause,
  SpeakerHigh,
} from "../../../../../ui/icons.jsx";

function GunArt({ entry, className }) {
  return (
    <span className={`sd-art ${className || ""}`} aria-hidden="true">
      {entry.picture ? (
        <img
          src={entry.picture}
          alt=""
          draggable="false"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <SpeakerHigh weight="fill" />
      )}
    </span>
  );
}

/* Живая волна выбранного звука. Ключ — адрес файла: у другого звука волна рисуется заново, а не доживает прежняя. */
function Wave({ entry, scope }) {
  return (
    <div className="sd-wave">
      <SoundStrip
        key={entry.url}
        source={entry.url}
        id={entry.url}
        scope={scope}
        burst={entry.burst}
        label={entry.name}
        size="stage"
      />
    </div>
  );
}

function Title({ entry }) {
  const meta = [
    FAMILY_LABELS[entry.family] ? tr(FAMILY_LABELS[entry.family]) : "",
    entry.length,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <header className="sd-title">
      <h3>{entry.name}</h3>
      {meta ? <p className="sd-meta">{meta}</p> : null}
      {entry.shared.length ? (
        <p className="sd-shared">
          <span>{tr("Так же звучит")}</span> {entry.shared.join(", ")}
        </p>
      ) : null}
    </header>
  );
}

/* Кнопка одного ствола в ленте: перерисовывается только когда меняется её собственное состояние. Значок паузы — только пока ствол звучит. */
const Pick = memo(function Pick({ entry, current, sounding, onPick }) {
  useTr();
  return (
    <button
      type="button"
      className="sd-pick"
      aria-current={current ? "true" : undefined}
      data-sounding={sounding || undefined}
      title={[entry.name, ...entry.shared].join(", ")}
      onClick={() => onPick(entry)}
    >
      <GunArt entry={entry} />
      <span className="sd-pick-name">{entry.name}</span>
      {sounding ? (
        <span className="sd-glyph" aria-hidden="true">
          <Pause weight="fill" />
        </span>
      ) : null}
    </button>
  );
});

/* Выбранный ствол остаётся на виду в ленте; страницу это не двигает (`scrollIntoView` двигал бы и её). */
function useKeepInView(ref, key) {
  useEffect(() => {
    const box = ref.current;
    const node = box?.querySelector('[aria-current="true"]');
    if (!box || !node) return;
    const outer = box.getBoundingClientRect();
    const inner = node.getBoundingClientRect();
    if (inner.left < outer.left)
      box.scrollLeft -= outer.left - inner.left + inner.width;
    else if (inner.right > outer.right)
      box.scrollLeft += inner.right - outer.right + inner.width;
  }, [ref, key]);
}

const pickProps = (entry, selected, sounding, onPick) => ({
  entry,
  onPick,
  current: entry.key === selected.key,
  sounding: sounding && entry.key === selected.key,
});

/* Витрина: выбранный ствол крупно в середине с соседями по бокам, снизу лента стволов; виды оружия — чипами сверху. */
export default function SoundShowcase({
  groups,
  order,
  selected,
  sounding,
  scope,
  count,
  onPick,
  onSelect,
}) {
  const [tab, setTab] = useState("all");
  const strip = useRef(null);
  const visible = groups.find((group) => group.id === tab)?.items || order;
  useKeepInView(strip, `${tab}:${selected.key}`);
  /* Выбрали вид оружия — на сцене встаёт его первый ствол (без проигрывания), а не остаётся ствол другого вида. */
  const choose = (value) => {
    setTab(value);
    const items = groups.find((group) => group.id === value)?.items;
    if (items && !items.includes(selected)) onSelect(items[0].key);
  };
  /* Стрелки клавиатуры ходят по всем стволам: выбранный вне вида — стрелки витрины начинают с его краёв. */
  const at = visible.indexOf(selected);
  const around = (step) => {
    if (at < 0) return visible[step > 0 ? 0 : visible.length - 1];
    return visible[(at + step + visible.length) % visible.length];
  };
  const many = order.length > 1;
  const arrows = visible.length > 1 || at < 0;
  return (
    <section className="sd-hall">
      {many && groups.length > 1 ? (
        <FilterChips
          className="sd-tabs"
          label={tr("Оружие")}
          value={tab}
          onChange={choose}
          options={[
            { value: "all", label: tr("Все"), count: order.length },
            ...groups.map((group) => ({
              value: group.id,
              label: tr(group.label),
              count: group.items.length,
            })),
          ]}
        />
      ) : null}
      <div className="sd-show">
        {many && arrows ? (
          <button
            type="button"
            className="sd-step is-prev"
            data-audit-ignore="icon-center"
            aria-label={tr("Предыдущий звук")}
            onClick={() => onPick(around(-1))}
          >
            <CaretLeft weight="light" aria-hidden="true" />
            {visible.length > 2 ? <GunArt entry={around(-1)} /> : null}
          </button>
        ) : (
          <span />
        )}
        <div className="sd-centre">
          <GunArt entry={selected} className="is-hero" />
          <Title entry={selected} />
        </div>
        {many && arrows ? (
          <button
            type="button"
            className="sd-step is-next"
            data-audit-ignore="icon-center"
            aria-label={tr("Следующий звук")}
            onClick={() => onPick(around(1))}
          >
            {visible.length > 2 ? <GunArt entry={around(1)} /> : null}
            <CaretRight weight="light" aria-hidden="true" />
          </button>
        ) : (
          <span />
        )}
      </div>
      <Wave entry={selected} scope={scope} />
      {many ? (
        <div className="sd-film">
          <p className="sd-count">{count}</p>
          <div
            className="sd-strip"
            ref={strip}
            data-audit-ignore="box-overflow"
          >
            {visible.map((entry) => (
              <Pick
                key={entry.key}
                {...pickProps(entry, selected, sounding, onPick)}
              />
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
