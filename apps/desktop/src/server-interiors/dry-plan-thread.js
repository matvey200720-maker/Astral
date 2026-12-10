/*
 * «Интерьеры серверов»: сухой план в потоке чтения игры (`game-read-host.js`). Сборка та же (`serverInteriorsDryPlan`), но разбор моделей, сжатие и
 * покраска пикселей идут не в главном процессе — окно не замерзает на плане. Нативный хост живёт в главном потоке: его вызовы идут мостом
 * инструментов (`tools.native`), журнал — в журнал приложения тем же мостом потока.
 */
import { appLog } from "../app-log.js";
import { compileWithGameDonor } from "../game-donor.js";
import { provisionArchiveSupport } from "../loader-provisioner.js";
import { serverInteriorsDryPlan } from "./dry-plan.js";

/** `input` — как у канала плана (с ключами от хоста чтения); `tools.native(команда, вход)` — вызов нативного хоста в главном потоке. */
export function readServerInteriorsDryPlan(input, stateDir, tools = {}) {
  const compile = (command, payload) =>
    compileWithGameDonor(command, payload, {
      stateDir,
      call: (name, body) => tools.native(name, body),
      provision: provisionArchiveSupport,
      log: (entry) => appLog.record(entry),
    });
  const plan = tools.plan || serverInteriorsDryPlan;
  return plan({ stateDir, input, deps: { compile } });
}
