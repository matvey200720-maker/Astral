/* Поток подкраски неба (таймциклы). Ход — `tint-serve.js`, список видов по потокам — `TINT_WORKERS` (`tint-kinds.js`). */
import * as sky from "@modovik/timecycle";
import { serveTint } from "./tint-serve.js";

serveTint({ sky });
