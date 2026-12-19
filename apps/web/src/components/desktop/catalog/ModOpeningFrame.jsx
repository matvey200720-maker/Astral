import { useRef } from "react";
import DetailTopbar from "../../ui/DetailTopbar.jsx";
import { default as useHolds } from "../../ui/useHolds.js";
import { ImageSquare } from "../../ui/icons.jsx";
import { heroTitleLength } from "../../../catalog-utils.js";
import { tr, useTr } from "../../../locales/ui.js";
import { dataLangOf } from "./data-lang.js";
import { coverFor, hasOwnCover } from "../../../utils/catalogMedia.js";
import { coverThumbUrl } from "../../../utils/cover-thumb.js";

/*
 * Каркас страницы мода (владелец, 11.12.2026: «нажал на картинку — открывается с задержкой, будто сначала прогружается, а
 * потом перекидывает»). Встаёт в тот же такт, что и щелчок по карточке: шапка с «назад», пустая рамка кадра и крупное
 * название. Настоящая страница собирается следом (переходом) и подменяет его, а до того старый экран не висит.
 *
 * Те же классы, что у страницы (`mod-wide`, `xw-topbar`, `xw-gallery`, `xw-head`): рамка и кайма совпадают, а второго
 * набора стилей нет. Берёт только то, что у шапки есть сразу, — мод, подпись «назад» и сам «назад».
 *
 * В рамке кадра — картинка той же плитки, по которой щёлкнули (17.12.2026, владелец: «пролаг» — пустая чёрная рамка до загрузки фото карточки): тот же адрес
 * превью, что у сетки (`coverThumbUrl(coverFor(mod))`), он уже скачан и разобран. Рамка — та же, что у галереи страницы (`is-stage is-single`, кадр 16 : 9 по её
 * высоте, `card-gallery.css`, `big-slide.css`): от щелчка до живой петли прямоугольник картинки не двигается. Своей картинки у мода нет — пустая рамка, как раньше.
 */
/** Картинка плитки сетки: тот же адрес, что у карточки каталога (`catalogMediaPresentation`). */
export const tilePictureOf = (mod) => (hasOwnCover(mod) ? coverThumbUrl(coverFor(mod)) : "");
/*
 * Тот же адрес ещё и фоном самой картинки: новый `<img>` получает `complete` не в тот же кадр, а фон из памяти (сетка его уже показала) рисуется сразу —
 * пустого кадра между щелчком и картинкой нет.
 */
export const tileBackdrop = (src) => ({ backgroundImage: `url("${src}")` });

/*
 * Ряды под кадром, что встанут на странице (`shape` от `openingShapeOf`): пустой ряд строки выбора петли, подпись кадра (у редукса — в три слова) и лента кадров
 * с одной пустой миниатюрой. Те же классы и размеры, что у `CardGallery`: высота галереи на входе не растёт (17.12.2026). Без `shape` — одна подпись.
 */
function OpeningRows({ shape }) {
  const blank = "\u00a0";
  return (
    <>
      {shape?.loops ? <div className="xw-bar-row" aria-hidden="true" /> : null}
      <div className="xw-cap" aria-hidden="true">
        {shape?.redux ? <span className="xw-cap-kind">{blank}</span> : null}
        <strong className="xw-cap-title">{blank}</strong>
        {shape?.redux ? <span className="xw-cap-meta">{blank}</span> : null}
      </div>
      {shape?.redux ? (
        <div className="xw-film" aria-hidden="true">
          <div className="xw-film-row">
            <span className="xw-thumb">
              <span className="xw-thumb-picture" />
              <span className="xw-thumb-name">{blank}</span>
            </span>
          </div>
        </div>
      ) : null}
    </>
  );
}

export default function ModOpeningFrame({ mod, label = "", onBack = null, shape = null }) {
  useTr();
  const back = label || tr("Назад");
  const title = String(mod?.name || "");
  const tile = tilePictureOf(mod);
  /* Та же метка контейнера, что ставит страница (`ModCard`): поля по бокам те же, и рамка кадра в каркасе — того же размера, что на странице. */
  const pageRef = useRef(null);
  useHolds(pageRef, "catalog-product-page catalog-wide", [".desktop-content"]);
  return (
    <section
      ref={pageRef}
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
      {tile ? (
        /* Мод с петлёй без ленты кадров — как страница (`CardGallery`, `is-lone-loop`): рамки галереи нет с первого кадра, на входе она не мигает. */
        <div className={`xw-gallery is-stage is-single${shape?.loops && !shape?.redux ? " is-lone-loop" : ""}`} role="img" aria-label={title}>
          <div className="xw-reel">
            <div className="xw-track">
              <div className="xw-strip">
                <span className="xw-slide is-current">
                  <img className="xw-slide-image" data-tile="" src={tile} style={tileBackdrop(tile)} alt="" draggable="false" decoding="sync" />
                </span>
              </div>
            </div>
          </div>
          <OpeningRows shape={shape} />
        </div>
      ) : (
        <div className="xw-gallery is-empty" role="img" aria-label={title}>
          <ImageSquare aria-hidden="true" />
        </div>
      )}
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
