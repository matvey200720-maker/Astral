/*
 * Регистрации прежних слоёв Astral, чьи файлы лежат на месте (14.12.2026).
 *
 * Профиль потерян (переустановка, пустой AppData), а в игре уже стоят пакеты Astral: строки `dlcpacks:/astral_<имя>/` в dlclist.xml
 * и `update:/%PLATFORM%/astral/<имя>.rpf` в content.xml. Состояние этих пакетов не помнит. С 10.10.2026 такие строки считались следами
 * и убирались из основы (`astral-layer.js`, «потерянный профиль»), а реестры собирались заново — только из того, что помнит
 * состояние. Правило верно для следа без файлов: регистрация пустого контейнера роняет игру (ERR_SYS_FILELOAD). Но у пакета,
 * чей хост лежит в `update/x64/dlcpacks/` или чей контейнер лежит в update.rpf, то же правило молча выключало работающие вещи:
 * стенд ганпака (14.12.2026) после установки и снятия оставил игру без `astral_audio`, `astral_clothing`, `astral_places`,
 * `astral_weapons` и `astral_hangar` — файлы на месте, регистраций нет.
 *
 * Правило теперь: след, за которым стоят файлы, — не след, а чужой пакет Astral, и движок его усыновляет.
 *  • DLC — хост `update/x64/dlcpacks/<имя>/dlc.rpf` лежит на диске: запись в `directDlcRegistrations` с владельцем
 *    `@astral-adopted-host`; дальше DLC живёт по общим правилам (его снимает тот, кто его выключает).
 *  • Контейнер — запись `x64/astral/<имя>` лежит в update.rpf: имя в `target.carriedTraces.containers`; реестр content.xml
 *    пишет его вместе с контейнерами работ состояния (`composeAstralContentRegistry`). Наличие в архиве узнаёт провайдер
 *    content.xml методом `containerPresence({ baseArchive, gameRoot, edition, names })` → `Set` имён (у настоящего помощника
 *    это проба записи, `rpf-composer.js`). Нет метода или он упал — контейнер не усыновляется (как до правки: след снимается).
 * Хост «лежит на месте», только если он живой: не пустой, с сигнатурой RPF7 в начале и — когда провайдер dlclist.xml умеет спросить
 * (`dlcListProvider.hostReadable({ hostArchive, gameRoot, edition, name })` → `true`, у настоящего — проба `setup2.xml` помощником) — с `setup2.xml`
 * внутри. Нулевой, обрезанный после обрыва записи или заглушка хост роняет игру при загрузке так же, как пустой контейнер, и усыновляться не должен
 * (замечание лида 14.12.2026). Помощник явно ответил «нет» — хост мёртв; помощник упал или не ответил — решают размер и сигнатура (`ownHostState`).
 * Нет файлов на месте — решение 10.10.2026 в силе: строка снимается, в отчёт идёт «следы убраны».
 *
 * Усыновление — один раз на основу: отметка в `carriedTraces.marks` называет SHA-256 основы, по которой решали. Иначе DLC,
 * которое движок сознательно выключил (хост пуст), возвращался бы в реестр с каждой сборкой, пока в основе остаётся его строка.
 * Отметка и список лежат в снимке контрольной точки (`engine-state.js`) и возвращаются с ней.
 */

import fs from "node:fs/promises";
import { resolveInside } from "./manifest.js";

export const ADOPTED_HOST_OWNER = "@astral-adopted-host";

const DLC_NAME = /^astral_[a-z0-9_]+$/;
const CONTAINER_NAME = /^[a-z0-9][a-z0-9._-]{0,119}\.rpf$/;
/* Настоящий архив RPF7 начинается байтами 37 46 50 52 (магия 0x52504637, записанная младшим концом вперёд, `RPF7_MAGIC` в `@modovik/rpf7`). Прежний
   разбор искал ASCII `RPF7` (52 50 46 37) — такого начала у настоящих хостов нет, и `ownHostState` называл мёртвым каждый настоящий хост: стенд 16.12.2026 на
   копии игры с настоящими папками astral_audio, astral_clothing, astral_places, astral_trees потерял их строки в dlclist.xml. ASCII `RPF7` остаётся
   принятым — так начинаются условные хосты в тестах (в сторону «не выключать работающее»). */
const RPF7_SIGNATURES = [
  Buffer.from([0x37, 0x46, 0x50, 0x52]),
  Buffer.from("RPF7", "latin1"),
];
const RPF7_SIGNATURE_BYTES = 4;
const lower = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase();
const unique = (values) =>
  [...new Set(values.map(lower))].sort((a, b) => a.localeCompare(b));

