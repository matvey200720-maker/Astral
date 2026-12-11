/* Поток подкраски арен: разборщик тянет опись арен. Ход — `tint-serve.js`, список видов по потокам — `TINT_WORKERS` (`tint-kinds.js`). */
import * as arenas from "@modovik/climb-contract/recolor/arenas";
import { serveTint } from "./tint-serve.js";

serveTint({ arenas });
