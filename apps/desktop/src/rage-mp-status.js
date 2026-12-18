/*
 * Есть ли на этом ПК клиент RAGE MP (GTA 5 RP) — для слов в окне (18.11.2026).
 *
 * Клиент RAGE MP не подключает пакеты дополнений Astral (`update/x64/dlcpacks/astral_*`): растительность, дороги и замена одежды в
 * `astral_clothing` видны в сюжетном режиме и не видны на сервере GTA 5 RP (владелец и журнал тестера beta.108, 18.11.2026; про
 * остальные пакеты подтверждения нет, окно говорит только о подтверждённых — `rage-pack.js`, `RAGE_CONFIRMED_PACKS`). Окно предупреждает об этом человека до «Применить» и после установки, но только если RAGE MP у него
 * есть: тому, кто на GTA 5 RP не играет, эта строка ни к чему. «Есть» — в реестре найден `game_v_path` клиента
 * (`launcher-game-paths.js`, тот же признак, что у строки журнала «RAGE MP (GTA 5 RP): game_v_path …»).
 *
 * Ответ окну — только «найден или нет»: путь окно не получает. Чтение реестра медленное и редко меняется — ответ держится минуту.
 *
 * Папки (17.12.2026): окно может спросить, какие из ЕГО папок игры — папка клиента RAGE MP: `status({ roots: [папка, …] })` отвечает ещё `rageFolders` — те из присланных строк, что совпали
 * с `game_v_path` клиента (`rage-trees-veg-guard.js`). Путь самого клиента окну не уходит; без `roots` ответ прежний. По нему «Библиотека» предупреждает у поставленных «Деревьев» и «Растительности».
 *
 * Majestic (15.12.2026, `majestic-skipped-packs.js`): когда режим RP включён для Majestic, в ответе есть `rpServer: "majestic"` — окно по нему не даёт ставить звук студии (пакет `astral_audio` клиент Majestic пропускает). Не Majestic — ключа нет, ответ прежний.
 */

import { rageGamePath } from "./launcher-game-paths.js";
import { findMajestic, rpModeKindsOn } from "./rp-mode-channel.js";
import { isMajesticRoute } from "./majestic-skipped-packs.js";

const KEEP_MS = 60_000;

/** Сколько папок окно может спросить за раз и какой длины: чужой вход не раздувает ответ. */
const ROOTS_LIMIT = 16;
const ROOT_LENGTH = 520;
const rootsOf = (input) =>
  Array.isArray(input?.roots)
    ? input.roots
        .filter(
          (root) => typeof root === "string" && root.length <= ROOT_LENGTH,
        )
        .slice(0, ROOTS_LIMIT)
    : null;

/**
 * @param {{ read?: () => Promise<string|null|undefined>, majestic?: () => Promise<boolean>, now?: () => number }} [deps]
 * @returns {{ status: (input?: { roots?: string[] }) => Promise<{ found: boolean, majestic?: true, rpServer?: "majestic", rageFolders?: string[] }> }}
 */
export function createRageMpStatus({
  read = () => rageGamePath(),
  majestic = findMajestic,
  now = Date.now,
  env = process.env,
} = {}) {
  let kept = null;
  async function refresh() {
    if (kept && now() - kept.at < KEEP_MS) return reply(kept);
    let rage = null;
    let mj = false;
    try {
      rage = (await read()) || null;
    } catch {
      /* реестра нет или нет доступа — RAGE MP считаем не найденным */
    }
    try {
      mj = (await majestic()) === true;
    } catch {
      /* нет папки — не найден */
    }
    kept = { at: now(), found: Boolean(rage), mj, rage };
    return reply(kept);
  }
  /* `majestic: true` — для own-pack-majestic (rage-pack.js). */
  /* Режим RP (21.11.2026): какие виды идут контейнером — окну, чтобы не обещать «на GTA 5 RP пока не видна» работе, которая ляжет контейнером. Ключ есть, только если хоть один вид включён: выключен — ответ прежний. */
  const reply = ({ found, mj }) => {
    const rpMode = rpModeKindsOn(env);
    const out = mj ? { found, majestic: true } : { found };
    const withMode = Object.values(rpMode).some(Boolean)
      ? { ...out, rpMode }
      : out;
    return isMajesticRoute(env)
      ? { ...withMode, rpServer: "majestic" }
      : withMode;
  };
  return {
    async status(input) {
      const answer = await refresh();
      const roots = rootsOf(input);
      if (!roots) return answer;
      /* Путь клиента — из того же прочтения реестра, что держится минуту: второго чтения нет. Сам путь в ответ не идёт. */
      const guard = await import("./rage-trees-veg-guard.js");
      return {
        ...answer,
        rageFolders: await guard.rageMpFoldersAmong(roots, {
          readRage: () => kept?.rage ?? null,
        }),
      };
    },
  };
}

export function registerRageMpStatusIpc({ IPC, handleIpc, trusted, rage }) {
  handleIpc(IPC.RAGE_MP_STATUS, (event, input) =>
    trusted(event, () => rage.status(input)),
  );
}
