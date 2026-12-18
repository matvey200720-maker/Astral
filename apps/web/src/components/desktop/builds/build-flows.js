import { humanFailure } from "../../../utils/installFailure.js";
import { partsReplacedByWorks } from "../../../features/catalog/bundles/map-works.js";
import {
  installBuildWorks,
  removeBuildWorks,
} from "../../../features/workshop/work-install/install-build-works.js";
import {
  copyBuildCode,
  encodePortableBuild,
  isBuildCodeTooLarge,
} from "../../../features/builds/portable-code.js";
import { shortenCode } from "../../../features/workshop/works/work-code-share.js";
import { importBuildWorks } from "../../../features/builds/build-works.js";
import {
  forgetBuildWorks,
  rememberBuildWorks,
} from "../../../features/builds/build-works-store.js";
import { forgetBuildChoices } from "../../../features/builds/build-choices-store.js";
import { visibleBuild } from "../../../features/builds/works-switch.js";
import { picturesByStanding } from "../../../features/builds/work-lanes.js";
import { forgetFromCode, rememberFromCode } from "../../../features/builds/code-history.js";
import { appendEntry, installableIds, putFirst, withWorks, without } from "./build-lists.js";
import { composeDraft, importNotice, pickedWorksOf, readPortable, savedNotice } from "./build-draft.js";

// Действия страницы сборок: шаги с ожиданием. Состояние и обратные вызовы страницы
// приходят параметрами (значения текущей отрисовки), своего состояния здесь нет.

// Снимки картинок работ сборки: ложатся при создании и уходят вместе со сборкой (`build-own-covers.js`). Модуль тяжелее страницы, поэтому
// грузится по требованию; сбой тут сборку не трогает.
function keepCovers(works, standing) {
  void import("../../../features/builds/build-own-covers.js")
    .then((own) => own.keepBuildWorkCovers(works, standing))
    .catch(() => {});
}

function dropCovers(removed, remaining) {
  if (!removed?.works?.length) return;
  void import("../../../features/builds/build-own-covers.js")
    .then((own) => own.forgetBuildWorkCovers(removed, remaining))
    .catch(() => {});
}

// Кадры стоящих работ, что не сняты с отметки: из них ложатся снимки сборки там, где снимка редактора нет.
function standingPictures(workItems, skipped) {
  return picturesByStanding((workItems || []).filter((item) => !skipped?.has(item.key)));
}

// Создание: черновик, ответ хозяина, запись в список, итог.
export async function createFlow(input, words, calls) {
  const { copy, worksCopy, language, onNotice } = words;
  const { onCreateProfile, setProfiles, finishCreation, nextName } = calls;
  try {
    const defaultName = nextName();
    const draft = await composeDraft({ ...input, defaultName });
    const answer = await onCreateProfile?.(draft);
    const given = answer || draft;
    let entry = given;
    if (draft.works && !given.works?.length) entry = withWorks(given, draft.works);
    let stored = true;
    if (entry.works?.length) {
      stored = rememberBuildWorks(entry.id, entry.works);
      keepCovers(entry.works, standingPictures(input.workItems, input.skippedWorks));
    }
    setProfiles(appendEntry(entry));
    finishCreation();
    onNotice(savedNotice(copy, worksCopy, stored));
  } catch (error) {
    const failure = humanFailure(error, language);
    onNotice(failure, "error");
  }
}

// Почему код нельзя читать: пусто или слишком велик; null — можно.
function importRefusal(code, copy, worksCopy) {
  if (!code.trim()) return { text: copy.enterCode };
  if (isBuildCodeTooLarge(code)) return { text: worksCopy.codeTooLarge };
  return null;
}

