/*
 * «Интерьеры серверов»: облик вещи органами арены (`arena-item-look.jsx`): страница вещи — своя картинка на главный лист, «Заменить» (цвет,
 * студия), блеск; страница листа вещи — орган листа арены. Обычно это правка листов вещи (`server-interiors-item-looks.js`), и строка под
 * органами говорит, что ложится она на всё с этими листами. Где установка ставит копию модели (`caps.itemOnly`), сверху переключатель «Что
 * красить»: «только эта вещь» пишет цвет и блеск в свой облик вещи (`server-interiors-own-look.js`) — без картинки и студии. Где у поверхности под курсором
 * свои тексели листа, её можно покрасить одну (`surface-mask.js`): включатель «Только эта поверхность», только цвет.
 */

import Skeleton from "../../../components/ui/Skeleton.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import SwitchLine from "../../../components/ui/SwitchLine.jsx";
import ItemLook, {
  ElementLook,
  MultiLook,
} from "../arena-editor/arena-item-look.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import { tr, useTr, useUiLanguage } from "../../../locales/ui.js";
import { glossReachLine } from "./server-interiors-gloss-copy.js";
import { trFill } from "../../../locales/tr-fill.js";
import { ITEM_NOTE_TEXT, overLookAdapter } from "./server-interiors-item-looks.js";
import { SERVER_INTERIORS_ITEM_COPIES } from "./server-interiors-own-look.js";
import {
  OVERLAY_REASON,
  OVERLAY_TONE_REASON,
  useOverlaySheets,
} from "./server-interiors-overlays.js";

const NONE = Object.freeze([]);
/* Штатная вещь в наборе: копии она получает по одной. */
const ONE_BY_ONE = "Штатные вещи из набора красятся по одной.";

/* Орган листа-наложения у копии одной вещи («только эта вещь»): без цвета и без слов о нём — остаётся причина ниже. */
const ownOverlayAdapter = (adapter, overlays, element) => ({
  ...adapter,
  elementColourless: (one) => (overlays.has(one.texture) ? OVERLAY_REASON : ""),
  ...(element && overlays.has(element.texture)
    ? { noteRules: { ...adapter.noteRules, sheet: [] } }
    : null),
});

/* Строки режима «только эта поверхность»: куда ложится цвет и что он общий на отмеченные. */
function SurfaceReach({ others }) {
  return (
    <>
      <p className="fx-hint" role="note" data-server-surface="only">
        {tr("Цвет ляжет только на эту поверхность. Такая же вещь в другом помещении получит его на ней же.")}
      </p>
      {others ? <p className="fx-hint">{tr("Отмеченные поверхности этого листа красятся одним цветом.")}</p> : null}
    </>
  );
}

/* Цвет листа-наложения пишется тоном: метка на элементе доезжает до правки (`applySheetFill`). */
const tonedLook = (look, texture) =>
  look?.elements
    ? {
        ...look,
        elements: look.elements.map((one) =>
          one.texture === texture && !one.picture
            ? { ...one, tone: true }
            : one,
        ),
      }
    : look;

/** Блеск, с которого начинается ползунок, пока у листов вещи своего нет. */
const START_GLOSS = 0.5;

function Reach({ glossy, sharing }) {
  return (
    <p className="fx-hint" role="note">
      {glossy
        ? tr("Цвет и блеск ложатся на всё, где есть эти листы")
        : tr("Цвет ложится на всё, где есть эти листы")}
      .{sharing > 1 ? ` ${trFill("Вещей с ними здесь: {0}", sharing)}.` : ""}
    </p>
  );
}

/*
 * Штатная вещь листами своей модели (решение ведущей 04.12): правка уходит в файлы модели игры — у всех таких вещей, не только здесь; лист словаря
 * типа носят и другие модели — они перекрасятся вместе (их подсвечивает кадр на странице листа).
 */
