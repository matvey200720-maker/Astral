/*
 * «Оптимизация Astral» живёт только в составе редукса (слово владельца 14.12.2026: «нашу оптимизацию как карточку можно не вставлять, пусть она будет просто в компонентах редукса»):
 * своей карточки нет ни на полках, ни в поиске, ни слайдом на странице редукса. Это только показ: пакеты остаются в каталоге и в составе сборки (`includedModIds`),
 * ставятся вместе с редуксом, видны в «Составе редукса», а стоящие в игре — и в Библиотеке, чтобы их можно было снять.
 * Модуль без зависимостей: его читают разбор каталога и Главная.
 */
const PREFIX = "astral-optimization-";

/* Слоты установки у наших пакетов свои: с общим `optimization-world` движок снимал бы авторскую оптимизацию целиком («новое заменяет старое» по слоту). В «Составе» они в одной строке с ней. */
const SLOTS = ["optimization-astral-world", "optimization-astral-grass"];
export const astralHomeSlot = (slot) => (SLOTS.includes(slot) ? "optimization-world" : slot);

export const isAstralOptimization = (mod) => Boolean(mod) && [mod.slug, mod.id].some((name) => String(name ?? "").startsWith(PREFIX));
