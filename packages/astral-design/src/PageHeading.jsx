// Заголовок страницы: название, необязательное описание, дети вызывающего
// и блок действий справа. Чистая функция свойств: без хуков, без подключаемых
// модулей; чужие свойства до корня не доходят.

const ROOT_CLASS = "ui-page-heading";

// Класс корня: общий класс и класс вызывающего как есть (null, false, 0
// печатаются словами), пробелы по краям всей строки срезаются.
function rootClass(extra) {
  return `${ROOT_CLASS} ${extra === undefined ? "" : extra}`.trim();
}

// Узел строится только для истинного значения; ложное возвращается как есть
// (поэтому число 0 остаётся голым текстом, а пустой массив даёт пустой узел).
function whenTruthy(value, build) {
  return value ? build(value) : value;
}

const descriptionNode = (text) => <p>{text}</p>;
const actionsNode = (content) => <div className="ui-page-heading-actions">{content}</div>;

export default function PageHeading({ title, description, titleId, actions, className, children }) {
  return (
    <header className={rootClass(className)}>
      <div className="ui-page-heading-copy">
        <h1 id={titleId || undefined}>{title}</h1>
        {whenTruthy(description, descriptionNode)}
        {children}
      </div>
      {whenTruthy(actions, actionsNode)}
    </header>
  );
}
