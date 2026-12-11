/*
 * Тело строки «Патроны» вкладки «Счётчики» в виде V1 (10.12.2026, только альфа): когда виден, где стоит, шрифт, значок, цвета; размер,
 * обводка и подложка — в «Тонкой настройке». Поля, пределы и подписи — те же, что у прежней панели (`reticle/ReticleAmmo.jsx`);
 * правка идёт через `s.patchAmmo`: любая настройка включает счётчик, как и прежде.
 */
import {
  AMMO_ALIGNS,
  AMMO_COUNTER_STOCK,
  AMMO_FONTS,
  AMMO_FORMATS,
  AMMO_ICONS,
  AMMO_LIMITS,
  AMMO_PLATE_LIMITS,
  AMMO_VISIBILITY,
  ammoCounterIsStock,
} from "@modovik/reticle-contract";
import { memo } from "react";
import { ArrowCounterClockwise } from "../../../ui/icons.jsx";
import Button from "../../../ui/Button.jsx";
import ChoiceRadioGroup from "../../../ui/ChoiceRadioGroup.jsx";
import { V1Field, V1Gallery, V1Part } from "../../../ui/v1/index.js";
import GameFontsLink from "../../../../features/workshop/emblem/GameFontsLink.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import { AmmoCounterArt } from "../reticle/ReticleAmmo.jsx";
import {
  Colour,
  Fine,
  Hint,
  Lim,
  PLATES,
  Pair,
  Pick,
} from "./ReticleV1Kit.jsx";

/** Доля 0…1 в проценты с одним знаком: так счётчик показывает место в кадре. */
export const percent = (value) => Math.round(value * 1000) / 10;

/** Шрифты игры: четыре на выбор; свой шрифт — разделом «Шрифты». Общий у счётчика патронов и урона. */
export function CounterFonts({ value, onChange, note = true }) {
  useTr();
  return (
    <V1Field label={tr("Шрифт счётчика")}>
      <ChoiceRadioGroup
        label={tr("Шрифт счётчика")}
        className="reticle-ammo-fonts"
        value={value}
        onChange={onChange}
        options={AMMO_FONTS.map((item) => ({
          value: item.id,
          title: item.label,
          description: item.note,
        }))}
      />
      {note ? (
        <>
          <Hint>
            {tr(
              "Шрифты игры. Свой шрифт — разделом «Шрифты»: он встаёт на место шрифтов игры, и счётчик возьмёт его.",
            )}
          </Hint>
          <GameFontsLink />
        </>
      ) : null}
    </V1Field>
  );
}

/* Плитки значка: «Без значка» первой — как «Без лого» у «Лого» зон (ведущая по замечанию владельца к альфе 154): это выбор,
   а не видимость, глаза у него нет. */
const ICON_ORDER = Object.freeze(["none", "before", "after"]);
const iconLabel = (item) =>
  item.id === "none" ? tr("Без значка") : tr(item.label);

/** Мини-рисунок счётчика для плитки (квадратной): тот же рисунок, что в кадре, по середине, «25 / 671» со значком влезает целиком. */
const AmmoMini = memo(function AmmoMini({ counter }) {
  return (
    <svg
      className="reticle-preset-art"
      viewBox="-66 -66 132 132"
      aria-hidden="true"
      focusable="false"
    >
      <rect x={-66} y={-66} width={132} height={132} fill={PLATES.style} />
      <AmmoCounterArt
        counter={{
          ...counter,
          enabled: true,
          x: 0.5,
          y: 0.5,
          align: "center",
          size: 100,
        }}
      />
    </svg>
  );
});

