/*
 * Трассеры, вариант 1 «на месте строки» (слово владельца 10.12.2026, только альфа; эталон — `.local/design-1031/gear/tracers/V1*.png`).
 *
 * Вместо колонки из семи инструментов — список: «Всё сразу» (один вид, цвет и свечение на все трассеры), ниже по отдельности —
 * строка на трассер. Раскрытая строка — взятый трассер: галерея вида следа (все виды сразу, без «Показать ещё»), цвет, а толщина,
 * длина, свечение, стволы и частота — в «Тонкой настройке». «+ Новый трассер» — строкой под списком, новый трассер сразу раскрыт.
 * Шаблонов нет: готовые виды — плитки галереи. Кадр стрельбища — прежний, рядом.
 *
 * Убрать след у стволов трассера — глаз строки (слово владельца 10.12, альфа 155: «показывать / не показывать» — глазом, не плиткой
 * «Без трассера»). Скрытый трассер приглушён, глаз перечёркнут; раскрытый — только стволы, у которых следа не будет.
 *
 * Секции цвета, размера, оружия и частоты — те же, что у прежней панели (`TracerInspector.jsx`): правка одна и та же.
 */
import { memo, useDeferredValue, useEffect, useRef, useState } from "react";
import { Plus, ShootingStar } from "../../ui/icons.jsx";
import Slider from "../../ui/Slider.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Field,
  V1Gallery,
  V1Layers,
  V1ResetBar,
  V1Required,
  V1Row,
} from "../../ui/v1/index.js";
import {
  TRACER_PROFILE_LIMIT,
  TRACER_STYLES,
  tracerProfileActive,
} from "@modovik/ptfx-studio";

import {
  ChanceSection,
  ColourSection,
  HangSection,
  SizeSection,
  WeaponSection,
} from "./TracerInspector.jsx";
import {
  ColourField,
  TRACER_SWATCHES,
  historyLabel,
  percent,
} from "./effects-controls.jsx";
import {
  TRACER_TILE,
  drawTracerTexture,
  tracerStreakThumb,
} from "./effects-preview.js";
import {
  addProfile,
  profileSummary,
  profileTitle,
  removeProfile,
  setOff,
  tracerEdits,
  tracerIsStock,
  updateProfile,
} from "./tracer-profiles.js";

/* Счёт правок для «Вернуть всё» живёт в `tracer-profiles.js` (его же берёт студия: штатный трассер стволов не просит). */
export { tracerEdits };
import { count, trKey } from "./gun/gun-copy.js";
import { tr, useTr } from "../../../locales/ui.js";
import { useEffectsCopy } from "./effects-lang.js";
import { useColorSettled } from "../../ui/use-color-settled.js";
import "./tracer-v1.css";

/* Плитка вида — та же текстура, что уедет в игру, нарисованная прямо в холст. `look` — строкой: ползунки толщины и стволы её не трогают. */
const StylePicture = memo(function StylePicture({ style, look }) {
  const canvas = useRef(null);
  useEffect(() => {
    if (!canvas.current) return;
    const [colours, colourMode, coreColour, glow] = look.split("|");
    drawTracerTexture(
      canvas.current,
      {
        style,
        colours: colours ? colours.split(",") : [],
        colourMode,
        coreColour,
        glow: Number(glow),
      },
      TRACER_TILE,
    );
  }, [style, look]);
  return (
    <canvas
      ref={canvas}
      className="fx-v1-style"
      width={TRACER_TILE.width}
      height={TRACER_TILE.height}
    />
  );
});

const lookOf = (profile) =>
  [
    profile.colours.join(","),
    profile.colourMode,
    profile.coreColour,
    profile.glow,
  ].join("|");

/* Плитки вида: все виды сразу — картинка цветом этого трассера (догоняет ползунки с низким приоритетом, палитру — после жеста). */
function useStyleItems(look) {
  useTr();
  const deferred = useDeferredValue(useColorSettled(look));
  return TRACER_STYLES.map((style) => ({
    id: style.id,
    label: tr(style.label),
    title: tr(style.description),
    image: <StylePicture style={style.id} look={deferred} />,
  }));
}

const sameOf = (profiles, pick) => {
  const first = pick(profiles[0]);
  return profiles.every((profile) => pick(profile) === first) ? first : null;
};

