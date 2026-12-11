import { useMemo, useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  CirclesThree,
  Crosshair,
  Eye,
  Scan,
  Sparkle,
  Target,
  TextT,
} from "../../../ui/icons.jsx";
import {
  damageCounterForProject,
  editAmmoCounter,
  editDamageCounter,
  editReloadIndicator,
  normalizeAmmoCounter,
  normalizeDamageCounter,
  normalizeOrdinaryReticle,
  normalizeReloadIndicator,
  normalizeReticleAnimation,
  normalizeSniperReticle,
  ordinaryStyleOf,
  reticlePresetConfig,
  sniperStyleOf,
} from "@modovik/reticle-contract";
import { useWorkActions } from "../../../../features/workshop/works/useWorkActions.jsx";
import { useRememberedState } from "../../../../section-memory.js";
import EditorActions from "../../../ui/EditorActions.jsx";
import EditorShell from "../../../ui/EditorShell.jsx";
import { V1RequiredOffscreen } from "../../../ui/v1/required.js";
import PageTabs from "../../../ui/PageTabs.jsx";
import ReticleStage from "../reticle/ReticleStage.jsx";
import {
  SniperAuthorPanel,
  SniperAuthorStage,
  useSniperAuthorFile,
} from "../reticle/SniperAuthorScope.jsx";
import { variantTitle } from "../reticle/ReticleVariants.jsx";
import {
  SHARED_VARIANT,
  addVariantPatch,
  removeVariantPatch,
  reticleVariants,
  variantLookPatch,
  variantWeaponsPatch,
} from "../reticle/reticle-weapons.js";
import { previewDamage, previewWeapon } from "../reticle/ReticleDamage.jsx";
import { useReticleAnimationPreview } from "../reticle/reticle-animation-preview.js";
import { useProject } from "../../../../features/catalog/catalog-projects.js";
import { tr, useTr, useUiLanguage } from "../../../../locales/ui.js";
import ReticleLooksV1 from "./ReticleLooksV1.jsx";
import ReticleShowV1 from "./ReticleShowV1.jsx";
import ReticleWeaponsV1 from "./ReticleWeaponsV1.jsx";
import ReticleCountersV1 from "./ReticleCountersV1.jsx";
import SniperOpticsV1 from "./SniperOpticsV1.jsx";
import SniperLensV1 from "./SniperLensV1.jsx";
import { useFieldPatch } from "./ReticleV1Kit.jsx";
import {
  reticleV1HasWrites,
  reticleV1ResetSection,
  reticleV1ResetValues,
  reticleV1Section,
} from "./reticle-layers.js";

/*
 * Редактор прицела в виде V1 (слово владельца 10.12.2026: «на месте строки», только альфа). Тот же редактор, что `../ReticleCustomizer.jsx`
 * (он остаётся для выключенного вида и не тронут): тот же проект, те же правки модуля, тот же кадр и те же «Применить», «Сбросить», работы.
 * Меняется только панель: вместо девяти значков рейки — четыре вкладки у обычного прицела («Прицел», «Показ и анимация», «Оружие», «Счётчики»)
 * и три у снайперского («Оптика», «Линза и отметки», «Счётчики»), в каждой список слоёв, строка раскрывается на месте.
 *
 * Правка — через `onPatch(values, label, property[, moduleId])`, как у прежнего вида; новых полей проекта нет. Выбранная строка и «Тонкая настройка» —
 * состояние окна, в проект не пишутся. Вкладки «Обычный» и «Снайперский» в шапке — те же, что были.
 */

/* Управление кадром: на сцене прицела мышью ничего не таскают — органы кадра в его углу, а история и сохранение — с клавиатуры. */
const reticleGuide = () => [
  { keys: ["Ctrl", "Z"], text: tr("отменить") },
  { keys: ["Ctrl", "S"], text: tr("сохранить") },
];

