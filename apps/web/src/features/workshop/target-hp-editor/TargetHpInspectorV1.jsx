/*
 * Панель «Полоски HP» в виде V1 (слово владельца 10.12.2026: «на месте строки», только альфа). Три вкладки рейки — «Вид», «HP и броня»,
 * «Размер и цифры» — и в каждой список слоёв: строка раскрывается вниз на месте (галерея с картинками, цвет, «Тонкая настройка»), справа у
 * строки глаз (скрыть · показать) и «⋯» (цвет · вернуть как было). Выключателей нет: броню прячет глаз в строке, тень цифр — «Да / Нет».
 *
 * Поля и пределы — те же, что у прежней панели (`TargetHpInspector.jsx`, она остаётся для выключенного вида); новых полей проекта нет:
 * в игру уезжает то же, что и раньше. Правка — одним `onChange(values, label)`.
 */

import { useState } from "react";
import {
  TARGET_HP_DIGITS_MIN_THICKNESS,
  TARGET_HP_FONTS,
  TARGET_HP_LAYOUTS,
  TARGET_HP_LIMITS,
  TARGET_HP_UNIT,
  TARGET_HP_VIEWS,
  TARGET_HP_VISIBILITY,
  targetHealthHasBar,
  targetHealthHasDigits,
  targetHealthHasLayout,
  targetHealthIsStock,
} from "@modovik/reticle-contract";
import {
  ArrowCounterClockwise,
  Eye,
  Heartbeat,
  Shield,
  SquaresFour,
  TextT,
  ArrowsOut,
} from "../../../components/ui/icons.jsx";
import Button from "../../../components/ui/Button.jsx";
import ChoiceRadioGroup from "../../../components/ui/ChoiceRadioGroup.jsx";
import ColorField from "../../../components/ui/ColorField.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Fine,
  V1Gallery,
  V1Group,
  V1Layers,
  V1Part,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import GameFontsLink from "../emblem/GameFontsLink.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import { TARGET_HP_SWATCHES } from "./TargetHpInspector.jsx";
import { TargetHealthMini } from "./target-hp-mini.jsx";
import {
  TARGET_HP_V1_BACK_HIDE,
  TARGET_HP_V1_BACK_SHOW,
  targetHpV1BackHidden,
  targetHpV1Changed,
  targetHpV1ChangedCount,
  targetHpV1OneColour,
  targetHpV1ResetPatch,
} from "./target-hp-layers.js";

/* Что значат числа у выбранного вида (те же слова, что у прежней панели). */
function viewHint(view) {
  if (view === "total")
    return tr(
      "Одно число — HP и броня вместе: полное HP и полная броня — 200, без брони — до 100. HP и броня — доли полос игры, по 0…100 каждая.",
    );
  if (view === "bar")
    return tr(
      "Белая полоса HP и броня #2F5C73 рядом — ровно как рисует игра. Цвета, толщина и цифры правятся дальше.",
    );
  return tr(
    "Цифры — доля полосы от 0 до 100, как её показывает игра, а не единицы здоровья: других чисел у метки нет.",
  );
}

function layoutOptions(view) {
  const bar = targetHealthHasBar(view);
  return TARGET_HP_LAYOUTS.map((item) => ({
    value: item.id,
    label: tr(
      bar ? item.label : item.id === "row" ? "В строку" : "Друг под другом",
    ),
    title: tr(
      bar
        ? item.note
        : item.id === "row"
          ? "HP и броня одной строкой"
          : "HP сверху, броня строкой ниже",
    ),
  }));
}

function layoutHint(config) {
  if (!config.armour)
    return tr("Броня убрана (инструмент «Броня») — полоска всегда одним HP.");
  if (targetHealthHasBar(config.view))
    return config.layout === "stack"
      ? tr(
          "Две полосы во всю ширину: HP сверху, броня под ней. Без брони — одна полоса HP.",
        )
      : tr(
          "Как в игре: HP слева, броня справа в одной полосе; без брони — короткая полоса HP.",
        );
  return config.layout === "stack"
    ? tr("HP сверху, броня строкой ниже.")
    : tr("HP и броня одной строкой: 100  100.");
}

