/*
 * Список стволов экрана «Ганпак» в варианте 1 мастерской (только альфа: `workshopV1Enabled()`), слово владельца 10.12.2026.
 *
 * Строка — ствол пака; щелчок по строке (или по стволу в кадре) берёт ствол крупно в той же сцене, без загрузки и перехода, и раскрывает строку вниз: модель,
 * «Модель из другого ганпака», размер, путь к покраске (`PackGunBody`). Свернул строку или «назад» — весь пак снова на доске. Сверху «Всё сразу» — один размер на
 * все стволы, внизу — «+ Добавить оружие» (сетка стволов в той же панели, раздел слева). В шапке строки — шеврон, карандаш (редактор
 * этого ствола: покраска, украшения, наклейки, надписи, своё) и корзина (убрать из пака); «⋯» нет (альфа 155, п. 15). Внизу — «Изменено: N»
 * (стволы с правками) и «Вернуть всё»: весь пак снова как в игре, сперва вопрос во «Всё сразу» — правки стираются насовсем (альфа 156).
 *
 * Лениво, своим куском: release его не грузит, лист V1 вместе с ним.
 */

import { memo, useCallback, useRef, useState } from "react";
import { PencilSimple, Plus, Trash } from "../../../../ui/icons.jsx";
import Button from "../../../../ui/Button.jsx";
import Slider from "../../../../ui/Slider.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../../ui/v1/index.js";
import { count, fill, trKey } from "../gun-copy.js";
import { RecolourSection } from "../panels/GunPaintPanel.jsx";
import { MaterialFields } from "../v1/GunSizeV1.jsx";
import PackGunBody from "./PackGunBody.jsx";
import { tr, useTr } from "../../../../../locales/ui.js";

/* Тело закрытой строки: стрелка и раскрытие через список (оно же «взять ствол крупно»); само не рисуется — раскрытый ствол
   получает настоящее тело в том же проходе. */
const CLOSED_ROW = <></>;

/*
 * Кнопки строки — своим узлом с обработчиками, что не меняются от показа к показу: строка сравнивает `tools` по пропсам (`row-same.js`), и кнопки
 * с новым замыканием на каждый показ перерисовывали все строки пака разом (замер 12.12: корзина одного ствола — перерисовка всех шестнадцати строк, ×4).
 */
const RowTools = memo(function RowTools({ id, title, onEdit, onRemove }) {
  useTr();
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="gun-pack-tool"
        icon={<PencilSimple aria-hidden="true" />}
        ariaLabel={tr("Редактировать: {0}").replace("{0}", String(title))}
        title={tr("Покраска, украшения, наклейки и надписи")}
        onClick={() => onEdit(id)}
      />
      <Button
        variant="ghost"
        size="sm"
        className="gun-pack-tool is-danger"
        icon={<Trash aria-hidden="true" />}
        ariaLabel={tr("Убрать из ганпака: {0}").replace("{0}", String(title))}
        title={tr("Убрать из ганпака")}
        onClick={() => onRemove(id)}
      />
    </>
  );
});

