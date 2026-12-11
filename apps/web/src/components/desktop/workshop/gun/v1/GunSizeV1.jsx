/*
 * «Размер и материал» студии оружия в варианте 1 (только альфа). Эталон — `.local/design-1031/gear/weapon-size/V1*.png`.
 *
 * Сверху «Весь пак» — один размер на все стволы пака (у ствола в ганпаке). Ниже по отдельности: «Размер» — плитки 50–200 % и ползунок,
 * «Как в игре» сбрасывает всё; «Материал» — штатный, стекло, рентген, цвет и свечение, непрозрачность, «?»; «Своя модель» — своя .glb
 * вместо штатной: «По штатному», вердикт, длина, повороты, сдвиги, штатный магазин. Правки — теми же обработчиками, что у прежней
 * панели «Размер и материал» (`panelOf("size").props.model`).
 */
import { useState } from "react";
import {
  MODEL_GLOW,
  MODEL_MATERIAL_OPACITY,
  createGunProject,
  normalizeModelScale,
  projectOwnFit,
} from "@modovik/gun-studio";
import Button from "../../../../ui/Button.jsx";
import ColorField from "../../../../ui/ColorField.jsx";
import SegmentedControl from "../../../../ui/SegmentedControl.jsx";
import Slider from "../../../../ui/Slider.jsx";
import {
  ArrowCounterClockwise,
  Cube,
  UploadSimple,
} from "../../../../ui/icons.jsx";
import SectionHeading from "../../../../../features/workshop/section-help.jsx";
import {
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Field,
  V1Gallery,
  V1Help,
  V1Layers,
  V1Row,
} from "../../../../ui/v1/index.js";
import { tr, useTr } from "../../../../../locales/ui.js";
import { readGunDraft, writeGunDraft } from "../gun-drafts.js";
import { fill, trKey } from "../gun-copy.js";
import { studioProfile } from "../studio-profiles.js";
import GunOwnModelPanel from "../panels/GunOwnModelPanel.jsx";

/* Плитки размера: подписи — как у владельца на V1 (`weapon-size/V1.png`). */
export const GUN_SIZE_STEPS = Object.freeze([
  { value: 0.5, label: trKey("Мини") },
  { value: 0.8, label: trKey("Компакт") },
  { value: 1, label: trKey("Как в игре") },
  { value: 1.2, label: trKey("Крупнее") },
  { value: 1.5, label: trKey("Крупный") },
  { value: 2, label: trKey("Двойной") },
]);

const MATERIALS = [
  { value: "standard", label: trKey("Штатный") },
  { value: "glass", label: trKey("Стекло") },
  { value: "xray", label: trKey("Рентген") },
];

const MATERIAL_NOTES = {
  standard: trKey(
    "Шейдеры Rockstar. Ниже 100 % непрозрачности ствол переходит на прозрачный шейдер игры, которым сделаны стёкла прицелов.",
  ),
  glass: trKey(
    "Шейдер стёкол игры: ствол отражает небо и свет и просвечивает. Цвет — оттенок стекла, непрозрачность — насколько стекло плотное.",
  ),
  xray: trKey(
    "Светящийся полупрозрачный шейдер игры: контуры деталей светятся цветом рентгена, плоскости просвечивают. Свечение видно и ночью.",
  ),
};

const SWATCHES = {
  glass: ["#cfe8ff", "#ffffff", "#bff5d8", "#ffd9f2", "#fff1b8", "#d7c9ff"],
  xray: ["#59d6ff", "#7dff9b", "#ff5ad6", "#ffd24a", "#ff6a3d", "#ffffff"],
};

const percentOf = (value) => Math.round(value * 100);

/* Картинка плитки размера — снимок ствола (полка мастерской, иначе иконка игры), уменьшенный в той же доле, что и ствол. */
function SizeShot({ image, scale }) {
  if (!image) return <Cube weight="duotone" aria-hidden="true" />;
  return (
    <span
      className="gun-v1-size-shot"
      style={{ "--gun-v1-scale": String(scale) }}
    >
      <img
        src={image}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
      />
    </span>
  );
}

function sizeTiles(image) {
  return GUN_SIZE_STEPS.map((step) => {
    const name = `${tr(step.label)} · ${percentOf(step.value)} %`;
    return {
      id: String(step.value),
      label: name,
      title: name,
      image: <SizeShot image={image} scale={step.value} />,
    };
  });
}

const stepOf = (scale) => {
  const found = GUN_SIZE_STEPS.find(
    (step) => Math.abs(step.value - scale) < 0.005,
  );
  return found ? String(found.value) : undefined;
};

