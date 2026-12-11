import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { COMBO_BONES, COMBO_LIMITS } from "@modovik/clothing/combo";
import {
  Eye,
  EyeSlash,
  PencilSimple,
  Stack,
  Trash,
} from "../../../../../ui/icons.jsx";
import Button from "../../../../../ui/Button.jsx";
import SegmentedControl from "../../../../../ui/SegmentedControl.jsx";
import Slider from "../../../../../ui/Slider.jsx";
import TextField from "../../../../../ui/TextField.jsx";
import {
  V1AddRow,
  V1Divider,
  V1Field,
  V1Fine,
  V1Gallery,
  V1Row,
} from "../../../../../ui/v1/index.js";
import { tr, useTr } from "../../../../../../locales/ui.js";
import { clothingComboAvailable, desktopHost } from "../../../../../../api.js";
import { applyClothingComboWork } from "../../../../../../features/workshop/install-queue/tasks/clothing-combo.js";
import { writeOutfitChoice } from "../wear-outfit.js";
import { catalogItemWear, catalogPackageOf } from "../../clothing-models.js";
import {
  COMBO_EXTRA_MAX,
  comboBlocker,
  comboPlaceAllowed,
  comboTargetAllowed,
  comboRequest,
  comboRows,
  defaultComboName,
  readComboDraft,
  writeComboDraft,
} from "./combo-draft.js";
import "./wear-combo.css";

const ClothingInstallDialog = lazy(
  () => import("../../../../catalog/ClothingInstallDialog.jsx"),
);

/*
 * Склейка в строке места мастерской одежды V1 (задача владельца 10.12.2026: «несколько своих вещей на одну вещь игры», только альфа).
 *
 * Строка склейки — под расцветкой надетой вещи: имя («А + Б» по умолчанию), на какую вещь игры, детали строками внутри — у каждой глаз
 * (в склейку или нет), карандаш (настройки), корзинка (убрать; у основы корзинки нет — основа это надетая вещь места). У детали —
 * «По телу / На кость», кость, сдвиг, поворот и размер в «Тонкой настройке»; «⋯ → Вернуть как было» сбрасывает её положение.
 * «+ Вещь в склейку» открывает галерею: «Загрузить своё» (.glb) первой плиткой, дальше вещи каталога того же пола.
 *
 * Ставит Desktop (`applyClothingComboWork`, очередь мастерской); без V1 моста нет (`preload.cjs`), и строки нет совсем.
 */

const PICK_SHOWN = 48;
const HEAD_PROPS = new Set(["p_head", "p_eyes", "p_ears"]);
/* Подписи костей — словами словаря; порядок — как в скелете. */
const BONE_WORDS = Object.freeze({
  head: "Голова",
  neck: "Шея",
  chest: "Грудь",
  spine: "Спина",
  belly: "Живот",
  pelvis: "Таз",
  l_clavicle: "Левая ключица",
  r_clavicle: "Правая ключица",
  l_upperarm: "Левое плечо",
  r_upperarm: "Правое плечо",
  l_forearm: "Левое предплечье",
  r_forearm: "Правое предплечье",
  l_hand: "Левая кисть",
  r_hand: "Правая кисть",
  l_thigh: "Левое бедро",
  r_thigh: "Правое бедро",
  l_calf: "Левая голень",
  r_calf: "Правая голень",
  l_foot: "Левая стопа",
  r_foot: "Правая стопа",
});
const boneWord = (id) => tr(BONE_WORDS[id] || BONE_WORDS.head);

const cmText = (value) => `${Math.round(value * 1000) / 10}`;
const degText = (value) => `${Math.round(value)}`;
const AXES = ["X", "Y", "Z"];

function partMeta(row) {
  const from = row.base
    ? tr("Надетая вещь")
    : row.source === "glb"
      ? tr("Своя модель")
      : tr("Из каталога");
  const how =
    row.mode === "bone"
      ? tr("на кость: {bone}").replace("{bone}", boneWord(row.bone))
      : tr("по телу");
  return `${from} · ${how}`;
}

