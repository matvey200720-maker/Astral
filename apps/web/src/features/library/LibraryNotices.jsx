import LibraryWaiting from "./LibraryWaiting.jsx";
import LibraryLeftovers from "./LibraryLeftovers.jsx";

/*
 * Строки над списком библиотеки, которые приходят не из установленного: «Ждёт новой версии» и
 * «В игре остались изменения, которых нет в библиотеке» (20.12.2026). Обе молчат, пока им нечего
 * сказать. Вместе — чтобы окно каталога не росло на каждую новую строку.
 */
export default function LibraryNotices({
  gameTargetId,
  refreshKey,
  ...waiting
}) {
  return (
    <>
      <LibraryWaiting {...waiting} />
      <LibraryLeftovers gameTargetId={gameTargetId} refreshKey={refreshKey} />
    </>
  );
}
