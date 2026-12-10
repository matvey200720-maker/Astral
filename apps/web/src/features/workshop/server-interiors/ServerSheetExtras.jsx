/*
 * «Интерьеры серверов»: что у взятого листа есть сверх вида — подгонка своей картинки, отделка арены или эффект цвета (один список «Отделка»: у листа одно
 * «чем покрыт») и «Убрать лист». Орган показывается только там, где установка это ставит (признаки `caps`).
 */

import { useState } from "react";
import {
  FINISH_MODE_LABELS,
  normalizeFinishFields,
} from "@modovik/climb-contract/recolor/finish";
import {
  COLOUR_EFFECT_LABELS,
  normalizeColourEffect,
} from "@modovik/climb-contract/recolor/colour-effects";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import SurfaceFit from "../../../components/ui/SurfaceFit.jsx";
import ColourEffectField from "../colour-effects/ColourEffectField.jsx";
import FinishField from "../finish/FinishField.jsx";
import { CASINO_SWATCHES } from "../majestic-interiors-editor/majestic-interiors-data.js";
import { tr, useTr } from "../../../locales/ui.js";

const FINISH_CHOICES = ["standard", "pattern", "image", "gradient"];
/* «Градиент» эффектом не повторяется: он уже есть отделкой. */
const EFFECT_CHOICES = ["rainbow", "shimmer", "line"];
/* Цвет, с которого начинается эффект, если у листа своего не было. */
const START_COLOUR = "#8a1c2b";

/* Подсказки эффектов по листу: направления — по развёртке, а ширину полосы установка не читает. */
const EFFECT_HINTS = Object.freeze({
  rainbow: "Радуга по развёртке листа; сдвиг — с какого цвета она начинается.",
  shimmer:
    "Оттенки гуляют вокруг цвета по развёртке листа, как у перламутра. В игре перелив неподвижный.",
  line: "Полосы двумя цветами по развёртке листа: на лист ложится шесть пар полос.",
});

/* Направления эффекта — по развёртке самого листа, а не по сторонам помещения. */
const EFFECT_DIRECTIONS = Object.freeze({
  along: "Вдоль листа",
  across: "Поперёк листа",
  height: "Снизу вверх",
});

const finishOptions = (finish, effects) => [
  ...(finish ? FINISH_CHOICES : FINISH_CHOICES.slice(0, 1)).map((mode) => [
    mode,
    mode === "standard" ? tr("Без отделки") : tr(FINISH_MODE_LABELS[mode]),
  ]),
  ...(effects ? EFFECT_CHOICES : []).map((mode) => [
    mode,
    tr(COLOUR_EFFECT_LABELS[mode]),
  ]),
];

const PICTURE_NO_EFFECT =
  "На лист со своей картинкой эффект не ставится: сначала уберите картинку.";
const HIDDEN_NOTHING =
  "Лист убран: отделка и эффект не ставятся, пока лист не вернуть.";

/**
 * `edit` — правка листа работы (или `undefined`), `caps` — признаки проекта, `reason` — почему части органов у листа нет (ключ словаря); `onFit(подгонка)`, `onFinish(правка органа, подпись)`,
 * `onEffect(эффект, подпись)`, `onHidden(убран)`, `onNotice(текст, тон)`.
 */
export default function ServerSheetExtras({
  title,
  edit,
  caps,
  reason = "",
  onFit,
  onFinish,
  onEffect,
  onHidden,
  onNotice,
}) {
  useTr();
  const hidden = Boolean(edit?.hidden);
  /* «Картинка» без файла в работу не пишется (красить нечем): выбранный режим панель помнит, пока файла нет. */
  const [awaiting, setAwaiting] = useState(false);
  /* Эффект виден, пока отделки нет: так же старшинство читает установка. */
  const effect =
    caps.effects && edit?.effect && !edit.finish
      ? normalizeColourEffect(edit.effect)
      : null;
  const mode = awaiting
    ? "image"
    : edit?.finish?.mode || effect?.mode || "standard";
  const settings = { ...normalizeFinishFields(edit?.finish), mode };
  const change = (patch, text) => {
    if (EFFECT_CHOICES.includes(patch.mode)) {
      setAwaiting(false);
      onEffect(
        normalizeColourEffect({
          ...(effect || { colour: edit?.colour || START_COLOUR }),
          mode: patch.mode,
        }),
        text,
      );
      return;
    }
    const next = { ...settings, ...patch };
    const waits = next.mode === "image" && !next.image?.asset;
    setAwaiting(waits);
    if (!waits) onFinish({ mode: next.mode, ...patch }, text);
  };
  return (
    <>
      {reason ? <p className="fx-hint">{tr(reason)}</p> : null}
      {caps.fit && edit?.picture && !hidden ? (
        <SurfaceFit fit={edit.fit || "stretch"} onFit={onFit} />
      ) : null}
      {(caps.finish || caps.effects) && !hidden ? (
        <FinishField
          label={title}
          settings={settings}
          modes={finishOptions(caps.finish, caps.effects && !edit?.picture)}
          swatches={CASINO_SWATCHES}
          onChange={change}
          onNotice={onNotice}
        >
          {effect ? (
            <ColourEffectField
              label={tr("Цвет")}
              subject={title}
              value={effect}
              modes={[effect.mode]}
              swatches={CASINO_SWATCHES}
              hints={EFFECT_HINTS}
              widthControl={false}
              directionLabels={EFFECT_DIRECTIONS}
              onChange={onEffect}
            />
          ) : null}
        </FinishField>
      ) : null}
      {caps.effects && hidden ? (
        <p className="fx-hint">{tr(HIDDEN_NOTHING)}</p>
      ) : null}
      {caps.effects && !hidden && edit?.picture ? (
        <p className="fx-hint">{tr(PICTURE_NO_EFFECT)}</p>
      ) : null}
      {caps.hideSheet ? (
        <ActionRows
          label={title}
          actions={[
            hidden
              ? {
                  id: "sheet-show",
                  label: tr("Вернуть лист"),
                  onClick: () => onHidden(false),
                }
              : {
                  id: "sheet-hide",
                  label: tr("Убрать лист"),
                  title: tr(
                    "Лист пропадёт со всех мест, где он стоит: поверхность станет прозрачной.",
                  ),
                  danger: true,
                  onClick: () => onHidden(true),
                },
          ]}
        />
      ) : null}
    </>
  );
}
