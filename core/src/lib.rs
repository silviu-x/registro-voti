//! WASM bridge for the web app. Grade parsing, averages and subject names come
//! from the Android core, so this needs the Android repository checked out as
//! ../../android (path coupling of the spike).
use serde::Deserialize;
use serde_json::{json, Value};

#[allow(dead_code)]
#[path = "../../../android/core/src/badges.rs"]
mod badges;
#[allow(dead_code)]
#[path = "../../../android/core/src/book.rs"]
mod book;
#[allow(dead_code)]
#[path = "../../../android/core/src/report.rs"]
mod report;
#[allow(dead_code)]
#[path = "../../../android/core/src/scan.rs"]
mod scan;

use book::Mode;
use report::Totals;

type Result<T> = std::result::Result<T, String>;

#[derive(Deserialize)]
struct Grade {
    subject: String,
    #[serde(deserialize_with = "nan_from_null")]
    value: f64,
}

/// JSON has no NaN, so JavaScript sends it as null.
fn nan_from_null<'de, D: serde::Deserializer<'de>>(d: D) -> std::result::Result<f64, D::Error> {
    Ok(Option::<f64>::deserialize(d)?.unwrap_or(f64::NAN))
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase")]
enum Request {
    Parse {
        raw: String,
    },
    Average {
        grades: Vec<Grade>,
        mode: Mode,
    },
    Running {
        grades: Vec<Grade>,
        mode: Mode,
    },
    Needed {
        grades: Vec<Grade>,
        mode: Mode,
        general: bool,
        subject: String,
        target: f64,
        count: f64,
    },
    Key {
        name: String,
    },
    Resolve {
        name: String,
        names: Vec<String>,
    },
}

/// Android's `Totals::needed` rounds up to a quarter, but the web shows the raw value.
fn needed(
    grades: &[Grade],
    mode: Mode,
    general: bool,
    subject: &str,
    target: f64,
    count: f64,
) -> f64 {
    // First-seen order, like the JavaScript Map, so half-cent ties round the same way.
    let mut subjects: Vec<(&str, f64, f64)> = Vec::new();
    for g in grades {
        match subjects.iter_mut().find(|s| s.0 == g.subject) {
            Some(s) => {
                s.1 += g.value;
                s.2 += 1.0;
            }
            None => subjects.push((&g.subject, g.value, 1.0)),
        }
    }
    let (sum, n) = subjects
        .iter()
        .find(|s| s.0 == subject)
        .map_or((0.0, 0.0), |s| (s.1, s.2));
    if !general {
        return (target * (n + count) - sum) / count;
    }
    if mode == Mode::All {
        let total: f64 = grades.iter().map(|g| g.value).sum();
        return (target * (grades.len() as f64 + count) - total) / count;
    }
    let others: f64 = subjects
        .iter()
        .filter(|s| s.0 != subject)
        .map(|s| s.1 / s.2)
        .sum();
    let amount = subjects.len() + usize::from(n == 0.0);
    ((target * amount as f64 - others) * (n + count) - sum) / count
}

fn execute(request: &[u8]) -> Value {
    let Ok(request) = serde_json::from_slice::<Request>(request) else {
        return json!({ "error": "Dati del registro non validi." });
    };
    let value = match request {
        Request::Parse { raw } => json!(book::parse_grade(&raw)
            .map(|(value, label)| json!({ "value": value, "label": label }))),
        Request::Average { grades, mode } => {
            let mut totals = Totals::new(mode);
            for g in &grades {
                totals.add(&g.subject, g.value);
            }
            json!(totals.mean())
        }
        Request::Running { grades, mode } => {
            let mut totals = Totals::new(mode);
            json!(grades
                .iter()
                .map(|g| {
                    totals.add(&g.subject, g.value);
                    totals.mean()
                })
                .collect::<Vec<_>>())
        }
        Request::Needed {
            grades,
            mode,
            general,
            subject,
            target,
            count,
        } => json!(needed(&grades, mode, general, &subject, target, count)),
        Request::Key { name } => json!(scan::key(&name)),
        Request::Resolve { name, names } => json!(scan::resolve(&name, &names)),
    };
    json!({ "value": value })
}

/// Buffer for JavaScript to write a request into. `call` takes ownership of it.
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()).cast()
}

/// # Safety
/// `ptr` and `len` must come from `alloc` or from `call`, and be released once.
#[no_mangle]
pub unsafe extern "C" fn free(ptr: *mut u8, len: usize) {
    drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)));
}

/// Returns the response address in the high 32 bits and its length in the low 32.
///
/// # Safety
/// `ptr` and `len` must come from `alloc`.
#[no_mangle]
pub unsafe extern "C" fn call(ptr: *mut u8, len: usize) -> u64 {
    let request = Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len));
    let response = execute(&request).to_string().into_bytes().into_boxed_slice();
    let len = response.len() as u64;
    let ptr = Box::into_raw(response).cast::<u8>() as usize as u64;
    ptr << 32 | len
}
