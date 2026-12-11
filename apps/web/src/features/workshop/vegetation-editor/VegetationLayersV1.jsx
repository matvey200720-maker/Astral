/*
 * «Растительность» в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/vegetation/V1*.png`). Прежняя панель (`VegetationInspector` с рейкой и вкладкой «Шаблоны») не
 * тронута: этот вид включает `workshopV1Enabled()` у входа в `VegetationStudio`.
 *
 * Слои: «Всё сразу» (времена года плитками, листва и кусты одним цветом), «Листва» — вся листва (готовые виды плитками, цвет,
 * густота и облик цвета; это листва игры: «⋯ → Скрыть» — деревья без листвы), «В разнобой» (строка-слой), кусты; «Виды
 * деревьев» — строка на вид со снимком его дерева и своим цветом; «Деревья» — замена и засаженность, модели (строка-слой),
 * листопад и гирлянды (живут здесь, отдельной плитки у них нет); «Трава и цветы» — трава по миру (готовые виды травы
 * плитками) и цветы (это цветы игры: «⋯ → Скрыть» — без цветов). Тела сложных строк — прежние разделы
 * (`VegetationInspector` с инструментом строки, панель деревьев `useTreesEditor`), как у таймциклов. Открытая строка
 * выбирает прежний инструмент (`VEGETATION_ROW_TOOL`): кадр сам ставит дуб, куст, луг, карту районов, траву или деревья
 * листопада и гирлянд. Растительность в кадре — вид целиком: кадр её не подсвечивает (`selection="none"`).
 */

import {
  matchingVegetationPreset,
  normalizeVegetationProject,
  varietyActive,
} from "@modovik/climb-contract/recolor/vegetation";
import { normalizeColourEffect } from "@modovik/climb-contract/recolor/colour-effects";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import {
  Leaf,
  Mountains,
  Palette,
  Plus,
  Seal,
  Shuffle,
  Sparkle,
  Tree,
} from "../../../components/ui/icons.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Field,
  V1Fine,
  V1Gallery,
  V1Group,
  V1Layers,
  V1ResetBar,
  V1Row,
} from "../../../components/ui/v1/index.js";
import { V1HelpRow, v1ItemAction } from "../v1-world/row-parts-v1.jsx";
import ColourEffectField from "../colour-effects/ColourEffectField.jsx";
import SpeciesArt from "./SpeciesArt.jsx";
import VegetationInspector from "./VegetationInspector.jsx";
import {
  GRASS,
  GrassArt,
  LEAVES,
  SEASONS,
  grassZone,
  useGrassReady,
} from "./VegetationPresets.jsx";
import {
  SPECIES_GROUPS,
  SPECIES_SWATCHES,
  speciesChoices,
} from "./VegetationWorldFields.jsx";
import {
  LEAF_SWATCHES,
  TREE_DIRECTION_LABELS,
  foliageHint,
  percentText,
} from "./vegetation-text.js";
import { tr, useTr } from "../../../locales/ui.js";

/* Строка → прежний инструмент: он ставит кадр (дуб, куст, луг, карту, траву, деревья листопада и гирлянд). */
export const VEGETATION_ROW_TOOL = Object.freeze({
  all: "templates",
  foliage: "foliage",
  variety: "variety",
  bushes: "bushes",
  forest: "forest",
  improved: "improved",
  leaffall: "leaffall",
  garlands: "garlands",
  grass: "sandy",
  flowers: "flowers",
});

/** Строка вида дерева: `species-<вид>`; прежний инструмент у неё — «Листва» с этим видом в кадре. */
export const speciesOfRow = (row) =>
  typeof row === "string" && row.startsWith("species-")
    ? row.slice("species-".length)
    : null;
export const vegetationToolOfRow = (row) =>
  speciesOfRow(row) ? "foliage" : VEGETATION_ROW_TOOL[row] || null;

/** Какую строку открыть при входе: строка прежнего инструмента. */
export function vegetationRowOfTool(tool) {
  if (tool === "sandy") return "grass";
  if (tool === "templates") return "all";
  return VEGETATION_ROW_TOOL[tool] ? tool : "foliage";
}

