import { useCallback, useState } from "react";
import { useTr } from "../../../locales/ui.js";
import { Body, usePartData } from "./PreviewWindow.jsx";
import { partPreviewKey } from "./preview-revision.js";

/*
 * Живой вид части или мода прямо в кадре страницы мода (слово владельца 06.12.2026: «просто нажимать на картинку, и он должен быть сразу в этой картинке без доп
 * окна»). Тот же вид, что в окне `PreviewWindow` (миникарта, таймцикл, прицел, арена, место, живая петля эффекта): файлы части читаются по нажатию, на месте — фото кадра
 * и загрузчик, сцена проявляется поверх, когда нарисовала первый кадр. Окна, шапки и крестика нет: кадр, его размер и выход (Esc, другой кадр, «Остановить предпросмотр»)
 * ведёт галерея (`WideCard`, `CardGallery`). Органы вида (`slot`) стоят плашкой в правом верхнем углу кадра.
 *
 * Новая версия части или другой вид — сцена собирается заново целиком (`partPreviewKey`), как у окна. Снятие вида освобождает своё: каждый вид отпускает видеочип сам
 * (`releaseGpu`, рендерер окна), как при закрытии окна.
 */
export default function InlinePreview(props) {
  return <InlineSession key={partPreviewKey(props.part, props.kind)} {...props} />;
}

function InlineSession({ kind, part, language, poster = "", registerEscape = null }) {
  useTr();
  const state = usePartData(part, kind);
  const [slot, setSlot] = useState(null);
  const [shown, setShown] = useState(false);
  const arrive = useCallback(() => setShown(true), []);
  return (
    <div className="pv-inline" data-kind={kind} data-shown={shown ? "" : undefined}>
      <Body
        state={state}
        kind={kind}
        language={language}
        slot={slot}
        poster={poster}
        shown={shown}
        onShown={arrive}
        registerEscape={registerEscape}
        inline
      />
      <div className="pv-inline-controls" ref={setSlot} />
    </div>
  );
}
