//! Чтение `bloodfx.dat`: версия, четыре таблицы «часть тела × класс оружия» и
//! два списка записей отверстий (входных и выходных).
//!
//! Окну нужны три числа: версия, число обычных входных записей и число обычных
//! выходных. Читается терпимо, как `packages/bloodfx/document.js`: строки вне секций,
//! чужие секции и потерянный `_END` пропускаются с записью в `foreign` (09.12.2026:
//! чужой bloodfx.dat в update.rpf игрока с одной лишней строкой ронял всю вкладку), а
//! отказ остаётся там, где данных нет — таблица не той формы, нет обязательной секции,
//! пустой и слишком длинный файл. Модуль чистый: диска не касается, ничего не пишет.

use std::{collections::HashMap, fmt};

use crate::{
    error::{EngineError, Result},
    readers::js_text::{is_js_space, js_trim, utf16_len},
};

/// Разбирает текст `bloodfx.dat`.
pub fn parse(input: &str) -> Result<BloodFxSummary> {
    precheck(input)?;
    let summary = read_summary(input)?;
    Ok(summary)
}

/// Описывает публичную структуру по списку «поле => тип»: все поля открыты.
macro_rules! open_record {
    (
        $(#[$meta:meta])*
        $name:ident { $($field:ident => $ty:ty;)+ }
    ) => {
        $(#[$meta])*
        pub struct $name {
            $(pub $field: $ty,)+
        }
    };
}

open_record! {
    /// Что окно получает от файла.
    #[derive(Debug, Clone, PartialEq, Eq)]
    BloodFxSummary {
        version => String;
        entry => usize;
        exit => usize;
        irregular => Vec<IrregularRecord>;
        foreign => Vec<Foreign>;
    }
}

open_record! {
    /// Запись «не того вида»: разбор её не роняет, но запоминает.
    #[derive(Debug, Clone, PartialEq, Eq)]
    IrregularRecord {
        section => &'static str;
        id => String;
        line => usize;
        fields => usize;
        problem => String;
    }
}

/// Что за место файла не читается.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ForeignKind {
    /// Строка вне секций: комментарий `//` или `;`, `end`, лишняя версия, мусор.
    Outside,
    /// `ИМЯ_END` без своей открытой секции.
    StrayEnd,
    /// Секция, которой в bloodfx.dat игры нет: всё внутри пропущено.
    Unknown,
    /// Известная секция не закрыта до следующей или до конца файла: прочитана до этого места.
    Unclosed,
    /// Известная секция встретилась второй раз: правки лягут во вторую.
    Duplicate,
    /// Номера версии в файле нет.
    NoVersion,
}

open_record! {
    /// Место файла, которое не читается, но и не роняет разбор. `line` — номер строки с нуля;
    /// `lines` — сколько значимых строк пропущено (для `Outside`, `StrayEnd` и `Unknown`).
    #[derive(Debug, Clone, PartialEq, Eq)]
    Foreign {
        kind => ForeignKind;
        line => usize;
        name => String;
        lines => usize;
    }
}

impl Foreign {
    fn new(kind: ForeignKind, line: usize, name: &str, lines: usize) -> Self {
        Foreign {
            kind,
            line,
            name: name.to_owned(),
            lines,
        }
    }
}

/// Предел длины текста в единицах UTF-16.
const MAX_UNITS: usize = 4 << 20;

/// Столбцов у обычной записи отверстия.
const HOLE_COLUMNS: usize = 43;

/// Сколько из `SECTION_NAMES` — таблицы.
const TABLE_COUNT: usize = 4;

/// Полное имя секции: общая приставка и хвост.
macro_rules! section {
    ($tail:ident) => {
        concat!("BLOODFX_", stringify!($tail))
    };
}

/// Полные имена известных секций: сначала четыре таблицы (в порядке проверки наличия),
/// затем два списка записей — входные и выходные.
const SECTION_NAMES: [&str; 6] = [
    section!(TABLE_ALIVE),
    section!(TABLE_DEAD),
    section!(TABLE_ALIVE_MP),
    section!(TABLE_DEAD_MP),
    section!(ENTRY_INFO),
    section!(EXIT_INFO),
];

/// Части тела: порядок строк каждой таблицы.
const BODY_PARTS: &str = "BUTTOCKS THIGH_LEFT SHIN_LEFT FOOT_LEFT THIGH_RIGHT SHIN_RIGHT \
FOOT_RIGHT SPINE0 SPINE1 SPINE2 SPINE3 CLAVICLE_LEFT UPPER_ARM_LEFT LOWER_ARM_LEFT HAND_LEFT \
CLAVICLE_RIGHT UPPER_ARM_RIGHT LOWER_ARM_RIGHT HAND_RIGHT NECK HEAD ANIMAL_DEFAULT";

/// Столбец записи, где должно стоять имя эффекта.
fn is_effect_name_column(column: usize) -> bool {
    matches!(column, 34..=37 | 40..=42)
}

/// Причина отказа; `Display` — текст для человека, как его показывает окно.
enum Refusal<'a> {
    Empty,
    Oversized,
    Absent(&'a str),
    TableRows {
        label: &'a str,
        found: usize,
    },
    TableRowName {
        label: &'a str,
        at: usize,
        found: &'a str,
        expected: &'a str,
    },
    TableColumns {
        label: &'a str,
        part: &'a str,
        found: usize,
    },
}

impl fmt::Display for Refusal<'_> {
    fn fmt(&self, out: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Refusal::Empty => out.write_str("bloodfx.dat пуст."),
            Refusal::Oversized => out.write_str("bloodfx.dat превышает 4 МБ."),
            Refusal::Absent(name) => write!(out, "В bloodfx.dat нет секции {name}."),
            Refusal::TableRows { label, found } => {
                write!(out, "{label}: ожидается 22 строк, найдено {found}.")
            }
            Refusal::TableRowName {
                label,
                at,
                found,
                expected,
            } => write!(out, "{label}: строка {at} — {found}, ожидается {expected}."),
            Refusal::TableColumns { label, part, found } => write!(
                out,
                "{label}/{part}: ожидается 24 или 25 колонок, найдено {found}."
            ),
        }
    }
}

