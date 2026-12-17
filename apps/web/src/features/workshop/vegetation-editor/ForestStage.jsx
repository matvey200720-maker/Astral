/*
 * Кадр вкладки «Деревья»: «Засаженность вживую» (задача 14.12.2026).
 *
 * Над картой районов теперь — участок настоящей карты (`PlantingPatch.jsx`), на котором ползунок «Сколько сажать» сразу
 * сажает и убирает деревья. Карта остаётся: врезкой в углу кадра — щелчок по району показывает его участок, кольцо на ней
 * стоит там, откуда взят кадр. Район можно выбрать и кнопками над кадром (клавиатура, читалка). Нет собранных участков
 * (описи пусты: файлы ещё не выложены) — кадр прежний, одна карта на весь кадр.
 *
 * Сцена участка едет отдельным куском (`lazy`): окно, где вкладку «Деревья» не открывали, её ни не читает, ни не держит.
 */

import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import {
  VEGETATION_AREAS,
  VEGETATION_WORLD,
} from "@modovik/climb-contract/recolor/vegetation";
import {
  VEGETATION_PATCHES,
  vegetationPatchReady,
} from "@modovik/climb-contract/recolor/vegetation-patches";
import { StageBusy } from "../../../components/ui/StageOverlay.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import { useRememberedState } from "../../../section-memory.js";
import { tr, useTr } from "../../../locales/ui.js";
import { trFill } from "../../../locales/tr-fill.js";
import AreaMap from "./AreaMap.jsx";

const PlantingPatch = lazy(() => import("./PlantingPatch.jsx"));

const AREA_LABELS = new Map(
  VEGETATION_AREAS.map((area) => [area.id, area.label]),
);

/* Район по умолчанию, когда ни один из выбранных не собран: при 100 % новых деревьев там больше всего в кадре (113 в радиусе 100 м, у пустыни 58; подсчёт
   по расстановке участков, 14.12.2026) и земля лёгкая (131 лист против 372 у пустыни). */
const DEFAULT_PATCH = "paleto";

/* Кнопки районов над кадром — те, где при 100 % новых деревьев в кадре больше всего (в круге 100 м, по расстановке участков
   15.12.2026: Палето 113, Хармони 110, Татавиам 105, Лос-Сантос 99, Грейпсид 89, Ратон 70); остальные три (Чумаш 81, Пустыня 58,
   Вайнвуд 52) — щелчком по карте-врезке; выбранный участок вне ряда встаёт в его конец. Порядок — от самого наглядного. */
const BUTTON_PATCHES = Object.freeze([
  "paleto",
  "city",
  "harmony",
  "tataviam",
  "grapeseed",
  "zancudo",
]);

/* Короткие имена на кнопках; полное имя района — в подсказке. Перевод — в месте отрисовки (до смены языка здесь всё ещё ru). */
const SHORT_LABELS = new Map([
  ["city", "Лос-Сантос"],
  ["vinewood", "Вайнвуд"],
  ["chumash", "Чумаш"],
  ["tataviam", "Татавиам"],
  ["harmony", "Хармони"],
  ["zancudo", "Ратон"],
  ["desert", "Пустыня"],
  ["grapeseed", "Грейпсид"],
  ["paleto", "Палето"],
]);

/* Районы, чьи участки собраны (опись `inventory/vegetation-patches.js`); пусто — кадр прежний. */
function readyPatches() {
  return VEGETATION_PATCHES.map((place) =>
    vegetationPatchReady(place.id),
  ).filter(Boolean);
}

/**
 * Состояние кадра участка для вкладки «Деревья»: какой район показан, сколько новых деревьев стоит, прочитались ли листы
 * игры, собирается ли кадр. Район по умолчанию — Палето, если он выбран под «Где сажать» или «Деревья», иначе первый из выбранных, что имеет участок,
 * иначе Палето (там новые деревья видны лучше всего); выбор человека помнится.
 */
export function useForestPatch(project) {
  const [remembered, setRemembered] = useRememberedState(
    "vegetation:patch-area",
    "",
  );
  const ready = useMemo(readyPatches, []);
  const [state, setState] = useState({ ready: false, added: 0, plants: 0 });
  const [real, setReal] = useState(false);
  const [busy, setBusy] = useState(false);
  const chosen = [...project.density.areas, ...project.forest.areas];
  const patch =
    ready.find((place) => place.id === remembered) ||
    ready.find(
      (place) => place.id === DEFAULT_PATCH && chosen.includes(place.id),
    ) ||
    ready.find((place) => chosen.includes(place.id)) ||
    ready.find((place) => place.id === DEFAULT_PATCH) ||
    ready[0] ||
    null;
  const setArea = useCallback(
    (area) => {
      if (ready.some((place) => place.id === area)) setRemembered(area);
    },
    [ready, setRemembered],
  );
  const onState = useCallback(
    (next) =>
      setState((was) =>
        was.ready === next.ready &&
        was.added === next.added &&
        was.plants === next.plants
          ? was
          : next,
      ),
    [],
  );
  const onReal = useCallback(
    (value) => setReal((was) => (was === value ? was : value)),
    [],
  );
  const onBusy = useCallback(
    (value) => setBusy((was) => (was === value ? was : Boolean(value))),
    [],
  );
  return { patch, ready, setArea, state, onState, real, onReal, busy, onBusy };
}