export default function PackBoardV1({
  items,
  touched,
  picked,
  edit,
  onPick,
  onRelease,
  onRemove,
  onAdd,
  onOpenStudio,
  onEditGun,
  onResetAll = null,
}) {
  useTr();
  /* Обработчики строк берут свежие действия из последнего показа и сами не меняются. */
  const latest = useRef(null);
  latest.current = { onEditGun, onRemove };
  const editRow = useCallback((id) => latest.current.onEditGun(id), []);
  const removeRow = useCallback((id) => latest.current.onRemove(id), []);
  const all = edit.all;
  const allPercent = Math.round(all.scale * 100);
  /* «Всё сразу» раскрыт — на доске весь пак: размер виден на всех стволах. */
  const [allOpen, setAllOpen] = useState(false);
  /* «Вернуть всё» спрашивает во «Всё сразу»: правки стволов стираются насовсем, Ctrl+Z их не вернёт. */
  const [asking, setAsking] = useState(false);
  const closeAll = () => {
    setAllOpen(false);
    setAsking(false);
  };
  const pick = (id) => {
    closeAll();
    onPick(id);
  };
  const ask = () => {
    if (picked) onRelease();
    setAllOpen(true);
    setAsking(true);
  };
  return (
    <V1Layers
      title={tr("Стволы пака")}
      count={
        items.length
          ? count(items.length, trKey("ствол|ствола|стволов"))
          : tr("стволов пока нет")
      }
      open={allOpen ? "all" : picked || null}
      onOpenChange={(id) => {
        if (id === "all") {
          setAllOpen(true);
          if (picked) onRelease();
        } else if (id) pick(id);
        else if (allOpen) closeAll();
        else onRelease();
      }}
      footer={
        <V1ResetBar
          changed={touched.length}
          onResetAll={onResetAll && items.length ? ask : null}
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Размер, материал и цвет всех стволов")}
        applied={
          (all.count > 0 && allPercent !== 100) ||
          (all.lookCount > 0 &&
            (all.look.material !== "standard" || all.look.opacity !== 1))
        }
      >
        {asking && touched.length ? (
          <div className="gun-pack-reset-ask" data-pack-reset-ask="">
            <p className="ui-v1-field-note">
              {fill(
                tr(
                  "Вернуть весь пак к игре? Правки {list} сотрутся, отменить это нельзя.",
                ),
                {
                  list: count(touched.length, trKey("ствола|стволов|стволов")),
                },
              )}
            </p>
            <p className="ui-v1-field-note">
              {tr("Что уже стоит в игре, снимет «Поставить ганпак».")}
            </p>
            <div className="gun-pack-reset-actions">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  closeAll();
                  onResetAll?.();
                }}
              >
                {tr("Вернуть пак к игре")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setAsking(false)}
              >
                {tr("Отмена")}
              </Button>
            </div>
          </div>
        ) : null}
        {/* Одна подпись «Размер»: число стоит у ползунка (альфа 155, п. 15 — была пара «Размер» подряд). */}
        <Slider
          label={tr("Размер")}
          value={allPercent}
          min={50}
          max={200}
          unit="%"
          disabled={!all.count}
          onChange={(value) => all.setScale(value / 100)}
        />
        {/* Материал и непрозрачность — те же поля, что у строки «Материал» в редакторе ствола; пишутся в черновик каждого ствола игры. */}
        {all.lookCount > 0 ? (
          <MaterialFields
            material={all.look.material}
            opacity={all.look.opacity}
            tint={all.look.tint}
            glow={all.look.glow}
            note={
              all.lookCount < items.length
                ? fill(
                    tr(
                      "Материал встанет у {list} из игры: у ствола из пака, скина каталога и своей .glb в игру едет только размер.",
                    ),
                    {
                      list: count(
                        all.lookCount,
                        trKey("ствола|стволов|стволов"),
                      ),
                    },
                  )
                : ""
            }
            onMaterial={all.onMaterial}
            onOpacity={all.onOpacity}
            onTint={all.onTint}
            onGlow={all.onGlow}
          />
        ) : null}
        {/* «Перекрасить» — тот же блок, что «Весь ствол» в покраске ствола, только на весь пак. */}
        {all.recolour ? (
          <RecolourSection
            parts
            onRecolour={all.recolour}
            onOriginal={all.recolourOriginal}
            canOriginal={all.canOriginal}
          />
        ) : null}
      </V1AllAtOnce>
      <V1Divider />
      {items.map((item) => {
        const open = item.id === picked;
        return (
          <V1Row
            key={item.id}
            id={item.id}
            title={item.title}
            meta={item.meta || null}
            thumb={item.thumb}
            tooltip={item.tooltip || undefined}
            changed={touched.includes(item.id)}
            tools={
              <RowTools
                id={item.id}
                title={item.title}
                onEdit={editRow}
                onRemove={removeRow}
              />
            }
          >
            {open ? (
              <PackGunBody edit={edit} onOpenStudio={onOpenStudio} />
            ) : (
              CLOSED_ROW
            )}
          </V1Row>
        );
      })}
      <V1AddRow
        icon={<Plus aria-hidden="true" />}
        label={tr("Добавить оружие")}
        onClick={onAdd}
      />
    </V1Layers>
  );
}
