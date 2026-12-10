/*
 * Стволы вылета и вспышки: группы строками-переходами, страница группы со
 * стволами и «отметить все» — как у трассеров. Отметка ставит стволу настройки
 * панели, снятие возвращает ему штатное. Один компонент на «Вылет» и
 * «Вспышку»: у них один выбор стволов и разные подписи.
 */

import { useState } from "react";
import { MagnifyingGlass } from "../../../ui/icons.jsx";
import Button from "../../../ui/Button.jsx";
import NavRow from "../../../ui/NavRow.jsx";
import PanelPage from "../../../ui/PanelPage.jsx";
import SelectionMark from "../../../ui/SelectionMark.jsx";
import { FxCheck } from "../effects-controls.jsx";
import { weaponGroups } from "../tracer-profiles.js";
import { tr, useTr } from "../../../../locales/ui.js";
import { weaponRate } from "./burst-model.js";

/**
 * @param {object} props
 * @param {Set<string>} props.held — стволы, у которых настройки стоят
 * @param {(weapons: string[], on: boolean) => void} props.onToggle
 * @param {string} props.backLabel — подпись возврата со страницы группы
 * @param {string} props.heldNote — «Стволов с …: {count}…»
 * @param {string} props.emptyNote — «Ни у одного ствола … нет …»
 */
export default function WeaponSection({
  held,
  onToggle,
  backLabel,
  heldNote,
  emptyNote,
}) {
  useTr();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState("");
  const groups = weaponGroups(query);
  const everyone = weaponGroups("").flatMap((item) =>
    item.weapons.map((weapon) => weapon.id),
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
            label={`${tr(group)}: ${full ? tr("снять все") : tr("отметить все")}`}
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
          const rate = weaponRate(weapon.id);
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
              {rate !== null && (
                <em className="fx-weapon-owner">
                  {tr("{rate} выстр./с").replace(
                    "{rate}",
                    String(rate).replace(".", ","),
                  )}
                </em>
              )}
            </label>
          );
        })}
      </div>
    );
  };
  const open = page
    ? weaponGroups("").find((item) => item.group === page)
    : null;
  if (open)
    return (
      <PanelPage
        label={tr(open.group)}
        note={tr("{count} из {total}")
          .replace(
            "{count}",
            String(open.weapons.filter((weapon) => held.has(weapon.id)).length),
          )
          .replace("{total}", String(open.weapons.length))}
        backLabel={tr(backLabel)}
        onBack={() => setPage("")}
      >
        <section className="ui-panel fx-section" aria-label={tr(open.group)}>
          <div
            className="fx-weapons is-page"
            role="group"
            aria-label={tr("Стволы")}
          >
            {groupBlock(open)}
          </div>
        </section>
      </PanelPage>
    );
  return (
    <section
      className="ui-panel fx-section"
      aria-label={tr("Для каких стволов")}
    >
      <h3>{tr("Для каких стволов")}</h3>
      <div className="fx-burst-quick">
        <Button
          variant="secondary"
          size="sm"
          disabled={held.size === everyone.length}
          onClick={() => onToggle(everyone, true)}
        >
          {tr("Все стволы")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={held.size === 0}
          onClick={() => onToggle([...held], false)}
        >
          {tr("Снять со всех")}
        </Button>
      </div>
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
            <p className="fx-hint">
              {tr(
                "Ничего не нашлось — попробуйте по-английски: carbine, sniper.",
              )}
            </p>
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
      <p className="fx-hint">
        {held.size
          ? tr(heldNote).replace("{count}", String(held.size))
          : tr(emptyNote)}
      </p>
    </section>
  );
}
