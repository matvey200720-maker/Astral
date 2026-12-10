// Знак и слово «Astral» одним блоком. Чистая функция свойств: без хуков,
// без подключаемых модулей и без чтения объектов окружения.

const DEFAULT_MARK_SRC = "/brand/astral-mark.png";

// Собственные свойства блока и их значения по умолчанию.
// Значение подставляется только вместо undefined: null остаётся null.
const OWN_PROPS = [
  ["as", "div"],
  ["className", ""],
  ["markClassName", ""],
  ["markSrc", DEFAULT_MARK_SRC],
  ["markImageClassName", ""],
  ["wordmark", "Astral"],
  ["wordmarkAs", "span"],
  ["wordmarkClassName", ""],
];

// Делит свойства на собственные (с умолчаниями) и «прочие» для корня.
// Дети вызывающего в прочие не попадают: место детей занимают знак и слово.
function splitProps(props) {
  const own = {};
  for (const [name, fallback] of OWN_PROPS) {
    const value = props[name];
    own[name] = value === undefined ? fallback : value;
  }
  const rest = { ...props };
  for (const [name] of OWN_PROPS) delete rest[name];
  delete rest.children;
  return { own, rest };
}

// Класс картинки и слова: пустое значение — атрибута нет.
const classOrNothing = (value) => value || undefined;

export default function Brand(props) {
  const { own, rest } = splitProps(props);
  const Root = own.as;
  const Word = own.wordmarkAs;

  return (
    <Root className={own.className} {...rest}>
      <span className={own.markClassName}>
        <img
          className={classOrNothing(own.markImageClassName)}
          src={own.markSrc}
          alt=""
          aria-hidden="true"
        />
      </span>
      <Word className={classOrNothing(own.wordmarkClassName)} data-audit-ignore="caps">
        {own.wordmark}
      </Word>
    </Root>
  );
}
