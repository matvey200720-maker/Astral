/*
 * «Фонари» поставлены старой версией: вдали остался свет из игры (18.12.2026). Библиотека говорит об этом строкой и
 * ставит ту же работу заново тем же путём, что кнопка редактора.
 */
import { useEffect, useState } from "react";
import { Warning } from "@phosphor-icons/react";
import {
  CUSTOM_TEMPLATE,
  lampParticlesActive,
  lampProjectSignature,
  normalizeLampProject,
  parseLampProject,
} from "@modovik/street-light-contract/lamps";
import { lampFarLightsMissing } from "../../../api.js";
import Button from "../../../components/ui/Button.jsx";
import { useTr } from "../../../locales/ui.js";
import {
  REPLACING_INSTALL_STEPS,
  applyWorkshopWork,
  useWorkshopApplyButton,
  workSignature,
} from "../install-queue/index.js";
import {
  LAMP_INSTALL_KEY,
  installLamps,
} from "../install-queue/tasks/lamps.js";
import { useInstallRecord } from "../useInstallRecord.js";
import { lampPicturePng } from "./lamp-pictures.js";
import { farLightsMiss } from "./lamp-far-lights-words.js";

function installedProject(record) {
  try {
    return record?.installedState
      ? normalizeLampProject(parseLampProject(record.installedState))
      : null;
  } catch {
    return null;
  }
}

export default function LampFarLightsNotice({ onNotice }) {
  const tr = useTr();
  const { record } = useInstallRecord(LAMP_INSTALL_KEY);
  const [stale, setStale] = useState(false);
  const project = installedProject(record);
  const signature = project
    ? workSignature({ lamps: lampProjectSignature(project) })
    : "";
  const button = useWorkshopApplyButton(LAMP_INSTALL_KEY, signature);
  const asks = Boolean(project && !record.farLights && record.gameRoot);

  useEffect(() => {
    let alive = true;
    setStale(false);
    if (asks)
      lampFarLightsMissing({
        gameRoot: record.gameRoot,
        project: installedProject(record),
      })
        .then((missing) => alive && setStale(missing))
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [asks, record]);

  if (!asks || !stale) return null;

  async function update() {
    let customTexture = null;
    if (
      lampParticlesActive(project) &&
      project.particles.template === CUSTOM_TEMPLATE
    ) {
      customTexture = await lampPicturePng(
        project.particles.custom.asset,
      ).catch(() => null);
      if (!customTexture) {
        onNotice?.(
          tr(
            "Своей картинки частиц нет на этом компьютере — выберите файл в «Частицах» заново",
          ),
          "error",
        );
        return;
      }
    }
    const state = record.installedState;
    void applyWorkshopWork({
      key: LAMP_INSTALL_KEY,
      signature,
      title: project.name || tr("Фонари"),
      editor: tr("Фонари"),
      coverSlotId: "lights",
      coverState: state,
      steps: REPLACING_INSTALL_STEPS,
      notify: (text, tone) => onNotice?.(text, tone),
      savedText: tr("Ставим фонари в игру"),
      run: ({ report }) =>
        installLamps({ project, state, customTexture, report }),
      doneText: ({ result }) => {
        const miss = farLightsMiss(result);
        return miss
          ? `Фонари обновлены. Дальние огни покрашены не все: ${miss}`
          : tr("Фонари обновлены");
      },
    });
  }

  return (
    <section
      className="ui-panel workshop-library-drift"
      role="status"
      data-drift="lamps"
    >
      <Warning aria-hidden="true" />
      <div>
        <b>{tr("Вдали у фонарей остался свет из игры")}</b>
        <p>
          {tr(
            "«Фонари» поставлены прежней версией Astral. Обновите их, и вдали они будут гореть так же, как вблизи.",
          )}
        </p>
      </div>
      <Button variant="primary" disabled={button.pending} onClick={update}>
        {tr("Обновить фонари")}
      </Button>
    </section>
  );
}
