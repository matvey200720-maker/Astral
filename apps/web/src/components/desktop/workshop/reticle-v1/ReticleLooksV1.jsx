/*
 * Вкладка «Прицел» в виде V1 (10.12.2026, только альфа): из чего состоит прицел, обводка, цвет, размер и поворот, виды и готовые прицелы.
 * Списком слоёв: «Всё сразу» сверху, «Части» (линии, точка, кольцо, уголки, шеврон — убранные уходят в «Добавить»), «Общее».
 *
 * Правка идёт в выбранный вариант прицела (`s.patch`): вариантов несколько — выбор «Какой прицел правим» стоит в «Прочем».
 */
import { useState } from "react";
import { Rows } from "../../../ui/icons.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import { tr, useTr } from "../../../../locales/ui.js";
import {
  ColourRow,
  OutlineRow,
  PartRows,
  PresetsRow,
  SizeRow,
  StylesRow,
} from "./ReticleRowsV1.jsx";
import { Colour, Hint, Num, Pick, alphaOf } from "./ReticleV1Kit.jsx";
import { reticleV1ChangedCount } from "./reticle-layers.js";

/**
 * «Прочее»: какой прицел правим — только когда прицелов несколько. С одним прицелом строке нечего дать, и её нет (замечание
 * владельца к альфе 154: строку, которая ничего не даёт сделать, не показываем).
 */
export function MiscRow({ s, tail }) {
  useTr();
  if (s.variants.length < 2) return null;
  return (
    <V1Row
      id="misc"
      title={tr("Прочее")}
      meta={s.variantName(s.variant.id)}
      thumb={<Rows aria-hidden="true" />}
    >
      <Pick
        label={tr("Какой прицел правим")}
        aria={tr("Правим")}
        value={s.variant.id}
        onChange={s.setVariantId}
        options={s.variants.map((item) => ({
          value: item.id,
          label: s.variantName(item.id),
        }))}
      />
      <Hint>
        {tr(
          "Правка идёт в выбранный прицел. Показ, анимация и счётчики — одни на все прицелы.",
        )}
      </Hint>
      {tail}
    </V1Row>
  );
}

export default function ReticleLooksV1({ s }) {
  useTr();
  const [open, setOpen] = useState("lines");
  const tab = { ...s, setOpen };
  const { config } = s;
  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      footer={
        <V1ResetBar
          changed={reticleV1ChangedCount("ordinary", "reticle", s.state)}
          onResetAll={() => s.resetSection("reticle")}
          idleText={tr("Как по умолчанию")}
        />
      }
    >
      <V1AllAtOnce summary={tr("Один цвет на все части прицела")}>
        <Colour
          label={tr("Цвет всех частей")}
          value={config.color}
          onChange={(value) => s.set("color", value)}
          {...alphaOf("ordinary", config.opacity, s.set)}
        />
        <Num
          kind="ordinary"
          name="scale"
          value={config.scale}
          onSet={s.set}
          label={tr("Общий размер")}
        />
        <Hint>
          {tr(
            "Один цвет и один размер на все части сразу; у каждой части свои размеры — ниже.",
          )}
        </Hint>
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Части")}>
        <PartRows s={tab} />
      </V1Group>
      <V1Group title={tr("Общее")}>
        <OutlineRow s={tab} />
        <ColourRow s={tab} />
        <SizeRow s={tab} />
        <StylesRow s={tab} />
        <PresetsRow s={tab} />
        <MiscRow s={tab} />
      </V1Group>
    </V1Layers>
  );
}