impl From<Refusal<'_>> for EngineError {
    fn from(why: Refusal<'_>) -> Self {
        EngineError::invalid_data(why.to_string())
    }
}

type Outcome<'a, T> = std::result::Result<T, Refusal<'a>>;

/// Какая из известных секций: номер в `SECTION_NAMES`.
#[derive(Clone, Copy)]
struct Slot(usize);

impl Slot {
    fn named(name: &str) -> Option<Slot> {
        SECTION_NAMES
            .iter()
            .position(|known| *known == name)
            .map(Slot)
    }

    fn label(self) -> &'static str {
        SECTION_NAMES[self.0]
    }

    /// Таблица это или список записей, и номер в своём наборе.
    fn kind(self) -> Kind {
        match self.0.checked_sub(TABLE_COUNT) {
            None => Kind::Table(self.0),
            Some(n) => Kind::Holes(n),
        }
    }
}

/// Род секции с номером в своём наборе (0 — входные записи, 1 — выходные).
enum Kind {
    Table(usize),
    Holes(usize),
}

/// Какой край секции обозначает строка-маркер.
#[derive(Clone, Copy)]
enum Edge {
    Start,
    End,
}

/// Окончания маркеров; начало проверяется раньше конца.
const EDGES: [(&str, Edge); 2] = [("_START", Edge::Start), ("_END", Edge::End)];

/// `ИМЯ_START` или `ИМЯ_END`: имя непустое и состоит из заглавных ASCII, цифр и `_`.
fn marker(line: &str) -> Option<(Edge, &str)> {
    let well_formed = |stem: &str| {
        !stem.is_empty()
            && stem
                .bytes()
                .all(|b| matches!(b, b'A'..=b'Z' | b'0'..=b'9' | b'_'))
    };
    EDGES
        .iter()
        .find_map(|(suffix, edge)| line.strip_suffix(suffix).map(|stem| (*edge, stem)))
        .filter(|(_, stem)| well_formed(stem))
}

/// Версия: цифры, точка, цифры (только ASCII, с обеих сторон точки).
fn is_version(text: &str) -> bool {
    let lead = text.bytes().take_while(u8::is_ascii_digit).count();
    let fraction = text[lead..].strip_prefix('.');
    lead > 0 && fraction.is_some_and(|f| !f.is_empty() && f.bytes().all(|b| b.is_ascii_digit()))
}

/// Столбец начинается как число: необязательный знак и ASCII-цифра.
fn looks_numeric(column: &str) -> bool {
    match column.as_bytes() {
        [b'+' | b'-', first, ..] | [first, ..] => first.is_ascii_digit(),
        [] => false,
    }
}

