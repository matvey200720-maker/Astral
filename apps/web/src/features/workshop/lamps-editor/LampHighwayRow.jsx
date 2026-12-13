/*
 * Строка «Фонари вдоль трасс» нового вида мастерской «Фонарей» (слово владельца 12.12.2026: «чтобы люди по галочке
 * включали… как в растительности, чтобы можно было редактировать, включать»).
 *
 * Две галочки — «Трассы за городом» и «Грунтовые и внедорожные дороги» (каждая сама по себе), под ними, пока включена
 * хоть одна: плотность (с шагом столбов в метрах), стороны, вид столба, видимость издалека и счёт «≈ N столбов и N
 * источников света на всём острове» по описи плана (`HIGHWAY_PLAN`; пока плана нет — `version: 0` — счёт не пишется,
 * всё остальное работает). Само место каждого столба — в плане установщика, а не в работе: работа говорит, какие
 * места занять. Выключено — как в игре: ничего не ставится.
 *
 * Правки идут как у соседних строк (`onChange(update, шаг)` — `commit` студии). Кадр студии, пока строка открыта,
 * показывает ночную загородную дорогу с рядом столбов (`lamp-highway-view.js`).
 */

import {
  HIGHWAY_PLAN,
  HIGHWAY_POLES,
  HIGHWAY_POLE_IDS,
  HIGHWAY_REACHES,
  HIGHWAY_REACH_IDS,
  HIGHWAY_SIDES,
  HIGHWAY_LIMITS,
  POLE_KINDS,
  createHighwaySection,
  highwayChanged,
  highwayCount,
  highwaySpacingMetres,
  normalizeHighwaySection,
} from "@modovik/street-light-contract/lamps";
import SegmentedControl from "../../../components/ui/SegmentedControl.jsx";
import Slider from "../../../components/ui/Slider.jsx";
import SwitchLine from "../../../components/ui/SwitchLine.jsx";
import { RoadHorizon } from "../../../components/ui/icons.jsx";
import { V1Field, V1Gallery, V1Row } from "../../../components/ui/v1/index.js";
import { tr, useTr, useUiLanguage } from "../../../locales/ui.js";
import { highwayCountLine } from "./highway-copy.js";

/* Проценты — целыми и с неразрывным пробелом: «100 %». */
const percent = (value) => `${Math.round(value)}\u00a0%`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Сколько столбов и источников света встанет по описи плана: `{ poles, lights }` или `null`, пока плана нет
 * (`version: 0`) — тогда счёт в строке не пишется. Ламп на столб — среднее по моделям выбранного вида столба.
 */
export function highwayPlanCount(highway, plan = HIGHWAY_PLAN) {
  if (!(Number(plan?.version) > 0) || !plan.table) return null;
  const section = normalizeHighwaySection(highway);
  const models = HIGHWAY_POLES[section.pole];
  const perPole = models.map((model) => {
    const lights = Number(plan.lights?.[model]);
    return Number.isFinite(lights) && lights > 0 ? lights : 1;
  });
  const average = perPole.reduce((sum, item) => sum + item, 0) / perPole.length;
  const { poles, lights } = highwayCount(section, plan.table, average);
  return { poles, lights: Math.round(lights) };
}

/*
 * Силуэты трёх видов столба в плитке: консоль над дорогой, голова лампы и пятно света под ней. Рисунок схематичный
 * (это не модель игры, а знак вида), цвет — от текста плитки.
 */
const POLE_DRAWINGS = {
  /* Высокая мачта с изогнутой консолью. */
  city: (
    <>
      <path
        d="M33 44V14c0-4-3-6-8-6.4-5-.4-9 .4-12 2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <ellipse cx="12" cy="10.4" rx="5.4" ry="1.9" fill="currentColor" />
      <rect x="29.5" y="42" width="7" height="2.6" rx="1" fill="currentColor" />
    </>
  ),
  /* Тонкий столб с прямой консолью и поднятым концом. */
  road: (
    <>
      <path
        d="M31 44V8.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M31 8.4L12 6.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <rect
        x="6.5"
        y="5.2"
        width="9"
        height="3.4"
        rx="1.6"
        fill="currentColor"
      />
      <rect x="28.5" y="42" width="5" height="2.6" rx="1" fill="currentColor" />
    </>
  ),
  /* Бетонный столб потолще, консоль короткая. */
  concrete: (
    <>
      <path d="M28.6 44L29.6 9h4.4l1 35z" fill="currentColor" />
      <path
        d="M30 10L17 7.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path d="M12 6.4h9.6l-1.2 3.6h-7.4z" fill="currentColor" />
    </>
  ),
};

function PoleDrawing({ id }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width="100%"
      height="100%"
      aria-hidden="true"
      focusable="false"
    >
      {/* Пятно света на земле под лампой. */}
      <ellipse
        cx="14"
        cy="44.6"
        rx="12"
        ry="1.8"
        fill="currentColor"
        opacity="0.28"
      />
      {POLE_DRAWINGS[id]}
    </svg>
  );
}

const poleKind = (id) => POLE_KINDS.find((item) => item.id === id) || null;

/* Подпись вида столба: у городских — «Мачты с консолью» (так они выглядят вдоль дороги), у остальных — как у «Столба». */
const poleLabel = (id) =>
  id === "city" ? tr("Мачты с консолью") : tr(poleKind(id)?.label || id);

/**
 * Строка. `highway` — раздел работы; `onChange(patch, шаг)` — правка раздела; `onReset` — вернуть раздел к началу;
 * `plan` — опись плана (для проверки подменяется).
 */
