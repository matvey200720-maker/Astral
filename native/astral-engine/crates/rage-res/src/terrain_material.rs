//! Данные смеси слоёв земли (`terrain_cb_w_4lyr_2tex_blend*`) для glb: всё, что нужно шейдеру игры.
//!
//! Обычный материал glb несёт один лист цвета. Земля в игре рисуется иначе: четыре слоя (лист и карта
//! нормалей каждого) смешиваются весами, а веса берутся из второго набора цвета вершин и из карты
//! `lookupSampler` по второй развёртке. Здесь — разбор такого материала и описание того, что кладётся
//! в glb. Шейдер для печи и мастерской пишется отдельно и читает ровно этот формат.
//!
//! Семейство: `terrain_cb_w_4lyr_2tex_blend`, `…_pxm`, `…_spm`, `…_pxm_spm` и простой `terrain_cb_w_4lyr`.
//! У простого нет карты `lookup` и второй развёртки: веса — только `COLOR_1.rgb` (как смесь с
//! `COLOR_0.a = 1`). Прочая земля (`_lod`, `_cm`, `_spec` и др.) сюда не входит и выводится как прежде.
//!
//! ## Формат в glb
//!
//! Меши земли несут вершинные потоки (кроме обычных `POSITION`, `NORMAL`, `TEXCOORD_0`):
//!
//! * `TEXCOORD_1` — развёртка карты `lookup` (семантика вершины 7), без масштаба;
//! * `COLOR_0` — всегда с альфой: альфа — доля «вес из вершины» против «веса из карты», R и G —
//!   затенение (AO), B для смеси не читается;
//! * `COLOR_1` — второй набор цвета (семантика 5): `rgb` — веса слоёв, альфа не читается;
//! * `TANGENT` — касательная `x y z w` (семантика 14), `xyz` в осях glTF, если она есть у меша.
//!
//! Материал несёт `extras.astralTerrain` (поля без значения в файле игры опущены):
//!
//! ```text
//! astralTerrain: {
//!   version: 1,
//!   bumpiness:   число,                       // Bumpiness (x)
//!   heightScale0..3: число, heightBias0..3: число,   // `_pxm`: heightScaleN / heightBiasN (x)
//!   textures: {   // номера в массиве `textures` glTF (на каждую картинку своя текстура)
//!     layer0, layer1, layer2, layer3,         // TextureSampler_layerN: лист цвета слоя
//!     bump0, bump1, bump2, bump3,             // BumpSampler_layerN: карта нормалей слоя
//!     lookup,                                 // lookupSampler: карта весов по UV1
//!     height0, height1, height2, height3      // `_pxm`: heightMapSamplerLayerN
//!   }
//! }
//! ```
//!
//! Вес слоя: `c = saturate(lerp(lookup(UV1).rgb, COLOR_1.rgb, COLOR_0.a))`, затем
//! `w0 = (1−c.r)(1−c.g)(1−c.b)`, `w1 = (1−c.r)(1−c.g)c.b`, `w2 = (1−c.r)c.g(1−c.b)`,
//! `w3 = (1−c.r)c.g c.b`.
//!
//! Картинки земли — всегда PNG без потерь (веса lookup нужны точно). Хеши сэмплеров и векторов —
//! joaat имени строчными.

use serde_json::{json, Map, Value};

use crate::drawable::Material;
use crate::fur_material::{is_placeholder, number};
use crate::shader_vectors::ShaderVectors;

/// Хеши шейдеров семейства: `terrain_cb_w_4lyr_2tex_blend` и его `_pxm`, `_spm`, `_pxm_spm`.
pub const BLEND: u32 = 2_316_006_813;
pub const BLEND_PXM: u32 = 2_486_206_885;
pub const BLEND_SPM: u32 = 1_537_798_271;
pub const BLEND_PXM_SPM: u32 = 653_544_224;
/// Хеш простого `terrain_cb_w_4lyr`: веса только из `COLOR_1`.
pub const FOUR_LAYER: u32 = 3_051_127_652;

