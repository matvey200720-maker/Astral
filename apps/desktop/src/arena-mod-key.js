/*
 * Ключ каталога для правки листов мода арены (вердикт безопасности 03.12.2026, условие «в»).
 *
 * `setArenaModCatalogKey` вызывается ТОЛЬКО здесь, ТОЛЬКО главным процессом и ТОЛЬКО из того же источника, что и у файлов части (`catalog-part-files.js` получает ключ от
 * `catalogPublicKey` из `catalog-key.js`; `main.js` отдаёт его как `arenaModCatalogKey`). Окно этого вызова не достаёт, файл настроек его не читает; пока ключ не задан, подпись
 * манифеста мода не подтверждается и любая правка отвергается (`ARENA_MOD_SIGNATURE`). Страж `tests/arena-mod-wire.test.js` следит, чтобы других вызовов в коде не было.
 *
 * Ключ ставится при ПЕРВОМ обращении (источник манифеста мода, `arena-mod-overlay.js: resolve`), и все ждут один и тот же промис: на старте ничего не грузится, план не опережает ключ.
 * Сбой чтения ключа не запоминается: следующее обращение пробует заново.
 */

import { loadArenaModTrust } from "@modovik/install-engine";

let armed = null;

/** `catalogPublicKey` — функция из `catalog-key.js` (читает файл ключа каталога). Повторные вызовы ждут первый. */
export function armArenaModKey(catalogPublicKey) {
  if (!armed) {
    const attempt = (async () => {
      const key = await catalogPublicKey();
      const { setArenaModCatalogKey } = await loadArenaModTrust();
      setArenaModCatalogKey(key);
    })();
    armed = attempt;
    attempt.catch(() => {
      if (armed === attempt) armed = null;
    });
  }
  return armed;
}

/** Для проверок: забыть, что ключ уже ставился. */
export function forgetArenaModKey() {
  armed = null;
}
