/*
 * Тело строки «Перезарядка» вкладки «Счётчики» в виде V1 (10.12.2026, только альфа): готовые индикаторы плитками, вид, цвет, место и
 * кнопки для кадра («Перезарядка», «Ручная», «По патрону»); вспышка и пояснения «Как работает» — в «Тонкой настройке». Поля, пределы и
 * подписи — те же, что у прежней панели (`reticle/ReticleReload.jsx`); правка идёт через `s.patchReload`.
 *
 * Плитки рисуют тот же кадр заливки, что и игра (`reloadFrameShapes`), застывший на двух третях. Рисуются, только пока строка раскрыта.
 */
import { memo, useMemo } from "react";
import {
  RELOAD_ICONS,
  RELOAD_KINDS,
  RELOAD_LIMITS,
  RELOAD_LINE_FROM,
  RELOAD_PLACES,
  RELOAD_PRESETS,
  RELOAD_SEGMENTS,
  RELOAD_STEPS,
  reloadBox,
  reloadFrameShapes,
  reloadPlacement,
  reloadPresetConfig,
  reloadPresetOf,
} from "@modovik/reticle-contract";
import { ArrowClockwise } from "../../../ui/icons.jsx";
import Button from "../../../ui/Button.jsx";
import { V1Field, V1Gallery } from "../../../ui/v1/index.js";
import { ReloadArt } from "../reticle/ReticleReload.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import {
  Colour,
  Fine,
  Hint,
  Lim,
  PLATES,
  Pick,
  Pair,
} from "./ReticleV1Kit.jsx";

/* Заливка на плитках застыла на этой ступени: видно и залитую, и пустую часть. */
const STILL_STEP = Math.round(RELOAD_STEPS * 0.65);

/** Мини-рисунок индикатора для плитки: тот же кадр заливки, что в игре. */
const ReloadMini = memo(function ReloadMini({ config }) {
  const shapes = useMemo(() => reloadFrameShapes(config, STILL_STEP), [config]);
  const { width, height } = reloadBox(config);
  const reach = Math.max(width, height, 8) * 0.62;
  return (
    <svg
      className="reticle-preset-art"
      viewBox={`${-reach} ${-reach} ${reach * 2} ${reach * 2}`}
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x={-reach}
        y={-reach}
        width={reach * 2}
        height={reach * 2}
        fill={PLATES.style}
      />
      <ReloadArt config={{ ...config, x: 0, y: 0 }} shapes={shapes} />
    </svg>
  );
});

