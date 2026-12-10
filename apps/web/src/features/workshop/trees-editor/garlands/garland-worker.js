/* Поток расчёта гирлянды дерева (`garland-job.js`): ствол, крона и сетки огоньков вне главного потока окна. */

import { answer, createGarlandJob, transferables } from "./garland-job.js";

const job = createGarlandJob();

self.onmessage = (event) => {
  const reply = answer(job, event.data);
  self.postMessage(reply, reply.ok ? transferables(reply.result) : []);
};