/* Квадрат цвета в миниатюре строки. */
const CHIP = Object.freeze({ display: "block", width: "100%", height: "100%" });
const FRESH = normalizeVegetationProject({});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const solid = (look, colour) =>
  normalizeColourEffect({ ...look, mode: "solid", colour });

/* Готовые виды — плитки галереи: значок, у травы — лист травы зоны, когда он прочитан. */
const presetItems = (presets, icon, picture = null) =>
  presets.map((preset) => {
    const image = picture ? picture(preset) : null;
    return {
      id: preset.id,
      label: tr(preset.label),
      title: tr(preset.description),
      image: image || undefined,
      icon: image ? undefined : icon,
    };
  });

function FoliageBody({ project, presetProject, onPatch, onPreset }) {
  useTr();
  const trees = project.trees;
  const byPalette = varietyActive(project.variety) && project.variety.trees;
  const current = matchingVegetationPreset(presetProject);
  return (
    <>
      {byPalette ? (
        <p className="fx-hint">
          {tr("Сейчас цвет деревьев задаёт «В разнобой»")}.{" "}
          {tr(
            "«Цвет листвы» не действует, а свой цвет вида побеждает палитру у своего вида.",
          )}
        </p>
      ) : null}
      <V1Gallery
        label={tr("Готовые виды листвы")}
        own={{
          label: tr("Свой цвет"),
          onClick: () =>
            onPatch(
              "trees",
              {
                tint: true,
                look: solid(
                  trees.look,
                  normalizeColourEffect(trees.look).colour,
                ),
              },
              tr("Свой цвет листвы"),
            ),
        }}
        items={presetItems(LEAVES, <Leaf aria-hidden="true" />)}
        value={LEAVES.some((preset) => preset.id === current) ? current : null}
        onChange={(id) => {
          const preset = LEAVES.find((item) => item.id === id);
          if (preset) onPreset(preset);
        }}
      />
      {byPalette ? null : (
        <V1Field label={tr("Цвет")}>
          <ColorSwatches
            label={tr("Цвет листвы")}
            colours={LEAF_SWATCHES}
            auto="Как в игре"
            value={trees.tint ? normalizeColourEffect(trees.look).colour : null}
            onChange={(colour) =>
              colour
                ? onPatch(
                    "trees",
                    { tint: true, look: solid(trees.look, colour) },
                    tr("Свой цвет листвы"),
                  )
                : onPatch("trees", { tint: false }, tr("Листва как в игре"))
            }
          />
        </V1Field>
      )}
      <V1Fine count={trees.tint && !byPalette ? 2 : 1} columns={1} defaultOpen>
        <Slider
          label={tr("Густота листвы")}
          value={trees.foliage}
          min={0}
          max={100}
          step={5}
          format={percentText}
          editable
          onChange={(foliage) =>
            onPatch("trees", { foliage }, "Густота листвы")
          }
        />
        {trees.tint && !byPalette ? (
          <V1Field wide>
            <ColourEffectField
              label={tr("Цвет листвы")}
              value={trees.look}
              swatches={LEAF_SWATCHES}
              directionLabels={TREE_DIRECTION_LABELS}
              onChange={(look, step) => onPatch("trees", { look }, step)}
            />
          </V1Field>
        ) : null}
      </V1Fine>
      <p className="fx-hint">{foliageHint(trees.foliage)}</p>
      <p className="fx-hint">
        {tr(
          "Полупрозрачной листвы у GTA нет: «прозрачность» здесь — густота, доля листьев, которые остаются.",
        )}
      </p>
    </>
  );
}

function GrassBody({
  project,
  presetProject,
  zone,
  onZone,
  onPatch,
  onPreset,
}) {
  useTr();
  const ready = useGrassReady();
  const current = matchingVegetationPreset(presetProject);
  return (
    <>
      <V1Gallery
        label={tr("Готовые виды травы")}
        items={presetItems(GRASS, <Mountains aria-hidden="true" />, (preset) =>
          ready[grassZone(preset)] ? <GrassArt preset={preset} /> : null,
        )}
        value={GRASS.some((preset) => preset.id === current) ? current : null}
        onChange={(id) => {
          const preset = GRASS.find((item) => item.id === id);
          if (preset) onPreset(preset);
        }}
      />
      <VegetationInspector
        tool="sandy"
        project={project}
        zone={zone}
        onZone={onZone}
        onPatch={onPatch}
      />
    </>
  );
}

