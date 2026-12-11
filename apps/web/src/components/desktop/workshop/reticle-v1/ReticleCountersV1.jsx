/*
 * Вкладка «Счётчики» в виде V1 (10.12.2026, только альфа): патроны, урон и индикатор перезарядки. Одна и та же у обычного прицела и у
 * оптики: счётчики лежат в модуле обычного прицела и в кадре стоят на экране, а не на сетке.
 *
 * Включённый счётчик — строка списка («⋯ → Убрать» выключает его, настройки остаются), выключенный — «+ Добавить: …» под ней.
 * Любая настройка включает счётчик (как у прежней панели), поэтому строка раскрывает его целиком, а не показывает бледным.
 * Раскрытая строка — тот счётчик, который кадр показывает и даёт тянуть мышью (`s.onCounterRow`).
 */
import { useState } from "react";
import {
  RELOAD_KINDS,
  ammoFont,
  damageServer,
  editAmmoCounter,
  editDamageCounter,
  editReloadIndicator,
} from "@modovik/reticle-contract";
import { ArrowClockwise, Gauge, TextT } from "../../../ui/icons.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import { tr, useTr } from "../../../../locales/ui.js";
import AmmoBody, { CounterFonts } from "./CounterAmmoV1.jsx";
import DamageBody from "./CounterDamageV1.jsx";
import ReloadBody from "./CounterReloadV1.jsx";
import { Colour, Hint } from "./ReticleV1Kit.jsx";
import {
  reticleV1ChangedCount,
  reticleV1CounterReset,
  reticleV1CounterTweaked,
} from "./reticle-layers.js";

const IDS = ["ammo", "damage", "reload"];

const COUNTERS = Object.freeze({
  ammo: Object.freeze({
    Body: AmmoBody,
    Icon: TextT,
    title: () => tr("Патроны"),
    name: () => tr("Счётчик патронов"),
    on: () => tr("Счётчик патронов включён"),
    off: () => tr("Счётчик патронов выключен"),
    patch: "patchAmmo",
    meta: (s) => `${ammoFont(s.ammo.font).label} · ${s.ammo.size}`,
    swatch: (s) => s.ammo.clipColor,
  }),
  damage: Object.freeze({
    Body: DamageBody,
    Icon: Gauge,
    title: () => tr("Урон"),
    name: () => tr("Счётчик урона"),
    on: () => tr("Счётчик урона включён"),
    off: () => tr("Счётчик урона выключен"),
    patch: "patchDamage",
    meta: (s) =>
      `${tr(damageServer(s.damage.server).label)} · ${s.damage.colorMode === "rainbow" ? tr("Радуга") : s.damage.color}`,
    swatch: (s) => (s.damage.colorMode === "rainbow" ? null : s.damage.color),
  }),
  reload: Object.freeze({
    Body: ReloadBody,
    Icon: ArrowClockwise,
    title: () => tr("Перезарядка"),
    name: () => tr("Индикатор перезарядки"),
    on: () => tr("Индикатор перезарядки включён"),
    off: () => tr("Индикатор перезарядки выключен"),
    patch: "patchReload",
    meta: (s) =>
      `${tr(RELOAD_KINDS.find((item) => item.id === s.reload.kind)?.label || "")} · ${s.reload.size}`,
    swatch: (s) => s.reload.color,
  }),
});

