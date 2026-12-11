/*
 * Наборы подписей и зон внутри строки V1: прежний `MapSetsTool` целиком (каталог наборов, «что на карте», экран набора, сохранение
 * своего набора) и над ним шапка страницы, которую в прежней мастерской рисовала панель справа (`setsToolHead`): «назад», название и
 * счёт, «⋯» набора или выключатель слоя. Страница хранится так же, как раньше (`labelsPage` / `zonesPage` проекта).
 */
import { tr, useTr } from "../../../../locales/ui.js";
import Button from "../../../ui/Button.jsx";
import { CaretLeft } from "../../../ui/icons.jsx";
import MapSetsTool from "../world-map/MapSetsTool.jsx";
import { setsToolHead } from "../world-map/MapSetsHead.jsx";

function SetsHead({ head }) {
  const { label, note, back, actions } = head;
  return (
    <header className="lmv1-sets-head">
      {back ? (
        <Button
          size="sm"
          variant="ghost"
          icon={<CaretLeft aria-hidden="true" />}
          onClick={back.onClick}
        >
          {back.label}
        </Button>
      ) : null}
      <div className="lmv1-sets-title">
        <strong>{label}</strong>
        {note ? <small>{note}</small> : null}
      </div>
      {actions ? <span className="lmv1-sets-actions">{actions}</span> : null}
    </header>
  );
}

export default function SetsToolV1({ k, kind }) {
  useTr();
  const zones = kind === "zones";
  const page = zones ? k.zonesPage : k.labelsPage;
  const onPage = zones ? k.setZonesPage : k.setLabelsPage;
  const head = setsToolHead(kind, {
    config: k.config,
    onConfig: (next, label, property) => k.apply(next, label, property),
    onSection: k.onSection,
    onFocusSet: k.focusSet,
    names: k.zoneNames,
    page,
    onPage,
  });
  const catalog = {
    scene: k.gameScene,
    atlas: k.atlas,
    backdrop: k.config.base.backdropColor,
    names: k.zoneNames,
  };
  return (
    <div className="lmv1-sets" aria-label={tr("Наборы")}>
      <SetsHead head={head} />
      <MapSetsTool
        kind={kind}
        config={k.config}
        page={page}
        onPage={onPage}
        catalog={catalog}
        memoryId={k.memoryId}
        onConfig={k.apply}
        onSection={k.onSection}
        onSelect={k.onSelect}
        onNotice={k.notify}
        onFocusSet={k.focusSet}
      />
    </div>
  );
}