/* Оптика автора (часть «Прицел на снайперку»): единственный инструмент снайперки — настроек у файла автора нет. */
const AUTHOR_TOOL = "author";
const authorTool = () => ({
  id: AUTHOR_TOOL,
  label: tr("Оптика автора"),
  icon: <Scan />,
  shortcut: "1",
});

const ordinaryTools = () => [
  {
    id: "reticle",
    label: tr("Прицел"),
    icon: <Crosshair />,
    shortcut: "1",
    note: tr("Из чего состоит, цвет, размер и готовые виды"),
    hint: tr("Раскройте строку — части, цвет и виды правятся прямо под ней"),
  },
  {
    id: "reticle-show",
    label: tr("Показ и анимация"),
    icon: <Sparkle />,
    shortcut: "2",
    note: tr("Когда виден прицел, отметка попадания, пульс"),
    hint: tr(
      "Выберите, когда прицел гаснет; «Показать затухание» и «Показать попадание» сыграют то, что соберёт Astral",
    ),
  },
  {
    id: "reticle-weapons",
    label: tr("Оружие"),
    icon: <Target />,
    shortcut: "3",
    note: tr("Какой прицел у какого ствола"),
    hint: tr(
      "Новый прицел — для других стволов: отметьте их, и правки пойдут только в него",
    ),
  },
  {
    id: "reticle-counters",
    label: tr("Счётчики"),
    icon: <TextT />,
    shortcut: "4",
    note: tr("Патроны, урон и перезарядка у прицела"),
    hint: tr(
      "Раскройте строку счётчика — в кадре его можно перетащить; любая правка включает его",
    ),
  },
];

const sniperTools = () => [
  {
    id: "sniper",
    label: tr("Оптика"),
    icon: <Scan />,
    shortcut: "1",
    note: tr("Из чего состоит прицел снайперки, цвет и готовые виды"),
    hint: tr("Выберите вид — части встанут сами, а цвета останутся вашими"),
  },
  {
    id: "sniper-lens",
    label: tr("Линза и отметки"),
    icon: <Eye />,
    shortcut: "2",
    note: tr("Чёрные края, отметки игры, поворот сетки, перелив"),
    hint: tr(
      "«Хевик» и «Снайперка» в углу кадра показывают отметки каждой оптики",
    ),
  },
  {
    id: "reticle-counters",
    label: tr("Счётчики"),
    icon: <CirclesThree />,
    shortcut: "3",
    note: tr("Патроны, урон и перезарядка у прицела"),
    hint: tr(
      "Раскройте строку счётчика — в кадре его можно перетащить; любая правка включает его",
    ),
  },
];

/* Вкладки, на которых кадр показывает попадание и анимацию. */
const SHOW_TABS = new Set(["reticle-show", "sniper-lens"]);

