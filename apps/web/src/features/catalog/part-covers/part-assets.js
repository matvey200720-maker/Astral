import { inflateSync } from "fflate";
import { encodePng } from "@modovik/gfx";
import { AUTHOR_RETICLE_FRAME, reticleWorkshopCoverPng } from "@modovik/reticle-pack/workshop-cover";
import { mapPackCover } from "@modovik/vector-map";
import { decodeNamedTexture, readTextureDictionary } from "@modovik/rage-drawable";

// Настройки чтения для соседей. Они зовут распаковщик и с объявленным
// размером; fflate принял бы его за свои настройки, поэтому передаётся один аргумент.
const unpacking = () => ({ inflateRaw: (packed) => inflateSync(packed) });

const pngOfRaster = ({ rgba, width, height }) => encodePng(rgba, width, height, 4);

const whenPresent = (value, build) => (value ? build(value) : null);

// Текстура рамки урона со своими пикселями или ничего.
const overlayTexture = (dictionary) => {
  const texture = decodeNamedTexture("dmg_overlay_fade", [dictionary]);
  return texture?.rgba?.length ? texture : null;
};

export const reticleCoverPng = (bytes) => reticleWorkshopCoverPng(bytes);

// Часть «прицел» редукса: кадр ручного оружия, который поменял автор; ручных кадров он не трогал — простой прицел (точка), нет и его — обычный прицел.
export const partReticleCoverPng = (bytes) => reticleWorkshopCoverPng(bytes, { frame: AUTHOR_RETICLE_FRAME });

export const damageOverlayPng = (bytes) =>
  whenPresent(overlayTexture(readTextureDictionary(bytes, unpacking())), pngOfRaster);

/**
 * Картинка вспышки урона мини-карты (`health_hit` из `minimap.ytd`), окрашенная как красит её фильм: `Colourise` прибавляет к каждому каналу цвет − 255 (с обрезкой по 0…255),
 * прозрачность пикселя не меняется. PNG; в словаре нет картинки с таким именем — `null`.
 */
export const hitFlashPng = (bytes, name, rgb) =>
  whenPresent(
    (() => {
      const texture = decodeNamedTexture(name, [readTextureDictionary(bytes, unpacking())]);
      return texture?.rgba?.length ? texture : null;
    })(),
    ({ rgba, width, height }) => {
      const dyed = Uint8Array.from(rgba, (value, at) => (at % 4 === 3 ? value : Math.min(255, Math.max(0, value + rgb[at % 4] - 255))));
      return pngOfRaster({ rgba: dyed, width, height });
    },
  );

/** Картинки словаря по именам (внешние картинки фильма `minimap.gfx`): `Map` имя в нижнем регистре → `{ width, height, rgba }`; чего нет — пропущено. */
export const namedTextureRasters = (bytes, names) => {
  const dictionary = readTextureDictionary(bytes, unpacking());
  const out = new Map();
  for (const name of names) {
    const texture = decodeNamedTexture(name, [dictionary]);
    if (texture?.rgba?.length) out.set(name.toLowerCase(), { width: texture.width, height: texture.height, rgba: texture.rgba });
  }
  return out;
};

export const mapMosaicPng = (files) =>
  whenPresent(mapPackCover(files === undefined ? [] : files, unpacking()), (cover) => ({
    png: pngOfRaster(cover),
    width: cover.width,
    height: cover.height,
  }));
