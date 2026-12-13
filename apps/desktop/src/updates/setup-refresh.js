// Свежий установщик из релиза заменяет копию AstralBetaSetup.exe в корне установки.
// Источник один из двух: приложение, которое уже запущено (`resources/setup`), или скачанный релиз в staging
// (`base.zip`): тогда новый установщик ставится ДО применения обновления, и его починки работают в том же обновлении.
import { createHash } from 'node:crypto';
import fsp from 'node:fs/promises';
import { join } from 'node:path';
import { renameWhenFree } from '../atomic-file.js';
import { verifyManifest } from './manifest.js';
import { compareVersions, isValidVersion } from './semver.js';

export const SETUP_RECORD = 'setup.json';

const SETUP_EXE = 'AstralBetaSetup.exe';
const SETUP_ENTRY_DIR = 'resources/setup/';
const BASE_ARCHIVE = 'base.zip';
const HEX_64 = /^[\da-f]{64}$/;
// Предел для установщика и записи о нём в архиве: настоящий ~10 МБ, запись ~100 байт.
const MAX_SETUP_BYTES = 64 * 1024 * 1024;
const MAX_RECORD_BYTES = 4096;

const noop = () => {};
const sha256Of = (buffer) => createHash('sha256').update(buffer).digest('hex');

// Хэш файла; null - файла нет. Прочие ошибки чтения идут наружу.
const hashOrNull = (file) => fsp.readFile(file).then(sha256Of, (failure) => {
  if (failure?.code === 'ENOENT') return null;
  throw failure;
});