export default function ReloadBody({ s }) {
  useTr();
  const config = s.reload;
  const set = (field, label) => (value) =>
    s.patchReload({ [field]: value }, label, field);
  const limit = RELOAD_LIMITS;
  const play = (name) => s.reloadLayer.current?.play(name);
  const presetId = reloadPresetOf(config);
  return (
    <>
      <V1Gallery
        label={tr("Готовые")}
        note={`${RELOAD_PRESETS.length}`}
        value={presetId || undefined}
        items={RELOAD_PRESETS.map((item) => ({
          id: item.id,
          label: tr(item.label),
          image: <ReloadMini config={reloadPresetConfig(item, config)} />,
        }))}
        onChange={(id) => {
          const item = RELOAD_PRESETS.find((preset) => preset.id === id);
          if (!item) return;
          s.patchReload(
            reloadPresetConfig(item, config),
            `${tr("Готовый индикатор")}: ${tr(item.label)}`,
            "preset",
          );
        }}
      />
      <Pick
        label={tr("Вид индикатора")}
        value={config.kind}
        onChange={set("kind", tr("Перезарядка: вид"))}
        options={RELOAD_KINDS.map((item) => ({
          value: item.id,
          label: tr(item.label),
          title: tr(item.note),
        }))}
      />
      {config.kind === "icon" ? (
        <V1Gallery
          label={tr("Значок")}
          value={config.icon}
          items={RELOAD_ICONS.map((item) => ({
            id: item.id,
            label: tr(item.label),
            image: <ReloadMini config={{ ...config, icon: item.id }} />,
          }))}
          onChange={(icon) =>
            s.patchReload({ icon }, tr("Перезарядка: значок"), "icon")
          }
        />
      ) : null}
      {config.kind === "ring" ? (
        <Pick
          label={tr("Дуги кольца")}
          value={String(config.segments)}
          onChange={(value) =>
            s.patchReload(
              { segments: Number(value) },
              tr("Перезарядка: дуги"),
              "segments",
            )
          }
          options={RELOAD_SEGMENTS.map((count) => ({
            value: String(count),
            label: count ? String(count) : tr("Целое"),
          }))}
        />
      ) : null}
      {config.kind === "line" ? (
        <Pick
          label={tr("Откуда заливка")}
          value={config.lineFrom}
          onChange={set("lineFrom", tr("Перезарядка: откуда заливка"))}
          options={RELOAD_LINE_FROM.map((item) => ({
            value: item.id,
            label: tr(item.label),
          }))}
        />
      ) : null}
      <Lim
        label={limit.size.label}
        value={config.size}
        limit={limit.size}
        onChange={set("size", tr("Перезарядка: размер"))}
      />
      {config.kind === "icon" ? null : (
        <Lim
          label={limit.thickness.label}
          value={config.thickness}
          limit={limit.thickness}
          onChange={set("thickness", tr("Перезарядка: толщина"))}
        />
      )}
      <Colour
        label={tr("Цвет заливки")}
        value={config.color}
        onChange={set("color", tr("Перезарядка: цвет"))}
      />
      <Colour
        label={tr("Цвет пустой части")}
        value={config.trackColor}
        onChange={set("trackColor", tr("Перезарядка: цвет пустой части"))}
      />
      <Lim
        label={limit.trackOpacity.label}
        value={config.trackOpacity}
        limit={limit.trackOpacity}
        onChange={set("trackOpacity", tr("Перезарядка: пустая часть"))}
      />
      <Lim
        label={limit.opacity.label}
        value={config.opacity}
        limit={limit.opacity}
        onChange={set("opacity", tr("Перезарядка: прозрачность"))}
      />
      <V1Field label={tr("Быстрое место")}>
        <div
          className="reticle-reload-places"
          role="group"
          aria-label={tr("Быстрое место")}
        >
          {RELOAD_PLACES.map((item) => (
            <Button
              key={item.id}
              variant="secondary"
              size="sm"
              data-reload-place={item.id}
              onClick={() =>
                s.patchReload(
                  reloadPlacement(config, item.id),
                  tr("Перезарядка: место"),
                  "position",
                )
              }
            >
              {tr(item.label)}
            </Button>
          ))}
        </div>
      </V1Field>
      <Lim
        label={limit.x.label}
        value={config.x}
        limit={limit.x}
        onChange={set("x", tr("Перезарядка: место"))}
      />
      <Lim
        label={limit.y.label}
        value={config.y}
        limit={limit.y}
        onChange={set("y", tr("Перезарядка: место"))}
        note={tr(
          "Перетащите индикатор в кадре или задайте сдвиг от середины прицела в точках экрана 1280×720. Прицел игра ставит в середину экрана.",
        )}
      />
      {/* Те же числа, что шлёт игра: обойма пустеет и наполняется. */}
      <div className="reticle-ammo-actions reticle-reload-actions">
        <Button
          variant="secondary"
          size="sm"
          icon={<ArrowClockwise />}
          title={tr(
            "Обойма опустела: заливка идёт, пока игра не пришлёт полную обойму",
          )}
          onClick={() => play("auto")}
        >
          {tr("Перезарядка")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          title={tr(
            "Вы перезарядили неполную обойму сами: индикатор вспыхивает в конце",
          )}
          onClick={() => play("manual")}
        >
          {tr("Ручная")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          title={tr("Дробовик заряжается патрон за патроном")}
          onClick={() => play("shell")}
        >
          {tr("По патрону")}
        </Button>
      </div>
      <Fine count={2}>
        <Pair
          label={tr("Ручная перезарядка")}
          value={config.manualFlash}
          onChange={set("manualFlash", tr("Перезарядка: вспышка в конце"))}
          note={tr("Индикатор быстро дозаливается, когда обойма снова полная")}
          options={[
            [true, tr("Вспышка в конце")],
            [false, tr("Без вспышки")],
          ]}
        />
        <Hint>
          {tr(
            "Когда вы перезаряжаете неполную обойму сами, игра присылает только новые числа в конце: начала Astral не видит, поэтому заливки по ходу нет.",
          )}
        </Hint>
        <Hint>
          {tr(
            "Слова «перезарядка» игра прицелу не шлёт. Astral смотрит на числа патронов: обойма опустела, а запас есть — заливка пошла; обойма снова полная — заливка закончилась.",
          )}
        </Hint>
        <Hint>
          {tr(
            "Длительность перезарядки каждого ствола Astral берёт при установке из файлов игры: weapons.meta и клипа перезарядки. Не успела — заливка ждёт на 95 %. Если у ствола длительность не нашлась, заливки по ходу нет: индикатор дозаливается, когда приходит полная обойма.",
          )}
        </Hint>
        <Hint>
          {tr(
            "У гранат, РПГ и оружия без обоймы индикатора нет. Если сервер прячет прицел целиком, индикатор прячется вместе с ним.",
          )}
        </Hint>
      </Fine>
    </>
  );
}
