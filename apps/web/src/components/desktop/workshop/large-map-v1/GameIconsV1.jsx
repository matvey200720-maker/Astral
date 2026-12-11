/*
 * «Значки игры» большой карты в виде V1: выбранный значок (замечание владельца к альфе 154, п. 3 и п. 5).
 *
 * Своя картинка — по эталону «Лого» мастерской зон: «+ Своя картинка» первой сама открывает выбор файла, дальше «Как в игре»,
 * загруженная встаёт своей плиткой и выбрана, в углу корзинка (вернуть как в игре); новая загрузка заменяет прежнюю — у номера
 * одна своя картинка. Скрыть значок — глаз у части, а не кнопка «Удалить». Готовые значки игры — плотной сеткой: их сотни.
 * Правка — та же, что у прежней панели (`MapIconsInspector`): `applyBlipEdit` → `onWork`, один ключ истории на номер.
 */
import { useMemo, useRef, useState } from "react";
import Button from "../../../ui/Button.jsx";
import { MagnifyingGlass } from "../../../ui/icons.jsx";
import { V1Field, V1Gallery, V1Part } from "../../../ui/v1/index.js";
import { tr, useTr, useUiLanguage } from "../../../../locales/ui.js";
import { mapText } from "../world-map/map-copy.js";
import { blipTitle } from "../world-map/icons/blip-catalog.js";
import {
  applyBlipEdit,
  readyIcons,
} from "../world-map/icons/blip-icons-model.js";
import {
  BlipPicture,
  futureOf,
  reasonText,
  viewOf,
} from "../world-map/icons/MapIconsTool.jsx";
import {
  serverIconTitle,
  serverIconsOf,
} from "../world-map/icons/server-icons.js";
import { Hint } from "./kit.jsx";

const TILE = 56;
const READY = 32;

export default function GameIconsV1({
  model,
  work,
  pick,
  onPick,
  onWork,
  onPicture,
  assetUrls,
}) {
  useTr();
  const language = useUiLanguage();
  const [ready, setReady] = useState("");
  const fileRef = useRef(null);
  const info =
    pick !== null && model.index ? model.index.bySprite.get(pick) : null;
  const gallery = useMemo(
    () =>
      model.index ? readyIcons(model.index, language, ready).slice(0, 700) : [],
    [model.index, language, ready],
  );
  if (!info)
    return (
      <Hint>
        {tr(
          "Выберите значок в списке выше: его можно заменить значком игры, поставить свою картинку или скрыть.",
        )}
      </Hint>
    );

  const serverView = viewOf(model) === "server";
  const nameOf = (sprite) => {
    const label = serverView ? serverIconsOf(sprite)[0] : null;
    return label
      ? serverIconTitle(label, language)
      : blipTitle(sprite, model.index.bySprite.get(sprite)?.symbol, language);
  };
  const sprite = info.sprite;
  const future = futureOf(model.index, work, sprite);
  const followName =
    info.follows !== undefined && info.follows !== null
      ? nameOf(info.follows)
      : "";
  const shared = (info.sharedWith || []).map(nameOf);
  /* `dropAsset` — своя картинка, которую правка отпускает: корзинка убирает и её запись в проекте (студия, `onDeleteAsset`). */
  const set = (edit, label, dropAsset = "") =>
    onWork(
      applyBlipEdit(model.index, work, sprite, edit),
      label,
      `icons.${sprite}`,
      dropAsset,
    );
  const stock = (dropAsset = "") =>
    set(null, mapText("Значок {sprite}: как в игре", { sprite }), dropAsset);
  const title = nameOf(sprite);
  const note = mapText("Спрайт {sprite}", { sprite });

  if (!info.editable)
    return (
      <V1Part title={title} note={note}>
        <Hint>{reasonText(info.reason, followName)}</Hint>
        {info.reason === "composite" && info.follows !== undefined ? (
          <Button variant="link" size="sm" onClick={() => onPick(info.follows)}>
            {mapText("Открыть «{name}»", { name: followName })}
          </Button>
        ) : null}
      </V1Part>
    );

  return (
    <V1Part
      title={title}
      note={note}
      visible={future.kind !== "hidden"}
      onVisibleChange={(on) =>
        on
          ? stock()
          : set(
              { mode: "hidden" },
              mapText("Значок {sprite}: скрыт", { sprite }),
            )
      }
      help={tr(
        "Картинка вписывается в квадрат 64×64 точки. Игра красит значок в цвет метки: белое на прозрачном фоне станет этим цветом, цветное смешается с ним.",
      )}
    >
      {shared.length ? (
        <Hint>
          {tr("Заодно изменится:")} <span lang="en">{shared.join(", ")}</span>
        </Hint>
      ) : null}
      <V1Gallery
        label={tr("Значок")}
        value={
          future.kind === "picture"
            ? "picture"
            : future.kind === "stock"
              ? "stock"
              : undefined
        }
        own={{
          label: tr("Своя картинка"),
          onClick: () => fileRef.current?.click(),
          disabled: !onPicture,
        }}
        onChange={(id) => {
          if (id === "stock" && future.kind !== "stock") stock();
        }}
        items={[
          {
            id: "stock",
            label: tr("Как в игре"),
            image: (
              <BlipPicture
                model={model}
                sprite={sprite}
                size={TILE}
                assetUrls={assetUrls}
              />
            ),
          },
        ]}
        mine={
          future.kind === "picture"
            ? [
                {
                  id: "picture",
                  label: tr("Своя картинка"),
                  image: (
                    <BlipPicture
                      model={model}
                      sprite={sprite}
                      size={TILE}
                      future={future}
                      assetUrls={assetUrls}
                    />
                  ),
                },
              ]
            : []
        }
        /* Корзинка — одной правкой «как в игре» (`stock` сбрасывает и картинку, и выбор) и отпускает запись картинки в проекте;
           своя плитка — сразу за «Как в игре». */
        stockId="stock"
        onRemove={() => stock(future.assetId || "")}
      />
      <input
        ref={fileRef}
        type="file"
        hidden
        accept="image/png,image/webp,image/jpeg,image/gif"
        aria-label={tr("Своя картинка")}
        data-testid="lmv1-icon-file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPicture?.(file, sprite);
        }}
      />
      <V1Field label={tr("Готовые из набора")}>
        <label className="wmc-icons-search is-block">
          <MagnifyingGlass aria-hidden="true" />
          <input
            type="search"
            value={ready}
            placeholder={tr("Поиск значка")}
            aria-label={tr("Поиск значка")}
            onChange={(event) => setReady(event.target.value)}
          />
        </label>
        <div
          className="wmc-icons-ready"
          role="group"
          aria-label={tr("Готовые из набора")}
        >
          {gallery.map((item) => (
            <button
              key={item.sprite}
              type="button"
              className={
                future.kind === "set" && future.from === item.sprite
                  ? "wmc-icons-ready-tile is-picked"
                  : "wmc-icons-ready-tile"
              }
              title={item.title}
              aria-label={item.title}
              aria-pressed={
                future.kind === "set" && future.from === item.sprite
              }
              onClick={() =>
                set(
                  item.sprite === sprite
                    ? null
                    : { mode: "set", from: item.sprite },
                  mapText("Значок {sprite}: заменён", { sprite }),
                )
              }
            >
              <BlipPicture
                model={model}
                sprite={item.sprite}
                size={READY}
                assetUrls={assetUrls}
              />
            </button>
          ))}
        </div>
      </V1Field>
    </V1Part>
  );
}
