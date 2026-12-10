/*
 * Запасной выключатель деревьев для GTA 5 RP (09.12.2026, по слову ведущей; ВЫКЛЮЧЕН, пока она не включит).
 *
 * Зачем. Падение клиента RAGE MP на ранней загрузке (`RAGE-CRASH-0912.md`, memmove в `multiplayer.dll`, 25-я секунда,
 * загрузка типов карты) сошлось на пакете «Гирлянды и листопад»: без контейнера `x64/astral/astral_trees.rpf` игра не
 * падает. Подозрение — 12 ядерных `.ytyp` (`v_trees`, `v_palm`…), которые листопад переписывает с новыми
 * расширениями частиц, и нативный патч `entityfx.dat`. Копии `dlc_patch` стояли и в запусках без падения; свой пакет
 * `astral_trees` клиент не подключает. Гирлянды — только модели, они на старте не нужны.
 *
 * Что делает. На маршруте GTA 5 RP (режим RP, `rp-mode-channel.js`) ядерные описания в пакет деревьев не кладутся
 * (`compileTreeLeaves(…, { skipCoreYtyp })`): листопад остаётся на деревьях из паков и на метках игры (замена в
 * `entityfx.dat`, описаний не трогает); деревья с ядерным описанием и своей ступенью называются в итоге окна. Гирлянды,
 * модели и сюжет не меняются.
 *
 * Включение (любое одно):
 *  • `TREES_RP_SAFE_BUILD = true` — сборочный флаг (решение ведущей, правка одной строки);
 *  • `ASTRAL_TREES_RP_SAFE=on` — слово в окружении (стенд, проверка владельца).
 * `ASTRAL_TREES_RP_SAFE=off` (и `0`, `false`, `no`) сильнее сборочного флага. Вне маршрута GTA 5 RP (режим RP не
 * включён: сюжет, «Где играю» — «Только сюжет») выключатель ничего не меняет.
 *
 * Работа на момент установки запоминается в записке патча (`tree-leaves.js`, `rpSafe`): пересборка библиотекой идёт по
 * ней, а не по окружению того дня.
 */

import { rpModeKindsOn } from "./rp-mode-channel.js";

export const TREES_RP_SAFE_ENV = "ASTRAL_TREES_RP_SAFE";

/** Сборочный флаг. ВЫКЛ: деревья ставятся как раньше, пока ведущая не скажет иное. */
export const TREES_RP_SAFE_BUILD = false;

const ON_WORDS = new Set(["on", "1", "true", "yes"]);
const OFF_WORDS = new Set(["off", "0", "false", "no"]);

/** Идёт ли установка по маршруту GTA 5 RP: режим RP перевёл хотя бы один вид на контейнер. */
export const onRpRoute = (env = process.env) =>
  Object.values(rpModeKindsOn(env)).some(Boolean);

/**
 * Не писать ли ядерные описания листопада в пакет деревьев сейчас.
 * @param {{ env?: object, build?: boolean }} [options] `build` — сборочный флаг (тесты подают свой).
 */
export function treesRpSafe({
  env = process.env,
  build = TREES_RP_SAFE_BUILD,
} = {}) {
  const word = String(env?.[TREES_RP_SAFE_ENV] ?? "")
    .trim()
    .toLowerCase();
  if (OFF_WORDS.has(word)) return false;
  if (!(build === true || ON_WORDS.has(word))) return false;
  return onRpRoute(env);
}
