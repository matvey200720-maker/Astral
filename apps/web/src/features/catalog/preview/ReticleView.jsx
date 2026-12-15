import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ORDINARY_RETICLE_DEFAULTS } from "@modovik/reticle-contract";
import ReticleStage from "../../../components/desktop/workshop/reticle/ReticleStage.jsx";
import Button from "../../../components/ui/Button.jsx";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Select from "../../../components/ui/Select.jsx";
import SwitchLine from "../../../components/ui/SwitchLine.jsx";
import { tr, useTr } from "../../../locales/ui.js";
import { useArrived } from "./use-arrived.js";

const ReticleLoopView = lazy(() => import("./ReticleLoopView.jsx"));
const ReticleGfxLive = lazy(() => import("./ReticleGfxLive.jsx"));
const ReticleGameView = lazy(() => import("./ReticleGameView.jsx"));

/*
 * Предпросмотр прицела (Каталог 2.0, часть 2, доска `Preview-cr`): те же фигуры, что уйдут в `hud_reticle.gfx`, рисует готовая сцена мастерской (`ReticleStage`) на весь кадр.
 * «В размер игры» — точка в точку, как на мониторе (масштаб монитора считает сцена), «Крупно» разглядывает толщину и зазор, «Весь экран» — в размер кадра. Состояние «На цели» —
 * прицеливание. Подложка у сцены одна — матовая: кадра игры под прицелом нет (решение мастерской 07.09.2026), поэтому «Улицы, неба и стены» здесь нет.
 * «Анимация» (05.12.2026) — петля «как гифка»: сетка оружий, у каждого обычный → нацелен → попадание (`ReticleLoopView`, те же картинки, что у ролика каталога).
 * «Как в игре» (07.12.2026, шаг 2 задачи владельца): сам `hud_reticle.gfx` автора исполняет проигрыватель (`ReticleGfxLive`) на чёрном фоне; оружие — только то, чьи кадры
 * есть в файле, включая оптику снайперок. Открывается первым, когда файл пришёл (`data.gfx`); не исполнился — вид уходит на прежние.
 *
 * С 14.12.2026 (ролик владельца со слайда HyperKry Archive, «никаких лишних кнопок»): слайд — прицел автора на кадре игры в размере игры и лупа в углу
 * (`ReticleGameView`), без кнопок и служебного текста. Виды ниже остаются, только когда записи под прицелом нет (набор петель не выложен).
 */

/*
 * Круг «как в игре» (владелец 08.12.2026: прицел «должен меняться на этом фоне» — «да» на «сам по кругу: обычный → прицеливание → попадание и
 * переключается между оружием»): шаг раз в `AUTO_STEP_MS`; после попадания — следующее оружие файла. Любое нажатие органа останавливает круг.
 */
const AUTO_STEP_MS = 1400;

/* Подписи оружия переключателя: id — из `RETICLE_WEAPONS` проигрывателя. */
const WEAPON_LABELS = Object.freeze({
  pistol: "Пистолет",
  smg: "Пистолет-пулемёт",
  rifle: "Штурмовая винтовка",
  sniper: "Снайперская винтовка",
  "heavy-sniper": "Тяжёлая снайперская винтовка",
});

export default function ReticleView({ data, slot, onReady }) {
  useTr();
  useArrived(onReady);
  const config = useMemo(
    () => ({ ...ORDINARY_RETICLE_DEFAULTS, ...data.config }),
    [data.config],
  );
  const [view, setView] = useState("game");
  const [state, setState] = useState("plain");
  const [gfxFailed, setGfxFailed] = useState(false);
  const gfxOffered = Boolean(data.gfx) && !gfxFailed;
  const [chosen, setMode] = useState("");
  const mode = chosen && (chosen !== "gfx" || gfxOffered) ? chosen : gfxOffered ? "gfx" : "frame";
  const [weapons, setWeapons] = useState([]);
  const [weapon, setWeapon] = useState("");
  const [target, setTarget] = useState(false);
  const [shots, setShots] = useState(0);
  const [hits, setHits] = useState(0);
  const shownWeapon = weapons.includes(weapon) ? weapon : weapons[0] ?? "";
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (mode !== "gfx" || !auto || weapons.length === 0) return undefined;
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      const phase = step % 3;
      if (phase === 1) setTarget(true);
      else if (phase === 2) setHits((count) => count + 1);
      else {
        setTarget(false);
        setWeapon((was) => weapons[(Math.max(0, weapons.indexOf(was)) + 1) % weapons.length]);
      }
    }, AUTO_STEP_MS);
    return () => clearInterval(timer);
  }, [mode, auto, weapons]);
  const [gameMissing, setGameMissing] = useState(false);
  const by = (act) => (value) => {
    setAuto(false);
    act(value);
  };
  const controls = (
    <>
      <SegmentedControl
        label={tr("Прицел")}
        size="md"
        options={[
          ...(gfxOffered ? [{ value: "gfx", label: tr("Как в игре") }] : []),
          { value: "frame", label: tr("Прицел") },
          { value: "loop", label: tr("Анимация") },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === "gfx" && weapons.length > 0 && (
        <div className="pv-switches">
          <Select
            ariaLabel={tr("Оружие")}
            className="pv-reticle-weapon"
            options={weapons.map((id) => ({ value: id, label: tr(WEAPON_LABELS[id]) }))}
            value={shownWeapon}
            onChange={by(setWeapon)}
          />
          <Button variant="ghost" size="sm" onClick={by(() => setShots((count) => count + 1))}>
            {tr("Выстрел")}
          </Button>
          <Button variant="ghost" size="sm" onClick={by(() => setHits((count) => count + 1))}>
            {tr("Попадание")}
          </Button>
          <SwitchLine label={tr("На цели")} checked={target} onChange={by(setTarget)} />
        </div>
      )}
    </>
  );
  if (!gameMissing)
    return (
      <div className="pv-reticle" data-view="game-frame">
        <Suspense fallback={null}>
          <ReticleGameView data={data} onMissing={() => setGameMissing(true)} />
        </Suspense>
      </div>
    );
  return (
    <div className="pv-reticle" data-view={mode}>
      {slot ? createPortal(controls, slot) : controls}
      {mode === "gfx" ? (
        <figure className="pv-reticle-gfx">
          <Suspense fallback={null}>
            <ReticleGfxLive
              gfx={data.gfx}
              weapon={shownWeapon || null}
              target={target}
              shots={shots}
              hits={hits}
              onWeapons={setWeapons}
              onFail={() => setGfxFailed(true)}
            />
          </Suspense>
          <figcaption>{tr("Файл hud_reticle.gfx мода, как его проигрывает игра")}</figcaption>
        </figure>
      ) : mode === "loop" ? (
        <Suspense fallback={null}>
          <ReticleLoopView data={data} />
        </Suspense>
      ) : (
        <ReticleStage
          kind="ordinary"
          config={config}
          view={view}
          onView={setView}
          state={state}
          onState={setState}
          hit={state === "target"}
          scope="sniper"
          onScope={() => {}}
        />
      )}
    </div>
  );
}