function StockReach({ stock }) {
  return (
    <>
      <p className="fx-hint" role="note" data-server-stock-reach={stock.count}>
        {trFill(
          /* Общая сцена — весь интерьер; кадр одного помещения считает только его (находка ведущей 4). */
          stock.whole === false
            ? "Перекрасятся все такие вещи в игре; в этом помещении их: {0}."
            : "Перекрасятся все такие вещи в игре; в этом интерьере их: {0}.",
          stock.count,
        )}
      </p>
      {stock.others > 0 ? (
        <p className="fx-hint" data-server-stock-others={stock.others}>
          {trFill(
            stock.single
              ? "Этот лист носят и другие вещи здесь: {0}. Они перекрасятся вместе, как и все вещи игры с этим листом."
              : "Эти листы носят и другие вещи здесь: {0}. Они перекрасятся вместе, как и все вещи игры с этими листами.",
            stock.others,
          )}
        </p>
      ) : stock.dictionary ? (
        /* Лист в словаре игры (словарь типа, его пара +hi, словарь с именем модели): его могут носить и вещи вне интерьера (находка ведущей 3). */
        <p className="fx-hint" data-server-stock-world="">
          {tr(
            stock.single
              ? "Этот лист лежит в словаре игры: его могут носить и другие вещи игры, они перекрасятся вместе."
              : "Эти листы лежат в словарях игры: их могут носить и другие вещи игры, они перекрасятся вместе.",
          )}
        </p>
      ) : null}
    </>
  );
}

/* Строка под органами в режиме «только эта вещь»: куда ложится правка и сколько копий моделей уже занято. */
function OwnReach({ glossy, copies }) {
  return (
    <>
      <p className="fx-hint" role="note">
        {glossy
          ? tr("Цвет и блеск — только у этой вещи.")
          : tr("Цвет — только у этой вещи.")}
      </p>
      <p className="fx-hint" data-server-item-copies={copies}>
        {trFill(
          "Своих копий: {0} из {1}",
          copies,
          SERVER_INTERIORS_ITEM_COPIES,
        )}
      </p>
      {copies > SERVER_INTERIORS_ITEM_COPIES ? (
        <p className="fx-hint" role="alert">
          {trFill(
            "Копий больше {0}: лишние вещи в игре останутся как есть.",
            SERVER_INTERIORS_ITEM_COPIES,
          )}
        </p>
      ) : null}
    </>
  );
}

/**
 * `adapter` — `serverItemLookAdapter`; `element` — лист вещи со страницы листа или null; `looks` — группы по листам работы; `name` — имя вещи
 * для подписей отмены; `gloss` — общий блеск листов вещи или null; `glossy` — ставит ли установка блеск этих листов (снаружи — нет);
 * `sharing` — сколько вещей помещения несут эти листы; `removed` — спрятанные; `glossSheets` — листов у вещи, `shineless` — из них тех, на которые блеск
 * не ложится (узнаётся сухим планом и установкой): все — ползунок выключен со строкой почему, часть — строка «не на все листы».
 * `onLook(номера, облик, подпись)` — «Цвет», «Как в игре»; `onFill(номера, облик, подпись)` — картинка главного листа;
 * `onElementLook` — страница листа; `onGloss(блеск, подпись)`; `heavy` — кадр здесь блеска не покажет (тяжёлая сцена). `frameSheets`, `source` — листы кадра и их картинки: по ним видно наложения.
 * `pending` — листы крупной вещи ещё считаются (`use-server-element-facts.js`): страница открыта, органы следом.
 * `scope` — `"item"` (только эта вещь), `"all"` (всё с этими листами) или null — переключателя нет (проект, где установка копий не ставит, или
 * снаружи); `fixedScope` — охват один, переключателя нет; `onScope(значение)`; `ownNote` — в режиме «all» у вещи есть свой облик; `copies` — сколько копий займут свои облики.
 * `stock` — штатная вещь игры, что красится листами своей модели: `{ count, others, single, shared, note }` — сколько таких в кадре, сколько других вещей
 * носят эти листы (`single` — лист один), листы из общих словарей игры (не ставятся) и строка, почему нет «Только эта вещь» (пусто — есть).
 * `over` — своя картинка здесь встаёт плашкой поверх вещи (`picture-over.js`), а не листом: `{ shared }` — лист страницы общий с другими местами; плашка
 * берётся и у наложения. Решение (`true`/`false`) уходит четвёртым аргументом в `onFill` и `onElementLook`.
 * `oneNote` — своей копии вещи здесь нет (новый вид V1): `{ count, over }` — сколько вещей заденет правка (строкой сверху, вместо строки охвата внизу)
 * и встанет ли «Своя картинка» плашкой поверх только этой вещи.
 * `surface` — факты о поверхности под курсором (`use-server-surface.js`); `only` — состояние «только эта поверхность»: `{ on, full, others, looks }` (`full` —
 * отмеченных столько, сколько держит работа; `others` — есть ещё отмеченные; `looks` — облики для органа листа), `onOnly(вкл)`, `onSurfaceLook(облик, подпись)`.
 */
