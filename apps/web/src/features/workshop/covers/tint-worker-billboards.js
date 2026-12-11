/* Поток подкраски билбордов: разборщик тянет опись щитов (сотни килобайт) — поэтому отдельно. Ход — `tint-serve.js`, список видов по потокам — `TINT_WORKERS` (`tint-kinds.js`). */
import * as billboards from "@modovik/climb-contract/recolor/billboards";
import { serveTint } from "./tint-serve.js";

serveTint({ billboards });
