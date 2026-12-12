/*
 * Торс под верхом: сядет ли вещь на место заменяемой, не оставив голой дыры на руке (09.12.2026, владелец: «в предпросмотре вещь нормальная, в игре у неё пропадают предплечья»).
 *
 * Как это устроено в игре. У каждого верха есть своя пара `uppr` — торс: игра (а за ней сервер, у которого своя таблица «верх → торс») ставит её под вещь, а в магазинной мете
 * дополнения (`forcedComponents`) записано, какую. У вещи с длинным рукавом торс без рук: рукав закрывает всю руку, и рисовать кожу под ним незачем. У футболки торс с голыми
 * предплечьями. Заменёнка подменяет только файл верха (`jbib`), торс остаётся от прежней вещи. Поло с коротким рукавом на месте свитера садится на торс «рук нет»: между краем
 * рукава и кистью — пустота, видно сквозь тело (так и пропадают предплечья).
 *
 * Меряется это по сеткам. Торсы игры — подмножества мастер-сетки `uppr_015` (голые руки): чего в торсе нет, под вещью спрятано. `armHides` берёт самый дальний от оси тела
 * треугольник руки, который торс прячет, — `hides`, метров вылета по X. Рукав вещи — её размах по X (`reach`, `garmentShape`). Рукав короче, чем прячет торс, — на руке остаётся
 * голая полоса `hides − reach`: вещь на это место не годится. Рукав длиннее — кожа остаётся под тканью, этот случай разбирает крой по названию и модели (`garment-shape.js`).
 *
 * Чистый JS: перепись (`scripts/build-game-torsos.mjs`), Desktop, окно и тесты.
 */

/* Ключ угла сетки по положению: торсы и мастер-сетка — одни и те же вершины, треугольники сравниваются по ним. */
const KEY = 5000;
const corner = (positions, vertex) =>
  `${Math.round(positions[vertex * 3] * KEY)},${Math.round(positions[vertex * 3 + 1] * KEY)},${Math.round(positions[vertex * 3 + 2] * KEY)}`;

/* Рука начинается там, где кончается туловище: ширина торса педа — около 0,2 м от оси. */
export const ARM_FROM = 0.2;

/** Треугольники сетки: `Map(ключ → { area, x })`, `x` — |X| центра. */
function trianglesOf(drawable) {
  const out = new Map();
  for (const mesh of drawable?.meshes || []) {
    const { positions, indices } = mesh;
    if (!positions || !indices) continue;
    for (let at = 0; at + 2 < indices.length; at += 3) {
      const [a, b, c] = [indices[at], indices[at + 1], indices[at + 2]];
      const key = [
        corner(positions, a),
        corner(positions, b),
        corner(positions, c),
      ]
        .sort()
        .join("|");
      const [pa, pb, pc] = [a * 3, b * 3, c * 3];
      const ex = positions[pb] - positions[pa];
      const ey = positions[pb + 1] - positions[pa + 1];
      const ez = positions[pb + 2] - positions[pa + 2];
      const fx = positions[pc] - positions[pa];
      const fy = positions[pc + 1] - positions[pa + 1];
      const fz = positions[pc + 2] - positions[pa + 2];
      const area =
        Math.hypot(ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx) / 2;
      out.set(key, {
        area,
        x: Math.abs((positions[pa] + positions[pb] + positions[pc]) / 3),
      });
    }
  }
  return out;
}

const round = (value) => Math.round(value * 1000) / 1000;

/* Рука режется на пояса по вылету от оси тела: пояс — 2 см, первый начинается у ARM_FROM, последний кончается у самой кисти. */
export const BELT = 0.02;
export const BELTS = 24;
/* Пояс «спрятан», когда торс прячет не меньше половины его площади: пара одиноких треугольников у кисти (стык с перчаткой) руку не прячет. */
export const BELT_HIDDEN = 0.5;

/**
 * `hides` по профилю поясов: вылет по X (м), до которого торс прячет руку без разрывов от туловища. Руки открыты (первый пояс виден) — 0; торс-пустышка (вещь несёт тело сама) —
 * вся рука, до края последнего пояса.
 */
export function hidesOfBelts(belts) {
  let run = 0;
  while (run < (belts?.length || 0) && belts[run] >= BELT_HIDDEN) run += 1;
  return run ? round(ARM_FROM + run * BELT) : 0;
}

