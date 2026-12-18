/*
 * Разделы Astral ReShade на странице: левая колонка строк V1 (`V1Layers`,
 * открыта одна строка за раз). У каждой строки — название, одна строка о том,
 * что настраивается в игре, и тело, которое видно раскрытым. Выключатели есть
 * там, где они есть в схеме настроек: прицел, картинка, DLSS 5. Остальным
 * разделам в первой версии отвечает одна честная строка — полный редактор
 * этого раздела пока в панели в игре, а не в приложении.
 */

import SwitchLine from "../../components/ui/SwitchLine.jsx";
import { V1Layers, V1Row } from "../../components/ui/v1/index.js";
import { tr, useTr } from "../../locales/ui.js";
import AstralDlss from "./AstralDlss.jsx";
import AstralKeysList from "./AstralKeysList.jsx";
import AstralPicture from "./AstralPicture.jsx";
import { keyText } from "./key-codes.js";

/* Разделы, которые пока настраиваются только в панели: id, название, что настраивается. */
const LATER = Object.freeze([
  ["hud", "Интерфейс", "Правка интерфейса игры на месте"],
  ["minimap", "Мини-карта", "Вид мини-карты"],
  ["bigmap", "Большая карта", "Вид большой карты"],
]);
const LATER_AFTER = Object.freeze([
  ["sky", "Небо", "Небо и свет"],
  ["effects", "Эффекты", "Эффекты кадра"],
]);

function Later({ panelKey }) {
  return (
    <div className="astral-body">
      <p className="astral-hint">
        {tr(
          "Этот раздел настраивается в панели в игре — клавиша {0}. В приложении он появится позже.",
        ).replace("{0}", panelKey)}
      </p>
    </div>
  );
}

export default function AstralSections({ astral, keys }) {
  useTr();
  const { settings, patchSettings, ctrl } = astral;
  const disabled =
    !astral.bridge ||
    astral.settingsStatus === "broken" ||
    astral.settingsStatus === "newer";
  const panelKey = keyText(settings.keys.panel);
  const on = tr("включено");
  const later = (rows) =>
    rows.map(([id, title, meta]) => (
      <V1Row key={id} id={id} title={tr(title)} meta={tr(meta)}>
        <Later panelKey={panelKey} />
      </V1Row>
    ));

  return (
    <V1Layers title={tr("Разделы")} label={tr("Разделы Astral ReShade")}>
      <V1Row
        id="crosshair"
        title={tr("Прицел")}
        meta={tr("Свой прицел вместо штатного")}
        tag={settings.crosshair.enabled ? on : null}
      >
        <div className="astral-body">
          <SwitchLine
            label={tr("Свой прицел")}
            hint={tr("Штатный прицел игры прячется, пока свой включён")}
            checked={settings.crosshair.enabled}
            disabled={disabled}
            onChange={(next) =>
              void patchSettings({ crosshair: { enabled: next } })
            }
          />
          <p className="astral-hint">
            {tr(
              "Вид прицела настраивается в панели в игре — клавиша {0}.",
            ).replace("{0}", panelKey)}
          </p>
        </div>
      </V1Row>
      {later(LATER)}
      <V1Row
        id="picture"
        title={tr("Картинка")}
        meta={tr("Готовые пресеты цвета и света")}
        tag={settings.picture.enabled ? on : null}
      >
        <AstralPicture
          settings={settings}
          patchSettings={patchSettings}
          disabled={disabled}
        />
      </V1Row>
      {later(LATER_AFTER)}
      <V1Row
        id="dlss"
        title="DLSS 5"
        meta={tr("Нейросеть NVIDIA перерисовывает кадр")}
        tag={ctrl.dlssOn ? on : null}
      >
        <AstralDlss astral={astral} disabled={disabled} />
      </V1Row>
      <V1Row
        id="keys"
        title={tr("Клавиши")}
        meta={tr("Все клавиши Astral ReShade")}
      >
        <AstralKeysList settings={settings} keys={keys} disabled={disabled} />
      </V1Row>
    </V1Layers>
  );
}
