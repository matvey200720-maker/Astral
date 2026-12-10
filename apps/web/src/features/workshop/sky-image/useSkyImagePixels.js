import { useEffect, useState } from "react";
import { loadSkyImage } from "./sky-image-file.js";

/*
 * Пиксели своей картинки вместо луны, которую назвал вид (`look.moonBody`, вид `image`): читаются из хранилища окна (`sky-image-file.js`).
 *
 * `images` — `{ [id]: { width, height, rgba } }` для кадра (`useBodyMoon`) или `null`, пока читается или картинки нет; `missing` — вид ссылается на
 * картинку, которой в хранилище нет (работу открыли на другом компьютере, хранилище окна очищено): панель говорит выбрать её заново.
 */
export default function useSkyImagePixels(moonBody) {
  const image = moonBody?.kind === "image" ? moonBody.image : null;
  const id = image?.id || "";
  const width = image?.width || 0;
  const height = image?.height || 0;
  const [loaded, setLoaded] = useState({ id: "", source: null });

  useEffect(() => {
    if (!id) {
      setLoaded({ id: "", source: null });
      return undefined;
    }
    let cancelled = false;
    loadSkyImage({ id, width, height }).then((source) => {
      if (!cancelled) setLoaded({ id, source });
    });
    return () => {
      cancelled = true;
    };
  }, [id, width, height]);

  const current = Boolean(id) && loaded.id === id;
  return {
    images: current && loaded.source ? { [id]: loaded.source } : null,
    missing: current && !loaded.source,
    loading: Boolean(id) && !current,
  };
}
