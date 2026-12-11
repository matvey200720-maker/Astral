/*
 * Панель вида V1 мастерской мини-карты («на месте строки», слово владельца 10.12.2026, только альфа): по вкладке — свой список слоёв.
 * Окно (`MinimapCustomizer.jsx`) решает, какой вкладкой пользоваться, и держит открытую строку (от неё зависит кадр); здесь только
 * выбор вкладки и передача ей патчеров окна. Прежние панели (`minimap-tools/*`) остаются прежними — вид выключается без потерь.
 */
import { Heartbeat } from "../../../ui/icons.jsx";
import { tr } from "../../../../locales/ui.js";
import { GpsTab } from "./minimap-v1-gps.jsx";
import { HpTab } from "./minimap-v1-hp.jsx";
import { ScreenTab } from "./minimap-v1-screen.jsx";
import { TextTab } from "./minimap-v1-text.jsx";
import { FrameTab } from "./minimap-v1-frame.jsx";
import { ArrowTab, ViewTab } from "./minimap-v1-small.jsx";
import "./minimap-v1.css";

/**
 * Рейка V1: семь вкладок из девяти прежних плиток. Остальные берут подпись, значок и подсказку у прежних; «HP и броня» — склейка
 * «Положения HP», «Линий HP» и «Значков» — получает свои.
 */
export function minimapV1Tools(tools) {
  const byId = Object.fromEntries(tools.map((tool) => [tool.id, tool]));
  return [
    {
      ...byId.bars,
      id: "bars",
      label: tr("HP и броня"),
      icon: <Heartbeat />,
      shortcut: "b",
      note: tr("Полоски, значки, цифры, урон и где они стоят"),
      hint: tr(
        "Откройте строку — кадр покажет то, что вы правите: полоски, значки с цифрами или экран игры",
      ),
    },
    byId.frame,
    byId.gps,
    byId.view,
    byId.text,
    byId.arrow,
    byId.screen,
  ];
}

export default function MinimapV1Panel({ tab, open, onOpen, ctx }) {
  const common = { ...ctx, open, onOpen };
  if (tab === "arrow") return <ArrowTab {...common} />;
  if (tab === "view") return <ViewTab {...common} />;
  if (tab === "frame") return <FrameTab {...common} />;
  if (tab === "gps") return <GpsTab {...common} />;
  if (tab === "text") return <TextTab {...common} />;
  if (tab === "bars") return <HpTab {...common} />;
  if (tab === "screen") return <ScreenTab {...common} />;
  return null;
}
