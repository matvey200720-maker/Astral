import { useEffect, useRef, useState } from "react";
import { useSoundTrack } from "../../../hooks/useSoundPlayer.js";
import VoiceStrip from "./VoiceStrip.jsx";
import { soundWave } from "./strip-peaks.js";

/*
 * Полоска голоса для звука по адресу (каталог, страница мода, подборки, входящие): играет общий проигрыватель окна (`useSoundPlayer`) —
 * одновременно звучит один звук, нажатие на другую полоску снимает прежний. Пики — из самого файла (`strip-peaks.js`: очередь разбора
 * по одному, запас на 64 адреса), и только когда полоска показалась на экране: прокрутка сетки не качает звуки карточек, которых не видно.
 *
 * `source` — адрес звука или функция, отдающая его (файл заявки читается с диска только по нажатию: волна такого звука появляется после
 * первого нажатия). `id` — ключ дорожки (по умолчанию сам адрес), `scope` — общий у кадра и списка одного мода. `burst` — очередь
 * выстрелов в темпе ствола (`sound-burst.js`). Сбой проигрывания — `onError`.
 */

// Показалась ли полоска на экране; без IntersectionObserver (тесты, старое окружение) — сразу да.
function useSeen(ref, wanted) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!wanted || seen) return undefined;
    const node = ref.current;
    if (!node || typeof IntersectionObserver !== "function") {
      setSeen(true);
      return undefined;
    }
    const eye = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setSeen(true);
        eye.disconnect();
      }
    }, { rootMargin: "200px" });
    eye.observe(node);
    return () => eye.disconnect();
  }, [ref, wanted, seen]);
  return seen;
}

// Пики по адресу; ответ после ухода полоски или смены адреса не принимается.
function usePeaks(address, given) {
  const [wave, setWave] = useState(null);
  useEffect(() => {
    if (given || !address) return undefined;
    let alive = true;
    soundWave(address).then((found) => {
      if (alive && found) setWave(found);
    });
    return () => {
      alive = false;
    };
  }, [address, given]);
  return given ? { peaks: given, duration: 0 } : wave;
}

export default function SoundStrip({ source, id, scope, burst = null, label = "", size = "row", className = "", nested = false, peaks: given = null, onError, onWave, lead = null, children }) {
  const key = id || (typeof source === "string" ? source : label);
  const { state, toggle, audio } = useSoundTrack(scope, key);
  const holder = useRef(null);
  const direct = typeof source === "string" ? source : "";
  const [resolved, setResolved] = useState("");
  const seen = useSeen(holder, Boolean(direct) && !given);
  const wave = usePeaks(seen ? direct || resolved : resolved, given);
  useEffect(() => {
    if (wave && onWave) onWave(wave);
  }, [wave, onWave]);

  const press = () => {
    // Адрес по функции добывается по нажатию; волна такого звука — после первого нажатия.
    const fetchAddress =
      typeof source === "function"
        ? async () => {
            const address = await source();
            setResolved(address);
            return address;
          }
        : source;
    toggle(fetchAddress, burst ? { burst } : undefined).catch((error) => onError?.(error));
  };

  return (
    <VoiceStrip stripRef={holder} peaks={wave?.peaks || null} state={state} clockOf={audio} onToggle={press} label={label} size={size} className={className} nested={nested} lead={lead}>
      {children}
    </VoiceStrip>
  );
}
