import "./seasonal.css";
import Switch from "../../components/ui/Switch.jsx";
import { useTr } from "../../locales/ui.js";
import { setSeason, useSeason } from "./season.js";

// «Настройки → Внешний вид»: главный выключатель и две части оформления. Остальные выключатели гаснут вместе с главным.
export default function SeasonSettingsCard({ onSaved }) {
  const tr = useTr();
  const season = useSeason();
  const rows = [
    ["enabled", tr("Новогоднее оформление"), tr("Само выключится 15 января")],
    ["snow", tr("Снег"), tr("На главной, в каталоге и в календаре")],
    ["garland", tr("Гирлянда"), tr("Под шапкой окна")],
  ];
  return (
    <div className="settings-card xmas-settings" data-setting="season">
      {rows.map(([field, title, hint]) => (
        <div className="settings-row" key={field}>
          <span className="settings-row-copy">
            <b>{title}</b>
            <small>{hint}</small>
          </span>
          <span className="settings-row-control">
            <Switch
              checked={season[field]}
              label={title}
              disabled={field !== "enabled" && !season.enabled}
              onChange={(next) => {
                setSeason({ [field]: next });
                onSaved?.(() => setSeason({ [field]: !next }));
              }}
            />
          </span>
        </div>
      ))}
    </div>
  );
}
