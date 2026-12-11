/*
 * Вкладка «Показ и анимация» в виде V1 (10.12.2026, только альфа): когда виден прицел, отметка попадания игры, затухание и появление,
 * пульс при попадании, перелив цвета. Поля — те же, что у прежних инструментов «Видимость» и «Анимация»
 * (`reticle/ReticleInspector.jsx`, `reticle/ReticleAnimation.jsx`): режимы показа игры (`game`, `delayed`, `persistent`), новых нет.
 * Пульс и перелив — по желанию: добавить и убрать можно из списка («Добавить»).
 */
import { useState } from "react";
import {
  DEFAULT_RETICLE_ANIMATION,
  RETICLE_ANIMATION_LIMITS,
  VISIBILITY_MODES,
} from "@modovik/reticle-contract";
import {
  Crosshair,
  Eye,
  Lightning,
  Palette,
  Sparkle,
} from "../../../ui/icons.jsx";
import Button from "../../../ui/Button.jsx";
import ColorField from "../../../ui/ColorField.jsx";
import Slider from "../../../ui/Slider.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Fine,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import { tr, useTr } from "../../../../locales/ui.js";
import { RETICLE_SHIMMER_AVAILABLE } from "../reticle/ReticleAnimation.jsx";
import { Fine, Hint, Num, Pick, SWATCHES } from "./ReticleV1Kit.jsx";
import { reticleV1Changed, reticleV1ChangedCount } from "./reticle-layers.js";

/** Число секунд с тем же числом знаков, что у шага дорожки (0,05 — два, 0,1 — один). */
const fixed = (step) => (value) =>
  Number(value).toFixed(String(step).split(".")[1]?.length ?? 0);

const seconds = (value, step) => `${fixed(step)(value)} ${tr("с")}`;

/** Ползунок анимации: подпись и значение сверху, дорожка и число. */
function Anim({ label, text, value, limits, unit, format, onChange, note }) {
  return (
    <V1Field label={label} value={text} note={note}>
      <Slider
        editable
        label={label}
        value={value}
        min={limits.min}
        max={limits.max}
        step={limits.step}
        unit={unit}
        format={format}
        onChange={onChange}
      />
    </V1Field>
  );
}

/**
 * Перелив цвета: два–четыре цвета и время оборота. Один и тот же у обычного прицела и у оптики (анимация лежит в модуле обычного).
 * `animation` — приведённая к договору, `set(change, label, property)` пишет поле `animation` целиком.
 */
export function ShimmerBody({ animation, set, kind }) {
  useTr();
  const limits = RETICLE_ANIMATION_LIMITS;
  const colours = animation.shimmerColours;
  const setColours = (next) =>
    set(
      { shimmerColours: next },
      tr("Изменены цвета перелива"),
      "shimmerColours",
    );
  return (
    <>
      <div
        className="reticle-shimmer-colours"
        role="group"
        aria-label={tr("Цвета перелива")}
      >
        {colours.map((colour, at) => (
          <div className="reticle-shimmer-colour" key={at}>
            <V1Field label={`${tr("Цвет")} ${at + 1}`}>
              <ColorField
                label={`${tr("Цвет")} ${at + 1}`}
                value={colour}
                swatches={SWATCHES}
                editable
                onChange={(value) =>
                  setColours(
                    colours.map((item, index) => (index === at ? value : item)),
                  )
                }
              />
            </V1Field>
            {colours.length > limits.shimmerColours.min ? (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`${tr("Убрать цвет")} ${at + 1}`}
                onClick={() =>
                  setColours(colours.filter((_, index) => index !== at))
                }
              >
                {tr("Убрать цвет")}
              </Button>
            ) : null}
          </div>
        ))}
      </div>
      {colours.length < limits.shimmerColours.max ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            setColours([
              ...colours,
              DEFAULT_RETICLE_ANIMATION.shimmerColours[
                colours.length % DEFAULT_RETICLE_ANIMATION.shimmerColours.length
              ],
            ])
          }
        >
          {tr("Добавить цвет")}
        </Button>
      ) : null}
      <Anim
        label={tr("Один оборот")}
        text={seconds(animation.shimmerSeconds, limits.shimmerSeconds.step)}
        value={animation.shimmerSeconds}
        limits={limits.shimmerSeconds}
        unit={` ${tr("с")}`}
        format={fixed(limits.shimmerSeconds.step)}
        onChange={(shimmerSeconds) =>
          set(
            { shimmerSeconds },
            tr("Изменён оборот перелива"),
            "shimmerSeconds",
          )
        }
      />
      <Fine count={1}>
        <Hint>
          {tr(
            "От 2 до 4 цветов. Прицел плавно переходит от цвета к цвету по кругу, основной цвет в покое не виден. На цели цвет, как и раньше, задаёт игра.",
          )}
        </Hint>
        {kind === "sniper" ? (
          <Hint>
            {tr(
              "Затухание, появление и пульс — у обычного прицела: у снайперской оптики игра их не вызывает.",
            )}
          </Hint>
        ) : null}
      </Fine>
    </>
  );
}

