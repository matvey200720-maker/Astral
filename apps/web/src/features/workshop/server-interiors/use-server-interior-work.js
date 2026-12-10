/*
 * «Интерьеры серверов»: работа редактора одного интерьера. Общее у «Предметов» и «Листов»: корень набора с отменой и черновиком
 * (`useRecolorEditor`), правки этого интерьера и слой, в который сейчас пишут (внутри — сам интерьер, снаружи — корпус здания).
 */

import { useCallback, useMemo } from "react";
import { normalizeInteriorWork } from "@modovik/climb-contract/recolor/server-interiors/work";
import { normalizeServerInteriorsProject } from "@modovik/climb-contract/recolor/server-interiors/project";
import { useRecolorEditor } from "../model-stage/useRecolorEditor.jsx";
import {
  cardExterior,
  editCardExterior,
} from "./server-interiors-card-work.js";
import { SERVER_INTERIORS_WINDOW_CONTRACT } from "./server-interiors-draft.js";
import { serverInteriorsInstallOptions } from "./server-interiors-install.js";
import { withStockFiles } from "./server-interiors-stock-files.js";

const DRAFT_KEY = "astral.serverinteriors.project.v2";

/* Правки интерьера после обновления: у листов внутри, что обновление поменяло и что носят штатные вещи кадра, — их файлы игры. */
const stampStockFiles = (current, update, filesOf) => {
  const next = update(current);
  return next?.sheets && filesOf?.size
    ? { ...next, sheets: withStockFiles(current.sheets, next.sheets, filesOf) }
    : next;
};
const NO_KEYS = Object.freeze([]);

export function useServerInteriorWork({
  interior,
  card = null,
  onNotice,
  outside,
  stockFiles = null,
}) {
  const editor = useRecolorEditor({
    ...serverInteriorsInstallOptions(),
    contract: SERVER_INTERIORS_WINDOW_CONTRACT,
    storageKey: DRAFT_KEY,
    coverSlotId: `server-interiors-${interior.project}`,
    onNotice,
  });
  const { commit, amend } = editor;

  /* «Снаружи» у карточки из нескольких записей одно, правки лежат у главной (`server-interiors-card-work.js`): внутри вторых записей «Снаружи» нет. */
  const others = useMemo(
    () =>
      outside && card?.main.key === interior.key
        ? card.records
            .filter((record) => record.key !== interior.key)
            .map((record) => record.key)
        : NO_KEYS,
    [outside, card, interior.key],
  );
  /* Правки этого интерьера в работе набора; «Снаружи» карточки — вместе со старыми правками остальных записей. */
  const withOthers = useCallback(
    (project) => {
      const own = normalizeInteriorWork(project.interiors[interior.key]);
      if (!others.length) return own;
      return {
        ...own,
        exterior: cardExterior(
          own.exterior,
          others.map(
            (key) => normalizeInteriorWork(project.interiors[key]).exterior,
          ),
        ),
      };
    },
    [interior.key, others],
  );
  const work = useMemo(
    () => withOthers(editor.project),
    [editor.project, withOthers],
  );
  /*
   * `quiet` — достройка, которую окно делает само (убрать то, чего в нём нельзя): не шаг отмены. У листов внутри, что правка поменяла и что носят
   * штатные вещи кадра, пишутся их файлы игры (`stockFiles.current` — `stockSheetFiles`, когда перекраска штатных вещей включена): установка читает
   * только их (`server-interiors-stock-files.js`).
   */
  const editWork = useCallback(
    (update, text, { quiet = false } = {}) =>
      (quiet ? amend : commit)(
        (current) =>
          normalizeServerInteriorsProject({
            ...current,
            interiors: {
              ...current.interiors,
              [interior.key]: stampStockFiles(
                normalizeInteriorWork(current.interiors[interior.key]),
                update,
                stockFiles?.current,
              ),
            },
          }),
        text,
      ),
    [commit, amend, interior.key, stockFiles],
  );

  /*
   * Слой правок: внутри — `entities` и `sheets` самого интерьера, снаружи — `exterior.entities` и `exterior.sheets` (корпус; форма та же, версия 2 `work.js`).
   * `editLayer(обновление, подпись, { quiet })`: обновление получает `{ entities, sheets }` активного слоя и возвращает новые.
   */
  const editLayer = useCallback(
    (update, text, options) =>
      others.length
        ? (options?.quiet ? amend : commit)(
            (current) =>
              normalizeServerInteriorsProject({
                ...current,
                interiors: editCardExterior(
                  current.interiors,
                  interior.key,
                  others,
                  update,
                ),
              }),
            text,
          )
        : editWork(
            (current) =>
              outside
                ? { ...current, exterior: update(current.exterior) }
                : {
                    ...current,
                    ...update({
                      entities: current.entities,
                      sheets: current.sheets,
                    }),
                  },
            text,
            options,
          ),
    [editWork, outside, others, commit, amend, interior.key],
  );
  const layerWork = outside ? work.exterior : work;

  /* «Как в игре» по удержанию: кадр рисует работу без правок. */
  const shownWork = useMemo(
    () => withOthers(editor.shown(editor.project)),
    [editor, withOthers],
  );

  return { editor, work, editWork, editLayer, layerWork, shownWork };
}