/* «Всё сразу»: вид, один цвет и свечение — на все трассеры одним шагом истории. Стволы и частота остаются у каждого свои. */
function AllTracers({ tracer, onChange }) {
  useTr();
  const profiles = tracer.profiles;
  const style = sameOf(profiles, (profile) => profile.style);
  const colour = sameOf(profiles, (profile) =>
    profile.colourMode === "solid" ? profile.colours[0] : "",
  );
  const glow = sameOf(profiles, (profile) => profile.glow);
  const items = useStyleItems(lookOf(profiles[0]));
  const changeAll = (values) =>
    onChange(
      (current) =>
        current.profiles.reduce(
          (next, profile) => updateProfile(next, profile.id, values),
          current,
        ),
      historyLabel("tracer:all", values),
    );
  return (
    <>
      <V1Gallery
        label={tr("Вид следа")}
        note={count(TRACER_STYLES.length, trKey("вид|вида|видов"))}
        own={null}
        items={items}
        value={style}
        onChange={(id) => changeAll({ style: id })}
      />
      <ColourField
        label={tr("Цвет")}
        value={colour || profiles[0].colours[0]}
        swatches={TRACER_SWATCHES}
        onChange={(next) => changeAll({ colourMode: "solid", colours: [next] })}
      />
      <V1Field label={tr("Свечение")} value={percent(glow ?? profiles[0].glow)}>
        <Slider
          label={tr("Свечение")}
          min={0}
          max={1}
          step={0.01}
          value={glow ?? profiles[0].glow}
          format={percent}
          onChange={(value) => changeAll({ glow: value })}
        />
      </V1Field>
    </>
  );
}

/*
 * Тело раскрытого трассера: вид, цвет, тонкая настройка. Скрытый глазом трассер — только стволы, у которых следа не будет.
 * Выбор «на какие стволы» обязателен (замечание владельца по альфе 154, п. 13): пока он пуст, это место — `V1Required` общего
 * механизма каркаса («Применить» не идёт, строка раскрывается, фокус и вспышка — здесь), а «Тонкая настройка» с ним раскрыта.
 */
function TracerBody({ tracer, profile, onChange, fineOpen, onFineOpen }) {
  useTr();
  const off = profile.off === true;
  const items = useStyleItems(lookOf(profile));
  const change = (values) =>
    onChange(
      (current) => updateProfile(current, profile.id, values),
      historyLabel(`tracer:${profile.id}`, values),
    );
  /* Штатный трассер (один, как в игре) — ставить нечего, выбор стволов не обязателен (решение ведущей, 11.12). */
  const missing = !tracerProfileActive(profile) && !tracerIsStock(tracer);
  const weapons = (
    <V1Required missing={missing} label={tr("Выберите стволы")}>
      <WeaponSection tracer={tracer} profile={profile} onChange={onChange} />
    </V1Required>
  );
  const fine = fineOpen || missing;
  return (
    <>
      {off ? (
        <>
          <p className="fx-hint">
            {tr(
              "У стволов этого трассера в игре не будет следа. Вид, цвета и размер сохранены — вернутся вместе со следом. Следы, которые рисует сервер, этим не отключаются.",
            )}
          </p>
          <V1Fine count={1} open={fine} onOpenChange={onFineOpen}>
            {weapons}
          </V1Fine>
        </>
      ) : (
        <>
          <V1Gallery
            label={tr("Вид следа")}
            note={count(TRACER_STYLES.length, trKey("вид|вида|видов"))}
            own={null}
            items={items}
            value={profile.style}
            onChange={(style) => change({ style })}
          />
          <ColourSection key={profile.id} profile={profile} onChange={change} />
          <V1Fine count={8} open={fine} onOpenChange={onFineOpen}>
            <SizeSection profile={profile} onChange={change} />
            <HangSection profile={profile} onChange={change} />
            {weapons}
            <ChanceSection profile={profile} onChange={change} />
          </V1Fine>
        </>
      )}
    </>
  );
}

/* Тело закрытой строки: делает строку раскрываемой (стрелка, раскрытие через список); само не рисуется — раскрытый трассер получает
   настоящее тело в том же проходе. */
const CLOSED_ROW = <></>;

/**
 * Список трассеров V1. `selectedId` / `onSelect` — взятый трассер (его показывает стрельбище); `onChange(updater, label)` — правка всей
 * части трассеров одним шагом истории; `weaponsAsk` — счётчик просьб «выберите стволы» от «Применить» студии (запасной путь: в
 * V1 «Применить» каркаса не пускает пустой выбор сам, см. `required` у строки): раскрывается первый трассер без стволов.
 */