export default function ServerItemLook({
  adapter,
  item,
  element = null,
  looks,
  name,
  gloss = null,
  glossy = true,
  glossSheets = 0,
  shineless = 0,
  sharing = 0,
  removed = [],
  onLook,
  onFill,
  onElementLook,
  onGloss,
  onNotice,
  frameSheets = NONE,
  source = null,
  heavy = false,
  pending = false,
  scope = null,
  surface = null,
  only = null,
  onOnly,
  onSurfaceLook,
  fixedScope = false,
  onScope,
  ownNote = false,
  copies = 0,
  over = null,
  stock = null,
  oneNote = null,
}) {
  useTr();
  const language = useUiLanguage();
  const elements = adapter.elements(item);
  const overlays = useOverlaySheets(
    elements.map((one) => one.texture),
    frameSheets,
    source,
  );
  /* Лист, на который легла бы картинка страницы: у листа — он сам, у вещи — её главный. */
  const target = element?.texture || adapter.mainElement?.(item)?.texture || "";
  const overOn = Boolean(over && target && (over.shared || overlays.has(target)));
  const base =
    overlays.size && adapter.ownOnly
      ? ownOverlayAdapter(adapter, overlays, element)
      : adapter;
  const organ = overOn ? overLookAdapter(base) : base;
  const toned = Boolean(
    element && overlays.has(element.texture) && !adapter.ownOnly,
  );
  const covered = elements.filter((one) => overlays.has(one.texture));
  const noShine = glossSheets > 0 && shineless >= glossSheets;
  /* Лист, взятый щелчком по поверхности: сколько мест ещё его несут и можно ли покрасить только эту. */
  const spot = element && surface?.state === "ready" ? surface : null;
  const offered = Boolean(spot?.island && only && !fixedScope);
  const surfaceOn = offered && !only.full && only.on;
  if (pending) return <Counting marker={item.key} />;
  const reason = adapter.reason(item);
  if (reason) return <p className="fx-hint">{tr(reason)}</p>;
  if (removed.includes(item.key)) return null;
  const common = {
    adapter: organ,
    item,
    scope: "one",
    looks,
    removed,
    name,
    onNotice,
  };
  return (
    <div
      className="items-editor server-item-look"
      data-server-item-look={item.key}
    >
      {offered && !only.full ? (
        <SwitchLine
          label={tr("Только эта поверхность")}
          hint={tr("Остальные места листа не изменятся")}
          checked={surfaceOn}
          onChange={onOnly}
        />
      ) : null}
      {offered && only.full ? (
        <p className="fx-hint" data-server-surface="full">
          {tr("На этом листе отмечено уже 64 поверхности: больше не добавить.")}
        </p>
      ) : null}
      {scope && !fixedScope && !surfaceOn ? (
        <SegmentedControl
          label={tr("Что красить")}
          size="sm"
          options={[
            { value: "item", label: spot ? tr("Копия вещи") : tr("Только эта вещь") },
            {
              value: "all",
              label: spot
                ? trFill("Весь лист (мест ещё: {0})", spot.places)
                : element
                  ? tr("Всё с этим листом")
                  : tr("Всё с этими листами"),
            },
          ]}
          value={scope}
          onChange={onScope}
        />
      ) : null}
      {oneNote && !surfaceOn ? (
        <>
          <p className="fx-hint" role="note" data-server-one-note={oneNote.count}>
            {trFill(
              "На этом сервере своя копия вещи пока не ставится: правка ляжет на все вещи с этими листами — здесь их {0}.",
              oneNote.count,
            )}
          </p>
          {oneNote.over && !organ.pictureless ? (
            <p className="fx-hint" data-server-one-over="">
              {tr(
                "Только эту вещь меняет «Своя картинка»: она встанет плашкой поверх, остальные не изменятся.",
              )}
            </p>
          ) : null}
        </>
      ) : null}
      {stock?.note && !surfaceOn ? (
        <p className="fx-hint" data-server-stock-note="">
          {tr(stock.note)}
        </p>
      ) : null}
      {scope === "all" && ownNote && !surfaceOn ? (
        <p className="fx-hint" data-server-own-note="">
          {tr("У этой вещи есть свой облик: он главнее общего.")}
        </p>
      ) : null}
      {element ? (
        <>
          <ElementLook
            key={`${item.key}:${element.texture}:${surfaceOn ? "surface" : "sheet"}`}
            {...common}
            {...(surfaceOn ? { adapter: { ...organ, pictureless: true }, looks: only.looks } : null)}
            element={element}
            onLook={(numbers, next, text) => {
              const wanted = toned ? tonedLook(next, element.texture) : next;
              return surfaceOn ? onSurfaceLook(wanted, text) : onElementLook(numbers, wanted, text, overOn);
            }}
          />
          {toned ? <p className="fx-hint">{tr(OVERLAY_TONE_REASON)}</p> : null}
        </>
      ) : (
        <>
          <ItemLook
            key={item.key}
            {...common}
            elements={elements}
            onLook={onLook}
            onFill={(numbers, next, text) => onFill(numbers, next, text, overOn)}
          />
          {glossy && (
            <>
              <Slider
                label={tr("Блеск")}
                value={Math.round((gloss ?? START_GLOSS) * 100)}
                min={0}
                max={100}
                unit="%"
                disabled={noShine}
                onChange={(value) => onGloss(value / 100, tr("Блеск"))}
              />
              {noShine ? (
                <p className="fx-hint" data-server-gloss-note="none">
                  {tr(
                    "Блеск здесь не ляжет: модели этой вещи не умеют блестеть.",
                  )}
                </p>
              ) : (
                <>
                  {shineless > 0 ? (
                    <p className="fx-hint" data-server-gloss-note="part">
                      {glossReachLine(
                        language,
                        glossSheets - shineless,
                        glossSheets,
                      )}
                    </p>
                  ) : null}
                  {heavy ? (
                    <p className="fx-hint">
                      {tr(
                        "Сцена большая: блеск в этом кадре не виден, в игре он будет.",
                      )}
                    </p>
                  ) : null}
                </>
              )}
            </>
          )}
        </>
      )}
      {surfaceOn ? (
        <SurfaceReach others={only.others} />
      ) : scope === "item" ? (
        <OwnReach glossy={glossy && !noShine} copies={copies} />
      ) : stock ? (
        <StockReach stock={stock} />
      ) : oneNote ? null : (
        <Reach glossy={glossy && !noShine} sharing={sharing} />
      )}
      {stock?.shared?.length ? (
        <p className="fx-hint" data-server-stock-shared="">
          {trFill(
            "Листы «{0}» общие для многих вещей игры: этой вещью их не перекрасить.",
            stock.shared.join(", "),
          )}
        </p>
      ) : null}
      {stock ? (
        <p className="fx-hint" data-server-stock-checked="">
          {tr(ITEM_NOTE_TEXT.stockInGame)}
        </p>
      ) : null}
      {spot && !scope && !surfaceOn && spot.places > 0 ? (
        <p className="fx-hint">{trFill("Мест с этим листом ещё: {0}.", spot.places)}</p>
      ) : null}
      {spot && !spot.island ? (
        <p className="fx-hint" data-server-surface="shared">
          {spot.shared || spot.tiled
            ? tr("Только эту поверхность не покрасить: её рисунок в листе общий с другими местами.")
            : spot.why === "wraps"
              ? tr("Только эту поверхность не покрасить: её рисунок заходит за край листа.")
              : tr("Только эту поверхность не покрасить: она слишком сложная, чтобы отметить её без соседних.")}
        </p>
      ) : null}
      {!element && covered.length > 0 ? (
        <p className="fx-hint">
          {trFill(
            "Наложения этой вещи общий цвет не берут: {0}.",
            covered.map((one) => one.label || one.texture).join(", "),
          )}
        </p>
      ) : null}
    </div>
  );
}