// Импорт по коду: проверка, чтение, ответ хозяина, работы кода, запись и открытие сборки.
export async function importFlow(source, words, after) {
  const { importCode, pastedCode, codePicks, cloudMode, onImportProfile } = source;
  const { copy, worksCopy, language, onNotice } = words;
  const { setProfiles, setImportCode, setCreating, openBuild } = after;
  const refusal = importRefusal(importCode, copy, worksCopy);
  if (refusal) {
    onNotice(refusal.text);
    return;
  }
  try {
    const fullCode = await pastedCode.whenReady(onNotice);
    if (!fullCode) return;
    const read = readPortable(fullCode, codePicks);
    let answer;
    if (cloudMode) answer = await onImportProfile?.(fullCode, read);
    else if (read) answer = read;
    else answer = await onImportProfile?.(fullCode, null);
    if (!answer) return;

    /* Снятая с отметки работа кода не ввозится и в сборку не входит (17.12.2026). */
    const codeWorks = pickedWorksOf((read?.works?.length ? read.works : answer.works) || [], codePicks.pickedWorkCodes);
    let report = null;
    if (codeWorks.length) report = await importBuildWorks(codeWorks);
    let entry = answer;
    if (codeWorks.length && !answer.works?.length) entry = withWorks(answer, codeWorks);
    else if (answer.works?.length && codeWorks.length !== answer.works.length) entry = withWorks(answer, codeWorks);
    let stored = true;
    if (codeWorks.length) stored = rememberBuildWorks(entry.id, codeWorks);

    setProfiles(putFirst(entry));
    rememberFromCode(entry.id);
    setImportCode("");
    setCreating(false);
    const dropped = Number(read?.droppedWorks) || 0;
    onNotice(importNotice({ copy, worksCopy, report, dropped, stored }));
    openBuild(visibleBuild(entry));
  } catch (error) {
    const failure = humanFailure(error, language);
    onNotice(failure);
  }
}

// Установка открытой сборки: моды, затем работы мастерской. Без полёта к «Загрузкам» (владелец 10.12): ход — на кнопке.
export async function installFlow(event, shown, calls) {
  const { build, enabledIds } = shown;
  const { setOpened, onInstallBuild, onNotice, announce, worksCopy } = calls;
  setOpened(null);
  const works = build.works || [];
  const replaced = await partsReplacedByWorks(works);
  const target = { ...build };
  target.modIds = installableIds(build, enabledIds, replaced);
  // Сборку из одних работ модами не трогаем: пустой набор снял бы всё установленное.
  const hasMods = target.modIds.length > 0;
  if (hasMods || works.length === 0) onInstallBuild(target);
  if (works.length === 0) return;
  const notify = (text) => onNotice(text);
  const summary = await installBuildWorks(works, { notify });
  announce(worksCopy.installSummary(summary));
}

// Копирование кода сборки: сжатая запись, буфер обмена, тост или заметка. Отдаёт `{ code, short, note, copied }` — что легло в буфер и легло ли.
// Короткий код тостом не объявляется: его крупно показывает окно «Скопировано» (`ShortCodeDialog`), которое открывает зовущий.
export async function copyFlow(profile, toast, speech) {
  const { copy, onNotice } = speech;
  const encoded = encodePortableBuild(profile);
  const shortened = await shortenCode(encoded);
  const { code, note } = shortened;
  const copied = await copyBuildCode(code);
  if (!copied) onNotice(copy.copyFailed);
  else if (!shortened.short) toast.showCopiedBuild(profile.id);
  if (note) onNotice(note);
  return { ...shortened, copied };
}

// Снятие работ сборки из мастерской.
export async function removeFlow(profile, announce, worksCopy) {
  const summary = await removeBuildWorks(profile.works || []);
  announce(worksCopy.removeSummary(summary));
}

// Удаление: окно сразу закрывается; при отказе хозяина возвращается с заметкой.
export async function deleteFlow(given, words, calls) {
  const { target, profiles, opened } = given;
  const { copy, language, onNotice } = words;
  const { onDeleteProfile, setProfiles, setOpened, setDeleting } = calls;
  setDeleting(null);
  try {
    await onDeleteProfile?.(target);
  } catch (error) {
    setDeleting(target);
    const failure = humanFailure(error, language);
    onNotice(failure);
    return;
  }
  forgetBuildWorks(target.id);
  forgetBuildChoices(target.id);
  forgetFromCode(target.id);
  dropCovers(target, without(profiles, target.id));
  setProfiles(without(profiles, target.id));
  const wasOpened = opened?.id === target.id;
  if (wasOpened) setOpened(null);
  onNotice(copy.deleted);
}
