/*
 * «DLSS 5» на странице Astral ReShade: один выключатель и «Тонкая настройка».
 * Выключатель — то же, что делала прежняя вкладка: ставит и снимает пакет
 * DLSS 5 (ReShade с аддоном RenoDX и нейросетью NVIDIA) во всех найденных
 * местах. Числа нейросети — те же четыре поля `RESHADE_DLSS_FIELDS`: они идут
 * в `ReShade.ini` по «Записать в игру», а в общий файл настроек — сразу,
 * чтобы их видела панель в игре.
 */

import { RESHADE_DLSS_FIELDS } from "@modovik/optimizer/reshade.js";

import Button from "../../components/ui/Button.jsx";
import { DownloadSimple, Warning } from "../../components/ui/icons.jsx";
import Slider from "../../components/ui/Slider.jsx";
import SwitchLine from "../../components/ui/SwitchLine.jsx";
import { V1Fine } from "../../components/ui/v1/index.js";
import { tr, useUiLanguage } from "../../locales/ui.js";
import { reshadeCopyFor } from "../reshade/reshade-copy.js";

/* Ползунок пишет один раз — на отпускании. */
const holdUntilRelease = () => {};

export default function AstralDlss({ astral, disabled }) {
  const copy = reshadeCopyFor(useUiLanguage());
  const { ctrl, patchSettings, setDlss, gameRunning } = astral;
  const { project, change, dlssOn, installedProject, packMissing } = ctrl;
  const blocked = ctrl.compatibility?.block === true;
  const busy = Boolean(astral.busy);
  const locked =
    disabled || busy || gameRunning || packMissing || (blocked && !dlssOn);

  /* Числа нейросети поменяли при поставленном DLSS 5 — их надо переписать в ReShade.ini. */
  const installed = installedProject?.dlss;
  const changed =
    dlssOn &&
    Boolean(installed) &&
    RESHADE_DLSS_FIELDS.some(
      (field) =>
        Math.abs(installed[field.id] - project.dlss[field.id]) > 0.0005,
    );

  const onNumber = (field, value) => {
    change((current) => ({
      ...current,
      dlss: { ...current.dlss, [field.id]: value / 100 },
    }));
    void patchSettings({ dlss: { [field.id]: value / 100 } });
  };

  return (
    <div className="astral-body astral-dlss">
      <SwitchLine
        label={tr("DLSS 5")}
        hint={tr("Нейросеть NVIDIA перерисовывает кадр")}
        checked={dlssOn}
        disabled={locked}
        onChange={(next) => void setDlss(next)}
      />
      {packMissing ? (
        <p className="astral-hint is-warning">
          <Warning aria-hidden="true" /> {copy.packMissing}
        </p>
      ) : blocked && !dlssOn ? (
        <p className="astral-hint is-warning">
          <Warning aria-hidden="true" /> {copy.gpuNeeded}
        </p>
      ) : null}
      <V1Fine count={RESHADE_DLSS_FIELDS.length}>
        {RESHADE_DLSS_FIELDS.map((field) => (
          <Slider
            key={field.id}
            label={copy.fields[field.id]?.label ?? field.label}
            value={Math.round(project.dlss[field.id] * 100)}
            min={0}
            max={100}
            step={5}
            format={(value) => `${value} %`}
            className="is-stacked"
            disabled={disabled}
            onLive={holdUntilRelease}
            onChange={(value) => onNumber(field, value)}
          />
        ))}
        <p className="astral-hint">{copy.numbersNote}</p>
        {changed ? (
          <Button
            variant="primary"
            icon={<DownloadSimple aria-hidden="true" />}
            disabled={locked}
            onClick={() => void setDlss(true)}
          >
            {busy ? copy.writing : copy.writeToGame}
          </Button>
        ) : null}
      </V1Fine>
    </div>
  );
}
