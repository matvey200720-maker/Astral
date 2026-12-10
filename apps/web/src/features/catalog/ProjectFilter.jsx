import { Globe, Sparkle, SquaresFour } from "../../components/ui/icons.jsx";
import MenuButton from "../../components/ui/MenuButton.jsx";
import { tr } from "../../locales/ui.js";
import { ALL_PROJECTS, PROJECTS, useProject } from "./catalog-projects.js";
import { CARD_PROJECTS } from "./card-projects.js";
import { UNIQUE_FILTER } from "./unique-mods.js";

/*
 * Фильтр проекта над сеткой каталога (ТЗ 24.10.2026, п. 13; образцы — скрины 32–34): кнопка со знаком проекта (земной
 * шар — тот же, что у строки «Для какого проекта» на странице мода) между сердечком избранного и порядком. Ползунки с неё
 * ушли на кнопку «Компоненты» страницы мода (владелец, 24.10.2026 ночью: «тот значок можешь к компонентам перенести»). Нажатие раскрывает «Все · 5RP · Majestic» со знаками проектов, выбор сужает каталог до модов,
 * что подходят проекту. Выбор — тот же, что у всего приложения (`catalog-projects.js`: сборки, мастерская и библиотека
 * читают его оттуда же), поэтому он переживает перезапуск; «Все» — отсутствие выбора.
 *
 * Проектов два (как и знаки на карточке): «Россия Онлайн» запускает клиент Majestic и отдельным пунктом здесь не стоит.
 * Если у человека выбран он (старый выбор приложения), кнопка всё равно помечена: каталог сужен, а «Все» снимет сужение.
 *
 * «Уникальные» (`unique-mods.js`) — пункт только там, где у человека есть свои личные моды: `unique = { on, set }`. Он не
 * проект и в выбор приложения не пишется; выбор любого проекта или «Все» его снимает.
 */
const SHORT_LABELS = Object.freeze({ gta5rp: "5RP", majestic: "Majestic" });

export default function ProjectFilter({ words, unique = null }) {
  const [project, setProject] = useProject();
  const options = [
    { value: ALL_PROJECTS, label: words.allProjects, icon: <SquaresFour className="catalog-project-all" weight="fill" /> },
    ...CARD_PROJECTS.map((id) => {
      const item = PROJECTS.find((entry) => entry.id === id);
      return {
        value: id,
        label: SHORT_LABELS[id],
        icon: <img className={`catalog-project-badge is-${item.fit}`} src={item.logo} alt="" draggable="false" />,
      };
    }),
    ...(unique
      ? [{ value: UNIQUE_FILTER, label: tr("Уникальные"), icon: <Sparkle className="catalog-project-all" weight="fill" /> }]
      : []),
  ];
  const value = unique?.on ? UNIQUE_FILTER : project;
  const filtered = value !== ALL_PROJECTS;
  const picked = value === UNIQUE_FILTER ? tr("Уникальные") : SHORT_LABELS[project] || project;
  const choose = (next) => {
    if (next === UNIQUE_FILTER) return unique?.set(true);
    unique?.set(false);
    return setProject(next);
  };
  return (
    <MenuButton
      className={`catalog-project-filter${filtered ? " is-filtered" : ""}`}
      menuClassName="catalog-project-menu"
      variant="secondary"
      size="sm"
      icon={<Globe />}
      trailing={null}
      ariaLabel={words.projectLabel}
      title={filtered ? `${words.projectLabel}: ${picked}` : words.projectLabel}
      align="end"
      options={options}
      value={value}
      onSelect={choose}
    />
  );
}
