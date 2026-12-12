/*
 * Кадр редактора «Вайнвуд»: склон холма с надписью — штатные модели и
 * листы игры игрока (сцена описи) на общей матовой плашке редакторов
 * (`ModelStage`), камера общая на всю мастерскую. В своём облике штатная
 * надпись прячется, и на её месте встают буквы (или логотип) и леса
 * работы — сетки договора, те же, что уедут в игру.
 *
 * Щелчок по надписи выбирает то, что под курсором (18.10.2026, `vinewood-aim.js`):
 * букву своего слова — «Цвет» и эта буква, логотип — «Логотип», штатную надпись,
 * леса и прожекторы — «Надпись». Взятое подсвечивается: штатная надпись — штрихами,
 * свои буквы и логотип — рамкой. Склон не выбирается.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  VINEWOOD_INVENTORY,
  VINEWOOD_LOGO_PLAN,
  normalizeVinewoodProject,
  vinewoodLogoSliderHeight,
  vinewoodPlanText,
  vinewoodProjectIsStock,
} from "@modovik/climb-contract/recolor/vinewood";
import Button from "../../../components/ui/Button.jsx";
import { StageCorner, StageNote } from "../../../components/ui/StageOverlay.jsx";
import ModelStage from "../model-stage/ModelStage.jsx";
import { StageSheetsNote } from "../model-stage/StageControls.jsx";
import { VINEWOOD_PICK, vinewoodAimTarget, vinewoodSignSpec } from "./vinewood-aim.js";
import { disposeProxies } from "../model-stage/selection-highlight.js";
import { useVinewoodObjects, vinewoodFrameLook, vinewoodLogoBox, vinewoodSelectionSpec } from "./vinewood-art.js";
import { tr, useTr } from "../../../locales/ui.js";
import { trFill } from "../../../locales/tr-fill.js";
import { labelled } from "../model-stage/hover-label.js";
import { vinewoodNumber } from "./vinewood-number.js";

const SIGN = VINEWOOD_INVENTORY.vinewood;

/** Рамка кадра: надпись со стороны города, чуть снизу по склону. `box` — свой логотип (`vinewoodLogoBox`): крупный — в кадре целиком. */
export function vinewoodFrame(asset, box = null) {
  const sign = asset.parts.find((item) => item.id === "letters");
  const front = SIGN.front;
  const own = sign?.bounds || asset.bounds;
  const bounds =
    box && vinewoodOutgrows(own, box)
      ? { min: own.min.map((value, axis) => Math.min(value, box.min[axis])), max: own.max.map((value, axis) => Math.max(value, box.max[axis])) }
      : own;
  return { bounds, ground: false, view: { yaw: Math.atan2(front[0], -front[1]), pitch: 0.14, zoom: 0.92 } };
}

/* Выходит ли логотип за штатную надпись — больше чем на метр (меньшему рамка прежняя). */
const vinewoodOutgrows = (own, box) => [0, 1, 2].some((axis) => box.min[axis] < own.min[axis] - 1 || box.max[axis] > own.max[axis] + 1);

/* Ключ рамки: камера садится заново, когда крупный логотип вырос или уменьшился на десяток метров, а не на каждый шаг ползунка. */
export function vinewoodFrameKey(asset, box = null) {
  const sign = asset?.parts?.find((item) => item.id === "letters");
  const own = sign?.bounds || asset?.bounds;
  if (!own || !box || !vinewoodOutgrows(own, box)) return "vinewood";
  const size = [0, 2].map((axis) => Math.round((box.max[axis] - box.min[axis]) / 10));
  return `vinewood:logo:${size.join("x")}`;
}

/**
 * `logo` — логотип работы из хранилища окна (`useVinewoodLogo`): его нет —
 * над кадром плашка и кнопка к инструменту «Логотип» (`onLogo`), а не голый
 * склон без объяснений.
 */
