/*
 * Экран страницы «Оптимизации» каталога: пункт меню (`optimization-places.js`) → своя страница. Как «Выборочные», экран рисует всю
 * главную колонку сам: заголовок, поиск и сетка выдачи каталога здесь не нужны. Куски страниц едут по нужде — открыл «Удаление
 * объектов», и тяжёлые кадры «Дальности» и «ЧБ-мира» не грузятся.
 */
import { Suspense, lazy } from "react";
import { optimizationPageOf } from "./optimization-places.js";

const ObjectsPage = lazy(() => import("./ObjectsPage.jsx"));
const ToolPage = lazy(() => import("./ToolPage.jsx"));

export default function OptimizationScreen({
  place,
  onNotice = null,
  isAdmin = false,
}) {
  const page = optimizationPageOf(place);
  return (
    <Suspense fallback={null}>
      {page === "objects" ? (
        <ObjectsPage onNotice={onNotice} />
      ) : page ? (
        <ToolPage
          key={page}
          page={page}
          onNotice={onNotice}
          isAdmin={isAdmin}
        />
      ) : null}
    </Suspense>
  );
}
