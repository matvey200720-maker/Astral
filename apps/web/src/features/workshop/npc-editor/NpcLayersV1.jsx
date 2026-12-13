/*
 * «NPC» в новом виде мастерской «Вариант 1 — на месте строки» (13.12.2026, только альфа и dev). Слои:
 *
 *   • «NPC» — кого правим (парковщик, полицейская);
 *   • «Цвет» — перекраска одежды (листы `uppr_*` и `lowr_*`) с сохранением светотени;
 *   • «Прозрачность» — NPC виден сквозь себя: непрозрачность 5–99 % у всех листов тела;
 *   • «Модель игры» — вместо NPC встаёт другая модель того же пола; вид закреплён, чтобы клоун не менялся при каждом появлении;
 *   • «Анимация» — NPC играет другую анимацию игры вместо стоячей; рядом сказано, кто ещё в игре играет ту же;
 *   • «Стоит в игре» — что уже лежит от Astral и «Убрать из игры».
 *
 * Надписей над головой и своей модели здесь нет: игра не грузит метку над педом, а своя модель ждёт отдельного разбора.
 * Правки — `onChange(section, values, label)`, как у «Животных».
 */

import { useState } from "react";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import Switch from "../../../components/ui/Switch.jsx";
import {
  FilmStrip,
  Ghost,
  MaskHappy,
  Palette,
  User,
} from "../../../components/ui/icons.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Fine,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import { tr, useTr } from "../../../locales/ui.js";
import NpcAnimationList from "./NpcAnimationList.jsx";
import NpcDonorList from "./NpcDonorList.jsx";
import { NPC_LIMITS, NPC_MODELS, donorName } from "./npc-look.js";

/* Образцы цвета одежды: насыщенные и тёмные — те, что хорошо читаются на форме. */
const COLOUR_SWATCHES = Object.freeze([
  "#2a70e8",
  "#c0392b",
  "#1f8a4c",
  "#f2c230",
  "#7a4fb5",
  "#e8742a",
  "#1a1a1d",
  "#f2f2ee",
  "#d6336c",
]);

const COLOUR_STOCK = Object.freeze({ strength: 1, brightness: 1 });

const dateWords = (iso) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString();
};

/** Что стоит в игре от Astral у педа: слова про состояние записи. */
function installedMeta(installed) {
  if (installed.status === "changed")
    return tr("По этому месту лежит не наша заплатка");
  if (installed.status === "missing")
    return tr("Заплатки в игре уже нет: игру проверили или переустановили");
  if (installed.gameChanged)
    return tr("Игра обновилась после установки — поставьте заново");
  const when = dateWords(installed.installedAt);
  return when
    ? `${tr("Поставлено")} ${when}`
    : tr("Заплатка Astral в update.rpf");
}

