//! `tree-garland`: гирлянда на дереве — модель игры `.ydr` или `.yft` по запросу мастерской.
//!
//! Новая геометрия и лист цветов встают в модель теми же шагами, что украшение столба фонаря (`lamp_pole`):
//! шейдеры `default` и `emissive`, по геометрии на уровень high/medium/low и роль body/glow и рост рамки. Маски
//! моделей, в отличие от столба, не переписываются: гирлянда встаёт только в модель основного прохода. Своё здесь — приём обеих раскладок (у `.ydr` модель — сам корень), предел высоты под высокие деревья и
//! конец записи `.ydr`: «голова» рисовалки, размеры блоков моделей и записи листов.

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use rage_res::resource::{Resource, VERSION_DRAWABLE, VERSION_FRAGMENT};
use rage_res::resource_graph::{self as rg, Segment};
use rage_res::{hash, meta_graph};
use serde_json::{json, Value};

use super::fresh_dirs::FreshDirs;
use super::lamp_pole::{Bench, Decoration, Level, Part, Role, Sheet};
use super::{restyle_model, shop, split, split_heads, Command};
use crate::args::Options;
use crate::error::{EngineError, Result};
use crate::paths;
use crate::progress::Progress;

mod limits {
    pub const REQUEST: usize = 32 << 20;
    pub const MODEL: usize = 64 << 20;
    pub const PARTS: usize = 6;
    pub const PART_VERTICES: (usize, usize) = (3, 16_000);
    pub const VERTICES: usize = 64_000;
    /// Самые высокие деревья игры — десятки метров от начала модели.
    pub const REACH: f32 = 120.0;
    pub const GLOW: f64 = 64.0;
    pub const SHEET_PREFIX: &str = "astral_tree_";
    pub const SHEET_TAIL: (usize, usize) = (1, 40);
    pub const FORMAT: &str = "astral.tree-garland";
}

fn fail(text: impl AsRef<str>) -> EngineError {
    EngineError::invalid_data(format!("tree-garland: {}", text.as_ref()))
}

fn ensure(holds: bool, text: &str) -> Result<()> {
    if holds {
        Ok(())
    } else {
        Err(fail(text))
    }
}

/// Разобранный и проверенный запрос.
struct Job {
    model: PathBuf,
    extension: &'static str,
    decoration: Decoration,
}

fn extension_of(path: &Path) -> Result<&'static str> {
    let ending = path
        .extension()
        .map(|ending| ending.to_string_lossy().to_lowercase());
    match ending.as_deref() {
        Some("ydr") => Ok(".ydr"),
        Some("yft") => Ok(".yft"),
        _ => Err(fail("модель — .ydr или .yft.")),
    }
}

fn sheet_name_fits(name: &str) -> bool {
    let (shortest, longest) = limits::SHEET_TAIL;
    name.strip_prefix(limits::SHEET_PREFIX).is_some_and(|tail| {
        (shortest..=longest).contains(&tail.len())
            && tail
                .bytes()
                .all(|byte| matches!(byte, b'a'..=b'z' | b'0'..=b'9' | b'_'))
    })
}

fn text<'a>(node: &'a Value, key: &str) -> &'a str {
    node[key].as_str().unwrap_or_default()
}

fn sheet_of(node: &Value) -> Result<Sheet> {
    let name = text(node, "name").trim().to_owned();
    ensure(sheet_name_fits(&name), "имя листа — astral_tree_*.")?;
    Ok(Sheet {
        dds: paths::existing_file(text(node, "dds"), &[".dds"])?,
        sha: text(node, "sha256").to_owned(),
        name,
    })
}

/// Числа массива: каждое — в пределах.
fn numbers(node: &Value, key: &str, (low, high): (f32, f32)) -> Result<Vec<f32>> {
    node[key]
        .as_array()
        .ok_or_else(|| fail(format!("{key} — не массив.")))?
        .iter()
        .map(|item| {
            item.as_f64()
                .map(|wide| wide as f32)
                .filter(|value| (low..=high).contains(value))
                .ok_or_else(|| fail(format!("{key} — не числа в пределах.")))
        })
        .collect()
}

