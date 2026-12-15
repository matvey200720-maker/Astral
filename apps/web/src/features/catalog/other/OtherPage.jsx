/*
 * «Прочее» — быстрые настройки игры плитками (ТЗ владельца 14.12.2026). Вид A (выбор лида 14.12): сетка плиток, под плиткой кнопка
 * «Добавить …», после установки — зелёное «Установлено», «Вернуть» и карандаш. Из вида B — строка подвкладок разделов и подпись
 * «То же в: Мастерская → …».
 *
 * Плитка ставит то же, что мастерская (`other-installs.js`, `other-run.js`): «Установлено» читается из записи установки набора, а
 * не из памяти страницы, поэтому снятое в мастерской здесь сразу «не стоит», и наоборот. Пока ставится — полоска, как у очереди.
 * Показываются только плитки, за которыми уже есть установка (часть 1 — зоны и «Без снега»); остальные плитки ТЗ — следующими частями.
 *
 * Пункт меню пока скрыт: страницу открывает адрес окна `?qa-other` (`catalog-menu.js`).
 */
import { useEffect, useMemo, useState } from "react";
import Button from "../../../components/ui/Button.jsx";
import ColorSwatches from "../../../components/ui/ColorSwatches.jsx";
import Dialog from "../../../components/ui/Dialog.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import { Check, PencilSimple } from "../../../components/ui/icons.jsx";
import { useTr } from "../../../locales/ui.js";
import { stockCover } from "../../workshop/covers/stock-covers.js";
import { useWorkshopInstallStatus } from "../../workshop/install-queue/index.js";
import { useInstallRecords } from "../../workshop/useInstallRecord.js";
import { metresText, percentText, wallHeightText } from "../../workshop/zones-editor/zones-text.js";
import { OTHER_INSTALLS, OTHER_RECORD_KEYS } from "./other-installs.js";
import { runOtherTile } from "./other-run.js";
import { OTHER_SECTIONS, ZONE_COLOURS } from "./other-tiles.js";
import "./other-page.css";

/* Разделы только с плитками, за которыми есть установка. */
const READY_SECTIONS = OTHER_SECTIONS.map((section) => ({
  ...section,
  tiles: section.tiles.filter((tile) => OTHER_INSTALLS[tile.id]),
})).filter((section) => section.tiles.length > 0);

/* Свои кадры плиток «Прочего» — снимки нашего предпросмотра (`other-tiles.js`, поле `picture`). */
const OTHER_PICTURES = "/assets/catalog/other";

function Frame({ tile }) {
  const url = tile.picture ? `${OTHER_PICTURES}/${tile.picture}` : tile.cover ? stockCover(tile.cover)?.url : "";
  /* Нечего честно показать — рамки нет совсем, а не пустой прямоугольник (правило кадров, CLAUDE.md). */
  if (!url) return null;
  return (
    <div className="oth-frame">
      <img src={url} alt="" loading="lazy" draggable="false" />
    </div>
  );
}

/* Работа набора ждёт или ставится в общей очереди — у мастерской и здесь одна и та же строка. */
const queued = (status) => /^(queued|running)/.test(status || "");

function Tile({ tile, installed, pending, onAsk, onPencil }) {
  const tr = useTr();
  const status = useWorkshopInstallStatus(OTHER_INSTALLS[tile.id].recordKey);
  const busy = pending || queued(status);
  return (
    <article className="oth-tile" data-tile={tile.id} data-on={(installed && !busy) || undefined}>
      <Frame tile={tile} />
      <div className="oth-copy">
        <h3>{tr(tile.title)}</h3>
        <p>{tr(tile.line)}</p>
        {tile.also ? <small className="oth-also">{tr("То же в: {0}").replace("{0}", tr(tile.also))}</small> : null}
      </div>
      <div className="oth-actions">
        {busy ? (
          <span className="oth-progress" role="status">
            <i />
            {tr("Ставим…")}
          </span>
        ) : installed ? (
          <>
            <span className="oth-done">
              <Check weight="bold" aria-hidden="true" />
              {tr("Установлено")}
            </span>
            <Button variant="ghost" size="sm" onClick={() => onAsk(tile, "remove")}>
              {tr(tile.undo || "Вернуть")}
            </Button>
          </>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => onAsk(tile, "add")}>
            {tr(tile.action)}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="oth-pencil"
          icon={<PencilSimple />}
          aria-label={tr("Открыть в мастерской")}
          title={tr("Открыть в мастерской")}
          onClick={() => onPencil(tile)}
        />
      </div>
    </article>
  );
}

/* Как показать число ползунка формы — так же, как мастерская этого набора. */
const SHAPE_FORMAT = { metres: metresText, wall: wallHeightText, percent: percentText };

/*
 * Окно зон: быстрый цвет, плотность, свечение и форма (ширина линии, высота стенки) — поля той же работы, что в мастерской.
 * Правка каждой зоны — карандашом.
 */
function ZonesDialog({ tile, record, onClose, onConfirm, onPencil }) {
  const tr = useTr();
  const [pick, setPick] = useState(null);
  useEffect(() => {
    let alive = true;
    OTHER_INSTALLS[tile.id].defaults(record).then((found) => alive && setPick(found));
    return () => {
      alive = false;
    };
  }, [tile.id, record]);
  const change = (patch) => setPick((old) => ({ ...old, ...patch }));
  return (
    <Dialog
      open
      size="md"
      className="oth-zones-dialog"
      title={tr(tile.title)}
      description={tr(tile.line)}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" icon={<PencilSimple />} onClick={() => onPencil(tile)}>
            {tr("Открыть в мастерской")}
          </Button>
          <Button variant="primary" disabled={!pick} onClick={() => onConfirm(pick)}>
            {tr(tile.action)}
          </Button>
        </>
      }
    >
      <Frame tile={tile} />
      {pick ? (
        <>
          {/* Без «недавних»: ровно девять образцов одной строкой (лист окна), «Свой цвет» — строкой ниже. */}
          <ColorSwatches label={tr("Цвет")} value={pick.colour} onChange={(colour) => change({ colour })} colours={ZONE_COLOURS} recent={0} />
          <Slider
            label={tr("Плотность")}
            value={pick.density}
            min={5}
            max={100}
            unit="%"
            onChange={(density) => change({ density })}
          />
          {pick.glow !== null ? (
            <Slider
              label={tr("Свечение")}
              value={pick.glow}
              min={pick.glowRange[0]}
              max={pick.glowRange[1]}
              step={pick.glowStep}
              onChange={(glow) => change({ glow })}
            />
          ) : null}
          {(pick.rows || []).map((row) => (
            <Slider
              key={row.name}
              label={tr(row.label)}
              value={pick.shape[row.name]}
              min={row.min}
              max={row.max}
              step={row.step}
              format={SHAPE_FORMAT[row.unit]}
              onChange={(value) => setPick((old) => ({ ...old, shape: { ...old.shape, [row.name]: value } }))}
            />
          ))}
        </>
      ) : null}
      <p className="oth-note">
        {tr("Встанет поверх того, что уже стоит из мастерской. Править каждую зону — в мастерской.")}
      </p>
    </Dialog>
  );
}

