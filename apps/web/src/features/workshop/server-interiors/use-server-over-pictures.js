/*
 * Размеры исходных картинок плашек своей картинки (`picture-over.js`): у модели плашки — пропорции грани, а подгонка в органе («Вписать»,
 * «Заполнить», «Растянуть», `withOverLooks`) называется по картинке. Размеры — состояние окна: их кладёт загрузка картинки
 * (`know(asset, ширина, высота)`), а после закрытия и открытия интерьера они читаются заново из хранилища картинок (`loadModelPicture` — та же
 * загрузка и тот же кэш, что у плашек в кадре). Без этого «Вписать» после повторного открытия читалось бы «Растянуть» (находка обзора 04.12).
 */

import { useCallback, useEffect, useState } from "react";
import { loadModelPicture } from "../models/usePlaceModelLooks.js";
import { overTarget } from "./picture-over.js";

/** `[pictures, know]`: `pictures` — `Map(картинка → { width, height })` для плашек из `models`, `know` — запомнить размеры загруженной картинки. */
export function useServerOverPictures(models) {
  const [pictures, setPictures] = useState(() => new Map());
  const know = useCallback(
    (asset, width, height) =>
      setPictures((known) =>
        known.get(asset)?.width === width && known.get(asset)?.height === height
          ? known
          : new Map(known).set(asset, { width, height }),
      ),
    [],
  );
  useEffect(() => {
    let live = true;
    const wanted = new Set();
    for (const model of models || [])
      if (overTarget(model) && model.asset && !pictures.has(model.asset))
        wanted.add(model.asset);
    for (const asset of wanted)
      loadModelPicture(asset).then((picture) => {
        if (live && picture?.width && picture?.height)
          know(asset, picture.width, picture.height);
      });
    return () => {
      live = false;
    };
  }, [models, pictures, know]);
  return [pictures, know];
}