/**
 * Что торс прячет у голого тела: `master` — мастер-сетка (`uppr_015`, голые руки), `torso` — торс вещи.
 * `{ hides, belts, hiddenTrunk, hiddenArm }`: `belts[i]` — доля площади пояса `i`, что торс прячет (0…1; пояса без мастер-сетки — 0), `hides` — `hidesOfBelts(belts)`,
 * `hiddenTrunk` и `hiddenArm` — доли площади, что торс прячет у туловища и у рук целиком.
 */
export function armHides(master, torso) {
  const full = trianglesOf(master);
  const kept = trianglesOf(torso);
  const beltArea = new Array(BELTS).fill(0);
  const beltHidden = new Array(BELTS).fill(0);
  let trunk = 0;
  let trunkHidden = 0;
  let arm = 0;
  let armHidden = 0;
  for (const [key, { area, x }] of full) {
    const hidden = !kept.has(key);
    if (x < ARM_FROM) {
      trunk += area;
      if (hidden) trunkHidden += area;
      continue;
    }
    arm += area;
    if (hidden) armHidden += area;
    const belt = Math.min(BELTS - 1, Math.floor((x - ARM_FROM) / BELT));
    beltArea[belt] += area;
    if (hidden) beltHidden[belt] += area;
  }
  const belts = beltArea.map((area, at) =>
    area > 0 ? Math.round((beltHidden[at] / area) * 100) / 100 : 0,
  );
  return {
    hides: hidesOfBelts(belts),
    belts,
    hiddenTrunk: round(trunk ? trunkHidden / trunk : 0),
    hiddenArm: round(arm ? armHidden / arm : 0),
  };
}

/*
 * Допуск: сколько голой руки между краем рукава и началом открытой кожи ещё не видно. Снят с пар «вещь и её же торс» (`scripts/build-game-torsos.mjs`, отчёт `torso-fit-census`):
 * у настоящих вещей игры рукав заходит за границу торса или не доходит до неё на сантиметр-два — манжета, складка, шов.
 *
 * 10.12.2026: 5 → 2 см. Штатные пары (верх игры на торсе из своей меты, размах — `game-shapes.json`) голой руки 2–5 см не
 * оставляют совсем: 0 из 341 женских и 0 из 327 мужских, до 2 см — 5 и 4. А карточка «Коричневая майка с рубашкой»
 * (jbib145-f, рукав 0,341) на торсе 5 своего места (прячет до 0,38, разница 3,9 см) проходила допуск 5 см, и в игре
 * между рукавом и рукой виден просвет (заход стенда f145, кадры `p-own-chest`, `p-own-side`).
 */
export const BARE_TOLERANCE = 0.02;

/* Размах рукава по классу кроя, когда самой модели нет (вещь без разбора): середина класса `garmentShape` — сантиметры, а не прицел. */
const CLASS_REACH = Object.freeze({ none: 0.2, short: 0.33, long: 0.55 });

/** Размах рукава вещи: по модели (`reach`), иначе по классу кроя; `null` — ни того, ни другого. */
export function sleeveReach(shape) {
  if (!shape || shape.placeholder) return null;
  if (Number.isFinite(shape.reach) && shape.reach > 0) return shape.reach;
  return CLASS_REACH[shape.sleeve] ?? null;
}

/**
 * Сколько руки (м по X) останется голой под вещью, поставленной на место вещи с торсом `target.hides`; `null` — по одной из сторон судить нечем.
 * `source` — крой того, что ставят (`garmentShape`: `reach`, `sleeve`), `target` — вещь-цель (`hides` из таблицы игры).
 */
export function bareArm(source, target) {
  const reach = sleeveReach(source);
  const hides = target?.hides;
  if (reach === null || !Number.isFinite(hides)) return null;
  return round(Math.max(0, hides - reach));
}

/** `"no"` — на руке останется голая дыра, `"yes"` — рука закрыта, `"unknown"` — у цели нет таблицы торса или нет кроя у вещи. */
export function torsoFit(source, target) {
  const bare = bareArm(source, target);
  if (bare === null) return "unknown";
  return bare > BARE_TOLERANCE ? "no" : "yes";
}

