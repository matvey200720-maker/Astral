//! Трава игры в сцене места: то, что делает `apps/desktop/src/world-place-grass.js` (`gatherGrass`, `bladePose`, `bladeNormals`, `bothSides`, `bladeColours`).
//!
//! Траву сажают не сущности, а пачки карт `*grass*.ymap` (`CMapData.instancedData.GrassInstanceList`, `meta_map::read_grass_batches`): в пачке модель травинки и
//! экземпляры по 16 байт. Таблица карт места их не знает, поэтому карты травы находятся по именам оглавления игры. Пачка рисуется, пока травинка не дальше её
//! `lodDist` от глаза кадра; больше потолка травинок сборка не берёт — остаются ближние.
//!
//! Числа — как у JS: `f64` из `f32` и байтов файла, `Math.hypot` и `Math.round` — `js_math`, синус и косинус поворота травинки — `js_trig` (тот V8, что делает
//! золото; граница сверки описана там). Карты травы читаются и разбираются в пуле потоков, травинки собираются одним потоком в порядке оглавления, пачек и
//! экземпляров — как у JS, так что результат от числа потоков не зависит.

use crate::error::Result;
use crate::js_math::{clamp, hypot, round};
use crate::js_trig;
use crate::meta_map::{self, GrassBatch};
use crate::parallel::parallel_map_with;
use crate::resource::Resource;

use super::World;

/// Файл типов, где лежат модели травинок всех пачек (`GRASS_TYPES` JS).
pub(super) const GRASS_TYPES: &str = "v_proc1";
/// Предел травинок одной сборки (`GRASS_LIMIT` JS): ближние первыми, сверх него — в отчёт.
pub(super) const GRASS_LIMIT: usize = 250_000;

/// Травинка места: экземпляр пачки и то, что о нём знает пачка.
#[derive(Debug, Clone, PartialEq)]
pub(super) struct Blade {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    /// Нормаль земли под травинкой.
    pub normal: [f64; 3],
    pub colour: [u8; 3],
    /// Хеш модели травинки.
    pub archetype: u32,
    /// Наклон к земле (`orient` пачки).
    pub orient: f64,
    pub scale: f64,
    pub lod_dist: u32,
    /// Расстояние до глаза кадра.
    pub distance: f64,
}

/// Вся трава места (`gatherGrass` JS): травинки, число карт травы в месте, сколько травинок дальше дальности и сколько отброшено потолком.
#[derive(Debug, Default)]
pub(super) struct Found {
    pub blades: Vec<Blade>,
    pub maps: u32,
    pub far: u64,
    pub cut: u64,
}

/// `Math.max` JS: нечисло побеждает (у `f64::max` оно пропадает).
fn js_max(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else {
        a.max(b)
    }
}

/// `Math.min` JS: нечисло побеждает.
fn js_min(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else {
        a.min(b)
    }
}

/// Расстояние по плоскости от точки до рамки (`boxGap` JS): внутри — ноль.
pub(super) fn box_gap(min: &[f64], max: &[f64], x: f64, y: f64) -> f64 {
    hypot(&[
        js_max(js_max(min[0] - x, 0.0), x - max[0]),
        js_max(js_max(min[1] - y, 0.0), y - max[1]),
    ])
}

/// Размер травинки (`bladeScale` JS): `ScaleRange` пачки от `x` до `y`, байт размера экземпляра (0…1) ведёт между ними.
fn blade_scale(batch: &GrassBatch, size: f64) -> f64 {
    batch.scale[0] + (batch.scale[1] - batch.scale[0]) * size
}

/// `ToInt32` JS: целая часть по модулю 2³², со знаком.
fn to_int32(value: f64) -> i32 {
    if !value.is_finite() {
        return 0;
    }
    value.trunc().rem_euclid(4_294_967_296.0) as u64 as u32 as i32
}

/// Поворот травинки вокруг вертикали (`bladeYaw` JS): из её места, чтобы сцена собиралась одинаково от раза к разу.
pub(super) fn blade_yaw(x: f64, y: f64) -> f64 {
    let a = to_int32(round(x * 100.0)).wrapping_mul(73_856_093);
    let b = to_int32(round(y * 100.0)).wrapping_mul(19_349_663);
    let hash = (a ^ b) as u32;
    (f64::from(hash) / 4_294_967_296.0) * std::f64::consts::PI * 2.0
}

