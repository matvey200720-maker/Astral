//! `Math.sin` и `Math.cos` так, как их считает V8 в Node: порт `fdlibm` (FreeBSD msun) из `src/base/ieee754.cc` V8 — те же коэффициенты, те же скобки.
//!
//! Нужен сборщику места мира: поворот травинки вокруг вертикали (`bladePose` в `apps/desktop/src/world-place-grass.js`) считается через синус и косинус, и золото
//! сверки (`fixtures/world-place/gold`) снято в Node. Системная `libm` Rust расходится с V8 в последнем бите, поэтому `f64::sin` здесь не годится.
//!
//! Граница сверки (см. `astral-recolor/src/grass.rs`, «Одинаковость с JS»): Node 24 (V8 13) считает по `fdlibm`, а Electron 43 (V8 15) расходится с ним у
//! нескольких процентов аргументов на последний бит `f64`. Здесь повторён Node — тот V8, что делает золото. Порт — копия того, что лежит в
//! `astral-recolor/src/grass.rs` (`mod v8`): `rage-res` от `astral-recolor` не зависит, а тот файл входит в отпечаток готового модуля `astral-rs`, и трогать его
//! ради общей функции — пересборка модуля. Область: `|x| ≤ 12` (дальше у `fdlibm` другая редукция аргумента; угол травинки — от 0 до 2π).

/* Эталон — `fdlibm`: коэффициенты и сравнения как в исходнике V8. */
#![allow(
    clippy::neg_cmp_op_on_partial_ord,
    clippy::excessive_precision,
    clippy::approx_constant
)]

/// Предел аргумента `sin`/`cos` этого порта.
pub const TRIG_LIMIT: f64 = 12.0;

#[inline]
fn high(x: f64) -> i32 {
    (x.to_bits() >> 32) as u32 as i32
}

#[inline]
fn with_words(high: u32, low: u32) -> f64 {
    f64::from_bits((u64::from(high) << 32) | u64::from(low))
}

const S1: f64 = -1.66666666666666324348e-01;
const S2: f64 = 8.33333333332248946124e-03;
const S3: f64 = -1.98412698298579493134e-04;
const S4: f64 = 2.75573137070700676789e-06;
const S5: f64 = -2.50507602534068634195e-08;
const S6: f64 = 1.58969099521155010221e-10;

const C1: f64 = 4.16666666666666019037e-02;
const C2: f64 = -1.38888888888741095749e-03;
const C3: f64 = 2.48015872894767294178e-05;
const C4: f64 = -2.75573143513906633035e-07;
const C5: f64 = 2.08757232129817482790e-09;
const C6: f64 = -1.13596475577881948265e-11;

/// `sin` на `[-π/4, π/4]` с хвостом `y` (`iy == 0` — хвоста нет).
fn kernel_sin(x: f64, y: f64, iy: i32) -> f64 {
    let ix = high(x) & 0x7fff_ffff;
    if ix < 0x3e40_0000 && (x as i32) == 0 {
        return x;
    }
    let z = x * x;
    let v = z * x;
    let r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
    if iy == 0 {
        x + v * (S1 + z * r)
    } else {
        x - ((z * (0.5 * y - v * r) - y) - v * S1)
    }
}

/// `cos` на `[-π/4, π/4]` с хвостом `y`.
fn kernel_cos(x: f64, y: f64) -> f64 {
    let ix = high(x) & 0x7fff_ffff;
    if ix < 0x3e40_0000 && (x as i32) == 0 {
        return 1.0;
    }
    let z = x * x;
    let r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
    if ix < 0x3fd3_3333 {
        1.0 - (0.5 * z - (z * r - x * y))
    } else {
        let qx = if ix > 0x3fe9_0000 {
            0.28125
        } else {
            with_words((ix - 0x0020_0000) as u32, 0)
        };
        let iz = 0.5 * z - qx;
        let a = 1.0 - qx;
        a - (iz - (z * r - x * y))
    }
}