export default function AmmoBody({ s }) {
  useTr();
  const counter = s.ammo;
  const set = (field, label) => (value) =>
    s.patchAmmo({ [field]: value }, label, field);
  const options = (list) =>
    list.map((item) => ({
      value: item.id,
      label: tr(item.label),
      title: tr(item.note),
    }));
  return (
    <>
      <Hint>
        {tr(
          "Сколько патронов в обойме и в запасе — числа считает сама игра, для любого ствола и дополнений. Счётчик один на все стволы и ставится тем же «Применить», что и прицел.",
        )}
      </Hint>
      <Pick
        label={tr("Когда виден")}
        aria={tr("Когда виден счётчик")}
        value={counter.visibility}
        onChange={set("visibility", tr("Счётчик патронов: когда виден"))}
        options={options(AMMO_VISIBILITY)}
      />
      <Lim
        label={AMMO_LIMITS.x.label}
        value={percent(counter.x)}
        limit={AMMO_LIMITS.x}
        onChange={(value) =>
          s.patchAmmo(
            { x: value / 100 },
            tr("Счётчик патронов: место"),
            "position",
          )
        }
      />
      <Lim
        label={AMMO_LIMITS.y.label}
        value={percent(counter.y)}
        limit={AMMO_LIMITS.y}
        onChange={(value) =>
          s.patchAmmo(
            { y: value / 100 },
            tr("Счётчик патронов: место"),
            "position",
          )
        }
        note={tr("Перетащите счётчик в кадре — или задайте точку числами.")}
      />
      <Pick
        label={tr("Куда растёт строка")}
        value={counter.align}
        onChange={set("align", tr("Счётчик патронов: выравнивание"))}
        options={options(AMMO_ALIGNS)}
      />
      <CounterFonts
        value={counter.font}
        onChange={set("font", tr("Счётчик патронов: шрифт"))}
      />
      <V1Gallery
        label={tr("Значок патронов")}
        value={counter.icon}
        items={ICON_ORDER.map((id) => AMMO_ICONS.find((item) => item.id === id))
          .filter(Boolean)
          .map((item) => ({
            id: item.id,
            label: iconLabel(item),
            title: tr(item.note),
            image: <AmmoMini counter={{ ...counter, icon: item.id }} />,
          }))}
        onChange={set("icon", tr("Счётчик патронов: значок"))}
      />
      <Pick
        label={tr("Порядок цифр")}
        value={counter.format}
        onChange={set("format", tr("Счётчик патронов: порядок цифр"))}
        options={options(AMMO_FORMATS)}
      />
      <Colour
        label={tr("В обойме")}
        value={counter.clipColor}
        onChange={set("clipColor", tr("Счётчик патронов: цвет обоймы"))}
      />
      <Colour
        label={tr("В запасе")}
        value={counter.reserveColor}
        onChange={set("reserveColor", tr("Счётчик патронов: цвет запаса"))}
      />
      <Fine count={counter.plate ? 10 : 5}>
        <Lim
          label={AMMO_LIMITS.size.label}
          value={counter.size}
          limit={AMMO_LIMITS.size}
          onChange={set("size", tr("Счётчик патронов: размер"))}
        />
        {/* Показать / скрыть часть — глаз у заголовка (слово владельца 10.12, альфа 154, п. 3). */}
        <V1Part
          title={tr("Обводка")}
          visible={Boolean(counter.outline)}
          onVisibleChange={set("outline", tr("Счётчик патронов: обводка"))}
        />
        <Pair
          label={tr("Скрытие сервером")}
          value={counter.showOverHide}
          onChange={set("showOverHide", tr("Счётчик патронов: поверх скрытия"))}
          options={[
            [false, tr("Как решает сервер")],
            [true, tr("Всегда")],
          ]}
          note={tr(
            "Сервер или игра прячет штатный блок оружия — счётчик всё равно виден",
          )}
        />
        <V1Part
          title={tr("Подложка под счётчиком")}
          visible={Boolean(counter.plate)}
          onVisibleChange={set("plate", tr("Счётчик патронов: подложка"))}
          hint={tr(
            "Как в игре — без подложки: цифры прямо на экране. Включите — под цифрами и значком встанет плашка.",
          )}
        >
          <Colour
            label={tr("Цвет подложки")}
            value={counter.plateColor}
            onChange={set("plateColor", tr("Счётчик патронов: цвет подложки"))}
          />
          <Lim
            label={AMMO_PLATE_LIMITS.opacity.label}
            value={counter.plateOpacity}
            limit={AMMO_PLATE_LIMITS.opacity}
            onChange={set(
              "plateOpacity",
              tr("Счётчик патронов: непрозрачность подложки"),
            )}
          />
          <Lim
            label={AMMO_PLATE_LIMITS.padX.label}
            value={counter.platePadX}
            limit={AMMO_PLATE_LIMITS.padX}
            onChange={set(
              "platePadX",
              tr("Счётчик патронов: отступ подложки по горизонтали"),
            )}
          />
          <Lim
            label={AMMO_PLATE_LIMITS.padY.label}
            value={counter.platePadY}
            limit={AMMO_PLATE_LIMITS.padY}
            onChange={set(
              "platePadY",
              tr("Счётчик патронов: отступ подложки по вертикали"),
            )}
          />
          <Lim
            label={AMMO_PLATE_LIMITS.radius.label}
            value={counter.plateRadius}
            limit={AMMO_PLATE_LIMITS.radius}
            onChange={set(
              "plateRadius",
              tr("Счётчик патронов: скругление подложки"),
            )}
          />
          <Hint>
            {tr(
              "Ширина подложки следует за цифрами и значком — растёт и сжимается вместе с числом цифр. Скругление не заходит за середину самой короткой строки.",
            )}
          </Hint>
        </V1Part>
        <Button
          variant="secondary"
          size="sm"
          icon={<ArrowCounterClockwise />}
          disabled={ammoCounterIsStock(counter)}
          title={tr(
            "Вид и место блока патронов игры: правый верхний угол, Pricedown",
          )}
          onClick={() =>
            s.patchAmmo(
              { ...AMMO_COUNTER_STOCK },
              tr("Счётчик патронов: стандарт"),
              "standard",
            )
          }
        >
          {tr("Стандарт")}
        </Button>
      </Fine>
    </>
  );
}
