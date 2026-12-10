/*
 * Имя журнала корзины библиотеки (`library-removal.js`). Вынесено в свой файл, чтобы его мог читать старт главного процесса (`cache-housekeeping.js`,
 * `library-removal-ipc.js`), не загружая саму корзину (~77 КБ исходников): она нужна только при снятии работы и при доведении оборванного снятия
 * (09.12.2026, потолок исходников старта `tests/main-startup-imports.test.js`).
 */
export const LIBRARY_REMOVAL_JOURNAL = "library-removal-journal.json";
