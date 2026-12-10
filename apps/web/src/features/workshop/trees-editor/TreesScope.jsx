/*
 * «Кому настройки»: лесенка «Для всех → Для группы → Только это дерево» и
 * список деревьев по группам. Выбранное дерево — то, что правят ступени
 * «Для группы» (его группа) и «Только это дерево»; в кадре стоит оно же.
 * У дерева со своими настройками в списке пометка, а у ступени — «Сбросить к
 * общим». Деревья с листопадом игры и с описанием в паке помечены словом: у
 * них свой набор не поставить, и список это говорит заранее.
 */

import { useMemo, useState } from "react";
import {
  treeOverrideFields,
  treeGroupLabel,
} from "@modovik/tree-fx/tree-overrides.js";
import Button from "../../../components/ui/Button.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import TextField from "../../../components/ui/TextField.jsx";
import { useTr } from "../../../locales/ui.js";
import SectionHeading from "../section-help.jsx";
import { groupedTrees, treeKind } from "./tree-list.js";

export const TREE_LEVELS_UI = Object.freeze([
  Object.freeze({
    value: "all",
    label: "Для всех",
    title:
      "Настройки раздела общие: их получает каждое дерево, у которого нет своих",
  }),
  Object.freeze({
    value: "group",
    label: "Для группы",
    title:
      "Настройки группы выбранного дерева (пальмы, лиственные, хвойные, кусты) поверх общих",
  }),
  Object.freeze({
    value: "model",
    label: "Только это дерево",
    title: "Настройки одного выбранного дерева поверх общих и групповых",
  }),
]);

const filled = (text, values) =>
  values.reduce((out, value, index) => out.replace(`{${index}}`, value), text);

/* Какие переопределения есть у ступени: у «Для всех» сбрасывать нечего. */
export function levelOverrides(section, level, tree) {
  if (level === "group" && tree)
    return treeOverrideFields(section, "group", tree.group);
  if (level === "model" && tree)
    return treeOverrideFields(section, "model", tree.model);
  return [];
}

export default function TreesScope({
  sections,
  trees,
  tree,
  level,
  onLevel,
  onSelect,
  onReset,
  onResetTree = null,
  canReset = true,
}) {
  const tr = useTr();
  const [query, setQuery] = useState("");
  const groups = useMemo(() => groupedTrees(trees, query), [trees, query]);
  /* Есть ли у дерева или его группы свои настройки хоть в одном разделе. */
  const own = (target, kind) =>
    sections.some(
      (section) => treeOverrideFields(section, kind, target).length > 0,
    );
  /* Откуда у дерева настройки: свои, от группы или общие. */
  const sourceOf = (item) =>
    own(item?.model, "model")
      ? "own"
      : own(item?.group, "group")
        ? "group"
        : "common";
  const source = tree ? sourceOf(tree) : null;
  const resettable =
    canReset &&
    sections.some((section) => levelOverrides(section, level, tree).length > 0);
  const target =
    level === "all"
      ? tr("Каждое дерево, у которого нет своих настроек.")
      : level === "group"
        ? filled(tr("Группа «{0}»: все её деревья."), [
            tr(treeGroupLabel(tree?.group)),
          ])
        : filled(tr("Дерево {0}."), [tree?.model || ""]);
  return (
    <section
      className="ui-panel fx-section trees-scope"
      aria-label={tr("Кому настройки")}
    >
      <SectionHeading
        title={tr("Кому настройки")}
        help={[
          "Настройки идут по ступеням: общие, потом группы деревьев, потом одно дерево. Что не задано на ступени, берётся с ступени выше.",
          "Выберите дерево в списке — оно же стоит в кадре. «Для группы» меняет всю его группу, «Только это дерево» — одно его.",
        ]}
      />
      <SegmentedControl
        label={tr("Кому настройки")}
        className="trees-scope-levels"
        size="sm"
        options={TREE_LEVELS_UI.map((item) => ({
          value: item.value,
          label: tr(item.label),
          title: tr(item.title),
        }))}
        value={level}
        onChange={onLevel}
      />
      <p className="fx-hint trees-scope-target">{target}</p>
      {tree && (
        <p className="fx-hint trees-scope-source" data-testid="trees-source">
          {source === "own"
            ? tr("Настройки этого дерева: свои.")
            : source === "group"
              ? filled(tr("Настройки этого дерева: от группы «{0}»."), [
                  tr(treeGroupLabel(tree.group)),
                ])
              : tr("Настройки этого дерева: общие.")}
        </p>
      )}
      {resettable && (
        <Button variant="ghost" size="sm" onClick={onReset}>
          {tr("Сбросить к общим")}
        </Button>
      )}
      <TextField
        label={tr("Деревья")}
        value={query}
        onChange={setQuery}
        placeholder={tr("Найти дерево")}
        className="trees-scope-search"
      />
      <div className="trees-list" role="listbox" aria-label={tr("Деревья")}>
        {groups.map((group) => (
          <div className="trees-list-group" key={group.id}>
            <h4>
              {tr(group.label)}
              {own(group.id, "group") && (
                <span className="trees-mark">{tr("свои настройки")}</span>
              )}
            </h4>
            {group.trees.map((item) => {
              const kind = treeKind(item);
              const selected = tree?.model === item.model;
              const from = sourceOf(item);
              return (
                <div className="trees-row-line" key={item.model}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`trees-row${selected ? " is-selected" : ""}`}
                    onClick={() => onSelect(item)}
                  >
                    <span className="trees-row-name">{item.model}</span>
                    {from === "own" && (
                      <span className="trees-mark">{tr("свои настройки")}</span>
                    )}
                    {from === "group" && (
                      <span className="trees-mark is-quiet">
                        {tr("от группы")}
                      </span>
                    )}
                    {kind.stock && (
                      <span className="trees-mark is-quiet">
                        {tr("листопад игры")}
                      </span>
                    )}
                    {kind.packed && (
                      <span className="trees-mark is-quiet">
                        {tr("из пака игры")}
                      </span>
                    )}
                  </button>
                  {from === "own" && onResetTree && (
                    <button
                      type="button"
                      className="trees-row-reset"
                      aria-label={filled(tr("Как у всех: {0}"), [item.model])}
                      title={tr("Вернуть дерево к общим настройкам")}
                      onClick={() => onResetTree(item)}
                    >
                      {tr("Как у всех")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
        {!groups.length && (
          <p className="fx-hint">{tr("Такого дерева нет.")}</p>
        )}
      </div>
    </section>
  );
}