export default function VinewoodStage({
  project,
  logo = null,
  onLogo = null,
  onCamera = null,
  /* Свои модели (задача 1 ТЗ 11.10.2026, вечер): `usePlaceModels().stageProps` и плашка ручек. */
  stageRef: modelsStageRef = null,
  models = null,
  modelSelection = null,
  modelHandlers = null,
  onSceneBounds = null,
  /* Выбор щелчком: `onAim(target, hit)` — что под курсором (`vinewoodAimTarget`, `null` — править
     нечего, но в `hit` может быть своя модель); `selected` — `{ kind, letter? }` взятого в редакторе
     (подсветка за состоянием); `canAim` — выкл., пока в руке «Модели». */
  onAim = null,
  selected = null,
  canAim = true,
  overlay = null,
}) {
  useTr();
  const ownStageRef = useRef(null);
  const stageRef = modelsStageRef || ownStageRef;
  const [asset, setAsset] = useState(null);
  const scene = VINEWOOD_INVENTORY.scenes?.[0] || null;
  /* Перекрасили на месте — кадр перерисовывается без новой расстановки объектов. */
  const drawn = useVinewoodObjects({ asset, project, logo: logo?.pixels || null, onPaint: () => stageRef.current?.repaint?.() });
  const normal = normalizeVinewoodProject(project);
  const mode = normal.mode;
  const box = vinewoodLogoBox(project, logo?.pixels || null);
  const frameKey = vinewoodFrameKey(asset, box);
  /* Рамку кадр спрашивает только при новом ключе — свежей функцией с нынешней коробкой. */
  const frame = (loaded) => vinewoodFrame(loaded, box);
  /* Обводка взятого: буква, вся надпись или логотип — по раскладке, что несут сетки работы. */
  const outline = useMemo(() => {
    if (!canAim || !selected) return null;
    const pickOf = (kind) => drawn.find((item) => item.object.userData.pick?.kind === kind)?.object.userData.pick;
    if (selected.kind === "logo") {
      const logoPick = pickOf(VINEWOOD_PICK.logo);
      return logoPick ? vinewoodSelectionSpec(logoPick.letters) : null;
    }
    const word = pickOf(VINEWOOD_PICK.word);
    if (!word) return null;
    return vinewoodSelectionSpec(word.letters, { only: selected.kind === "letter" ? [selected.letter] : null });
  }, [canAim, selected, drawn]);
  useEffect(() => () => disposeProxies(outline?.proxies), [outline]);
  /* Что будет правиться под курсором: своё — само (обводка), штатная надпись — штрихами; склон — ничего. */
  const aimTarget = useCallback(
    (hit) => {
      const target = canAim ? vinewoodAimTarget({ mode }, hit) : null;
      if (!target) return null;
      /* Подпись у курсора: логотип или надпись на холме. */
      return labelled(hit.pick ? { none: true } : vinewoodSignSpec(), target.kind === "logo" ? tr("Логотип") : tr("Надпись на холме"));
    },
    [canAim, mode],
  );
  const onHit = useCallback((hit) => onAim?.(canAim ? vinewoodAimTarget({ mode }, hit) : null, hit), [onAim, canAim, mode]);
  const highlight = useMemo(() => outline || (canAim && selected?.kind === "sign" && mode === "standard" ? vinewoodSignSpec() : null), [outline, canAim, selected, mode]);
  /* Штатные сетки кадра прячутся по режиму и подсветке, цвет на это не влияет: новый `look` переодевал бы всю сцену. */
  const lookKey = `${mode}|${normal.lights}|${vinewoodProjectIsStock(normal)}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const look = useCallback((index, info) => vinewoodFrameLook(project, info), [lookKey]);
  const lost = normalizeVinewoodProject(project).mode === "logo" && logo?.status === "missing";
  const label = tr("Надпись на холме в облике работы. Стрелки — повернуть, плюс и минус — приблизить, правая кнопка — полёт.");
  return (
    <div className="fx-stage recolor-stage is-studio">
      {scene ? (
        <ModelStage loadKit="signs"
          ref={stageRef}
          scene={scene.url}
          look={look}
          frame={frame}
          frameKey={frameKey}
          edgeFade
          onScene={(loaded) => {
            setAsset(loaded);
            onSceneBounds?.(loaded.bounds);
          }}
          onCamera={onCamera}
          objects={drawn}
          models={models}
          modelSelection={modelSelection}
          modelHandlers={modelHandlers}
          onAim={onAim ? onHit : null}
          aimTarget={aimTarget}
          highlight={highlight}
          label={label}
        >
          {overlay}
        </ModelStage>
      ) : (
        <p className="model-stage-note">{tr("Сцены надписи нет в этой версии Astral.")}</p>
      )}
      {lost && (
        <StageCorner className="recolor-stage-placing" role="alert">
          <b className="recolor-stage-placing-label">{tr("Картинки логотипа нет на этом компьютере — загрузите её заново")}</b>
          {onLogo && (
            <Button size="sm" variant="secondary" onClick={onLogo}>
              {tr("Логотип")}
            </Button>
          )}
        </StageCorner>
      )}
      {/* Что уедет в игру — строка состояния работы; откуда модели и листы, кадру говорить незачем (обход кадров 29.10.2026). */}
      {/* Строка своего логотипа несёт число: его пишут по языку окна, фразу берут из словаря. */}
      <StageNote>
        {mode === "logo" && !vinewoodProjectIsStock(project)
          ? trFill(VINEWOOD_LOGO_PLAN, vinewoodNumber(vinewoodLogoSliderHeight(project, logo?.pixels || null)))
          : vinewoodPlanText(project, logo?.pixels || null)}
      </StageNote>
      <StageSheetsNote />
    </div>
  );
}
