/*
 * «Стиль мира» — редактор мастерской (13.12.2026, владелец): весь кадр игры рисованным, комиксом, мультяшным, акварелью или ретро (ReShade).
 * Раньше жил пятой вкладкой «Оптимизации» мастерской; оптимизация переехала в каталог, а стиль — в «Редакторы». Сама страница (`WorldStyle.jsx`)
 * не менялась: этот файл только хозяин — рама с кадром, панелью и полосой под ними, без ряда разделов (`bare`) и со своей шапкой со стрелкой «назад».
 */
import { useState } from "react";
import { hasDesktopBridge, optimizationLayersSupported } from "../../../api.js";
import { useTr, useUiLanguage } from "../../../locales/ui.js";
import OptimizerFrame from "../../../components/desktop/workshop/optimizer/OptimizerFrame.jsx";
import TextureRebuildNote from "../../../components/desktop/workshop/optimizer/TextureRebuildNote.jsx";
import WorldStyle from "../../../components/desktop/workshop/optimizer/WorldStyle.jsx";
import { optimizerCopyFor } from "../../../components/desktop/workshop/optimizer/optimizer-copy.js";

const LOCALES = ["ru", "uk", "en", "de", "pl", "fr"];

export default function WorldStyleStudio({
  locale: given = "ru",
  onExit = null,
  onNotice = null,
}) {
  const tr = useTr();
  const language = useUiLanguage();
  const locale = LOCALES.includes(language) ? language : given;
  const copy = optimizerCopyFor(locale);
  const supported = hasDesktopBridge() && optimizationLayersSupported();
  /* Гнёзда рамы: кадр — в сцену, панель — в инспектор, полоса — под ними. */
  const [stageHost, setStageHost] = useState(null);
  const [panelHost, setPanelHost] = useState(null);
  const [stripHost, setStripHost] = useState(null);
  const slots =
    stageHost && panelHost && stripHost
      ? { stage: stageHost, panel: panelHost, strip: stripHost }
      : null;
  return (
    <OptimizerFrame
      bare
      tool="style"
      tools={[]}
      title={tr("Стиль мира")}
      onBack={onExit}
      backLabel={copy.back}
      stageRef={setStageHost}
      panelRef={setPanelHost}
      stripRef={setStripHost}
      rebuildNote={
        <TextureRebuildNote
          locale={locale}
          supported={supported}
          editor={copy.editor}
          gameRunning={copy.gameRunning}
          onNotice={onNotice}
        />
      }
    >
      {slots && (
        <WorldStyle
          locale={locale}
          supported={supported}
          editor={copy.editor}
          gameRunning={copy.gameRunning}
          onNotice={onNotice}
          slots={slots}
        />
      )}
    </OptimizerFrame>
  );
}
