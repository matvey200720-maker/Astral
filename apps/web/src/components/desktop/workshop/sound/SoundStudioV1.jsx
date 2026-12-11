/*
 * Прежняя студия звуков (спецсигналы, фон, попадания-дорожки, взрывы, двигатели, шаги, интерфейс, музыка, радио), вариант 1
 * «на месте строки» — только альфа (`workshopV1Enabled()`).
 *
 * Слово владельца 10.12.2026 (правка 5): «очень много накинуто информации, ты теряешься». Колонки инструментов («Звуки игры», «Свой
 * звук», «В игре», «Готовые наборы») нет: слева один список — банки полки раздела (у радио сперва станции, потом песни станции).
 * Раскрыл банк — его дорожки встают в кадр справа (там ▶ и файл на дорожку), а под строкой — правка выбранного звука: свой файл,
 * громкость, обрезка, сравнение с оригиналом. «Всё сразу» — готовый набор звуков целиком, строка «В игре» — что уже стоит в игре.
 *
 * Данные и обработчики — те же, что у прежнего вида (`SoundStudio`, `env`): список только зовёт их.
 */
import { useMemo, useState } from "react";
import { RADIO_STATIONS, describeBank } from "@modovik/sound-studio";
import Button from "../../../ui/Button.jsx";
import {
  ArrowLeft,
  ArrowsClockwise,
  GameController,
  MagnifyingGlass,
  Play,
  UploadSimple,
  Waveform,
} from "../../../ui/icons.jsx";
import {
  V1AddRow,
  V1AllAtOnce,
  V1Divider,
  V1Group,
  V1Layers,
  V1Row,
} from "../../../ui/v1/index.js";
import { tr, useTr } from "../../../../locales/ui.js";
import { count, fill, trKey } from "../gun/gun-copy.js";
import { soundClock, soundCounted, soundReason } from "./sound-copy.js";
import { STATE_LABELS } from "./WeaponBankPanel.jsx";
import { targetAssignment } from "./sound-targets.js";
import {
  bankKeyOf,
  hasSimplePath,
  stateKeyOf,
} from "./sound-studio/studio-model.js";
import {
  editorPanel,
  gamePanel,
  packsPanel,
} from "./sound-studio/studio-frames.js";
import "./sound-studio-v1.css";

/* Строка раскрывается, только если у неё есть тело: закрытым строкам — пустое. */
const CLOSED_ROW = <></>;
const SEARCH_THRESHOLD = 6;

/* Подробность банка: песня — её время, банк дорожек — их число. */
function bankDetail(item) {
  if (item.kind !== "bank") return soundCounted(item.streams.length, "track");
  return item.pending ? tr("песня") : soundClock(item.seconds);
}

const hint = (text) => <small className="snd-hint">{text}</small>;

/* Чтение банков из игры: идёт, не вышло, недоступно в браузере. */
function ReadState({ e }) {
  if (e.readState === "loading") return hint(tr("Читаем из игры…"));
  if (e.readState === "unavailable")
    return hint(
      tr("Здесь будет список звуков вашей GTA V — его читает Astral Desktop."),
    );
  if (e.readState !== "error") return null;
  return (
    <div className="snd-error">
      <p>{e.notice || tr("Не удалось прочитать звуковые банки.")}</p>
      <Button size="sm" onClick={e.refreshBanks}>
        {tr("Повторить")}
      </Button>
    </div>
  );
}

/* Заметки о свежести списка: файлы игры изменились, часть банков не прочиталась. */
function Notes({ e }) {
  const lines = e.problems.map((entry) => `${entry.bank}: ${entry.error}`);
  return (
    <>
      {e.staleShown
        ? hint(
            tr(
              "Файлы игры изменились — обновите список, если нужны актуальные оригиналы",
            ),
          )
        : null}
      {e.problems.length ? (
        <small className="snd-hint" title={lines.join("\n")}>
          {fill(
            tr("Не удалось прочитать банков: {count}"),
            "count",
            e.problems.length,
          )}
        </small>
      ) : null}
    </>
  );
}

