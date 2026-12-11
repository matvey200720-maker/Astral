/*
 * «Наклейки» студии оружия в варианте 1 (только альфа). Эталон — `.local/design-1031/gear/weapon-stickers/V1*.png`.
 *
 * Сверху «Все наклейки»: сколько стоит из предела, один цвет и один соскоб на все наклейки и надписи, готовые наборы украшений,
 * «Снять все украшения». Ниже по отдельности — строка на каждую наклейку, надпись и украшение на стволе: у наклейки — эмблемы по
 * группам («+ Своя картинка» первой), начертание; размер, поворот, отразить, трафарет, кайма, соскоб, наложение — в «Тонкой
 * настройке»; у надписи — текст, шрифт («+ Свой шрифт»), цвет, размер, поворот, кайма, соскоб; у украшения — вид, цвета, размер,
 * поворот, точка, витки, голограмма, своя модель. «⋯» — Цвет · Вернуть как было · Поднять · Опустить · Удалить; скрыть на кадре
 * и показать — глаз в строке наклейки и надписи.
 * «+ Добавить» — новая строка раскрывается в списке: наклейка, надпись или украшение — и щелчок по стволу ставит её.
 *
 * Правки — теми же обработчиками, что у прежних панелей «Наклейки», «Текст» и «Украшения» (`panelOf(id).props`).
 */
import { useEffect, useRef, useState } from "react";
import { DECORATION_SETS, MAX_STICKERS } from "@modovik/gun-studio";
import Button from "../../../../ui/Button.jsx";
import ColorField from "../../../../ui/ColorField.jsx";
import SegmentedControl from "../../../../ui/SegmentedControl.jsx";
import Slider from "../../../../ui/Slider.jsx";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ImageSquare,
  Sparkle,
  Sticker as StickerIcon,
  TextT,
  Trash,
} from "../../../../ui/icons.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Fine,
  V1Gallery,
  V1Group,
  V1Layers,
  V1Row,
} from "../../../../ui/v1/index.js";
import { tr, useTr } from "../../../../../locales/ui.js";
import DecorationGlyph from "../DecorationGlyph.jsx";
import { fill } from "../gun-copy.js";
import { resolveGunImage } from "../gun-images.js";
import {
  EMBLEMS,
  EMBLEM_GROUPS,
  EMBLEM_WEIGHTS,
  emblemSource,
  parseEmblemSource,
} from "../gun-emblems.js";
import GunDecorationPanel, {
  decorationName,
} from "../panels/GunDecorationPanel.jsx";
import GunStickerPanel from "../panels/GunStickerPanel.jsx";
import GunTextPanel from "../panels/GunTextPanel.jsx";

const ADD_KINDS = [
  { value: "stickers", label: "Наклейка", Icon: StickerIcon },
  { value: "text", label: "Надпись", Icon: TextT },
  { value: "decorations", label: "Украшение", Icon: Sparkle },
];

const STICKER_SWATCHES = [
  "#ffffff",
  "#111214",
  "#d4a72c",
  "#b3261e",
  "#2ef2ff",
  "#ff2e97",
  "#7cff00",
];

const rowKey = (kind, id) => `${kind}:${id}`;

function StickerThumb({ sticker }) {
  const parsed = parseEmblemSource(sticker.source);
  if (sticker.text) return <TextT aria-hidden="true" />;
  if (!parsed) return <ImageSquare aria-hidden="true" />;
  const { emblem, weight } = parsed;
  return (
    <span className="gun-v1-glyph" style={{ color: sticker.tint || undefined }}>
      <emblem.Icon weight={weight} aria-hidden="true" />
    </span>
  );
}

function stickerMeta(sticker) {
  const notes = [
    sticker.text
      ? tr("надпись")
      : parseEmblemSource(sticker.source)
        ? tr("эмблема")
        : tr("своя картинка"),
  ];
  if (Number.isFinite(sticker.size))
    notes.push(`${Math.round(sticker.size)} %`);
  if (sticker.wear > 0)
    notes.push(fill(tr("соскоб {n} %"), { n: Math.round(sticker.wear) }));
  return notes.join(" · ");
}

