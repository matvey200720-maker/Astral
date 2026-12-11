/*
 * Тело строки «Урон» вкладки «HP и броня» (вид V1 мастерской мини-карты, только альфа). Поля, пределы и подписи — те же, что у
 * прежних панелей (`minimap-tools/MapPanels.jsx` `FlashPanel`, `minimap-tools/HealthLossPanel.jsx`); органы — по правилам V1
 * (замечание владельца к альфе 154): показать часть — глаз у её заголовка, поведение — два и больше названных исхода, своя
 * картинка — галереей по эталону «Лого» зон. Выключателей и кнопок «Как в игре» прежних панелей здесь нет: вернуть как было —
 * «⋯» строки (поля — `HP_FIELDS.damage`).
 */
import {
  MINIMAP_DAMAGE_IMAGE_LIMITS,
  MINIMAP_DAMAGE_NUMBER_LIMITS,
  MINIMAP_DAMAGE_SCALE_LIMITS,
} from "@modovik/minimap-contract";
import { ImageSquare, Pulse, TextT } from "../../../ui/icons.jsx";
import Button from "../../../ui/Button.jsx";
import ColorField from "../../../ui/ColorField.jsx";
import Slider from "../../../ui/Slider.jsx";
import { V1Fine, V1Gallery, V1Part } from "../../../ui/v1/index.js";
import { tr, useTr } from "../../../../locales/ui.js";
import {
  Choice,
  Hint,
  colourProps,
  ownPicture,
  usePictureInput,
} from "./minimap-v1-parts.jsx";

/* Подписи — русские ключи словаря, `tr` в отрисовке. */
const LOSS_MODES = [
  ["game", "Сразу"],
  ["countdown", "Счёт вниз"],
];
const LOSS_SPEEDS = [
  ["fast", "Быстро"],
  ["normal", "Обычно"],
  ["slow", "Медленно"],
];
const LOSS_DISPLAYS = [
  ["separate", "У каждой своя"],
  ["combined", "Одна общая"],
];
const FLOAT_STYLES = [
  ["rise", "Вверх"],
  ["fall", "Вниз"],
  ["pop", "Вспышкой"],
  ["side", "В сторону"],
];
const choices = (list) =>
  list.map(([value, label]) => ({ value, label: tr(label) }));

/** Пробег слайдера с полем числом: та же запись, что у прежней панели, одна правка на отпускание. */
function Range({ label, value, min, max, step = 1, unit, onChange }) {
  return (
    <Slider
      editable
      label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      unit={unit}
      onChange={onChange}
    />
  );
}

