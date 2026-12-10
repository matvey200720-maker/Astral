import { createPortal } from "react-dom";

// Холодный свет окна: мягкое лунное пятно сверху слева и еле заметная синева у нижнего правого угла. Один источник света на всё окно
// (поэтому и тени снега везде падают вниз вправо). Слой не ловит клики, лежит под страницами и не двигается.
export default function Ambient({ root }) {
  if (!root) return null;
  return createPortal(<div className="xw-ambient" aria-hidden="true" />, root);
}
