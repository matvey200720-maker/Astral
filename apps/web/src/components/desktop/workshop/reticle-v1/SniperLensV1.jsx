/*
 * Вкладка «Линза и отметки» (снайперский прицел) в виде V1 (10.12.2026, только альфа): чёрные края линзы, поворот сетки, отметки игры
 * (попадания и кратности), перелив цвета. Поля — те же, что у прежнего инструмента «Оптика» (`reticle/ReticleInspector.jsx`); перелив —
 * общий с обычным прицелом (`animation` лежит в модуле обычного).
 *
 * «Всё сразу» — одним выбором показать или убрать все края и отметки: общей прозрачности линзы и отметок в проекте нет, выдумывать её нельзя.
 */
import { useState } from "react";
import { Crosshair, Eye, Rows, Target } from "../../../ui/icons.jsx";
import Button from "../../../ui/Button.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Group,
  V1Layers,
  V1Part,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import { tr, useTr } from "../../../../locales/ui.js";
import { RETICLE_SHIMMER_AVAILABLE } from "../reticle/ReticleAnimation.jsx";
import { ShimmerRow } from "./ReticleShowV1.jsx";
import { Fine, Hint, Num } from "./ReticleV1Kit.jsx";
import { reticleV1Changed, reticleV1ChangedCount } from "./reticle-layers.js";

export default function SniperLensV1({ s }) {
  useTr();
  const [open, setOpen] = useState("lens");
  const { config, animation } = s;
  const reset = (id, label) => () =>
    s.resetLayer(id, `${tr("Вернуть как было")}: ${label}`);
  const all = config.lensEnabled && config.hitMarker && config.zoomMarker;
  const shown = (on) => (on ? tr("Видна") : tr("Скрыта"));
  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      footer={
        <V1ResetBar
          changed={reticleV1ChangedCount("sniper", "sniper-lens", s.state)}
          onResetAll={() => s.resetSection("sniper-lens")}
          idleText={tr("Как по умолчанию")}
        />
      }
    >
      <V1AllAtOnce summary={tr("Все края и отметки разом")}>
        <V1Part
          title={tr("Края и отметки")}
          visible={all}
          onVisibleChange={(on) =>
            s.patch(
              { lensEnabled: on, hitMarker: on, zoomMarker: on },
              on
                ? tr("Края и отметки оптики видны")
                : tr("Края и отметки оптики убраны"),
              "marks",
            )
          }
          hint={tr(
            "Чёрные края линзы, отметка попадания и отметка кратности — вместе. По одной они правятся ниже.",
          )}
        />
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Линза")}>
        <V1Row
          id="lens"
          title={tr("Чёрные края линзы")}
          meta={shown(config.lensEnabled)}
          thumb={<Eye aria-hidden="true" />}
          state={config.lensEnabled ? null : "hidden"}
          changed={reticleV1Changed("sniper", "lens", s.state)}
          menu={{
            onReset: reset("lens", tr("Чёрные края линзы")),
            stock: true,
            hidden: !config.lensEnabled,
            onHide: () => s.set("lensEnabled", false),
            onShow: () => s.set("lensEnabled", true),
          }}
        >
          <Hint>
            {tr(
              "Чёрное кольцо вокруг прицела, как в игре. Уберите — линза прозрачная.",
            )}
          </Hint>
          <Fine count={1}>
            <Hint>
              {tr(
                "Отметка попадания — зелёные дуги у хевика и белая галочка у снайперки. Отметка кратности — красная риска справа.",
              )}
            </Hint>
          </Fine>
        </V1Row>
        <V1Row
          id="rotation"
          title={tr("Поворот сетки")}
          meta={`${config.rotation}°`}
          thumb={<Target aria-hidden="true" />}
          changed={reticleV1Changed("sniper", "rotation", s.state)}
          menu={{ onReset: reset("rotation", tr("Поворот сетки")) }}
        >
          <Num
            kind="sniper"
            name="rotation"
            value={config.rotation}
            onSet={s.set}
            label={tr("Поворот")}
          />
        </V1Row>
      </V1Group>
      <V1Group title={tr("Отметки игры")}>
        <V1Row
          id="hit"
          title={tr("Отметка попадания игры")}
          meta={shown(config.hitMarker)}
          thumb={<Crosshair aria-hidden="true" />}
          state={config.hitMarker ? null : "hidden"}
          changed={reticleV1Changed("sniper", "hit", s.state)}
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
              "Зелёные дуги хевика — отметка игры; уберите глазом в строке, если мешает.",
            )}
          </Hint>
        </V1Row>
        <V1Row
          id="zoom"
          title={tr("Отметка кратности")}
          meta={shown(config.zoomMarker)}
          thumb={<Rows aria-hidden="true" />}
          state={config.zoomMarker ? null : "hidden"}
          changed={reticleV1Changed("sniper", "zoom", s.state)}
          menu={{
            onReset: reset("zoom", tr("Отметка кратности")),
            stock: true,
            hidden: !config.zoomMarker,
            onHide: () => s.set("zoomMarker", false),
            onShow: () => s.set("zoomMarker", true),
          }}
        >
          <Hint>{tr("Красная риска — кратность оптики, её рисует игра.")}</Hint>
        </V1Row>
      </V1Group>
      <V1Group title={tr("Анимация")}>
        {RETICLE_SHIMMER_AVAILABLE && animation.shimmer ? (
          <ShimmerRow s={s} />
        ) : null}
        {RETICLE_SHIMMER_AVAILABLE && !animation.shimmer ? (
          <V1AddRow
            label={`${tr("Добавить")}: ${tr("Перелив цвета")}`}
            onClick={() => {
              s.patchAnimation(
                { ...animation, shimmer: true },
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
