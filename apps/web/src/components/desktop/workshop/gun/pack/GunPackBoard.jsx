/*
 * Экран «Ганпак» — первый инструмент мастерской оружия (владелец, 02.11.2026). Слева колонка та же, что у редактора ствола; в кадре — все стволы пака; справа — их список, как слои.
 * Сцена живёт у `WeaponWorkshop`: здесь холст только вешается на страницу.
 */

import {
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Binoculars,
  Bomb,
  Crosshair,
  CrosshairSimple,
  Fire,
  Knife,
  Lightning,
  Package,
  PencilSimple,
  Plus,
  RocketLaunch,
  SquaresFour,
  Target,
  Trash,
} from "../../../../ui/icons.jsx";
import Button from "../../../../ui/Button.jsx";
import EditorActions from "../../../../ui/EditorActions.jsx";
import EditorShell from "../../../../ui/EditorShell.jsx";
import LayerList from "../../../../ui/LayerList.jsx";
import { StageBusy } from "../../../../ui/StageOverlay.jsx";
import { WeaponSheet } from "../../weapon-picker/WeaponPicker.jsx";
import { weaponSlotGroups } from "../GunSlotPicker.jsx";
import { useGameWeaponIcons } from "../useGameWeaponIcons.js";
import { count, fill, trKey, uiLanguage } from "../gun-copy.js";
import { packRows, slotInfo } from "./pack-rows.jsx";
import { tr, useTr } from "../../../../../locales/ui.js";
import "./gun-pack.css";

export { slotInfo };

/* Вариант 1 (только альфа) — своим куском: release его не грузит. */
const loadPackBoardV1 = () => import("./PackBoardV1.jsx");
const loadPackAddGrid = () => import("./PackAddGrid.jsx");
const PackBoardV1 = lazy(loadPackBoardV1);
const PackAddGrid = lazy(loadPackAddGrid);

/* Вариант 1: значки разделов колонки — по семейству ствола, в порядке оружейного колеса (`WEAPON_GROUPS`). */
const GROUP_ICONS = {
  pistol: Crosshair,
  smg: CrosshairSimple,
  rifle: Target,
  shotgun: Fire,
  sniper: Binoculars,
  machinegun: Lightning,
  launcher: RocketLaunch,
  melee: Knife,
  thrown: Bomb,
};
const PACK_TAB = "pack";

