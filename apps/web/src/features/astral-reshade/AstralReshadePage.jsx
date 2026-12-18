/*
 * Раздел «Astral ReShade» (15.12.2026, только альфа): замена прежней вкладки
 * «ReShade и DLSS 5». Ключ раздела остаётся `reshade`; какая из двух страниц
 * стоит на нём, решает `desktop-lazy-pages.js` один раз при загрузке модуля.
 *
 * Слева — подключение, клавиша панели и разделы (строки V1: прицел, картинка,
 * DLSS 5, клавиши), справа — кадры из игры прежней вкладки: настоящие снимки
 * ReShade «до/после» DLSS 5 с их честными подписями. Нарисованного вместо
 * кадра на странице нет. Пока в игре нет снимков самой панели, справа стоят
 * они же.
 *
 * Состояние и записи — `use-astral-reshade.js`: что стоит в играх читает
 * главный процесс, настройки лежат в общем файле `settings.json`, который
 * пишут приложение и панель в игре (`dev/addon/CONFIG-SCHEMA.md` проекта).
 */

import { useLayoutEffect } from "react";

import { tr, useTr } from "../../locales/ui.js";
import ReshadeGallery from "../reshade/ReshadeGallery.jsx";
import AstralSections from "./AstralSections.jsx";
import AstralStatus from "./AstralStatus.jsx";
import { useKeyAssign } from "./astral-keys.js";
import "./astral-reshade.css";
import { useAstralReshade } from "./use-astral-reshade.js";

export default function AstralReshadePage({ onNotice }) {
  /* Страница начинается с верха, даже если прежняя была пролистана. */
  useLayoutEffect(() => {
    const main = document.querySelector(".desktop-main");
    if (main && main.scrollTop !== 0) main.scrollTop = 0;
  }, []);
  useTr();
  const astral = useAstralReshade(onNotice);
  const keys = useKeyAssign(astral.patchSettings);

  return (
    <section className="astral-reshade" aria-label={tr("Astral ReShade")}>
      <div className="astral-reshade-layout">
        <div className="astral-reshade-side">
          <AstralStatus astral={astral} keys={keys} />
          {astral.bridge ? (
            <AstralSections astral={astral} keys={keys} />
          ) : null}
        </div>
        <div className="astral-reshade-stage reshade-page">
          <ReshadeGallery />
        </div>
      </div>
    </section>
  );
}