/* Поиск по полке — когда банков много (полный список игры, песни станции). */
function Search({ e, radio }) {
  if (e.readState !== "ready" || e.shelfBanks.length <= SEARCH_THRESHOLD)
    return null;
  const prompt = radio ? tr("Найти песню") : tr("Найти банк");
  return (
    <label className="snd-search snd-v1-search">
      <MagnifyingGlass aria-hidden="true" />
      <input
        type="search"
        placeholder={prompt}
        aria-label={prompt}
        value={e.bankQuery}
        onChange={(event) => e.setBankQuery(event.target.value)}
      />
    </label>
  );
}

/* Тело раскрытого банка: правка выбранного звука; пока не выбран — что сделать. */
function BankBody({ e, item }) {
  if (item.readOnly) return hint(soundReason(item.reason));
  if (e.selectedTarget) return editorPanel(e);
  if (e.readState === "unavailable") return editorPanel(e);
  return hint(
    tr(
      "Дорожки банка — в кадре справа: ▶ — послушать, файл на дорожку — заменить. Выбранная встанет сюда.",
    ),
  );
}

/* У банка-песни (музыка, радио) на строке — ▶ и свой файл: банк и есть один звук. */
function songTools(e, item) {
  const key = bankKeyOf(item);
  const target = e.shelfTargets.get(key);
  if (!e.bankSection || !target || item.readOnly) return null;
  const name = tr(describeBank(item.bank, item.archive).title);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="snd-v1-tool"
        icon={<Play weight="fill" aria-hidden="true" />}
        ariaLabel={tr("Прослушать: {0}").replace("{0}", name)}
        title={tr("Прослушать")}
        onClick={() => e.playOriginalOf(target)}
      />
      <Button
        variant="ghost"
        size="sm"
        className="snd-v1-tool"
        icon={<UploadSimple aria-hidden="true" />}
        ariaLabel={tr("Заменить своим файлом: {0}").replace("{0}", name)}
        title={tr("Заменить своим файлом")}
        disabled={e.anyBusy}
        onClick={() => {
          /* Как бросок файла на строку полки: банк открывается, файл встаёт на него по ключу полки, а не открытого банка. */
          if (e.openKey !== key) e.selectBank(item);
          e.pickForTarget({ ...target, key: `shelf:${key}` });
        }}
      />
    </>
  );
}

function bankRow(e, item, open) {
  const key = bankKeyOf(item);
  const info = describeBank(item.bank, item.archive);
  const stateKey = e.labels.get(stateKeyOf(item));
  const badge = STATE_LABELS[stateKey] ? tr(STATE_LABELS[stateKey]) : null;
  const detail = bankDetail(item);
  const meta = item.readOnly ? `${detail}${tr(" · только чтение")}` : detail;
  const target = e.shelfTargets.get(key);
  const mine = target ? targetAssignment(target, e.assignmentOf) : null;
  return (
    <V1Row
      key={key}
      id={key}
      title={tr(info.title)}
      meta={meta}
      thumb={<Waveform />}
      tag={badge}
      changed={stateKey === "pending"}
      menu={
        e.bankSection && target && mine
          ? { onReset: () => e.resetTargets([target]) }
          : undefined
      }
      tools={songTools(e, item)}
    >
      {open === key ? <BankBody e={e} item={item} /> : CLOSED_ROW}
    </V1Row>
  );
}