function Hint({ children }) {
  return <p className="ui-v1-field-note">{children}</p>;
}

function SizeSlider({ field, config, onChange, label, note }) {
  const limits = TARGET_HP_LIMITS[field];
  return (
    <V1Field
      label={tr(limits.label)}
      value={`${config[field]}${limits.unit || ""}`}
      note={note}
    >
      <Slider
        editable
        label={tr(limits.label)}
        value={config[field]}
        min={limits.min}
        max={limits.max}
        step={limits.step}
        unit={limits.unit}
        onChange={(value) => onChange({ [field]: value }, label)}
      />
    </V1Field>
  );
}

/* ------------------------------ Вид ------------------------------ */

function ViewSection({ config, onChange, onStock }) {
  useTr();
  const [open, setOpen] = useState("view");
  const stock = targetHealthIsStock(config);
  const hasLayout = targetHealthHasLayout(config.view);
  const view =
    TARGET_HP_VIEWS.find((item) => item.id === config.view) ||
    TARGET_HP_VIEWS[0];
  const reset = (id, label) => () => onChange(targetHpV1ResetPatch(id), label);
  const visibility =
    TARGET_HP_VISIBILITY.find((item) => item.id === config.visibility) ||
    TARGET_HP_VISIBILITY[0];
  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      footer={
        <V1ResetBar
          changed={targetHpV1ChangedCount(config, "view")}
          onResetAll={onStock}
          idleText={tr("Как в игре")}
        />
      }
    >
      <V1AllAtOnce summary={tr("Один вид на HP и броню")}>
        <V1Field label={tr("Вид полоски")}>
          <SegmentedControl
            label={tr("Вид полоски")}
            size="sm"
            value={config.view}
            onChange={(next) => onChange({ view: next }, "Полоска HP: вид")}
            options={TARGET_HP_VIEWS.map((item) => ({
              value: item.id,
              label: tr(item.label),
              title: tr(item.note),
            }))}
          />
        </V1Field>
        <Button
          size="sm"
          variant="secondary"
          icon={<ArrowCounterClockwise />}
          disabled={stock}
          title={tr(
            "Штатная полоска игры: белое HP, броня рядом, чёрная рамка, при наведении",
          )}
          onClick={onStock}
        >
          {stock ? tr("Уже как в игре") : tr("Вернуть как в игре")}
        </Button>
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Вид")}>
        <V1Row
          id="view"
          title={tr("Вид")}
          meta={tr(view.label)}
          thumb={<TargetHealthMini view={config.view} />}
          changed={targetHpV1Changed(config, "view")}
          menu={{ onReset: reset("view", "Полоска HP: вид как в игре") }}
        >
          <V1Gallery
            label={tr("Вид полоски")}
            note={tr("4 вида")}
            items={TARGET_HP_VIEWS.map((item) => ({
              id: item.id,
              label: tr(item.label),
              title: tr(item.note),
              image: <TargetHealthMini view={item.id} />,
            }))}
            value={config.view}
            onChange={(next) => onChange({ view: next }, "Полоска HP: вид")}
          />
          <Hint>{viewHint(config.view)}</Hint>
          <V1Fine count={2}>
            <V1Field label={tr("Где работает")}>
              <Hint>
                {tr(
                  "Меняется метка игрока самой GTA — на серверах, которые ставят метки игры. На Majestic RP и GTA 5 RP ник и полоску над игроком рисует сам сервер — файлом игры их не поменять.",
                )}
              </Hint>
              <Hint>
                {tr(
                  "Проверить свой сервер: вид «Одна цифра» и «Всегда», «Применить» и в игру. Число над игроками — это метка игры, полоска поменяется; числа нет — рисует сервер.",
                )}
              </Hint>
            </V1Field>
            <V1Field label={tr("Вернуть как в игре")}>
              <Button
                size="sm"
                variant="secondary"
                icon={<ArrowCounterClockwise />}
                disabled={stock}
                onClick={onStock}
              >
                {stock ? tr("Уже как в игре") : tr("Вернуть как в игре")}
              </Button>
            </V1Field>
          </V1Fine>
        </V1Row>
        {hasLayout ? (
          <V1Row
            id="layout"
            title={tr(
              targetHealthHasBar(config.view)
                ? "Одна полоса или две"
                : "Строки",
            )}
            meta={tr(
              config.layout === "stack"
                ? targetHealthHasBar(config.view)
                  ? "Две полоски"
                  : "Друг под другом"
                : targetHealthHasBar(config.view)
                  ? "Одна полоса"
                  : "В строку",
            )}
            thumb={<SquaresFour aria-hidden="true" />}
            changed={targetHpV1Changed(config, "layout")}
            menu={{
              onReset: reset("layout", "Полоска HP: раскладка как в игре"),
            }}
          >
            <SegmentedControl
              label={tr("Раскладка HP и брони")}
              size="sm"
              value={config.layout}
              onChange={(layout) =>
                onChange({ layout }, "Полоска HP: раскладка")
              }
              options={layoutOptions(config.view)}
            />
            <Hint>{layoutHint(config)}</Hint>
          </V1Row>
        ) : (
          /* Есть подпись или нет — глаз в строке, без «Да / Нет» (слово владельца 10.12, альфа 154, п. 3). Других настроек
             у подписи нет — строка не раскрывается, пример числа — в «?». */
          <V1Row
            id="unit"
            title={tr("Подпись «HP»")}
            thumb={<TextT aria-hidden="true" />}
            changed={targetHpV1Changed(config, "unit")}
            visible={Boolean(config.unit)}
            onVisibleChange={(on) =>
              onChange(
                { unit: on },
                on ? "Полоска HP: с подписью HP" : "Полоска HP: без подписи",
              )
            }
            help={[
              config.unit
                ? tr("Над головой — «200{0}».").replace("{0}", TARGET_HP_UNIT)
                : tr("Над головой — одно число: «200»."),
              config.armour
                ? tr("Без брони у игрока — до 100.")
                : tr("Броня убрана в «Броне» — число только HP, до 100."),
            ]}
            menu={{ onReset: reset("unit", "Полоска HP: подпись как в игре") }}
          />
        )}
        <V1Row
          id="visibility"
          title={tr("Когда видна")}
          meta={tr(visibility.label)}
          thumb={<Eye aria-hidden="true" />}
          changed={targetHpV1Changed(config, "visibility")}
          menu={{
            onReset: reset(
              "visibility",
              "Полоска HP: когда видна — как в игре",
            ),
          }}
        >
          <SegmentedControl
            label={tr("Когда видна полоска")}
            size="sm"
            value={config.visibility}
            onChange={(next) =>
              onChange({ visibility: next }, "Полоска HP: когда видна")
            }
            options={TARGET_HP_VISIBILITY.map((item) => ({
              value: item.id,
              label: tr(item.label),
              title: tr(item.note),
            }))}
          />
          <Hint>
            {config.visibility === "always"
              ? tr(
                  "Над каждым игроком, у которого сервер поставил метку игры (имя над головой), даже когда сервер полоску прячет. Обновляет ли игра доли у спрятанной полоски, в игре ещё не проверено: если цифры замрут, верните «Как в игре».",
                )
              : tr(
                  "Как решает игра или сервер — например, когда наводишься на игрока.",
                )}
          </Hint>
        </V1Row>
      </V1Group>
    </V1Layers>
  );
}

