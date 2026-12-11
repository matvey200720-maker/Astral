/* Поток подкраски улиц: вода, дороги, растительность, остановки, фонари. Ход — `tint-serve.js`, список видов по потокам — `TINT_WORKERS` (`tint-kinds.js`). */
import * as water from "@modovik/climb-contract/recolor/water";
import * as roads from "@modovik/climb-contract/recolor/roads";
import * as vegetation from "@modovik/climb-contract/recolor/vegetation";
import * as busstops from "@modovik/climb-contract/recolor/busstops";
import * as lamps from "@modovik/street-light-contract/lamps";
import { serveTint } from "./tint-serve.js";

serveTint({ water, roads, vegetation, busstops, lamps });
