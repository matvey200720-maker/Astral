/*
 * «NPC» (13.12.2026) — люди сюжетной GTA V: с 17.12.2026 любой NPC из файлов вашей игры (список с поиском). Слева слои (цвет,
 * прозрачность, модель игры), в центре — модель NPC ровно из ваших файлов игры, как она ляжет в игру.
 *
 *   • «Цвет» — перекраска одежды с сохранением светотени;
 *   • «Прозрачность» — NPC виден сквозь себя;
 *   • «Модель игры» — «Как в игре», «Из игры» (другая модель того же пола; вид закреплён, клоун не меняется при каждом
 *     появлении) или «Своя модель» (ваш .glb, подогнанный под скелет NPC);
 *   • «Анимация» — другая анимация игры вместо стоячей (список «кто ещё это играет» — в окне до записи).
 *
 * Всё едет в игру заплаткой `update.rpf` (целый вложенный архив пака NPC, без скриптов и без чужих файлов). Перед записью Astral
 * сверяет сборку игры, закрытую игру и свободное место; снимается кнопкой «Убрать из игры» (удаляет ровно нашу заплатку).
 * Надписей над NPC нет: игра не грузит метку над педом.
 */

import { useCallback, useEffect, useMemo, useRef } from "react";
import { ArrowCounterClockwise, Trash } from "../../../components/ui/icons.jsx";
import Button from "../../../components/ui/Button.jsx";
import EditorActions from "../../../components/ui/EditorActions.jsx";
import EditorShell from "../../../components/ui/EditorShell.jsx";
import { useSkyHistory } from "../../../components/desktop/workshop/useSkyHistory.js";
import useHistoryKeys from "../../../hooks/useHistoryKeys.js";
import { useRememberedState } from "../../../section-memory.js";
import {
  chooseGameInstallation,
  hasDesktopBridge,
  npcSupported,
} from "../../../api.js";
import { tr, useTr, useUiLanguage } from "../../../locales/ui.js";
import { humanFailure } from "../../../utils/installFailure.js";
import { useGameRoot } from "../animals-editor/animals-data.js";
import {
  DEFAULT_INSTALL_STEPS,
  applyWorkshopWork,
  useWorkshopApplyButton,
  workSignature,
} from "../install-queue/index.js";
import {
  NPC_INSTALL_KEY,
  NPC_REMOVE_KEY,
  installNpc,
  uninstallNpc,
} from "../install-queue/tasks/npc.js";
import NpcLayersV1 from "./NpcLayersV1.jsx";
import NpcStage from "./NpcStage.jsx";
import { ownModelEnabled, useOwnModel } from "./own-model.js";
import {
  useNpcAnimation,
  useNpcList,
  useNpcModel,
  useNpcTrack,
} from "./npc-data.js";
import {
  NPC_DEFAULT_ID,
  createNpcDraft,
  draftIsEmpty,
  draftSignature,
  installProject,
  lookInDraft,
  lookIsActive,
  restoreNpcDraft,
  saveNpcDraft,
  withLookChange,
  withoutLook,
} from "./npc-look.js";
import { pedLabel, pedLabels } from "./npc-names.js";

const EDITOR = "npc";
const GUIDE = Object.freeze([
  { keys: ["ЛКМ"], text: "вращение" },
  { keys: ["Колесо"], text: "масштаб" },
  { keys: ["2×ЛКМ"], text: "вернуть вид" },
  { keys: ["Ctrl", "Z"], text: "отменить" },
]);

/* Сводка словами по частям: каждая переводится отдельно. */
function summaryOf(draft) {
  const ids = Object.keys(installProject(draft).models);
  if (!ids.length) return tr("Как в игре");
  const parts = [];
  const count = (key) =>
    ids.filter((id) => installProject(draft).models[id][key]).length;
  if (count("colour")) parts.push(`${tr("цвет")}: ${count("colour")}`);
  if (count("opacity"))
    parts.push(`${tr("прозрачность")}: ${count("opacity")}`);
  if (count("donor")) parts.push(`${tr("модель")}: ${count("donor")}`);
  if (count("own")) parts.push(`${tr("своя модель")}: ${count("own")}`);
  if (count("animation"))
    parts.push(`${tr("анимация")}: ${count("animation")}`);
  return `${tr("NPC")}: ${ids.length} · ${parts.join(" · ")}`;
}

function doneText(result) {
  if (result?.status === "unchanged")
    return tr("NPC уже стоят в игре так, как вы настроили");
  const count = Array.isArray(result?.files) ? result.files.length : 0;
  return tr(
    "NPC установлены: {0}. Перезапустите игру — NPC подхватят новый вид.",
  ).replace("{0}", String(count));
}

