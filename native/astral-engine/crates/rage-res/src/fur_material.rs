//! Данные шерсти травы (`grass_fur_mask`, `grass_fur`) для glb: всё, что нужно шейдеру игры.
//!
//! Обычный материал glb несёт только цвет (`diffuseSampler`), нормаль, `COLOR_0` и `TEXCOORD_0`.
//! У шерсти этого мало: шейдер слоями вытягивает ворс по маске и по четырём картам высоты. Здесь —
//! разбор такого материала и описание того, что кладётся в glb. Шейдер для печи и мастерской пишется
//! отдельно и читает ровно этот формат.
//!
//! ## Формат в glb
//!
//! Меши шерсти несут вершинные потоки (кроме обычных `POSITION`, `NORMAL`, `TEXCOORD_0`):
//!
//! * `TEXCOORD_1` — маска (семантика вершины 7), развёртка без масштаба;
//! * `TEXCOORD_2` — цветовая карта участка (семантика 8);
//! * `TANGENT` — касательная `x y z w` (семантика 14), `xyz` в осях glTF;
//! * `COLOR_0` — всегда с альфой: альфа — маска, R и G — затенение (AO), B шейдер не читает.
//!
//! Материал несёт `extras.astralFur` (поля без значения в файле игры опущены):
//!
//! ```text
//! astralFur: {
//!   version: 1,
//!   layerParams:   [шаг, umSclX, umSclY, shadowFade],   // furLayerParams  0x42ebbdcf
//!   uvScales:      [diff, hmask, normal, hf],           // furUvScales     0x3582987d
//!   alphaDistance: [min, max, 0, 0],                    // furAlphaDistance 0xf6dfe913
//!   alphaClip03:   [4 числа],  alphaClip47: [4 числа],  // 0x114d742c, 0xff245382
//!   shadow03:      [4 числа],  shadow47:    [4 числа],  // 0x41d91335, 0x2a670f69
//!   bumpiness:     число,                               // Bumpiness (x)
//!   textures: {   // номера в массиве `textures` glTF (на каждую картинку своя текстура)
//!     diffuse,    // diffuseSampler: тот же, что baseColorTexture (лист `*_hf`)
//!     mask,       // furmaskSampler 0xe23133b8
//!     area,       // DiffuseHfSampler 0xaf9c8381: цветовая карта участка
//!     bump,       // bumpSampler
//!     specular,   // specSampler
//!     height01, height23, height45, height67,   // ComboHeightSamplerFur01/23/45/67
//!     stipple     // stippleSampler (`txstipple`)
//!   }
//! }
//! ```
//!
//! Картинки шерсти — всегда PNG без потерь (каналы G и A карт высоты нужны точно), размером не меньше
//! бандла для цвета. Хеши сэмплеров и векторов — joaat имени строчными.

use serde_json::{json, Map, Value};

use crate::drawable::Material;
use crate::hash::joaat;
use crate::shader_vectors::ShaderVectors;

/// Хеш шейдера `grass_fur_mask`.
pub const GRASS_FUR_MASK: u32 = 3_668_098_687;
/// Хеш шейдера `grass_fur`.
pub const GRASS_FUR: u32 = 908_546_335;

const FUR_MASK_SAMPLER: u32 = 0xe231_33b8;
const AREA_SAMPLER: u32 = 0xaf9c_8381;
const HEIGHT_SAMPLERS: [u32; 4] = [0x65e1_5377, 0xaea5_6292, 0x958e_b755, 0x533d_9fb8];

const LAYER_PARAMS: u32 = 0x42eb_bdcf;
const UV_SCALES: u32 = 0x3582_987d;
const ALPHA_DISTANCE: u32 = 0xf6df_e913;
const ALPHA_CLIP_03: u32 = 0x114d_742c;
const ALPHA_CLIP_47: u32 = 0xff24_5382;
const SHADOW_03: u32 = 0x41d9_1335;
const SHADOW_47: u32 = 0x2a67_0f69;

/// Какую роль играет текстура в шейдере шерсти.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Slot {
    Mask,
    Area,
    Bump,
    Specular,
    Height01,
    Height23,
    Height45,
    Height67,
    Stipple,
}

