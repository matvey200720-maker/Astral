/*
 * Раздел «Листопад» редактора деревьев. Правит `work.leaves` (договор
 * `@modovik/tree-fx/leaves.js`): каждая ручка уезжает в правила частиц,
 * таблицу эффектов или описания деревьев игры — другого смысла у ручек нет.
 *
 * `value` — `work.leaves` (можно пустой), `onChange(next)` получает работу
 * целиком, `trees` — деревья, о которых раздел говорит заметками (записи
 * описи `tree-set.js`). `scope` — на какой ступени лесенки идёт правка:
 * `{ level: "all" | "group" | "model", tree }` — «Для всех», «Для группы» (группа
 * берётся у `tree`) или «Только это дерево». Ручка меняет поле именно на этой
 * ступени; чего ступень не задаёт, то берётся у ступени выше.
 * `varietyInstalled` — стоит «В разнобой»: на его копиях листопада не будет.
 */

import { useMemo, useState } from "react";
import ChoiceRadioGroup from "../../../../components/ui/ChoiceRadioGroup.jsx";
import ColorSwatches from "../../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../../components/ui/Slider.jsx";
import SwitchLine from "../../../../components/ui/SwitchLine.jsx";
import { useTr } from "../../../../locales/ui.js";
import SectionHeading from "../../section-help.jsx";
import { crownsOf } from "./leaf-swarm-model.js";
import {
  TREE_LEAF_AUTO,
  TREE_LEAF_COLOUR_MODES,
  TREE_LEAF_FORMS,
  TREE_LEAF_GROUPS,
  TREE_LEAF_TIMES,
  TREE_LEAVES_HELPER_BATCH,
  TREE_LEAVES_LIMITS,
  TREE_STOCK_HINT,
  TREE_STOCK_TOGGLE,
  normalizeTreeLeaves,
  treeHasStockLeaf,
  treeLeafForm,
  treeLeafFormPatch,
  treeLeavesAt,
  treeLeavesBuildMinutes,
  treeLeavesLoad,
  treeNaturalLeaves,
} from "@modovik/tree-fx/leaves.js";
import { setTreeOverride } from "@modovik/tree-fx/tree-overrides.js";
import {
  treeYtypMissesRp,
  treeYtypReachable,
} from "@modovik/tree-fx/ytyp-places.js";
import LeafFormPicture from "./LeafFormPicture.jsx";

const NBSP = String.fromCharCode(160);
const percent = (value) => `${Math.round(value)}${NBSP}%`;
const SLIDERS = Object.freeze(["density", "speed", "size", "share"]);

/* Цвета листвы: осенние, зелень, розовый и белый. Свой цвет — отдельным образцом. */
export const LEAF_COLOURS = Object.freeze([
  "#e8742a",
  "#c8461e",
  "#a8261c",
  "#e9c12f",
  "#8a5a2b",
  "#6aa84f",
  "#ff4f7b",
  "#ffffff",
]);
const LEAF_COLOUR_NAMES = Object.freeze({
  "#e8742a": "Оранжевый",
  "#c8461e": "Рыжий",
  "#a8261c": "Бордовый",
  "#e9c12f": "Жёлтый",
  "#8a5a2b": "Коричневый",
  "#6aa84f": "Зелёный",
  "#ff4f7b": "Розовый",
  "#ffffff": "Белый",
});

/**
 * Что раздел говорит о деревьях — строки словаря со вставкой `{0}`.
 * Считается тем же правилом, что у установщика.
 */
