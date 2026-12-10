/*
 * Панель раздела «Проблесковые маячки»: цвета, свет, ореол, темп и на каких
 * машинах. Каждый ползунок — поле записи `SirenSettings` игры (договор
 * `@modovik/ptfx-studio/vehicle-sirens.js`); 100 % — значения игры.
 */

import {
  VEHICLE_SIREN_COLOUR_MODES,
  VEHICLE_SIREN_FAMILIES,
  VEHICLE_SIREN_GROUPS,
  VEHICLE_SIREN_LIMITS,
  normalizeVehicleSirens,
  vehicleSirensAreStock,
} from "@modovik/ptfx-studio/vehicle-sirens.js";
import ActionRows from "../../../../components/ui/ActionRows.jsx";
import ColorField from "../../../../components/ui/ColorField.jsx";
import Slider from "../../../../components/ui/Slider.jsx";
import SwitchLine from "../../../../components/ui/SwitchLine.jsx";
import { useTr } from "../../../../locales/ui.js";
import ChoiceRows from "../../choice-rows.jsx";
import { Section } from "../inspector-parts.jsx";

/* Образцы цвета маячка: цвета игры и частые просьбы. */
export const SIREN_SWATCHES = Object.freeze([
  "#ff0300",
  "#000aff",
  "#ffffff",
  "#ff4800",
  "#ffb000",
  "#00e640",
  "#00d4ff",
  "#ff1fb4",
  "#7a1bff",
]);

const PREFIX = "Маячки";

function PercentSlider({ field, sirens, onChange }) {
  const tr = useTr();
  const limits = VEHICLE_SIREN_LIMITS[field];
  return (
    <Slider
      editable
      label={tr(limits.label)}
      value={sirens[field]}
      min={limits.min}
      max={limits.max}
      step={limits.step}
      unit={"\u00a0%"}
      onChange={(value) =>
        onChange({ [field]: value }, `${PREFIX}: ${limits.label.toLowerCase()}`)
      }
    />
  );
}

function ColourRows({ sirens, onChange }) {
  const tr = useTr();
  return VEHICLE_SIREN_FAMILIES.map((family) => {
    const own = sirens[family.id];
    return (
      <div className="vehicle-sirens-family" key={family.id}>
        <SwitchLine
          label={tr(family.label)}
          hint={own ? null : tr("как в игре")}
          checked={Boolean(own)}
          onChange={(on) =>
            onChange(
              { [family.id]: on ? family.sample : "" },
              `${PREFIX}: ${family.label.toLowerCase()}`,
            )
          }
        />
        {own && (
          /* Видимого имени нет — его уже говорит переключатель выше; для палитры и чтеца поле называется семейством. */
          <ColorField
            label=""
            ariaLabel={tr(family.label)}
            value={own}
            swatches={SIREN_SWATCHES}
            editable
            onChange={(colour) =>
              onChange({ [family.id]: colour }, `${PREFIX}: цвет`)
            }
          />
        )}
      </div>
    );
  });
}

export default function VehicleSirensFields({ project, onChange, onStock }) {
  const tr = useTr();
  const sirens = normalizeVehicleSirens(project.sirens);
  const stock = vehicleSirensAreStock(sirens);
  const ownColours = sirens.colourMode === "own";
  return (
    <>
      <Section
        title={tr("Цвет маячков")}
        label={tr("Цвет проблесковых маячков")}
        help={[
          "Свой цвет получают свет на дорогу, стены и кузов и ореол вокруг огней.",
          "Стёкла маячка игра берёт из текстур самой машины — они остаются как в игре.",
        ]}
      >
        <ChoiceRows
          label={tr("Цвет проблесковых маячков")}
          value={sirens.colourMode}
          onChange={(colourMode) =>
            onChange({ colourMode }, `${PREFIX}: режим цвета`)
          }
          options={VEHICLE_SIREN_COLOUR_MODES.map((item) => ({
            value: item.id,
            label: tr(item.label),
          }))}
        />
        {ownColours && <ColourRows sirens={sirens} onChange={onChange} />}
      </Section>
      <Section
        title={tr("Свет")}
        label={tr("Сила и дальность света маячков")}
        help={[
          "100 % — как в игре.",
          "Сила — насколько ярко огонь освещает дорогу, стены и кузов; дальность — на сколько метров достаёт свет.",
        ]}
      >
        <PercentSlider field="power" sirens={sirens} onChange={onChange} />
        <PercentSlider field="range" sirens={sirens} onChange={onChange} />
      </Section>
      <Section
        title={tr("Ореол огней")}
        label={tr("Свечение вокруг огней")}
        help={[
          "Свечение вокруг каждой лампы, которое видно издалека и ночью.",
          "100 % — как в игре.",
          "У праздничного автобуса и части полицейских машин новых дополнений игра ореола не рисует — на них эти два ползунка ничего не меняют, а свет и дальность работают.",
        ]}
      >
        <PercentSlider field="glow" sirens={sirens} onChange={onChange} />
        <PercentSlider field="glowSize" sirens={sirens} onChange={onChange} />
      </Section>
      <Section
        title={tr("Мигание")}
        label={tr("Темп вспышек маячков")}
        help={[
          "Рисунок вспышек остаётся как в игре, меняется только его темп.",
        ]}
      >
        <PercentSlider field="speed" sirens={sirens} onChange={onChange} />
      </Section>
      <Section
        title={tr("На каких машинах")}
        label={tr("На каких машинах меняются маячки")}
        help={[
          ...VEHICLE_SIREN_GROUPS.map(
            (group) => `${tr(group.label)}: ${tr(group.note)}.`,
          ),
          "FBI, шериф, рейнджеры и SWAT-фургон берут ту же настройку, что и полиция, — так сделано в самой игре.",
          "Военных машин с сиренами в GTA V нет.",
          "Машины, которые сервер привозит своими пакетами, берут свои настройки маячков.",
        ]}
      >
        {VEHICLE_SIREN_GROUPS.map((group) => (
          <SwitchLine
            key={group.id}
            label={tr(group.label)}
            checked={sirens[group.id]}
            onChange={(on) =>
              onChange(
                { [group.id]: on },
                `${PREFIX}: ${group.label.toLowerCase()}`,
              )
            }
          />
        ))}
      </Section>
      <ActionRows
        label={tr("Проблесковые маячки")}
        actions={[
          !stock && {
            id: "stock",
            label: tr("Вернуть как в игре"),
            title: tr(
              "Маячки игры: свои цвета выключены, во всех ползунках 100 %",
            ),
            onClick: onStock,
          },
        ]}
      />
    </>
  );
}
