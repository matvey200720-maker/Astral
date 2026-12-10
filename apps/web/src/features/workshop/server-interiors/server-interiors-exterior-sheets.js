/*
 * «Интерьеры серверов», снаружи: листы здания игры (27.11.2026). У мира игры у материалов нет «поверхности студии» (её даёт только классификатор
 * интерьеров), поэтому правимым листом снаружи считается каждый названный материал с текстурой, кроме декалей, грязи и зеркал.
 * Цвет и блеск лист принимает так же, как внутри; картинка (`picture`) снаружи не предлагается.
 */

/** Листы кадра «Снаружи»: `{ name, colour, surface: "", entry }`, по имени. */
export function exteriorSheetsOfAsset(asset) {
  const found = new Map();
  for (const material of asset?.materials || []) {
    const name = String(material?.name || "").toLowerCase();
    if (
      !name ||
      material.decal ||
      material.dirt ||
      material.mirror ||
      found.has(name)
    )
      continue;
    const entry =
      material.texture == null
        ? null
        : asset.textures?.[material.texture] || null;
    if (!entry) continue;
    found.set(name, {
      name,
      colour: material.colour || "#9a958c",
      surface: "",
      entry,
    });
  }
  return [...found.values()].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
}