export default function SoundStudioV1({ env: e }) {
  useTr();
  const [allOpen, setAllOpen] = useState(false);
  const [gameOpen, setGameOpen] = useState(false);
  const [closed, setClosed] = useState(false);
  const radio = e.section.id === "radio";
  const radioHome = radio && !e.station;
  const byKey = useMemo(
    () => new Map(e.shelfBanks.map((item) => [bankKeyOf(item), item])),
    [e.shelfBanks],
  );
  /* Взяли дорожку в кадре или открыли банк — его строка раскрывается снова, с правкой взятого. */
  const focus = `${e.openKey}|${e.feedbackKey}`;
  const [seen, setSeen] = useState(focus);
  if (seen !== focus) {
    setSeen(focus);
    setClosed(false);
    setAllOpen(false);
    setGameOpen(false);
  }

  const open = allOpen
    ? "all"
    : gameOpen
      ? "game"
      : closed || !e.openKey
        ? null
        : e.openKey;
  const onOpenChange = (id) => {
    setAllOpen(id === "all");
    setGameOpen(id === "game");
    if (id === "all" || id === "game") return;
    if (!id) {
      setClosed(true);
      return;
    }
    setClosed(false);
    if (radioHome) {
      e.chooseStation(id);
      return;
    }
    const item = byKey.get(id);
    if (item && id !== e.openKey) e.selectBank(item);
  };

  const worksCount = e.works.length;
  const listCount = radioHome
    ? count(RADIO_STATIONS.length, trKey("станция|станции|станций"))
    : e.readState !== "ready"
      ? null
      : radio
        ? String(e.shelfBanks.length)
        : soundCounted(e.shelfBanks.length, "bank");
  /* «Все банки игры» и обратно: у разделов без простого пути полный список и так открыт. */
  const simple = hasSimplePath(e.section.id);

  return (
    <V1Layers
      title={e.railTitle}
      count={listCount}
      open={open}
      onOpenChange={onOpenChange}
      tools={
        radioHome ? null : (
          <Button
            size="sm"
            variant="ghost"
            className="snd-v1-tool"
            icon={<ArrowsClockwise aria-hidden="true" />}
            ariaLabel={tr("Обновить банки")}
            title={tr("Перечитать из игры")}
            disabled={e.readState === "loading"}
            onClick={e.refreshBanks}
          />
        )
      }
    >
      <V1AllAtOnce
        summary={tr("Чужой набор звуков из архива или папки — целиком")}
      >
        {open === "all" ? packsPanel(e) : CLOSED_ROW}
      </V1AllAtOnce>
      <V1Divider />
      <ReadState e={e} />
      <Notes e={e} />
      {radio && e.station ? (
        <V1AddRow
          icon={<ArrowLeft />}
          label={tr("Все станции")}
          onClick={() => e.chooseStation("")}
        />
      ) : null}
      <Search e={e} radio={radio} />
      {radioHome && e.readState === "ready" ? (
        <V1Group title={tr("Музыкальные станции")}>
          {RADIO_STATIONS.map((station) => (
            <V1Row
              key={station.archive}
              id={station.archive}
              title={station.title}
              thumb={<Waveform />}
            >
              {CLOSED_ROW}
            </V1Row>
          ))}
        </V1Group>
      ) : (
        e.groups.map((group) => (
          <V1Group
            key={group.id}
            title={e.groups.length > 1 ? tr(group.title) : null}
          >
            {group.banks.map((item) => bankRow(e, item, open))}
          </V1Group>
        ))
      )}
      {e.readState === "ready" &&
      !radioHome &&
      e.groups.length === 0 &&
      e.bankQuery
        ? hint(tr("Ничего не нашлось"))
        : null}
      <V1Divider />
      <V1Row
        id="game"
        title={tr("В игре")}
        meta={
          worksCount
            ? soundCounted(worksCount, "replacement")
            : tr("Что уехало в игру и что там стоит")
        }
        thumb={<GameController />}
      >
        {open === "game" ? gamePanel(e) : CLOSED_ROW}
      </V1Row>
      {simple ? (
        <V1AddRow
          icon={<MagnifyingGlass />}
          label={e.full ? tr("Только звуки раздела") : tr("Другой банк игры")}
          onClick={() => e.setAdvancedChoice(!e.full)}
        />
      ) : null}
    </V1Layers>
  );
}