/* Настройки детали: привязка, кость, «Тонкая настройка». Своя модель и аксессуар головы — только на кости. */
function PartSettings({ row, onChange }) {
  useTr();
  const boneOnly = row.source === "glb" || Boolean(row.prop);
  const set = (patch) => onChange({ ...row, ...patch });
  const setAxis = (field, at, value) =>
    set({
      [field]: row[field].map((item, index) => (index === at ? value : item)),
    });
  return (
    <div className="wear-combo-part">
      <SegmentedControl
        label={tr("Как держится деталь")}
        size="sm"
        value={boneOnly ? "bone" : row.mode}
        disabled={boneOnly}
        options={[
          { value: "skin", label: tr("По телу") },
          { value: "bone", label: tr("На кость") },
        ]}
        onChange={(mode) => set({ mode })}
      />
      {(boneOnly || row.mode === "bone") && (
        <V1Field label={tr("Кость")} value={boneWord(row.bone)} wide>
          <select
            className="wear-combo-bone"
            value={row.bone}
            aria-label={tr("Кость")}
            onChange={(event) => set({ bone: event.target.value })}
          >
            {COMBO_BONES.map((bone) => (
              <option key={bone.id} value={bone.id}>
                {boneWord(bone.id)}
              </option>
            ))}
          </select>
        </V1Field>
      )}
      <V1Fine count={7}>
        {AXES.map((axis, at) => (
          <Slider
            key={`offset-${axis}`}
            label={`${tr("Сдвиг")} ${axis}`}
            value={row.offset[at]}
            min={-COMBO_LIMITS.maxOffset}
            max={COMBO_LIMITS.maxOffset}
            step={0.005}
            unit={` ${tr("см")}`}
            format={cmText}
            onChange={(value) => setAxis("offset", at, value)}
          />
        ))}
        {AXES.map((axis, at) => (
          <Slider
            key={`rotation-${axis}`}
            label={`${tr("Поворот")} ${axis}`}
            value={row.rotation[at]}
            min={-COMBO_LIMITS.maxRotation}
            max={COMBO_LIMITS.maxRotation}
            step={1}
            unit="°"
            format={degText}
            onChange={(value) => setAxis("rotation", at, value)}
          />
        ))}
        <Slider
          label={tr("Размер")}
          value={row.scale}
          min={COMBO_LIMITS.minScale}
          max={COMBO_LIMITS.maxScale}
          step={0.01}
          unit="×"
          onChange={(scale) => set({ scale })}
        />
      </V1Fine>
    </div>
  );
}

/**
 * Строка склейки места. `wornId` — надетая вещь (`catalog:<id>` — основа склейки), `place` — выбор места из окна комплекта
 * (`{ key, choice }`), `row` — ключ строки места (`wear-rows.js`: у места с несколькими заменами черновик у каждой свой), `catalogItems` — вещи каталога (`clothingCatalogItems`), `mods` — моды каталога для окна выбора вещи игры.
 */
