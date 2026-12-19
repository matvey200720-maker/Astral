/*
 * Набор огней вдали какого-то пака не встал (`summary.lodPackError`): установка цела, но часть дальних огней осталась из игры —
 * об этом строка с причиной словами отказов. Совет семьи не берём: «в игру ничего не записано» здесь неправда.
 */
import { describeInstallFailure } from "../../../utils/installFailure.js";

export function farLightsMiss(result) {
  const error = result?.summary?.lodPackError;
  if (!error) return "";
  return describeInstallFailure(new Error(error))?.reason || "";
}