fn part_of(node: &Value) -> Result<Part> {
    let level = Level::parse(text(node, "lod"));
    let role = Role::parse(text(node, "role"));
    let (level, role) = level
        .zip(role)
        .ok_or_else(|| fail("часть — уровень high/medium/low и роль body/glow."))?;
    let positions = numbers(node, "positions", (-limits::REACH, limits::REACH))?;
    let normals = numbers(node, "normals", (-1.01, 1.01))?;
    let uvs = numbers(node, "uvs", (0.0, 1.0))?;
    let count = positions.len() / 3;
    let (fewest, most) = limits::PART_VERTICES;
    ensure(
        positions.len() % 3 == 0
            && (fewest..=most).contains(&count)
            && normals.len() == 3 * count
            && uvs.len() == 2 * count,
        "у части сломаны массивы вершин.",
    )?;
    let indices = node["indices"]
        .as_array()
        .ok_or_else(|| fail("индексы — не массив."))?
        .iter()
        .map(|item| {
            item.as_u64()
                .filter(|&at| at < count as u64)
                .and_then(|at| u16::try_from(at).ok())
                .ok_or_else(|| fail("индекс вне вершин."))
        })
        .collect::<Result<Vec<u16>>>()?;
    ensure(
        indices.len() >= 3 && indices.len() % 3 == 0,
        "индексы — не треугольники.",
    )?;
    Ok(Part {
        level,
        role,
        positions,
        normals,
        uvs,
        indices,
    })
}

fn decoration_of(node: &Value) -> Result<Decoration> {
    let sheet = sheet_of(&node["texture"])?;
    let glow = node["glow"].as_f64().unwrap_or(0.0);
    ensure((0.0..=limits::GLOW).contains(&glow), "свечение — от 0 до 64.")?;
    let bone = u8::try_from(node["bone"].as_u64().unwrap_or(0))
        .map_err(|_| fail("кость вне 0–255."))?;
    let parts = match node["parts"].as_array() {
        Some(list) => list.iter().map(part_of).collect::<Result<Vec<_>>>()?,
        None => Vec::new(),
    };
    ensure(
        (1..=limits::PARTS).contains(&parts.len()),
        "гирлянда — от 1 до 6 частей.",
    )?;
    let mut taken = HashSet::new();
    ensure(
        parts
            .iter()
            .all(|part| taken.insert((part.level, part.role))),
        "часть с таким уровнем и ролью уже есть.",
    )?;
    ensure(
        parts.iter().any(|part| part.level == Level::High),
        "нет части уровня high.",
    )?;
    let total: usize = parts.iter().map(|part| part.positions.len() / 3).sum();
    ensure(total <= limits::VERTICES, "вершин гирлянды больше 64000.")?;
    Ok(Decoration {
        sheet,
        glow: glow as f32,
        bone,
        parts,
    })
}

fn load(argument: &str) -> Result<Job> {
    let raw = fs::read(paths::existing_file(argument, &[".json"])?)?;
    ensure(
        (1..=limits::REQUEST).contains(&raw.len()),
        "запрос от 1 байта до 32 МБ.",
    )?;
    let body: Value = serde_json::from_slice(&raw).map_err(|_| fail("запрос не читается."))?;
    ensure(
        body["format"].as_str() == Some(limits::FORMAT) && body["version"].as_u64() == Some(1),
        "неизвестный формат запроса.",
    )?;
    let model = paths::existing_file(text(&body, "model"), &[".ydr", ".yft"])?;
    Ok(Job {
        extension: extension_of(&model)?,
        model,
        decoration: decoration_of(&body["decorations"])?,
    })
}

/// Опорные блоки модели: у `.yft` — как у столба, у `.ydr` модель — сам корень.
fn bench_of(raw: &[u8], extension: &str) -> Result<Bench> {
    let resource = Resource::parse(raw)?;
    let wanted = if extension == ".yft" {
        VERSION_FRAGMENT
    } else {
        VERSION_DRAWABLE
    };
    ensure(
        resource.version() == wanted,
        "файл не той раскладки, что его расширение.",
    )?;
    let graph = rg::scan(&resource)?;
    if extension == ".yft" {
        return Bench::from_graph(graph);
    }
    let root = graph.root().ok_or_else(|| fail("у модели нет корня."))?;
    let group = split::pointer_block(&graph, root, 0x10)
        .ok_or_else(|| fail("у модели нет группы шейдеров."))?;
    Ok(Bench {
        graph,
        root,
        drawable: root,
        group,
    })
}

/// Конец записи `.ydr`: «голова» рисовалки и размеры блоков моделей, записи листов, лишнее вон.
fn finish_drawable(bench: Bench, sheet: &str) -> Result<Vec<u8>> {
    let Bench {
        mut graph, root, ..
    } = bench;
    split_heads::write_drawable_heads(&mut graph, root, split_heads::YDR_HEAD)?;
    split_heads::write_models_sizes(&mut graph, root)?;
    restyle_model::repoint_records(&mut graph, root, sheet)?;
    restyle_model::relay_textures(&mut graph)?;
    let trimmed = rg::drop_unreferenced_graphics(&graph)?;
    let [system, graphics] =
        [Segment::System, Segment::Graphics].map(|part| rg::identity_order(&trimmed, part));
    Ok(rg::rebuild_with(
        &trimmed,
        &system,
        &graphics,
        &meta_graph::deflate_body,
    )?)
}

