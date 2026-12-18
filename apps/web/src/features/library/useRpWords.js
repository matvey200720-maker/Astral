import { useEffect, useMemo, useState } from "react";
import { isRageCrashUnit, rageCrashWords } from "./rage-crash-words.js";

/*
 * Слова про GTA 5 RP в «Библиотеке» (21.11.2026): запись установки хранит коды (`unit.rp`, `install-queue/tasks/rp-words.js`), слова собираются на языке окна. Модуль слов берётся по `import()`:
 * ни он, ни словарь частичного случая в главный кусок не попадают, а у работы без структуры (режим выключен — `unit.rp` нет) хук ничего не загружает.
 *
 * «Деревья» и «Растительность» на папке клиента RAGE MP (17.12.2026): игра с ними вылетает при загрузке. Для таких работ хук спрашивает приложение, какие из папок установки — папка RAGE MP
 * (`getRageMpStatus({ roots })`, `rageFolders`), и вместо «На GTA 5 RP видно: …» ставит слово об этом и о «Убрать из игры» (`rage-crash-words.js`).
 */

const NONE = new Set();

/** Ключ юнита в карте слов. */
export const rpWordsKey = (unit) => String(unit?.key || unit?.modId || unit?.slots?.join(",") || "");

/**
 * `{ [ключ юнита]: слова }` для юнитов со структурой `rp`; перестраивается при смене юнитов и языка.
 * @param {Array<object>} units юниты установок (`readWorkshopInstallUnits`)
 * @param {string} language язык окна — слова зависят от него
 */
export function useRpWords(units, language = "ru") {
  const [words, setWords] = useState({});
  const withRp = (units || []).filter((unit) => unit?.rp);
  const signature = withRp.map((unit) => `${rpWordsKey(unit)}=${JSON.stringify(unit.rp)}`).join("|");
  useEffect(() => {
    if (!withRp.length) {
      setWords((previous) => (Object.keys(previous).length ? {} : previous));
      return undefined;
    }
    let alive = true;
    void import("../workshop/install-queue/tasks/rp-words.js").then(async ({ rpWordsOf }) => {
      const next = {};
      for (const unit of withRp) next[rpWordsKey(unit)] = await rpWordsOf(unit.rp);
      if (alive) setWords(next);
    });
    return () => {
      alive = false;
    };
    // `signature` и язык описывают то, от чего зависят слова
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, language]);

  /* Какие из работ стоят на папке клиента RAGE MP: спрашивается только про деревья и растительность, у которых записана папка установки. */
  const [crashKeys, setCrashKeys] = useState(NONE);
  const candidates = (units || []).filter((unit) => isRageCrashUnit(unit) && unit.gameRoot);
  const crashSignature = candidates.map((unit) => `${rpWordsKey(unit)}@${unit.gameRoot}`).join("|");
  useEffect(() => {
    if (!candidates.length) {
      setCrashKeys((previous) => (previous.size ? NONE : previous));
      return undefined;
    }
    let alive = true;
    void import("../../api.js")
      .then(async ({ desktopHost }) => {
        const host = desktopHost();
        if (typeof host?.getRageMpStatus !== "function") return;
        const reply = await host.getRageMpStatus({ roots: [...new Set(candidates.map((unit) => unit.gameRoot))] });
        const flagged = new Set(Array.isArray(reply?.rageFolders) ? reply.rageFolders : []);
        if (alive) setCrashKeys(new Set(candidates.filter((unit) => flagged.has(unit.gameRoot)).map(rpWordsKey)));
      })
      .catch(() => {
        /* Нет моста или приложение не ответило — предупреждения нет, строка прежняя. */
      });
    return () => {
      alive = false;
    };
    // `crashSignature` описывает то, от чего зависит вопрос
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crashSignature]);

  return useMemo(() => {
    if (!crashKeys.size) return words;
    const crash = rageCrashWords();
    return { ...words, ...Object.fromEntries([...crashKeys].map((key) => [key, crash])) };
    // слова зависят от языка окна
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, crashKeys, language]);
}
