/*
 * «Интерьеры серверов»: отчёт установки в окне — общий диалог мастерской. По интерьеру — числами, что поставлено, и «Не установлено» по причинам. Что
 * ставить нельзя, решает установка: окно показывает её ответ (`server-interiors-install-report.js`). Диалог открывается сам, когда что-то не
 * поставлено, и снова — пунктом меню «⋯», пока интерьеры стоят в игре. Тем же перечнем говорит и сухой план у кнопки «Установить»
 * (`ServerInstallPlan.jsx`): без чисел поставленного.
 */

import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Dialog from "../../../components/ui/Dialog.jsx";
import { ListChecks } from "../../../components/ui/icons.jsx";
import { tr, useTr, useUiLanguage } from "../../../locales/ui.js";
import { placeModelTitle } from "@modovik/climb-contract/recolor/place-models";
import { fill } from "../project-interiors-editor/project-interiors-text.js";
import {
  ADJUSTED_KINDS,
  MODELS_NOTE_TEXT,
  INSTALL_NOTE_TEXT,
  SHOWN_ONLY_KINDS,
  TITLE_NOTE_KINDS,
  currentInstallReport,
  notInstalledTotal,
  reasonOf,
  subscribeInstallReport,
} from "./server-interiors-install-report.js";
import { reportCount } from "./server-interiors-report-copy.js";

const MENU_VALUE = "server-interiors-report";
const NAMES_SHOWN = 8;

/* Поставленное: поле ответа установки → подпись строки. */
const FACTS = Object.freeze([
  ["sheets", "Перекрашено листов"],
  ["shined", "Изменён блеск"],
  ["hidden", "Спрятано вещей"],
  ["additions", "Добавлено вещей"],
  ["objects", "Своих объектов"],
  ["exterior", "Файлов здания снаружи"],
]);

/* Чем называется список имён у причины. */
const NAMES_LABEL = Object.freeze({
  modelGuard: "Модели: {0}",
  shineGuard: "Модели: {0}",
  noPartSheet: "Листы: {0}",
  sharedSheet: "Листы: {0}",
  glossModelKind: "Листы: {0}",
  overlaySheet: "Листы: {0}",
  glowBlack: "Листы: {0}",
  liftedColour: "Листы: {0}",
  gameFile: "Файлы: {0}",
  extraRoom: "Вещи: {0}",
  other: "Вещи: {0}",
});

const titleOf = (title) =>
  String(title)
    .split(" / ")
    .map((part) => tr(part))
    .join(" / ");

function listOf(values) {
  const shown = values.slice(0, NAMES_SHOWN).join(", ");
  return values.length > NAMES_SHOWN
    ? `${shown} ${fill(tr("…и ещё {0}"), values.length - NAMES_SHOWN)}`
    : shown;
}

/* Свои объекты называет сама пометка установки; номер объекта работы заменяется его названием. */
function ModelNotes({ group, title, models }) {
  const note = tr(MODELS_NOTE_TEXT[group.kind]);
  if (group.kind !== "modelsSkipped")
    return <li>{fill(note, title, group.count)}</li>;
  return group.names.map((id) => {
    const model = models?.find((item) => item.id === id);
    return (
      <li key={id}>{fill(note, model ? placeModelTitle(model) : id, title)}</li>
    );
  });
}

/*
 * Пометка установки: называет первую модель или лист, остальные — перечнем под ней. Пометка о правках типов называет интерьер; сколько спрятанных
 * вещей и добавок она отбросила — строкой под ней.
 */
function InstallNote({ group, title }) {
  /* Пометки о правках типов и о вещах «только в окне» называют интерьер, а счёт — строкой под ними. */
  const types = TITLE_NOTE_KINDS.has(group.kind);
  const note = tr(INSTALL_NOTE_TEXT[group.kind]);
  const names = NAMES_LABEL[group.kind];
  return (
    <li>
      <span>
        {types ? fill(note, title) : fill(note, group.names[0] || "", title)}
      </span>
      {types && group.kind !== "exteriorFar" && group.count > 0 && (
        <small>{fill(tr("Вещи: {0}"), group.count)}</small>
      )}
      {!types && group.names.length > 1 && (
        <small>{fill(tr(names), listOf(group.names))}</small>
      )}
    </li>
  );
}

/* Поля облика листа, что установка называет кодами, — словами органов (ключи уже есть в словаре). */
const FIELD_WORDS = Object.freeze({
  picture: "Картинка",
  fit: "Подгонка",
  fill: "Заливка",
  finish: "Отделка",
  hidden: "Убрать",
});

const fieldWords = (list) =>
  String(list)
    .split(", ")
    .map((field) => (FIELD_WORDS[field] ? tr(FIELD_WORDS[field]) : field))
    .join(", ");