// Содержимое JSON-файла или null, если файла нет либо он не разбирается.
async function parseOrNull(file) {
  const text = await fsp.readFile(file, 'utf8').catch(() => null);
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Запись `setup.json` годится: sha256 в 64 знака и версия semver (её же сверяет release:verify).
export const describesSetup = (info) => typeof info?.sha256 === 'string' && HEX_64.test(info.sha256) && isValidVersion(String(info.version));

// Установщик в запущенном приложении: файл на диске, копируется в корень.
export async function bundledSetup(appDir) {
  const folder = join(appDir, 'resources', 'setup');
  const info = await parseOrNull(join(folder, SETUP_RECORD));
  if (!describesSetup(info)) return null;
  const exe = join(folder, SETUP_EXE);
  const { version, sha256 } = info;
  if ((await hashOrNull(exe)) !== sha256) return null;
  return { exe, version, sha256, copyTo: (fresh) => fsp.copyFile(exe, fresh) };
}

// Установщик в скачанном релизе. Подпись манифеста staging и размер base.zip сверяются с ключами клиента; записи
// `resources/setup/*` читаются из архива, sha256 установщика обязан сойтись с `setup.json` оттуда же.
// null - установщика в релизе нет (или релиз без базы); отказ проверки и битый архив идут наружу исключением.
export async function stagedSetup({ staging, keyring }) {
  const archive = join(staging, BASE_ARCHIVE);
  const size = await fsp.stat(archive).then((found) => found.size, (failure) => (failure?.code === 'ENOENT' ? null : Promise.reject(failure)));
  if (size === null) return null;

  const [bytes, signature] = [await fsp.readFile(join(staging, 'manifest.json')), await fsp.readFile(join(staging, 'manifest.sig'), 'utf8')];
  const manifest = verifyManifest({ bytes, signature, keyring });
  if (manifest.artifacts.base.size !== size) throw new Error(`base.zip в staging: размер ${size}, в подписанном манифесте ${manifest.artifacts.base.size}`);

  const { default: unzipper } = await import('unzipper');
  const directory = await unzipper.Open.file(archive);
  const entryAt = (name) => directory.files.find((entry) => entry.type === 'File' && entry.path === `${SETUP_ENTRY_DIR}${name}`);
  const [recordEntry, exeEntry] = [entryAt(SETUP_RECORD), entryAt(SETUP_EXE)];
  if (!recordEntry || !exeEntry) return null;
  if (recordEntry.uncompressedSize > MAX_RECORD_BYTES || exeEntry.uncompressedSize > MAX_SETUP_BYTES) {
    throw new Error('установщик в base.zip больше допустимого размера');
  }

  const info = JSON.parse((await recordEntry.buffer()).toString('utf8'));
  if (!describesSetup(info)) throw new Error('resources/setup/setup.json в base.zip: нужны version (semver) и sha256 (64 знака)');
  const exe = await exeEntry.buffer();
  if (sha256Of(exe) !== info.sha256) throw new Error('установщик в base.zip не сходится с sha256 из resources/setup/setup.json');
  return { version: info.version, sha256: info.sha256, copyTo: (fresh) => fsp.writeFile(fresh, exe) };
}

// Решение о корне установки: оставить, признать актуальным или заменить.
function verdictFor({ installedHash, record, bundled }) {
  if (installedHash === bundled.sha256) return 'current';
  const knownFile = installedHash !== null && record?.sha256 === installedHash;
  if (!knownFile) return 'replace';
  const recorded = String(record.version);
  return isValidVersion(recorded) && compareVersions(recorded, bundled.version) !== -1 ? 'newer-installed' : 'replace';
}

async function writeRecord(paths, bundled) {
  await fsp.mkdir(paths.updateDir, { recursive: true });
  const line = JSON.stringify({ version: bundled.version, sha256: bundled.sha256 });
  await fsp.writeFile(join(paths.updateDir, SETUP_RECORD), `${line}\n`);
}

// Копия из релиза кладётся рядом; пока хэш не сошёлся, на место её не ставим.
async function putFreshCopy(bundled, fresh) {
  await bundled.copyTo(fresh);
  if ((await hashOrNull(fresh)) === bundled.sha256) return;
  await fsp.rm(fresh, { force: true });
  throw new Error('копия нового установщика не сошлась по sha256');
}

async function swapInstaller({ helper, hadInstaller }) {
  const fresh = `${helper}.new`;
  const leftover = `${helper}.old`;
  if (hadInstaller) await renameWhenFree(helper, leftover);
  await renameWhenFree(fresh, helper).catch(async (failure) => {
    if (hadInstaller) await fsp.rename(leftover, helper).catch(noop);
    await fsp.rm(fresh, { force: true }).catch(noop);
    throw failure;
  });
}

function previousNote(record) {
  const was = record?.version;
  return was === undefined || was === null || String(was) === '' ? '' : ` (был ${was})`;
}

// Общий порядок: сравнить корень с найденным установщиком и, если надо, заменить.
async function settle({ paths, bundled, log }) {
  const { helper } = paths;
  const installedHash = await hashOrNull(helper);
  const record = await parseOrNull(join(paths.updateDir, SETUP_RECORD));

  const handlers = {
    async current() {
      if (record?.sha256 !== bundled.sha256) await writeRecord(paths, bundled);
      return { result: 'current', version: bundled.version };
    },
    async 'newer-installed'() {
      return { result: 'newer-installed', version: record.version };
    },
    async replace() {
      await putFreshCopy(bundled, `${helper}.new`);
      await swapInstaller({ helper, hadInstaller: installedHash !== null });
      await writeRecord(paths, bundled);
      await fsp.rm(`${helper}.old`, { force: true }).catch(noop);
      log(`установщик обновлён до ${bundled.version}${previousNote(record)}`);
      return { result: 'replaced', version: bundled.version };
    },
  };
  return handlers[verdictFor({ installedHash, record, bundled })]();
}

export async function refreshSetupHelper({ paths, log = noop }) {
  await fsp.rm(`${paths.helper}.old`, { force: true }).catch(noop);

  const bundled = await bundledSetup(paths.appDir);
  if (bundled === null) return { result: 'no-bundled' };
  return settle({ paths, bundled, log });
}

// Перед применением обновления: установщик из скачанного релиза встаёт на место корневого, если он новее, и применяет
// обновление уже он. Так починки хелпера работают в том же обновлении, которое их привозит.
// Любой отказ (нет установщика в релизе, подпись, архив, занятый файл) - исключением: вызывающий решает, что это не мешает применению.
export async function refreshSetupFromStaging({ paths, staging, keyring, log = noop }) {
  const bundled = await stagedSetup({ staging, keyring });
  if (bundled === null) return { result: 'no-bundled' };
  return settle({ paths, bundled, log });
}
