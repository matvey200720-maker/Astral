/*
 * Разделы выхлопа панели «Настройки автомобиля»: «Огонь выхлопа» (цвет,
 * пламя, свет на кузов и дорогу, искры и дым после вспышки, где горит) и
 * «Дым из трубы». Все числа и подписи — из договора
 * (`@modovik/ptfx-studio/wheel-smoke.js`): каждая ручка меняет клон правила
 * ядра игры или имя в классах машин.
 */

import {
  WHEEL_SMOKE_EXHAUST_GROUPS,
  WHEEL_SMOKE_FLAME_MODES,
  WHEEL_SMOKE_FLAME_SMOKE_MODES,
  WHEEL_SMOKE_TAIL_COLOUR_MODES,
  normalizeWheelSmokeProject,
  wheelSmokeExhaustIsDefault,
  wheelSmokeExhaustIsIdle,
  wheelSmokeExhaustLive,
  wheelSmokeTailIsStock,
} from "@modovik/ptfx-studio/wheel-smoke.js";
import ActionRows from "../../../../components/ui/ActionRows.jsx";
import ColorField from "../../../../components/ui/ColorField.jsx";
import SwitchLine from "../../../../components/ui/SwitchLine.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import ChoiceRows from "../../choice-rows.jsx";
import {
  RAINBOW_MARKS,
  Section,
  SliderField,
  WHEEL_SMOKE_SWATCHES,
  choices,
} from "../inspector-parts.jsx";

const GAME_FLAME = "#ff8a2a";
const FIRE = "Огонь выхлопа";
const TAIL = "Дым из трубы";

/* Образцы цвета пламени: горячее ядро у трубы и оранжевый кончик — впереди остальных. */
const FLAME_SWATCHES = Object.freeze([
  "#fff0b0",
  "#ff5a0a",
  "#ff2a3c",
  "#ffd34d",
  "#3dff5a",
  "#2fd4ff",
  "#1e5bff",
  "#ff4fd8",
  "#9b5cff",
  "#ffffff",
]);

/** Метки цвета плитки шаблона огня: по ним шаблон узнают, не открывая. */
export function exhaustMarks(input) {
  const project = normalizeWheelSmokeProject(input);
  if (!project.exhaustFlame) return [];
  if (project.exhaustColourMode === "rainbow")
    return RAINBOW_MARKS.map((colour, index) => ({
      key: `r${index}`,
      colour,
      label: tr("Радуга"),
    }));
  if (
    project.exhaustColourMode === "two" ||
    project.exhaustColourMode === "gradient"
  )
    return [
      {
        key: "a",
        colour: project.exhaustColour,
        label: tr(
          project.exhaustColourMode === "two" ? "Первый цвет" : "У трубы",
        ),
      },
      {
        key: "b",
        colour: project.exhaustColour2,
        label: tr(
          project.exhaustColourMode === "two" ? "Второй цвет" : "На конце",
        ),
      },
    ];
  if (project.exhaustColourMode === "one")
    return [{ key: "a", colour: project.exhaustColour, label: tr("Цвет") }];
  return [{ key: "a", colour: GAME_FLAME, label: tr("Цвет игры") }];
}

/* Что значит каждый режим цвета у огня — в «?» раздела: «как в игре» — синее у трубы и оранжевое на конце. */
const FLAME_MODE_NOTES = Object.freeze({
  game: "цвет игры: синеватое у трубы, оранжевое на конце",
  one: "один цвет",
  two: "каждой вспышке — случайный оттенок между двумя",
  rainbow: "цвет бежит по кругу за жизнь вспышки",
  gradient: "у трубы один цвет, на конце языка — другой",
});

const modeNotes = (modes, notes) =>
  modes.map((item) => `${tr(item.label)}: ${tr(notes[item.id])}.`);

const FIRE_SWITCH = Object.freeze({
  id: "exhaustFlame",
  label: "Пламя из трубы",
  note: "выключено — огня нет вовсе: остаются дымок и марево",
});
const POP_SWITCH = Object.freeze({
  id: "exhaustPopFlame",
  label: "Хлопки с пламенем",
  note: "к искрам и дымку хлопков добавить пламя заднего огня",
});

