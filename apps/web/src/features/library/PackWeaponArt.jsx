import { useEffect, useState } from "react";
import { learnPackCatalog, packWeaponPicture } from "./pack-weapon-picture.js";

/*
 * Кадр ствола из пака на плитке «Библиотеки» (10.12.2026), когда связь «пак → мод каталога» окну ещё не известна (пак взят до неё): плитка
 * один раз спрашивает «Мои паки» у Desktop, находит мод каталога по имени пака и показывает его обложку, как каталог. Пока ответа нет или мод
 * не нашёлся — `fallbackSrc` (кадр этого ствола с полки), без него — пустая чёрная рамка, а не серая заглушка.
 */
const asked = new Map();

async function listPacksOnce() {
  const { gunpackStudioAvailable, listPacks } =
    await import("../../components/desktop/workshop/gunpack/gunpack-bridge.js");
  if (!gunpackStudioAvailable()) return [];
  return listPacks();
}

/** Один вопрос к Desktop на пак за заход окна, сколько бы плиток его ни ждало. */
function learnOnce(packId, mods) {
  if (!asked.has(packId))
    asked.set(
      packId,
      learnPackCatalog([packId], mods, { list: listPacksOnce }).catch(
        () => false,
      ),
    );
  return asked.get(packId);
}

export default function PackWeaponArt({ packId, mods = [], fallbackSrc = "" }) {
  const [src, setSrc] = useState(() => packWeaponPicture(packId, mods));
  const [broken, setBroken] = useState("");
  useEffect(() => {
    if (src || !packId || !mods.length) return undefined;
    let alive = true;
    void learnOnce(packId, mods).then(() => {
      const found = packWeaponPicture(packId, mods);
      if (alive && found) setSrc(found);
    });
    return () => {
      alive = false;
    };
  }, [packId, mods, src]);
  const shown = src && src !== broken ? src : fallbackSrc;
  if (!shown) return null;
  return (
    <img
      className="redux-visual-image"
      src={shown}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setBroken(shown)}
    />
  );
}