/** Вспышка или своя картинка при уроне: глаз у заголовка части, «что мигает» — галерея по эталону «Лого» зон. */
function FlashPart({ config, patchEffects, ctx }) {
  const { effects } = config;
  const mapHidden = config.layout.map.hidden === true;
  const picture = usePictureInput({
    label: tr("Своя картинка урона"),
    onFile: (file) =>
      ctx.uploadVisualAsset("damage", file, "damageAssetId", {
        damageFlash: true,
      }),
  });
  const dropPicture = () =>
    patchEffects({ damageAssetId: "" }, tr("Своя картинка удалена"));
  /* Корзинка отпускает и запись картинки в проекте (выбор «Вспышки» — только поле, как раньше). */
  const trashPicture = () =>
    patchEffects(
      { damageAssetId: "" },
      tr("Своя картинка удалена"),
      effects.damageAssetId,
    );
  const own = Boolean(effects.damageAssetId);
  const set = (field, label) => (value) =>
    patchEffects({ [field]: value }, label);
  return (
    <V1Part
      title={tr("Вспышка / фото при уроне")}
      visible={Boolean(effects.damageFlash)}
      onVisibleChange={(damageFlash) =>
        patchEffects({ damageFlash }, tr("Изменена вспышка урона"))
      }
      hint={
        mapHidden
          ? tr(
              "Карта скрыта — вспышке негде мигать, в игру она не уйдёт. Цифры урона над полосами остаются.",
            )
          : null
      }
    >
      {picture.node}
      {/* Поля «режима» у картинки нет: картинка загружена — мигает она, «Вспышка» — без картинки (снимает её). */}
      <V1Gallery
        label={tr("Что мигает при уроне")}
        value={own ? "custom" : "flash"}
        own={{
          label: tr("Своя картинка"),
          title: tr("Своя картинка урона"),
          onClick: picture.open,
        }}
        onChange={(id) => {
          if (id === "flash" && own) dropPicture();
        }}
        items={[
          {
            id: "flash",
            label: tr("Вспышка"),
            icon: <Pulse aria-hidden="true" />,
          },
        ]}
        {...ownPicture({
          has: own,
          stockId: "flash",
          image: ctx.assetUrls?.damage || <ImageSquare aria-hidden="true" />,
          remove: trashPicture,
        })}
      />
      {own ? (
        <>
          <Choice
            label={tr("Картинка на радаре")}
            value={effects.damageImageFit}
            options={[
              { value: "cover", label: tr("Заполнить") },
              { value: "contain", label: tr("Целиком") },
            ]}
            onChange={set(
              "damageImageFit",
              tr("Изменено, как картинка урона лежит на радаре"),
            )}
            hint={
              effects.damageImageFit === "contain"
                ? tr(
                    "Картинка видна вся, без обрезки; по краям радара может остаться карта.",
                  )
                : tr(
                    "Картинка закрывает весь радар, лишнее по краям обрезается.",
                  )
            }
          />
          <Range
            label={tr("Масштаб картинки")}
            value={effects.damageImageZoom}
            min={MINIMAP_DAMAGE_IMAGE_LIMITS.zoom[0]}
            max={MINIMAP_DAMAGE_IMAGE_LIMITS.zoom[1]}
            step={5}
            unit="%"
            onChange={set(
              "damageImageZoom",
              tr("Изменён масштаб картинки урона"),
            )}
          />
        </>
      ) : null}
      <V1Fine count={own ? 7 : 5}>
        {own ? (
          <>
            <Range
              label={tr("Сдвиг по горизонтали")}
              value={effects.damageImageX}
              min={MINIMAP_DAMAGE_IMAGE_LIMITS.offset[0]}
              max={MINIMAP_DAMAGE_IMAGE_LIMITS.offset[1]}
              unit="%"
              onChange={set("damageImageX", tr("Картинка урона сдвинута"))}
            />
            <Range
              label={tr("Сдвиг по вертикали")}
              value={effects.damageImageY}
              min={MINIMAP_DAMAGE_IMAGE_LIMITS.offset[0]}
              max={MINIMAP_DAMAGE_IMAGE_LIMITS.offset[1]}
              unit="%"
              onChange={set("damageImageY", tr("Картинка урона сдвинута"))}
            />
          </>
        ) : null}
        <Range
          label={tr("Сила вспышки")}
          value={effects.damageFlashStrength}
          min={0}
          max={100}
          unit="%"
          onChange={set("damageFlashStrength", tr("Изменена сила вспышки"))}
        />
        {/* 2100 мс — вид игры: 1,5 с гаснет вспышка после 0,2 с задержки. */}
        <Range
          label={tr("Длительность вспышки")}
          value={effects.damageFlashDurationMs}
          min={100}
          max={5000}
          step={50}
          unit={tr(" мс")}
          onChange={set(
            "damageFlashDurationMs",
            tr("Изменена длительность вспышки"),
          )}
        />
        {/* Свой цвет: у вспышки игры — её цвет, у своей картинки — оттенок умножением. */}
        <Choice
          label={own ? tr("Оттенок картинки") : tr("Цвет вспышки")}
          value={effects.damageColorMode}
          options={[
            {
              value: "game",
              label: own ? tr("Без оттенка") : tr("Как в игре"),
            },
            { value: "custom", label: tr("Свой") },
          ]}
          onChange={(damageColorMode) =>
            patchEffects(
              { damageColorMode },
              damageColorMode === "custom"
                ? tr("Свой цвет вспышки урона")
                : tr("Цвет вспышки урона — как в игре"),
            )
          }
        />
        {effects.damageColorMode === "custom" ? (
          <ColorField
            {...colourProps(own ? tr("Оттенок") : tr("Свой цвет"))}
            value={effects.damageColor}
            onChange={set("damageColor", tr("Изменён цвет вспышки урона"))}
          />
        ) : null}
        <Range
          label={tr("Размер вспышки")}
          value={effects.damageScale}
          min={MINIMAP_DAMAGE_SCALE_LIMITS[0]}
          max={MINIMAP_DAMAGE_SCALE_LIMITS[1]}
          unit="%"
          onChange={set("damageScale", tr("Изменён размер вспышки урона"))}
        />
        {/* Вспышка гаснет за свою длительность — разглядеть её помогает пауза (ТЗ 05.11.2026). В проект не сохраняется. */}
        {ctx.setHoldFlash ? (
          <Choice
            label={tr("Вспышка в предпросмотре")}
            value={ctx.holdFlash ? "hold" : "fade"}
            options={[
              { value: "fade", label: tr("Гаснет") },
              { value: "hold", label: tr("Держится") },
            ]}
            onChange={(next) => ctx.setHoldFlash(next === "hold")}
          />
        ) : null}
      </V1Fine>
    </V1Part>
  );
}