export default function ReticleCountersV1({ s }) {
  useTr();
  const [open, setOpen] = useState(() =>
    s.counterRow && s[s.counterRow]?.enabled ? s.counterRow : null,
  );
  const openRow = (id) => {
    setOpen(id);
    s.onCounterRow(id || "");
  };
  const on = IDS.filter((id) => s[id].enabled);
  const off = IDS.filter((id) => !s[id].enabled);

  /* «Всё сразу»: цвет и шрифт на все включённые счётчики одной правкой проекта. */
  const first = on[0];
  const colourOf = first
    ? {
        ammo: s.ammo.clipColor,
        damage: s.damage.color,
        reload: s.reload.color,
      }[first]
    : "#ffffff";
  const fontOf = s.ammo.enabled ? s.ammo.font : s.damage.font;
  const hasFonts = s.ammo.enabled || s.damage.enabled;
  const applyAll = (label, property, change) => {
    const next = {};
    if (s.ammo.enabled && change.ammo)
      next.ammo = editAmmoCounter(s.ammo, change.ammo);
    if (s.damage.enabled && change.damage)
      next.damageCounter = editDamageCounter(s.damage, change.damage);
    if (s.reload.enabled && change.reload)
      next.reloadIndicator = editReloadIndicator(s.reload, change.reload);
    if (Object.keys(next).length) s.onPatch(next, label, property, "crosshair");
  };

  return (
    <V1Layers
      open={open}
      onOpenChange={openRow}
      footer={
        <V1ResetBar
          changed={reticleV1ChangedCount(
            "ordinary",
            "reticle-counters",
            s.state,
          )}
          onResetAll={() => s.resetSection("reticle-counters")}
          idleText={tr("Как по умолчанию")}
        />
      }
    >
      {/* Пока счётчиков нет, «Всё сразу» нечего красить — строки нет (п. 8 замечаний к альфе 154); добавить — строками ниже. */}
      {on.length ? (
        <>
          <V1AllAtOnce summary={tr("Один цвет и шрифт на все счётчики")}>
            <>
              <Colour
                label={tr("Цвет всех счётчиков")}
                value={colourOf}
                onChange={(value) =>
                  applyAll(tr("Один цвет на все счётчики"), "all:colour", {
                    ammo: { clipColor: value, reserveColor: value },
                    damage: { color: value, colorMode: "solid" },
                    reload: { color: value },
                  })
                }
              />
              {hasFonts ? (
                <CounterFonts
                  value={fontOf}
                  note={false}
                  onChange={(font) =>
                    applyAll(tr("Один шрифт на все счётчики"), "all:font", {
                      ammo: { font },
                      damage: { font },
                    })
                  }
                />
              ) : null}
              <Hint>
                {tr(
                  "Цвет ложится на включённые счётчики: у патронов — и на обойму, и на запас, у урона — один цвет вместо радуги. Шрифт — у патронов и урона.",
                )}
              </Hint>
            </>
          </V1AllAtOnce>
          <V1Divider />
        </>
      ) : null}
      <V1Group title={tr("Счётчики")}>
        {on.map((id) => {
          const item = COUNTERS[id];
          const patchOf = s[item.patch];
          return (
            <V1Row
              key={id}
              id={id}
              title={item.title()}
              meta={item.meta(s)}
              thumb={<item.Icon aria-hidden="true" />}
              swatch={item.swatch(s)}
              changed={reticleV1CounterTweaked(id, s.state)}
              menu={{
                onReset: () =>
                  patchOf(
                    reticleV1CounterReset(id),
                    `${tr("Вернуть как было")}: ${item.title()}`,
                    "reset",
                  ),
                onRemove: () =>
                  patchOf({ enabled: false }, item.off(), "enabled"),
              }}
            >
              <item.Body s={s} />
            </V1Row>
          );
        })}
        {off.map((id) => {
          const item = COUNTERS[id];
          return (
            <V1AddRow
              key={id}
              label={`${tr("Добавить")}: ${item.name()}`}
              onClick={() => {
                s[item.patch]({ enabled: true }, item.on(), "enabled");
                openRow(id);
              }}
            />
          );
        })}
        {on.length === 0 ? (
          <Hint>
            {tr(
              "Выключены: «Применить» поставит прицел без счётчиков. Добавленный счётчик встанет в игру тем же «Применить».",
            )}
          </Hint>
        ) : null}
      </V1Group>
    </V1Layers>
  );
}
