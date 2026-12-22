import { useEffect, useRef, useState } from "react";
import Button from "../../ui/Button.jsx";
import ChoiceRadioGroup from "../../ui/ChoiceRadioGroup.jsx";
import Switch from "../../ui/Switch.jsx";
import {
  armRockstarMode,
  deleteRockstarCopy,
  disarmRockstarMode,
  rebuildRockstarMode,
  setRockstarDelivery,
} from "../../../api.js";
import { useRememberedState } from "../../../section-memory.js";
import { humanFailure } from "../../../utils/installFailure.js";
import { middlePath } from "./middle-path.js";
import {
  calmKey,
  deliveryFacts,
  rootKey,
  stateLine,
} from "./rockstar-facts.js";
import { rockstarDeliveryCopyFor } from "./rockstar-delivery-copy.js";
import { modeFailureText, rockstarModeCopyFor } from "./rockstar-mode-copy.js";
import { rockstarPanelCopyFor } from "./rockstar-panel-copy.js";
import RockstarBothChoice from "./RockstarBothChoice.jsx";
import RockstarDeliverySection from "./RockstarDeliverySection.jsx";
import RockstarModeLog from "./RockstarModeLog.jsx";
import useRockstarDelivery from "./useRockstarDelivery.js";

/*
 * Вкладка «Настройки › Rockstar Games» (14.11.2026) — режим захода через
 * Rockstar Games Launcher: тумблер, способ («Автоматически» / «Вручную»),
 * объяснение «как это работает», журнал режима и «другой способ» — вторая
 * папка игры. Раньше режим жил внутри раздела «GTA V» и был виден только
 * копии из Rockstar Games Launcher; теперь вкладка видна всегда, а у копии из
 * Steam или Epic спокойно говорит, что режим там обычно не нужен.
 *
 * Игра — основная копия, та же, что в разделе «GTA V» (`target`). Состояние —
 * `getRockstarDelivery`: новые поля контракта читаются с запасными значениями
 * (`rockstar-facts.js`), поэтому вкладка не ломается о главный процесс без них.
 */

/* Сколько фраз «Как это работает» и в каком порядке (ключи — `rockstar-panel-copy.js`). */
const HOW_STEPS = [
  ["howCheck"],
  ["howSwap"],
  ["howAuto", "howAutoLead"],
  ["howManual", "howManualLead"],
  ["howSame"],
  ["howInstall"],
];

const METHOD_TEXT = {
  "agent-same": ["methodAutoTitle", "methodAutoShort"],
  "manual-same": ["methodManualTitle", "methodManualShort"],
};

/* Почему архив «чужой» → какой фразой сказать; причина без своей фразы — «перекачал Rockstar». */
const STALE_TEXT = {
  "game-updated": "staleUpdated",
  "mods-torn": "staleTorn",
};

function Note({ children, tone, role }) {
  return (
    <small data-tone={tone || undefined} role={role}>
      {children}
    </small>
  );
}