/** Как отнимается HP: поведение цифр — названные исходы, глаза нет (это не показ части). */
function LossPart({ config, patchEffects, onShowNumbers }) {
  const { effects, layout } = config;
  const numbersOnMap =
    layout.widgets.healthNumber.visible || layout.widgets.armorNumber.visible;
  return (
    <V1Part
      title={tr("Как отнимается HP")}
      hint={
        effects.lossDisplay === "combined"
          ? tr(
              "Одна цифра на месте цифр HP: в вас стреляют — она считает броню до нуля, потом HP. Броня у игры всегда уходит первой.",
            )
          : tr(
              "Броня у игры уходит первой: сперва тает её цифра, потом цифра HP.",
            )
      }
    >
      <Choice
        label={tr("Как меняются")}
        value={effects.lossMode}
        options={choices(LOSS_MODES)}
        onChange={(lossMode) =>
          patchEffects(
            { lossMode },
            lossMode === "countdown"
              ? tr("Цифры считают вниз")
              : tr("Цифры меняются сразу"),
          )
        }
      />
      {effects.lossMode === "countdown" ? (
        <Choice
          label={tr("Скорость счёта")}
          value={effects.lossSpeed}
          options={choices(LOSS_SPEEDS)}
          onChange={(lossSpeed) =>
            patchEffects({ lossSpeed }, tr("Изменена скорость счёта"))
          }
        />
      ) : null}
      <Choice
        label={tr("Сколько цифр")}
        value={effects.lossDisplay}
        options={choices(LOSS_DISPLAYS)}
        onChange={(lossDisplay) =>
          patchEffects(
            { lossDisplay },
            lossDisplay === "combined"
              ? tr("Одна цифра: сначала броня, потом HP")
              : tr("У каждой полосы своя цифра"),
          )
        }
      />
      {numbersOnMap ? null : (
        <div className="mmc-loss-numbers">
          <Hint>{tr("Цифр на карте сейчас нет — считать нечему.")}</Hint>
          <Button
            variant="secondary"
            size="sm"
            icon={<TextT />}
            onClick={onShowNumbers}
          >
            {tr("Показать цифры")}
          </Button>
        </div>
      )}
    </V1Part>
  );
}

/** Одна вылетающая цифра (урон по HP, по броне, лечение): показ — глаз, цвет — под заголовком. */
function FloatPart({ title, shown, onShown, colour, colourName, onColour }) {
  return (
    <V1Part title={title} visible={shown} onVisibleChange={onShown}>
      <ColorField
        {...colourProps(colourName)}
        value={colour}
        onChange={onColour}
      />
    </V1Part>
  );
}

