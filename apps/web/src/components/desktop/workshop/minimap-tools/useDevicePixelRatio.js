import { useEffect, useState } from "react";
import { realViewRatio } from "./real-size.js";

/*
 * Масштаб экрана ОС (`window.devicePixelRatio`) — для «×N к игре» в кадре «Крупно» (`useLargeZoom`): сколько физических пикселей в одном CSS-пикселе окна.
 * Меняется, когда окно перенесли на другой монитор или поменяли масштаб страницы; оба случая стреляют `resize`.
 */
const read = () =>
  realViewRatio(typeof window === "undefined" ? 1 : window.devicePixelRatio);

export default function useDevicePixelRatio() {
  const [ratio, setRatio] = useState(read);
  useEffect(() => {
    const update = () => setRatio(read());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return ratio;
}
