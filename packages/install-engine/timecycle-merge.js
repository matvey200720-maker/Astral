import { SaxesParser } from "saxes";

const MAX_XML_BYTES = 4 * 1024 * 1024;
const MAX_MODIFIERS = 5000;
const MAX_FIELDS_PER_MODIFIER = 512;
const MAX_TEXT_BYTES = 16 * 1024;
const PARSE_CHUNK = 16 * 1024;

function escapeText(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeAttribute(value) {
  return escapeText(value).replaceAll('"', "&quot;");
}

function normalizedAttributes(attributes) {
  return Object.fromEntries(
    Object.entries(attributes || {})
      .map(([name, value]) => [name, String(value)])
      .sort(([left], [right]) => left.localeCompare(right)),
  );
}

/*
 * Комментарии на разбор не влияют и в собранный XML не попадают (`serializeTimecycleModifierXml` пишет файл заново из
 * модификаторов). А в настоящих редуксах они «кривые»: `<!-- CREATOR: автор <!--` без закрытия, `--` внутри — игра такой файл
 * читает, строгий разбор отказывал `malformed comment`, и два таймцикла в одной пачке или в одном файле не склеивались
 * (21.11.2026, стенд сценариев установки: карточка `vendetta-v1-redux-timecycle`, `006-timecycle_mods_4.xml`). Убираем до разбора.
 */
/*
 * Файл приходит от автора (до 4 МиБ), разбор идёт в главном процессе: ни один поиск здесь не должен расти быстрее длины текста. Прежнее
 * `/<!--[\s\S]*?-->/g` на множестве `<!--` без `-->` читало хвост заново от каждого; теперь, когда закрытия дальше нет, поиск прекращается
 * (следующий `<!--` тоже не закроется). Результат тот же, что у регулярки, байт в байт.
 */
export function stripXmlComments(xml) {
  let text = "";
  let from = 0;
  for (;;) {
    const open = xml.indexOf("<!--", from);
    if (open < 0) break;
    const close = xml.indexOf("-->", open + 4);
    if (close < 0) break;
    text += xml.slice(from, open);
    from = close + 3;
  }
  return from === 0 ? xml : text + xml.slice(from);
}

/*
 * Заголовок `<?xml …?>` разбору не нужен и в собранный файл не идёт (`serializeTimecycleModifierXml` пишет свой), а игра его не читает: у чужих
 * таймциклов перед ним бывает комментарий автора — после снятия комментария заголовок уже не первый, и saxes отвергал файл «XML declaration must be at
 * the start»; у чужих модов бывает `version="2.0"` — «version number must match». Разбору заголовок достаётся пробелами (переводы строк на месте).
 * Та же семья, что у неба и погоды мастерской (`packages/timecycle/xml-declaration.js`, 793798e80), — там свой разбор.
 */
const DECLARATION = /^(\uFEFF?\s*)(<\?xml\b[\s\S]*?\?>)/;
const withoutDeclaration = (xml) =>
  xml.replace(
    DECLARATION,
    (_all, lead, declaration) =>
      `${lead}${declaration.replace(/[^\r\n]/g, " ")}`,
  );

/* Закрывающий тег не к своему элементу (`saxes`): `unexpected close tag`, `unmatched closing tag: …`. */
const STRAY_CLOSE = /unexpected close tag|unmatched closing tag/i;
/* CDATA, инструкция или тег (`/` перед именем — закрывающий, `/` перед `>` — самозакрытый); то же правило, что у приёмки редуксов
   (`rpf-inspector/timecycle-repair.js`). Комментарии к этому времени уже сняты. */
/*
 * Прежнее выражение `<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<(\/?)([A-Za-z_][\w.:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>` на чужом тексте
 * считало за квадратичное время (много `<![CDATA[` без `]]>`, `<?` без `?>`, `<a ` без `>`, незакрытые кавычки). Теперь проход ручной, места те
 * же: у тега после имени разбор однозначен (кавычка берёт всё до парной, `/>` или `>` вне кавычек заканчивает). «Закрытия дальше нет» для CDATA,
 * инструкции и кавычек запоминается; остальные неудачные попытки считаются знаками, и когда их сумма превысила потолок, починка прекращается.
 */
const WORK_PER_CHAR = 4;
const WORK_RESERVE = 65536;

const isNameStart = (code) =>
  (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95;
const isNameChar = (code) =>
  isNameStart(code) || (code >= 48 && code <= 57) || code === 46 || code === 58 || code === 45;

/** Поиск «не раньше at» с памятью: при растущем at каждый участок текста читается один раз. */
function rememberedIndexOf(xml, needle) {
  let from = -1;
  let found = -1;
  return (at) => {
    if (from >= 0 && at >= from && (found === -1 || found >= at)) return found;
    found = xml.indexOf(needle, at);
    from = at;
    return found;
  };
}

/** Разметка по порядку: {index, whole, closing, name, selfClosing}; у CDATA и инструкции имени нет. `work.exhausted` — потолок работы выбран. */
function* markupMatches(xml, work) {
  const findCdataEnd = rememberedIndexOf(xml, "]]>");
  const findInstructionEnd = rememberedIndexOf(xml, "?>");
  const findQuote = { '"': rememberedIndexOf(xml, '"'), "'": rememberedIndexOf(xml, "'") };
  let left = WORK_PER_CHAR * xml.length + WORK_RESERVE;
  for (let from = 0; ; ) {
    const tagAt = xml.indexOf("<", from);
    if (tagAt < 0) return;
    from = tagAt + 1;
    if (xml.startsWith("<![CDATA[", tagAt)) {
      const end = findCdataEnd(tagAt + 9);
      if (end < 0) continue;
      from = end + 3;
      yield { index: tagAt, whole: xml.slice(tagAt, from), closing: undefined, name: undefined, selfClosing: undefined };
      continue;
    }
    if (xml[tagAt + 1] === "?") {
      const end = findInstructionEnd(tagAt + 2);
      if (end < 0) continue;
      from = end + 2;
      yield { index: tagAt, whole: xml.slice(tagAt, from), closing: undefined, name: undefined, selfClosing: undefined };
      continue;
    }
    let at = tagAt + 1;
    const closing = xml[at] === "/" ? "/" : "";
    at += closing.length;
    if (!isNameStart(xml.charCodeAt(at))) continue;
    const nameAt = at;
    at += 1;
    while (isNameChar(xml.charCodeAt(at))) at += 1;
    const name = xml.slice(nameAt, at);
    let selfClosing = null;
    for (;;) {
      const char = xml[at];
      if (char === ">") {
        selfClosing = "";
        at += 1;
        break;
      }
      if (char === "/" && xml[at + 1] === ">") {
        selfClosing = "/";
        at += 2;
        break;
      }
      if (char === undefined) break;
      if (char === '"' || char === "'") {
        const quoteEnd = findQuote[char](at + 1);
        if (quoteEnd < 0) break;
        at = quoteEnd + 1;
      } else {
        at += 1;
      }
    }
    if (selfClosing === null) {
      left -= at - tagAt + 1;
      if (left < 0) {
        work.exhausted = true;
        return;
      }
      continue;
    }
    from = at;
    yield { index: tagAt, whole: xml.slice(tagAt, at), closing, name, selfClosing };
  }
}

/**
 * Лишние закрывающие теги — те, чьего имени нет среди открытых вовсе, — заменены пробелами той же длины: строки и столбцы остального не сдвигаются,
 * и если файл всё равно не разобрать, ошибка разбора указывает на настоящую поломку, а не на лишний тег перед ней. Тег, который закрывает чужой
 * элемент ниже по стеку (перепутан тег внутреннего элемента), не трогается: это другая поломка, о ней скажет разбор.
 */
export function blankStrayCloseTags(xml) {
  const stack = [];
  const open = new Map(); // имя -> сколько таких открыто: «есть ли в стеке» без прохода по стеку
  let text = "";
  let from = 0;
  let blanked = 0;
  const work = { exhausted: false };
  for (const { index, whole, closing, name, selfClosing } of markupMatches(xml, work)) {
    if (!name) continue;
    if (!closing) {
      if (!selfClosing) {
        stack.push(name);
        open.set(name, (open.get(name) || 0) + 1);
      }
      continue;
    }
    if (stack.at(-1) === name) {
      stack.pop();
      open.set(name, open.get(name) - 1);
    } else if (!open.get(name)) {
      text += xml.slice(from, index) + whole.replace(/[^\r\n]/g, " ");
      from = index + whole.length;
      blanked += 1;
    }
  }
  // Потолок работы выбран: починка не вышла, разбор отдаёт первоначальную ошибку (blanked 0).
  if (work.exhausted) return { text: xml, blanked: 0 };
  return { text: text + xml.slice(from), blanked };
}

/**
 * Модификаторы таймцикла из XML.
 *
 * `repairStrayCloseTags` — терпеть лишний закрывающий тег, как игра: у Грустного редукса (и у сборок на его основе в `update.rpf` игроков) за
 * самозакрытым `<modifier name="drug_flying_base" … />` стоит лишний `</modifier>` — строгий разбор отвечал «7:13: unexpected close tag.», игра
 * файл читает (журнал тестера 27.11.2026, мод попаданий из каталога). Пропускается только тег, которому нет открытого с тем же именем (как
 * `repairTimecycleXml` приёмки редуксов); перепутанный тег внутреннего элемента, незакрытый корень и прочее — отказ, и строка в ошибке — строка
 * этой поломки в исходном файле. Сколько пропущено — `repairedCloseTags`.
 */
export function parseTimecycleModifierXml(
  input,
  { repairStrayCloseTags = false } = {},
) {
  const raw = String(input || "");
  if (!raw.trim()) throw new Error("Timecycle XML is empty.");
  if (Buffer.byteLength(raw, "utf8") > MAX_XML_BYTES)
    throw new Error("Timecycle XML exceeds the safe size limit.");
  if (/<!DOCTYPE\b|<!ENTITY\b/i.test(raw))
    throw new Error("Timecycle XML cannot contain DTD or entities.");
  const xml = withoutDeclaration(stripXmlComments(raw));
  if (!xml.trim()) throw new Error("Timecycle XML is empty.");
  try {
    return parseModifierDocument(xml);
  } catch (error) {
    if (!repairStrayCloseTags || !STRAY_CLOSE.test(String(error?.message)))
      throw error;
    const repaired = blankStrayCloseTags(xml);
    if (!repaired.blanked) throw error;
    return Object.assign(parseModifierDocument(repaired.text), {
      repairedCloseTags: repaired.blanked,
    });
  }
}

function parseModifierDocument(xml) {
  const document = { rootAttributes: null, modifiers: [] };
  const stack = [];
  let activeModifier = null;
  let activeField = null;
  let parseError = null;
  const parser = new SaxesParser({ xmlns: false });

  parser.on("error", (error) => {
    parseError ||= error;
  });
  parser.on("doctype", () => {
    parseError ||= new Error("Timecycle XML cannot contain a doctype.");
  });
  parser.on("opentag", (node) => {
    if (parseError) return;
    const depth = stack.length;
    if (depth === 0) {
      if (node.name !== "timecycle_modifier_data") {
        parseError = new Error("Unexpected timecycle XML root element.");
        return;
      }
      document.rootAttributes = normalizedAttributes(node.attributes);
    } else if (depth === 1) {
      if (node.name !== "modifier") {
        parseError = new Error(
          "Timecycle root accepts only modifier elements.",
        );
        return;
      }
      const attributes = normalizedAttributes(node.attributes);
      const name = String(attributes.name || "").trim();
      if (
        !name ||
        name.length > 160 ||
        [...name].some((character) => character.charCodeAt(0) <= 0x1f)
      ) {
        parseError = new Error("Timecycle modifier name is invalid.");
        return;
      }
      if (document.modifiers.length >= MAX_MODIFIERS) {
        parseError = new Error(
          "Timecycle modifier count exceeds the safe limit.",
        );
        return;
      }
      activeModifier = { name, attributes, fields: [] };
      document.modifiers.push(activeModifier);
    } else if (depth === 2 && activeModifier) {
      if (activeModifier.fields.length >= MAX_FIELDS_PER_MODIFIER) {
        parseError = new Error(
          "Timecycle modifier field count exceeds the safe limit.",
        );
        return;
      }
      activeField = {
        name: node.name,
        attributes: normalizedAttributes(node.attributes),
        text: "",
      };
      activeModifier.fields.push(activeField);
    } else {
      parseError = new Error("Nested timecycle XML fields are not supported.");
      return;
    }
    stack.push(node.name);
  });
  parser.on("text", (text) => {
    if (parseError || !text) return;
    if (activeField) {
      activeField.text += text;
      if (Buffer.byteLength(activeField.text, "utf8") > MAX_TEXT_BYTES)
        parseError = new Error("Timecycle field value exceeds the safe limit.");
    } else if (text.trim()) {
      parseError = new Error("Unexpected text in timecycle XML.");
    }
  });
  parser.on("cdata", (text) => {
    if (activeField) activeField.text += text;
    else if (text.trim())
      parseError ||= new Error("Unexpected CDATA in timecycle XML.");
  });
  parser.on("closetag", () => {
    if (stack.length === 3) activeField = null;
    if (stack.length === 2) activeModifier = null;
    stack.pop();
  });
  /*
   * После первой ошибки `saxes` на кривом тексте плодит новую на каждый знак (замер: ~10 мкс/знак, 3 МиБ — полминуты), а итог всё равно первая
   * ошибка: пишем кусками и останавливаемся, как только она есть. Пара суррогатов не режется.
   */
  for (let at = 0; at < xml.length && !parseError; ) {
    let end = Math.min(at + PARSE_CHUNK, xml.length);
    const last = xml.charCodeAt(end - 1);
    if (end < xml.length && last >= 0xd800 && last <= 0xdbff) end += 1;
    parser.write(xml.slice(at, end));
    at = end;
  }
  if (!parseError) parser.close();
  if (parseError) throw parseError;
  if (stack.length || !document.rootAttributes)
    throw new Error("Timecycle XML document is incomplete.");
  return document;
}

function serializeAttributes(attributes) {
  return Object.entries(attributes || {})
    .map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`)
    .join("");
}

export function serializeTimecycleModifierXml(document) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<timecycle_modifier_data${serializeAttributes(document.rootAttributes)}>`,
  ];
  for (const modifier of document.modifiers) {
    const attributes = { ...modifier.attributes, name: modifier.name };
    if (!modifier.fields.length) {
      lines.push(`  <modifier${serializeAttributes(attributes)} />`);
      continue;
    }
    lines.push(`  <modifier${serializeAttributes(attributes)}>`);
    for (const field of modifier.fields) {
      lines.push(
        `    <${field.name}${serializeAttributes(field.attributes)}>${escapeText(field.text.trim())}</${field.name}>`,
      );
    }
    lines.push("  </modifier>");
  }
  lines.push("</timecycle_modifier_data>", "");
  return lines.join("\n");
}

function selectedModifiers(document, includeNames, excludeNames) {
  const including = Array.isArray(includeNames) && includeNames.length > 0;
  if (!including && Array.isArray(excludeNames) && excludeNames.length > 0) {
    /* Исключённых в файле может и не быть: убирать нечего, это не ошибка. */
    const skipped = new Set(excludeNames.map((name) => String(name).toLowerCase()));
    return document.modifiers.filter((modifier) => !skipped.has(modifier.name.toLowerCase()));
  }
  if (!including) {
    return document.modifiers;
  }
  const allowed = new Set(includeNames.map((name) => name.toLowerCase()));
  const selected = [];
  const indexes = new Map();
  for (const modifier of document.modifiers) {
    const identity = modifier.name.toLowerCase();
    if (!allowed.has(identity)) continue;
    const existing = indexes.get(identity);
    if (existing == null) {
      indexes.set(identity, selected.length);
      selected.push(modifier);
    } else {
      selected[existing] = modifier;
    }
  }
  const missing = [...allowed].filter((name) => !indexes.has(name));
  if (missing.length) {
    throw new Error(
      `Timecycle XML does not contain required modifiers: ${missing.join(", ")}.`,
    );
  }
  return selected;
}

export function selectTimecycleModifierXml(xml, includeNames) {
  const parsed = parseTimecycleModifierXml(xml);
  return serializeTimecycleModifierXml({
    rootAttributes: parsed.rootAttributes,
    modifiers: selectedModifiers(parsed, includeNames),
  });
}

/**
 * Склейка слоёв таймцикла. Разбор терпит лишний закрывающий тег, как игра (`repairStrayCloseTags`): убранное — `onRepaired({ document, removed })`
 * (`document` — номер во входном списке). Документ, который не разобрать и так, — ошибка разбора с `timecycleDocument` (тот же номер): вызывающий
 * знает, чей это файл (основа игры, пакет, мастерская), и говорит об этом словами.
 */
export function mergeTimecycleModifierXml(documents, { onRepaired = null } = {}) {
  const ordered = (documents || [])
    .map((item, index) => ({
      xml: String(item?.xml || ""),
      priority: Number(item?.priority || 0),
      includeNames: Array.isArray(item?.includeNames)
        ? item.includeNames.map(String)
        : null,
      excludeNames: Array.isArray(item?.excludeNames)
        ? item.excludeNames.map(String)
        : null,
      index,
    }))
    .sort(
      (left, right) =>
        left.priority - right.priority || left.index - right.index,
    );
  if (!ordered.length)
    throw new Error("No timecycle XML layers were provided.");

  let rootAttributes = null;
  const modifiers = [];
  const modifierIndexes = new Map();
  for (const item of ordered) {
    let parsed;
    try {
      parsed = parseTimecycleModifierXml(item.xml, {
        repairStrayCloseTags: true,
      });
    } catch (error) {
      if (error && typeof error === "object")
        Object.defineProperty(error, "timecycleDocument", {
          value: item.index,
          configurable: true,
        });
      throw error;
    }
    if (parsed.repairedCloseTags)
      onRepaired?.({ document: item.index, removed: parsed.repairedCloseTags });
    rootAttributes ||= parsed.rootAttributes;
    for (const modifier of selectedModifiers(parsed, item.includeNames, item.excludeNames)) {
      const identity = modifier.name.toLowerCase();
      const existingIndex = modifierIndexes.get(identity);
      if (existingIndex == null) {
        modifierIndexes.set(identity, modifiers.length);
        modifiers.push(modifier);
      } else {
        modifiers[existingIndex] = modifier;
      }
    }
  }
  return serializeTimecycleModifierXml({ rootAttributes, modifiers });
}
