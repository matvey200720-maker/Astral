/*
 * Вкладка «Оружие» в виде V1 (10.12.2026, только альфа): «Мои прицелы» — по строке на вариант прицела («Прицел 1 · всё оружие», «Прицел 2 · 5 стволов»),
 * у строки раскрываются стволы варианта (поиск, группы, стволы), «Новый прицел» — строкой внизу. Что такое вариант и куда идут правки —
 * `reticle/reticle-weapons.js`: ствол принадлежит одному варианту, первый стоит у всего остального оружия и не убирается.
 *
 * «Один прицел на всё оружие» (сверху) убирает остальные варианты разом: их стволы возвращаются к первому. Это тот же «Убрать прицел», только
 * для всех сразу, поэтому сперва спрашивает.
 */
import { useState } from "react";
import {
  MAX_WEAPON_RETICLES,
  normalizeOrdinaryReticle,
} from "@modovik/reticle-contract";
import { ArrowLeft, MagnifyingGlass, Plus } from "../../../ui/icons.jsx";
import Button from "../../../ui/Button.jsx";
import NavRow from "../../../ui/NavRow.jsx";
import SelectionMark from "../../../ui/SelectionMark.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Group,
  V1Layers,
  V1Required,
  V1ResetBar,
  V1Row,
} from "../../../ui/v1/index.js";
import { FxCheck } from "../effects-controls.jsx";
import { useEffectsCopy } from "../effects-lang.js";
import { weaponGroups } from "../tracer-profiles.js";
import { ReticleThumb } from "../reticle/ReticleArt.jsx";
import { variantSummary } from "../reticle/ReticleVariants.jsx";
import { SNIPER_GROUP } from "../reticle/reticle-weapons.js";
import { tr, useTr, useUiLanguage } from "../../../../locales/ui.js";
import { atCrosshair } from "../reticle-lang.js";
import { Hint } from "./ReticleV1Kit.jsx";

/* Снайперок в списке нет: их оптику игра берёт у насадки, общей для нескольких стволов, — она одна (вкладка «Оптика»). */
const ownGroups = (query) =>
  weaponGroups(query).filter((item) => item.group !== SNIPER_GROUP);

/** Стволы выбранного варианта: поиск по всем, группы, страница группы. Состояние страницы — состояние окна. */
function WeaponPicker({ list, variant, onToggle }) {
  useTr();
  const language = useUiLanguage();
  const copy = useEffectsCopy();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState("");
  const held = new Set(variant.weapons);
  const ownerOf = (id) =>
    list.findIndex(
      (item) => item.id !== variant.id && item.weapons.includes(id),
    );
  const groupBlock = ({ group, weapons }) => {
    const ids = weapons.map((weapon) => weapon.id);
    const count = ids.filter((id) => held.has(id)).length;
    const full = count === ids.length;
    return (
      <div className="fx-weapon-group" key={group}>
        <label className="fx-check is-group">
          <FxCheck
            checked={full}
            label={copy.weaponsAll(
              tr(group),
              full ? tr("снять все") : tr("отметить все"),
            )}
            onChange={(on) => onToggle(ids, on)}
          />
          <SelectionMark
            on={full}
            className={count && !full ? "is-mixed" : ""}
          />
          <span>
            <b>{tr(group)}</b>
            <small>
              {count}/{ids.length}
            </small>
          </span>
        </label>
        {weapons.map((weapon) => {
          const checked = held.has(weapon.id);
          const owner = ownerOf(weapon.id);
          return (
            <label className="fx-check" key={weapon.id}>
              <FxCheck
                checked={checked}
                label={tr(weapon.label)}
                onChange={(on) => onToggle([weapon.id], on)}
              />
              <SelectionMark on={checked} />
              <span className="fx-weapon-name">
                {tr(weapon.label)}
                {tr(weapon.label) !== weapon.en && <small>{weapon.en}</small>}
              </span>
              {owner > 0 && (
                <em className="fx-weapon-owner">
                  {atCrosshair(language, owner + 1)}
                </em>
              )}
            </label>
          );
        })}
      </div>
    );
  };
  const open = page ? ownGroups("").find((item) => item.group === page) : null;
  if (open)
    return (
      <>
        <Button
          variant="ghost"
          size="sm"
          icon={<ArrowLeft />}
          onClick={() => setPage("")}
        >
          {tr("Оружие")}
        </Button>
        <Hint>
          {[
            tr(open.group),
            held.size ? copy.selectedCount(held.size) : tr("ничего не выбрано"),
          ].join(" · ")}
        </Hint>
        <div
          className="fx-weapons is-page"
          role="group"
          aria-label={tr("Стволы")}
        >
          {groupBlock(open)}
        </div>
      </>
    );
  const groups = ownGroups(query);
  return (
    <>
      <label className="fx-weapon-search">
        <MagnifyingGlass aria-hidden="true" />
        <input
          type="search"
          value={query}
          placeholder={tr("Найти ствол: карабин, мк2, хеви…")}
          aria-label={tr("Найти ствол")}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {query.trim() ? (
        <div className="fx-weapons" role="group" aria-label={tr("Стволы")}>
          {groups.length === 0 && (
            <Hint>
              {tr("Ничего не нашлось — попробуйте по-английски: carbine, mk2.")}
            </Hint>
          )}
          {groups.map(groupBlock)}
        </div>
      ) : (
        <div
          className="fx-weapon-pages"
          role="group"
          aria-label={tr("Группы стволов")}
        >
          {groups.map(({ group, weapons }) => {
            const count = weapons.filter((weapon) =>
              held.has(weapon.id),
            ).length;
            return (
              <NavRow
                key={group}
                title={tr(group)}
                caption={
                  count === weapons.length
                    ? tr("Все")
                    : tr("{count} из {total}")
                        .replace("{count}", String(count))
                        .replace("{total}", String(weapons.length))
                }
                data-weapon-group={group}
                onOpen={() => setPage(group)}
              />
            );
          })}
        </div>
      )}
    </>
  );
}