export default function LampHighwayRow({
  highway,
  onChange,
  onReset,
  plan = HIGHWAY_PLAN,
}) {
  useTr();
  const language = useUiLanguage();
  const section = normalizeHighwaySection(highway);
  const on = highwayChanged(section);
  const tuned = !same(section, createHighwaySection());
  const count = on ? highwayPlanCount(section, plan) : null;
  const metres = HIGHWAY_REACHES[section.reach];
  const kind = poleKind(section.pole);

  /* Шаг столбов вдоль дороги: у трассы и у грунтовки он свой (`HIGHWAY_STEP`), называется то, что включено. */
  const steps = [];
  if (section.roads)
    steps.push(
      tr("Шаг на трассе ≈ {0} м").replace(
        "{0}",
        String(highwaySpacingMetres(section, "highway")),
      ),
    );
  if (section.tracks)
    steps.push(
      tr("Шаг на грунтовке ≈ {0} м").replace(
        "{0}",
        String(highwaySpacingMetres(section, "track")),
      ),
    );

  const meta = on
    ? [
        section.roads ? tr("Трассы") : null,
        section.tracks ? tr("Грунтовки") : null,
        percent(section.density),
      ]
        .filter(Boolean)
        .join(" · ")
    : tr("Выключено");

  const sideHint = {
    alternate: tr("Столбы стоят по очереди: то справа, то слева."),
    both: tr("Столбы стоят друг напротив друга: их вдвое больше."),
    right: tr("Столбы стоят только справа по ходу машины."),
  }[section.sides];

  return (
    <V1Row
      id="highway"
      title={tr("Фонари вдоль трасс")}
      meta={meta}
      thumb={<RoadHorizon aria-hidden="true" />}
      changed={on}
      menu={{ onReset: tuned ? onReset : undefined }}
    >
      <SwitchLine
        label={tr("Трассы за городом")}
        hint={tr("Шоссе и большие дороги с асфальтом вне городов")}
        checked={section.roads}
        onChange={(roads) => onChange({ roads }, null)}
      />
      <SwitchLine
        label={tr("Грунтовые и внедорожные дороги")}
        hint={tr("Грунтовки и тропы: по ним ездят на больших колёсах")}
        checked={section.tracks}
        onChange={(tracks) => onChange({ tracks }, null)}
      />
      {on ? (
        <>
          <Slider
            label={tr("Плотность")}
            ariaLabel={tr("Плотность столбов вдоль дорог")}
            hint={steps.join(" · ")}
            value={section.density}
            min={HIGHWAY_LIMITS.density[0]}
            max={HIGHWAY_LIMITS.density[1]}
            step={5}
            format={percent}
            onChange={(density) => onChange({ density }, "highway:density")}
          />
          <V1Field label={tr("Стороны")}>
            <SegmentedControl
              size="sm"
              label={tr("На какой стороне дороги стоят столбы")}
              value={section.sides}
              onChange={(sides) => onChange({ sides }, "highway:sides")}
              options={HIGHWAY_SIDES.map((id) => ({
                value: id,
                label: {
                  alternate: tr("По очереди"),
                  both: tr("С двух сторон"),
                  right: tr("Только справа"),
                }[id],
              }))}
            />
            <p className="fx-hint">{sideHint}</p>
          </V1Field>
          <V1Gallery
            label={tr("Вид столба")}
            items={HIGHWAY_POLE_IDS.map((id) => ({
              id,
              label: poleLabel(id),
              title: tr(poleKind(id)?.description || ""),
              image: <PoleDrawing id={id} />,
            }))}
            value={section.pole}
            onChange={(pole) => onChange({ pole }, "highway:pole")}
          />
          <p className="fx-hint">
            {tr(
              "Краска и блеск столба — как у вида «{0}» в группе «Столб», свет — как в группе «Свет»: правятся там.",
            ).replace("{0}", tr(kind?.label || section.pole))}
          </p>
          <V1Field label={tr("Видимость издалека")}>
            <SegmentedControl
              size="sm"
              label={tr("Как далеко видны столбы вдоль дорог")}
              value={section.reach}
              onChange={(reach) => onChange({ reach }, "highway:reach")}
              options={HIGHWAY_REACH_IDS.map((id) => ({
                value: id,
                label: {
                  near: tr("Как в игре"),
                  normal: tr("Дальше"),
                  far: tr("Издалека"),
                }[id],
                title: tr("Столбы видны до ≈ {0} м").replace(
                  "{0}",
                  String(HIGHWAY_REACHES[id]),
                ),
              }))}
            />
            <p className="fx-hint">
              {tr(
                "Видно до ≈ {0} м. Чем дальше, тем длиннее цепочка огней на горизонте, но кадр игры дороже.",
              ).replace("{0}", String(metres))}
            </p>
          </V1Field>
          {count ? (
            <p
              className="fx-hint is-open lamp-highway-count"
              data-highway-count=""
            >
              {highwayCountLine(language, count.poles, count.lights)}
            </p>
          ) : null}
        </>
      ) : null}
      <p className="fx-hint is-open">
        {tr(
          "Столбы ставятся вдоль дорог за городом по карте игры. Там, где у Rockstar уже стоят фонари, например в городах и посёлках, ничего не добавляется.",
        )}
      </p>
      <p className="fx-hint is-open">
        {tr(
          "Ставится тем же способом, что и остальные фонари. На GTA 5 RP и Majestic не проверено.",
        )}
      </p>
    </V1Row>
  );
}