/** Контейнеры, которые движок усыновил (строчные имена `astral_<имя>.rpf`, по алфавиту). */
export const adoptedContainerNames = (target) =>
  unique(Object.keys(target?.carriedTraces?.containers || {}));

export const ownDlcHostEntry = (name) =>
  `update/x64/dlcpacks/${lower(name)}/dlc.rpf`;

/**
 * Что известно о хосте своего DLC: `alive` | `dead` | `unknown`.
 *  • `dead` — ответ получен: файла нет, он не обычный, нулевого размера, без сигнатуры RPF7 в начале, или помощник явно ответил «`setup2.xml` нет»
 *    (`dlcListProvider.hostReadable` → `false`, без него игра пакет не смонтирует);
 *  • `alive` — размер больше нуля и RPF7 на месте, а помощник подтвердил `setup2.xml`, не спрашивался или СБОЙНУЛ: таймаут, ArchiveFix, антивирус держит
 *    файл — сбой помощника не ответ «нет», и живые моды игрока из-за него не выключаются (замечание лида 14.12.2026), решают размер и сигнатура;
 *    файл не прочитался с головы (занят) при ненулевом размере — тоже по размеру;
 *  • `unknown` — самого файла не удалось даже осмотреть (отказ доступа, не «нет файла»): ни усыновить, ни снять.
 */
export async function ownHostState({
  target,
  root,
  name,
  dlcListProvider = null,
}) {
  let file;
  let size;
  try {
    file = resolveInside(root, ownDlcHostEntry(name));
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size <= 0)
      return "dead";
    size = stat.size;
  } catch (error) {
    return error?.code === "ENOENT" || error?.code === "ENOTDIR"
      ? "dead"
      : "unknown";
  }
  let handle = null;
  try {
    handle = await fs.open(file, "r");
    const head = Buffer.alloc(RPF7_SIGNATURE_BYTES);
    const { bytesRead } = await handle.read(head, 0, head.length, 0);
    if (
      bytesRead < head.length ||
      !RPF7_SIGNATURES.some((signature) => head.equals(signature))
    )
      return "dead";
  } catch {
    /* файл не прочитался с головы (занят) — размер у него есть, решает он */
    if (!(size > 0)) return "dead";
  } finally {
    await handle?.close().catch(() => {});
  }
  if (typeof dlcListProvider?.hostReadable !== "function") return "alive";
  try {
    const answer = await dlcListProvider.hostReadable({
      hostArchive: file,
      gameRoot: root,
      edition: target?.edition,
      name,
    });
    return answer === false ? "dead" : "alive";
  } catch {
    return "alive";
  }
}

/** Хост живой: усыновляется только такой (`unknown` не усыновляется — лучше след, чем регистрация вслепую). */
export const ownHostAlive = async (options) =>
  (await ownHostState(options)) === "alive";

/** Что из названного лежит на месте: живые хосты DLC — на диске, контейнеры — в архиве (`archivePath`), если провайдер умеет ответить. */
export async function presentTraces({
  target,
  root,
  archivePath,
  contentXmlProvider,
  dlcListProvider = null,
  containers = [],
  dlcs = [],
}) {
  const present = { containers: [], dlcs: [] };
  if (root) {
    for (const name of unique(dlcs)) {
      if (!DLC_NAME.test(name)) continue;
      if (await ownHostAlive({ target, root, name, dlcListProvider }))
        present.dlcs.push(name);
    }
  }
  const names = unique(containers).filter((name) => CONTAINER_NAME.test(name));
  if (
    names.length &&
    archivePath &&
    typeof contentXmlProvider?.containerPresence === "function"
  ) {
    try {
      const there = await contentXmlProvider.containerPresence({
        baseArchive: archivePath,
        gameRoot: root,
        edition: target?.edition,
        names,
      });
      present.containers = names.filter((name) => there?.has?.(name));
    } catch {
      present.containers = [];
    }
  }
  return present;
}

/** Записать усыновление в состояние. Уже стоящая запись остаётся как есть: её владелец — не мы. */
export function adoptTraces(target, { containers = [], dlcs = [] }) {
  const at = new Date().toISOString();
  for (const name of unique(dlcs)) {
    target.directDlcRegistrations ||= {};
    if (!target.directDlcRegistrations[name])
      target.directDlcRegistrations[name] = {
        owner: ADOPTED_HOST_OWNER,
        registeredAt: at,
        adopted: true,
      };
  }
  for (const name of unique(containers)) {
    target.carriedTraces ||= {};
    target.carriedTraces.containers ||= {};
    if (!target.carriedTraces.containers[name])
      target.carriedTraces.containers[name] = { adoptedAt: at };
  }
}

