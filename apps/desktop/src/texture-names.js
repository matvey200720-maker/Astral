/*
 * Имена текстур в чужих модах (12.12.2026, жалоба игрока: «Непонятное имя текстуры: «1;M94_BaseColor1;M94_Base_color»»).
 *
 * Игра ищет текстуру по хэшу имени, а не по файлу: в словаре `.ytd` и во встроенных текстурах `.ydr` имя — любая
 * строка байтов до нуля, и автор мода вправе назвать так, как ему захотелось (`;`, `:`, скобки, пробелы, точки).
 * Поэтому правило здесь одно на все покраски, и оно только отсекает то, что не имя: пустую строку, управляющие
 * знаки и длину больше той, которую вообще читают наши читалки (256 байт — `readCString` в `packages/ypt`
 * и `Resource::cstring` в движке; у самого формата предела нет).
 *
 * Имя — данные, а не путь. Оно нигде не должно попадать в файл или в командную строку как есть: список правок
 * уходит помощнику файлом JSON, а файлы на диске получают имя от `bakedFileName` (хэш) и `stockFileName`
 * (то же, что даёт движок листам при `extract-textures`).
 */
import { createHash } from "node:crypto";

export const TEXTURE_NAME_MAX = 256;

/* Управляющие знаки C0 и DEL, разделители строк и абзацев. Знаки C1 (U+0080…U+009F) пропускаются намеренно:
   читалка в окне и в главном процессе берёт каждый байт за один знак (Latin-1), и имя по-русски в UTF-8
   (`П` = D0 9F) приходит с ними — отказать им значит снова не принять мод с русскими именами текстур. */
// eslint-disable-next-line no-control-regex -- управляющие знаки здесь и ищутся
const NOT_A_NAME = /[\u0000-\u001f\u007f\u2028\u2029]/;

/** Годится ли строка в имена текстур: не пустая, не длиннее предела читалок, без управляющих знаков. */
export function isTextureName(name) {
  return (
    typeof name === "string" &&
    name.length > 0 &&
    name.length <= TEXTURE_NAME_MAX &&
    !NOT_A_NAME.test(name)
  );
}

// eslint-disable-next-line no-control-regex -- управляющие знаки здесь и заменяются
const CONTROL_SIGNS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;

/** То же имя для сообщения человеку: управляющие знаки видны знаком замены, а не ломают строку журнала. */
export function printableTextureName(name, limit = 96) {
  return String(name ?? "")
    .slice(0, limit)
    .replace(CONTROL_SIGNS, "\ufffd");
}

/**
 * Имя файла для запечённой текстуры в рабочей папке: хэш имени без учёта регистра. Прежнее `<имя>.dds` ломалось на
 * `:`, `*`, `?`, `"`, `<`, `>`, `|`, на `/` и `\` уводило в чужую папку, а `..` выходило из рабочей.
 */
export function bakedFileName(name) {
  return createHash("sha256")
    .update(String(name).toLowerCase())
    .digest("hex")
    .slice(0, 40);
}

/* Правило движка для листов словаря (`file_name_of` в `commands/models.rs`, `extract-textures`): управляющие знаки и
   `" < > | : * ? \ /` — в `_`, пробелы по краям срезаются, пусто — `texture`, имя устройства Windows получает `_`. */
// eslint-disable-next-line no-control-regex -- управляющие знаки здесь и заменяются
const UNSAFE_FILE_CHARS = /[\u0000-\u001f\u007f-\u009f"<>|:*?\\/]/g;
const EDGE_SPACE =
  /^[ \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+|[ \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+$/g;
const DEVICE_NAME = /^(?:CON|PRN|AUX|NUL|(?:COM|LPT)[1-9])$/;

/**
 * Как движок назвал PNG листа этого имени (`<имя>.png` в папке `extract-textures`): по нему стоковая картинка
 * находится и тогда, когда в имени есть знаки, невозможные в имени файла.
 */
export function stockFileName(name) {
  const replaced = String(name)
    .replace(UNSAFE_FILE_CHARS, "_")
    .replace(EDGE_SPACE, "");
  const kept = replaced || "texture";
  const dot = kept.indexOf(".");
  const head = dot === -1 ? kept : kept.slice(0, dot);
  const rest = dot === -1 ? "" : kept.slice(dot);
  const device = DEVICE_NAME.test(
    head
      .replace(
        /[ \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+$/,
        "",
      )
      .toUpperCase(),
  );
  return device ? `${head}_${rest}` : kept;
}
