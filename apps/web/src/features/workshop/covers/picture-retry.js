import { useEffect, useState } from "react";

/*
 * Картинка обложки, что не доехала (12.12.2026, владелец: «у некоторых людей иногда не прогружаются фотки превью в мастерской»).
 *
 * Порядок один на все обложки: повтор с паузой, затем запасной вид (штатная картинка, а если не доехала и она — знак редактора,
 * `CoverPicture.jsx`), и ни одного исхода с пустой или чёрной плиткой. Ответ, который не пришёл за `PICTURE_SLOW_MS`, — тоже сбой для
 * глаза: запасной вид встаёт поверх, а сама картинка продолжает ехать и заменит его. Сдавшаяся картинка пробуется снова, когда окно
 * возвращается на глаза. Каждый срыв — строка в журнале приложения (`cover-journal.js`).
 */

export const PICTURE_RETRY_PAUSES_MS = Object.freeze([1000, 4000, 12000]);
export const PICTURE_SLOW_MS = 8000;

const NO_PAUSES = Object.freeze([]);
const fresh = (src) => ({ src, tries: 0, phase: "loading", slow: false });

function note(kind, stage, src) {
  import("./cover-journal.js")
    .then(({ noteCoverFailure }) => noteCoverFailure({ kind, stage, src }))
    .catch(() => {});
}

/*
 * Состояние одной картинки: `phase` — `loading` (запрос идёт), `waiting` (сбой, ждём повтора: картинки в разметке нет), `ready`,
 * `failed` (повторы кончились); `tries` — ключ элемента (новый запрос — новый `<img>`); `slow` — не приехала за `PICTURE_SLOW_MS`.
 * Картинка из памяти окна (`data:`) повторять нечего.
 */
export function usePictureRetry(src, kind) {
  const [state, setState] = useState(() => fresh(src));
  const current = state.src === src ? state : fresh(src);
  if (state.src !== src) setState(current);
  const { tries, phase, slow } = current;
  const pauses = String(src || "").startsWith("data:")
    ? NO_PAUSES
    : PICTURE_RETRY_PAUSES_MS;
  const settled = phase === "ready" || phase === "failed";

  useEffect(() => {
    if (phase !== "waiting") return undefined;
    const timer = setTimeout(
      () =>
        setState((now) =>
          now.src === src ? { ...now, phase: "loading" } : now,
        ),
      pauses[tries - 1],
    );
    return () => clearTimeout(timer);
  }, [phase, tries, src, pauses]);

  useEffect(() => {
    if (!src || slow || settled) return undefined;
    const timer = setTimeout(() => {
      setState((now) => (now.src === src ? { ...now, slow: true } : now));
      note(
        kind,
        `не приехала за ${PICTURE_SLOW_MS / 1000} с, поверх запасной вид`,
        src,
      );
    }, PICTURE_SLOW_MS);
    return () => clearTimeout(timer);
  }, [src, slow, settled, kind]);

  useEffect(() => {
    if (phase !== "failed" || typeof document === "undefined") return undefined;
    const again = () => {
      if (document.visibilityState === "visible") setState(fresh(src));
    };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [phase, src]);

  return {
    phase,
    tries,
    slow,
    onLoad: () =>
      setState((now) =>
        now.src === src ? { ...now, phase: "ready", slow: false } : now,
      ),
    onError: () => {
      if (tries < pauses.length) {
        note(kind, `сбой загрузки, повтор ${tries + 1}`, src);
        setState({ src, tries: tries + 1, phase: "waiting", slow });
        return;
      }
      note(kind, `не загрузилась и после ${tries} повторов, запасной вид`, src);
      setState({ src, tries, phase: "failed", slow: false });
    },
  };
}
