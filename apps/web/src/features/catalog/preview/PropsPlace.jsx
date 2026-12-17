import { tr, useTr } from "../../../locales/ui.js";
import ModelsPlace from "./ModelsPlace.jsx";
import { usePlaceProps } from "./place-preview.js";
import { placeRefusalText } from "./place-words.js";

/*
 * Ряд мастерской с моделями автора (16.12.2026, слово владельца: «сделать банкоматы и остановки и все короче как в мастерской», на видео — редактор «Банкоматы · Как в игре»): живая сцена
 * ряда без панелей редактора — модели автора в ряд на тёмном полу, у настенных банкоматов стена, камера ряда, — та же, что печь снимает обложкой части (`apps/desktop/src/workshop-row-cover.js`),
 * поэтому обложка и живой вид совпадают. Мышь вращает ряд, колесо приближает, правая кнопка (или W A S D над кадром) — полёт: камера та же, что в мастерской (`ModelStage`).
 *
 * Сцену собирает Astral Desktop (`place-preview-props.js`), окно рисует её видом моделей автора (`ModelsPlace`): загрузка, отказы и отчёт о листах — те же. Не собралось — обложка части
 * остаётся, ничего нарисованного вместо ряда нет.
 */

/** Слова отказа ряда: «моделей нет» — своими словами (у ангара та же причина значит «на местах ангара»), остальное — общие слова мест. */
export const propsRefusalText = (place) =>
  place.reason === "noplaces" ? tr("В файлах части нет моделей банкоматов или остановок — показать их нечем") : placeRefusalText(place);

export default function PropsPlace(props) {
  useTr();
  return (
    <ModelsPlace
      {...props}
      usePlace={usePlaceProps}
      refusalText={propsRefusalText}
      studio
      label={tr("Модели автора в ряду мастерской: мышь — вращение, колесо — приближение, правая кнопка — полёт")}
    />
  );
}