export default function NpcStudio({ onExit, onNotice }) {
  useTr();
  const [currentId, setCurrentId] = useRememberedState(
    "npc:current",
    NPC_DEFAULT_ID,
  );
  const history = useSkyHistory(() => restoreNpcDraft());
  const draft = history.state;
  const [gameRoot, setGameRoot] = useGameRoot();
  const list = useNpcList(gameRoot);
  const language = useUiLanguage();
  /* Выбранного NPC нет в играх (ушёл с обновлением или выбран в другой игре) — открывается парковщик, а если и его нет — первый. */
  const entry =
    list.byId[currentId] || list.byId[NPC_DEFAULT_ID] || list.models[0] || null;
  const npc = entry || { id: currentId || NPC_DEFAULT_ID, gender: null };
  /* Имена на языке окна; двойники различаются возрастом и номером (`npc-names.js`). */
  const labels = useMemo(
    () => pedLabels(list.models, language),
    [list.models, language],
  );
  const nameOf = useCallback(
    (id) =>
      labels.get(id) || pedLabel(id, list.byId[id]?.gender || null, language),
    [labels, list.byId, language],
  );
  const npcName = nameOf(npc.id);
  /* Список «Какой NPC»: по алфавиту имён на языке окна, а при одинаковых — по id. */
  const npcItems = useMemo(
    () =>
      list.models
        .map((item) => ({ id: item.id, label: labels.get(item.id) || item.id }))
        .sort(
          (left, right) =>
            left.label.localeCompare(right.label, language) ||
            (left.id < right.id ? -1 : 1),
        ),
    [list.models, labels, language],
  );
  /* «Из игры»: те же архив и пол — одна заплатка на обоих, игра примет их файлы (`npc-reads.js: donorsOf`). */
  const donorItems = useMemo(
    () =>
      entry?.gender
        ? npcItems.filter((item) => {
            const other = list.byId[item.id];
            return (
              item.id !== npc.id &&
              other?.gender === entry.gender &&
              other.archive === entry.archive
            );
          })
        : [],
    [npcItems, list.byId, entry, npc.id],
  );
  const look = useMemo(() => lookInDraft(draft, npc.id), [draft, npc.id]);
  const donor = look.model.on ? look.model.donor : "";
  const model = useNpcModel(
    gameRoot,
    list.status === "loading" ? "" : npc.id,
    donor,
  );

  const animationInfo = useNpcAnimation(
    gameRoot,
    npc.id,
    Boolean(entry?.animation),
  );

  /* Что пед играет в кадре: выбранная анимация, а пока она не выбрана или выключена, — своя стоячая (пед без неё стоит как свободный человек игры). */
  const playing = look.animation.on ? look.animation.source : "";
  const track = useNpcTrack(
    gameRoot,
    list.status === "loading" ? "" : npc.id,
    playing,
    model.status === "ready",
  );

  const change = useCallback(
    (section, values, label) =>
      history.commit(
        (current) => withLookChange(current, npc.id, section, values),
        label,
      ),
    [history, npc.id],
  );

  /* «Своя модель»: файл и готовая модель — в главном процессе, здесь только числа и контур. Файл выбран и подогнан — модель
     сразу встаёт на место NPC (id берётся тот, для кого выбирали: человек мог успеть открыть другого). */
  const own = useOwnModel({
    npcId: npc.id,
    gameRoot,
    enabled: ownModelEnabled(),
    onReady: (id) =>
      history.commit(
        (current) => withLookChange(current, id, "mode", { mode: "own" }),
        tr("NPC: своя модель"),
      ),
  });

  /* --- Черновик --- */

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const saveDraft = useCallback(() => saveNpcDraft(draftRef.current), []);
  useEffect(() => {
    const timer = window.setTimeout(saveDraft, 500);
    return () => window.clearTimeout(timer);
  }, [draft, saveDraft]);
  useEffect(() => {
    window.addEventListener("beforeunload", saveDraft);
    return () => {
      window.removeEventListener("beforeunload", saveDraft);
      saveDraft();
    };
  }, [saveDraft]);
  useHistoryKeys(history);

  /* --- Игра --- */

  const connectGame = useMemo(() => {
    if (gameRoot || !hasDesktopBridge()) return null;
    return async () => {
      try {
        const chosen = await chooseGameInstallation();
        const selected = chosen?.path || chosen?.gameRoot || "";
        if (selected) setGameRoot(selected);
      } catch (error) {
        onNotice?.(humanFailure(error), "error");
      }
    };
  }, [gameRoot, onNotice, setGameRoot]);

  /* --- В игру --- */

  const empty = draftIsEmpty(draft);
  const installedEntries = useMemo(
    () => [
      ...list.models.flatMap((item) =>
        item.installed
          ? [{ id: item.id, name: nameOf(item.id), installed: item.installed }]
          : [],
      ),
      /* Общий архив анимаций — одна запись на всех NPC. */
      ...(list.clips?.installed
        ? [
            {
              id: "clips",
              name: "Анимации NPC",
              installed: list.clips.installed,
            },
          ]
        : []),
    ],
    [list.models, list.clips, nameOf],
  );
  /* Нечего ставить, но что-то стоит: «Применить» уберёт заплатки (желаемое состояние — пустой проект). */
  const nothingToDo = empty && installedEntries.length === 0;
  const installSignature = useMemo(
    () => workSignature({ npc: draftSignature(draft) }),
    [draft],
  );
  const applyButton = useWorkshopApplyButton(NPC_INSTALL_KEY, installSignature);
  const removeButton = useWorkshopApplyButton(NPC_REMOVE_KEY, "remove");
  const busy = applyButton.pending || removeButton.pending;
  const supported = npcSupported();

  function install() {
    if (!gameRoot || nothingToDo) return;
    const snapshot = installProject(draft);
    void applyWorkshopWork({
      key: NPC_INSTALL_KEY,
      signature: installSignature,
      title: tr("NPC"),
      editor: tr("NPC"),
      frame: false,
      steps: DEFAULT_INSTALL_STEPS,
      notify: (text, tone) => onNotice?.(text, tone),
      savedText: tr("Ставим NPC в игру"),
      run: ({ report }) => installNpc({ project: snapshot, report }),
      doneText: ({ result }) => {
        list.reload();
        return doneText(result);
      },
    });
  }

  function takeOut() {
    if (!gameRoot || busy || !installedEntries.length) return;
    void applyWorkshopWork({
      key: NPC_REMOVE_KEY,
      signature: `remove:${Date.now()}`,
      title: tr("NPC"),
      editor: tr("NPC"),
      frame: false,
      steps: DEFAULT_INSTALL_STEPS,
      notify: (text, tone) => onNotice?.(text, tone),
      savedText: tr("Убираем NPC из игры"),
      run: ({ report }) => uninstallNpc({ report }),
      doneText: ({ result }) => {
        list.reload();
        return result?.skipped?.length
          ? tr(
              "Убрано, кроме чужой заплатки: её Astral не трогает. NPC в игре снова штатные.",
            )
          : tr("NPC убраны из игры: снова штатные");
      },
    });
  }

  const resetNpc = () => {
    history.commit((current) => withoutLook(current, npc.id), null);
    onNotice?.(tr("{0}: как в игре").replace("{0}", npcName));
  };
  const resetAll = () => {
    history.commit(() => createNpcDraft(), null);
    onNotice?.(tr("Работа с начала: все NPC как в игре"));
  };

  const changedNpcs = Object.values(draft.npcs).filter((item) =>
    lookIsActive(item),
  ).length;
  const edited = lookIsActive(look);
  const status = `${npcName} · ${summaryOf(draft)}`;
  const applyTitle = !supported
    ? tr("NPC ставятся только в Astral Desktop")
    : !gameRoot
      ? tr("GTA V Legacy пока не подключена")
      : nothingToDo
        ? tr(
            "Включите цвет, прозрачность, модель или анимацию хотя бы у одного NPC",
          )
        : applyButton.hint || tr("Поставить NPC в GTA V Legacy");

  return (
    <EditorShell
      className="fx-editor npc-editor"
      onBack={onExit}
      backLabel="Назад в мастерскую"
      title={tr("NPC")}
      status={status}
      tools={null}
      selection="none"
      toolCards={false}
      guide={GUIDE}
      guideKey={EDITOR}
      actions={
        <EditorActions
          onUndo={history.undo}
          canUndo={history.canUndo}
          onRedo={history.redo}
          canRedo={history.canRedo}
          more={[
            {
              value: "reset-npc",
              label: tr("Этот NPC — как в игре"),
              icon: <ArrowCounterClockwise />,
              disabled: !edited,
            },
            {
              value: "reset",
              label: tr("Сбросить всё"),
              icon: <ArrowCounterClockwise />,
              disabled: !changedNpcs,
            },
            ...(installedEntries.length
              ? [
                  {
                    value: "remove",
                    label: removeButton.pending
                      ? tr("Убираем из игры…")
                      : tr("Убрать из игры"),
                    icon: <Trash />,
                    disabled: busy,
                  },
                ]
              : []),
          ]}
          onMore={(action) => {
            if (action === "reset-npc") resetNpc();
            else if (action === "reset") resetAll();
            else if (action === "remove") takeOut();
          }}
          apply={
            hasDesktopBridge()
              ? {
                  label: tr("Применить"),
                  title: applyTitle,
                  disabled: !gameRoot || !supported || nothingToDo,
                  busy: applyButton.busy,
                  meter: applyButton.meter,
                  onClick: install,
                }
              : null
          }
        >
          {connectGame && (
            <Button variant="ghost" size="sm" onClick={connectGame}>
              {tr("Подключить GTA V")}
            </Button>
          )}
        </EditorActions>
      }
      inspector={
        <NpcLayersV1
          npc={npc}
          npcName={npcName}
          npcItems={npcItems}
          donorItems={donorItems}
          look={look}
          entry={entry}
          installedEntries={installedEntries}
          onPickNpc={setCurrentId}
          onChange={change}
          edited={edited}
          changedNpcs={changedNpcs}
          onResetNpc={resetNpc}
          onResetAll={resetAll}
          onRemove={takeOut}
          removing={removeButton.pending}
          variation={model.model?.variation || null}
          donorsReady={list.status === "ready"}
          animationInfo={animationInfo}
          own={own}
        />
      }
      dock={null}
    >
      <NpcStage look={look} model={model} track={track.track} />
    </EditorShell>
  );
}
