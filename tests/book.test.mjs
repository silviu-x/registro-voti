import assert from 'node:assert/strict';
import test from 'node:test';
import {defaultState,readBackup} from '../js/data.js';
import {mergeBook} from '../js/sync.js';
import {dLong,esc} from '../js/utils.js';
import {imageSize} from '../js/image-size.js';

const book={...defaultState(), grades:[], demo:false};
const grade=(id,note='')=>({id,subject:'Matematica',value:8,label:'8',date:'2026-10-13',type:'Scritto',note,ts:123,demo:false});

test('independent edits survive concurrent writes and retry uses the same ID',()=>{
  const native={...book,grades:[grade('native')]};
  const pending={...book,grades:[grade('web')]};
  const merged=mergeBook(native,book,pending);
  assert.deepEqual(merged.grades.map(row=>row.id),['native','web']);
  assert.deepEqual(mergeBook(merged,book,pending).grades,merged.grades);
  const changed={...pending,grades:[grade('web','nota')]};
  const concurrent={...merged,grades:[merged.grades[0],{...merged.grades[1],type:'Orale'}]};
  assert.deepEqual(mergeBook(concurrent,pending,changed).grades[1],{...grade('web','nota'),type:'Orale'});
  assert.throws(()=>mergeBook(native,pending,changed),/eliminato/);
  assert.throws(()=>mergeBook({...native,grades:[grade('native'),grade('native')]},book,pending),/ripetuti/);
});

test('backup v1 retains old fields and rejects invalid dates, IDs and subject overflow',()=>{
  const previous={...book,grades:[grade('a','Nota lunga '.repeat(60))]};
  assert.deepEqual(readBackup(JSON.parse(JSON.stringify(previous))),previous);
  assert.throws(()=>readBackup({...previous,grades:[grade('x'),grade('x')]}));
  assert.throws(()=>readBackup({...previous,grades:[{...grade('x'),date:'2026-02-31'}]}));
  assert.throws(()=>readBackup({...previous,subjects:Array.from({length:60},(_,i)=>'Materia '+i)}));
});

test('chart date cannot introduce markup and OCR checks the encoded dimensions',()=>{
  assert.equal(dLong('<img src=x onerror=alert(1)>'),'Data non valida');
  assert.equal(esc('<img>'),'&lt;img&gt;');
  const png=new ArrayBuffer(24), view=new DataView(png);
  view.setUint32(0,0x89504e47);
  view.setUint32(12,0x49484452);
  view.setUint32(16,1234);
  view.setUint32(20,5678);
  assert.deepEqual(imageSize(png),[1234,5678]);
  assert.throws(()=>imageSize(new ArrayBuffer(4)));
});
