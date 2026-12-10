/*
 * «Своя» картинка выбрана, а файла нет (28.11.2026, жалоба «не ставится мини-карта»).
 *
 * Выбор «Стрелка игрока → Своя» ставит режим сразу, а картинку человек грузит
 * после — или не грузит. Установка тогда падала английским «The selected
 * player marker image is missing». Правило мастерской — «ставится то, что
 * показывает предпросмотр»: без картинки он рисует штатную стрелку и штатный
 * кружок. Здесь это же решение для установки: режим «своя» без картинки
 * считается «как в игре», значок — шаблоном по умолчанию, накладка без файла —
 * скрытой (предпросмотр её не рисует).
 */

/** Режим стрелки игрока, каким он виден в предпросмотре и каким ставится. */
export function playerMarkerModeOf(effects) {
  return effects?.playerMarkerMode === "custom" && !effects.playerMarkerAssetId
    ? "stock"
    : effects?.playerMarkerMode;
}

/** Режим меток других игроков — так же. */
export function othersModeOf(effects) {
  return effects?.othersMode === "custom" && !effects.othersAssetId
    ? "stock"
    : effects?.othersMode;
}

/** Какие из «своих» картинок выбраны, но не загружены: `["playerMarker", …]`. */
export function unpickedImages(configuration) {
  const effects = configuration?.effects || {};
  const result = [];
  if (effects.playerMarkerMode === "custom" && !effects.playerMarkerAssetId)
    result.push("playerMarker");
  if (effects.othersMode === "custom" && !effects.othersAssetId)
    result.push("othersMarker");
  if (effects.healthIconPreset === "custom" && !effects.healthIconAssetId)
    result.push("healthIcon");
  if (effects.armorIconPreset === "custom" && !effects.armorIconAssetId)
    result.push("armorIcon");
  return result;
}

/** Конфигурация, в которой «своё без картинки» заменено тем, что рисует предпросмотр. */
export function withoutUnpickedImages(configuration) {
  const effects = configuration?.effects;
  if (!effects) return configuration;
  const next = { ...effects };
  if (playerMarkerModeOf(effects) !== effects.playerMarkerMode)
    next.playerMarkerMode = "stock";
  if (othersModeOf(effects) !== effects.othersMode) next.othersMode = "stock";
  if (effects.healthIconPreset === "custom" && !effects.healthIconAssetId)
    next.healthIconPreset = "heart";
  if (effects.armorIconPreset === "custom" && !effects.armorIconAssetId)
    next.armorIconPreset = "shield";
  const overlays = Array.isArray(configuration.overlays)
    ? configuration.overlays.map((overlay) =>
        overlay?.kind === "image" && !overlay.image?.assetId
          ? { ...overlay, visible: false }
          : overlay,
      )
    : configuration.overlays;
  return { ...configuration, effects: next, overlays };
}