function FlameColours({ project, onChange }) {
  const tr = useTr();
  const mode = project.exhaustColourMode;
  const gradient = mode === "gradient";
  const two = mode === "two";
  return (
    <Section
      title={
        two || gradient
          ? tr("Цвета")
          : mode === "rainbow"
            ? tr("Начало радуги")
            : ""
      }
      label={mode === "one" ? tr("Свой цвет") : ""}
    >
      <ColorField
        label={two ? tr("Первый") : gradient ? tr("У трубы") : tr("Цвет")}
        value={project.exhaustColour}
        swatches={gradient ? FLAME_SWATCHES : WHEEL_SMOKE_SWATCHES}
        editable
        onChange={(exhaustColour) =>
          onChange({ exhaustColour }, "Огонь выхлопа: цвет")
        }
      />
      {(two || gradient) && (
        <ColorField
          label={two ? tr("Второй") : tr("На конце")}
          value={project.exhaustColour2}
          swatches={gradient ? FLAME_SWATCHES : WHEEL_SMOKE_SWATCHES}
          editable
          onChange={(exhaustColour2) =>
            onChange({ exhaustColour2 }, "Огонь выхлопа: второй цвет")
          }
        />
      )}
    </Section>
  );
}

function SmokeAfter({ project, onChange, live }) {
  const tr = useTr();
  const own = project.exhaustSmoke === "own";
  return (
    <>
      <Section
        title={tr("Искры и дым")}
        label={tr("Искры из трубы и дым после вспышки")}
        help={[
          "Искры — вылетают вместе с задним огнём; у огня игры искр нет.",
          "Дым после вспышки идёт и после хлопков. «Как в игре» — на месте его не видно, он тянется за едущей машиной.",
        ]}
      >
        <SliderField
          field="exhaustSparks"
          project={project}
          onChange={onChange}
          prefix={FIRE}
          disabled={!live.sparks}
        />
        <ChoiceRows
          label={tr("Дым после вспышки")}
          value={project.exhaustSmoke}
          onChange={(exhaustSmoke) =>
            onChange({ exhaustSmoke }, "Огонь выхлопа: дым после вспышки")
          }
          options={choices(WHEEL_SMOKE_FLAME_SMOKE_MODES)}
        />
      </Section>
      {own && (
        <Section
          title={tr("Свой дым")}
          label={tr("Цвет и густота дыма после вспышки")}
        >
          <ColorField
            label={tr("Цвет дыма")}
            value={project.exhaustSmokeColour}
            swatches={WHEEL_SMOKE_SWATCHES}
            editable
            onChange={(exhaustSmokeColour) =>
              onChange({ exhaustSmokeColour }, "Огонь выхлопа: цвет дыма")
            }
          />
          <SliderField
            field="exhaustSmokeAmount"
            project={project}
            onChange={onChange}
            prefix={FIRE}
            disabled={!live.fire}
          />
        </Section>
      )}
    </>
  );
}

