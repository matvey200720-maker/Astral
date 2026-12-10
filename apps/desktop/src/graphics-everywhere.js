import fs from "node:fs/promises";
import path from "node:path";
import {
  applyGraphicsTemplate,
  graphicsTargets,
  graphicsValuesForEdition,
  readGraphicsSettings,
  restoreGraphicsSettings,
  templateValues,
} from "./game-settings.js";
import { majesticSettingsFile, seedSettingsFile } from "./majestic-profile.js";
import { settingsFileLabel } from "./settings-file-guard.js";

const exists = (file) =>
  fs.stat(file).then(
    () => true,
    () => false,
  );

/*
 * Профиль Majestic (слово владельца 04.12.2026). Клиент Majestic читает
 * `settings.xml` из своей папки (`majestic-profile.js`): шаблон ложится и
 * туда. Это не издание — та же GTA V Legacy, поэтому в `editions` его нет:
 * ответ несёт отдельное поле `majestic`. У файла свой исходник «до Astral»
 * (`<stateDir>/majestic`), а общий исходник «Документов» он не занимает
 * (`remember: false`). Файла в профиле ещё нет — первой туда идёт копия
 * настроек из «Документов», снятая до записи шаблона.
 */
const MAJESTIC_STATE = "majestic";

async function majesticGraphicsTarget(legacyFile, stateDir) {
  if (!legacyFile || !stateDir) return null;
  const file = await majesticSettingsFile(legacyFile).catch(() => null);
  if (!file) return null;
  return {
    edition: "Legacy",
    file,
    stateDir: path.join(path.resolve(stateDir), MAJESTIC_STATE),
  };
}

const failure = (error) => String(error?.message || error);

/*
 * Сбой одного файла не роняет остальные (журнал игрока 09.12.2026: Legacy
 * записывался, а на «GTAV Enhanced» падало EPERM — и окно сообщало об отказе
 * всего, не перечитывая файл). Каждая цель пробуется отдельно; кому не
 * повезло — попадает в `failed` с именем файла и причиной, окно говорит,
 * где встало, а где нет. Не встало нигде — бросается первый отказ: он сам
 * называет файл и что сделать.
 */
const failureOf = (target, error) => ({
  edition: target.edition,
  file: target.file,
  label: settingsFileLabel(target.file),
  message: failure(error),
});

/** Шаблон — во все найденные файлы изданий и в профиль Majestic; ответ — по изданию. */
export async function applyGraphicsEverywhere(input, legacyFile, stateDir) {
  const results = [];
  const failed = [];
  let firstRefusal = null;
  const majestic = await majesticGraphicsTarget(legacyFile, stateDir);
  /* Копия для профиля Majestic снимается до записи шаблона: туда идёт то, что стояло у человека. */
  const legacyBefore = majestic
    ? await fs.readFile(legacyFile).catch(() => null)
    : null;
  for (const target of graphicsTargets(legacyFile, stateDir)) {
    if (!(await exists(target.file))) continue;
    /* Неизвестный шаблон — отказ всей заявки, а не одного файла: проверка вне `try`. */
    const values = graphicsValuesForEdition(
      templateValues(input),
      target.edition,
    );
    try {
      results.push({
        edition: target.edition,
        ...(await applyGraphicsTemplate(
          { id: input?.id, values },
          target.file,
          target.stateDir,
        )),
      });
    } catch (error) {
      firstRefusal ||= error;
      failed.push(failureOf(target, error));
    }
  }
  /* Профиль Majestic — после изданий: отказ всех файлов «Документов» не оставляет шаблон в одном Majestic. */
  let majesticResult = null;
  if (majestic && !(failed.length && !results.length)) {
    try {
      await seedSettingsFile(majestic.file, legacyBefore);
      if (await exists(majestic.file))
        majesticResult = await applyGraphicsTemplate(
          { id: input?.id, values: templateValues(input) },
          majestic.file,
          majestic.stateDir,
          { remember: false },
        );
    } catch (error) {
      majesticResult = { applied: false, message: failure(error) };
    }
  }
  if (!results.length && !majesticResult?.applied) {
    if (firstRefusal) throw firstRefusal;
    throw new Error(
      majesticResult?.message ||
        "settings.xml не найден. Сначала запустите GTA V хотя бы один раз.",
    );
  }
  return {
    applied: true,
    id: String(input?.id || ""),
    editions: results.map((item) => item.edition),
    results,
    ...(failed.length ? { failed } : {}),
    ...(majesticResult ? { majestic: majesticResult } : {}),
  };
}

/** Чтение: Legacy, а если его нет — Enhanced; плюс какие издания найдены. */
export async function readGraphicsEverywhere(legacyFile, stateDir) {
  const found = [];
  for (const target of graphicsTargets(legacyFile, stateDir))
    if (await exists(target.file)) found.push(target);
  /* Играли только через Majestic — файла в «Документах» нет: страница читает профиль Majestic. */
  const majestic = await majesticGraphicsTarget(legacyFile, stateDir);
  const majesticFound = Boolean(majestic && (await exists(majestic.file)));
  const primary =
    found[0] ||
    (majesticFound ? majestic : graphicsTargets(legacyFile, stateDir)[0]);
  const read = await readGraphicsSettings(
    primary.file,
    primary.stateDir,
    primary.edition,
  );
  return {
    ...read,
    edition: primary.edition,
    editions: found.map((item) => item.edition),
    /* Шаблон ляжет и в профиль Majestic: строка состояния говорит об этом. */
    majestic: Boolean(
      majestic &&
      (majesticFound || found.some((item) => item.edition === "Legacy")),
    ),
  };
}

/** «Стандарт» — в каждом файле, где Astral что-то менял. */
export async function restoreGraphicsEverywhere(legacyFile, stateDir) {
  const results = [];
  const failed = [];
  let firstRefusal = null;
  for (const target of graphicsTargets(legacyFile, stateDir)) {
    if (!(await exists(target.file))) continue;
    const state = await readGraphicsSettings(target.file, target.stateDir);
    if (!state.canRestore) continue;
    try {
      results.push({
        edition: target.edition,
        ...(await restoreGraphicsSettings(target.file, target.stateDir)),
      });
    } catch (error) {
      firstRefusal ||= error;
      failed.push(failureOf(target, error));
    }
  }
  const majestic = await majesticGraphicsTarget(legacyFile, stateDir);
  let majesticResult = null;
  if (majestic && (await exists(majestic.file))) {
    try {
      const state = await readGraphicsSettings(
        majestic.file,
        majestic.stateDir,
      );
      if (state.canRestore)
        majesticResult = await restoreGraphicsSettings(
          majestic.file,
          majestic.stateDir,
        );
    } catch (error) {
      majesticResult = { restored: false, message: failure(error) };
    }
  }
  if (!results.length && !majesticResult?.restored) {
    if (firstRefusal) throw firstRefusal;
    throw new Error(
      majesticResult?.message ||
        "Astral ещё не менял настройки графики — возвращать нечего.",
    );
  }
  return {
    restored: true,
    editions: results.map((item) => item.edition),
    results,
    ...(failed.length ? { failed } : {}),
    ...(majesticResult ? { majestic: majesticResult } : {}),
  };
}
