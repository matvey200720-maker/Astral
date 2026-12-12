import { useEffect, useRef, useState } from "react";
import { imageIsBlank, SNAPSHOT_BLANK } from "../covers/picture-blank.js";
import { onWorkCoverChange, readWorkCover } from "./work-covers.js";

/*
 * Обложка работы человека: снимок её редактора, снятый при «Сохранить» и «Применить», или обложка из каталога (`work-covers.js`), а пока их нет
 * (работа сохранена до 25.10.2026, чужая работа из кода, окно без главного процесса) — то, что подставит хозяин: лёгкая обложка редактора или
 * штатная плитка (`fallback`). Ничего не рисуется и не снимается в фоне.
 *
 * `coverKeys` — ключи снимка по порядку (`work-cover-keys.js`); пусто — снимка быть не может. Картинка читается из IndexedDB один раз на ключи и
 * обновляется, когда снимок сняли заново (`onWorkCoverChange`). Пока ответа нет, запасной вид не рисуется: лёгкая обложка карты — это куски кода и
 * холст, и незачем тратить их на картинку, которая сейчас же сменится. Но не дольше `READ_PATIENCE_MS`: молчащее хранилище не оставляет плитку пустой.
 *
 * Картинка, что не открылась или вышла чёрной пустышкой, уступает `fallback` (12.12.2026); обложка каталога по адресу пробуется ещё раз через паузу.
 */
const NO_KEYS = Object.freeze([]);
export const READ_PATIENCE_MS = 3000;
export const CATALOG_RETRY_MS = 4000;

function note(stage, url, why = "") {
  import("../covers/cover-journal.js")
    .then(({ noteCoverFailure }) => noteCoverFailure({ kind: "снимок работы", stage, src: url, why }))
    .catch(() => {});
}

async function firstCover(keys) {
  for (const key of keys) {
    const url = await readWorkCover(key);
    if (url) return url;
  }
  return null;
}

export default function WorkSnapshotCover({ coverKey = "", coverKeys = NO_KEYS, fallback = null }) {
  const keys = coverKey ? [coverKey, ...coverKeys] : coverKeys;
  const signature = keys.join("|");
  const [shot, setShot] = useState({ signature: "", url: null });
  const [late, setLate] = useState("");
  const [broken, setBroken] = useState("");
  const retried = useRef("");

  useEffect(() => {
    if (!signature) return undefined;
    const wanted = signature.split("|");
    let alive = true;
    const patience = setTimeout(() => {
      if (!alive) return;
      setLate(signature);
      note("хранилище снимков не отвечает, стоит запасной вид", "", "нет ответа");
    }, READ_PATIENCE_MS);
    const read = () =>
      firstCover(wanted).then((url) => {
        clearTimeout(patience);
        if (alive) setShot({ signature, url });
      });
    void read();
    const stop = onWorkCoverChange((changed) => {
      if (wanted.includes(changed)) void read();
    });
    return () => {
      alive = false;
      clearTimeout(patience);
      stop();
    };
  }, [signature]);

  /* Адрес каталога не доехал — один раз через паузу; доехал — картинка возвращается на место запасного вида. */
  useEffect(() => {
    if (!broken || broken.startsWith("data:") || retried.current === broken) return undefined;
    let probe = null;
    const timer = setTimeout(() => {
      retried.current = broken;
      probe = new Image();
      probe.onload = () => setBroken("");
      probe.src = broken;
    }, CATALOG_RETRY_MS);
    return () => {
      clearTimeout(timer);
      if (probe) probe.onload = null;
    };
  }, [broken]);

  if (signature && shot.signature !== signature)
    return late === signature ? fallback : <span className="workshop-cover" aria-hidden="true" />;
  const url = signature ? shot.url : null;
  if (!url || url === broken) return fallback;
  return (
    <span className="workshop-cover" data-cover="work-snapshot" aria-hidden="true">
      <img
        className="workshop-cover-image workshop-cover-snapshot"
        data-photo=""
        src={url}
        alt=""
        draggable="false"
        decoding="async"
        /* Обложка из каталога не доехала (нет сети): запасной вид, а не значок битой картинки. */
        onError={() => {
          note("не открылся, стоит запасной вид", url);
          setBroken(url);
        }}
        onLoad={(event) => {
          if (!imageIsBlank(event.currentTarget, SNAPSHOT_BLANK)) return;
          note("чёрный или пустой кадр, стоит запасной вид", url, "пустой кадр");
          setBroken(url);
        }}
      />
    </span>
  );
}