export function leafSectionNotes(
  value,
  trees,
  { varietyInstalled = false, realisticInstalled = false, load = null } = {},
) {
  const work = normalizeTreeLeaves(value);
  const active =
    work.on ||
    [
      ...Object.values(work.groups || {}),
      ...Object.values(work.models || {}),
    ].some((part) => part.on === true);
  if (!active) return [];
  const notes = [];
  const stock = trees.filter(treeHasStockLeaf).length;
  if (stock && !work.replaceStock)
    notes.push({
      text: "Деревьев с листопадом игры: {0}. На них остаются листья игры.",
      values: [stock],
    });
  const packed = trees.filter(
    (tree) => !treeHasStockLeaf(tree) && !treeYtypReachable(tree.ytyp),
  ).length;
  if (packed)
    notes.push({
      text: "Деревьев из паков игры: {0}. Свои листья на них не поставить.",
      values: [packed],
    });
  /* Описание из пака игры едет своим пакетом Astral, а RAGE MP свои пакеты Astral не подключает. Для паков из списка подмен игры есть копия в `dlc_patch`; остальные деревья на GTA 5 RP без листьев. */
  const noRp = trees.filter(
    (tree) =>
      treeYtypMissesRp(tree.ytyp) &&
      (work.replaceStock || !treeHasStockLeaf(tree)),
  ).length;
  if (noRp)
    notes.push({
      text: "Деревьев с описанием из паков игры: {0}. На GTA 5 RP (RAGE MP) своих листьев на них не будет.",
      values: [noRp],
    });
  /* Наборов настроек больше предела: деревья сверх него остаются без листопада — об этом сказано, а не слито молча. */
  /* Счёт — тот же, что у счётчика окна (`load`): на каждое движение ползунка раздел не собирает правила заново. */
  const counted = load || treeLeavesLoad(work, crownsOf(trees));
  const over = counted.skipped;
  if (over)
    notes.push({
      text: "Разных наборов настроек листопад вместил {0}: у деревьев сверх предела ({1}) его не будет. Сведите настройки к меньшему числу вариантов.",
      values: [counted.sets, over],
    });
  if (realisticInstalled)
    notes.push({
      text: "Стоит «Реалистичные деревья»: на деревьях, которые они заменили, листопада не будет.",
    });
  if (varietyInstalled)
    notes.push({ text: "На копиях деревьев «В разнобой» листопада не будет." });
  return notes;
}

const filled = (text, values = []) =>
  values.reduce((out, value, index) => out.replace(`{${index}}`, value), text);