export default function TracerInspectorV1({
  tracer,
  selectedId,
  onSelect,
  onChange,
  weaponsAsk = 0,
  onResetAll,
}) {
  useTr();
  const copy = useEffectsCopy();
  const profiles = tracer.profiles;
  const selected =
    profiles.find((profile) => profile.id === selectedId) || profiles[0];
  const [allOpen, setAllOpen] = useState(false);
  const [closed, setClosed] = useState(false);
  const [fineOpen, setFineOpen] = useState(false);
  /* «Применить» без выбора стволов (замечание владельца по альфе 154, п. 13): выбор обязателен у каждого трассера — строка объявляет
     его общему механизму каркаса (`required`), а он по «Применить» раскрывает первый пустой, подвозит и подсвечивает место. */
  const lacking = new Set(
    tracerIsStock(tracer)
      ? []
      : profiles
          .filter((profile) => !tracerProfileActive(profile))
          .map((profile) => profile.id),
  );
  const asked = useRef(weaponsAsk);
  useEffect(() => {
    if (asked.current === weaponsAsk) return;
    asked.current = weaponsAsk;
    const first = profiles.find((profile) => lacking.has(profile.id));
    setAllOpen(false);
    setClosed(false);
    setFineOpen(true);
    if (first) onSelect(first.id);
    // Только по просьбе «Применить»: список трассеров и выбор — состояние на момент просьбы.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weaponsAsk]);
  const open = allOpen ? "all" : closed ? null : selected.id;
  const onOpenChange = (id) => {
    if (id === "all") {
      setAllOpen(true);
      return;
    }
    setAllOpen(false);
    if (!id) {
      setClosed(true);
      return;
    }
    setClosed(false);
    onSelect(id);
  };
  const remove = (id) => {
    onChange((current) => removeProfile(current, id));
    if (id === selected.id)
      onSelect(profiles.find((profile) => profile.id !== id)?.id || "");
  };
  const full = profiles.length >= TRACER_PROFILE_LIMIT;
  return (
    <V1Layers
      title={tr("Трассеры")}
      count={count(profiles.length, trKey("трассер|трассера|трассеров"))}
      open={open}
      onOpenChange={onOpenChange}
      footer={
        <V1ResetBar changed={tracerEdits(profiles)} onResetAll={onResetAll} />
      }
    >
      <V1AllAtOnce
        summary={tr("Один вид, цвет и свечение на все трассеры")}
        applied={
          profiles.length > 1 &&
          sameOf(profiles, (profile) => profile.style) !== null &&
          sameOf(profiles, (profile) => profile.glow) !== null
        }
      >
        <AllTracers tracer={tracer} onChange={onChange} />
      </V1AllAtOnce>
      <V1Divider />
      {profiles.map((profile) => {
        const style = TRACER_STYLES.find((item) => item.id === profile.style);
        const visible = profile.off !== true;
        /* У скрытого трассера сводка начинается с «Без трассера · » — это уже говорит глаз, слово в строке не повторяем. */
        const offWord = `${tr("Без трассера")} · `;
        const fullSummary = profileSummary(tracer, profile.id, copy);
        const summary = fullSummary.startsWith(offWord)
          ? fullSummary.slice(offWord.length)
          : fullSummary;
        const look = style ? tr(style.label) : "";
        return (
          <V1Row
            key={profile.id}
            id={profile.id}
            required={{
              missing: lacking.has(profile.id),
              label: tr("Выберите стволы"),
            }}
            title={profileTitle(tracer, profile.id)}
            meta={[look, summary].filter(Boolean).join(" · ")}
            thumb={tracerStreakThumb(profile, { width: 64, height: 64 })}
            visible={visible}
            onVisibleChange={(next) =>
              onChange(
                (current) => setOff(current, profile.id, !next),
                historyLabel(`tracer:${profile.id}`, { off: !next }),
              )
            }
            menu={{
              onRemove: profiles.length > 1 ? () => remove(profile.id) : null,
            }}
          >
            {profile.id === open ? (
              <TracerBody
                tracer={tracer}
                profile={profile}
                onChange={onChange}
                fineOpen={fineOpen}
                onFineOpen={setFineOpen}
              />
            ) : (
              CLOSED_ROW
            )}
          </V1Row>
        );
      })}
      <V1AddRow
        icon={
          full ? (
            <ShootingStar aria-hidden="true" />
          ) : (
            <Plus aria-hidden="true" />
          )
        }
        label={
          full ? copy.moreTracers(TRACER_PROFILE_LIMIT) : tr("Новый трассер")
        }
        disabled={full}
        onClick={() => {
          /* Новый трассер сразу раскрыт: добавил — правь (стволы — в «Тонкой настройке»). */
          const next = addProfile(tracer);
          if (next === tracer) return;
          onChange(() => next);
          setAllOpen(false);
          setClosed(false);
          onSelect(next.profiles.at(-1).id);
        }}
      />
    </V1Layers>
  );
}
