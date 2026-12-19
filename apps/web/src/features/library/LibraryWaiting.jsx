/*
 * Строки над полкой Библиотеки, что ждут человека: моды, ждущие новой версии, и «Фонари» прежней версии, у которых
 * вдали остался свет из игры.
 */
import LampFarLightsNotice from "../workshop/lamps-editor/LampFarLightsNotice.jsx";
import { isWaiting } from "./waiting-mods.js";
import WaitingMods from "./WaitingMods.jsx";

export default function LibraryWaiting({
  items,
  mods,
  language,
  onInstall,
  onNotice,
}) {
  return (
    <>
      {items.some(isWaiting) ? (
        <WaitingMods
          items={items}
          mods={mods}
          language={language}
          onInstall={onInstall}
        />
      ) : null}
      <LampFarLightsNotice onNotice={onNotice} />
    </>
  );
}