function Reason({ group, language }) {
  const args =
    group.kind === "itemSheetField" && group.args.length > 1
      ? [group.args[0], fieldWords(group.args[1])]
      : group.args;
  const text = fill(tr(reasonOf(group)), ...args);
  const line = `${text} (${reportCount(language, group.kind, group.count)})`;
  const rooms = group.rooms.length
    ? fill(tr("Помещения: {0}"), group.rooms.map((name) => tr(name)).join(", "))
    : "";
  const names = group.names.length
    ? fill(tr(NAMES_LABEL[group.kind] || "Вещи: {0}"), listOf(group.names))
    : "";
  return (
    <li>
      <span>{line}</span>
      {rooms && <small>{rooms}</small>}
      {names && <small>{names}</small>}
    </li>
  );
}

/* Строка группы: пометки установки о своих объектах и листах — их словами, остальное — причина с числом. */
function Line({ group, language, title, models }) {
  if (MODELS_NOTE_TEXT[group.kind])
    return <ModelNotes group={group} title={title} models={models} />;
  if (INSTALL_NOTE_TEXT[group.kind])
    return <InstallNote group={group} title={title} />;
  return <Reason group={group} language={language} />;
}

/** Перечень по интерьерам. `planned` — сухой план: чисел поставленного нет, заголовок в будущем времени. `project` — работа (названия объектов). */
export function ReportEntries({ report, language, project, planned = false }) {
  return report.map((entry) => {
    const facts = planned
      ? []
      : FACTS.filter(([name]) => entry.counts[name] > 0);
    const title = titleOf(entry.title);
    /* Отказы и поправки — разными разделами: поправленное стоит в игре. */
    const sections = [
      [
        planned ? "Не установится" : "Не установлено",
        entry.groups.filter(
          (group) =>
            !ADJUSTED_KINDS.has(group.kind) &&
            !SHOWN_ONLY_KINDS.has(group.kind),
        ),
      ],
      [
        planned ? "Установится с поправкой" : "Установлено с поправкой",
        entry.groups.filter((group) => ADJUSTED_KINDS.has(group.kind)),
      ],
      [
        "Только в окне",
        entry.groups.filter((group) => SHOWN_ONLY_KINDS.has(group.kind)),
      ],
    ];
    return (
      <section className="server-interiors-report-entry" key={entry.key}>
        <div className="ui-dialog-section-head">
          <h3>{title}</h3>
        </div>
        {facts.length > 0 && (
          <dl className="ui-dialog-facts">
            {facts.map(([name, label]) => [
              <dt key={`${name}-label`}>{tr(label)}</dt>,
              <dd key={name}>{entry.counts[name]}</dd>,
            ])}
          </dl>
        )}
        {sections.map(
          ([heading, groups]) =>
            groups.length > 0 && (
              <Fragment key={heading}>
                <h4>{tr(heading)}</h4>
                <ul>
                  {groups.map((group) => (
                    <Line
                      key={group.key}
                      group={group}
                      language={language}
                      title={title}
                      models={project?.interiors?.[entry.key]?.models}
                    />
                  ))}
                </ul>
              </Fragment>
            ),
        )}
        {!planned &&
          entry.groups.every((group) => SHOWN_ONLY_KINDS.has(group.kind)) && (
            <p>{tr("Всё поставлено")}</p>
          )}
      </section>
    );
  });
}

/**
 * Одна точка показа отчёта в редакторе. `editor` — общий редактор перекраски (`useRecolorEditor`): отчёт доступен, пока есть запись установки.
 * Ответ: `more` и `onMore` — пункт меню «⋯», `dialog` — сам отчёт.
 */
export function useServerInstallReport(editor) {
  useTr();
  const language = useUiLanguage();
  const last = useSyncExternalStore(
    subscribeInstallReport,
    currentInstallReport,
  );
  const [open, setOpen] = useState(false);
  /* Отчёт, пришедший до открытия редактора, сам не выскакивает. */
  const seen = useRef(last?.serial ?? 0);
  useEffect(() => {
    if (!last || last.serial === seen.current) return;
    seen.current = last.serial;
    if (notInstalledTotal(last.report) > 0) setOpen(true);
  }, [last]);
  const close = useCallback(() => setOpen(false), []);
  const installed = Boolean(editor.installRecord?.record);
  const available = Boolean(last) && installed;
  return {
    more: available
      ? [
          {
            value: MENU_VALUE,
            label: tr("Отчёт об установке"),
            icon: <ListChecks />,
          },
        ]
      : [],
    onMore: (value) => {
      if (value === MENU_VALUE) setOpen(true);
    },
    dialog:
      open && last ? (
        <Dialog
          title={tr("Отчёт об установке")}
          closeLabel={tr("Закрыть")}
          onClose={close}
          size="md"
          bodyClassName="server-interiors-report"
        >
          <ReportEntries
            report={last.report}
            language={language}
            project={editor.project}
          />
        </Dialog>
      ) : null,
  };
}
