/*
 * Страховка кэша человека от тестов (04.12.2026): точки отката (`nativeRestorePointsRoot`) и журнал хоста (`native-host.log`) под тестом
 * не ложатся в настоящий `%LOCALAPPDATA%\Astral`. `scripts/test-core.mjs` ставит свои `ASTRAL_RESTORE_POINTS_ROOT` и `ASTRAL_HOST_LOG`, но файл,
 * запущенный мимо него (`node --test tests/x.test.js`), их не получал: с 03.12 20:15 по 04.12 10:45 UTC так в кэш владельца
 * легли 118 точек из 67 игр-двойников во временных папках, которых уже нет.
 *
 * Правило: процесс запущен `node --test` (`NODE_TEST_CONTEXT`), своей переменной нет, а путь лёг бы внутрь `LOCALAPPDATA`, с каким процесс
 * стартовал, — путь уходит во временную папку процесса с тем же хвостом. Тест, что подменил `LOCALAPPDATA` на свою папку, получает путь в ней,
 * как прежде; приложение (`NODE_TEST_CONTEXT` нет) — без изменений. Временная папка (`%TEMP%` по умолчанию лежит внутри `LOCALAPPDATA`) — не
 * кэш человека: песочницы тестов в ней остаются на месте.
 *
 * Не закрыто: файл тестов, запущенный просто `node tests/x.test.js`, `NODE_TEST_CONTEXT` не получает (его ставит только `node --test` дочерним
 * процессам) и пишет, как приложение. Угадывать тест по имени файла или стеку не стали: ошибка такой догадки увела бы точки приложения.
 */
import os from "node:os";
import path from "node:path";

const STARTUP_LOCAL_APP_DATA = process.env.LOCALAPPDATA;
const STARTUP_TEMP = os.tmpdir();

/* Временная папка этого процесса для путей, отведённых от кэша человека. */
export const testCacheRoot = () =>
  path.join(os.tmpdir(), `astral-test-cache-${process.pid}`);

/* Хвост пути `file` внутри `root` (`""` — сам `root`); вне его — `null`. */
function tailInside(root, file) {
  if (!root || !file) return null;
  const rel = path.relative(path.resolve(root), path.resolve(file));
  if (rel === "") return "";
  return rel.startsWith("..") || path.isAbsolute(rel) ? null : rel;
}

/** Путь, который под `node --test` лёг бы в настоящий `LOCALAPPDATA`, — во временную папку процесса; иначе как есть. */
export function awayFromUserCache(
  file,
  { underTest = Boolean(process.env.NODE_TEST_CONTEXT) } = {},
) {
  if (!underTest) return file;
  const rel = tailInside(STARTUP_LOCAL_APP_DATA, file);
  if (rel === null) return file;
  if (
    tailInside(os.tmpdir(), file) !== null ||
    tailInside(STARTUP_TEMP, file) !== null
  )
    return file;
  return path.join(testCacheRoot(), rel);
}