/* Размер остальных стволов пака — в их черновики (тот же черновик, что откроет редактор и доска пака); своя .glb размера не держит. */
function scaleOtherGuns(pack, value) {
  const profile = studioProfile("weapon");
  const next = normalizeModelScale(value);
  for (const slot of pack.slots) {
    if (slot === pack.slotId) continue;
    const project =
      readGunDraft(slot, undefined, pack.draftsKey) ||
      createGunProject({ name: profile.slotName(slot), modelId: "" });
    if (projectOwnFit(project.ownFit)) continue;
    writeGunDraft(
      slot,
      { ...project, modelScale: next },
      undefined,
      pack.draftsKey,
    );
  }
}

export default function GunSizeV1({
  panelOf,
  image,
  slotName,
  pack,
  onUploadModel,
}) {
  useTr();
  const sizeProps = panelOf("size")?.props || {};
  const model = sizeProps.model || null;
  const own = sizeProps.own || null;
  const [open, setOpen] = useState(own ? "own" : "size");
  const [fineOpen, setFineOpen] = useState(true);
  const [allScale, setAllScale] = useState(null);
  const scale = model ? model.scale : 1;
  const material = model?.material || "standard";
  const sizable = Boolean(model?.onScale);
  const manyGuns = Boolean(pack && pack.slots.length > 1 && sizable);
  const shownAll = allScale ?? scale;
  const scaleAll = (value) => {
    setAllScale(value);
    model.onScale(value);
    scaleOtherGuns(pack, value);
  };
  const tiles = sizeTiles(image);
  const resetShape = model && !model.standard ? model.onReset : null;
  return (
    <V1Layers open={open} onOpenChange={(id) => setOpen(id)}>
      {manyGuns ? (
        <V1AllAtOnce
          title={tr("Весь пак")}
          summary={tr("одна величина на все стволы пака")}
          applied={allScale !== null}
        >
          <V1Gallery
            label={tr("Размер у всех стволов")}
            note={fill(tr("стволов в паке: {n}"), { n: pack.slots.length })}
            items={tiles}
            value={stepOf(shownAll)}
            onChange={(id) => scaleAll(Number(id))}
          />
          <Slider
            label={tr("Размер у всех")}
            value={percentOf(shownAll)}
            min={50}
            max={200}
            unit="%"
            onChange={(value) => scaleAll(value / 100)}
          />
          <SectionHeading
            help={tr(
              "Своя модель .glb размера не держит: её подгоняют в строке «Своя модель» её ствола.",
            )}
          />
        </V1AllAtOnce>
      ) : null}
      {manyGuns ? <V1Divider /> : null}
      {/* Строка, которая ничего не даёт сделать, не показывается (альфа 155, п. 8): у модели без размера строки «Размер» нет. */}
      {sizable ? (
        <V1Row
          id="size"
          title={tr("Размер")}
          meta={
            sizable
              ? fill(tr("{n} % от штатного"), { n: percentOf(scale) })
              : tr("у этой модели размер в игру не едет")
          }
          thumb={image || null}
          changed={sizable && Math.abs(scale - 1) > 0.005}
          menu={{
            onReset:
              sizable && Math.abs(scale - 1) > 0.005
                ? () => model.onScale(1)
                : null,
          }}
        >
          {sizable ? (
            <>
              <V1Gallery
                label={tr("Размер")}
                note={tr("ствол и магазин растут вокруг рукояти")}
                own={{
                  label: tr("Свой размер"),
                  title: tr("Свой размер — ползунком ниже"),
                  onClick: () => setFineOpen(true),
                }}
                items={tiles}
                value={stepOf(scale)}
                onChange={(id) => model.onScale(Number(id))}
              />
              <V1Fine open={fineOpen} onOpenChange={setFineOpen}>
                <Slider
                  label={tr("Размер")}
                  value={percentOf(scale)}
                  min={50}
                  max={200}
                  unit="%"
                  onChange={(value) => model.onScale(value / 100)}
                />
                <V1Field
                  label={tr("Как в игре")}
                  note={tr("сброс размера, материала, прозрачности и цвета")}
                >
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<ArrowCounterClockwise />}
                    disabled={!resetShape}
                    onClick={resetShape || undefined}
                  >
                    {tr("Как в игре")}
                  </Button>
                </V1Field>
                {model.scaleOnly ? (
                  <SectionHeading
                    help={tr(
                      "Размер уедет в игру вместе со скином: ствол и магазин растут вокруг рукояти. Материал и прозрачность пока правятся только у ствола из игры.",
                    )}
                  />
                ) : null}
              </V1Fine>
            </>
          ) : null}
        </V1Row>
      ) : null}
      {/* Материал — только у ствола из игры; у пака и скина каталога строка была бы одним текстом (п. 8). */}
      {model && !model.scaleOnly && model.onMaterial ? (
        <MaterialRow model={model} material={material} image={image} />
      ) : null}
      <V1Row
        id="own"
        title={tr("Своя модель")}
        meta={
          own
            ? fill(tr("своя .glb вместо «{name}»"), { name: slotName || "" })
            : fill(tr("загрузить свою .glb вместо «{name}»"), {
                name: slotName || "",
              })
        }
        thumb={image || null}
        changed={Boolean(own)}
        menu={{ onReset: own ? own.onAuto : null }}
      >
        {own ? (
          <GunOwnModelPanel own={own} magazineEye />
        ) : (
          <div className="gun-v1-own-empty">
            <Button
              variant="secondary"
              size="sm"
              icon={<UploadSimple />}
              onClick={onUploadModel}
            >
              {tr("Загрузить .glb")}
            </Button>
            {/* «?» — в строке действия, а не отдельным абзацем (альфа 155, п. 9). */}
            <V1Help
              text={tr(
                "Своя модель .glb встаёт вместо штатного ствола: рука держит её за рукоять штатного, выстрел вылетает из его дула.",
              )}
            />
          </div>
        )}
      </V1Row>
    </V1Layers>
  );
}