export default function LeavesSection({
  value,
  onChange,
  trees = [],
  scope = null,
  varietyInstalled = false,
  realisticInstalled = false,
}) {
  const tr = useTr();
  const raw = normalizeTreeLeaves(value);
  const level = scope?.level || "all";
  const tree = scope?.tree || null;
  const shown = treeLeavesAt(raw, level, tree);
  /* У дерева с листопадом игры метка общая с другими моделями: свои настройки заменяют её только в описании этой модели. */
  const stockTree = level === "model" && tree && treeHasStockLeaf(tree);
  const target = level === "group" ? tree?.group : tree?.model;
  /* Сколько клонов листопада занято из того, что вмещает ядро игры. */
  const crowns = useMemo(() => crownsOf(trees), [trees]);
  const load = useMemo(
    () => treeLeavesLoad(normalizeTreeLeaves(value), crowns),
    [value, crowns],
  );
  /* Заметки раздела — по тому же счёту и только когда меняется работа, а не на каждый кадр. */
  const notes = useMemo(
    () =>
      leafSectionNotes(value, trees, {
        varietyInstalled,
        realisticInstalled,
        load,
      }),
    [value, trees, varietyInstalled, realisticInstalled, load],
  );
  const [refused, setRefused] = useState(null);
  const set = (patch) => {
    const next = normalizeTreeLeaves(
      setTreeOverride(raw, level, level === "all" ? null : target, patch),
    );
    /* Лишний набор не добавляется: деревья сверх предела остались бы без листопада. Правка, что число не растит, проходит. */
    const after = treeLeavesLoad(next, crowns);
    if (after.skipped > load.skipped) {
      setRefused({ used: load.used, limit: load.limit });
      return;
    }
    setRefused(null);
    onChange?.(next);
  };
  const chosen = treeLeafForm(shown.form);
  const auto = shown.form === TREE_LEAF_AUTO.id;
  /* У штатного дерева «По виду дерева» — правило его метки в игре, а не вид по имени. */
  const natural =
    auto && tree && level === "model" && !stockTree
      ? treeNaturalLeaves(tree)
      : null;

  const tileColour = (form) =>
    shown.on && form.id === shown.form && shown.colourMode !== "game"
      ? shown.colour
      : form.colour;

  const swatches = (label, field) => (
    <ColorSwatches
      label={tr(label)}
      colours={LEAF_COLOURS}
      names={(code) =>
        LEAF_COLOUR_NAMES[code] ? tr(LEAF_COLOUR_NAMES[code]) : code
      }
      value={shown[field]}
      onChange={(colour) => colour && set({ [field]: colour })}
    />
  );

  return (
    <div className="tree-leaves">
      <section className="ui-panel fx-section" aria-label={tr("Свой листопад")}>
        <SwitchLine
          label={tr("Свой листопад")}
          hint={
            shown.on
              ? null
              : tr(
                  "Выберите форму листа — листья начнут падать с деревьев этой ступени.",
                )
          }
          checked={shown.on}
          onChange={(on) => set({ on })}
        />
        {stockTree && (
          <p className="fx-hint tree-leaves-note" role="note">
            {tr(
              "У этого дерева листопад игры, метка которого общая с другими деревьями. Свои настройки заменят его только на этой модели, остальные деревья не изменятся.",
            )}
          </p>
        )}
      </section>

      <section className="ui-panel fx-section" aria-label={tr("Форма листа")}>
        <SectionHeading
          title={tr("Форма листа")}
          help={[
            "Как в игре, листья появляются только рядом с камерой: дальше они не сыплются.",
            "Свои формы Astral рисует сам: лист белый, цвет даёт правило частиц.",
            "«По виду дерева» — у каждого дерева лист его вида: у клёна клён, у берёзы берёза; у кактусов, кустов, хвойных и пальм листопада игра не даёт.",
          ]}
        />
        <div className="tree-leaves-group">
          <ChoiceRadioGroup
            label={tr(TREE_LEAF_AUTO.label)}
            className="tree-leaves-forms"
            value={shown.on && auto ? TREE_LEAF_AUTO.id : null}
            onChange={() => set(treeLeafFormPatch(shown, TREE_LEAF_AUTO.id))}
            options={[
              {
                value: TREE_LEAF_AUTO.id,
                className: "tree-leaves-form",
                title: tr(TREE_LEAF_AUTO.label),
                meta: tr("как у самой игры"),
              },
            ]}
          />
        </div>
        {TREE_LEAF_GROUPS.map((group) => (
          <div className="tree-leaves-group" key={group.id}>
            <h4>{tr(group.label)}</h4>
            <ChoiceRadioGroup
              label={tr(group.label)}
              className="tree-leaves-forms"
              value={shown.on && !auto ? shown.form : null}
              onChange={(form) => set(treeLeafFormPatch(shown, form))}
              options={TREE_LEAF_FORMS.filter(
                (form) => form.group === group.id,
              ).map((form) => ({
                value: form.id,
                className: "tree-leaves-form",
                media: form.sheet?.glyph ? (
                  <LeafFormPicture
                    glyph={form.sheet.glyph}
                    colour={tileColour(form)}
                  />
                ) : null,
                title: tr(form.label),
                meta: filled(tr("видно до {0} м"), [form.range]),
              }))}
            />
          </div>
        ))}
        {natural && natural.on && (
          <p className="fx-hint">
            {filled(tr("Для этого дерева: {0}."), [
              tr(treeLeafForm(natural.form).label),
            ])}
          </p>
        )}
        {natural && !natural.on && (
          <p className="fx-hint">
            {tr("У этого вида игра листопад не вешает — выберите форму листа.")}
          </p>
        )}
      </section>

      {shown.on && (
        <>
          <section
            className="ui-panel fx-section"
            aria-label={tr("Цвет листьев")}
          >
            <SectionHeading title={tr("Цвет листьев")} />
            <SegmentedControl
              label={tr("Цвет листьев")}
              className="tree-leaves-modes"
              size="sm"
              options={TREE_LEAF_COLOUR_MODES.map((mode) => ({
                value: mode.id,
                label: tr(mode.label),
              }))}
              value={shown.colourMode}
              onChange={(colourMode) => set({ colourMode })}
            />
            {shown.colourMode === "game" && !chosen.colour && (
              <p className="fx-hint">{tr("Цвет кадров самой игры.")}</p>
            )}
            {shown.colourMode === "one" && swatches("Цвет листьев", "colour")}
            {shown.colourMode === "two" && (
              <>
                <p className="fx-hint">
                  {tr(
                    "Каждому листу достаётся свой цвет между первым и вторым.",
                  )}
                </p>
                {swatches("Первый цвет", "colour")}
                {swatches("Второй цвет", "colour2")}
              </>
            )}
          </section>

          <section
            className="ui-panel fx-section"
            aria-label={tr("Как сыплется")}
          >
            <SectionHeading title={tr("Как сыплется")} />
            {SLIDERS.map((field) => {
              const limit = TREE_LEAVES_LIMITS[field];
              return (
                <Slider
                  key={field}
                  label={tr(limit.label)}
                  ariaLabel={tr(limit.label)}
                  value={shown[field]}
                  min={limit.min}
                  max={limit.max}
                  step={limit.step}
                  format={percent}
                  onChange={(next) => set({ [field]: next })}
                />
              );
            })}
          </section>

          <section
            className="ui-panel fx-section"
            aria-label={tr("Когда сыплется")}
          >
            <SectionHeading
              title={tr("Когда сыплется")}
              help="Ночь — с 19:00 до 6:00 по часам игры."
            />
            <SegmentedControl
              label={tr("Когда сыплется")}
              className="tree-leaves-modes"
              size="sm"
              options={TREE_LEAF_TIMES.map((time) => ({
                value: time.id,
                label: tr(time.label),
              }))}
              value={shown.when}
              onChange={(when) => set({ when })}
            />
          </section>
        </>
      )}

      {level === "all" && raw.on && (
        <section
          className="ui-panel fx-section"
          aria-label={tr(TREE_STOCK_TOGGLE)}
        >
          <SwitchLine
            label={tr(TREE_STOCK_TOGGLE)}
            hint={tr(TREE_STOCK_HINT)}
            checked={raw.replaceStock}
            onChange={(replaceStock) =>
              onChange?.(normalizeTreeLeaves({ ...raw, replaceStock }))
            }
          />
        </section>
      )}

      {load.used > 0 && (
        <p
          className="fx-hint tree-leaves-note tree-leaves-load"
          data-testid="leaves-load"
        >
          {filled(tr("Наборов листопада занято: {0} из {1}."), [
            load.used,
            load.limit,
          ])}
        </p>
      )}
      {load.used > TREE_LEAVES_HELPER_BATCH * 2 && (
        <p
          className="fx-hint tree-leaves-note tree-leaves-time"
          data-testid="leaves-time"
        >
          {filled(
            tr(
              "«Применить» соберёт листопад около {0} мин: чем больше наборов, тем дольше. Ход виден в «Загрузках».",
            ),
            [treeLeavesBuildMinutes(load.used)],
          )}
        </p>
      )}
      {load.used > 0 && (
        <p
          className="fx-hint tree-leaves-note tree-leaves-pool"
          data-testid="leaves-pool-note"
        >
          {tr(
            "В очень густой растительности листья могут сыпаться не со всех деревьев сразу: у игры есть свой потолок частиц (около 384 одновременных эффектов с сортировкой). Это предел игры, а не настроек.",
          )}
        </p>
      )}
      {refused && (
        <p
          className="fx-hint tree-leaves-note tree-leaves-refused"
          role="alert"
        >
          {filled(
            tr(
              "Больше наборов листопад не вмещает: занято {0} из {1}. Сведите настройки к меньшему числу вариантов.",
            ),
            [refused.used, refused.limit],
          )}
        </p>
      )}
      {notes.map((note) => (
        <p className="fx-hint tree-leaves-note" role="note" key={note.text}>
          {filled(tr(note.text), note.values)}
        </p>
      ))}
    </div>
  );
}
