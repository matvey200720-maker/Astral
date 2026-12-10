/*
 * Убрал ли автор редукса облака (05.12.2026): три приёма модов «Нет облаков», после которых в игре облаков нет, хотя файлы облаков у части есть.
 *   rootless — `cloudkeyframes.xml` с корнем `CloudSettingsMap>` без «<» (romarito redux, `cloudKeyframesRootless`);
 *   empty    — `cloudkeyframes.xml` без единого набора, пустой `SettingsMap` (ashy, NICK REDUX V4);
 *   missing  — `weather.xml` автора назначает погоде набор, которого в его `cloudkeyframes.xml` нет (brutal redux: все погоды → `NOclouds`).
 * Обложка неба тогда честно без облаков (`block-capture.js`: «набора с таким именем нет — шапки нет»), а подпись говорит, что это сделал автор.
 * Файла наборов у части нет — облака игры, приёма нет. Негодный файл — не приём (печь отказывает сама), ответ `null`.
 */

import { cloudKeyframesRootless, parseCloudKeyframes } from "./cloud-hats.js";
import { parseWeatherTypes } from "./weather-xml.js";

/**
 * `{ cloudKeyframes?, weather? }` — тексты файлов части; `weatherName` — погода кадра (по умолчанию `CLEAR`).
 * Ответ — `"rootless" | "empty" | "missing"` или `null`.
 */
export function authorCloudsRemoved({ cloudKeyframes = "", weather = "" } = {}, weatherName = "CLEAR") {
  const keyframesText = String(cloudKeyframes || "");
  if (!keyframesText.trim()) return null;
  if (cloudKeyframesRootless(keyframesText)) return "rootless";
  let settings;
  try {
    settings = parseCloudKeyframes(keyframesText, { allowEmpty: true, gameComments: true }).settings;
  } catch {
    return null;
  }
  if (!settings.size) return "empty";
  if (!String(weather || "").trim()) return null;
  let types;
  try {
    types = parseWeatherTypes(weather);
  } catch {
    return null;
  }
  const wanted = String(weatherName || "CLEAR").toUpperCase();
  const set = types.find((type) => String(type.name || "").toUpperCase() === wanted)?.texts?.CloudSettingsName;
  return set && !settings.has(set) ? "missing" : null;
}