export default function GunPackBoard({
  scene,
  sceneFailed = false,
  rail,
  title,
  slots,
  touched,
  resets = {},
  statuses,
  hovered,
  install,
  onAdd,
  onEdit,
  onRemove,
  onExit,
  v1 = null,
}) {
  useTr();
  const language = uiLanguage();
  const hostRef = useRef(null);
  const labelRef = useRef(null);
  const [adding, setAdding] = useState(false);
  /* Вариант 1 (альфа 155, п. 15 и 17, эталон — мастерская анимаций): слева разделы — «Стволы пака» и группы стволов GTA; в панели —
     строки пака или сетка стволов раздела с галочками; кадр с висящими стволами не пропадает. */
  const [tab, setTab] = useState(PACK_TAB);
  const [addQuery, setAddQuery] = useState("");
  const icons = useGameWeaponIcons();
  const groups = useMemo(() => weaponSlotGroups(icons), [icons]);
  const v1Tools = useMemo(
    () =>
      v1
        ? [
            {
              id: PACK_TAB,
              label: tr("Стволы пака"),
              icon: <Package />,
              group: "pack",
            },
            {
              id: "all",
              label: tr("Все стволы"),
              icon: <SquaresFour />,
              group: "game",
            },
            ...groups.map((group) => {
              const Icon = GROUP_ICONS[group.id] || Crosshair;
              return {
                id: group.id,
                label: tr(group.title),
                icon: <Icon />,
                group: "game",
              };
            }),
          ]
        : null,
    // Язык читает `tr` из модуля: смена языка пересобирает подписи.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [v1, groups, language],
  );
  const startAdding = () => (v1 ? setTab("all") : setAdding(true));

  /* Сетка «Все стволы» — отдельным куском: он подгружается, пока человек смотрит на пак, а не в первый щелчок по «Все стволы» (там же ~100 плиток). */
  const withV1 = Boolean(v1);
  useEffect(() => {
    if (!withV1) return undefined;
    const idle = globalThis.requestIdleCallback;
    const handle = idle
      ? idle(() => void loadPackAddGrid(), { timeout: 3000 })
      : setTimeout(() => void loadPackAddGrid(), 1500);
    return () =>
      idle ? globalThis.cancelIdleCallback?.(handle) : clearTimeout(handle);
  }, [withV1]);

  useLayoutEffect(() => {
    if (!scene || !hostRef.current) return undefined;
    scene.attach(hostRef.current);
    scene.home();
    return () => scene.detach();
  }, [scene]);

  /* Подсветка строки при наведении на ствол не пересобирает список. */
  const items = useMemo(
    () => packRows({ slots, touched, resets, statuses, icons }),
    // Язык читает `tr` из модуля: смена языка пересобирает подписи.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slots, statuses, touched, resets, icons, language],
  );
  const loading = slots.some((slot) => statuses.get(slot)?.state === "loading");
  const shown = slotInfo(hovered);
  /* Вариант 1: ствол крупно в кадре и раскрыт в списке; «назад» сперва возвращает весь пак, а не закрывает мастерскую. */
  const picked = v1?.picked ? slotInfo(v1.picked) : null;

  /* Подпись ствола — у курсора: положение пишется прямо в стиль, перерисовывать страницу на каждое движение мыши незачем. */
  const moveLabel = (event) => {
    const label = labelRef.current;
    const host = hostRef.current;
    if (!label || !host) return;
    const box = host.getBoundingClientRect();
    label.style.transform = `translate(${Math.round(event.clientX - box.left + 14)}px, ${Math.round(event.clientY - box.top + 16)}px)`;
  };

  return (
    <EditorShell
      className="gun-studio gun-pack-board"
      onBack={picked ? v1.release : onExit}
      title={title}
      status={
        picked
          ? tr(picked.ru)
          : slots.length
            ? count(slots.length, trKey("ствол|ствола|стволов"))
            : tr("стволов пока нет")
      }
      /* Вариант 1: колонка — разделы пака, как у мастерской анимаций; покраска, наклейки, обвес — карандашом в строке ствола. */
      tools={v1 ? v1Tools : rail.tools}
      tool={v1 ? tab : rail.tool}
      onTool={v1 ? setTab : rail.onTool}
      toolShortcuts={false}
      toolCards={false}
      guide={[
        { keys: tr("ЛКМ"), text: tr("вращение") },
        {
          keys: tr("Щелчок по стволу"),
          text: v1 ? tr("ствол крупно") : tr("открыть редактор"),
        },
        { keys: tr("СКМ"), text: tr("сдвиг") },
        { keys: tr("Колесо"), text: tr("приближение") },
      ]}
      guideKey="gun-pack"
      actions={
        <EditorActions
          apply={{
            label: tr("Поставить ганпак"),
            onClick: install.start,
            disabled: !install.ready,
            busy: install.progress
              ? fill(tr("Ставлю {done} из {total}…"), install.progress)
              : "",
            title: !install.ready
              ? tr("Нет стволов с правками: щёлкните ствол и покрасьте его")
              : !install.canRemove
                ? tr("Все стволы с правками встанут в игру")
                : touched.length
                  ? tr(
                      "Стволы с правками встанут в игру, у откатанных скин снимется",
                    )
                  : tr("У откатанных стволов скин снимется из игры"),
          }}
        />
      }
      inspector={
        v1 ? (
          <Suspense fallback={null}>
            {tab === PACK_TAB ? (
              <PackBoardV1
                items={items}
                touched={touched}
                picked={v1.picked}
                edit={v1.gunEdit}
                onPick={onEdit}
                onRelease={v1.release}
                onRemove={onRemove}
                onAdd={startAdding}
                onOpenStudio={v1.openStudio}
                onEditGun={(slot) => v1.openStudio("paint", slot)}
                onResetAll={v1.resetAll}
              />
            ) : (
              <PackAddGrid
                groups={groups}
                tab={tab}
                query={addQuery}
                onQuery={setAddQuery}
                slots={slots}
                touched={touched}
                onAdd={onAdd}
                onRemove={onRemove}
                onShow={(slot) => {
                  setTab(PACK_TAB);
                  onEdit(slot);
                }}
              />
            )}
          </Suspense>
        ) : (
          <section
            className="ui-panel gun-panel gun-pack-panel"
            aria-label={tr("Стволы ганпака")}
          >
            <LayerList
              label={tr("Стволы ганпака")}
              items={items}
              value={hovered}
              onSelect={onEdit}
              tools={(item) => [
                {
                  id: "edit",
                  label: tr("Редактировать"),
                  icon: <PencilSimple />,
                  onClick: () => onEdit(item.id),
                },
                {
                  id: "remove",
                  label: tr("Убрать из ганпака"),
                  icon: <Trash />,
                  danger: true,
                  onClick: () => onRemove(item.id),
                },
              ]}
              footer={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Plus />}
                  aria-expanded={adding}
                  onClick={() => setAdding((open) => !open)}
                >
                  {tr("Добавить оружие")}
                </Button>
              }
            />
          </section>
        )
      }
    >
      <div className="gun-stage">
        <div
          className="gun-viewport gun-pack-viewport"
          ref={hostRef}
          onPointerMove={moveLabel}
        >
          <span
            ref={labelRef}
            className="gun-pack-label"
            hidden={!shown || Boolean(picked)}
          >
            {shown ? tr(shown.ru) : ""}
          </span>
          {!slots.length && !adding && (!v1 || tab === PACK_TAB) && (
            <div className="gun-empty-stage gun-pack-empty" role="note">
              <b>{tr("В ганпаке пока нет стволов")}</b>
              <Button
                variant="primary"
                size="sm"
                icon={<Plus />}
                onClick={startAdding}
              >
                {tr("Добавить оружие")}
              </Button>
            </div>
          )}
          {sceneFailed && slots.length > 0 && (
            <p className="gun-failure" role="alert">
              <b>{tr("Кадр не открылся")}</b>
              <span>{tr("Стволы можно открывать из списка справа.")}</span>
            </p>
          )}
          <StageBusy busy={loading} label={tr("Загружаю модели…")} />
        </div>
        {adding && (
          <WeaponSheet
            groups={groups}
            selected=""
            marked={new Set(slots)}
            markLabel={tr("уже в ганпаке")}
            closable
            onPick={onAdd}
            onClose={() => setAdding(false)}
          />
        )}
      </div>
    </EditorShell>
  );
}
