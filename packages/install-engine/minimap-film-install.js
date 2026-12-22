import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { resolveInside } from "./manifest.js";

/*
 * Фильм мини-карты из пакета каталога — с недостающими значками (21.12.2026, тикет «Majestic: пропали значки на карте паузы»).
 *
 * Редукс кладёт свой `minimap.gfx` целиком, а в таблице значков этого фильма меньше записей, чем у фильма игры сегодня: значки с
 * номерами за концом таблицы на карте не рисуются. Приложение умеет дописать их из штатного фильма игрока (`minimap-old-blips.js`
 * приложения); здесь — только проводка: найти в разобранном пакете фильм и словарь рядом, отдать их маршруту приложения и подставить
 * в пакет новый файл.
 *
 * Зовётся из `installPackageBatch` ПОСЛЕ проверки подписи и формы манифеста (`checkPackage`) и после оружия, одежды, наложений и
 * переполнения, как они: подпись смотрит на манифест как он есть, а меняется только разобранный `parsed` (путь, сумма и размер файла).
 * Новый файл кладётся в папку пакета (`astral-minimap-blips/`), исходный не трогается: пакет в каталоге остаётся тем, что подписано.
 * Маршрут не дал нового файла (значков хватает, пересаживать нечего, штатной основы нет) — пакет идёт как есть: отказ или слово
 * человеку — дело маршрута (`route.graft` сам говорит, что случилось), здесь молчаливых путей нет.
 */

const FILM_ENTRY = /(^|\/)scaleform_minimap\.rpf\/minimap\.gfx$/i;
const DICTIONARY_ENTRY = /(^|\/)scaleform_minimap\.rpf\/minimap\.ytd$/i;
export const GRAFT_FOLDER = "astral-minimap-blips";

const entryOf = (file) => String(file?.entry || "").replaceAll("\\", "/");

/** Файл фильма в разобранном пакете (запись, не удаление) или `null`. */
export function minimapFilmFile(files) {
  return (
    files.find(
      (file) => file.action !== "delete" && FILM_ENTRY.test(entryOf(file)),
    ) || null
  );
}

/**
 * `checked` — пакеты после `checkPackage`; `route` — `{ graft({ packageId, film, ytd }), note?(строка) }` приложения (`null` — выключено);
 * `fullyTranslated` — пакеты, ушедшие в контейнеры целиком (их не трогаем). Ответ маршрута: `{ film: Buffer | null, ytd?: Buffer }` (`ytd` — словарь пакета с текстурой атласа, когда фильм на неё ссылается).
 * Ответ — тот же список пакетов; изменённый пакет — новый объект (`parsed.files` с другим путём, суммой и размером фильма).
 */
export async function translateCheckedMinimapFilm({
  checked,
  route = null,
  fullyTranslated = null,
}) {
  if (!route) return checked;
  const out = [];
  for (const item of checked) {
    const { parsed, sourceRoot } = item;
    const filmFile =
      parsed?.adapter === "rpf-entry" && !fullyTranslated?.has(item)
        ? minimapFilmFile(parsed.files)
        : null;
    if (!filmFile) {
      out.push(item);
      continue;
    }
    let film;
    let ytd = null;
    const ytdFile = parsed.files.find(
      (file) =>
        file.action !== "delete" && DICTIONARY_ENTRY.test(entryOf(file)),
    );
    try {
      film = await fs.readFile(resolveInside(sourceRoot, filmFile.source));
      if (ytdFile)
        ytd = await fs.readFile(resolveInside(sourceRoot, ytdFile.source));
    } catch {
      /* Файл не читается — на этом ошибка не заканчивается: укладка пакета назовёт его сама (`preparePackageFiles`). */
      out.push(item);
      continue;
    }
    let answer;
    try {
      answer = await route.graft({ packageId: parsed.id, film, ytd });
    } catch (error) {
      route.note?.(
        `Мини-карта ${parsed.id}: значки не дописаны (${error?.message || error}); пакет ставится как есть.`,
      );
      out.push(item);
      continue;
    }
    if (!Buffer.isBuffer(answer?.film) || !answer.film.length) {
      out.push(item);
      continue;
    }
    /* Словарь с атласом (`answer.ytd`) идёт вместе с фильмом: фильм ссылается на его текстуру, одно без другого — битая картинка. */
    const withDictionary =
      Buffer.isBuffer(answer.ytd) && answer.ytd.length && ytdFile;
    const written = (buffer, extension) => {
      const sum = createHash("sha256").update(buffer).digest("hex");
      return {
        sha256: sum,
        source: `${GRAFT_FOLDER}/minimap-${sum.slice(0, 16)}.${extension}`,
      };
    };
    const filmOut = written(answer.film, "gfx");
    const ytdOut = withDictionary ? written(answer.ytd, "ytd") : null;
    try {
      for (const [out, buffer] of [
        [filmOut, answer.film],
        ...(ytdOut ? [[ytdOut, answer.ytd]] : []),
      ]) {
        const target = resolveInside(sourceRoot, out.source);
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, buffer);
      }
    } catch (error) {
      route.note?.(
        `Мини-карта ${parsed.id}: новый фильм не записан в папку пакета (${error?.message || error}); пакет ставится как есть.`,
      );
      out.push(item);
      continue;
    }
    const files = parsed.files.map((file) => {
      if (file === filmFile)
        return {
          ...file,
          source: filmOut.source,
          sha256: filmOut.sha256,
          size: answer.film.length,
        };
      if (ytdOut && file === ytdFile)
        return {
          ...file,
          source: ytdOut.source,
          sha256: ytdOut.sha256,
          size: answer.ytd.length,
        };
      return file;
    });
    out.push({ ...item, parsed: { ...parsed, files } });
  }
  return out;
}