export default function NpcLayersV1({
  npc,
  look,
  entry,
  installedEntries,
  onPickNpc,
  onChange,
  edited,
  changedNpcs,
  onResetNpc,
  onResetAll,
  onRemove,
  removing,
  variation,
  donorsReady,
  animationInfo,
}) {
  useTr();
  const [openId, setOpenId] = useState("colour");
  const { colour, opacity, model, animation } = look;
  const donors = entry?.donors || [];
  const donorLabel = model.donor
    ? donorName(model.donor)
      ? tr(donorName(model.donor))
      : model.donor
    : "";

  const sources = animationInfo?.sources || [];
  const users = animationInfo?.users || [];
  const idleName = animationInfo?.idle?.name || "";
  const sourceName =
    sources.find((item) => item.dictionary === animation.source)?.name ||
    animation.source;

  return (
    <V1Layers
      title={tr("Слои")}
      open={openId}
      onOpenChange={setOpenId}
      footer={
        <V1ResetBar
          changed={changedNpcs}
          onResetAll={changedNpcs ? onResetAll : undefined}
        />
      }
    >
      {edited || changedNpcs ? (
        <>
          <V1AllAtOnce summary={tr("Этот NPC как в игре · Все NPC как в игре")}>
            <ActionRows
              label={tr("Всё сразу")}
              actions={[
                edited && {
                  id: "reset-npc",
                  label: tr("Этот NPC — как в игре"),
                  onClick: onResetNpc,
                },
                changedNpcs && {
                  id: "reset-all",
                  label: tr("Все NPC как в игре"),
                  onClick: onResetAll,
                },
              ]}
            />
          </V1AllAtOnce>
          <V1Divider />
        </>
      ) : null}
      <V1Group title={tr("Какой NPC")}>
        <V1Row
          id="npc"
          title={tr("NPC: {0}").replace("{0}", tr(npc.name))}
          meta={tr("Парковщик, полицейская · файлы вашей игры")}
          thumb={<User />}
        >
          <SegmentedControl
            label={tr("Какой NPC")}
            value={npc.id}
            onChange={onPickNpc}
            options={NPC_MODELS.map((item) => ({
              value: item.id,
              label: tr(item.name),
            }))}
          />
        </V1Row>
      </V1Group>
      <V1Group title={tr("Облик")}>
        <V1Row
          id="colour"
          title={tr("Цвет")}
          meta={tr("Одежда: цвет · сила · яркость")}
          thumb={<Palette />}
          swatch={colour.on ? colour.hex : null}
          changed={colour.on}
          visible={colour.on}
          onVisibleChange={(on) =>
            onChange("colour", { on }, tr("NPC: перекраска"))
          }
          menu={{
            onColor: () => setOpenId("colour"),
            onReset: colour.on
              ? () =>
                  onChange(
                    "colour",
                    { ...COLOUR_STOCK, on: false },
                    tr("NPC: перекраска"),
                  )
              : undefined,
          }}
        >
          <V1Field label={tr("Цвет одежды")}>
            <ColorSwatches
              label={tr("Цвет одежды NPC")}
              colours={COLOUR_SWATCHES}
              auto="Как в игре"
              value={colour.on ? colour.hex : null}
              onChange={(hex) =>
                hex
                  ? onChange("colour", { hex, on: true }, tr("NPC: цвет"))
                  : onChange("colour", { on: false }, tr("NPC: перекраска"))
              }
            />
          </V1Field>
          <V1Fine count={2} columns={2} defaultOpen>
            <Slider
              editable
              label={tr("Сила")}
              value={Math.round(colour.strength * 100)}
              min={NPC_LIMITS.strength.min}
              max={NPC_LIMITS.strength.max}
              step={5}
              unit="%"
              disabled={!colour.on}
              onChange={(value) =>
                onChange(
                  "colour",
                  { strength: value / 100 },
                  tr("NPC: сила цвета"),
                )
              }
            />
            <Slider
              editable
              label={tr("Яркость")}
              value={Math.round(colour.brightness * 100)}
              min={NPC_LIMITS.brightness.min}
              max={NPC_LIMITS.brightness.max}
              step={5}
              unit="%"
              disabled={!colour.on}
              onChange={(value) =>
                onChange(
                  "colour",
                  { brightness: value / 100 },
                  tr("NPC: яркость"),
                )
              }
            />
          </V1Fine>
          <p className="fx-hint">
            {tr(
              "Перекрашивается одежда верха и низа: светотень и швы остаются. Кожа, волосы и снаряжение не меняются.",
            )}
          </p>
        </V1Row>
        <V1Row
          id="opacity"
          title={tr("Прозрачность")}
          meta={tr("Насколько NPC виден сквозь себя")}
          thumb={<Ghost />}
          swatch={null}
          changed={opacity.on}
          visible={opacity.on}
          onVisibleChange={(on) =>
            onChange(
              "opacity",
              on
                ? { on: true, value: opacity.value < 1 ? opacity.value : 0.5 }
                : { on: false },
              tr("NPC: прозрачность"),
            )
          }
          menu={{
            onReset: opacity.on
              ? () =>
                  onChange("opacity", { on: false }, tr("NPC: прозрачность"))
              : undefined,
          }}
        >
          <Slider
            editable
            label={tr("Непрозрачность")}
            hint={tr("100 % — как в игре")}
            value={opacity.on ? Math.round(opacity.value * 100) : 100}
            min={NPC_LIMITS.opacity.min}
            max={100}
            step={5}
            unit="%"
            onChange={(value) =>
              value >= 100
                ? onChange("opacity", { on: false }, tr("NPC: прозрачность"))
                : onChange(
                    "opacity",
                    { on: true, value: value / 100 },
                    tr("NPC: прозрачность"),
                  )
            }
          />
          <p className="fx-hint">
            {tr(
              "Прозрачность накладывается на листы тела NPC: чем меньше значение, тем он прозрачнее.",
            )}
          </p>
        </V1Row>
        <V1Row
          id="model"
          title={tr("Модель игры")}
          meta={
            model.on
              ? `${tr("Вместо NPC")}: ${donorLabel}`
              : tr("Другая модель вместо этого NPC")
          }
          thumb={<MaskHappy />}
          changed={model.on}
          {...(model.donor
            ? {
                visible: model.on,
                onVisibleChange: (on) =>
                  onChange("model", { on }, tr("NPC: модель")),
              }
            : {})}
          menu={{
            onReset: model.on
              ? () =>
                  onChange("model", { on: false, donor: "" }, tr("NPC: модель"))
              : undefined,
          }}
        >
          <SegmentedControl
            label={tr("Модель NPC")}
            value={model.on ? "donor" : "game"}
            onChange={(value) =>
              value === "game"
                ? onChange("model", { on: false }, tr("NPC: модель"))
                : model.donor
                  ? onChange("model", { on: true }, tr("NPC: модель"))
                  : undefined
            }
            options={[
              { value: "game", label: tr("Как в игре") },
              {
                value: "donor",
                label: tr("Другая модель"),
                title: model.donor
                  ? undefined
                  : tr("Выберите модель в списке ниже"),
              },
            ]}
          />
          <NpcDonorList
            donors={donorsReady ? donors : []}
            value={model.on ? model.donor : ""}
            onPick={(donor) =>
              onChange("model", { on: true, donor }, tr("NPC: модель"))
            }
          />
          {model.on ? (
            <V1Field label={tr("Закрепить вид")}>
              <Switch
                checked={model.pin}
                label={tr("Закрепить вид модели")}
                onChange={(pin) =>
                  onChange("model", { pin }, tr("NPC: закрепление вида"))
                }
              />
            </V1Field>
          ) : null}
          <p className="fx-hint">
            {tr(
              "Игра сама выбирает одежду и расцветку при каждом появлении NPC. Закреплённый вид не меняется: остаётся одна вещь и одна расцветка на каждую часть тела.",
            )}
            {variation?.choices
              ? ` ${tr("У этой модели вариантов вида")}: ${variation.choices}.`
              : ""}
          </p>
        </V1Row>
        {entry?.animation ? (
          <V1Row
            id="animation"
            title={tr("Анимация")}
            meta={
              animation.on
                ? `${tr("Вместо стоячей")}: ${sourceName}`
                : tr("Что NPC делает, пока стоит")
            }
            thumb={<FilmStrip />}
            changed={animation.on}
            {...(animation.source
              ? {
                  visible: animation.on,
                  onVisibleChange: (on) =>
                    onChange("animation", { on }, tr("NPC: анимация")),
                }
              : {})}
            menu={{
              onReset: animation.on
                ? () =>
                    onChange(
                      "animation",
                      { on: false, source: "" },
                      tr("NPC: анимация"),
                    )
                : undefined,
            }}
          >
            <>
              <SegmentedControl
                label={tr("Анимация NPC")}
                value={animation.on ? "other" : "game"}
                onChange={(value) =>
                  value === "game"
                    ? onChange("animation", { on: false }, tr("NPC: анимация"))
                    : animation.source
                      ? onChange("animation", { on: true }, tr("NPC: анимация"))
                      : undefined
                }
                options={[
                  { value: "game", label: tr("Как в игре") },
                  {
                    value: "other",
                    label: tr("Другая анимация"),
                    title: animation.source
                      ? undefined
                      : tr("Выберите анимацию в списке ниже"),
                  },
                ]}
              />
              <NpcAnimationList
                sources={sources}
                value={animation.on ? animation.source : ""}
                onPick={(source) =>
                  onChange(
                    "animation",
                    { on: true, source },
                    tr("NPC: анимация"),
                  )
                }
              />
              {idleName ? (
                <p className="fx-hint">
                  {`${tr("Сейчас NPC играет")}: ${idleName}.`}
                </p>
              ) : null}
              <p className="fx-hint">
                {users.length
                  ? `${tr("Эту же анимацию в игре играют сценарии")}: ${users.join(", ")}. ${tr("Она заменится у всех, кто её играет.")}`
                  : animationInfo?.status === "ready"
                    ? tr(
                        "Не удалось узнать, кто ещё играет эту анимацию: она заменится у всех, кто её играет.",
                      )
                    : tr("Читаем, кто ещё в игре играет эту анимацию…")}
              </p>
              <p className="fx-hint">
                {tr(
                  "В окне NPC стоит без движения: анимацию видно в игре. Меняется весь архив анимаций игры целиком, сам x64c.rpf не трогается.",
                )}
              </p>
            </>
          </V1Row>
        ) : null}
      </V1Group>
      {installedEntries.length ? (
        <V1Group title={tr("В игре")}>
          {installedEntries.map(({ id, name, installed }) => (
            <V1Row
              key={id}
              id={`installed-${id}`}
              title={tr("Стоит в игре: {0}").replace("{0}", tr(name))}
              meta={installedMeta(installed)}
              thumb={<User />}
              tag={
                installed.status === "installed" && !installed.gameChanged
                  ? null
                  : tr("проверьте")
              }
            >
              <ActionRows
                label={tr("Стоит в игре")}
                actions={[
                  {
                    id: `remove-${id}`,
                    label: removing
                      ? tr("Убираем из игры…")
                      : tr("Убрать из игры"),
                    danger: true,
                    onClick: removing ? undefined : onRemove,
                  },
                ]}
              />
            </V1Row>
          ))}
        </V1Group>
      ) : null}
    </V1Layers>
  );
}