/* Первый вариант прицела зовётся "all" (SHARED_VARIANT): у «Всё сразу» свой ключ, чтобы две строки не раскрывались вместе. */
const ALL_AT_ONCE = "all-at-once";

export default function ReticleWeaponsV1({ s }) {
  useTr();
  const copy = useEffectsCopy();
  const [open, setOpen] = useState(s.variant.id);
  /* Спрашивать надо, когда прицелов больше одного: «Применить прицел 1 ко всему оружию» убирает остальные. */
  const [asking, setAsking] = useState(false);
  const list = s.variants;
  const others = list.length - 1;
  const many = list.length > 1;
  const ask = () => {
    setOpen(ALL_AT_ONCE);
    setAsking(true);
  };
  return (
    <V1Layers
      open={open}
      onOpenChange={setOpen}
      footer={
        <V1ResetBar
          changed={others}
          onResetAll={ask}
          idleText={tr("Один прицел на всё оружие")}
        />
      }
    >
      <V1AllAtOnce id={ALL_AT_ONCE} summary={tr("Один прицел на всё оружие")}>
        {asking && many ? (
          <>
            <Hint>
              {tr(
                "Убрать остальные прицелы ({0})? Их стволы вернутся к прицелу 1.",
              ).replace("{0}", String(others))}
            </Hint>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                s.removeOtherVariants();
                setAsking(false);
              }}
            >
              {tr("Убрать остальные")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
              {tr("Отмена")}
            </Button>
          </>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            disabled={!many}
            title={
              many
                ? tr("Убрать остальные прицелы: все стволы получат прицел 1")
                : tr("Прицел уже один на всё оружие")
            }
            onClick={ask}
          >
            {tr("Применить прицел 1 ко всему оружию")}
          </Button>
        )}
        <Hint>
          {tr(
            "У ствола в игре один прицел: отметили карабин у одного — другой его отдал.",
          )}
        </Hint>
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Мои прицелы")}>
        {list.map((variant, index) => {
          const name = s.variantName(variant.id);
          const summary = variantSummary(list, variant, copy);
          return (
            <V1Row
              key={variant.id}
              id={variant.id}
              title={name}
              meta={summary}
              tag={many && variant.id === s.variant.id ? tr("правится") : null}
              thumb={
                <ReticleThumb
                  kind="ordinary"
                  config={normalizeOrdinaryReticle(variant.config)}
                  className="reticle-variant-thumb"
                />
              }
              onPick={() => s.setVariantId(variant.id)}
              /* Прицел без стволов в игру не уходит: «Применить» раскрывает строку и показывает, где выбрать (п. 13 альфы 154,
                 «не настроил — покажи где»). Первый прицел стоит у всего оружия — ему выбирать нечего. */
              required={
                variant.everything
                  ? undefined
                  : {
                      missing: variant.weapons.length === 0,
                      label: tr("Выберите стволы для этого прицела"),
                    }
              }
              menu={
                index > 0
                  ? { onRemove: () => s.removeVariant(variant.id) }
                  : null
              }
            >
              {variant.everything ? (
                <>
                  <Hint>
                    {tr(
                      "Этот прицел стоит у всего оружия, кроме отмеченного у других прицелов.",
                    )}
                  </Hint>
                  <V1Fine count={1}>
                    <Hint>
                      {tr(
                        "Видимость и отметка попадания — общие для всех стволов. Оптика снайперок — одна на все: её игра берёт у насадки, а не у ствола.",
                      )}
                    </Hint>
                  </V1Fine>
                </>
              ) : (
                <V1Required missing={variant.weapons.length === 0}>
                  <WeaponPicker
                    list={list}
                    variant={variant}
                    onToggle={(ids, on) => s.toggleWeapons(variant.id, ids, on)}
                  />
                </V1Required>
              )}
            </V1Row>
          );
        })}
        <V1Row
          id="add"
          title={tr("Новый прицел")}
          meta={tr("Ещё один прицел — для других стволов")}
          thumb={<Plus aria-hidden="true" />}
        >
          <Button
            variant="secondary"
            size="sm"
            icon={<Plus />}
            disabled={list.length > MAX_WEAPON_RETICLES}
            title={tr("Ещё один прицел — для других стволов")}
            onClick={() => {
              s.addVariant();
            }}
          >
            {tr("Добавить прицел")}
          </Button>
          <Hint>
            {tr("Можно до {0} прицелов: у ствола в игре один.").replace(
              "{0}",
              String(MAX_WEAPON_RETICLES),
            )}
          </Hint>
        </V1Row>
      </V1Group>
    </V1Layers>
  );
}