export default function VegetationLayersV1({
  project,
  presetProject = project,
  open,
  onOpen,
  onPatch,
  onCommit,
  onPreset,
  zone,
  onZone,
  treesInspector = null,
  treeRow = "",
  installed = null,
  onResetAll,
}) {
  useTr();
  const { trees, bushes, variety, improved, flowers, sandy } = project;
  /* Стоят ли модели деревьев в игре — по записи последнего «Применить» (`installed` — работа из неё или `null`). */
  const treesInGame = Boolean(installed?.improved?.enabled);
  const colours = trees.species || {};
  const shownSpecies = speciesChoices(colours);
  const species = SPECIES_GROUPS.filter((item) =>
    shownSpecies.includes(item.id),
  );
  const current = matchingVegetationPreset(presetProject);
  const leafColour = normalizeColourEffect(trees.look).colour;
  const oneColour =
    trees.tint &&
    normalizeColourEffect(trees.look).mode === "solid" &&
    bushes.mode === "foliage"
      ? leafColour
      : null;
  const foliageChanged = trees.tint || trees.foliage !== FRESH.trees.foliage;
  const bushesChanged = !same(bushes, FRESH.bushes);
  const forestChanged =
    !same(project.forest, FRESH.forest) ||
    !same(project.density, FRESH.density);
  const flowersChanged = flowers.mode !== FRESH.flowers.mode;
  const grassChanged = sandy.enabled;
  const speciesChanged = species.filter((item) => colours[item.ids[0]]).length;
  const changed =
    [
      foliageChanged,
      variety.enabled,
      bushesChanged,
      forestChanged,
      improved.enabled,
      flowersChanged,
      grassChanged,
    ].filter(Boolean).length + speciesChanged;
  /* Тело строки — прежний раздел по инструменту строки (как у таймциклов). */
  const panel = (tool) => (
    <VegetationInspector
      tool={tool}
      project={project}
      presetProject={presetProject}
      onPatch={onPatch}
      onPreset={onPreset}
    />
  );
  const setSpecies = (item, value, label) => {
    const next = { ...colours };
    for (const id of item.ids)
      if (value) next[id] = value;
      else delete next[id];
    onPatch("trees", { species: next }, label);
  };

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed ? onResetAll : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Времена года · Листва и кусты одним цветом")}
        applied={SEASONS.some((preset) => preset.id === current)}
      >
        <V1Gallery
          label={tr("Времена года")}
          items={presetItems(SEASONS, <Tree aria-hidden="true" />)}
          value={
            SEASONS.some((preset) => preset.id === current) ? current : null
          }
          onChange={(id) => {
            const preset = SEASONS.find((item) => item.id === id);
            if (preset) onPreset(preset);
          }}
        />
        <V1Field label={tr("Листва и кусты одним цветом")}>
          <ColorSwatches
            label={tr("Цвет листвы и кустов")}
            colours={LEAF_SWATCHES}
            auto="Как в игре"
            value={oneColour}
            onChange={(colour) =>
              onCommit(
                (currentProject) => ({
                  ...currentProject,
                  trees: colour
                    ? {
                        ...currentProject.trees,
                        tint: true,
                        look: solid(currentProject.trees.look, colour),
                      }
                    : { ...currentProject.trees, tint: false },
                  bushes: { ...currentProject.bushes, mode: "foliage" },
                }),
                tr("Листва и кусты одним цветом"),
              )
            }
          />
        </V1Field>
      </V1AllAtOnce>
      <V1Divider />

      <V1Group title={tr("Листва")}>
        <V1Row
          id="foliage"
          title={tr("Вся листва")}
          meta={tr("Готовые виды · цвет и эффект · густота")}
          thumb={
            trees.tint ? (
              <span style={{ ...CHIP, background: leafColour }} />
            ) : (
              <Leaf aria-hidden="true" />
            )
          }
          swatch={trees.tint ? leafColour : null}
          changed={foliageChanged}
          state={trees.foliage === 0 ? "hidden" : null}
          menu={{
            stock: true,
            hidden: trees.foliage === 0,
            onColor: () => onOpen("foliage"),
            onReset: foliageChanged
              ? () =>
                  onPatch(
                    "trees",
                    { tint: false, foliage: FRESH.trees.foliage },
                    tr("Листва как в игре"),
                  )
              : undefined,
            onHide: () =>
              onPatch("trees", { foliage: 0 }, tr("Деревья без листвы")),
            onShow: () =>
              onPatch("trees", { foliage: 100 }, tr("Листва на месте")),
          }}
        >
          <FoliageBody
            project={project}
            presetProject={presetProject}
            onPatch={onPatch}
            onPreset={onPreset}
          />
        </V1Row>
        {variety.enabled ? (
          <V1HelpRow
            id="variety"
            title={tr("В разнобой")}
            meta={tr("Готовые палитры · до трёх цветов · доли")}
            thumb={<Palette aria-hidden="true" />}
            changed
            menu={{
              onRemove: () =>
                onPatch(
                  "variety",
                  { enabled: false },
                  tr("Деревья одного цвета"),
                ),
            }}
          >
            {panel("variety")}
          </V1HelpRow>
        ) : null}
        <V1HelpRow
          id="bushes"
          title={tr("Кусты")}
          meta={tr("Большие кусты и изгороди")}
          thumb={<Seal aria-hidden="true" />}
          swatch={
            bushes.mode === "colour"
              ? normalizeColourEffect(bushes.look).colour
              : null
          }
          changed={bushesChanged}
          menu={{
            onColor: () => {
              if (bushes.mode !== "colour")
                onPatch("bushes", { mode: "colour" }, tr("Свой цвет кустов"));
              onOpen("bushes");
            },
            onReset: bushesChanged
              ? () =>
                  onPatch(
                    "bushes",
                    { ...FRESH.bushes },
                    tr("Кусты как у листвы"),
                  )
              : undefined,
          }}
        >
          {panel("bushes")}
        </V1HelpRow>
        {variety.enabled ? null : (
          <V1AddRow
            icon={<Plus aria-hidden="true" />}
            label={tr("В разнобой")}
            onClick={() => {
              onPatch("variety", { enabled: true }, tr("Деревья в разнобой"));
              onOpen("variety");
            }}
          />
        )}
      </V1Group>

      {species.length ? (
        <V1Group title={tr("Виды деревьев")}>
          {species.map((item) => {
            const colour = colours[item.ids[0]] || null;
            const id = `species-${item.id}`;
            return (
              <V1Row
                key={item.id}
                id={id}
                title={tr(item.label)}
                meta={colour ? tr("Свой цвет") : tr("Как у всей листвы")}
                thumb={<SpeciesArt species={item.id} project={presetProject} />}
                swatch={colour}
                changed={Boolean(colour)}
                menu={{
                  onColor: () => onOpen(id),
                  onReset: colour
                    ? () => setSpecies(item, null, `${item.label}: цвет листвы`)
                    : undefined,
                }}
              >
                <V1Field label={tr("Цвет вида")}>
                  <ColorSwatches
                    label={tr("Цвет вида")}
                    colours={SPECIES_SWATCHES}
                    auto="Как у всей листвы"
                    value={colour}
                    onChange={(value) =>
                      setSpecies(
                        item,
                        value,
                        value
                          ? `Цвет: ${item.label.toLowerCase()}`
                          : `${item.label}: цвет листвы`,
                      )
                    }
                  />
                </V1Field>
                <p className="fx-hint">
                  {tr("Вблизи и вдали — одним цветом; густота — общая.")}
                </p>
              </V1Row>
            );
          })}
        </V1Group>
      ) : null}

      <V1Group title={tr("Деревья")}>
        <V1HelpRow
          id="forest"
          title={tr("Замена деревьев и засаженность")}
          meta={tr("Виды в смесь · районы · сколько сажать")}
          thumb={<Shuffle aria-hidden="true" />}
          changed={forestChanged}
          menu={{
            onReset: forestChanged
              ? () =>
                  onCommit(
                    (currentProject) => ({
                      ...currentProject,
                      forest: { ...FRESH.forest },
                      density: { ...FRESH.density },
                    }),
                    tr("Деревья как в игре"),
                  )
              : undefined,
          }}
        >
          {panel("forest")}
        </V1HelpRow>
        {/* Строка-вещь (п. 14): «Установить» / «Снять» в шапке (action каркаса), плашка — состояние; нажатие на строку — дерево
            мода в кадре, без раскрытия. */}
        <V1Row
          id="improved"
          title={tr("Модели деревьев")}
          meta={tr("Реалистичные деревья")}
          thumb={<Tree aria-hidden="true" />}
          changed={treesInGame !== improved.enabled}
          tooltip={`${tr("Реалистичные деревья")} — ${tr(
            "Встроены в Astral, искать ничего не нужно. Встают вместо деревьев игры и красятся вместе с листвой.",
          )}`}
          onPick={() => onOpen("improved")}
          action={v1ItemAction({
            installed: treesInGame,
            wanted: improved.enabled,
            onChange: (on) => {
              onPatch(
                "improved",
                { enabled: on },
                on ? tr("Реалистичные деревья") : tr("Модели игры"),
              );
              onOpen("improved");
            },
          })}
        />
        <V1HelpRow
          id="leaffall"
          title={tr("Листопад")}
          meta={tr("Форма и цвет листьев · как и когда сыплется")}
          thumb={<Leaf aria-hidden="true" />}
        >
          {/* Тело есть всегда: без него строка не раскрывается. Панель деревьев приходит, когда открытая строка взяла инструмент. */}
          {treeRow === "leaffall" && treesInspector ? (
            treesInspector
          ) : (
            <p className="fx-hint">
              {tr(
                "Какие листья падают с деревьев, какого цвета, как быстро и как густо — для всех, для группы или для одного дерева",
              )}
            </p>
          )}
        </V1HelpRow>
        <V1HelpRow
          id="garlands"
          title={tr("Гирлянды")}
          meta={tr("Вид · цвет огоньков · где висит")}
          thumb={<Sparkle aria-hidden="true" />}
        >
          {treeRow === "garlands" && treesInspector ? (
            treesInspector
          ) : (
            <p className="fx-hint">
              {tr(
                "Гирлянда на дереве: вид, цвет огоньков, свечение, где висит — для всех, для группы или для одного дерева",
              )}
            </p>
          )}
        </V1HelpRow>
      </V1Group>

      <V1Group title={tr("Трава и цветы")}>
        <V1HelpRow
          id="grass"
          title={tr("Трава по миру")}
          meta={tr("За городом · в городе · готовые виды травы")}
          thumb={<Mountains aria-hidden="true" />}
          changed={grassChanged}
          menu={{
            onReset: grassChanged
              ? () =>
                  onPatch("sandy", { enabled: false }, tr("Трава как в игре"))
              : undefined,
          }}
        >
          <GrassBody
            project={project}
            presetProject={presetProject}
            zone={zone}
            onZone={onZone}
            onPatch={onPatch}
            onPreset={onPreset}
          />
        </V1HelpRow>
        <V1HelpRow
          id="flowers"
          title={tr("Цветы")}
          meta={tr("Виды цветов · доля · где")}
          thumb={<Sparkle aria-hidden="true" />}
          changed={flowersChanged}
          state={flowers.mode === "none" ? "hidden" : null}
          menu={{
            stock: true,
            hidden: flowers.mode === "none",
            onReset:
              flowers.mode === "add"
                ? () =>
                    onPatch("flowers", { mode: "game" }, tr("Цветы как в игре"))
                : undefined,
            onHide: () =>
              onPatch("flowers", { mode: "none" }, tr("Без цветов")),
            onShow: () =>
              onPatch("flowers", { mode: "game" }, tr("Цветы как в игре")),
          }}
        >
          {panel("flowers")}
        </V1HelpRow>
      </V1Group>
    </V1Layers>
  );
}