/* ---------------------------- HP и броня ---------------------------- */

function ColoursSection({ config, onChange }) {
  useTr();
  const [open, setOpen] = useState("health");
  const total = config.view === "total";
  const armourHidden = !config.armour;
  const reset = (id, label) => () => onChange(targetHpV1ResetPatch(id), label);
  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      footer={
        <V1ResetBar
          changed={targetHpV1ChangedCount(config, "colours")}
          onResetAll={() =>
            onChange(
              {
                ...targetHpV1ResetPatch("health"),
                ...targetHpV1ResetPatch("armour"),
              },
              "Полоска HP: цвета как в игре",
            )
          }
          idleText={tr("Как в игре")}
        />
      }
    >
      <V1AllAtOnce summary={tr("Один цвет на HP и броню")}>
        <V1Field label={tr("Цвет HP и брони")}>
          <ColorField
            label={tr("Цвет")}
            ariaLabel={tr("Цвет HP и брони")}
            value={config.healthColor}
            swatches={TARGET_HP_SWATCHES}
            editable
            onChange={(colour) =>
              onChange(
                targetHpV1OneColour(colour),
                "Полоска HP: один цвет на HP и броню",
              )
            }
          />
        </V1Field>
        <Hint>
          {tr(
            "Обе части одним цветом; вернуть белую и #2F5C73 — «⋯» у каждой строки или «Вернуть всё».",
          )}
        </Hint>
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Что показывать")}>
        <V1Row
          id="health"
          title="HP"
          meta={config.healthColor.toUpperCase()}
          thumb={<Heartbeat aria-hidden="true" />}
          swatch={config.healthColor}
          changed={targetHpV1Changed(config, "health")}
          menu={{
            onColor: () => setOpen("health"),
            onReset: reset("health", "Полоска HP: цвет HP как в игре"),
          }}
        >
          <V1Field label={tr("Цвет")}>
            <ColorField
              label={tr("Цвет")}
              ariaLabel={tr("Цвет HP")}
              value={config.healthColor}
              swatches={TARGET_HP_SWATCHES}
              editable
              onChange={(healthColor) =>
                onChange({ healthColor }, "Полоска HP: цвет HP")
              }
            />
          </V1Field>
          <Hint>
            {tr(
              "Белая — как в игре: красит полосу HP игра, только если её попросит скрипт сервера. Пустая часть — тот же цвет, приглушённый.",
            )}
            {config.view === "digits"
              ? ` ${tr("В виде «Цифры» этим цветом пишется число HP.")}`
              : ""}
            {config.view === "total"
              ? ` ${tr("«Одна цифра» пишется этим цветом.")}`
              : ""}
          </Hint>
        </V1Row>
        <V1Row
          id="armour"
          title={tr("Броня")}
          meta={armourHidden ? tr("Скрыта") : config.armourColor.toUpperCase()}
          thumb={<Shield aria-hidden="true" />}
          swatch={armourHidden ? null : config.armourColor}
          state={armourHidden ? "hidden" : null}
          changed={targetHpV1Changed(config, "armour")}
          menu={{
            onColor: () => setOpen("armour"),
            onReset: reset("armour", "Полоска HP: броня как в игре"),
            stock: true,
            hidden: armourHidden,
            onHide: () => onChange({ armour: false }, "Полоска HP: без брони"),
            onShow: () => onChange({ armour: true }, "Полоска HP: броня видна"),
          }}
        >
          {config.armour && !total ? (
            <V1Field label={tr("Цвет")}>
              <ColorField
                label={tr("Цвет")}
                ariaLabel={tr("Цвет брони")}
                value={config.armourColor}
                swatches={TARGET_HP_SWATCHES}
                editable
                onChange={(armourColor) =>
                  onChange({ armourColor }, "Полоска HP: цвет брони")
                }
              />
            </V1Field>
          ) : null}
          <Hint>
            {!config.armour
              ? tr(
                  "Полоска — одно HP, даже когда у игрока есть броня. Вернуть броню — глаз в строке.",
                )
              : total
                ? tr(
                    "В «Одной цифре» броня прибавляется к HP: полное HP и полная броня — 200. Своего цвета у неё тут нет.",
                  )
                : tr(
                    "Броня видна, когда она у игрока есть: без брони игра показывает одно HP. #2F5C73 — цвет брони в файле игры. Одна полоса или две — в «Виде».",
                  )}
          </Hint>
        </V1Row>
      </V1Group>
    </V1Layers>
  );
}