const INVPIO2: f64 = 6.36619772367581382433e-01;
const PIO2_1: f64 = 1.57079632673412561417e+00;
const PIO2_1T: f64 = 6.07710050650619224932e-11;
const PIO2_2: f64 = 6.07710050630396597660e-11;
const PIO2_2T: f64 = 2.02226624879595063154e-21;
const PIO2_3: f64 = 2.02226624871116645580e-21;
const PIO2_3T: f64 = 8.47842766036889956997e-32;
/// Старшие слова `n·π/2`, `n = 1…8`.
const NPIO2_HW: [i32; 8] = [
    0x3ff9_21fb,
    0x4009_21fb,
    0x4012_d97c,
    0x4019_21fb,
    0x401f_6a7a,
    0x4022_d97c,
    0x4025_fdbb,
    0x4029_21fb,
];

/// Аргумент по модулю `π/2`: четверть `n` и остаток `y0 + y1` (`__ieee754_rem_pio2`, `|x| ≤ 12`).
fn rem_pio2(x: f64) -> (i32, f64, f64) {
    let hx = high(x);
    let ix = hx & 0x7fff_ffff;
    if ix <= 0x3fe9_21fb {
        return (0, x, 0.0);
    }
    if ix < 0x4002_d97c {
        return if hx > 0 {
            let mut z = x - PIO2_1;
            if ix != 0x3ff9_21fb {
                let y0 = z - PIO2_1T;
                (1, y0, (z - y0) - PIO2_1T)
            } else {
                z -= PIO2_2;
                let y0 = z - PIO2_2T;
                (1, y0, (z - y0) - PIO2_2T)
            }
        } else {
            let mut z = x + PIO2_1;
            if ix != 0x3ff9_21fb {
                let y0 = z + PIO2_1T;
                (-1, y0, (z - y0) + PIO2_1T)
            } else {
                z += PIO2_2;
                let y0 = z + PIO2_2T;
                (-1, y0, (z - y0) + PIO2_2T)
            }
        };
    }
    /* Среднего размера (до 2^19·π/2): четверть из `n`, редукция в три приёма по точности. */
    let t = x.abs();
    let n = (t * INVPIO2 + 0.5) as i32;
    let fnn = f64::from(n);
    let mut r = t - fnn * PIO2_1;
    let mut w = fnn * PIO2_1T;
    let mut y0;
    if n < 32 && ix != NPIO2_HW[(n - 1) as usize] {
        y0 = r - w;
    } else {
        let j = ix >> 20;
        y0 = r - w;
        let mut i = j - ((high(y0) >> 20) & 0x7ff);
        if i > 16 {
            let t2 = r;
            w = fnn * PIO2_2;
            r = t2 - w;
            w = fnn * PIO2_2T - ((t2 - r) - w);
            y0 = r - w;
            i = j - ((high(y0) >> 20) & 0x7ff);
            if i > 49 {
                let t3 = r;
                w = fnn * PIO2_3;
                r = t3 - w;
                w = fnn * PIO2_3T - ((t3 - r) - w);
                y0 = r - w;
            }
        }
    }
    let y1 = (r - y0) - w;
    if hx < 0 {
        (-n, -y0, -y1)
    } else {
        (n, y0, y1)
    }
}

/// `Math.sin`; вне `|x| ≤ 12` и для нечисла — `NaN` (область порта).
pub fn sin(x: f64) -> f64 {
    if !(x.abs() <= TRIG_LIMIT) {
        return f64::NAN;
    }
    let ix = high(x) & 0x7fff_ffff;
    if ix <= 0x3fe9_21fb {
        return kernel_sin(x, 0.0, 0);
    }
    let (n, y0, y1) = rem_pio2(x);
    match n & 3 {
        0 => kernel_sin(y0, y1, 1),
        1 => kernel_cos(y0, y1),
        2 => -kernel_sin(y0, y1, 1),
        _ => -kernel_cos(y0, y1),
    }
}

/// `Math.cos`; вне `|x| ≤ 12` и для нечисла — `NaN`.
pub fn cos(x: f64) -> f64 {
    if !(x.abs() <= TRIG_LIMIT) {
        return f64::NAN;
    }
    let ix = high(x) & 0x7fff_ffff;
    if ix <= 0x3fe9_21fb {
        return kernel_cos(x, 0.0);
    }
    let (n, y0, y1) = rem_pio2(x);
    match n & 3 {
        0 => kernel_cos(y0, y1),
        1 => -kernel_sin(y0, y1, 1),
        2 => -kernel_cos(y0, y1),
        _ => kernel_sin(y0, y1, 1),
    }
}

#[cfg(test)]
mod tests;