export default function RockstarPanel({
  target: selected,
  games = [],
  language,
  onSelectGame: selectInWindow,
  onRefreshGames,
  onOpenSection,
}) {
  /* «Перейти к основной копии» (21.12.2026): окно такой выбор не держит — у оригинала со второй папкой оно возвращает выбор на неё (`useLinkedCopyFollow`), и кнопка
   * была мёртвой. Поэтому основную копию вкладка показывает у себя, не трогая выбор окна: выбор сменился где-то ещё — вкладка снова идёт за ним. */
  const [viewId, setViewId] = useState("");
  const selectedId = selected?.id || "";
  useEffect(() => setViewId(""), [selectedId]);
  const target =
    (viewId && games.find((entry) => entry.id === viewId)) || selected;
  const onSelectGame = (id) => {
    setViewId("");
    selectInWindow?.(id);
  };
  const text = rockstarPanelCopyFor(language);
  const mode = rockstarModeCopyFor(language);
  const delivery = rockstarDeliveryCopyFor(language);
  const { status, loaded, busy, error, note, run, accept, refresh } =
    useRockstarDelivery(target, language);
  const facts = deliveryFacts(status, target);
  const targetId = target?.id || "";
  const [remembered, setRemembered] = useRememberedState(
    "rockstar:method",
    "agent-same",
  );
  const desktop = Boolean(status);
  /* «Перейти на режим»: спрашиваем ли подтверждение, чем кончился переход, подсвечена ли строка причины. */
  const [asking, setAsking] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const [lit, setLit] = useState(false);
  const reasonRef = useRef(null);
  const litTimer = useRef(0);
  const carried = useRef("");
  useEffect(() => () => window.clearTimeout(litTimer.current), []);
  /* Сами перешли на основную копию — исход перехода остаётся на экране; иначе со сменой игры старое слово уходит. */
  useEffect(() => {
    setAsking(false);
    if (carried.current === targetId) {
      carried.current = "";
      return;
    }
    setOutcome(null);
  }, [targetId]);

  /* Включённый режим уже знает свой способ — запоминаем его, чтобы после выключения плитка осталась на нём. */
  const knownMethod = facts.methods.includes(facts.method);
  useEffect(() => {
    if (facts.enabled && knownMethod) setRemembered(facts.method);
  }, [facts.enabled, facts.method, knownMethod, setRemembered]);

  /* Что отмечено на плитках: у включённого — действующий способ (прежний «как ReplaceX» — ничего), у выключенного — выбор человека. */
  const chosen = facts.enabled
    ? knownMethod
      ? facts.method
      : ""
    : facts.methods.includes(remembered)
      ? remembered
      : facts.methods[0];

  const special = !target
    ? "noGame"
    : facts.reason === "linked-copy"
      ? "linked"
      : facts.reason === "enhanced"
        ? "enhanced"
        : facts.reason
          ? "unsupported"
          : "";
  const locked = !desktop || Boolean(busy) || facts.gameRunning;
  /* Режим включают у игры без второй папки: пока она есть, тумблер закрыт, а выключить уже включённый можно всегда. */
  const switchDisabled =
    !loaded ||
    locked ||
    ((Boolean(special) || facts.copyBlocksMode) && !facts.enabled);

  /* Нажатие на закрытый тумблер не молчит: строка причины подсвечивается и показывается на экране (21.12.2026). */
  const reveal = () => {
    const row = reasonRef.current;
    if (!row) return;
    const calm = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    )?.matches;
    row.scrollIntoView?.({
      block: "nearest",
      behavior: calm ? "auto" : "smooth",
    });
    setLit(true);
    window.clearTimeout(litTimer.current);
    litTimer.current = window.setTimeout(() => setLit(false), 1800);
  };

  /* Ключ занятости несёт и способ, который применяют: от него зависит, что сказать человеку (UAC спрашивает только «Автоматически»). */
  const toggle = (next) => {
    const method = chosen || facts.methods[0];
    setOutcome(null);
    return run(next ? `on:${method}` : "off", async () =>
      accept(
        await setRockstarDelivery(
          next
            ? { targetId, mode: "swap", method }
            : { targetId, mode: "direct" },
        ),
      ),
    );
  };
  /* Выбор запоминается сразу у выключенного режима; у включённого — когда главный процесс его принял (`facts.method`), иначе отказ портил бы запомненное. */
  const pickMethod = (id) => {
    if (!facts.enabled) {
      setRemembered(id);
      return;
    }
    run(`method:${id}`, async () =>
      accept(await setRockstarDelivery({ targetId, mode: "swap", method: id })),
    );
  };
  /* «Оставить режим»: вторая папка уходит тем же вызовом, что кнопка «Удалить» в блоке вторых папок. */
  const keepMode = () =>
    run("delete", async () => {
      setOutcome(null);
      for (const copy of status?.copies || [])
        await deleteRockstarCopy({ path: copy.path });
      await onRefreshGames?.(targetId);
      await refresh();
    });
  const act = (key, call) =>
    run(key, async () => accept(await call({ targetId })));

  /* Основная копия, на которую указывает вторая папка: ищем её среди найденных копий по пути. */
  const source = target?.linkedCopy?.source
    ? games.find(
        (entry) => rootKey(entry.path) === rootKey(target.linkedCopy.source),
      )
    : null;

  /* «Перейти на режим»: вторая папка (у основной копии — её вторые папки, у самой второй папки — она сама) уходит, режим включается
   * выбранным способом. Включаем раньше, чем окно сменит игру: новая вкладка сразу прочтёт готовое состояние. Отказ — словами, у тумблера:
   * вторая папка уже удалена, а режим нет, и человек должен это прочесть, а не увидеть тумблер «выкл». */
  const ownCopy = special === "linked";
  const switchTargetId = ownCopy ? source?.id || "" : targetId;
  const copyBlock = loaded && desktop && !special && facts.copyBlocksMode;
  const canSwitch = copyBlock || (ownCopy && Boolean(switchTargetId));
  const askText = [
    text.switchAsk.replace("{method}", text[METHOD_TEXT[chosen]?.[0]] || ""),
    chosen === "agent-same" ? text.switchUac : "",
  ]
    .filter(Boolean)
    .join(" ");
  const goMode = () => {
    const method = chosen || facts.methods[0];
    const folders = ownCopy
      ? [target.path]
      : (status?.copies || []).map((copy) => copy.path);
    setAsking(false);
    setOutcome(null);
    return run(`switch:${method}`, async () => {
      for (const folder of folders) await deleteRockstarCopy({ path: folder });
      let refused = "";
      try {
        const next = await setRockstarDelivery({
          targetId: switchTargetId,
          mode: "swap",
          method,
        });
        if (!ownCopy) accept(next);
      } catch (failure) {
        refused = `${text.switchDeleted} ${
          modeFailureText(failure, language) || humanFailure(failure, language)
        }`;
      }
      if (ownCopy) carried.current = switchTargetId;
      await onRefreshGames?.(switchTargetId);
      if (!ownCopy) await refresh();
      setOutcome(
        refused
          ? { tone: "error", text: refused }
          : { tone: "done", text: text.switchDone },
      );
    });
  };

  const line = stateLine(facts);
  const [operation, appliedMethod] = String(busy).split(":");
  const lineText =
    operation === "off"
      ? text.turningOff
      : operation === "on" || operation === "method" || operation === "switch"
        ? appliedMethod === "agent-same"
          ? text.turningOn
          : text.turning
        : line.key === "journalBusy"
          ? mode.journalBusy
          : line.key === "stateExposed"
            ? mode.stateExposed.replace(
                "{reason}",
                facts.exposed
                  .map(
                    (item) => mode.exposedReasons[item.reason] || item.reason,
                  )
                  .join("; "),
              )
            : text[line.key];
  const showState = loaded && desktop && (!special || operation === "switch");
  const waitingOnly = facts.waiting && facts.journal !== "armed";
  const options = facts.methods.map((id) => ({
    value: id,
    title: text[METHOD_TEXT[id][0]],
    description: text[METHOD_TEXT[id][1]],
    meta: id === "agent-same" ? mode.recommended : null,
  }));
  const calm =
    !special && loaded && desktop && !facts.needed && !facts.enabled
      ? text[calmKey(facts.platform)]
      : "";

  const specialText =
    {
      noGame: text.noGame,
      linked: text.linkedCopy,
      enhanced: text.enhanced,
      unsupported: text.unsupported,
    }[special] || "";
  const specialAction =
    special === "noGame" ? (
      <Button size="sm" onClick={() => onOpenSection?.("game")}>
        {text.openGame}
      </Button>
    ) : special === "linked" && source ? (
      <Button
        size="sm"
        data-action="to-main"
        onClick={() => setViewId(source.id)}
      >
        {text.toMain}
      </Button>
    ) : null;

  /* Вторая папка и режим вместе не работают: спокойная подсказка, пока режима нет, и заметная — если прежняя сборка оставила оба. */
  const copyNote =
    loaded && desktop && !special
      ? facts.both
        ? { tone: "attention", text: text.bothOn }
        : facts.copyBlocksMode
          ? { tone: "attention", text: asking ? askText : text.hasCopy }
          : null
      : null;

  const hasState = Boolean(
    showState ||
    copyNote ||
    specialText ||
    specialAction ||
    facts.gameRunning ||
    facts.stale.length ||
    note ||
    error ||
    outcome ||
    (loaded && !desktop && target),
  );

  /* Причина закрытого тумблера и то, что делать, — первой строкой под ним, заметным тоном; отказ включения — следом, там же. */
  const stateRow = hasState ? (
    <div
      className="settings-row"
      data-setting="mode-state"
      id="rockstar-mode-state"
      ref={reasonRef}
      data-lit={lit || undefined}
    >
      <span className="settings-row-copy">
        {specialText && (
          <Note tone="attention">
            {asking && ownCopy ? askText : specialText}
          </Note>
        )}
        {facts.gameRunning && (
          <Note tone="attention">{mode.errors.ROCKSTAR_MODE_GAME_RUNNING}</Note>
        )}
        {loaded && !desktop && target && (
          <Note tone="attention">{delivery.desktopOnly}</Note>
        )}
        {copyNote && (
          <Note tone={copyNote.tone} role={facts.both ? "alert" : undefined}>
            {copyNote.text}
          </Note>
        )}
        {copyNote?.tone && facts.both && (
          <RockstarBothChoice
            text={text}
            delivery={delivery}
            disabled={!desktop || Boolean(busy) || facts.gameRunning}
            onKeepMode={keepMode}
            onKeepCopy={() => toggle(false)}
          />
        )}
        {error && (
          <Note tone="attention" role="alert">
            {error}
          </Note>
        )}
        {outcome && (
          <Note
            tone={outcome.tone === "error" ? "attention" : "positive"}
            role={outcome.tone === "error" ? "alert" : undefined}
          >
            {outcome.text}
          </Note>
        )}
        {showState && (
          <Note tone={line.tone} role="status">
            {lineText}
          </Note>
        )}
        {facts.stale.map((item) => (
          <Note tone="attention" role="alert" key={item.rel}>
            {mode[STALE_TEXT[item.reason] || "staleRepaired"].replace(
              "{file}",
              String(item.rel).split("/").pop(),
            )}{" "}
            {mode.staleHint}
          </Note>
        ))}
        {facts.enabled && facts.archives.length > 0 && (
          <Note>
            {mode.phaseTitle}:{" "}
            {facts.archives
              .map((item) => {
                const marked = facts.stale.some(
                  (mark) => mark.rel === item.rel,
                );
                const word = marked
                  ? mode.phaseStale
                  : item.phase === "parked"
                    ? mode.phaseParked
                    : item.phase === "live"
                      ? mode.phaseLive
                      : item.phase === "broken"
                        ? mode.phaseBroken
                        : mode.phaseOff;
                return `${String(item.rel).split("/").pop()} — ${word}`;
              })
              .join("; ")}
          </Note>
        )}
        {note && <Note>{note}</Note>}
      </span>
      <span className="settings-row-control">
        {asking && canSwitch ? (
          <>
            <Button
              size="sm"
              data-action="switch-cancel"
              onClick={() => setAsking(false)}
            >
              {text.switchCancel}
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={!desktop || Boolean(busy) || facts.gameRunning}
              data-action="switch-confirm"
              onClick={goMode}
            >
              {text.switchConfirm}
            </Button>
          </>
        ) : (
          <>
            {specialAction}
            {canSwitch && (
              <Button
                size="sm"
                variant="primary"
                disabled={!desktop || Boolean(busy) || facts.gameRunning}
                data-action="switch-go"
                onClick={() => setAsking(true)}
              >
                {text.switchGo}
              </Button>
            )}
          </>
        )}
        {facts.stale.length > 0 && (
          <Button
            size="sm"
            variant="primary"
            disabled={!desktop || Boolean(busy) || facts.gameRunning}
            onClick={() => act("rebuild", rebuildRockstarMode)}
          >
            {busy === "rebuild" ? mode.rebuilding : mode.rebuild}
          </Button>
        )}
      </span>
    </div>
  ) : null;

  return (
    <article className="settings-rockstar">
      <section className="settings-card" data-setting="mode">
        <div className="settings-row">
          <span className="settings-row-copy">
            <b>{text.modeTitle}</b>
            <small>{text.modeIntro}</small>
          </span>
          <span className="settings-row-control">
            <Switch
              checked={facts.enabled}
              onChange={toggle}
              label={text.modeTitle}
              blocked={switchDisabled}
              onBlocked={reveal}
              describedBy={
                switchDisabled && hasState ? "rockstar-mode-state" : ""
              }
            />
          </span>
        </div>
        {stateRow}
      </section>

      {!special && (
        <section className="settings-group" data-setting="method">
          <span className="settings-group-title" data-audit-ignore="caps">
            {mode.method}
          </span>
          <div className="settings-card">
            {calm && (
              <div className="settings-row">
                <span className="settings-row-copy">
                  <small>{calm}</small>
                </span>
              </div>
            )}
            {facts.legacy && (
              <div className="settings-row">
                <span className="settings-row-copy">
                  <small>{text.legacyMethod}</small>
                </span>
              </div>
            )}
            <div className="settings-delivery-methods settings-rockstar-methods">
              <ChoiceRadioGroup
                label={mode.method}
                value={chosen}
                options={options}
                onChange={pickMethod}
                disabled={locked}
              />
            </div>
            {facts.manual && (
              <div className="settings-row" data-setting="manual">
                <span className="settings-row-copy">
                  <small>{text.manualHint}</small>
                </span>
                <span className="settings-row-control">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={
                      !desktop ||
                      Boolean(busy) ||
                      waitingOnly ||
                      facts.journal === "armed"
                    }
                    onClick={() => act("arm", armRockstarMode)}
                  >
                    {mode.armNow}
                  </Button>
                  <Button
                    size="sm"
                    disabled={!desktop || Boolean(busy)}
                    onClick={() => act("disarm", disarmRockstarMode)}
                  >
                    {waitingOnly ? text.cancelWait : mode.disarmNow}
                  </Button>
                </span>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="settings-card" data-setting="how">
        <details className="settings-delivery-other settings-rockstar-how" open>
          <summary>{text.howTitle}</summary>
          <ol className="settings-rockstar-how-list">
            {HOW_STEPS.map(([body, lead]) => (
              <li key={body}>
                {lead ? (
                  <>
                    <b>{text[lead]}</b>{" "}
                  </>
                ) : null}
                {text[body]}
              </li>
            ))}
            <li>
              {text.howSpace}
              {facts.enabled && facts.imageFolder && (
                <>
                  {" "}
                  <span
                    className="settings-rockstar-image"
                    title={facts.imageFolder}
                  >
                    {text.howImage.replace(
                      "{path}",
                      middlePath(facts.imageFolder, 56),
                    )}
                  </span>
                </>
              )}
            </li>
          </ol>
        </details>
      </section>

      <section className="settings-card">
        <RockstarModeLog language={language} />
        {target && facts.needed && !special && (
          <RockstarDeliverySection
            target={target}
            language={language}
            status={status}
            expand={facts.hasCopy}
            onRefresh={refresh}
            onSelectGame={onSelectGame}
            onRefreshGames={onRefreshGames}
          />
        )}
      </section>
      {target?.linkedCopy && (
        <RockstarDeliverySection
          target={target}
          language={language}
          status={status}
          onRefresh={refresh}
          onSelectGame={onSelectGame}
          onRefreshGames={onRefreshGames}
        />
      )}
    </article>
  );
}
