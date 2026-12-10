/*
 * «Витрина недели» в окне: единственная точка входа страницы (`features/<имя>/index.js`). Страница едет отдельным куском
 * (`desktop-lazy-pages.js`) вместе с листом `weekly.css`; кнопка рейки (`WeeklyRailButton.jsx`) и тег на странице мода
 * берут состояние из `weekly-store.js` напрямую и в этот кусок не входят.
 */
export { default as WeeklyPage } from "./WeeklyPage.jsx";
