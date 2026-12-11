/* «Интерьеры серверов»: колонка «Предметы» — подписи про добавки и дыры интерьера и сама панель вещей. */

import { useCallback, useContext, useMemo, useState } from "react";
import ListGroup, {
  ListRow,
  ListSub,
} from "../../../components/ui/ListGroup.jsx";
import SwitchLine from "../../../components/ui/SwitchLine.jsx";
import { PanelPageContext } from "../../../components/ui/panel-page-context.js";
import { fill } from "../project-interiors-editor/project-interiors-text.js";
import { tr, useTr, useUiLanguage } from "../../../locales/ui.js";
import { gapsCaption, notFoundLine } from "./server-interiors-gaps-copy.js";

/**
 * `interior` — запись реестра; `caps` — возможности проекта (`serverInteriorCapabilities`); `report` — отчёт сцены (`added`, `noModelBy`);
 * `work`, `editWork` — из `useServerInteriorWork`; `panel` — панель вещей (`useInteriorsItems`).
 * `hideDeadSwitches` — новый вид (V1): выключателя, который у проекта не работает, нет вовсе (слово владельца 11.12 про Majestic:
 * «ставить при установке… убери, оно же не нужно, оно не работает»); в прежнем виде он остаётся серым с причиной.
 */
export default function ServerItemsInspector({
  interior,
  outside,
  diamond,
  caps,
  report,
  work,
  editWork,
  label,
  panel,
  hideDeadSwitches = false,
}) {
  useTr();
  const language = useUiLanguage();
  /* Страница панели (группа, вещь, набор) пишет шапку колонки: пока она открыта, сводки о недостающих моделях нет — она только в корне. */
  const shellHead = useContext(PanelPageContext);
  const [paged, setPaged] = useState(false);
  const pageHead = useCallback(
    (head) => {
      setPaged(Boolean(head));
      shellHead?.(head);
    },
    [shellHead],
  );
  /* Перечень моделей без файла — под раскрытием: хеши человеку ничего не говорят, главная строка с числом видна всегда. */
  const [modelsShown, setModelsShown] = useState(false);
  const addedCount = report?.added?.length || 0;
  /* Модели без файла в наборе (хеши из реестра, `missing.names`): строка в списке и подпись у интерьера с дырами. Листов-«ytd:» среди них не берём. */
  const gapNames = useMemo(
    () =>
      (interior.missing?.names || [])
        .filter((name) => /^(0x)?[0-9a-f]{6,8}$/i.test(String(name)))
        .map((name) => String(name).replace(/^0x/i, "").toLowerCase()),
    [interior],
  );
  return (
    <>
      {outside && (
        <p className="server-interiors-added-note">
          {diamond
            ? tr(
                "Снаружи — штатное здание Diamond Casino из вашей игры: каждая его модель выбирается отдельно.",
              )
            : tr(
                "Снаружи — здание из вашей игры, где стоит интерьер: каждая его модель выбирается отдельно.",
              )}
        </p>
      )}
      {addedCount > 0 && (
        <div className="server-interiors-added">
          <p className="server-interiors-added-note">
            {fill(
              tr(
                caps.additions
                  ? "Добавлено Astral: {0} — вещи, которых нет в расстановке сервера."
                  : "Добавлено Astral: {0}. На сервере эти вещи ставит скрипт, в игру Astral их не пишет.",
              ),
              addedCount,
            )}
          </p>
          {/* Вторым абзацем: панель режет пояснение тремя строками, а французская фраза целиком в них не влезала. */}
          <p className="server-interiors-added-note">
            {tr("Они видны в кадре и выбираются как все вещи.")}
          </p>
        </div>
      )}
      {!outside &&
        (interior.additions || addedCount > 0) &&
        (caps.additions || !hideDeadSwitches) && (
          <div className="server-interiors-added">
            <SwitchLine
              label={tr("Ставить при установке")}
              hint={tr(
                caps.additions
                  ? "По умолчанию выключено: пока неизвестно, ставит ли сервер их сам"
                  : caps.notYet,
              )}
              disabled={!caps.additions}
              checked={caps.additions ? work.additions : false}
              onChange={(value) =>
                editWork(
                  (current) => ({ ...current, additions: value }),
                  `${label}: ${tr("Ставить при установке")}`,
                )
              }
            />
          </div>
        )}
      {!outside && !paged && gapNames.length > 0 && (
        <div className="server-interiors-gaps" data-gaps-list="1">
          <p>{gapsCaption(language, interior.missing)}</p>
          <ListGroup label={tr("Какие модели")}>
            <ListRow
              title={tr("Какие модели")}
              expanded={modelsShown}
              onOpen={() => setModelsShown((shown) => !shown)}
            />
            {modelsShown && (
              <ListSub>
                <ul>
                  {gapNames.map((hash) => (
                    <li key={hash}>
                      {notFoundLine(
                        language,
                        hash,
                        report?.noModelBy?.[hash],
                        Boolean(report?.noModelBy),
                      )}
                    </li>
                  ))}
                </ul>
              </ListSub>
            )}
          </ListGroup>
        </div>
      )}
      {shellHead ? (
        <PanelPageContext.Provider value={pageHead}>
          {panel}
        </PanelPageContext.Provider>
      ) : (
        panel
      )}
    </>
  );
}