/**
 * Разделить следы на усыновляемые (файлы на месте) и остальные; усыновить первые.
 * @returns {Promise<{ carried: {containers: string[], dlcs: string[]}, rest: {containers: string[], dlcs: string[]} }>}
 */
export async function carryPresentTraces({
  target,
  root,
  archivePath,
  contentXmlProvider,
  dlcListProvider = null,
  traces,
}) {
  const present = await presentTraces({
    target,
    root,
    archivePath,
    contentXmlProvider,
    dlcListProvider,
    containers: traces?.containers || [],
    dlcs: traces?.dlcs || [],
  });
  adoptTraces(target, present);
  const keepRest = (all, taken) =>
    (all || []).filter((name) => !taken.includes(lower(name)));
  return {
    carried: present,
    rest: {
      containers: keepRest(traces?.containers, present.containers),
      dlcs: keepRest(traces?.dlcs, present.dlcs),
    },
  };
}

const markKey = (archiveTarget, kind) => `${lower(archiveTarget)}|${kind}`;

/**
 * Сборка реестра застала в основе строки Астрала, которых состояние не знает (основа не очищалась: первая сборка по живому
 * архиву, хост оружия, любая запись без подготовки слоя). Усыновляет те, за которыми файлы, — один раз на основу.
 * @param {"content"|"dlc"} kind
 * @param {string[]} removed имена строк, снятых с основы (`ensureRegistryBase`)
 * @returns {Promise<boolean>} состояние изменилось
 */
export async function adoptBaseTraces({
  target,
  archiveTarget,
  kind,
  baseSha256,
  baseArchivePath,
  removed,
  contentXmlProvider,
  dlcListProvider = null,
}) {
  const names = unique(removed || []);
  if (!names.length || !baseSha256) return false;
  const key = markKey(archiveTarget, kind);
  if (target.carriedTraces?.marks?.[key] === baseSha256) return false;
  const known =
    kind === "dlc"
      ? Object.keys(target.directDlcRegistrations || {}).map(lower)
      : adoptedContainerNames(target);
  const foreign = names.filter((name) => !known.includes(name));
  const present = await presentTraces({
    target,
    root: target.gameRoot,
    archivePath: baseArchivePath,
    contentXmlProvider,
    dlcListProvider,
    containers: kind === "content" ? foreign : [],
    dlcs: kind === "dlc" ? foreign : [],
  });
  /* Контейнер, чьё наличие спросить нечем (нет метода), отметки не получает: ответит следующая сборка, у которой метод есть. */
  const askable =
    kind === "dlc" ||
    typeof contentXmlProvider?.containerPresence === "function";
  adoptTraces(target, present);
  if (!askable) return present.dlcs.length + present.containers.length > 0;
  target.carriedTraces ||= {};
  target.carriedTraces.marks ||= {};
  target.carriedTraces.marks[key] = baseSha256;
  return true;
}

/**
 * Усыновлённое, чего в живом архиве больше нет, из состояния уходит: игра обновилась или файлы проверены, а регистрация без файла роняет игру.
 * Контейнеры — по ответу провайдера (нечем спросить — остаются), DLC — по хосту на диске (`ownHostState`): мёртвый хост уходит из усыновлённых, сбой помощника — нет.
 */
export async function dropVanishedAdopted({
  target,
  root,
  archivePath,
  contentXmlProvider,
  dlcListProvider = null,
}) {
  const dropped = { containers: [], dlcs: [] };
  const names = adoptedContainerNames(target);
  if (
    names.length &&
    typeof contentXmlProvider?.containerPresence === "function"
  ) {
    try {
      const there = await contentXmlProvider.containerPresence({
        baseArchive: archivePath,
        gameRoot: root,
        edition: target.edition,
        names,
      });
      for (const name of names)
        if (!there?.has?.(name)) {
          delete target.carriedTraces.containers[name];
          dropped.containers.push(name);
        }
    } catch {
      /* ответа нет — всё остаётся как есть */
    }
  }
  for (const [name, registration] of Object.entries(
    target?.directDlcRegistrations || {},
  )) {
    if (registration?.owner !== ADOPTED_HOST_OWNER) continue;
    /* Снимается только то, о чём получен ответ «мёртв»: сбой помощника или недоступный файл усыновлённого хоста не выключают (`ownHostState`). */
    if (
      (await ownHostState({ target, root, name, dlcListProvider })) === "dead"
    ) {
      delete target.directDlcRegistrations[name];
      dropped.dlcs.push(lower(name));
    }
  }
  return dropped;
}