/// Значимые строки файла — не пустые и не комментарии, обрезанные по краям, с номерами
/// среди всех строк. Файл режется по LF; один CR на конце строки отбрасывается, а
/// завершающий LF пустой строки не порождает.
fn significant_lines(text: &str) -> impl Iterator<Item = (usize, &str)> {
    text.strip_suffix('\n')
        .unwrap_or(text)
        .split('\n')
        .map(|line| line.strip_suffix('\r').unwrap_or(line))
        .enumerate()
        .map(|(number, line)| (number, js_trim(line)))
        .filter(|(_, line)| !line.is_empty() && !line.starts_with('#'))
}

/// Строка внутри секции: номер строки файла и её столбцы.
struct Row<'t>(usize, Vec<&'t str>);

impl<'t> Row<'t> {
    fn line(&self) -> usize {
        self.0
    }

    fn cells(&self) -> &[&'t str] {
        &self.1
    }

    /// Первый столбец — номер записи или имя части тела.
    fn id(&self) -> &'t str {
        self.1[0]
    }
}

/// Секция, которую проход сейчас читает. `slot` пуст у чужой секции: её строки только считаются.
struct Open<'t> {
    slot: Option<Slot>,
    name: &'t str,
    line: usize,
    rows: Vec<Row<'t>>,
    seen: usize,
}

impl<'t> Open<'t> {
    fn start(line: usize, name: &'t str) -> Self {
        Open {
            slot: Slot::named(name),
            name,
            line,
            rows: Vec::new(),
            seen: 1,
        }
    }
}

/// Итог секции записей: сколько обычных и какие нерегулярные.
type HoleVerdict = (usize, Vec<IrregularRecord>);

/// Таблица: 22 строки, имена частей тела по порядку, 24 или 25 столбцов после имени.
fn check_table<'t>(label: &'static str, rows: &[Row<'t>]) -> Outcome<'t, ()> {
    let parts = BODY_PARTS.split(' ');
    if rows.len() != parts.clone().count() {
        return Err(Refusal::TableRows {
            label,
            found: rows.len(),
        });
    }
    for (at, (row, expected)) in rows.iter().zip(parts).enumerate() {
        match (row.id() == expected, row.cells().len() - 1) {
            (false, _) => {
                return Err(Refusal::TableRowName {
                    label,
                    at,
                    found: row.id(),
                    expected,
                })
            }
            (true, 24 | 25) => {}
            (true, found) => {
                return Err(Refusal::TableColumns {
                    label,
                    part: expected,
                    found,
                })
            }
        }
    }
    Ok(())
}

/// Первая сработавшая причина, по которой запись нерегулярна.
fn irregularity(row: &Row, id_counts: &HashMap<&str, usize>) -> Option<String> {
    let checks: [&dyn Fn() -> Option<String>; 3] = [
        &|| {
            let found = row.cells().len();
            (found != HOLE_COLUMNS)
                .then(|| format!("ожидается {HOLE_COLUMNS} полей, найдено {found}"))
        },
        &|| {
            let numeric = |&column: &usize| looks_numeric(row.cells()[column]);
            (0..HOLE_COLUMNS)
                .filter(|column| is_effect_name_column(*column))
                .find(numeric)
                .map(|column| format!("колонка {column} должна содержать имя эффекта"))
        },
        &|| (id_counts[row.id()] > 1).then(|| "номер записи встречается дважды".to_string()),
    ];
    checks.iter().find_map(|check| check())
}

fn judge_holes(label: &'static str, rows: &[Row]) -> HoleVerdict {
    let mut id_counts: HashMap<&str, usize> = HashMap::new();
    for row in rows {
        *id_counts.entry(row.id()).or_default() += 1;
    }
    let odd: Vec<IrregularRecord> = rows
        .iter()
        .filter_map(|row| {
            let problem = irregularity(row, &id_counts)?;
            Some(IrregularRecord {
                section: label,
                id: row.id().to_string(),
                line: row.line(),
                fields: row.cells().len(),
                problem,
            })
        })
        .collect();
    (rows.len() - odd.len(), odd)
}

/// Проход по значимым строкам: версия вне секций, потом секции одна за другой.
struct Pass<'t> {
    version: Option<&'t str>,
    open: Option<Open<'t>>,
    foreign: Vec<Foreign>,
    tables_seen: [bool; TABLE_COUNT],
    verdicts: [Option<HoleVerdict>; 2],
}

impl<'t> Pass<'t> {
    fn new() -> Self {
        Pass {
            version: None,
            open: None,
            foreign: Vec::new(),
            tables_seen: [false; TABLE_COUNT],
            verdicts: [None, None],
        }
    }

