/*
 * «Картинка» на странице Astral ReShade: выключатель, восемь готовых
 * пресетов и сила. Выбор пресета пишется в общий файл настроек (`picture`), а
 * применяет его панель в игре; ReShade.ini приложение для этого не трогает.
 *
 * Превью на плитках — те же, что были в прежней вкладке: настоящий кадр GTA V
 * без эффектов, пропущенный через формулы Astral.fx (`reshade-preview.js`).
 * Это не кадр игры с пресетом, и подпись над плитками говорит об этом прямо.
 */

import { RESHADE_PRESETS } from "@modovik/optimizer/reshade.js";

import Button from "../../components/ui/Button.jsx";
import { Check, Prohibit } from "../../components/ui/icons.jsx";
import Slider from "../../components/ui/Slider.jsx";
import SwitchLine from "../../components/ui/SwitchLine.jsx";
import { tr, useUiLanguage } from "../../locales/ui.js";
import { PresetShot } from "../reshade/ReshadePresetPreview.jsx";
import { reshadePresetsCopyFor } from "../reshade/reshade-presets-copy.js";

/* Ползунок пишет в файл один раз — на отпускании: во время перетаскивания `onLive` ничего не делает. */
const holdUntilRelease = () => {};

/* Граница «до/после» идёт за курсором по плитке: значение кладётся прямо в стиль плитки, без перерисовки React. */
function followPointer(event) {
  const box = event.currentTarget.getBoundingClientRect();
  if (!box.width) return;
  const share = ((event.clientX - box.left) / box.width) * 100;
  event.currentTarget.style.setProperty(
    "--reshade-hover-split",
    `${Math.min(100, Math.max(0, share)).toFixed(1)}%`,
  );
}

function leavePointer(event) {
  event.currentTarget.style.removeProperty("--reshade-hover-split");
}

export default function AstralPicture({ settings, patchSettings, disabled }) {
  const language = useUiLanguage();
  const copy = reshadePresetsCopyFor(language);
  const { enabled, preset, strength } = settings.picture;
  const write = (picture) => void patchSettings({ picture });

  return (
    <div className="astral-body astral-picture">
      <SwitchLine
        label={tr("Картинка")}
        hint={tr("Цвет и свет кадра по готовому пресету")}
        checked={enabled}
        disabled={disabled}
        onChange={(next) => write({ enabled: next })}
      />
      <p className="astral-hint">{copy.previewCaption}</p>
      <ul className="astral-presets" aria-label={copy.listAria}>
        {RESHADE_PRESETS.map((item) => {
          const name = copy.presets[item.id]?.name ?? "";
          const active = preset === item.id;
          return (
            <li
              className={`astral-preset${active ? " is-active" : ""}`}
              key={item.id}
              data-preset={item.id}
            >
              <div
                className="astral-preset-thumb"
                onPointerMove={followPointer}
                onPointerLeave={leavePointer}
              >
                <PresetShot presetId={item.id} name={name} />
                <span className="astral-preset-copy">
                  <b>{name}</b>
                </span>
                {active ? (
                  <span className="astral-preset-badge" aria-hidden="true">
                    <Check weight="bold" />
                  </span>
                ) : null}
                <button
                  type="button"
                  className="astral-preset-pick"
                  aria-label={name}
                  aria-pressed={active}
                  disabled={disabled}
                  onClick={() => write({ preset: item.id, enabled: true })}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <Slider
        label={tr("Сила пресета")}
        value={strength}
        min={0}
        max={100}
        step={5}
        format={(value) => `${value} %`}
        className="is-stacked"
        disabled={disabled || !preset}
        onLive={holdUntilRelease}
        onChange={(value) => write({ strength: value })}
      />
      <Button
        size="sm"
        variant="secondary"
        icon={<Prohibit aria-hidden="true" />}
        disabled={disabled || !preset}
        onClick={() => write({ preset: null })}
      >
        {copy.offButton}
      </Button>
    </div>
  );
}
