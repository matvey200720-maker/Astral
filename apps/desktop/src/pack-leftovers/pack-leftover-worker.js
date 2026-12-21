/* Поток сверки и возврата паков с изменениями без записи (`pack-leftover-job.js`): ответ — одним сообщением. */

import { parentPort, workerData } from "node:worker_threads";
import { runPackLeftoverScan } from "./pack-leftover-job.js";

try {
  parentPort.postMessage({ result: await runPackLeftoverScan(workerData) });
} catch (error) {
  parentPort.postMessage({ error: String(error?.message || error) });
}