/// Гирлянда в байты модели: новые байты и сводка по уровням. Прежние кости и листы остаются.
fn dress(raw: &[u8], extension: &str, deco: &Decoration) -> Result<(Vec<u8>, Value)> {
    let mut bench = bench_of(raw, extension)?;
    let bones = bench.bone_count()?;
    let known = bench.sheet_objects()?;
    let sheet = deco.sheet.name.as_str();
    ensure(
        !known.iter().any(|(name, _)| name.to_lowercase() == sheet),
        "у модели уже есть этот лист гирлянды.",
    )?;
    bench.insert_sheet(0, deco.sheet.texture()?)?;
    // не `decorate` + `stamp_masks` столба: у дерева есть теневые копии ствола и кроны, их маски не трогать
    let placed = bench.decorate_drawn(deco)?;
    ensure(
        placed.report.contains_key(Level::High.key()),
        "у модели нет ближнего уровня для гирлянды.",
    )?;
    if let Some((low, high)) = placed.reach {
        bench.grow_frame(low, high)?;
    }
    let bytes = if extension == ".yft" {
        bench.finish(Some(sheet))?
    } else {
        finish_drawable(bench, sheet)?
    };
    // Результат перечитывается до записи: кости прежние, листов не меньше «было плюс гирлянда».
    let again = bench_of(&bytes, extension)?;
    ensure(
        again.bone_count()? == bones && again.sheet_objects()?.len() > known.len(),
        "после сборки скелет или листы другие.",
    )?;
    let semantic = json!({
        "semanticReopen": true,
        "bones": bones,
        "textures": [sheet],
        "decorated": Value::Object(placed.report),
    });
    Ok((bytes, semantic))
}

fn tree_garland(options: &Options, _progress: &Progress) -> Result<Value> {
    let job = load(options.required("input")?)?;
    // Папка выхода создаётся раньше проверок модели; отказ убирает созданное, пока оно пусто.
    let created = FreshDirs::beside(options.required("output"));
    let output = paths::output_file(options.required("output")?, &[job.extension])?;
    let raw = fs::read(&job.model)?;
    ensure(
        (1..=limits::MODEL).contains(&raw.len()),
        "модель пустая или больше 64 МБ.",
    )?;
    let (bytes, semantic) = dress(&raw, job.extension, &job.decoration)?;
    shop::write_atomic(&output, &bytes)?;
    created.keep();
    let file = output
        .file_name()
        .map_or_else(String::new, |name| name.to_string_lossy().into_owned());
    Ok(json!({
        "file": file,
        "bytes": bytes.len(),
        "sha256": hash::sha256_hex(&bytes),
        "semantic": semantic,
    }))
}

pub const COMMANDS: &[Command] = &[Command::new("tree-garland", tree_garland)];

#[cfg(test)]
mod tests {
    use super::*;

    fn part(lod: &str, role: &str) -> Value {
        json!({
            "lod": lod, "role": role,
            "positions": [0.0, 0.0, 30.5, 1.0, 0.0, 41.0, 0.0, 1.0, 55.0],
            "normals": [0, 0, 1, 0, 0, 1, 0, 0, 1],
            "uvs": [0.1, 0.1, 0.2, 0.2, 0.3, 0.3],
            "indices": [0, 1, 2],
        })
    }

    #[test]
    fn parts_reach_tall_trees_and_refuse_broken_arrays() {
        let found = part_of(&part("high", "glow")).expect("часть высотой 55 м");
        assert_eq!(found.positions.len(), 9);
        for (key, bad) in [
            ("positions", json!([0.0, 0.0, 130.0, 0, 0, 0, 0, 0, 0])),
            ("indices", json!([0, 1, 3])),
            ("indices", json!([0, 1])),
            ("uvs", json!([0.1, 0.1])),
            ("lod", json!("vlow")),
            ("role", json!("wire")),
        ] {
            let mut broken = part("high", "glow");
            broken[key] = bad;
            assert!(part_of(&broken).is_err(), "{key}");
        }
    }

    #[test]
    fn sheet_names_are_tree_only() {
        assert!(sheet_name_fits("astral_tree_0a1b2c"));
        for name in ["astral_pole_decor", "astral_tree_", "astral_tree_A", "tree_x"] {
            assert!(!sheet_name_fits(name), "{name}");
        }
    }

    #[test]
    fn model_extension_decides_the_layout() {
        assert_eq!(extension_of(Path::new("a.YDR")).unwrap(), ".ydr");
        assert_eq!(extension_of(Path::new("a.yft")).unwrap(), ".yft");
        assert!(extension_of(Path::new("a.ydd")).is_err());
    }
}
