/** Funzioni pure per voti, medie e simulazioni. */
import {core} from './core.js';

// Subjects travel as first-seen numbers: Rust then adds them in the web's order,
// and a missing subject still has a key. NaN travels as null in both directions.
function encode(grades) {
  const ids = new Map();
  const rows = grades.map(({subject, value}) => {
    if (!ids.has(subject)) ids.set(subject, String(ids.size).padStart(4, '0'));
    return {subject: ids.get(subject), value};
  });
  return {rows, ids};
}
const meanMode = mode => mode === 'all' ? 'all' : 'subjects';
export function parseGrade(raw) {
  // JavaScript's idea of whitespace includes U+FEFF, Rust's does not.
  return core('parse', {raw: String(raw == null ? '' : raw).replace(/\s+/g, '')});
}

export function fmtGrade(value) {
  const quarter = Math.ceil(value * 4 - 1e-9) / 4;
  const integer = Math.floor(quarter + 1e-9);
  const fraction = Math.round((quarter - integer) * 4);
  if (fraction === 0) return String(integer);
  if (fraction === 1) return integer + '+';
  if (fraction === 2) return integer + '½';
  return (integer + 1) + '-';
}

export function cmp(first, second) {
  return first.date < second.date ? -1 : first.date > second.date ? 1 : ((first.ts || 0) - (second.ts || 0));
}

export function ts(date) {
  return Date.parse(date + 'T12:00:00');
}

export function bySubject(grades) {
  const map = new Map();
  grades.forEach(function (grade) {
    let entry = map.get(grade.subject);
    if (!entry) {
      entry = {n: 0, sum: 0, list: []};
      map.set(grade.subject, entry);
    }
    entry.n++;
    entry.sum += grade.value;
    entry.list.push(grade);
  });
  map.forEach(function (entry) { entry.avg = entry.sum / entry.n; });
  return map;
}

/** mode='all': tutti i voti pesano uguale; mode='subjects': ogni materia pesa uguale. */
export function generalAvg(grades, mode) {
  if (!grades.length) return null;
  return core('average', {grades: encode(grades).rows, mode: meanMode(mode)}) ?? NaN;
}

export function generalSeries(grades, mode) {
  const sorted = grades.slice().sort(cmp);
  const means = core('running', {grades: encode(sorted).rows, mode: meanMode(mode)});
  const output = [];
  for (let index = 0; index < sorted.length; index++) {
    const grade = sorted[index], next = sorted[index + 1];
    if (next && next.date === grade.date) continue;
    output.push({t: ts(grade.date), v: means[index] ?? NaN, date: grade.date, day: sorted.filter(item => item.date === grade.date)});
  }
  return output;
}

export function withGrades(grades, subject, value, count) {
  const output = grades.slice();
  for (let index = 0; index < count; index++) {
    output.push({subject: subject, value: value, date: '9999-12-31', ts: index});
  }
  return output;
}

export function neededGrade(grades, mode, goal, subject, target, count) {
  const {rows, ids} = encode(grades);
  return core('needed', {grades: rows, mode: meanMode(mode), general: goal !== 'subject', subject: ids.get(subject) ?? '', target, count}) ?? NaN;
}