/* Кадр прежний: одна карта районов на весь кадр. */
function MapOnly({ project }) {
  return (
    <div className="model-stage-frame vegetation-map-frame">
      <AreaMap
        areas={[
          ...new Set([
            ...(project.forest.enabled ? project.forest.areas : []),
            ...(project.density.value ? project.density.areas : []),
          ]),
        ]}
        planting={project.density.value ? project.density : null}
        label={tr(
          "Карта растительности штата: районы, где деревья станут видами из смеси или встанут гуще",
        )}
      />
    </div>
  );
}

/** Кадр вкладки: участок с картой-врезкой или, пока участков нет, одна карта. */
export function ForestFrame({ project, forest, onCamera = null }) {
  useTr();
  const { patch } = forest;
  if (!patch) return <MapOnly project={project} />;
  const grid = VEGETATION_WORLD.grid;
  const shown = [
    ...new Set([
      ...(project.forest.enabled ? project.forest.areas : []),
      ...(project.density.value ? project.density.areas : []),
    ]),
  ];
  return (
    <>
      <Suspense fallback={<StageBusy busy />}>
        <PlantingPatch
          project={project}
          area={patch.id}
          onReal={forest.onReal}
          onState={forest.onState}
          onBusy={forest.onBusy}
          onCamera={onCamera}
          label={tr(
            "Участок карты с деревьями: ползунок «Сколько сажать» сажает и убирает деревья на глазах. Стрелки — повернуть, плюс и минус — приблизить, правая кнопка — полёт.",
          )}
        />
      </Suspense>
      <div
        className="vegetation-patch-inset"
        style={
          grid ? { aspectRatio: `${grid.cols} / ${grid.rows}` } : undefined
        }
      >
        <AreaMap
          areas={shown}
          focus={{ area: patch.id, point: patch.centre }}
          onPick={forest.setArea}
          label={tr(
            "Карта районов: щёлкните по району, чтобы показать его участок",
          )}
        />
      </div>
    </>
  );
}

/** Органы кадра: кнопки районов (какой участок карты в кадре) и сколько новых деревьев стоит в нём. */
export function ForestBar({ forest }) {
  useTr();
  const { patch, ready, state } = forest;
  if (!patch) return null;
  const present = new Set(ready.map((place) => place.id));
  const ids = BUTTON_PATCHES.filter((id) => present.has(id));
  if (!ids.includes(patch.id)) ids.push(patch.id);
  const options = ids.map((id) => ({
    value: id,
    id: `vegetation-patch-${id}`,
    label: tr(SHORT_LABELS.get(id) || AREA_LABELS.get(id) || id),
    title: tr(AREA_LABELS.get(id) || id),
  }));
  return (
    <>
      <div className="vegetation-patch-areas">
        <SegmentedControl
          size="sm"
          label={tr("Участок карты")}
          options={options}
          value={patch.id}
          onChange={forest.setArea}
        />
      </div>
      {state.ready ? (
        <span className="vegetation-patch-count" role="status">
          {trFill("Новых деревьев: {0}", state.added)}
        </span>
      ) : null}
    </>
  );
}

/** Строки состояния кадра участка — в панели редактора. Пустые не рисуются. */
export function forestPatchNotes(project, forest) {
  const { patch, state, real } = forest;
  if (!patch) return null;
  const label = tr(AREA_LABELS.get(patch.id) || patch.id);
  const where = trFill(
    "Участок «{0}» — кусок карты вашей GTA V: земля, дороги и дома как в игре, деревья — настоящие модели на тех местах, куда их поставит установка.",
    label,
  );
  const leaf = real
    ? ""
    : tr(
        "Игра не подключена: земля и модели идут средним цветом, листья не прочитаны.",
      );
  const lonely =
    project.density.value && !project.density.areas.includes(patch.id)
      ? trFill(
          "«{0}» не выбран в «Где сажать»: здесь деревья останутся как в игре.",
          label,
        )
      : "";
  const count =
    state.ready && project.density.value
      ? trFill(
          "На участке при {0} %: новых деревьев — {1}.",
          project.density.value,
          state.added,
        )
      : "";
  const beds =
    project.density.value && project.density.medians
      ? tr("Клумбы на полосах в кадре не показаны.")
      : "";
  return [
    { text: where },
    { text: leaf, warn: !real },
    { text: lonely },
    { text: count },
    { text: beds },
  ];
}
