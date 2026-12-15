import { createElement as h, memo } from "react";
import ModName from "./ModName.jsx";
import StockCoverNote from "./StockCoverNote.jsx";
import MediaCard from "../../ui/MediaCard.jsx";
import "./poster-card.css";
import SpriteIcon from "../../ui/SpriteIcon.jsx";
import CartButton from "../../../features/cart/CartButton.jsx";
import WeeklyTileCart from "../../../features/weekly/WeeklyTileCart.jsx";
import { isGrantedMod } from "../../../features/catalog/prize-pack.js";
import { catalogMediaPresentation } from "../../../utils/catalogMedia.js";

const CARD_CLASS = "astral-store-card is-store is-poster";

// Запись для вида и адреса: метки берутся у лидера, а идентификатор и картинка — у группы.
const faceRecord = (group, lead) => ({ ...lead, id: group.leadId || group.id, cover: group.cover });

// Угол карточки: число компонентов редукса, если оно истинное (владелец 13.11.2026: не «части на полках», а компоненты сборки).
const componentsFact = (components, words) =>
  components ? h("span", { className: "poster-fact", "data-fact": "contents" }, h(SpriteIcon, { name: "layers" }), words.components(components)) : null;

/* Сердце и корзина (владелец 14.12.2026: добавить редукс, не открывая его) действуют на ведущий мод редукса — тот же, что открывает
   щелчок по карточке. Без ведущего мода добавлять нечего; в режиме выбора значков нет, как у плиток модов. */
function cornerMarks({ lead, name, liked, words, onFavorite }) {
  if (!lead) return { heart: null, cart: null };
  const heart = isGrantedMod(lead)
    ? null
    : {
        likeClassName: "astral-store-like",
        liked,
        favoriteLabel: liked ? words.favoriteRemove(name) : words.favoriteAdd(name),
        onFavorite: () => {
          onFavorite(lead.id);
        },
      };
  return { heart, cart: lead.weeklyPick ? h(WeeklyTileCart, { mod: lead }) : h(CartButton, { mod: lead, compact: true }) };
}

function ReduxGroupCard({ group, lead, components, words, onOpen, liked = false, onFavorite, picking = false }) {
  const { className, style } = catalogMediaPresentation(faceRecord(group, lead), CARD_CLASS);
  const shell = {
    className: `${className} redux-group-card`,
    mediaStyle: style,
    frameClassName: "astral-store-art",
    copyClassName: "astral-store-copy",
    trailingClassName: "astral-store-size",
    title: h(ModName, { name: group.name }),
    trailing: componentsFact(components, words),
    onClick: () => {
      onOpen(group.id);
    },
    "data-redux-group": group.id,
  };
  const note = group.cover ? null : h(StockCoverNote, { language: words.language });
  const marks = cornerMarks({ lead: picking ? null : lead, name: group.name, liked, words, onFavorite });
  return h(MediaCard, { ...shell, ...marks.heart }, note, marks.cart);
}

export default memo(ReduxGroupCard);
