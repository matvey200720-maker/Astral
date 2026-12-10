/*
 * Машина кадра маячков для студии: читается из игры, только когда раздел
 * открыт (это разбор x64e.rpf и update.rpf), и подписи под кадром.
 */

import { useEffect, useState } from "react";
import { currentUiLanguage } from "../../../../locales/ui.js";
import { failureReason } from "../../../../utils/installFailure.js";
import { loadVehicleSirens } from "./vehicle-sirens-base.js";

const LOADING = Object.freeze({ car: null, missing: false, failure: "" });

/** `{ car, missing, failure }`: `car` — `null`, пока читается; `missing` — главный процесс старее окна. */
export function useVehicleSirensCar(gameRoot, active) {
  const [state, setState] = useState({ root: "", ...LOADING });
  useEffect(() => {
    if (!active || !gameRoot) return undefined;
    let cancelled = false;
    loadVehicleSirens(gameRoot)
      .then((result) => {
        if (!cancelled)
          setState({
            root: gameRoot,
            car: result || false,
            missing: !result,
            failure: "",
          });
      })
      .catch((error) => {
        if (!cancelled)
          setState({
            root: gameRoot,
            car: false,
            missing: false,
            failure: failureReason(error, currentUiLanguage()),
          });
      });
    return () => {
      cancelled = true;
    };
  }, [gameRoot, active]);
  return state.root === gameRoot ? state : LOADING;
}

/** Строка под кадром — одна и короткая; жёлтая — только то, что человек может исправить. */
export function vehicleSirensStageLines({ tr, gameRoot, state }) {
  if (!gameRoot)
    return {
      line: tr(
        "Подключите GTA V — полицейская машина и маячки берутся из вашей игры.",
      ),
      warn: true,
      title: "",
    };
  if (state.car === null)
    return {
      line: tr("Читаем полицейскую машину из вашей GTA V…"),
      warn: false,
      title: "",
    };
  if (state.missing)
    return {
      line: tr("Перезапустите Astral — тогда маячки появятся в кадре."),
      warn: true,
      title: "",
    };
  if (state.car === false)
    return {
      line: tr("Маячки вашей GTA V не прочитались — в кадре их нет."),
      warn: true,
      title: state.failure ? tr(state.failure) : "",
    };
  if (state.car.status !== "ready")
    return { line: tr(state.car.reason || ""), warn: true, title: "" };
  return { line: "", warn: false, title: "" };
}
