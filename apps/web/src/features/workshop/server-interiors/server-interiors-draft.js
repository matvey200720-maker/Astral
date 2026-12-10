/*
 * «Интерьеры серверов»: договор работы так, как её держит окно. Облик вещи — это правка её листов, поэтому цвета и блеска вещи в `entities`
 * окно не пишет; в ранних черновиках они могли остаться, а установка по ним красила бы листы, которых окно не показывает, — при чтении они
 * отбрасываются. «Спрятана» остаётся, и внутри остаётся свой облик одной вещи (`own`: цвет и блеск её листов — только то, что ставит установка).
 * Формат работы (`work.js`) не менялся.
 */

import { SERVER_INTERIORS_CONTRACT } from "@modovik/climb-contract/recolor/server-interiors/project";
import { SERVER_INTERIORS_OWN_FIELDS } from "@modovik/climb-contract/recolor/server-interiors/work";

const onlyOwnFields = (own = {}) =>
  Object.fromEntries(
    Object.entries(own)
      .map(([sheet, edit]) => [
        sheet,
        Object.fromEntries(
          SERVER_INTERIORS_OWN_FIELDS.filter(
            (field) => edit[field] !== undefined,
          ).map((field) => [field, edit[field]]),
        ),
      ])
      .filter(([, edit]) => Object.keys(edit).length),
  );

/* Что остаётся от правки вещи: «спрятана» и, внутри (`withOwn`), её свой облик. */
const keptEdits = (entities = {}, withOwn = false) =>
  Object.fromEntries(
    Object.entries(entities)
      .map(([key, edit]) => {
        const own = withOwn ? onlyOwnFields(edit.own) : {};
        return [
          key,
          {
            ...(edit.hidden ? { hidden: true } : {}),
            ...(Object.keys(own).length ? { own } : {}),
          },
        ];
      })
      .filter(([, edit]) => Object.keys(edit).length),
  );

/**
 * Номера оболочки помещения сцены — то, что окно называет «стены, пол и потолок» (всё, что не мебель, как в описи «Предметов»).
 * Оболочку не прячут: без неё в игре от помещения ничего не останется.
 */
export function shellNumbers(asset) {
  const shell = new Set();
  const seen = new Set();
  for (const part of asset?.parts || []) {
    if (!Number.isInteger(part?.entity) || seen.has(part.entity)) continue;
    seen.add(part.entity);
    if (part.group !== "furniture") shell.add(part.entity);
  }
  return shell;
}

/** Слой правок без «спрятано» у ключей `keys` (оболочка из старого черновика); прочие поля вещей остаются. */
export function withoutHiddenShell(layer, keys) {
  const entities = { ...layer.entities };
  for (const key of keys) {
    if (!entities[key]?.hidden) continue;
    const { hidden: _hidden, ...rest } = entities[key];
    if (Object.keys(rest).length) entities[key] = rest;
    else delete entities[key];
  }
  return { ...layer, entities };
}

/** Работа без цвета и блеска самих вещей — внутри и снаружи (свой облик внутри остаётся); опустевшие интерьеры из работы уходят. */
export function withoutEntityLooks(project) {
  const interiors = Object.fromEntries(
    Object.entries(project.interiors).map(([key, work]) => [
      key,
      {
        ...work,
        entities: keptEdits(work.entities, true),
        exterior: {
          ...work.exterior,
          entities: keptEdits(work.exterior?.entities),
        },
      },
    ]),
  );
  return SERVER_INTERIORS_CONTRACT.normalize({ ...project, interiors });
}

export const SERVER_INTERIORS_WINDOW_CONTRACT = Object.freeze({
  ...SERVER_INTERIORS_CONTRACT,
  normalize: (input) =>
    withoutEntityLooks(SERVER_INTERIORS_CONTRACT.normalize(input)),
  parse: (text) => withoutEntityLooks(SERVER_INTERIORS_CONTRACT.parse(text)),
});