/* -------------------------- Размер и цифры -------------------------- */

function SizeSection({ config, onChange, onStock }) {
  useTr();
  const [open, setOpen] = useState("size");
  const withBar = targetHealthHasBar(config.view);
  const withDigits = targetHealthHasDigits(config.view);
  const reset = (id, label) => () => onChange(targetHpV1ResetPatch(id), label);
  const backHidden = targetHpV1BackHidden(config);
  const font =
    TARGET_HP_FONTS.find((item) => item.id === config.font) ||
    TARGET_HP_FONTS[0];
  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      footer={
        <V1ResetBar
          changed={targetHpV1ChangedCount(config, "size")}
          onResetAll={onStock}
          idleText={tr("Как в игре")}
        />
      }
    >
      <V1AllAtOnce summary={tr("Один размер на всю метку")}>
        <SizeSlider
          field="size"
          config={config}
          onChange={onChange}
          label="Полоска HP: размер"
        />
        <Hint>
          {tr(
            "Размер меняет всю метку разом: полоски, цифры и фон. Толщина, место и цифры — ниже.",
          )}
        </Hint>
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Размер")}>
        <V1Row
          id="size"
          title={tr("Размер и место")}
          meta={`${config.size}% · ${config.thickness} · ${config.raise}`}
          thumb={<ArrowsOut aria-hidden="true" />}
          changed={targetHpV1Changed(config, "size")}
          menu={{
            onReset: reset("size", "Полоска HP: размер и место как в игре"),
          }}
        >
          <SizeSlider
            field="size"
            config={config}
            onChange={onChange}
            label="Полоска HP: размер"
          />
          {withBar ? (
            <SizeSlider
              field="thickness"
              config={config}
              onChange={onChange}
              label="Полоска HP: толщина"
              note={
                config.view === "bar-digits" &&
                config.thickness < TARGET_HP_DIGITS_MIN_THICKNESS
                  ? tr("С цифрами внутри полоска не тоньше {0} пт").replace(
                      "{0}",
                      String(TARGET_HP_DIGITS_MIN_THICKNESS),
                    )
                  : tr("3 — как в игре")
              }
            />
          ) : (
            <Hint>
              {tr(
                "Толщина — у видов с полосой: «Полоска» и «Цифры в полоске».",
              )}
            </Hint>
          )}
          <SizeSlider
            field="raise"
            config={config}
            onChange={onChange}
            label="Полоска HP: место над головой"
            note={tr("0 — место штатной полоски, под именем игрока")}
          />
          <V1Fine count={1}>
            <V1Field label={tr("Что такое точки")}>
              <Hint>
                {tr(
                  "Точки — точки метки: имя игрока — 18, штатная полоска — 5. На экране игра уменьшает метку с расстоянием.",
                )}
              </Hint>
            </V1Field>
          </V1Fine>
        </V1Row>
        {withBar ? (
          <V1Row
            id="back"
            title={tr("Фон")}
            meta={
              backHidden
                ? tr("Скрыт")
                : `${config.backColor.toUpperCase()} · ${config.backOpacity}%`
            }
            thumb={<TargetHealthMini view={config.view} config={config} />}
            swatch={backHidden ? null : config.backColor}
            state={backHidden ? "hidden" : null}
            changed={targetHpV1Changed(config, "back")}
            menu={{
              onColor: () => setOpen("back"),
              onReset: reset("back", "Полоска HP: фон как в игре"),
              stock: true,
              hidden: backHidden,
              onHide: () =>
                onChange(TARGET_HP_V1_BACK_HIDE, "Полоска HP: без фона"),
              onShow: () =>
                onChange(TARGET_HP_V1_BACK_SHOW, "Полоска HP: фон виден"),
            }}
          >
            <V1Field label={tr("Цвет")}>
              <ColorField
                label={tr("Цвет")}
                ariaLabel={tr("Цвет фона")}
                value={config.backColor}
                swatches={TARGET_HP_SWATCHES}
                editable
                onChange={(backColor) =>
                  onChange({ backColor }, "Полоска HP: цвет фона")
                }
              />
            </V1Field>
            <SizeSlider
              field="backOpacity"
              config={config}
              onChange={onChange}
              label="Полоска HP: плотность фона"
              note={tr("Чёрная рамка 100 % — как в игре")}
            />
          </V1Row>
        ) : null}
      </V1Group>
      <V1Group title={tr("Цифры")}>
        <V1Row
          id="digits"
          title={tr("Цифры")}
          meta={
            withDigits
              ? `${tr(font.label)}${config.shadow ? ` · ${tr("с тенью")}` : ""}`
              : tr("У этого вида цифр нет")
          }
          thumb={<TextT aria-hidden="true" />}
          state={withDigits ? null : "hidden"}
          changed={targetHpV1Changed(config, "digits")}
          menu={{ onReset: reset("digits", "Полоска HP: цифры как в игре") }}
        >
          {withDigits ? (
            <>
              <V1Field label={tr("Шрифт цифр")}>
                <ChoiceRadioGroup
                  label={tr("Шрифт цифр")}
                  value={config.font}
                  onChange={(next) =>
                    onChange({ font: next }, "Полоска HP: шрифт цифр")
                  }
                  options={TARGET_HP_FONTS.map((item) => ({
                    value: item.id,
                    title: tr(item.label),
                    description: tr(item.note),
                  }))}
                />
              </V1Field>
              {config.view === "bar-digits" ? (
                <V1Field label={tr("Цвет цифр")}>
                  <ColorField
                    label={tr("Цифры")}
                    value={config.textColor}
                    swatches={TARGET_HP_SWATCHES}
                    editable
                    onChange={(textColor) =>
                      onChange({ textColor }, "Полоска HP: цвет цифр")
                    }
                  />
                </V1Field>
              ) : (
                <Hint>
                  {config.view === "total"
                    ? tr("«Одна цифра» пишется цветом HP — он правится в «HP».")
                    : tr(
                        "Число HP — цветом HP, число брони — цветом брони: они правятся в «HP» и «Броне».",
                      )}
                </Hint>
              )}
              <V1Part
                title={tr("Тень цифр")}
                visible={Boolean(config.shadow)}
                onVisibleChange={(on) =>
                  onChange(
                    { shadow: on },
                    on ? "Полоска HP: тень цифр" : "Полоска HP: без тени цифр",
                  )
                }
                hint={tr(
                  "Та же строка на точку вправо-вниз, противоположной яркости: у светлых цифр — чёрная, у тёмных — белая. Так цифры читаются и на заливке, и на пустой части полосы.",
                )}
              />
              <V1Fine count={1}>
                <V1Field label={tr("Свой шрифт")}>
                  <Hint>
                    {tr(
                      "Шрифты игры; узким игра пишет имя игрока. Свой шрифт — разделом «Шрифты»: он встаёт на место шрифтов игры.",
                    )}
                  </Hint>
                  <GameFontsLink />
                </V1Field>
              </V1Fine>
            </>
          ) : (
            <>
              <Hint>
                {tr(
                  "У полоски сейчас нет цифр. Они видны у видов «Цифры HP и брони», «Одна цифра» и «Цифры в полоске» — выберите вид, и здесь появятся шрифт, цвет и тень.",
                )}
              </Hint>
              <div className="target-hp-actions">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    onChange({ view: "digits" }, "Полоска HP: цифры HP и брони")
                  }
                >
                  {tr("Цифры HP и брони")}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    onChange({ view: "total" }, "Полоска HP: одна цифра")
                  }
                >
                  {tr("Одна цифра")}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    onChange(
                      { view: "bar-digits" },
                      "Полоска HP: цифры в полоске",
                    )
                  }
                >
                  {tr("Цифры в полоске")}
                </Button>
              </div>
            </>
          )}
        </V1Row>
      </V1Group>
    </V1Layers>
  );
}

/** Панель V1: `section` — `view`, `colours` или `size` (`targetHpV1Section(tool)`). */
export default function TargetHpInspectorV1({
  section,
  config,
  onChange,
  onStock,
}) {
  return (
    <div
      className="fx-inspector target-hp-inspector target-hp-inspector-v1"
      data-section={section}
    >
      {section === "colours" ? (
        <ColoursSection key="colours" config={config} onChange={onChange} />
      ) : section === "size" ? (
        <SizeSection
          key="size"
          config={config}
          onChange={onChange}
          onStock={onStock}
        />
      ) : (
        <ViewSection
          key="view"
          config={config}
          onChange={onChange}
          onStock={onStock}
        />
      )}
    </div>
  );
}
