export class BookConflict extends Error {}

// Apply only the changes made on this device to the current Firestore document.
export function mergeBook(remote, before, after) {
  const previous = new Map(before.grades.map(grade => [grade.id, grade]));
  const edited = new Map(after.grades.map(grade => [grade.id, grade]));
  const entries = new Map(remote.grades.map(grade => [grade.id, grade]));
  if (entries.size!==remote.grades.length)
    throw new BookConflict('Il registro cloud contiene identificativi ripetuti. Esporta una copia prima di correggerlo.');
  const leavingDemo = before.demo && !after.demo;
  for (const [id, grade] of entries) {
    if ((leavingDemo && grade.demo) || (previous.has(id) && !edited.has(id))) entries.delete(id);
  }
  for (const [id, grade] of edited) {
    const old = previous.get(id);
    if (!old) {
      if (!entries.has(id)) entries.set(id, grade);
    } else {
      const changes = Object.entries(grade).filter(([field, value]) => old[field] !== value);
      if (!changes.length) continue;
      const current = entries.get(id);
      if (!current) {
        if (old.demo) { entries.set(id,{...grade,demo:false}); continue; }
        throw new BookConflict('Un voto modificato è stato eliminato su un altro dispositivo. Esporta la copia locale o elimina la riga in conflitto.');
      }
      entries.set(id, {...current, ...Object.fromEntries(changes)});
    }
  }
  const grades = [...entries.values()];
  const used = new Set(grades.map(grade => grade.subject));
  const removed = new Set(before.subjects.filter(name => !after.subjects.includes(name)));
  const added = after.subjects.filter(name => !before.subjects.includes(name));
  const subjects = [...new Set([...remote.subjects.filter(name => !removed.has(name) || used.has(name)), ...added, ...used])];
  if (subjects.length > 60 || grades.length > 500) throw new BookConflict('Limite cloud raggiunto. Esporta una copia prima di ridurre il registro.');
  const settings = {...remote.settings};
  for (const field of ['cutoff', 'mode']) {
    if (before.settings[field] !== after.settings[field]) settings[field] = after.settings[field];
  }
  return {...remote, subjects, grades, settings, demo: leavingDemo ? false : remote.demo};
}