/*
 * Торс и руки целиком (12.12.2026, заход стенда `wear-any-slot`: вещь «Кости скелета» — только кости кисти, высота модели 0,04 м — на месте верха mpairraces №0 с торсом 4: туловище и руки
 * пропали совсем, в кадре остались голова, кисти и штаны). Мерка рукава (`torsoFit`) такую вещь не ловит: рукав «0,6 м» — это кисть у самого края, а не рукав от плеча.
 *
 * Что известно по таблице игры. Торс под верхом прячет `hiddenTrunk` — долю площади туловища мастер-сетки (`game-torsos.json`, перепись `build-game-torsos.mjs`): у 11 мужских и 5 женских торсов
 * она не меньше 0,9 и при этом они прячут руку (`hides` > 0). Такой торс закрывает тело целиком, потому что тело несёт сам верх. Заменёнка меняет файл верха, торс остаётся — и если у вещи
 * тела нет, на месте туловища пустота. Нижняя граница вещи, у которой тело есть: у 573 верхов игры на торсах с `hiddenTrunk` ≥ 0,9 высота модели (`top`, м) не ниже 0,559 (плечи и грудь);
 * `CHEST_TOP` взят с запасом. Вещь ниже груди — по данным не верх.
 *
 * Проверено в игре: торс 4 (мужской, `hiddenTrunk` 1, `hides` 0,48) и вещь без тела — пропадают торс и руки. Остальные торсы с этой отметкой — по сетке, в игре не смотрели. Вещи, что
 * дотягиваются до груди, но тела не несут (лямки, сумки), этой меркой не ловятся: про них известно только то, что рукав мерка не поймает.
 */
export const TRUNK_HIDDEN = 0.9;
export const CHEST_TOP = 0.5;

/** Торс места прячет туловище и руку: `target.trunk` — доля спрятанного туловища (`hiddenTrunk`), `target.hides` — вылет руки. */
export function trunkHidden(target) {
  return (
    Number.isFinite(target?.trunk) &&
    target.trunk >= TRUNK_HIDDEN &&
    Number.isFinite(target.hides) &&
    target.hides > 0
  );
}

/**
 * `true` — у вещи нет тела выше пояса (модель ниже груди), а торс под местом прячет туловище и руки: на месте тела пустота. Нет высоты у вещи или торса у места — `false`:
 * судить нечем, вещь проверяется по рукаву, как раньше.
 */
export function bodyCut(source, target) {
  if (!source || source.placeholder || !trunkHidden(target)) return false;
  return Number.isFinite(source.top) && source.top < CHEST_TOP;
}

/** Окно оценки: соседи по размаху рукава самой вещи-цели (±2 см) и сколько их нужно, чтобы оценке верить. */
export const ESTIMATE_WINDOW = 0.02;
export const ESTIMATE_MIN = 3;

/**
 * Оценка торса места, у которого магазинной меты нет совсем (вещь базовой игры): по крою самой вещи. Rockstar подбирает верху торс под его рукав, так что у вещей с таким же размахом
 * рукава (`reach`) торс в среднем такой же: берём медиану вылета торса у соседей по размаху (`pairs` — `[{ reach, hides }]` вещей, чей торс прочитан по мете). `null` — соседей мало.
 * Точность на прочитанных парах (каждая оценивается без себя) — в `tests/clothing-torso-fit.test.js`.
 */
export function estimateHides(pairs, reach) {
  if (!Array.isArray(pairs) || !Number.isFinite(reach)) return null;
  const near = pairs
    .filter((pair) => Math.abs(pair.reach - reach) <= ESTIMATE_WINDOW)
    .map((pair) => pair.hides)
    .sort((left, right) => left - right);
  if (near.length < ESTIMATE_MIN) return null;
  return round(near[near.length >> 1]);
}

/** Рукав словами по размаху: «без рукавов», «короткий», «длинный» (по границам `garmentShape`). */
export function reachClass(reach) {
  if (!Number.isFinite(reach)) return null;
  return reach < 0.28 ? "none" : reach < 0.48 ? "short" : "long";
}

/**
 * Почему нельзя — по-русски для строки списка (пусто, если можно): у цели торс закрывает руку дальше, чем доходит рукав вещи. Слова класса — как в `garment-shape.js`.
 */
export function torsoRefusal(source, target) {
  if (torsoFit(source, target) !== "no") return "";
  const words = {
    none: "без рукавов",
    short: "короткий рукав",
    long: "длинный рукав",
  };
  const mine = words[reachClass(sleeveReach(source))] || "";
  const theirs = words[reachClass(target.hides + 0.02)] || "";
  return `Игра ставит под эту вещь руки, закрытые рукавом (${theirs}), а у твоей — ${mine}: на руке пропадёт кусок, видно сквозь тело.`;
}