export default function WearComboRows({
  slot,
  row = slot,
  wornId = "",
  place = null,
  gender = "male",
  catalogItems = [],
  mods = [],
  onNotice = null,
  storage = globalThis.localStorage,
  apply = applyClothingComboWork,
  available = clothingComboAvailable,
}) {
  useTr();
  const [draft, setDraft] = useState(() =>
    readComboDraft(storage, row, gender),
  );
  const [draftOf, setDraftOf] = useState(`${gender}:${row}`);
  const [picking, setPicking] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [chosen, setChosen] = useState(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState("");
  const glbInput = useRef(null);

  /* Другое место или пол — черновик того места. */
  if (draftOf !== `${gender}:${row}`) {
    setDraftOf(`${gender}:${row}`);
    setDraft(readComboDraft(storage, row, gender));
    setChosen(null);
    setPicking(false);
  }

  const baseItem = useMemo(() => {
    const id = String(wornId).startsWith("catalog:")
      ? String(wornId).slice("catalog:".length)
      : "";
    return id
      ? catalogItems.find((item) => String(item.id) === id) || null
      : null;
  }, [wornId, catalogItems]);
  const base = baseItem
    ? {
        id: baseItem.id,
        name: baseItem.name,
        cover: baseItem.cover,
        variant: baseItem.colour || "a",
        prop: HEAD_PROPS.has(baseItem.component) ? baseItem.component : "",
      }
    : null;
  const rows = comboRows(draft, base);
  const where = chosen ? { key: place?.key || "", choice: chosen } : place;
  const target = where?.choice?.targets?.[0] || null;

  /* Вещи каталога для детали: того же пола; аксессуары — только головы (руки Desktop склейкой не вешает). Каталог — всех мест, то есть весь
     раздел модов (ганпаки, мини-карты): в склейку идут только вещи с карточкой одежды. */
  const pickable = useMemo(() => {
    const words = query.trim().toLowerCase();
    return catalogItems
      .filter((item) => item.manifest || item.packageBaseUrl || item.id)
      .filter((item) => item.category || item.component)
      .filter((item) => !item.gender || item.gender === gender)
      .filter(
        (item) =>
          !String(item.component || "").startsWith("p_") ||
          HEAD_PROPS.has(item.component),
      )
      .filter(
        (item) => !words || String(item.name).toLowerCase().includes(words),
      )
      .slice(0, PICK_SHOWN);
  }, [catalogItems, gender, query]);

  if (!available() || !comboPlaceAllowed(slot)) return null;

  const save = (next) => setDraft(writeComboDraft(storage, row, next, gender));
  const changeRow = (row) => {
    if (row.base) return save({ ...draft, baseHidden: row.hidden });
    save({
      ...draft,
      parts: draft.parts.map((part) => (part.key === row.key ? row : part)),
    });
  };
  const dropRow = (row) =>
    save({
      ...draft,
      parts: draft.parts.filter((part) => part.key !== row.key),
    });
  const resetRow = (row) =>
    changeRow({
      ...row,
      offset: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: 1,
      mode: row.source === "glb" || row.prop ? "bone" : "skin",
      bone: "head",
    });
  const full = draft.parts.length >= COMBO_EXTRA_MAX;
  const addPart = (part) => {
    if (full) return;
    const key = `${part.source}:${part.id || part.file}:${Date.now().toString(36)}`;
    save({ ...draft, parts: [...draft.parts, { ...part, key }] });
    setPicking(false);
    setOpen(key);
  };
  const addCatalog = (id) => {
    const item = catalogItems.find((entry) => String(entry.id) === String(id));
    if (!item) return;
    const prop = HEAD_PROPS.has(item.component) ? item.component : "";
    addPart({
      source: "catalog",
      id: item.id,
      name: item.name,
      cover: item.cover,
      variant: item.colour || "a",
      mode: prop ? "bone" : "skin",
      bone: "head",
      ...(prop ? { prop } : {}),
    });
  };
  const addGlb = (files) => {
    const host = desktopHost();
    const file = String(
      host?.pathsForFiles?.(Array.from(files || []))?.[0] || "",
    );
    if (!/\.glb$/i.test(file)) {
      onNotice?.(tr("Нужна своя модель в формате .glb."), "error");
      return;
    }
    addPart({ source: "glb", file, mode: "bone", bone: "head" });
  };

  const blocker = comboBlocker(rows, where);
  const name = draft.name || defaultComboName(rows);
  const install = async () => {
    if (blocker || busy) return;
    setBusy(true);
    try {
      const request = await comboRequest({
        rows,
        name: draft.name,
        place: where,
        packageOf: (row) =>
          catalogPackageOf(
            catalogItems.find((item) => String(item.id) === String(row.id)) || {
              id: row.id,
            },
          ),
      });
      await apply({
        request,
        title: request.name,
        editor: tr("Одежда"),
        coverImage: base?.cover || rows.find((row) => row.cover)?.cover || "",
        notify: (text, tone) => onNotice?.(text, tone),
      });
    } catch (error) {
      onNotice?.(String(error?.message || error), "error");
    } finally {
      setBusy(false);
    }
  };
  const confirmPlace = (choice) => {
    const next = {
      targets: choice.targets || [],
      server: choice.server,
      replace: choice.replace || [],
    };
    setChosen(next);
    /* Выбор места — тот же, что у окна комплекта: переживает закрытие и перезапуск. */
    if (place?.key) writeOutfitChoice(storage, place.key, next);
    setPlacing(false);
  };

  /* Правило показа (ведущая по слову владельца, 11.12.2026: блок у каждой вещи — шум): пока у вещи не выбрана вещь игры — блока нет;
     на вещи игры одна наша вещь — строка-ссылка, она сразу открывает выбор вещи; блок — когда наших вещей две и больше. */
  if (!comboTargetAllowed(target)) return null;
  if (rows.length < COMBO_LIMITS.minParts && !picking)
    return (
      <div className="wear-combo is-link">
        <V1AddRow
          label={tr("+ ещё вещь на эту вещь игры")}
          onClick={() => {
            setPicking(true);
            setOpen("combo");
          }}
        />
      </div>
    );

  return (
    <div className="wear-combo">
      <V1Divider title={tr("Несколько вещей на одной вещи игры")} />
      <V1Row
        id={`combo:${row}`}
        kind="layer"
        title={name || tr("Склейка")}
        meta={
          target
            ? tr("вместо «{item}»").replace(
                "{item}",
                target.name || tr("вещь игры"),
              )
            : tr("вещь игры не выбрана")
        }
        thumb={<Stack aria-hidden="true" />}
        count={rows.filter((row) => !row.hidden).length}
        open={open === "combo" || open.includes(":")}
        onOpenChange={(next) => setOpen(next ? "combo" : "")}
        tools={
          <Button
            variant="ghost"
            size="sm"
            icon={<PencilSimple />}
            title={tr("Изменить склейку")}
            aria-label={tr("Изменить склейку")}
            onClick={() => setOpen(open ? "" : "combo")}
          />
        }
        menu={{
          onReset: () => save({ name: "", parts: [], baseHidden: false }),
        }}
      >
        <div className="wear-combo-body">
          <TextField
            label={tr("Название склейки")}
            value={draft.name}
            placeholder={defaultComboName(rows) || tr("А + Б")}
            maxLength={120}
            onChange={(value) => save({ ...draft, name: value })}
          />
          <V1Field
            label={tr("На вещь игры")}
            value={target ? target.name || tr("выбрана") : tr("не выбрана")}
            wide
          >
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPlacing(true)}
            >
              {target ? tr("Сменить вещь игры") : tr("Выбрать вещь игры")}
            </Button>
          </V1Field>
          {rows.map((row) => (
            <V1Row
              key={row.key}
              id={row.key}
              kind="layer"
              title={row.name}
              meta={partMeta(row)}
              thumb={row.cover || null}
              state={row.hidden ? "hidden" : null}
              open={open === row.key}
              onOpenChange={(next) => setOpen(next ? row.key : "combo")}
              tools={
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={row.hidden ? <EyeSlash /> : <Eye />}
                    title={
                      row.hidden
                        ? tr("Показать в склейке")
                        : tr("Скрыть из склейки")
                    }
                    aria-label={
                      row.hidden
                        ? tr("Показать в склейке")
                        : tr("Скрыть из склейки")
                    }
                    aria-pressed={!row.hidden}
                    onClick={() => changeRow({ ...row, hidden: !row.hidden })}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<PencilSimple />}
                    title={tr("Настроить деталь")}
                    aria-label={tr("Настроить деталь")}
                    onClick={() =>
                      setOpen(open === row.key ? "combo" : row.key)
                    }
                  />
                  {row.base ? null : (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Trash />}
                      title={tr("Убрать из склейки")}
                      aria-label={tr("Убрать из склейки")}
                      onClick={() => dropRow(row)}
                    />
                  )}
                </>
              }
              menu={{ onReset: () => resetRow(row) }}
            >
              <PartSettings row={row} onChange={changeRow} />
            </V1Row>
          ))}
          {picking ? (
            <div className="wear-combo-pick">
              <TextField
                label={tr("Поиск по каталогу")}
                value={query}
                onChange={setQuery}
                placeholder={tr("Название вещи")}
              />
              <V1Gallery
                label={tr("Вещь в склейку")}
                note={pickable.length ? String(pickable.length) : null}
                own={{
                  /* «Своя модель» — вид плитки «Загрузить своё» из `loadKinds()` V1: общая рамка, второй строкой «модель». */
                  label: tr("Своя модель"),
                  title: tr("Своя модель .glb с компьютера — на кость"),
                  onClick: () => glbInput.current?.click(),
                }}
                items={pickable.map((item) => ({
                  id: String(item.id),
                  label: item.name,
                  image: item.cover || "",
                }))}
                onChange={addCatalog}
              />
              <input
                ref={glbInput}
                type="file"
                accept=".glb,model/gltf-binary"
                hidden
                onChange={(event) => {
                  addGlb(event.target.files);
                  event.target.value = "";
                }}
              />
              {/* Выбор открыт строкой-ссылкой, а вещь не нужна — назад к ссылке. */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPicking(false)}
              >
                {tr("Отмена")}
              </Button>
            </div>
          ) : (
            <V1AddRow
              label={
                full ? tr("В склейке уже четыре вещи") : tr("+ Вещь в склейку")
              }
              disabled={full}
              onClick={() => setPicking(true)}
            />
          )}
          <div className="wear-combo-apply">
            <Button
              variant="primary"
              size="sm"
              disabled={Boolean(blocker) || busy}
              title={blocker ? tr(blocker) : undefined}
              onClick={() => void install()}
            >
              {busy ? tr("Собираю…") : tr("Применить склейку")}
            </Button>
            {blocker ? <small>{tr(blocker)}</small> : null}
          </div>
        </div>
      </V1Row>
      {placing && baseItem ? (
        <Suspense fallback={null}>
          <ClothingInstallDialog
            mod={{ id: `work:combo-${row}`, name, tags: [] }}
            mods={mods}
            work={{
              key: `combo:${row}`,
              name,
              cover: base?.cover || "",
              slot,
              wear: catalogItemWear(baseItem),
              base: null,
              names: [baseItem.name].filter(Boolean),
              shape: null,
              own: [],
              tattoo: false,
              selection: null,
              onSelection: () => {},
            }}
            onClose={() => setPlacing(false)}
            onConfirm={confirmPlace}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