/* Своя картинка наклейки в плитке — сама картинка (кадр из хранилища студии), а не значок. */
function OwnPicture({ source }) {
  const ref = useRef(null);
  useEffect(() => {
    let alive = true;
    resolveGunImage(source)
      .then((image) => {
        const canvas = ref.current;
        const context =
          alive && canvas && image ? canvas.getContext("2d") : null;
        if (!context) return;
        const width = image.naturalWidth || image.width || 1;
        const height = image.naturalHeight || image.height || 1;
        const scale = Math.min(canvas.width / width, canvas.height / height);
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(
          image,
          (canvas.width - width * scale) / 2,
          (canvas.height - height * scale) / 2,
          width * scale,
          height * scale,
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [source]);
  return (
    <canvas
      ref={ref}
      className="gun-v1-own-picture"
      width={96}
      height={96}
      aria-hidden="true"
    />
  );
}

const OWN_PICTURE = "own-picture";

/*
 * Эмблемы — по группам, как в прежней панели. Первая галерея начинается с «Загрузить своё» (альфа 155, п. 5, эталон «Лого»
 * зон): загрузка ставит свою картинку ЭТОЙ наклейке, новая заменяет прежнюю; своя картинка — плиткой после эмблем, корзинка
 * на ней возвращает первую эмблему.
 */
function EmblemGalleries({ sticker, onPatch, onUploadImageFor }) {
  const parsed = parseEmblemSource(sticker.source);
  const weight = parsed?.weight || "fill";
  const own = !parsed && sticker.source ? sticker.source : "";
  const choose = (id) => {
    const emblem = EMBLEMS.find((item) => item.id === id);
    if (emblem)
      onPatch(sticker.id, {
        source: emblemSource(id, weight),
        name: tr(emblem.label.ru),
      });
  };
  return (
    <>
      {EMBLEM_GROUPS.map((group, index) => (
        <V1Gallery
          key={group.id}
          label={index === 0 ? tr("Эмблема") : null}
          note={tr(group.label.ru)}
          upload={
            index === 0 && onUploadImageFor
              ? {
                  label: tr("Своя картинка"),
                  onPick: () => onUploadImageFor(sticker.id),
                }
              : null
          }
          mine={
            index === 0 && own
              ? [
                  {
                    id: OWN_PICTURE,
                    label: sticker.name || tr("Своя картинка"),
                    image: <OwnPicture source={own} />,
                  },
                ]
              : []
          }
          /* Корзинка сама ставит первую эмблему: своя картинка уходит этим выбором, одним шагом. Пустой `onRemove` не годится —
             галерея ставит «как было» только когда картинка ушла из `mine` (4ec4895700), а без выбора она не уходит никогда. */
          onRemove={
            index === 0 && own
              ? (id, { fallback }) => choose(fallback)
              : undefined
          }
          items={EMBLEMS.filter((item) => item.group === group.id).map(
            (item) => ({
              id: item.id,
              label: tr(item.label.ru),
              image: (
                <span
                  className="gun-v1-glyph"
                  style={{ color: sticker.tint || undefined }}
                >
                  <item.Icon weight={weight} aria-hidden="true" />
                </span>
              ),
            }),
          )}
          value={own ? OWN_PICTURE : parsed?.emblem.id}
          onChange={(id) => (id === OWN_PICTURE ? null : choose(id))}
        />
      ))}
      {parsed ? (
        <SegmentedControl
          label={tr("Начертание")}
          size="sm"
          options={EMBLEM_WEIGHTS.map((item) => ({
            value: item.id,
            label: tr(item.label.ru),
          }))}
          value={weight}
          onChange={(next) =>
            onPatch(sticker.id, {
              source: emblemSource(parsed.emblem.id, next),
            })
          }
        />
      ) : null}
    </>
  );
}

export default function GunPlaceV1({ section, onTool, panelOf }) {
  useTr();
  const stickerProps = panelOf("stickers")?.props || {};
  const textProps = panelOf("text")?.props || {};
  const decoProps = panelOf("decorations")?.props || {};
  const emblems = stickerProps.stickers || [];
  const texts = textProps.stickers || [];
  const decorations = decoProps.decorations || [];
  const total = stickerProps.total ?? emblems.length + texts.length;
  const selectedSticker = stickerProps.selectedId || "";
  const selectedDecoration = decoProps.selectedId || "";
  const selectedIsText = texts.some((item) => item.id === selectedSticker);
  const [adding, setAdding] = useState(
    section === "text"
      ? "text"
      : section === "decorations"
        ? "decorations"
        : "stickers",
  );
  const [open, setOpen] = useState(() =>
    selectedSticker
      ? rowKey(selectedIsText ? "text" : "stickers", selectedSticker)
      : selectedDecoration
        ? rowKey("decorations", selectedDecoration)
        : "all",
  );
  /* Наклейку или украшение выбрали щелчком по стволу — раскрыта их строка. */
  const seen = useRef({
    sticker: selectedSticker,
    decoration: selectedDecoration,
  });
  useEffect(() => {
    if (selectedSticker && selectedSticker !== seen.current.sticker)
      setOpen(rowKey(selectedIsText ? "text" : "stickers", selectedSticker));
    else if (
      selectedDecoration &&
      selectedDecoration !== seen.current.decoration
    )
      setOpen(rowKey("decorations", selectedDecoration));
    seen.current = { sticker: selectedSticker, decoration: selectedDecoration };
  }, [selectedSticker, selectedDecoration, selectedIsText]);

  /* Страница украшений в строке «Новая»: «+ Своё» открывает сразу «Своё» (логотип, голограмма, модель .glb). */
  const [decoPage, setDecoPage] = useState("");
  const openRow = (id, newTool = adding) => {
    setOpen(id);
    if (!id || id === "all") return;
    if (id === "new") return onTool(newTool);
    const [kind, itemId] = [
      id.slice(0, id.indexOf(":")),
      id.slice(id.indexOf(":") + 1),
    ];
    onTool(kind);
    if (kind === "decorations") decoProps.onSelect?.(itemId);
    else if (kind === "text") textProps.onSelect?.(itemId);
    else stickerProps.onSelect?.(itemId);
  };

  const patchAll = (patch) => {
    for (const item of [...emblems, ...texts])
      stickerProps.onPatch?.(item.id, patch);
  };
  const commonTint = (() => {
    const tints = new Set(
      [...emblems, ...texts].map((item) => item.tint || ""),
    );
    return tints.size === 1 ? [...tints][0] || "#ffffff" : "#ffffff";
  })();
  const commonWear = (() => {
    const wears = new Set(
      [...emblems, ...texts].map((item) => Math.round(item.wear || 0)),
    );
    return wears.size === 1 ? [...wears][0] : 0;
  })();

  const stickerMenu = (sticker, index, list, props) => ({
    onColor: () =>
      openRow(rowKey(sticker.text ? "text" : "stickers", sticker.id)),
    onReset:
      sticker.rotation ||
      sticker.flip ||
      sticker.wear ||
      sticker.outline ||
      (sticker.opacity ?? 100) !== 100
        ? () =>
            props.onPatch(sticker.id, {
              rotation: 0,
              flip: false,
              wear: 0,
              outline: 0,
              opacity: 100,
            })
        : null,
    extra: [
      {
        value: "up",
        label: tr("Поднять"),
        icon: <ArrowUp aria-hidden="true" />,
        disabled: index === 0,
        onSelect: () => props.onMove(sticker.id, 1),
      },
      {
        value: "down",
        label: tr("Опустить"),
        icon: <ArrowDown aria-hidden="true" />,
        disabled: index === list.length - 1,
        onSelect: () => props.onMove(sticker.id, -1),
      },
    ],
    onRemove: () => props.onRemove(sticker.id),
  });

  /* В списке верхняя наклейка — первой (как в прежней панели). */
  const topEmblems = [...emblems].reverse();
  const topTexts = [...texts].reverse();

  return (
    <V1Layers open={open} onOpenChange={(id) => openRow(id)}>
      {/* Счёт «n из max» — в сводке строки; без наклеек и наборов строка была бы одним текстом (альфа 155, п. 8). */}
      {total > 0 || decoProps.onApplySet ? (
        <V1AllAtOnce
          title={tr("Все наклейки")}
          summary={fill(tr("один цвет и соскоб на все · {n} из {max}"), {
            n: total,
            max: MAX_STICKERS,
          })}
        >
          {total > 0 ? (
            <>
              <ColorField
                label={tr("Один цвет на все наклейки")}
                value={commonTint}
                swatches={STICKER_SWATCHES}
                onChange={(tint) => patchAll({ tint })}
              />
              <Slider
                label={tr("Соскоб у всех")}
                value={commonWear}
                min={0}
                max={100}
                unit="%"
                onChange={(wear) => patchAll({ wear })}
              />
            </>
          ) : null}
          {decoProps.onApplySet ? (
            <V1Gallery
              label={tr("Готовые наборы украшений")}
              note={fill(tr("украшений: {n} из {max}"), {
                n: decorations.length,
                max: decoProps.limit ?? decorations.length,
              })}
              items={DECORATION_SETS.map((set) => ({
                id: set.id,
                label: tr(set.label),
                title: tr(set.note),
                disabled: decoProps.reach?.ok === false,
                image: (
                  <span className="gun-v1-set-art">
                    {set.items.slice(0, 3).map((item, index) => (
                      <DecorationGlyph key={index} decoration={item} />
                    ))}
                  </span>
                ),
              }))}
              onChange={(id) => decoProps.onApplySet(id)}
            />
          ) : null}
          {decorations.length && decoProps.onClear ? (
            <Button
              variant="ghost"
              size="sm"
              icon={<Trash />}
              onClick={decoProps.onClear}
            >
              {tr("Снять все украшения")}
            </Button>
          ) : null}
        </V1AllAtOnce>
      ) : null}
      <V1Divider />
      {topEmblems.length ? (
        <V1Group title={tr("Наклейки")}>
          {topEmblems.map((sticker, index) => (
            <V1Row
              key={sticker.id}
              id={rowKey("stickers", sticker.id)}
              title={sticker.name}
              meta={stickerMeta(sticker)}
              thumb={<StickerThumb sticker={sticker} />}
              swatch={sticker.tint || null}
              visible={sticker.visible !== false}
              onVisibleChange={(visible) =>
                stickerProps.onPatch(sticker.id, { visible })
              }
              menu={stickerMenu(sticker, index, topEmblems, stickerProps)}
            >
              <EmblemGalleries
                sticker={sticker}
                onPatch={stickerProps.onPatch}
                onUploadImageFor={stickerProps.onUploadImageFor}
              />
              <V1Fine defaultOpen>
                <div className="gun-v1-selected">
                  <GunStickerPanel
                    {...stickerProps}
                    selectedId={sticker.id}
                    part="selected"
                  />
                </div>
              </V1Fine>
            </V1Row>
          ))}
        </V1Group>
      ) : null}
      {topTexts.length ? (
        <V1Group title={tr("Надписи")}>
          {topTexts.map((sticker, index) => (
            <V1Row
              key={sticker.id}
              id={rowKey("text", sticker.id)}
              title={sticker.name}
              meta={stickerMeta(sticker)}
              thumb={<StickerThumb sticker={sticker} />}
              swatch={sticker.tint || null}
              visible={sticker.visible !== false}
              onVisibleChange={(visible) =>
                textProps.onPatch(sticker.id, { visible })
              }
              menu={stickerMenu(sticker, index, topTexts, textProps)}
            >
              <div className="gun-v1-selected">
                <GunTextPanel
                  {...textProps}
                  selectedId={sticker.id}
                  part="selected"
                />
              </div>
            </V1Row>
          ))}
        </V1Group>
      ) : null}
      {decorations.length ? (
        <V1Group title={tr("Украшения")}>
          {decorations.map((decoration) => (
            <V1Row
              key={decoration.id}
              id={rowKey("decorations", decoration.id)}
              title={decorationName(decoration)}
              thumb={<DecorationGlyph decoration={decoration} />}
              menu={{
                onColor: () => openRow(rowKey("decorations", decoration.id)),
                extra: decoProps.onDuplicate
                  ? [
                      {
                        value: "copy",
                        label: tr("Копия"),
                        icon: <Copy aria-hidden="true" />,
                        onSelect: () => decoProps.onDuplicate(decoration.id),
                      },
                    ]
                  : [],
                onRemove: () => decoProps.onRemove?.(decoration.id),
              }}
            >
              <GunDecorationPanel {...decoProps} selectedId={decoration.id} />
            </V1Row>
          ))}
        </V1Group>
      ) : null}
      <V1AddRow
        label={tr("+ Добавить наклейку, надпись или украшение")}
        onClick={() => {
          setDecoPage("");
          openRow("new");
        }}
      />
      {/* Альфа 155, п. 15: своё на стволе — на виду, а не третьим шагом «Добавить → Украшение → Своё». */}
      {decoProps.onArm ? (
        <V1AddRow
          label={tr("+ Своё: логотип, голограмма, модель .glb")}
          onClick={() => {
            setAdding("decorations");
            setDecoPage("own");
            openRow("new", "decorations");
          }}
        />
      ) : null}
      {open === "new" ? (
        <V1Row
          id="new"
          title={tr("Новая")}
          meta={tr("щелчок по стволу ставит её")}
        >
          <SegmentedControl
            label={tr("Что поставить")}
            size="sm"
            options={ADD_KINDS.filter(
              (kind) => kind.value !== "decorations" || decoProps.onArm,
            ).map((kind) => ({
              value: kind.value,
              label: tr(kind.label),
              icon: <kind.Icon aria-hidden="true" />,
            }))}
            value={adding}
            onChange={(kind) => {
              setAdding(kind);
              setDecoPage("");
              onTool(kind);
            }}
          />
          {adding === "text" ? (
            <GunTextPanel {...textProps} part="new" />
          ) : adding === "decorations" ? (
            <GunDecorationPanel
              key={decoPage}
              {...decoProps}
              selectedId=""
              initialPage={decoPage}
            />
          ) : (
            <GunStickerPanel {...stickerProps} part="pick-v1" />
          )}
        </V1Row>
      ) : null}
    </V1Layers>
  );
}