/** Вылетающие цифры урона и лечения: показ — глаз у части, вид вылета — названные исходы, у каждой цифры — свой глаз и цвет. */
function NumbersPart({ config, patchEffects }) {
  const { effects } = config;
  const set = (field, label) => (value) =>
    patchEffects({ [field]: value }, label);
  return (
    <V1Part
      title={tr("Вылетающие цифры")}
      visible={Boolean(effects.damageNumbers)}
      onVisibleChange={(damageNumbers) =>
        patchEffects(
          { damageNumbers },
          damageNumbers
            ? tr("Включены вылетающие цифры урона")
            : tr("Выключены вылетающие цифры урона"),
        )
      }
      hint={tr(
        "Цифра вылетает из своей полосы и гаснет: столько, сколько полосы ушло или пришло; три удара подряд — три цифры.",
      )}
    >
      <Choice
        label={tr("Как вылетают")}
        value={effects.floatStyle}
        options={choices(FLOAT_STYLES)}
        onChange={set("floatStyle", tr("Изменён вылет цифр"))}
      />
      <FloatPart
        title={tr("Урон по HP")}
        shown={Boolean(effects.floatingHealthDamage)}
        onShown={set("floatingHealthDamage", tr("Изменены цифры урона по HP"))}
        colour={effects.damageNumberColor}
        colourName={tr("Цвет урона по HP")}
        onColour={set("damageNumberColor", tr("Изменён цвет цифр урона по HP"))}
      />
      <FloatPart
        title={tr("Урон по броне")}
        shown={Boolean(effects.floatingArmorDamage)}
        onShown={set(
          "floatingArmorDamage",
          tr("Изменены цифры урона по броне"),
        )}
        colour={effects.armorDamageNumberColor}
        colourName={tr("Цвет урона по броне")}
        onColour={set(
          "armorDamageNumberColor",
          tr("Изменён цвет цифр урона по броне"),
        )}
      />
      <FloatPart
        title={tr("Лечение")}
        shown={Boolean(effects.floatingHeal)}
        onShown={set("floatingHeal", tr("Изменены цифры лечения"))}
        colour={effects.healNumberColor}
        colourName={tr("Цвет лечения")}
        onColour={set("healNumberColor", tr("Изменён цвет цифр лечения"))}
      />
      <V1Fine count={2}>
        <Range
          label={tr("Размер цифр")}
          value={effects.damageNumberSize}
          min={MINIMAP_DAMAGE_NUMBER_LIMITS.size[0]}
          max={MINIMAP_DAMAGE_NUMBER_LIMITS.size[1]}
          unit=" px"
          onChange={set(
            "damageNumberSize",
            tr("Изменён размер вылетающих цифр"),
          )}
        />
        <Range
          label={tr("Длительность полёта")}
          value={effects.damageNumberDurationMs}
          min={MINIMAP_DAMAGE_NUMBER_LIMITS.durationMs[0]}
          max={MINIMAP_DAMAGE_NUMBER_LIMITS.durationMs[1]}
          step={50}
          unit={tr(" мс")}
          onChange={set(
            "damageNumberDurationMs",
            tr("Изменена длительность вылетающих цифр"),
          )}
        />
      </V1Fine>
    </V1Part>
  );
}

/** Тело строки «Урон»: проба урона, вспышка, как отнимается HP, вылетающие цифры. */
export function DamageBody({ config, ctx, onShowNumbers }) {
  useTr();
  const { patchEffects } = ctx;
  return (
    <>
      <Hint>
        {tr("Запустите пробу: карта покажет урон по броне, потом по HP")}
      </Hint>
      {ctx.damageControls}
      <FlashPart config={config} patchEffects={patchEffects} ctx={ctx} />
      <LossPart
        config={config}
        patchEffects={patchEffects}
        onShowNumbers={onShowNumbers}
      />
      <NumbersPart config={config} patchEffects={patchEffects} />
    </>
  );
}
