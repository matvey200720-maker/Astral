import { useRef, useState } from "react";
import Button from "../../../ui/Button.jsx";
import SegmentedControl from "../../../ui/SegmentedControl.jsx";
import Slider from "../../../ui/Slider.jsx";
import { tr, useTr } from "../../../../locales/ui.js";
import {
  SKY_IMAGE_ACCEPT,
  decodeSkyImage,
  rememberSkyImage,
} from "../../../../features/workshop/sky-image/sky-image-file.js";
import useSkyImagePixels from "../../../../features/workshop/sky-image/useSkyImagePixels.js";

/*
 * Своя картинка вместо луны (27.11.2026, слово владельца: «чтобы в этом круге отображалась картинка»): выбор файла, способ «в круге» или «как есть»,
 * поворот. Размер и яркость — обычные «Размер луны» и «Яркость луны». Кадр рисует тот же код, что ляжет в игру (`sky-image.js`, `renderBody`).
 * Файл разбирается здесь, в окне; пиксели хранятся в хранилище окна, а в виде лежит только ссылка (`features/workshop/sky-image/sky-image-file.js`).
 * Фазу луны рисует игра сама: на картинке она может уйти в тень — панель говорит это словами, а не обещает «всегда целую».
 */
export default function SkyImagePicker({ body, onBody }) {
  useTr();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const pixels = useSkyImagePixels(body);

  const take = async (file) => {
    if (!file) return;
    setBusy(true);
    setProblem("");
    try {
      const source = await decodeSkyImage(file);
      const image = await rememberSkyImage(source);
      onBody({ kind: "image", image }, "moonBody:image");
    } catch (error) {
      setProblem(String(error?.message || error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="sky-image-picker"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void take(event.dataTransfer?.files?.[0]);
      }}
    >
      <input
        ref={input}
        type="file"
        accept={SKY_IMAGE_ACCEPT}
        hidden
        data-sky-image-input=""
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void take(file);
        }}
      />
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {body ? tr("Заменить картинку") : tr("Выбрать картинку")}
      </Button>
      <p className="fx-hint">
        {tr("PNG, JPG или WebP — выберите файл или перетащите его сюда.")}
      </p>
      {busy && (
        <p className="fx-hint" role="status">
          {tr("Читаю картинку…")}
        </p>
      )}
      {problem && (
        <p className="fx-hint is-error" role="alert">
          {problem}
        </p>
      )}
      {pixels.missing && (
        <p className="fx-hint is-error" role="alert">
          {tr("Этой картинки нет на этом компьютере: выберите её заново.")}
        </p>
      )}
      {body && (
        <>
          <SegmentedControl
            size="sm"
            label={tr("Как вписать")}
            value={body.fit}
            onChange={(fit) => onBody({ fit }, "moonBody:fit")}
            options={[
              { value: "disc", label: tr("В круге") },
              { value: "asis", label: tr("Как есть") },
            ]}
          />
          <p className="fx-hint">
            {body.fit === "asis"
              ? tr(
                  "Картинка целиком, со своей прозрачностью: PNG любой формы заменит диск как нарисован.",
                )
              : tr("Картинка закрывает весь круг, лишнее по краям обрезается.")}
          </p>
          <Slider
            label={tr("Поворот")}
            value={body.rotation}
            min={-180}
            max={180}
            step={1}
            format={(value) => `${Math.round(value)}°`}
            onChange={(rotation) => onBody({ rotation }, "moonBody:rotation")}
          />
          <p className="fx-hint">
            {tr(
              "Картинка встаёт на место луны: идёт по её пути, появляется и гаснет по её часам. Размер — «Размер луны», яркость — «Яркость луны». Фазу луны рисует игра, поэтому часть картинки может оказаться в тени. Лист луны в игре 128×128: на экране картинка мягче оригинала.",
            )}
          </p>
          <p className="fx-hint">
            {tr(
              "Яркость луны для картинки стоит ниже обычной: выше рисунок выгорает в белый, так его покажет и игра.",
            )}
          </p>
        </>
      )}
    </div>
  );
}
