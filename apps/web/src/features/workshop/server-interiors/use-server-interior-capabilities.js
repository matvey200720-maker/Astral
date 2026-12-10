/*
 * «Интерьеры серверов»: возможности открытого редактора. Считаются той же функцией таблицы (`server-interiors-capabilities.js`) с разрешениями последнего
 * сухого плана и меняются, когда план ответил.
 */

import { useMemo, useSyncExternalStore } from "react";
import { serverInteriorCapabilities } from "./server-interiors-capabilities.js";
import {
  currentPlanPolicy,
  serverPlanPolicy,
  subscribePlanPolicy,
} from "./server-interiors-install-plan.js";

export function useServerInteriorCapabilities(project) {
  const policy = useSyncExternalStore(subscribePlanPolicy, currentPlanPolicy);
  return useMemo(
    () =>
      serverInteriorCapabilities(project, serverPlanPolicy(project, policy)),
    [project, policy],
  );
}