/// `hypot(...) || 1` JS: ноль и нечисло дают единицу.
fn length_or_one(values: &[f64]) -> f64 {
    let size = hypot(values);
    if size == 0.0 || size.is_nan() {
        1.0
    } else {
        size
    }
}

/// Место травинки в осях игры (`bladePose` JS): матрица 3×4 — точка модели → мир с размером, поворот нормали 3×3. Верх модели смотрит по нормали экземпляра,
/// когда пачка просит наклон к земле; иначе — вверх.
pub(super) fn blade_pose(blade: &Blade) -> ([f64; 12], [f64; 9]) {
    let lean = if blade.orient > 0.0 {
        js_min(1.0, blade.orient)
    } else {
        0.0
    };
    let mut ux = blade.normal[0] * lean;
    let mut uy = blade.normal[1] * lean;
    let mut uz = 1.0 - lean + blade.normal[2] * lean;
    let size = length_or_one(&[ux, uy, uz]);
    ux /= size;
    uy /= size;
    uz /= size;
    let yaw = blade_yaw(blade.x, blade.y);
    let rx = js_trig::cos(yaw);
    let ry = js_trig::sin(yaw);
    let along = rx * ux + ry * uy;
    let mut sx = rx - ux * along;
    let mut sy = ry - uy * along;
    let mut sz = -uz * along;
    let flat = length_or_one(&[sx, sy, sz]);
    sx /= flat;
    sy /= flat;
    sz /= flat;
    // вперёд = верх × вбок
    let fx = uy * sz - uz * sy;
    let fy = uz * sx - ux * sz;
    let fz = ux * sy - uy * sx;
    let k = blade.scale;
    (
        [
            sx * k,
            fx * k,
            ux * k,
            blade.x,
            sy * k,
            fy * k,
            uy * k,
            blade.y,
            sz * k,
            fz * k,
            uz * k,
            blade.z,
        ],
        [sx, fx, ux, sy, fy, uy, sz, fz, uz],
    )
}

/// Нормали травинки (`bladeNormals` JS): нормаль земли под ней на все вершины.
pub(super) fn blade_normals(blade: &Blade, count: usize) -> Vec<f32> {
    let [nx, ny, nz] = blade.normal;
    let size = length_or_one(&[nx, ny, nz]);
    let normal = [(nx / size) as f32, (ny / size) as f32, (nz / size) as f32];
    let mut out = Vec::with_capacity(count * 3);
    for _ in 0..count {
        out.extend(normal);
    }
    out
}

/// Лист с обеих сторон при одной нормали (`bothSides` JS): к треугольникам добавлены они же в обратном обходе. Вершины те же, удваиваются только индексы.
pub(super) fn both_sides(indices: &[u32]) -> Vec<u32> {
    let mut out = vec![0u32; indices.len() * 2];
    out[..indices.len()].copy_from_slice(indices);
    let mut at = 0;
    while at + 2 < indices.len() {
        out[indices.len() + at] = indices[at];
        out[indices.len() + at + 1] = indices[at + 2];
        out[indices.len() + at + 2] = indices[at + 1];
        at += 3;
    }
    out
}

/// Цвета вершин травинки (`bladeColours` JS): цвет экземпляра с весом вершины — красным каналом второго цвета вершины модели; нет второго цвета — вес 1.
/// Цвет вершины — `1 + вес × (цвет экземпляра − 1)`: лист в сцене умножается на него, как в шейдере травы игры.
pub(super) fn blade_colours(colour: [u8; 3], count: usize, weights: Option<&Vec<f32>>) -> Vec<f32> {
    let mut out = vec![0f32; count * 4];
    for at in 0..count {
        let weight = weights.map_or(1.0, |list| clamp(f64::from(list[at * 4]), 0.0, 1.0));
        for part in 0..3 {
            out[at * 4 + part] =
                ((f64::from(colour[part]) / 255.0) * weight + (1.0 - weight)) as f32;
        }
        out[at * 4 + 3] = 1.0;
    }
    out
}

/// Имена карт травы оглавления (`grassMapNames` JS): карта, в имени которой есть `grass`.
fn grass_map_names(names: &[String]) -> Vec<&String> {
    names
        .iter()
        .filter(|name| name.ends_with(".ymap") && name.contains("grass"))
        .collect()
}