/** Раздел «Огонь выхлопа». */
export function ExhaustFields({ project, onChange, onExhaustStock }) {
  const tr = useTr();
  /* «Вернуть как в игре» — пока поля не на умолчаниях, даже если огонь выключен выключателями. */
  const stock = wheelSmokeExhaustIsDefault(project);
  const idle = wheelSmokeExhaustIsIdle(project);
  const live = wheelSmokeExhaustLive(project);
  const mode = project.exhaustColourMode;
  return (
    <>
      {idle && (
        <p className="fx-hint" role="status">
          {tr(
            "«Задний огонь» и «Хлопки» выключены — у труб горит огонь игры, настройки огня ничего не меняют.",
          )}
        </p>
      )}
      {!idle && !live.flame && (
        <p className="fx-hint" role="status">
          {tr(
            "«Длина языка», «Сила света» и «Дальность света» работают только с «Хлопками с пламенем», «Искры» — только с «Задним огнём».",
          )}
        </p>
      )}
      {!idle && live.flame && !live.sparks && (
        <p className="fx-hint" role="status">
          {tr("«Искры» вылетают только с «Задним огнём».")}
        </p>
      )}
      {project.exhaustFlame && (
        <>
          <Section
            title={tr("Цвет огня")}
            label={tr("Как красить огонь выхлопа")}
            help={[
              "Красятся пламя, свечение и свет от него; дымок — своими ручками.",
              ...modeNotes(WHEEL_SMOKE_FLAME_MODES, FLAME_MODE_NOTES),
            ]}
          >
            <ChoiceRows
              label={tr("Как красить огонь")}
              value={mode}
              onChange={(exhaustColourMode) =>
                onChange(
                  /* «У трубы и на конце» без своих цветов — жёлто-белое и оранжевое, а не синий с фиолетовым по умолчанию. */
                  exhaustColourMode === "gradient" &&
                    project.exhaustColour === "#2f7bff" &&
                    project.exhaustColour2 === "#9b5cff"
                    ? {
                        exhaustColourMode,
                        exhaustColour: "#fff0b0",
                        exhaustColour2: "#ff5a0a",
                      }
                    : { exhaustColourMode },
                  "Огонь выхлопа: режим цвета",
                )
              }
              options={choices(WHEEL_SMOKE_FLAME_MODES)}
            />
          </Section>
          {mode !== "game" && (
            <FlameColours project={project} onChange={onChange} />
          )}
          <Section
            title={tr("Пламя")}
            label={tr(
              "Яркость, свечение, размер, длина языка, сколько горит, густота",
            )}
            help={[
              "У всех ползунков 100 % — как в игре.",
              "Свечение пламени — как сильно светится сам язык и ореол вокруг него.",
              "Длина языка — как далеко пламя бьёт из трубы, «Сколько горит» — сколько живёт каждый его клочок.",
              "У малых легковых машин игры у пламени нет поля скорости: там «Длина языка» растягивает только ореол вокруг него, сам язык остаётся прежним.",
            ]}
          >
            <SliderField
              field="exhaustOpacity"
              project={project}
              onChange={onChange}
              prefix={FIRE}
              disabled={!live.fire}
            />
            <SliderField
              field="exhaustEmissive"
              project={project}
              onChange={onChange}
              prefix={FIRE}
              disabled={!live.fire}
            />
            <SliderField
              field="exhaustSize"
              project={project}
              onChange={onChange}
              prefix={FIRE}
              disabled={!live.fire}
            />
            <SliderField
              field="exhaustReach"
              project={project}
              onChange={onChange}
              prefix={FIRE}
              disabled={!live.flame}
            />
            <SliderField
              field="exhaustLength"
              project={project}
              onChange={onChange}
              prefix={FIRE}
              disabled={!live.fire}
            />
            <SliderField
              field="exhaustDensity"
              project={project}
              onChange={onChange}
              prefix={FIRE}
              disabled={!live.fire}
            />
          </Section>
          <Section
            title={tr("Свет на кузов и дорогу")}
            label={tr("Свет вспышки на кузове и дороге")}
            help={[
              "Отсвет от вспышки на бампере и дороге: сила и как далеко он достаёт. 0 % силы — пламя без отсвета.",
            ]}
          >
            <SliderField
              field="exhaustLight"
              project={project}
              onChange={onChange}
              prefix={FIRE}
              disabled={!live.flame}
            />
            <SliderField
              field="exhaustLightRange"
              project={project}
              onChange={onChange}
              prefix={FIRE}
              disabled={!live.flame}
            />
          </Section>
        </>
      )}
      <SmokeAfter project={project} onChange={onChange} live={live} />
      <Section
        title={tr("Где горит")}
        label={tr("Какой огонь выхлопа заменяет огонь игры")}
        help={[
          ...WHEEL_SMOKE_EXHAUST_GROUPS.map(
            (group) => `${tr(group.label)}: ${tr(group.note)}.`,
          ),
          `${tr(FIRE_SWITCH.label)}: ${tr(FIRE_SWITCH.note)}.`,
          `${tr(POP_SWITCH.label)}: ${tr(POP_SWITCH.note)}.`,
          "Огонь меняется у машин, у которых он в игре есть: у большинства легковых и мотоциклов; у грузовиков, лодок и самолётов заднего огня нет.",
          "Когда вспыхивать огню и хлопать, решает сама игра: частоты хлопков в её файлах нет.",
        ]}
      >
        {WHEEL_SMOKE_EXHAUST_GROUPS.map((group) => (
          <SwitchLine
            key={group.id}
            label={tr(group.label)}
            checked={project[group.field]}
            onChange={(value) =>
              onChange(
                { [group.field]: value },
                `Огонь выхлопа: ${group.label.toLowerCase()}`,
              )
            }
          />
        ))}
        <SwitchLine
          label={tr(FIRE_SWITCH.label)}
          checked={project.exhaustFlame}
          onChange={(exhaustFlame) =>
            onChange(
              { exhaustFlame },
              exhaustFlame ? "Огонь выхлопа: пламя" : "Огонь выхлопа: без огня",
            )
          }
        />
        {/* Без пламени или без «Хлопков» добавить пламя некуда: выключатель погашен. */}
        <SwitchLine
          label={tr(POP_SWITCH.label)}
          checked={
            project.exhaustFlame &&
            project.exhaustMisfire &&
            project.exhaustPopFlame
          }
          disabled={!project.exhaustFlame || !project.exhaustMisfire}
          onChange={(exhaustPopFlame) =>
            onChange({ exhaustPopFlame }, "Огонь выхлопа: хлопки с пламенем")
          }
        />
      </Section>
      <ActionRows
        label={tr("Огонь выхлопа")}
        actions={[
          !stock && {
            id: "stock",
            label: tr("Вернуть как в игре"),
            title: tr(
              "Огонь игры: свой цвет, все ползунки 100 %, без своих искр и дыма",
            ),
            onClick: onExhaustStock,
          },
        ]}
      />
    </>
  );
}

