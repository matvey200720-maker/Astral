/*
 * Мелочи вида V1 редактора зданий (слово владельца 10.12.2026, только альфа): выбор файла плиткой «+ Своя», картинка из хранилища
 * окна на плитке и в миниатюре строки, квадрат цвета. Без своих состояний редактора — только то, что нужно плиткам.
 */

import { useRef, useState } from "react";
import { ImageSquare } from "../../../components/ui/icons.jsx";
import { useHangarEmblemUrl } from "../hangar-editor/hangar-emblem.js";

/**
 * Скрытое поле файла для плитки «+ Своя»: `node` — поставить в тело строки, `open()` — открыть выбор, `busy` — файл читается.
 * `take(file)` — сохранить и положить в работу (ошибки — его забота).
 */
export function useFilePick(accept, take, label = "") {
  const input = useRef(null);
  const takeNow = useRef(take);
  takeNow.current = take;
  const [busy, setBusy] = useState(false);
  const node = (
    <input
      ref={input}
      type="file"
      accept={accept}
      hidden
      aria-label={label || undefined}
      onChange={async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setBusy(true);
        try {
          await takeNow.current(file);
        } finally {
          setBusy(false);
        }
      }}
    />
  );
  return { node, open: () => input.current?.click(), busy };
}

/** Своя картинка работы (ключ хранилища окна) — на плитке и в миниатюре строки; пока адреса нет — значок. */
export function AssetPicture({ asset }) {
  const url = useHangarEmblemUrl(asset || "");
  if (!url) return <ImageSquare aria-hidden="true" />;
  return <img src={url} alt="" draggable={false} decoding="async" />;
}

/** Квадрат цвета: плитка готового градиента (цвета вида — настоящие, из каталога), во всю плитку. */
export const Chip = ({ fill }) => (
  <span
    style={{
      display: "block",
      gridArea: "1 / 1",
      width: "100%",
      height: "100%",
      background: fill,
    }}
  />
);
