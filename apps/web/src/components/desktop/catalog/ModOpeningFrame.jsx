import DetailTopbar from "../../ui/DetailTopbar.jsx";
import { ImageSquare } from "../../ui/icons.jsx";
import { heroTitleLength } from "../../../catalog-utils.js";
import { tr, useTr } from "../../../locales/ui.js";
import { dataLangOf } from "./data-lang.js";

/*
 * Каркас страницы мода (владелец, 11.12.2026: «нажал на картинку — открывается с задержкой, будто сначала прогружается, а
 * потом перекидывает»). Встаёт в тот же такт, что и щелчок по карточке: шапка с «назад», пустая рамка кадра и крупное
 * название. Настоящая страница собирается следом (переходом) и подменяет его, а до того старый экран не висит.
 *
 * Те же классы, что у страницы (`mod-wide`, `xw-topbar`, `xw-gallery`, `xw-head`): рамка и кайма совпадают, а второго
 * набора стилей нет. Берёт только то, что у шапки есть сразу, — мод, подпись «назад» и сам «назад».
 */
export default function ModOpeningFrame({ mod, label = "", onBack = null }) {
  useTr();
  const back = label || tr("Назад");
  const title = String(mod?.name || "");
  return (
    <section
      className="desktop-page catalog-product-page mod-wide is-opening"
      aria-busy="true"
      aria-label={title || back}
      data-opening="true"
    >
      <DetailTopbar
        className="xw-topbar"
        backLabel={back}
        backIconOnly
        onBack={onBack}
      />
      <div className="xw-gallery is-empty" role="img" aria-label={title}>
        <ImageSquare aria-hidden="true" />
      </div>
      <section className="xw-head" aria-label={title}>
        <h1
          className="xw-title"
          data-length={heroTitleLength(title)}
          title={title}
          lang={dataLangOf(title)}
        >
          {title}
        </h1>
      </section>
    </section>
  );
}