/** Раздел «Дым из трубы» — обычный дым двигателя. */
export function TailFields({ project, onChange, onTailStock }) {
  const tr = useTr();
  const stock = wheelSmokeTailIsStock(project);
  return (
    <>
      <Section
        title={tr("Дым из трубы")}
        label={tr("Обычный дым из выхлопной трубы")}
        help={[
          "Дым двигателя у легковых машин, мотоциклов и грузовиков. Лодки, самолёты и вертолёты остаются как в игре.",
        ]}
      >
        <SwitchLine
          label={tr("Без дыма из трубы")}
          checked={project.tailOff}
          onChange={(tailOff) =>
            onChange(
              { tailOff },
              tailOff ? "Дым из трубы: без дыма" : "Дым из трубы: с дымом",
            )
          }
        />
        {!project.tailOff && (
          <ChoiceRows
            label={tr("Цвет дыма из трубы")}
            value={project.tailColourMode}
            onChange={(tailColourMode) =>
              onChange({ tailColourMode }, "Дым из трубы: режим цвета")
            }
            options={choices(WHEEL_SMOKE_TAIL_COLOUR_MODES)}
          />
        )}
      </Section>
      {!project.tailOff && project.tailColourMode === "one" && (
        <Section title="" label={tr("Свой цвет")}>
          <ColorField
            label={tr("Цвет")}
            value={project.tailColour}
            swatches={WHEEL_SMOKE_SWATCHES}
            editable
            onChange={(tailColour) =>
              onChange({ tailColour }, "Дым из трубы: цвет")
            }
          />
        </Section>
      )}
      {!project.tailOff && (
        <Section
          title={tr("Форма")}
          label={tr("Заметность, густота, размер")}
          help={["У всех ползунков 100 % — как в игре."]}
        >
          <SliderField
            field="tailOpacity"
            project={project}
            onChange={onChange}
            prefix={TAIL}
          />
          <SliderField
            field="tailDensity"
            project={project}
            onChange={onChange}
            prefix={TAIL}
          />
          <SliderField
            field="tailSize"
            project={project}
            onChange={onChange}
            prefix={TAIL}
          />
        </Section>
      )}
      <ActionRows
        label={tr("Дым из трубы")}
        actions={[
          !stock && {
            id: "stock",
            label: tr("Вернуть как в игре"),
            title: tr("Дым игры из трубы: сизый, все ползунки 100 %"),
            onClick: onTailStock,
          },
        ]}
      />
    </>
  );
}
