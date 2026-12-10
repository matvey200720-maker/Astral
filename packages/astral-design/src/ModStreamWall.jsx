// Стена обложек: шесть лент с карточками модов для входа на сайте и первого запуска окна.
// Каждая лента показывает набор дважды, копия спрятана от читалки экрана; бесшовный
// ход обеспечивают стили. Стена пассивная: состояния нет, обработчиков своих нет.

const RAIL_COUNT = 6;

// Подпись стены по коду языка (сайт шлёт короткие коды, окно — длинные).
const WALL_LABELS = {
  en: "Astral mods",
  ENG: "Astral mods",
  de: "Astral-Mods",
  DE: "Astral-Mods",
  pl: "Mody Astral",
  PL: "Mody Astral",
  ru: "Моды Astral",
  RUS: "Моды Astral",
  uk: "Моди Astral",
  UA: "Моди Astral",
};

const MODS_PER_RAIL = 6;

// Значения метрики, при которых строка под названием не рисуется (0 и "" рисуются).
const NO_METRIC = [null, undefined, false];

const RAIL_OFFSETS = [0, 3, 1, 4, 2, 5];
const EAGER_CARDS = 3;
const FULL_WALL = RAIL_COUNT * MODS_PER_RAIL;

// Автор в карточке набран капсом по стилю, проверка капса его пропускает.
const AUDIT_SKIP = { "data-audit-ignore": "caps" };

// Читалка зачитывает поля карточки в этом порядке; пустые пропускаются.
const SPOKEN_FIELDS = ["name", "author", "size"];

// Кто выдаёт запись для места pos на ленте lane: полный набор идёт подряд без
// повторов, короткий ходит по кругу со сдвигом ленты.
function pickerFor(total) {
  if (total >= FULL_WALL) return (lane, pos) => lane * MODS_PER_RAIL + pos;
  return (lane, pos) => (pos + RAIL_OFFSETS[lane]) % total;
}

// Записи одной ленты с ключами. Ключ читает поля записи, поэтому битая запись падает сразу.
function dealLane(mods, lane, pickAt) {
  const slots = [];
  for (let pos = 0; pos < MODS_PER_RAIL; pos += 1) {
    const mod = mods[pickAt(lane, pos)];
    const title = mod.id || mod.name || mod.cover;
    slots.push({ mod, pos, key: `${title}-${pos}` });
  }
  return slots;
}

// Что нужно карточке от метрики: сама метрика, показывать ли её и подпись для читалки.
function readCard(mod, renderMetric) {
  const metric = renderMetric ? renderMetric(mod) : mod.size;
  return {
    metric,
    visible: !NO_METRIC.includes(metric),
    spoken: SPOKEN_FIELDS.map((field) => mod[field])
      .filter(Boolean)
      .join(", "),
  };
}

function ModCard({ mod, loading, ...shared }) {
  const { Icon, renderMetric, onImageError } = shared;
  const { metric, visible, spoken } = readCard(mod, renderMetric);
  const picture = { src: mod.cover, alt: "", loading, decoding: "async", draggable: "false", onError: onImageError };
  // Значок идёт перед метрикой только когда метрику не считают снаружи.
  const badge = renderMetric || !Icon ? null : <Icon aria-hidden="true" />;

  return (
    <article className="mod-stream-card" aria-label={spoken}>
      <img {...picture} />
      <div>
        <small {...AUDIT_SKIP}>{mod.author}</small>
        <strong>{mod.name}</strong>
        {visible && (
          <em>
            {badge}
            {metric}
          </em>
        )}
      </div>
    </article>
  );
}

// Лента: дорожка с двумя одинаковыми наборами карточек, первые карточки первого набора грузятся сразу.
function Rail({ number, slots, shared }) {
  const sets = [false, true].map((duplicate) => (
    <div className="mod-stream-set" key={duplicate ? "duplicate" : "original"} aria-hidden={duplicate || undefined}>
      {slots.map(({ mod, pos, key }) => {
        const eager = !duplicate && pos < EAGER_CARDS;
        return <ModCard key={key} mod={mod} loading={eager ? "eager" : "lazy"} {...shared} />;
      })}
    </div>
  ));

  return (
    <div className="mod-stream-rail" data-rail={String(number)}>
      <div className="mod-stream-track">{sets}</div>
    </div>
  );
}

export default function ModStreamWall(props) {
  // Подставляем умолчание только вместо undefined: null остаётся как есть.
  const take = (name, fallback) => (props[name] === undefined ? fallback : props[name]);
  const mods = take("mods", []);
  const language = take("language", "ru");
  const Icon = take("Icon", null);
  const renderMetric = take("renderMetric", null);
  const className = take("className", "");
  const { ariaLabel, onImageError } = props;
  const total = mods.length;

  // Незнакомый язык получает английскую подпись; имена вроде "constructor" языком не считаются.
  const label = ariaLabel || WALL_LABELS[Object.hasOwn(WALL_LABELS, language) ? language : "en"];
  const tools = { Icon, renderMetric, onImageError };
  const pickAt = pickerFor(total);

  const lanes = Array.from({ length: RAIL_COUNT }, (_, lane) => {
    const slots = total === 0 ? [] : dealLane(mods, lane, pickAt);
    return <Rail key={lane} number={lane + 1} slots={slots} shared={tools} />;
  });

  return (
    <section className={className ? `mod-stream-wall ${className}` : "mod-stream-wall"} aria-label={label}>
      {lanes}
    </section>
  );
}