/* Подтверждение — у каждого действия (владелец: «чтобы не мискликали»). */
function ConfirmDialog({ ask, onClose, onConfirm }) {
  const tr = useTr();
  const { tile, mode } = ask;
  const remove = mode === "remove";
  return (
    <Dialog
      open
      size="sm"
      className="oth-confirm"
      title={tr(tile.title)}
      description={
        remove
          ? tr("Вернём, как было в игре. Игра должна быть закрыта.")
          : tr("Поставим в игру. Игра должна быть закрыта, вернуть можно в любой момент.")
      }
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr("Отмена")}
          </Button>
          <Button variant={remove ? "danger" : "primary"} onClick={() => onConfirm(null)}>
            {tr(remove ? tile.undo || "Вернуть" : tile.action)}
          </Button>
        </>
      }
    >
      {tile.also && <p className="oth-note">{tr("То же в: {0}").replace("{0}", tr(tile.also))}</p>}
    </Dialog>
  );
}

export default function OtherPage({ onNotice = null, onNavigate = null }) {
  const tr = useTr();
  const records = useInstallRecords(OTHER_RECORD_KEYS);
  const recordOf = (id) => records[OTHER_RECORD_KEYS.indexOf(OTHER_INSTALLS[id].recordKey)];
  const [ask, setAsk] = useState(null);
  const [tab, setTab] = useState("all");
  const [pending, setPending] = useState({});
  const sections = useMemo(
    () => (tab === "all" ? READY_SECTIONS : READY_SECTIONS.filter((entry) => entry.id === tab)),
    [tab],
  );
  const notify = (text, tone = "info") => onNotice?.(text, tone);
  const onAsk = (tile, mode) => setAsk({ tile, mode });
  const onPencil = (tile) => {
    setAsk(null);
    onNavigate?.("workshop", { section: "redux", slot: OTHER_INSTALLS[tile.id].slot });
  };
  const confirm = async (pick) => {
    const { tile, mode } = ask;
    setAsk(null);
    setPending((old) => ({ ...old, [tile.id]: true }));
    try {
      await runOtherTile(tile.id, mode, pick, { title: tr(tile.title), notify });
    } catch (error) {
      notify(String(error?.message || error), "error");
    } finally {
      setPending((old) => ({ ...old, [tile.id]: false }));
    }
  };
  const zonesDialog = ask && ask.mode === "add" && OTHER_INSTALLS[ask.tile.id].dialog === "zones";
  return (
    <div className="oth-page">
      <header className="oth-head">
        <h1>{tr("Прочее")}</h1>
        <p>{tr("Быстрые настройки игры. Всё, что поставлено здесь, видно и в мастерской, и в оптимизации.")}</p>
      </header>
      <SegmentedControl
        className="oth-tabs"
        role="tablist"
        label={tr("Разделы")}
        value={tab}
        onChange={setTab}
        options={[{ id: "all", title: "Все" }, ...READY_SECTIONS].map((entry) => ({ value: entry.id, label: tr(entry.title) }))}
      />
      {sections.map((section) => (
        <section key={section.id} className="oth-section" data-section={section.id}>
          <h2>
            {tr(section.title)} <small>{section.tiles.length}</small>
          </h2>
          <div className="oth-grid">
            {section.tiles.map((tile) => (
              <Tile
                key={tile.id}
                tile={tile}
                installed={OTHER_INSTALLS[tile.id].installedOf(recordOf(tile.id))}
                pending={pending[tile.id] === true}
                onAsk={onAsk}
                onPencil={onPencil}
              />
            ))}
          </div>
        </section>
      ))}
      {zonesDialog ? (
        <ZonesDialog
          tile={ask.tile}
          record={recordOf(ask.tile.id)}
          onClose={() => setAsk(null)}
          onConfirm={confirm}
          onPencil={onPencil}
        />
      ) : ask ? (
        <ConfirmDialog ask={ask} onClose={() => setAsk(null)} onConfirm={confirm} />
      ) : null}
    </div>
  );
}
