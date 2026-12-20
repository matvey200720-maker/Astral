import { useMemo, useState } from "react";
import { ORDINARY_RETICLE_DEFAULTS } from "@modovik/reticle-contract";
import ReticleStage from "../../../components/desktop/workshop/reticle/ReticleStage.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import { useArrived } from "./use-arrived.js";

/*
 * Предпросмотр прицела в открытой карточке (Каталог 2.0, часть 2, доска `Preview-cr`): сцена мастерской (`ReticleStage`) на весь кадр, экран игры
 * чёрный, как у мини-карты (`catalog-preview.css`; кадр игры под прицелом владелец убрал 16.12.2026). «В размер игры» — точка в точку, как на мониторе, «Крупно» разглядывает толщину и зазор, «Весь экран» — в размер кадра; «Обычный» и
 * «На цели» — состояние прицела. Органы — одной строкой в углу кадра (`StageBar line`), плашка экрана игры — в той же строке, не поверх кадра.
 *
 * Владелец 14.12.2026 (голосом, разобрано 16.12): вид, который сам ходит по кругу (состояния и оружие), и «Анимация» не нужны; главный —
 * ручной «Обычный / На цели» в хорошем качестве, слева от него — выбор оружия (штурмовая, снайперка…), тоже в хорошем качестве. Поэтому:
 * есть `hud_reticle.gfx` мода (`data.gfx`) — в кадре прицел автора из файла, оружие — только то, что есть в файле (`ReticleStage` с `gfx`);
 * файла нет или он не исполнился — прицел из настроек векторно, без выбора оружия. Вид на кадре игры с лупой (14.12) убран.
 */
export default function ReticleView({ data, onReady, onFail }) {
  useTr();
  /* Прицел без настроек (разбор не узнал рисунок, 19.12.2026) держится только на файле автора: готов — когда проигрыватель нарисовал первый кадр, не исполнился —
     слова, а не прицел по умолчанию. */
  const ownOnly = !data.config;
  useArrived(ownOnly ? null : onReady);
  const gfxFailed = () => {
    if (ownOnly) onFail?.(tr("Файлы части прочитаны, но показать их предпросмотр пока не умеет"));
  };
  const config = useMemo(
    () => ({ ...ORDINARY_RETICLE_DEFAULTS, ...data.config }),
    [data.config],
  );
  const [view, setView] = useState("game");
  const [state, setState] = useState("plain");
  return (
    <div className="pv-reticle" data-view="stage" data-author={data.gfx ? "gfx" : "config"}>
      <ReticleStage
        kind="ordinary"
        config={config}
        view={view}
        onView={setView}
        state={state}
        onState={setState}
        hit={state === "target"}
        gfx={data.gfx || null}
        onGfxFail={gfxFailed}
        onGfxReady={ownOnly ? onReady : null}
      />
    </div>
  );
}
