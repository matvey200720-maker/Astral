/*
 * Общие блоки нового вида мастерской «Вариант 1 — на месте строки» (слово владельца 10.12.2026, только альфа).
 * Записка с API и примером — `docs/handoff/helpers-1010/design-v1-core.md`. Выключатель —
 * `features/workshop/workshop-v1/enabled.js` (`workshopV1Enabled()`), правило выделения на кадре — `stage-selection.js`.
 */
export {
  V1Layers,
  V1Divider,
  V1Group,
  V1ResetBar,
  V1AddRow,
  useV1Layers,
} from "./V1Layers.jsx";
export {
  V1Row,
  V1AllAtOnce,
  V1RowMenu,
  V1RowEye,
  V1RowAction,
  v1RowActionTag,
  v1MenuOptions,
  v1RowEye,
  useOpenV1Row,
} from "./V1Row.jsx";
export { V1Gallery, V1UploadTile, v1LoadKind } from "./V1Gallery.jsx";
export {
  V1SyllableMeasure,
  V1Syllables,
  measureV1Syllables,
} from "./V1Syllables.jsx";
export { V1Part } from "./V1Part.jsx";
export { V1Required } from "./V1Required.jsx";
export {
  V1RequiredContext,
  V1RequiredOffscreen,
  createV1RequiredRegistry,
  useV1RequiredRegistry,
  useV1RequiredGate,
  useV1RequiredOffscreen,
} from "./required.js";
export { V1Help, V1HelpNote, v1HelpLines, useV1HelpSink } from "./V1Help.jsx";
export { V1Fine, V1Field } from "./V1Fine.jsx";
export { V1StageOutline } from "./V1StageOutline.jsx";
export { useStageSelection, stageSelectionLook } from "./stage-selection.js";
export {
  workshopV1Enabled,
  useWorkshopV1,
} from "../../../features/workshop/workshop-v1/enabled.js";
