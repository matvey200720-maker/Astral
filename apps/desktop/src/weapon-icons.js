// Иконки стволов из игры игрока: страница «Оружие» меню паузы, вырезанная на машине игрока
// и сохранённая в кэше приложения (<stateDir>/weapon-icons).
//
// Здесь счёт по архивам игры — его грузит поток (`off-thread.js`). Набор на диске и ответ каналу окна — `weapon-icons-read.js`:
// главный процесс берёт только его, без читателя архивов и разбора фильма (03.12.2026).
import * as rpf from "@modovik/rpf7/node";
import * as gunIcons from "@modovik/gun-studio/game-icons";
import * as layers from "./optimization-layers.js";

export { FAILURE_GENERATION, WEAPON_ICONS_VERSION, readWeaponIcons } from "./weapon-icons-read.js";

export const MAX_FILM_BYTES = 2 ** 24;
export const MAX_DICTIONARY_BYTES = 96 * 2 ** 20;

const ARCHIVE_LABEL_TABLE = "update/update.rpf=update";

function archiveLabels() {
  const entries = ARCHIVE_LABEL_TABLE.split(" ").map((pair) => pair.split("="));
  return new Map(entries);
}

const ARCHIVE_LABELS = archiveLabels();

// ---------- счёт по читателю архивов ----------

/** Фильм и словарь страницы источника; null, если не влезают в потолки или не нашлись. */
async function pageBytes(reader, source) {
  const label = ARCHIVE_LABELS.get(source.archive) ?? source.archive;
  const filmRef = `${label}:${source.gfx}`;
  const dictionaryRef = `${label}:${source.ytd}`;

  const sizes = await Promise.all([reader.sizeOf(filmRef), reader.sizeOf(dictionaryRef)]);
  const limits = [MAX_FILM_BYTES, MAX_DICTIONARY_BYTES];
  const tooBig = limits.some((limit, at) => sizes[at] > limit);
  if (tooBig) return null;

  const [film, dictionary] = await Promise.all([reader.read(filmRef), reader.read(dictionaryRef)]);
  return film && dictionary ? { film, dictionary } : null;
}

async function renderSource(reader, source, ids) {
  const page = await pageBytes(reader, source);
  if (!page) return null;
  const gfx = new Uint8Array(page.film);
  const ytd = new Uint8Array(page.dictionary);
  const input = { gfx, ytd, ids, inflateRaw: rpf.inflateRawNode };
  const { icons, missing } = gunIcons.renderWeaponIcons(input);
  if (!icons.size) return null;
  const list = Array.from(icons, ([id, item]) => ({ id, ...item }));
  return { icons: list, missing, source: source.archive, cached: false };
}

export async function renderFromReader(reader, ids) {
  async function tryNext(sources) {
    if (sources.length === 0) return null;
    const [source, ...rest] = sources;
    const rendered = await renderSource(reader, source, ids);
    return rendered || tryNext(rest);
  }
  return tryNext([...gunIcons.WEAPON_ICON_SOURCES]);
}

export async function renderWeaponIconsFromGame(gameRoot, keysDirectory, ids) {
  const keys = await rpf.keysFromDirectory(keysDirectory);
  const reader = layers.createGameReader(gameRoot, keys);
  let outcome;
  try {
    outcome = await renderFromReader(reader, ids);
  } finally {
    await reader.close();
  }
  return outcome;
}
