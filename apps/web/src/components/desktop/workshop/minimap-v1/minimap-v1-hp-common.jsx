/*
 * Группа «Общее» вкладки «HP и броня» (вид V1 мастерской мини-карты): «Фон и рамка» полосок, «Структура» (готовые раскладки у края карты),
 * «Где стоят» (выключатель «Двигать по экрану» и места у прицела; владелец 11.12.2026 развёл их на две строки), «Урон» (вспышка,
 * счёт вниз, вылетающие цифры — `minimap-v1-damage.jsx`) и «Прочее» (карта, элементы, места на развёрнутом радаре).
 */
import {
  ArrowsOutCardinal,
  GridFour,
  Pulse,
  SquaresFour,
} from "../../../ui/icons.jsx";
import ColorField from "../../../ui/ColorField.jsx";
import Slider from "../../../ui/Slider.jsx";
import { V1Group, V1Part, V1Row } from "../../../ui/v1/index.js";
import { MINIMAP_BAR_STYLE_LIMITS } from "../minimap-layout.js";
import {
  ElementsSection,
  StructureSection,
} from "../minimap-tools/StructurePanel.jsx";
import { HpPositionPanel } from "../minimap-tools/ToolPanels.jsx";
import { trackChoiceOf } from "../minimap-tools/ColorsPanel.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import { Choice, colourProps } from "./minimap-v1-parts.jsx";
import { DamageBody } from "./minimap-v1-damage.jsx";
import {
  HP_FIELDS,
  differs,
  resetFields,
  resetPlaces,
} from "./minimap-v1-hp-shared.js";

/* `placesChanged` — сколько мест HP не как в игре (`placesChangedCount`, считает вкладка): строка «Где стоят» горит и возвращает места. */
export function HpCommonGroup({ config, commit, ctx, placesChanged = 0 }) {
  useTr();
  const { effects } = config;
  const { patchEffects, patchWidget, toggleWidget, selected, setSelected } =
    ctx;
  const track = trackChoiceOf(effects);
  const pickTrack = (choice) => {
    if (choice === "game")
      return patchEffects(
        { trackMode: "game" },
        tr("Подложка полос — как в игре"),
      );
    if (choice === "none")
      return patchEffects(
        { trackMode: "custom", trackOpacity: 0 },
        tr("Полосы без подложки"),
      );
    return patchEffects(
      {
        trackMode: "custom",
        trackOpacity: effects.trackOpacity > 0 ? effects.trackOpacity : 50,
      },
      tr("Свой цвет подложки полос"),
    );
  };

  return (
    <V1Group title={tr("Общее")}>
      <V1Row
        id="backdrop"
        title={tr("Фон и рамка")}
        thumb={<SquaresFour aria-hidden="true" />}
        changed={differs(effects, HP_FIELDS.backdrop)}
        menu={{
          onReset: () =>
            commit(
              resetFields(config, HP_FIELDS.backdrop),
              `${tr("Фон и рамка")}: ${tr("как в игре")}`,
              "effects",
            ),
          stock: true,
        }}
      >
        {/* Показать / убрать часть — глазом у заголовка (слово владельца 10.12, альфа 154, п. 3), сегменты — только выбор цвета. */}
        <V1Part
          title={tr("Подложка полосок")}
          visible={track !== "none"}
          onVisibleChange={(on) => pickTrack(on ? "game" : "none")}
        >
          <Choice
            ariaLabel={tr("Цвет подложки полосок")}
            value={track}
            options={[
              { value: "game", label: tr("Как в игре") },
              { value: "custom", label: tr("Свой цвет") },
            ]}
            onChange={pickTrack}
          />
          {track === "custom" ? (
            <>
              <ColorField
                {...colourProps(tr("Цвет подложки"))}
                value={effects.trackColor}
                onChange={(trackColor) =>
                  patchEffects(
                    { trackColor },
                    tr("Изменён цвет подложки полос"),
                  )
                }
              />
              <Slider
                editable
                label={tr("Прозрачность подложки")}
                value={100 - effects.trackOpacity}
                min={0}
                max={99}
                unit=" %"
                onChange={(percent) =>
                  patchEffects(
                    { trackOpacity: 100 - percent },
                    tr("Изменена прозрачность подложки полос"),
                  )
                }
              />
            </>
          ) : null}
        </V1Part>
        <V1Part
          title={tr("Рамка полосок")}
          visible={Boolean(effects.barOutline)}
          onVisibleChange={(on) =>
            patchEffects(
              { barOutline: on },
              on ? tr("Включена рамка полосок") : tr("Выключена рамка полосок"),
            )
          }
        >
          <ColorField
            {...colourProps(tr("Цвет рамки полосок"))}
            value={effects.barOutlineColor}
            onChange={(barOutlineColor) =>
              patchEffects(
                { barOutlineColor },
                tr("Изменён цвет рамки полосок"),
              )
            }
          />
          <Slider
            editable
            label={tr("Толщина рамки")}
            value={effects.barOutlineWidth}
            min={MINIMAP_BAR_STYLE_LIMITS.barOutlineWidth[0]}
            max={MINIMAP_BAR_STYLE_LIMITS.barOutlineWidth[1]}
            step={0.5}
            unit=" px"
            onChange={(barOutlineWidth) =>
              patchEffects(
                { barOutlineWidth },
                tr("Изменена толщина рамки полосок"),
              )
            }
          />
        </V1Part>
      </V1Row>
      <V1Row
        id="structure"
        title={tr("Структура")}
        thumb={<GridFour aria-hidden="true" />}
      >
        <StructureSection config={config} commit={commit} />
      </V1Row>
      <V1Row
        id="where"
        title={tr("Где стоят")}
        thumb={<ArrowsOutCardinal aria-hidden="true" />}
        changed={placesChanged > 0}
        menu={{
          onReset:
            placesChanged > 0
              ? () =>
                  commit(
                    resetPlaces(config),
                    `${tr("Где стоят")}: ${tr("как в игре")}`,
                    "layout.widgets",
                  )
              : undefined,
          stock: true,
        }}
      >
        <HpPositionPanel
          v1
          config={config}
          commit={commit}
          patchMap={ctx.patchMap}
          mapToggle={ctx.mapToggle}
          screenInfo={ctx.screenInfo}
          selected={selected}
          onSelect={setSelected}
          onPatchWidget={patchWidget}
          onDetachVitals={ctx.detachVitals}
        />
      </V1Row>
      <V1Row
        id="damage"
        title={tr("Урон")}
        thumb={<Pulse aria-hidden="true" />}
        changed={differs(effects, HP_FIELDS.damage)}
        menu={{
          onReset: () =>
            commit(
              resetFields(config, HP_FIELDS.damage),
              `${tr("Урон")}: ${tr("как в игре")}`,
              "effects",
            ),
        }}
      >
        <DamageBody
          config={config}
          ctx={ctx}
          onShowNumbers={() => toggleWidget("healthNumber", true)}
        />
      </V1Row>
      <V1Row
        id="other"
        title={tr("Прочее")}
        thumb={<SquaresFour aria-hidden="true" />}
      >
        {ctx.mapToggle}
        <ElementsSection
          config={config}
          selected={selected}
          onSelect={setSelected}
          onToggleWidget={toggleWidget}
          onPatchWidget={patchWidget}
          mapToggle={null}
        />
        {ctx.bigPlacesRow}
      </V1Row>
    </V1Group>
  );
}
