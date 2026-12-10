// Общий вход «небо части»: проект неба, погода кадра и файлы облаков части — одним объектом. Его зовут и печь обложек (`shooter-service.js`, `sky-quarter-cover.js`), и окно
// предпросмотра карточки: обложка и предпросмотр считают небо из одного и того же, а не каждый по-своему. Чистая функция — без игры, окна, WebGL и тяжёлых модулей.
import { parseProject } from "@modovik/timecycle";
import { cloudSourcesOf } from "./cloud-sky-project.js";
import { coverWeather } from "./cover-weather.js";

/**
 * Небо части: `{ project, projectInvalid, weather, cloudSources }`.
 * - `project` — проект неба, разобранный `parseProject`, или `null`: проекта нет либо он не разобрался;
 * - `projectInvalid` — проект был, а не разобрался: штатное небо игры за небо автора не выдаём, кадр квартала отказывается (причина «project»).
 *   Это и отличает «проекта нет» (`project: null`, `projectInvalid: false`) от «проект не разобрался» (`project: null`, `projectInvalid: true`);
 * - `weather` — погода кадра (`coverWeather`): из ясных, что тронул автор, по приоритету; нет проекта — ясный день игрока;
 * - `cloudSources` — тексты файлов облаков самой части (`cloudSourcesOf`) или `null`, если часть их не несёт;
 * - `skyDome` — байты словаря неба части (`skydome.ytd`) или `null`: его текстуры шума встают в купол вместо игровых (`sky-dome-data.js`, облака купола).
 * @param {{ project?: object|string|null, files?: { name: string, bytes: Uint8Array|string }[] }} input — `project` сырой (как в состоянии обложки), `files` — файлы части
 */
export function partSkyInput({ project = null, files = [] } = {}) {
  let parsed = null;
  let projectInvalid = false;
  if (project) {
    try {
      parsed = parseProject(project);
    } catch {
      projectInvalid = true;
    }
  }
  return Object.freeze({ project: parsed, projectInvalid, weather: coverWeather(parsed), cloudSources: cloudSourcesOf(files), skyDome: skyDomeOf(files) });
}

/** Словарь неба среди файлов части: имя `skydome.ytd` (без учёта регистра, с номером выкладки впереди или без), байты — не текст. */
export function skyDomeOf(files) {
  const file = (files || []).find((item) => /(^|[\\/_-])skydome\.ytd$/i.test(String(item?.name ?? "")));
  const bytes = file?.bytes;
  if (bytes instanceof Uint8Array) return bytes.length ? bytes : null;
  if (bytes instanceof ArrayBuffer) return bytes.byteLength ? new Uint8Array(bytes) : null;
  return null;
}