/* Листы вещи считаются вне кадра щелчка: вместо органов — строка общим органом загрузки. */
function Counting({ marker }) {
  return (
    <div
      className="items-editor server-item-look"
      data-server-item-look={marker}
      role="status"
      aria-busy="true"
    >
      <p className="fx-hint">{tr("Считаю листы…")}</p>
      <Skeleton line />
      <Skeleton line />
    </div>
  );
}

/**
 * Набор вещей (Shift): страница арены (`MultiLook`) для тех, что меняются; штатные вещи игры из набора пропускаются со строкой об этом — набор правит общие
 * листы, а у штатной вещи они общие с игрой (`stock(номер)`). `onLook(номера, облик, подпись)` — как у страницы вещи; `sharing` — сколько вещей помещения
 * несут листы набора.
 */
export function ServerMultiLook({
  adapter,
  keys,
  looks,
  removed = [],
  sharing = 0,
  onLook,
  onNotice,
  pending = false,
  stock = () => false,
}) {
  useTr();
  if (pending) return <Counting marker="many" />;
  const reasons = keys.map((key) =>
    stock(key) ? adapter.reason({ key }) || ONE_BY_ONE : adapter.reason({ key }),
  );
  const editable = keys.filter((_, at) => !reasons[at]);
  if (!editable.length) return <p className="fx-hint">{tr(reasons[0])}</p>;
  return (
    <div className="items-editor server-item-look" data-server-item-look="many">
      <MultiLook
        adapter={adapter}
        keys={editable}
        looks={looks}
        removed={removed}
        onLook={onLook}
        onNotice={onNotice}
      />
      {reasons.includes(ONE_BY_ONE) && (
        <p className="fx-hint">{tr(ONE_BY_ONE)}</p>
      )}
      {(reasons.includes(ITEM_NOTE_TEXT.stockNotYet) ||
        reasons.includes(ITEM_NOTE_TEXT.stockComposite) ||
        reasons.includes(ITEM_NOTE_TEXT.stockAddedOff)) && (
        <p className="fx-hint">
          {tr("Штатные вещи игры из набора не меняются.")}
        </p>
      )}
      {reasons.includes(ITEM_NOTE_TEXT.noSheets) && (
        <p className="fx-hint">
          {tr("Вещи без правимых листов из набора не меняются.")}
        </p>
      )}
      {/* Ползунка блеска у набора нет — и обещать его нечего. */}
      <Reach glossy={false} sharing={sharing} />
    </div>
  );
}