    fn skip(&mut self, kind: ForeignKind, line: usize, name: &str, lines: usize) {
        self.foreign.push(Foreign::new(kind, line, name, lines));
    }

    /// Закрывает открытую секцию (если есть): `explicit` — её закрыл свой `_END`.
    /// Таблица не той формы — отказ, как и раньше.
    fn close(&mut self, explicit: bool) -> Outcome<'t, ()> {
        let Some(open) = self.open.take() else {
            return Ok(());
        };
        let Some(slot) = open.slot else {
            self.skip(ForeignKind::Unknown, open.line, open.name, open.seen);
            return Ok(());
        };
        if !explicit {
            self.skip(ForeignKind::Unclosed, open.line, open.name, 0);
        }
        let repeated = match slot.kind() {
            Kind::Table(n) => {
                check_table(slot.label(), &open.rows)?;
                std::mem::replace(&mut self.tables_seen[n], true)
            }
            Kind::Holes(n) => {
                let was = self.verdicts[n].is_some();
                self.verdicts[n] = Some(judge_holes(slot.label(), &open.rows));
                was
            }
        };
        if repeated {
            self.skip(ForeignKind::Duplicate, open.line, open.name, 0);
        }
        Ok(())
    }

    /// Одна значимая строка файла.
    fn feed(&mut self, number: usize, text: &'t str) -> Outcome<'t, ()> {
        let mark = marker(text);
        if let Some((Edge::Start, name)) = mark {
            self.close(false)?;
            self.open = Some(Open::start(number, name));
            return Ok(());
        }
        if let (Some((Edge::End, name)), Some(open)) = (mark, self.open.as_mut()) {
            if open.name == name {
                open.seen += 1;
                return self.close(true);
            }
        }
        match (self.open.as_mut(), mark) {
            (Some(open), _) if open.slot.is_none() => open.seen += 1,
            (Some(_), Some((_, name))) => self.skip(ForeignKind::StrayEnd, number, name, 1),
            (Some(open), None) => {
                let cells = text.split(is_js_space).filter(|c| !c.is_empty());
                open.rows.push(Row(number, cells.collect()));
            }
            (None, Some((_, name))) => self.skip(ForeignKind::StrayEnd, number, name, 1),
            (None, None) if self.version.is_none() && is_version(text) => {
                self.version = Some(text);
            }
            (None, None) => self.skip(ForeignKind::Outside, number, "", 1),
        }
        Ok(())
    }

    /// Сводка из прочитанного: все таблицы и обе секции записей обязаны быть.
    fn finish(mut self) -> Outcome<'t, BloodFxSummary> {
        self.close(false)?;
        if self.version.is_none() {
            self.skip(ForeignKind::NoVersion, 0, "", 0);
        }
        let missing_table = SECTION_NAMES
            .iter()
            .zip(self.tables_seen)
            .find_map(|(name, seen)| (!seen).then_some(*name));
        if let Some(name) = missing_table {
            return Err(Refusal::Absent(name));
        }
        let [entry, exit] = self.verdicts;
        let (entry_count, entry_odd) = entry.ok_or(Refusal::Absent(SECTION_NAMES[TABLE_COUNT]))?;
        let (exit_count, exit_odd) = exit.ok_or(Refusal::Absent(SECTION_NAMES[TABLE_COUNT + 1]))?;
        let mut irregular: Vec<IrregularRecord> = entry_odd.into_iter().chain(exit_odd).collect();
        irregular.sort_by_key(|record| record.line);
        self.foreign.sort_by_key(|item| item.line);
        Ok(BloodFxSummary {
            version: self.version.unwrap_or("").to_string(),
            entry: entry_count,
            exit: exit_count,
            irregular,
            foreign: self.foreign,
        })
    }
}

/// Проверки текста целиком: пустой — раньше слишком длинного.
fn precheck(input: &str) -> Outcome<'static, ()> {
    if js_trim(input).is_empty() {
        Err(Refusal::Empty)
    } else if utf16_len(input) > MAX_UNITS {
        Err(Refusal::Oversized)
    } else {
        Ok(())
    }
}

/// Построчный проход.
fn read_summary(input: &str) -> Outcome<'_, BloodFxSummary> {
    let mut pass = Pass::new();
    for (number, text) in significant_lines(input) {
        pass.feed(number, text)?;
    }
    pass.finish()
}

#[cfg(test)]
mod tests;