impl Slot {
    /// Ключ в `extras.astralFur.textures`.
    pub fn key(self) -> &'static str {
        match self {
            Slot::Mask => "mask",
            Slot::Area => "area",
            Slot::Bump => "bump",
            Slot::Specular => "specular",
            Slot::Height01 => "height01",
            Slot::Height23 => "height23",
            Slot::Height45 => "height45",
            Slot::Height67 => "height67",
            Slot::Stipple => "stipple",
        }
    }

    /// Слот по хешу сэмплера; `None` — сэмплер шерсти не касается (цвет идёт обычным путём).
    pub fn of_sampler(hash: u32) -> Option<Slot> {
        let heights = [Slot::Height01, Slot::Height23, Slot::Height45, Slot::Height67];
        if let Some(at) = HEIGHT_SAMPLERS.iter().position(|&known| known == hash) {
            return Some(heights[at]);
        }
        match hash {
            FUR_MASK_SAMPLER => Some(Slot::Mask),
            AREA_SAMPLER => Some(Slot::Area),
            other if other == joaat("bumpsampler") => Some(Slot::Bump),
            other if other == joaat("specsampler") => Some(Slot::Specular),
            other if other == joaat("stipplesampler") => Some(Slot::Stipple),
            _ => None,
        }
    }
}

/// Шерсть ли это: по хешу имени шейдера.
pub fn is_fur(material: &Material) -> bool {
    matches!(material.shader_hash, GRASS_FUR_MASK | GRASS_FUR)
}

pub(crate) fn is_placeholder(name: &str) -> bool {
    ["none", "givemechecker", "checker", "null"]
        .iter()
        .any(|stub| name.eq_ignore_ascii_case(stub))
}

/// Текстуры слотов шерсти материала: слот и имя. Слот без настоящей текстуры пропускается;
/// повторный слот не заменяет первый.
pub fn slots_of(material: &Material) -> Vec<(Slot, String)> {
    let mut found: Vec<(Slot, String)> = Vec::new();
    for sampler in &material.samplers {
        let (Some(slot), Some(name)) = (Slot::of_sampler(sampler.hash), sampler.texture.as_ref())
        else {
            continue;
        };
        if name.is_empty() || is_placeholder(name) || found.iter().any(|(known, _)| *known == slot) {
            continue;
        }
        found.push((slot, name.clone()));
    }
    found
}

/// Число `f32` в JSON кратчайшей записью самого `f32` (0.7843, а не 0.7843000292778015).
pub(crate) fn number(value: f32) -> Value {
    match format!("{value}").parse::<f64>() {
        Ok(wide) if wide.is_finite() => json!(wide),
        _ => Value::Null,
    }
}

fn four(values: &[f32; 4]) -> Value {
    values.iter().map(|&value| number(value)).collect()
}

/// `extras` материала шерсти: `{ "astralFur": { … } }`. `textures` — слот и номер текстуры glTF;
/// `diffuse` — номер цветовой текстуры (та же, что `baseColorTexture`).
pub fn extras(
    vectors: Option<&ShaderVectors>,
    textures: &[(Slot, usize)],
    diffuse: Option<usize>,
) -> Value {
    let mut fur = Map::new();
    fur.insert("version".to_owned(), json!(1));
    let named = [
        ("layerParams", LAYER_PARAMS),
        ("uvScales", UV_SCALES),
        ("alphaDistance", ALPHA_DISTANCE),
        ("alphaClip03", ALPHA_CLIP_03),
        ("alphaClip47", ALPHA_CLIP_47),
        ("shadow03", SHADOW_03),
        ("shadow47", SHADOW_47),
    ];
    if let Some(vectors) = vectors {
        for (key, hash) in named {
            if let Some(value) = vectors.get(&hash) {
                fur.insert(key.to_owned(), four(value));
            }
        }
        if let Some(value) = vectors.get(&joaat("bumpiness")) {
            fur.insert("bumpiness".to_owned(), number(value[0]));
        }
    }
    let mut slots = Map::new();
    if let Some(diffuse) = diffuse {
        slots.insert("diffuse".to_owned(), json!(diffuse));
    }
    let mut ordered: Vec<&(Slot, usize)> = textures.iter().collect();
    ordered.sort();
    for (slot, index) in ordered {
        slots.insert(slot.key().to_owned(), json!(index));
    }
    fur.insert("textures".to_owned(), Value::Object(slots));
    json!({ "astralFur": Value::Object(fur) })
}

#[cfg(test)]
mod tests;
