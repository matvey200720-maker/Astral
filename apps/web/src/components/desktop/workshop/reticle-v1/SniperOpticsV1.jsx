/*
 * Вкладка «Оптика» (снайперский прицел) в виде V1 (10.12.2026, только альфа): из чего состоит сетка снайперки — перекрестие, толстые края,
 * деления, точка, кольцо, шеврон, шкала поправок; обводка и цвет сетки; виды и готовая оптика. Края и деления живут на линиях
 * перекрестия: без него их в списке нет (как прежде не было инструментов).
 *
 * Оптика автора (работа со ссылкой `authorFile`) сюда не попадает: у неё настроек нет, вкладку заменяет панель файла автора.
 */
import { useState } from "react";
import {
  V1AllAtOnce,
  V1Divider,
  V1Group,
  V1Layers,
  V1ResetBar,
} from "../../../ui/v1/index.js";
import { tr, useTr } from "../../../../locales/ui.js";
import {
  ColourRow,
  OutlineRow,
  PartRows,
  PresetsRow,
  StylesRow,
} from "./ReticleRowsV1.jsx";
import { Colour, Hint, Num, alphaOf } from "./ReticleV1Kit.jsx";
import { reticleV1ChangedCount } from "./reticle-layers.js";

export default function SniperOpticsV1({ s }) {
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
          changed={reticleV1ChangedCount("sniper", "sniper", s.state)}
          onResetAll={() => s.resetSection("sniper")}
          idleText={tr("Как по умолчанию")}
        />
      }
    >
      <V1AllAtOnce summary={tr("Один цвет на всю сетку оптики")}>
        <Colour
          label={tr("Цвет всей сетки")}
          value={config.reticle}
          onChange={(value) => s.set("reticle", value)}
          {...alphaOf("sniper", config.opacity, s.set)}
        />
        <Num
          kind="sniper"
          name="opacity"
          value={config.opacity}
          onSet={s.set}
          label={tr("Общая непрозрачность")}
        />
        <Hint>
          {tr(
            "Один цвет и одна непрозрачность на всю сетку сразу; свой цвет центра — в строке «Цвет сетки».",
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
        <StylesRow s={tab} />
        <PresetsRow s={tab} />
      </V1Group>
    </V1Layers>
  );
}