/// Список ужимается до ближних (`squeeze` JS): по расстоянию до глаза, равные — в прежнем порядке; отброшенные считаются.
fn squeeze(blades: &mut Vec<Blade>, cut: &mut u64, limit: usize) {
    blades.sort_by(|a, b| {
        a.distance
            .partial_cmp(&b.distance)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    *cut += (blades.len() - limit) as u64;
    blades.truncate(limit);
}

/// Травинки одной карты в месте и в дальности (`grassInReach` JS): в `blades`, в порядке пачек и экземпляров. Ответ — сколько травинок места дальше дальности.
fn grass_in_reach(
    res: &Resource,
    batches: &[GrassBatch],
    place: &Place,
    limit: usize,
    blades: &mut Vec<Blade>,
    cut: &mut u64,
) -> Result<u64> {
    let eye = place.eye;
    let mut far = 0u64;
    for batch in batches {
        if !(place.touches)(&batch.min, &batch.max) {
            continue;
        }
        let range = if batch.lod_dist == 0 {
            f64::INFINITY
        } else {
            f64::from(batch.lod_dist)
        };
        if box_gap(&batch.min, &batch.max, eye[0], eye[1]) > range {
            continue;
        }
        for item in 0..batch.count {
            let instance = meta_map::grass_instance_at(res, batch, item)?;
            if !(place.inside)(instance.x, instance.y) {
                continue;
            }
            let distance = hypot(&[
                instance.x - eye[0],
                instance.y - eye[1],
                instance.z - eye[2],
            ]);
            if distance > range {
                far += 1;
                continue;
            }
            blades.push(Blade {
                x: instance.x,
                y: instance.y,
                z: instance.z,
                normal: instance.normal,
                colour: instance.colour,
                archetype: batch.archetype,
                orient: batch.orient,
                scale: blade_scale(batch, instance.size),
                lod_dist: batch.lod_dist,
                distance,
            });
            // Круг в сотни метров — миллионы травинок: список ужимается до ближних, как только вдвое перерос потолок.
            if blades.len() > limit * 2 {
                squeeze(blades, cut, limit);
            }
        }
    }
    Ok(far)
}

/// Место для травы: глаз кадра в осях игры, лежит ли точка в месте (круг или план) и задевает ли рамка место.
pub(super) struct Place<'a> {
    pub eye: [f64; 3],
    pub inside: &'a (dyn Fn(f64, f64) -> bool + Sync),
    pub touches: &'a (dyn Fn(&[f64], &[f64]) -> bool + Sync),
}

/// Вся трава места (`gatherGrass` JS): карты травы из оглавления игры, чьи рамки задевают место, потом травинки в дальности; не больше `limit`.
pub(super) fn gather(world: &World, threads: usize, place: &Place, limit: usize) -> Result<Found> {
    let names = grass_map_names(world.source.names());
    // Чтение и разбор карт — в потоках; карта, чья рамка места не задевает, отпускается сразу. Нечитаемая карта — без травы из неё, как у JS.
    let maps: Vec<Option<(Resource, Vec<GrassBatch>)>> =
        parallel_map_with(threads, &names, |name| {
            let at = world.source.lookup(name)?;
            let bytes = world.read(&at)?;
            let res = Resource::parse(&bytes).ok()?;
            let batches = meta_map::read_grass_batches(&res).ok()?;
            if batches.is_empty() {
                return None;
            }
            let mut min = [f64::INFINITY; 2];
            let mut max = [f64::NEG_INFINITY; 2];
            for batch in &batches {
                for axis in 0..2 {
                    min[axis] = js_min(min[axis], batch.min[axis]);
                    max[axis] = js_max(max[axis], batch.max[axis]);
                }
            }
            (place.touches)(&min, &max).then_some((res, batches))
        });
    let mut found = Found::default();
    for (res, batches) in maps.into_iter().flatten() {
        found.maps += 1;
        found.far += grass_in_reach(
            &res,
            &batches,
            place,
            limit,
            &mut found.blades,
            &mut found.cut,
        )?;
    }
    if found.blades.len() > limit {
        squeeze(&mut found.blades, &mut found.cut, limit);
    }
    Ok(found)
}

#[cfg(test)]
mod tests;
