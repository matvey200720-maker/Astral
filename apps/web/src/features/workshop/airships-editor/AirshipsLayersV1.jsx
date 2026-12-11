/*
 * Дирижабли в новом виде мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа; эталон —
 * `.local/design-1031/world/airships/V1*.png`). Прежняя панель (`AirshipsInspector`) не тронута: этот вид включает
 * `workshopV1Enabled()` у входа в `AirshipsStudio`.
 *
 * Слои: «Всё сразу» — готовое небо плитками (бывшие «Шаблоны»), где летают, выше крыш, скорость, дальность; «Дирижабль» —
 * оболочка (цвет, сколько, размер, «Дирижабль игры»), «Полосы» и «Надпись на борту» (как в игре, своя надпись, картинка, без
 * надписи — «⋯ → Скрыть»); «Что ещё летает» — десять своих моделей строками со снимком модели в облике работы: сколько,
 * размер, цвета частей, лого и своя текстура галереями с «+ Своя картинка» первой. Открыть строку — вид встаёт в кадр, как
 * прежний переключатель над кадром. Что правишь — видно и так: выделения нет (`selection="none"` у каркаса).
 */

import {
  EMBLEM_TEXT_LIMIT,
  normalizeEmblemText,
} from "@modovik/climb-contract/recolor/emblems";
import {
  AIRSHIP_AREAS,
  AIRSHIP_DECAL_LABELS,
  AIRSHIP_DECAL_SIZE,
  AIRSHIP_KINDS,
  AIRSHIP_LIMITS,
  AIRSHIP_PRESETS,
  AIRSHIP_SIGN_LABELS,
  AIRSHIP_SKIN_LABELS,
  AIRSHIP_TAGLINE_LIMIT,
  BALLOON_PATTERNS,
  BALLOON_PATTERN_LABELS,
  airshipKind,
  createAirshipsProject,
  matchingAirshipsPreset,
} from "@modovik/climb-contract/recolor/airships";
import ActionRows from "../../../components/ui/ActionRows.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import TextField from "../../../components/ui/TextField.jsx";
import {
  Circle,
  CirclesThree,
  GridFour,
  MapPin,
  Planet,
  Prohibit,
  Rows,
  Spiral,
  TextT,
} from "../../../components/ui/icons.jsx";
import {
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
import {
  AssetPicture,
  useFilePick,
} from "../building-editor/building-v1-bits.jsx";
import { FontControls } from "../emblem/EmblemSection.jsx";
import OutlineControl from "../emblem/OutlineControl.jsx";
import {
  HANGAR_EMBLEM_ACCEPT,
  convertedImageText,
  saveHangarEmblem,
} from "../hangar-editor/hangar-emblem.js";
import StudioPictureButton from "../texture-studio/StudioPictureButton.jsx";
import { useStudioLive } from "../texture-studio/StudioLive.jsx";
import { AirshipKindThumb } from "./AirshipsArt.jsx";
import { airshipStudioSurface } from "./airships-studio.js";
import {
  AIRSHIP_BODY_SWATCHES,
  AIRSHIP_KIND_SWATCHES,
  AIRSHIP_STRIPE_SWATCHES,
  AIRSHIP_TEXT_SWATCHES,
  distanceText,
  metresText,
  percentText,
  skyCountText,
  speedText,
} from "./airships-text.js";
import { trFill } from "../../../locales/tr-fill.js";
import { tr, useTr } from "../../../locales/ui.js";

const DEFAULT = createAirshipsProject();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const FLIGHT_KEYS = Object.freeze([
  "area",
  "altitude",
  "speed",
  "drawDistance",
]);
const OTHER_KINDS = AIRSHIP_KINDS.filter((info) => info.id !== "blimp");

/* Цвета частей своих моделей — те же поля и подписи, что у прежней панели. */
const KIND_FIELDS = Object.freeze({
  dragon: [
    ["colour", "Тело"],
    ["belly", "Брюхо и рога"],
    ["wings", "Крылья и шипы"],
    ["eyes", "Глаза и огонь — светятся"],
  ],
  phoenix: [
    ["colour", "Тело"],
    ["wings", "Крылья и грудь"],
    ["flame", "Огонь перьев — светится"],
  ],
  lantern: [["colour", "Бумага — светится"]],
  ufo: [
    ["colour", "Корпус"],
    ["lights", "Огни — светятся"],
  ],
  whale: [
    ["colour", "Спина"],
    ["belly", "Брюхо"],
    ["spots", "Пятна — светятся"],
  ],
  jellyfish: [
    ["colour", "Купол — светится"],
    ["tentacles", "Щупальца и ленты"],
    ["glow", "Огоньки и изнанка — светятся"],
  ],
  banner: [
    ["banner", "Полотнище"],
    ["colour", "Самолёт"],
    ["wings", "Крылья"],
  ],
  eastern_dragon: [
    ["colour", "Тело"],
    ["belly", "Брюхо, усы и рога"],
    ["mane", "Грива и гребень"],
    ["eyes", "Глаза — светятся"],
  ],
  griffin: [
    ["colour", "Тело льва"],
    ["wings", "Крылья орла"],
    ["head", "Голова орла"],
    ["beak", "Клюв, лапы и глаза — глаза светятся"],
  ],
});
/* Холст «Студии» для своей текстуры — в пропорциях того, что она обтягивает (как у прежней панели). */
const DRAW_SIZES = Object.freeze({
  banner: Object.freeze({ width: 1024, height: 256 }),
  ufo: Object.freeze({ width: 512, height: 512 }),
  lantern: Object.freeze({ width: 512, height: 512 }),
});
const drawSize = (kindId) => DRAW_SIZES[kindId] || { width: 1024, height: 512 };
const PATTERN_ICONS = Object.freeze({
  stripes: Rows,
  rings: CirclesThree,
  checks: GridFour,
  spiral: Spiral,
});
const SIGN_ICONS = Object.freeze({ game: Planet, text: TextT, none: Prohibit });
const icon = (Icon) => (Icon ? <Icon aria-hidden="true" /> : null);

/** Выбор файла своей картинки: сохраняет в хранилище окна и отдаёт `{ asset, name, width, height }`. */
function useImagePick(label, onImage, onNotice) {
  return useFilePick(
    HANGAR_EMBLEM_ACCEPT,
    async (file) => {
      try {
        const { converted, ...saved } = await saveHangarEmblem(file);
        onImage(saved);
        if (converted) onNotice?.(convertedImageText(converted), "info");
      } catch (error) {
        onNotice?.(String(error?.message || error), "error");
      }
    },
    label,
  );
}

/** «Нарисовать в студии» — холст на весь лист места, итог — своя картинка (как у прежней панели). */
function DrawButton({ id, title, size, start, label, onImage, onNotice }) {
  const live = useStudioLive();
  return (
    <StudioPictureButton
      slug={id}
      image={start ? { asset: start } : null}
      onImage={onImage}
      onNotice={onNotice}
      getSurface={() => airshipStudioSurface({ id, title, size, live })}
      label={label}
      caption={tr("Кисть, слои, текст")}
    />
  );
}

/** Надпись своим шрифтом: слова, шрифт, цвет, обводка — общая система надписей. */
function TextBits({ text, edit, onNotice, step }) {
  return (
    <>
      <TextField
        label={tr("Надпись")}
        value={text.value}
        maxLength={EMBLEM_TEXT_LIMIT}
        onChange={(value) => edit.patchText({ value }, `${step}слова`)}
      />
      <FontControls text={text} edit={edit} onNotice={onNotice} />
      <V1Field label={tr("Цвет надписи")}>
        <ColorSwatches
          label={tr("Цвет надписи")}
          colours={AIRSHIP_TEXT_SWATCHES}
          value={text.colour}
          onChange={(colour) =>
            colour && edit.patchText({ colour }, `${step}цвет надписи`)
          }
        />
      </V1Field>
      <OutlineControl
        value={text.outline}
        onChange={(outline) => edit.patchText({ outline }, `${step}обводка`)}
      />
    </>
  );
}

/** Сколько и какого размера — «Тонкая настройка» вида. */
function KindDials({ kindId, item, onFleet, children = null, extra = 0 }) {
  const info = airshipKind(kindId);
  const label = tr(info.label);
  return (
    <V1Fine count={2 + extra} columns={2} defaultOpen>
      <Slider
        label={tr("Сколько в небе")}
        ariaLabel={trFill("Сколько: {0}", label)}
        value={item.count}
        min={0}
        max={info.max}
        step={1}
        onChange={(count) =>
          onFleet(kindId, { count }, `${info.label}: ${skyCountText(count)}`)
        }
      />
      <Slider
        label={tr("Размер")}
        ariaLabel={trFill("Размер: {0}", label)}
        value={item.size}
        min={AIRSHIP_LIMITS.size[0]}
        max={AIRSHIP_LIMITS.size[1]}
        step={5}
        format={percentText}
        hint={trFill(
          "{0}: {1} в длину",
          label,
          metresText((info.length * item.size) / 100),
        )}
        onChange={(size) => onFleet(kindId, { size }, `${info.label}: размер`)}
      />
      {children}
    </V1Fine>
  );
}

/** Тело строки «Дирижабль»: цвет оболочки, дирижабль игры, сколько и размер. */
function BlimpBody({ project, onPatch, onFleet, onOpen }) {
  useTr();
  const blimp = project.blimp;
  const own = blimp.sign !== "game";
  return (
    <>
      {own ? (
        <V1Field label={tr("Цвет оболочки")}>
          <ColorSwatches
            label={tr("Цвет оболочки")}
            colours={AIRSHIP_BODY_SWATCHES}
            value={blimp.body}
            onChange={(body) =>
              body &&
              onPatch({ blimp: { ...blimp, body } }, "Дирижабль: цвет оболочки")
            }
          />
        </V1Field>
      ) : (
        <ActionRows
          actions={[
            {
              id: "own",
              label: tr("Своя надпись и цвета"),
              onClick: () => onOpen("sign"),
            },
          ]}
        />
      )}
      {own ? (
        <V1Field label={tr("Дирижабль игры")}>
          <SegmentedControl
            label={tr("Дирижабль игры")}
            options={[
              { value: "own", label: tr("Тоже в этом облике") },
              { value: "game", label: tr("Как в игре") },
            ]}
            value={project.game ? "own" : "game"}
            onChange={(value) =>
              onPatch(
                { game: value === "own" },
                value === "own"
                  ? "Дирижабль игры — в облике работы"
                  : "Дирижабль игры — как в игре",
              )
            }
          />
        </V1Field>
      ) : null}
      <KindDials
        kindId="blimp"
        item={project.fleet.blimp}
        onFleet={onFleet}
        extra={1}
      >
        <Slider
          label={tr("Видно с расстояния")}
          value={project.drawDistance}
          min={AIRSHIP_LIMITS.drawDistance[0]}
          max={AIRSHIP_LIMITS.drawDistance[1]}
          step={100}
          format={distanceText}
          onChange={(drawDistance) =>
            onPatch({ drawDistance }, "Дальность летающих")
          }
        />
      </KindDials>
    </>
  );
}

/** Тело строки «Надпись на борту»: что на борту галереей, надпись, строка ниже, студия. */
function SignBody({ project, onPatch, onNotice }) {
  useTr();
  const blimp = project.blimp;
  const mode = blimp.sign;
  const patchBlimp = (values, label) =>
    onPatch({ blimp: { ...blimp, ...values } }, label);
  const setImage = (image) =>
    patchBlimp({ sign: "image", image }, "Дирижабль: картинка");
  const file = useImagePick(tr("Картинка на дирижабле"), setImage, onNotice);
  const text = blimp.text;
  const edit = {
    patchText: (values, label) =>
      patchBlimp(
        { sign: "text", text: normalizeEmblemText({ ...text, ...values }) },
        label,
      ),
  };
  const items = [
    ...["game", "text", "none"].map((value) => ({
      id: value,
      label: tr(AIRSHIP_SIGN_LABELS[value]),
      icon: icon(SIGN_ICONS[value]),
    })),
    ...(blimp.image
      ? [
          {
            id: "image",
            label: blimp.image.name || tr("Своя картинка"),
            image: <AssetPicture asset={blimp.image.asset} />,
          },
        ]
      : []),
  ];
  return (
    <>
      {file.node}
      <V1Gallery
        label={tr("Что на борту")}
        own={{
          label: tr("Своя картинка"),
          onClick: file.open,
          disabled: file.busy,
        }}
        items={items}
        value={mode}
        onChange={(next) =>
          patchBlimp(
            { sign: next },
            `Дирижабль: ${AIRSHIP_SIGN_LABELS[next].toLowerCase()}`,
          )
        }
      />
      {mode === "text" ? (
        <TextBits
          text={text}
          edit={edit}
          onNotice={onNotice}
          step="Дирижабль: "
        />
      ) : null}
      {mode === "text" || mode === "image" ? (
        <TextField
          label={tr("Строка ниже")}
          value={blimp.tagline}
          maxLength={AIRSHIP_TAGLINE_LIMIT}
          onChange={(tagline) =>
            patchBlimp({ tagline }, "Дирижабль: строка ниже")
          }
        />
      ) : null}
      <V1Field label={tr("Студия")}>
        <DrawButton
          id="blimp"
          title={tr("Надпись дирижабля")}
          size={{ width: 1024, height: 512 }}
          start={blimp.image?.asset || ""}
          label={tr("Нарисовать в студии")}
          onImage={setImage}
          onNotice={onNotice}
        />
      </V1Field>
    </>
  );
}

/** Тело строки своей модели: сколько и размер, цвета частей, лого и своя текстура галереями. */
function KindBody({ kindId, project, onFleet, onNotice }) {
  useTr();
  const info = airshipKind(kindId);
  const label = tr(info.label);
  const item = project.fleet[kindId];
  const decal = item.decal;
  const skin = item.skin;
  const patchDecal = (values, what) =>
    onFleet(
      kindId,
      { decal: { ...decal, ...values } },
      `${info.label}: ${what}`,
    );
  const setDecal = (image) =>
    patchDecal({ mode: "image", image }, "лого — картинка");
  const setSkin = (image) =>
    onFleet(
      kindId,
      { skin: { mode: "image", image } },
      `${info.label}: своя текстура`,
    );
  const decalFile = useImagePick(`${tr("Лого")}: ${label}`, setDecal, onNotice);
  const skinFile = useImagePick(
    `${tr("Текстура")}: ${label}`,
    setSkin,
    onNotice,
  );
  const edit = {
    patchText: (values, what) =>
      patchDecal(
        {
          mode: "text",
          text: normalizeEmblemText({ ...decal.text, ...values }),
        },
        what.replace(/^Надпись: /, "лого — "),
      ),
  };
  return (
    <>
      {decalFile.node}
      {skinFile.node}
      <KindDials
        kindId={kindId}
        item={item}
        onFleet={onFleet}
        extra={decal.mode !== "none" ? 1 : 0}
      >
        {decal.mode !== "none" ? (
          <Slider
            label={tr("Размер лого")}
            value={decal.size}
            min={AIRSHIP_DECAL_SIZE[0]}
            max={AIRSHIP_DECAL_SIZE[1]}
            step={5}
            format={percentText}
            onChange={(size) => patchDecal({ size }, "размер лого")}
          />
        ) : null}
      </KindDials>
      {kindId === "balloon"
        ? item.colours.map((value, index) => (
            <V1Field key={index} label={trFill("Цвет {0}", index + 1)}>
              <ColorSwatches
                label={trFill("Цвет {0}", index + 1)}
                colours={AIRSHIP_KIND_SWATCHES}
                value={value}
                onChange={(next) =>
                  next &&
                  onFleet(
                    kindId,
                    {
                      colours: item.colours.map((old, at) =>
                        at === index ? next : old,
                      ),
                    },
                    `Воздушный шар: цвет ${index + 1}`,
                  )
                }
              />
            </V1Field>
          ))
        : (KIND_FIELDS[kindId] || []).map(([key, part]) => (
            <V1Field key={key} label={tr(part)}>
              <ColorSwatches
                label={tr(part)}
                colours={AIRSHIP_KIND_SWATCHES}
                value={item[key]}
                onChange={(value) =>
                  value &&
                  onFleet(
                    kindId,
                    { [key]: value },
                    `${info.label}: ${part.toLowerCase()}`,
                  )
                }
              />
            </V1Field>
          ))}
      {kindId === "balloon" ? (
        <V1Gallery
          label={tr("Узор")}
          fit="cover"
          items={BALLOON_PATTERNS.map((pattern) => ({
            id: pattern,
            label: tr(BALLOON_PATTERN_LABELS[pattern]),
            icon: icon(PATTERN_ICONS[pattern]),
          }))}
          value={item.pattern}
          onChange={(pattern) =>
            onFleet(
              kindId,
              { pattern },
              `Воздушный шар: ${BALLOON_PATTERN_LABELS[pattern].toLowerCase()}`,
            )
          }
        />
      ) : null}
      <V1Gallery
        label={tr("Лого на модели")}
        own={{
          label: tr("Своя картинка"),
          onClick: decalFile.open,
          disabled: decalFile.busy,
        }}
        items={[
          {
            id: "none",
            label: tr(AIRSHIP_DECAL_LABELS.none),
            icon: <Prohibit aria-hidden="true" />,
          },
          {
            id: "text",
            label: tr(AIRSHIP_DECAL_LABELS.text),
            icon: <TextT aria-hidden="true" />,
          },
          ...(decal.image
            ? [
                {
                  id: "image",
                  label: decal.image.name || tr("Своя картинка"),
                  image: <AssetPicture asset={decal.image.asset} />,
                },
              ]
            : []),
        ]}
        value={decal.mode}
        onChange={(next) =>
          patchDecal(
            { mode: next },
            `лого — ${AIRSHIP_DECAL_LABELS[next].toLowerCase()}`,
          )
        }
      />
      {decal.mode === "text" ? (
        <TextBits
          text={decal.text}
          edit={edit}
          onNotice={onNotice}
          step="Надпись: "
        />
      ) : null}
      <V1Gallery
        label={tr("Своя текстура")}
        fit="cover"
        own={{
          label: tr("Своя картинка"),
          onClick: skinFile.open,
          disabled: skinFile.busy,
        }}
        items={[
          {
            id: "none",
            label: tr(AIRSHIP_SKIN_LABELS.none),
            icon: <Circle aria-hidden="true" />,
          },
          ...(skin.image
            ? [
                {
                  id: "image",
                  label: skin.image.name || tr("Своя картинка"),
                  image: <AssetPicture asset={skin.image.asset} />,
                },
              ]
            : []),
        ]}
        value={skin.mode}
        onChange={(next) =>
          onFleet(
            kindId,
            { skin: { ...skin, mode: next } },
            `${info.label}: ${AIRSHIP_SKIN_LABELS[next].toLowerCase()}`,
          )
        }
      />
      <V1Field label={tr("Студия")}>
        <DrawButton
          id={`decal-${kindId}`}
          title={`${tr("Лого")} — ${label}`}
          size={{ width: 512, height: 512 }}
          start={decal.image?.asset || ""}
          label={tr("Нарисовать лого")}
          onImage={setDecal}
          onNotice={onNotice}
        />
        <DrawButton
          id={`skin-${kindId}`}
          title={`${tr("Текстура")} — ${label}`}
          size={drawSize(kindId)}
          start={skin.image?.asset || ""}
          label={tr("Нарисовать текстуру")}
          onImage={setSkin}
          onNotice={onNotice}
        />
      </V1Field>
    </>
  );
}

/**
 * Панель слоёв дирижаблей V1.
 * - `project` — нормализованная работа; `thumbs` — работа, переставшая меняться (снимки моделей и плитка готового неба).
 * - `onPatch(values, шаг)` и `onPreset(preset)` — те же правки, что у прежней панели; `onReset()` — «Вернуть всё».
 * - `open` / `onOpen(id | null)` — открытая строка; студия по ней ставит вид в кадр.
 */
export default function AirshipsLayersV1({
  project,
  thumbs = project,
  open,
  onOpen,
  onPatch,
  onPreset,
  onReset,
  onNotice,
}) {
  useTr();
  const blimp = project.blimp;
  const onFleet = (kindId, values, label) =>
    onPatch(
      {
        fleet: {
          ...project.fleet,
          [kindId]: { ...project.fleet[kindId], ...values },
        },
      },
      label,
    );
  const preset = matchingAirshipsPreset(thumbs);
  const flightChanged = FLIGHT_KEYS.some(
    (key) => project[key] !== DEFAULT[key],
  );
  const hullChanged =
    blimp.body !== DEFAULT.blimp.body ||
    project.game !== DEFAULT.game ||
    !same(project.fleet.blimp, DEFAULT.fleet.blimp);
  const stripeChanged = blimp.stripe !== DEFAULT.blimp.stripe;
  const signKeys = ["sign", "text", "image", "tagline"];
  const signChanged = signKeys.some(
    (key) => !same(blimp[key], DEFAULT.blimp[key]),
  );
  const kindChanged = (id) => !same(project.fleet[id], DEFAULT.fleet[id]);
  const changed =
    [flightChanged, hullChanged, stripeChanged, signChanged].filter(Boolean)
      .length + OTHER_KINDS.filter((info) => kindChanged(info.id)).length;
  const own = blimp.sign !== "game";
  const blimpCount = project.fleet.blimp.count;

  return (
    <V1Layers
      title={tr("Слои")}
      open={open}
      onOpenChange={onOpen}
      footer={
        <V1ResetBar
          changed={changed}
          onResetAll={changed ? onReset : undefined}
        />
      }
    >
      <V1AllAtOnce
        summary={tr("Готовое небо · Где летают · Выше крыш · Скорость")}
        applied={flightChanged}
      >
        <V1Gallery
          label={tr("Готовое небо")}
          items={AIRSHIP_PRESETS.map((item) => ({
            id: item.id,
            label: tr(item.label),
            title: tr(item.description),
            icon: <Planet aria-hidden="true" />,
          }))}
          value={preset}
          onChange={(id) => {
            const item = AIRSHIP_PRESETS.find((entry) => entry.id === id);
            if (item) onPreset(item);
          }}
        />
        <V1Gallery
          label={tr("Где летают")}
          items={AIRSHIP_AREAS.map((area) => ({
            id: area.id,
            label: tr(area.label),
            title: tr(area.description),
            icon: <MapPin aria-hidden="true" />,
          }))}
          value={project.area}
          onChange={(area) =>
            onPatch(
              { area },
              `Полёт: ${AIRSHIP_AREAS.find((item) => item.id === area).label.toLowerCase()}`,
            )
          }
        />
        <V1Fine count={2} columns={2} defaultOpen>
          <Slider
            label={tr("Выше крыш")}
            value={project.altitude}
            min={AIRSHIP_LIMITS.altitude[0]}
            max={AIRSHIP_LIMITS.altitude[1]}
            step={5}
            format={metresText}
            onChange={(altitude) => onPatch({ altitude }, "Высота полёта")}
          />
          <Slider
            label={tr("Скорость")}
            value={project.speed}
            min={AIRSHIP_LIMITS.speed[0]}
            max={AIRSHIP_LIMITS.speed[1]}
            step={0.05}
            format={speedText}
            onChange={(speed) => onPatch({ speed }, "Скорость полёта")}
          />
        </V1Fine>
      </V1AllAtOnce>
      <V1Divider />
      <V1Group title={tr("Дирижабль")}>
        <V1Row
          id="blimp"
          title={tr("Дирижабль")}
          meta={
            blimpCount ? trFill("в небе {0}", blimpCount) : tr("в небе пусто")
          }
          thumb={<AirshipKindThumb kindId="blimp" project={thumbs} />}
          swatch={own ? blimp.body : null}
          changed={hullChanged}
          menu={{
            onColor: () => onOpen("blimp"),
            onReset: hullChanged
              ? () =>
                  onPatch(
                    {
                      blimp: { ...blimp, body: DEFAULT.blimp.body },
                      game: DEFAULT.game,
                      fleet: { ...project.fleet, blimp: DEFAULT.fleet.blimp },
                    },
                    tr("Дирижабль как было"),
                  )
              : undefined,
            onRemove: blimpCount
              ? () =>
                  onFleet(
                    "blimp",
                    { count: 0 },
                    `Дирижабль: ${skyCountText(0)}`,
                  )
              : undefined,
          }}
        >
          <BlimpBody
            project={project}
            onPatch={onPatch}
            onFleet={onFleet}
            onOpen={onOpen}
          />
        </V1Row>
        {own ? (
          <V1Row
            id="stripe"
            title={tr("Полосы")}
            meta={tr("Цвет полос")}
            swatch={blimp.stripe}
            changed={stripeChanged}
            menu={{
              onColor: () => onOpen("stripe"),
              onReset: stripeChanged
                ? () =>
                    onPatch(
                      { blimp: { ...blimp, stripe: DEFAULT.blimp.stripe } },
                      tr("Полосы как было"),
                    )
                : undefined,
            }}
          >
            <V1Field label={tr("Цвет полос")}>
              <ColorSwatches
                label={tr("Цвет полос")}
                colours={AIRSHIP_STRIPE_SWATCHES}
                value={blimp.stripe}
                onChange={(stripe) =>
                  stripe &&
                  onPatch(
                    { blimp: { ...blimp, stripe } },
                    "Дирижабль: цвет полос",
                  )
                }
              />
            </V1Field>
          </V1Row>
        ) : null}
        <V1Row
          id="sign"
          title={tr("Надпись на борту")}
          meta={
            blimp.sign === "text" ? (
              <span lang={/[Ѐ-ӿ]/.test(blimp.text.value) ? "ru" : undefined}>
                {blimp.text.value || tr("без слов")}
              </span>
            ) : blimp.sign === "image" ? (
              blimp.image?.name || tr("Своя картинка")
            ) : (
              tr(AIRSHIP_SIGN_LABELS[blimp.sign])
            )
          }
          thumb={
            blimp.sign === "image" && blimp.image ? (
              <AssetPicture asset={blimp.image.asset} />
            ) : (
              <TextT aria-hidden="true" />
            )
          }
          changed={signChanged}
          state={blimp.sign === "none" ? "hidden" : null}
          menu={{
            onReset: signChanged
              ? () =>
                  onPatch(
                    {
                      blimp: {
                        ...blimp,
                        ...Object.fromEntries(
                          signKeys.map((key) => [key, DEFAULT.blimp[key]]),
                        ),
                      },
                    },
                    tr("Надпись как было"),
                  )
              : undefined,
            stock: true,
            hidden: blimp.sign === "none",
            onHide: () =>
              onPatch(
                { blimp: { ...blimp, sign: "none" } },
                "Дирижабль: без надписи",
              ),
            onShow: () =>
              onPatch(
                {
                  blimp: {
                    ...blimp,
                    sign: blimp.text.value.trim() ? "text" : "game",
                  },
                },
                "Дирижабль: надпись",
              ),
          }}
        >
          <SignBody project={project} onPatch={onPatch} onNotice={onNotice} />
        </V1Row>
      </V1Group>
      <V1Group title={tr("Что ещё летает")}>
        {OTHER_KINDS.map((info) => {
          const item = project.fleet[info.id];
          const edited = kindChanged(info.id);
          return (
            <V1Row
              key={info.id}
              id={info.id}
              title={tr(info.label)}
              meta={tr(info.description)}
              thumb={<AirshipKindThumb kindId={info.id} project={thumbs} />}
              count={item.count || null}
              changed={edited}
              menu={{
                onColor: () => onOpen(info.id),
                onReset: edited
                  ? () =>
                      onPatch(
                        {
                          fleet: {
                            ...project.fleet,
                            [info.id]: DEFAULT.fleet[info.id],
                          },
                        },
                        `${info.label}: как было`,
                      )
                  : undefined,
                onRemove: item.count
                  ? () =>
                      onFleet(
                        info.id,
                        { count: 0 },
                        `${info.label}: ${skyCountText(0)}`,
                      )
                  : undefined,
              }}
            >
              <KindBody
                kindId={info.id}
                project={project}
                onFleet={onFleet}
                onNotice={onNotice}
              />
            </V1Row>
          );
        })}
      </V1Group>
    </V1Layers>
  );
}
