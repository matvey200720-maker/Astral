import { ArrowRight, HandbagSimple } from "../../ui/icons.jsx";
import { useEffect, useState } from "react";
import { itemPictureUrl } from "../../../features/clothing/item-picture.js";
import GameItemPicture from "./GameItemPicture.jsx";
import PairFitImage from "./PairFitImage.jsx";
import ProjectPicture from "./ProjectPicture.jsx";

/*
 * Пара «вещь → заменёнка» на плитке одежды в «Библиотеке» (владелец, 25.10.2026; 27.10.2026: «карточка делится пополам, посередине стрелочка»):
 * слева обычная вещь игры или сервера, на которой стоит заменёнка, справа — на что она заменена (сам мод), посередине на стыке — стрелка.
 * Картинку вещи при установке записывает движок (`origin.itemPicture`), её приносит Desktop (`ProjectPicture`). Нет картинки в записи или её не достать — снимок
 * самой вещи из игры игрока (`game`: пол, вид, папка, номер из места записи — `GameItemPicture`, тот же источник, что плитки «Сделать заменёнку»; ТЗ 29.10.2026, п. 4);
 * значок сумки — только когда игры нет, вещи в ней нет или снимок не вышел. У заменёнки, поставленной раньше записи, картинки нет — на её месте значок вещи.
 */
/* Картинка вещи проекта по её месту — у записей без адреса картинки. База вещей подгружается только тогда, когда она нужна. */
function useServerItemPicture(lookup) {
  const [found, setFound] = useState("");
  const key = lookup ? [lookup.server, lookup.gender, lookup.component, lookup.folder, lookup.drawable].join("|") : "";
  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    import("@modovik/clothing/server-base")
      .then(({ loadServerBase }) => loadServerBase({ server: lookup.server, gender: lookup.gender, component: lookup.component }))
      .then((items) => {
        const item = (items || []).find((entry) => entry.drawable === lookup.drawable && String(entry.folder || "").toLowerCase() === lookup.folder);
        if (alive && item) setFound(itemPictureUrl(item));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // Вещь — по ключу: новая запись той же вещи ничего не меняет.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return found;
}

/*
 * `split` — пара строки «Библиотеки» (владелец, 10.12.2026: «стрелку убрать, тонкая вертикальная линия»): половины разделены тонкой чертой, без стрелки
 * и без слов; обе половины одного вида — картинка вписана целиком с одинаковым полем. Пустой половины нет: картинки вещи не достать — знак её вида
 * (`kindImage`, тот же, что у плитки вида в каталоге), а не сумка. Карточка мода (`ModPlaced`) держит прежнюю стрелку.
 * Тот же день, владелец: «по размерам слева и справа одинаковыми» — у `split` обе стороны вписываются по рамке самой вещи с одним полем (`PairFitImage`):
 * снимок вещи игры, картинка проекта и обложка мода.
 */
function KindMark({ kindImage }) {
  const [broken, setBroken] = useState(false);
  if (!kindImage || broken) return <HandbagSimple aria-hidden="true" />;
  return <img className="clothing-pair-kind" src={kindImage} alt="" decoding="async" draggable={false} onError={() => setBroken(true)} />;
}

export default function ClothingPairArt({ itemImage = "", game = null, lookup = null, modImage = "", modSwatch = "", split = false, kindImage = "" }) {
  const looked = useServerItemPicture(itemImage ? null : lookup);
  const leftImage = itemImage || looked;
  const icon = split ? <KindMark kindImage={kindImage} /> : <HandbagSimple aria-hidden="true" />;
  const left = <GameItemPicture game={game} fallback={icon} fit={split} />;
  return (
    <span className={split ? "clothing-pair is-split" : "clothing-pair"}>
      <span className="clothing-pair-side">
        {leftImage ? <ProjectPicture src={leftImage} fallback={left} pendingFallback={icon} fit={split} /> : left}
      </span>
      {split ? (
        <span className="clothing-pair-line" aria-hidden="true" />
      ) : (
        <span className="clothing-pair-arrow" aria-hidden="true">
          <ArrowRight weight="bold" />
        </span>
      )}
      <span className="clothing-pair-side">
        {modImage ? (
          <PairModImage src={modImage} fallback={icon} fit={split} />
        ) : modSwatch ? (
          <i className="clothing-pair-swatch" style={{ background: modSwatch }} />
        ) : (
          icon
        )}
      </span>
    </span>
  );
}

/* Обложка мода справа: не доехала — знак вида, а не значок битой картинки. */
function PairModImage({ src, fallback, fit = false }) {
  const [broken, setBroken] = useState("");
  if (broken === src) return fallback;
  if (fit) return <PairFitImage src={src} loading="lazy" onError={() => setBroken(src)} />;
  return <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(src)} />;
}