/**
 * Поля материала: штатный, стекло, рентген, цвет, непрозрачность и свечение, «?» — у строки «Материал» ствола и во «Всё сразу» ганпака
 * (там они пишут черновик каждого ствола игры). `opacity` — доля 0,1–1, `tint` — цвет, с которым материал встанет в игре.
 */
export function MaterialFields({
  material,
  opacity,
  tint,
  glow,
  note = "",
  onMaterial,
  onOpacity,
  onTint,
  onGlow,
}) {
  useTr();
  const help = [
    tr(MATERIAL_NOTES[material]),
    material !== "standard" && opacity === 1
      ? fill(tr("Совет: стеклу идёт {glass} %, рентгену — {xray} %."), {
          glass: percentOf(MODEL_MATERIAL_OPACITY.glass),
          xray: percentOf(MODEL_MATERIAL_OPACITY.xray),
        })
      : "",
    note,
  ].filter(Boolean);
  return (
    <>
      <V1Field label={tr("Материал")}>
        <SegmentedControl
          label={tr("Материал")}
          size="sm"
          options={MATERIALS.map((item) => ({
            ...item,
            label: tr(item.label),
          }))}
          value={material}
          onChange={onMaterial}
        />
      </V1Field>
      {material !== "standard" ? (
        <ColorField
          label={material === "glass" ? tr("Цвет стекла") : tr("Цвет рентгена")}
          value={tint}
          swatches={SWATCHES[material]}
          onChange={onTint}
        />
      ) : null}
      <V1Fine defaultOpen>
        <Slider
          label={tr("Непрозрачность")}
          value={percentOf(opacity)}
          min={10}
          max={100}
          unit="%"
          onChange={(value) => onOpacity(value / 100)}
        />
        {material === "xray" ? (
          <Slider
            label={tr("Свечение")}
            value={glow}
            min={MODEL_GLOW.min}
            max={MODEL_GLOW.max}
            step={0.1}
            onChange={onGlow}
          />
        ) : null}
        <SectionHeading help={help} />
      </V1Fine>
    </>
  );
}

/** Подпись материала строки: «Стекло · непрозрачность 35 %». */
export const materialMeta = (material, opacity) =>
  fill(tr("{material} · непрозрачность {n} %"), {
    material: tr(
      (MATERIALS.find((item) => item.value === material) || MATERIALS[0]).label,
    ),
    n: percentOf(opacity),
  });

/* Материал — у ствола из игры, чья модель едет в игру целиком; у ствола пака и скина каталога в игру едет только размер. */
function MaterialRow({ model, material, image }) {
  const full = Boolean(model && !model.scaleOnly && model.onMaterial);
  const opacity = model ? percentOf(model.opacity) : 100;
  const touched = full && (material !== "standard" || opacity !== 100);
  return (
    <V1Row
      id="material"
      title={tr("Материал")}
      meta={
        full
          ? materialMeta(material, model.opacity)
          : tr("у этого ствола в игру едет только размер")
      }
      thumb={image || null}
      swatch={full && material !== "standard" ? model.tint || null : null}
      changed={touched}
      menu={{
        onReset: touched
          ? () => {
              model.onMaterial("standard");
              model.onOpacity(1);
            }
          : null,
      }}
    >
      {full ? (
        <MaterialFields
          material={material}
          opacity={model.opacity}
          tint={model.tint}
          glow={model.glow}
          note={model.note || ""}
          onMaterial={model.onMaterial}
          onOpacity={model.onOpacity}
          onTint={model.onTint}
          onGlow={model.onGlow}
        />
      ) : null}
    </V1Row>
  );
}