/** Строка «Перелив цвета» — общая у обычного прицела и оптики. */
export function ShimmerRow({ s, id = "shimmer" }) {
  useTr();
  const { animation, kind } = s;
  const set = (change, label, property) =>
    s.patchAnimation({ ...animation, ...change }, label, property);
  return (
    <V1Row
      id={id}
      title={tr("Перелив цвета")}
      meta={`${animation.shimmerColours.length} ${tr("цвета")} · ${seconds(animation.shimmerSeconds, RETICLE_ANIMATION_LIMITS.shimmerSeconds.step)}`}
      thumb={<Palette aria-hidden="true" />}
      swatch={animation.shimmerColours[0]}
      changed={reticleV1Changed(kind, "shimmer", s.state)}
      menu={{
        onReset: () =>
          s.resetLayer(
            "shimmer",
            `${tr("Вернуть как было")}: ${tr("Перелив цвета")}`,
          ),
        onRemove: () =>
          set({ shimmer: false }, tr("Выключен перелив прицела"), "shimmer"),
      }}
    >
      <ShimmerBody animation={animation} set={set} kind={kind} />
    </V1Row>
  );
}

export default function ReticleShowV1({ s }) {
  useTr();
  const [open, setOpen] = useState("visibility");
  const { config, animation } = s;
  const limits = RETICLE_ANIMATION_LIMITS;
  const mode =
    VISIBILITY_MODES.find((item) => item.id === config.visibilityMode) ||
    VISIBILITY_MODES[0];
  const setAnimation = (change, label, property) =>
    s.patchAnimation({ ...animation, ...change }, label, property);
  const reset = (id, label) => () =>
    s.resetLayer(id, `${tr("Вернуть как было")}: ${label}`);
  const playing = s.animationPreview.playing;
  const shimmerAvailable = RETICLE_SHIMMER_AVAILABLE;
  const fadeText =
    animation.fadeSeconds <= limits.fadeSeconds.min
      ? tr("как в игре")
      : seconds(animation.fadeSeconds, limits.fadeSeconds.step);
  const appearText =
    animation.appearSeconds <= 0
      ? tr("сразу")
      : seconds(animation.appearSeconds, limits.appearSeconds.step);
  const modeOptions = VISIBILITY_MODES.map((item) => ({
    value: item.id,
    label: tr(item.label),
    title: tr(item.description),
  }));
  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      footer={
        <V1ResetBar
          changed={reticleV1ChangedCount("ordinary", "reticle-show", s.state)}
          onResetAll={() => s.resetSection("reticle-show")}
          idleText={tr("Как по умолчанию")}
        />
      }
    >
      <V1AllAtOnce summary={tr("Один режим показа на весь прицел")}>
        <Pick
          label={tr("Когда виден")}
          aria={tr("Когда прицел гаснет")}
          value={config.visibilityMode}
          onChange={(value) => s.set("visibilityMode", value)}
          options={modeOptions}
          note={tr(mode.description)}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Показ")}>
        <V1Row
          id="visibility"
          title={tr("Когда виден прицел")}
          meta={`${tr(mode.label)}${config.visibilityMode === "delayed" ? ` · ${seconds(config.fadeDelaySeconds, 1)}` : ""}`}
          thumb={<Eye aria-hidden="true" />}
          changed={reticleV1Changed("ordinary", "visibility", s.state)}
          menu={{
            onReset: reset("visibility", tr("Когда виден прицел")),
          }}
        >
          <Pick
            label={tr("Режим")}
            aria={tr("Когда прицел гаснет")}
            value={config.visibilityMode}
            onChange={(value) => s.set("visibilityMode", value)}
            options={modeOptions}
          />
          {config.visibilityMode === "delayed" ? (
            <Num
              kind="ordinary"
              name="fadeDelaySeconds"
              value={config.fadeDelaySeconds}
              onSet={s.set}
            />
          ) : null}
          {config.visibilityMode === "persistent" ? (
            <Hint>
              {tr(
                "Отменяет только затухание прицела игры. Если сервер прячет его или рисует свой, настройка не поможет.",
              )}
            </Hint>
          ) : null}
          <Hint>{tr(mode.description)}</Hint>
          <V1Fine count={2}>
            <Hint>
              {tr(
                "Меню, пустые руки и снайперский режим остаются за игрой. Отметка попадания — крестик вокруг центра, когда пуля попала.",
              )}
            </Hint>
            <Hint>{tr("Видимость и анимация общие для всех прицелов.")}</Hint>
          </V1Fine>
        </V1Row>
        <V1Row
          id="hit"
          title={tr("Отметка попадания игры")}
          meta={config.hitMarker ? tr("Видна") : tr("Скрыта")}
          thumb={<Crosshair aria-hidden="true" />}
          state={config.hitMarker ? null : "hidden"}
          changed={reticleV1Changed("ordinary", "hit", s.state)}
          menu={{
            onReset: reset("hit", tr("Отметка попадания игры")),
            stock: true,
            hidden: !config.hitMarker,
            onHide: () => s.set("hitMarker", false),
            onShow: () => s.set("hitMarker", true),
          }}
        >
          <Button
            variant="secondary"
            size="sm"
            block
            icon={<Crosshair />}
            active={s.hit && config.hitMarker}
            aria-pressed={s.hit && config.hitMarker}
            disabled={!config.hitMarker}
            title={
              config.hitMarker
                ? tr("Показать, как игра отмечает попадание")
                : tr("Отметка попадания убрана")
            }
            onClick={() => s.setHit(!s.hit)}
          >
            {tr("Попадание")}
          </Button>
          <Hint>
            {tr(
              "Крестик игры на попадании; уберите глазом в строке, если мешает.",
            )}
          </Hint>
        </V1Row>
      </V1Group>
      <V1Group title={tr("Анимация")}>
        <V1Row
          id="fade"
          title={tr("Затухание и появление")}
          meta={`${fadeText} · ${appearText}`}
          thumb={<Lightning aria-hidden="true" />}
          changed={reticleV1Changed("ordinary", "fade", s.state)}
          menu={{
            onReset: reset("fade", tr("Затухание и появление")),
          }}
        >
          <Anim
            label={tr("Затухание")}
            text={fadeText}
            /* Ноль дорожки — «как в игре» (0,01 с: штатный шаг одним ударом); так шаг 0,05 ложится на круглые 0,05, 0,10 … без сетки от 0,01. */
            value={
              animation.fadeSeconds <= limits.fadeSeconds.min
                ? 0
                : animation.fadeSeconds
            }
            limits={{ ...limits.fadeSeconds, min: 0 }}
            unit={
              animation.fadeSeconds <= limits.fadeSeconds.min
                ? ""
                : ` ${tr("с")}`
            }
            format={(value) =>
              value <= 0
                ? tr("как в игре")
                : fixed(limits.fadeSeconds.step)(value)
            }
            onChange={(next) =>
              setAnimation(
                { fadeSeconds: next <= 0 ? limits.fadeSeconds.min : next },
                tr("Изменено затухание прицела"),
                "fadeSeconds",
              )
            }
            note={tr(
              "Зависит от игры: работает, пока игра сама просит притушить прицел. Если прицел гаснет сразу, затухания не будет.",
            )}
          />
          <Anim
            label={tr("Появление")}
            text={appearText}
            value={animation.appearSeconds}
            limits={limits.appearSeconds}
            unit={animation.appearSeconds <= 0 ? "" : ` ${tr("с")}`}
            format={(value) =>
              value <= 0 ? tr("сразу") : fixed(limits.appearSeconds.step)(value)
            }
            onChange={(appearSeconds) =>
              setAnimation(
                { appearSeconds },
                tr("Изменено появление прицела"),
                "appearSeconds",
              )
            }
          />
          <Button
            variant="secondary"
            size="sm"
            disabled={playing === "fade"}
            onClick={() => s.animationPreview.play("fade")}
          >
            {tr("Показать затухание")}
          </Button>
          <Hint>
            {tr(
              "В кадре прицел гаснет до условных 20 %: сколько оставить, присылает сама игра.",
            )}
          </Hint>
        </V1Row>
        {animation.hitPulse ? (
          <V1Row
            id="pulse"
            title={tr("Пульс при попадании")}
            meta={`${animation.hitPulseStrength}% · ${seconds(animation.hitPulseSeconds, limits.hitPulseSeconds.step)}`}
            thumb={<Sparkle aria-hidden="true" />}
            changed={reticleV1Changed("ordinary", "pulse", s.state)}
            menu={{
              onReset: reset("pulse", tr("Пульс при попадании")),
              onRemove: () =>
                setAnimation(
                  { hitPulse: false },
                  tr("Выключен пульс при попадании"),
                  "hitPulse",
                ),
            }}
          >
            <Anim
              label={tr("Сила пульса")}
              text={`${animation.hitPulseStrength}%`}
              value={animation.hitPulseStrength}
              limits={limits.hitPulseStrength}
              unit=" %"
              onChange={(hitPulseStrength) =>
                setAnimation(
                  { hitPulseStrength },
                  tr("Изменена сила пульса"),
                  "hitPulseStrength",
                )
              }
            />
            <Anim
              label={tr("Длительность пульса")}
              text={seconds(
                animation.hitPulseSeconds,
                limits.hitPulseSeconds.step,
              )}
              value={animation.hitPulseSeconds}
              limits={limits.hitPulseSeconds}
              unit={` ${tr("с")}`}
              format={fixed(limits.hitPulseSeconds.step)}
              onChange={(hitPulseSeconds) =>
                setAnimation(
                  { hitPulseSeconds },
                  tr("Изменена длительность пульса"),
                  "hitPulseSeconds",
                )
              }
            />
            <Button
              variant="secondary"
              size="sm"
              disabled={playing === "pulse"}
              onClick={() => s.animationPreview.play("pulse")}
            >
              {tr("Показать попадание")}
            </Button>
            <Hint>
              {tr(
                "Игра сообщает о попадании, а не о выстреле: пульс идёт на отметке попадания.",
              )}
            </Hint>
          </V1Row>
        ) : null}
        {shimmerAvailable && animation.shimmer ? <ShimmerRow s={s} /> : null}
        {!animation.hitPulse ? (
          <V1AddRow
            label={`${tr("Добавить")}: ${tr("Пульс при попадании")}`}
            onClick={() => {
              setAnimation(
                { hitPulse: true },
                tr("Включён пульс при попадании"),
                "hitPulse",
              );
              setOpen("pulse");
            }}
          />
        ) : null}
        {shimmerAvailable && !animation.shimmer ? (
          <V1AddRow
            label={`${tr("Добавить")}: ${tr("Перелив цвета")}`}
            onClick={() => {
              setAnimation(
                { shimmer: true },
                tr("Включён перелив прицела"),
                "shimmer",
              );
              setOpen("shimmer");
            }}
          />
        ) : null}
      </V1Group>
    </V1Layers>
  );
}
