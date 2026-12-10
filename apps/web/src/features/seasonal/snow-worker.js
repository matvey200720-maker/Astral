// Поток снега (08.12.2026): холсты снега, отданные окном через `transferControlToOffscreen` (`snow-thread.js`), рисуются здесь тем же
// `snow-engine.js` — со своими кадрами и отрисовкой; главный поток окна снегом не занят.
//   adopt   — холст перешёл к потоку (один раз на <canvas>);
//   create  — снегопад на нём с настройками (прежний, если был, снимается);
//   resize / play / still / destroy — как у `createSnowfall`;
//   forget  — <canvas> в окне собран сборщиком мусора: холст больше не нужен.
import { createSnowfall } from "./snow-engine.js";

const canvases = new Map();
const falls = new Map();

function drop(id) {
  falls.get(id)?.destroy();
  falls.delete(id);
}

self.onmessage = ({ data }) => {
  const { id, type } = data || {};
  if (type === "adopt") {
    canvases.set(id, data.canvas);
    return;
  }
  if (type === "create") {
    drop(id);
    const canvas = canvases.get(id);
    const fall = canvas ? createSnowfall(canvas, data.options || {}) : null;
    if (fall) falls.set(id, fall);
    return;
  }
  if (type === "forget") {
    drop(id);
    canvases.delete(id);
    return;
  }
  const fall = falls.get(id);
  if (!fall) return;
  if (type === "resize") fall.resize(data.width, data.height, data.ratio);
  else if (type === "play") fall.play(Boolean(data.on));
  else if (type === "still") fall.still(Boolean(data.on));
  else if (type === "destroy") drop(id);
};
