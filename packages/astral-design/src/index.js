/*
 * Общие элементы Astral.
 *
 * Здесь лежит то, что безопасно делить через границу двух проектов. Пакет
 * подключён псевдонимом на исходники и лежит вне node_modules, поэтому React
 * для него разрешается вторым экземпляром — компоненты с хуками в таком
 * экземпляре падают. Кнопка хуков не использует, поэтому делится; остальные
 * элементы живут у продуктов, но собраны из одного исходника и одного листа
 * стилей (ui.css), поэтому выглядят и ведут себя одинаково.
 */

export { default as Button } from "./Button.jsx";
export { default as Brand } from "./Brand.jsx";
export { default as ModStreamWall } from "./ModStreamWall.jsx";
export { default as PageHeading } from "./PageHeading.jsx";