const LAYER_SAMPLERS: [u32; 4] = [0xd52b_11df, 0x2420_afd1, 0x3193_4ab6, 0x78b7_58fd];
const BUMP_SAMPLERS: [u32; 4] = [0x3fff_9563, 0x54cd_beff, 0xa3a2_dca8, 0xb159_7815];
const HEIGHT_SAMPLERS: [u32; 4] = [0x2e8e_5039, 0x9936_a58c, 0x8be0_8ae0, 0x85b0_fe81];
const LOOKUP_SAMPLER: u32 = 0x88cc_3d90;

const BUMPINESS: u32 = 0xf671_2b81;
const HEIGHT_SCALES: [u32; 4] = [0xa751_cfd1, 0x7128_637f, 0x81de_04ea, 0x5b99_b862];
const HEIGHT_BIASES: [u32; 4] = [0x2010_d597, 0x30e1_7734, 0xc95f_a836, 0xbc71_0e59];

/// Какую роль играет текстура в шейдере земли; число — номер слоя 0…3.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Slot {
    Layer(u8),
    Bump(u8),
    Lookup,
    Height(u8),
}

impl Slot {
    /// Ключ в `extras.astralTerrain.textures`.
    pub fn key(self) -> String {
        match self {
            Slot::Layer(at) => format!("layer{at}"),
            Slot::Bump(at) => format!("bump{at}"),
            Slot::Lookup => "lookup".to_owned(),
            Slot::Height(at) => format!("height{at}"),
        }
    }

    /// Слот по хешу сэмплера; `None` — сэмплер земли не касается.
    pub fn of_sampler(hash: u32) -> Option<Slot> {
        let at = |list: &[u32; 4]| {
            list.iter()
                .position(|&known| known == hash)
                .map(|n| n as u8)
        };
        if let Some(layer) = at(&LAYER_SAMPLERS) {
            return Some(Slot::Layer(layer));
        }
        if let Some(layer) = at(&BUMP_SAMPLERS) {
            return Some(Slot::Bump(layer));
        }
        if let Some(layer) = at(&HEIGHT_SAMPLERS) {
            return Some(Slot::Height(layer));
        }
        (hash == LOOKUP_SAMPLER).then_some(Slot::Lookup)
    }
}

/// Смесь слоёв ли это: по хешу имени шейдера.
pub fn is_terrain(material: &Material) -> bool {
    matches!(
        material.shader_hash,
        BLEND | BLEND_PXM | BLEND_SPM | BLEND_PXM_SPM | FOUR_LAYER
    )
}

/// Текстуры слотов земли материала: слот и имя. Слот без настоящей текстуры пропускается;
/// повторный слот не заменяет первый.
pub fn slots_of(material: &Material) -> Vec<(Slot, String)> {
    let mut found: Vec<(Slot, String)> = Vec::new();
    for sampler in &material.samplers {
        let (Some(slot), Some(name)) = (Slot::of_sampler(sampler.hash), sampler.texture.as_ref())
        else {
            continue;
        };
        if name.is_empty() || is_placeholder(name) || found.iter().any(|(known, _)| *known == slot)
        {
            continue;
        }
        found.push((slot, name.clone()));
    }
    found
}

/// `extras` материала земли: `{ "astralTerrain": { … } }`. `textures` — слот и номер текстуры glTF.
pub fn extras(vectors: Option<&ShaderVectors>, textures: &[(Slot, usize)]) -> Value {
    let mut terrain = Map::new();
    terrain.insert("version".to_owned(), json!(1));
    if let Some(vectors) = vectors {
        if let Some(value) = vectors.get(&BUMPINESS) {
            terrain.insert("bumpiness".to_owned(), number(value[0]));
        }
        for (name, hashes) in [
            ("heightScale", HEIGHT_SCALES),
            ("heightBias", HEIGHT_BIASES),
        ] {
            for (at, hash) in hashes.iter().enumerate() {
                if let Some(value) = vectors.get(hash) {
                    terrain.insert(format!("{name}{at}"), number(value[0]));
                }
            }
        }
    }
    let mut slots = Map::new();
    let mut ordered: Vec<&(Slot, usize)> = textures.iter().collect();
    ordered.sort();
    for (slot, index) in ordered {
        slots.insert(slot.key(), json!(index));
    }
    terrain.insert("textures".to_owned(), Value::Object(slots));
    json!({ "astralTerrain": Value::Object(terrain) })
}

#[cfg(test)]
mod tests;