export default function ReticleCustomizerV1({
  project,
  activeModuleId,
  ordinary,
  sniper,
  dirty,
  canUndo,
  canRedo,
  /* «Мои работы» и коды — от студии (workshop-studio/studio-works.js). */
  works,
  onModuleChange,
  onPatch,
  onUndo,
  onRedo,
  onApply,
  /* Надпись занятой кнопки, пока работа ждёт очереди или ставится: очередь применения общая на всё окно, и знает о ней студия. */
  applyBusy = "",
  /* Ход записи для заливки «Применить» (`useWorkshopApplyButton`). */
  applyMeter = null,
  applyHint = "",
  onCancel,
  onReset,
}) {
  useTr();
  const language = useUiLanguage();
  /* Работа из части «Прицел на снайперку» (`authorFile.scopeOnly`): ставит только оптику автора, вкладки «Обычный» у неё нет. */
  const scopeOnly = sniper?.authorFile?.scopeOnly === true;
  const kind =
    scopeOnly || activeModuleId === "sniper-scope" ? "sniper" : "ordinary";
  const authorScope = kind === "sniper" && Boolean(sniper?.authorFile);
  const authorFile = useSniperAuthorFile(
    authorScope ? sniper.authorFile : null,
  );
  /* Проигрыватель не исполнил файл — помнится для этого файла, новый файл пробует заново. */
  const [failedAuthorKey, setFailedAuthorKey] = useState("");
  const authorPlayFailed =
    Boolean(authorFile.key) && failedAuthorKey === authorFile.key;
  /* Выбранный вариант помнится, пока редактор открыт и после; у снайперского прицела вариантов нет. */
  const [rememberedVariant, setVariantId] = useRememberedState(
    "reticle:variant",
    SHARED_VARIANT,
  );
  const variants = useMemo(() => reticleVariants(ordinary), [ordinary]);
  const variant =
    (kind === "ordinary" &&
      variants.find((item) => item.id === rememberedVariant)) ||
    variants[0];
  /* Настройки в границах контракта. Считаются заново только на правку: от этого объекта зависит рисунок сцены, плиток и разбора. */
  const raw = kind === "sniper" ? sniper : variant.config;
  const config = useMemo(
    () =>
      kind === "sniper"
        ? normalizeSniperReticle(raw)
        : normalizeOrdinaryReticle(raw),
    [kind, raw],
  );
  const styleId =
    kind === "sniper" ? sniperStyleOf(config) : ordinaryStyleOf(config);

  const tools = useMemo(
    () =>
      authorScope
        ? [authorTool()]
        : kind === "sniper"
          ? sniperTools()
          : ordinaryTools(),
    /* язык окна: подписи инструментов собираются заново */
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [authorScope, kind, language],
  );
  /* язык окна: строка органов собирается заново */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const guide = useMemo(() => reticleGuide(), [language]);
  /* Взятая вкладка помнится одна на оба вида (`reticle:tool`, как у прежнего вида): прежний инструмент (`lines`, `ammo`) ведёт в свою вкладку. */
  const [remembered, setTool] = useRememberedState("reticle:tool", "styles");
  const tool = authorScope ? AUTHOR_TOOL : reticleV1Section(remembered, kind);

  /* Как смотреть — не часть работы: в проект не пишется. */
  const [state, setState] = useState("plain");
  const [hit, setHit] = useState(false);
  const [scope, setScope] = useState("heavy");
  const [views, setViews] = useState({ ordinary: "zoom", sniper: "screen" });
  /* Раскрытая строка «Счётчиков»: кадр показывает и тянет именно её счётчик. */
  const [counterRow, setCounterRow] = useState("ammo");
  const toGameView = () =>
    setViews((current) => ({ ...current, [kind]: "game" }));
  const onCounterRow = (id) => {
    setCounterRow(id || "");
    /* Счётчик стоит где угодно на экране — кадр показывает экран целиком. */
    if (id === "ammo" || id === "damage") toGameView();
  };
  /*
   * Прицел без стволов (п. 13 альфы 154): строки вкладки «Оружие» на другой вкладке не смонтированы, поэтому обязательный выбор
   * объявлен ещё и на уровне редактора (`V1RequiredOffscreen`, v1-core f4ccaa6409): «Применить» с любой вкладки открывает
   * «Оружие», раскрывает строку и показывает место; молча применить пустой прицел нельзя.
   */
  const weaponsTool = tools.some((item) => item.id === "reticle-weapons");
  const weaponsMissing =
    weaponsTool &&
    variants.some((item) => !item.everything && item.weapons.length === 0);
  const onToolStudio = (next) => {
    setTool(next);
    if (
      next === "reticle-counters" &&
      (counterRow === "ammo" || counterRow === "damage")
    )
      toGameView();
  };
  /* Счётчик в кадре стреляют из его панели: состояние живёт в самом слое. Индикатор перезарядки — так же. */
  const damageLayer = useRef(null);
  const reloadLayer = useRef(null);

  /* Счётчик патронов: один на все стволы, в модуле обычного прицела. Любая его настройка включает его (`editAmmoCounter`). */
  const ammo = useMemo(
    () => normalizeAmmoCounter(ordinary?.ammo),
    [ordinary?.ammo],
  );
  const patchAmmo = (change, label, property) =>
    onPatch(
      { ammo: editAmmoCounter(ammo, change) },
      label,
      `ammo:${property}`,
      "crosshair",
    );
  /* Счётчик урона: там же и по тем же правилам. Сервер не выбран — окно идёт за проектом приложения, как и «Применить». */
  const [appProject] = useProject();
  const damage = useMemo(
    () =>
      normalizeDamageCounter(
        damageCounterForProject(ordinary?.damageCounter, appProject),
      ),
    [ordinary?.damageCounter, appProject],
  );
  const patchDamage = (change, label, property) =>
    onPatch(
      { damageCounter: editDamageCounter(damage, change) },
      label,
      `damage:${property}`,
      "crosshair",
    );
  /* Индикатор перезарядки: там же и по тем же правилам. */
  const reload = useMemo(
    () => normalizeReloadIndicator(ordinary?.reloadIndicator),
    [ordinary?.reloadIndicator],
  );
  const patchReload = (change, label, property) =>
    onPatch(
      { reloadIndicator: editReloadIndicator(reload, change) },
      label,
      `reload:${property}`,
      "crosshair",
    );
  /* Анимация прицела: одна на оба вида, в модуле обычного. Правка пишет поле целиком — компилятор зажимает значения в границы контракта. */
  const animation = useMemo(
    () => normalizeReticleAnimation(ordinary?.animation),
    [ordinary?.animation],
  );
  const patchAnimation = (next, label, property) =>
    onPatch({ animation: next }, label, `animation:${property}`, "crosshair");
  const animating = SHOW_TABS.has(tool);
  const animationPreview = useReticleAnimationPreview({
    animation,
    shimmer: animating && animation.shimmer,
  });

  const workActions = useWorkActions({
    kind: "reticle",
    onNotice: (text, tone) => works?.notify?.(text, tone),
    linkedName: works?.linkedName,
    onSave: works?.save,
    onCopy: works?.copy,
    onOpen: works?.open,
  });

  /* Правка взятого: выбранного варианта; у снайперки и первого варианта — самого модуля. */
  const patch = (values, label, property = "") => {
    if (kind !== "ordinary" || variant.everything)
      return onPatch(values, label, property);
    return onPatch(
      variantLookPatch(ordinary, variant.id, values),
      `${label} · ${variantTitle(variants, variant.id)}`,
      `variant:${variant.id}:${property}`,
    );
  };
  const set = useFieldPatch(kind, patch);
  const applyStyle = (item) =>
    patch(item.values, `${tr("Вид прицела")}: ${tr(item.label)}`, "style");
  const applyPreset = (item) =>
    patch(
      reticlePresetConfig(kind, item),
      `${tr("Готовый прицел")}: ${tr(item.label)}`,
      "preset",
    );

  /* Что лежит в проекте у слоёв — для «правлено» и «Вернуть как было». */
  const layerState = { config, animation, ammo, damage, reload };
  /** «Вернуть как было» одной строки: значения по умолчанию по её полям, в то место проекта, где они лежат. */
  const resetLayer = (id, label) => {
    const { source, values } = reticleV1ResetValues(kind, id);
    if (source === "config") return patch(values, label, `reset:${id}`);
    if (source === "animation")
      return patchAnimation({ ...animation, ...values }, label, `reset:${id}`);
    if (source === "ammo") return patchAmmo(values, label, `reset:${id}`);
    if (source === "damage") return patchDamage(values, label, `reset:${id}`);
    return patchReload(values, label, `reset:${id}`);
  };
  /** «Вернуть всё» вкладки: у обычного прицела — одной правкой модуля; у оптики поля сетки и общее (анимация, счётчики) лежат в двух модулях. */
  const resetSection = (section) => {
    /* Счётчики лежат в модуле обычного прицела и у оптики: их слои — слои обычного вида. */
    const grouped = reticleV1ResetSection(
      section === "reticle-counters" ? "ordinary" : kind,
      section,
    );
    if (!reticleV1HasWrites(grouped)) return;
    const label = tr("Вернуть всё");
    const common = {};
    if (Object.keys(grouped.animation).length)
      common.animation = { ...animation, ...grouped.animation };
    if (grouped.ammo) common.ammo = editAmmoCounter(ammo, grouped.ammo);
    if (grouped.damage)
      common.damageCounter = editDamageCounter(damage, grouped.damage);
    if (grouped.reload)
      common.reloadIndicator = editReloadIndicator(reload, grouped.reload);
    const hasConfig = Object.keys(grouped.config).length > 0;
    if (kind === "ordinary") {
      const look = hasConfig
        ? variant.everything
          ? grouped.config
          : variantLookPatch(ordinary, variant.id, grouped.config)
        : {};
      onPatch({ ...common, ...look }, label, `reset:${section}`, "crosshair");
      return;
    }
    if (hasConfig) onPatch(grouped.config, label, `reset:${section}`);
    if (Object.keys(common).length)
      onPatch(common, label, `reset:${section}:common`, "crosshair");
  };

  /* Варианты прицела на оружие (вкладка «Оружие»). */
  const addVariant = () => {
    const { id, patch: added } = addVariantPatch(ordinary, config);
    onPatch(added, tr("Новый прицел"), "variants");
    setVariantId(id);
  };
  const removeVariant = (id) => {
    onPatch(removeVariantPatch(ordinary, id), tr("Прицел убран"), "variants");
    if (id === variant.id) setVariantId(SHARED_VARIANT);
  };
  const toggleWeapons = (id, weapons, on) =>
    onPatch(
      variantWeaponsPatch(ordinary, id, weapons, on),
      tr("Оружие прицела"),
      `variant:${id}:weapons`,
    );
  /** «Применить прицел 1 ко всему оружию»: убрать остальные прицелы разом — стволы возвращаются к первому. Та же правка, что убрать каждый. */
  const removeOtherVariants = () => {
    let merged = {};
    let module = ordinary;
    for (const item of variants) {
      if (item.everything) continue;
      const removed = removeVariantPatch(module, item.id);
      merged = { ...merged, ...removed };
      module = { ...module, ...removed };
    }
    onPatch(merged, tr("Прицелы убраны"), "variants");
    setVariantId(SHARED_VARIANT);
  };

  /* Счётчик урона считает ствол выбранного варианта; у первого — ходовой (`previewWeapon`). */
  const damageWeapon = previewWeapon(kind, variant.weapons[0] || "", scope);
  const damageSample = previewDamage(damage, damageWeapon);

  /* Всё, что нужно вкладкам. */
  const s = {
    kind,
    config,
    styleId,
    state: layerState,
    set,
    patch,
    resetLayer,
    resetSection,
    applyStyle,
    applyPreset,
    variants,
    variant,
    setVariantId,
    variantName: (id) => variantTitle(variants, id),
    ordinary,
    addVariant,
    removeVariant,
    toggleWeapons,
    removeOtherVariants,
    animation,
    patchAnimation,
    animationPreview,
    hit,
    setHit,
    ammo,
    patchAmmo,
    damage,
    patchDamage,
    damageSample,
    damageLayer,
    reload,
    patchReload,
    reloadLayer,
    counterRow,
    onCounterRow,
    onPatch,
  };

  return (
    <EditorShell
      className="fx-editor reticle-editor"
      title={tr("Мастерская прицела")}
      status={`${project.name} · ${dirty ? tr("Есть изменения") : tr("Сохранено")}`}
      backLabel={tr("Назад в мастерскую")}
      onBack={onCancel}
      tools={tools}
      tool={tool}
      onTool={onToolStudio}
      guide={guide}
      guideKey="reticle"
      selection="none"
      actions={
        <EditorActions
          onUndo={onUndo}
          canUndo={canUndo}
          onRedo={onRedo}
          canRedo={canRedo}
          more={[
            ...workActions.items,
            /* У оптики автора сбрасывать нечего: сброс стёр бы ссылку на файл и подменил оптику нарисованной. */
            ...(authorScope
              ? []
              : [
                  {
                    value: "reset",
                    label: tr("Сбросить"),
                    icon: <ArrowCounterClockwise />,
                  },
                ]),
          ]}
          onMore={(action) => {
            if (workActions.handle(action)) return;
            if (action === "reset") onReset(kind);
          }}
          /* Одно нажатие на весь путь в игру: работа сохраняется и встаёт в очередь применения, а её ход виден на экране «В процессе». */
          apply={{
            label: tr("Применить"),
            title: applyHint || tr("Поставить прицел в GTA V Legacy"),
            busy: applyBusy,
            meter: applyMeter,
            onClick: onApply,
          }}
        />
      }
      /* Тип прицела — вкладками в шапке, как сервер у арены (владелец, 10.10.2026). */
      tabs={
        scopeOnly ? null : (
          <PageTabs
            className="reticle-mode-tabs"
            role="tablist"
            label={tr("Тип прицела")}
            value={kind}
            onChange={(next) =>
              onModuleChange(next === "sniper" ? "sniper-scope" : "crosshair")
            }
            options={[
              { value: "ordinary", label: tr("Обычный"), icon: <Crosshair /> },
              { value: "sniper", label: tr("Снайперский"), icon: <Scan /> },
            ]}
          />
        )
      }
      inspector={
        authorScope ? (
          <SniperAuthorPanel
            state={authorFile.state}
            playFailed={authorPlayFailed}
          />
        ) : (
          <div
            className="fx-inspector reticle-inspector-v1"
            data-section={tool}
            data-kind={kind}
          >
            <V1RequiredOffscreen
              missing={weaponsMissing}
              reveal={() => setTool("reticle-weapons")}
            />
            {tool === "reticle-show" ? (
              <ReticleShowV1 key="show" s={s} />
            ) : tool === "reticle-weapons" ? (
              <ReticleWeaponsV1 key="weapons" s={s} />
            ) : tool === "reticle-counters" ? (
              <ReticleCountersV1 key="counters" s={s} />
            ) : tool === "sniper-lens" ? (
              <SniperLensV1 key="lens" s={s} />
            ) : kind === "sniper" ? (
              <SniperOpticsV1 key="sniper" s={s} />
            ) : (
              <ReticleLooksV1 key="reticle" s={s} />
            )}
          </div>
        )
      }
    >
      {authorScope ? (
        <SniperAuthorStage
          key={authorFile.key}
          gfx={authorFile.state === "ready" ? authorFile.gfx : null}
          onFail={() => setFailedAuthorKey(authorFile.key)}
        />
      ) : (
        <ReticleStage
          kind={kind}
          config={config}
          view={views[kind]}
          onView={(view) =>
            setViews((current) => ({ ...current, [kind]: view }))
          }
          state={state}
          onState={setState}
          /* Отметка попадания в кадре — пока открыта вкладка, где её показывают. */
          hit={hit && SHOW_TABS.has(tool)}
          scope={scope}
          onScope={setScope}
          ammo={ammo}
          ammoEditing={
            tool === "reticle-counters" && counterRow === "ammo" && ammo.enabled
          }
          onAmmoMove={(point) =>
            patchAmmo(point, tr("Счётчик патронов: место"), "position")
          }
          damage={damage}
          damageEditing={
            tool === "reticle-counters" &&
            counterRow === "damage" &&
            damage.enabled
          }
          damageHit={damageSample}
          damageRef={damageLayer}
          onDamageMove={(point) =>
            patchDamage(point, tr("Счётчик урона: место"), "position")
          }
          reload={
            tool === "reticle-counters" &&
            counterRow === "reload" &&
            reload.enabled
              ? reload
              : null
          }
          reloadRef={reloadLayer}
          onReloadMove={(point) =>
            patchReload(point, tr("Перезарядка: место"), "position")
          }
          animation={animating ? animationPreview : null}
        />
      )}
      {workActions.dialogs}
    </EditorShell>
  );
}
