// The Rust core must answer like the JavaScript it replaced, frozen in reference/.
import assert from 'node:assert/strict';
import test from 'node:test';
import {isDeepStrictEqual} from 'node:util';
import * as old from './reference/calculations.js';
import * as oldNames from './reference/subject-names.js';
import * as now from '../js/calculations.js';
import * as names from '../js/subject-names.js';
import {demoGrades} from '../js/data.js';

const close=(a,b,what)=>a===null||b===null ? assert.equal(a,b,what) : assert.ok(Math.abs(a-b)<1e-9,`${what}: ${a} != ${b}`);
const two=new Intl.NumberFormat('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2});

function inputs(){
  const list=['',null,undefined,'abc','+','7++','7+-','7.5+','½','1','1+','2-','10+','11','7 ½',' 7 + ','\t8\n','\ufeff7','７','٧','7−','7–','1/2','2/3','3/2','9/10','10/11','5/7','6/6','07','007','7.','.7','7,,5','-7','7e0'];
  for(let n=0;n<=12;n++){
    for(const tail of ['','+','-','½']) list.push(n+tail);
    for(let d=0;d<100;d++) list.push(n+'.'+d,n+','+String(d).padStart(2,'0'));
    for(let m=0;m<=12;m++) list.push(n+'/'+m);
  }
  return list;
}

test('parseGrade',()=>{
  const bad=inputs().filter(raw=>!isDeepStrictEqual(old.parseGrade(raw),now.parseGrade(raw))).map(raw=>[raw,old.parseGrade(raw),now.parseGrade(raw)]);
  assert.deepEqual(bad,[]);
  // Accepted difference: Rust also treats U+0085 as whitespace.
  assert.equal(old.parseGrade('7\u0085'),null);
  assert.equal(now.parseGrade('7\u0085').value,7);
});

// Seeded generator, so a failure repeats.
let seed=1;
const random=n=>(seed=(seed*48271)%2147483647)%n;
function sample(){
  const subjects=['Matematica','Italiano','Storia','TPSIT','Inglese'].slice(0,1+random(5));
  return Array.from({length:random(14)},(_,i)=>({id:'r'+i,subject:subjects[random(subjects.length)],value:random(2)?2+random(33)/4:[6.1,7.33,8.05,5.7,9.9][random(5)],date:'2026-10-0'+(1+random(9)),ts:i}));
}

test('averages, series and needed grade, including the text shown',()=>{
  const shown=[];
  const books=[demoGrades(),[],...Array.from({length:3000},sample)];
  for(const grades of books) for(const mode of ['all','subjects']){
    const same=(a,b,what)=>{ close(a,b,what); if(a!==null && (two.format(a)!==two.format(b) || old.fmtGrade(a)!==now.fmtGrade(b))) shown.push(`${what}: ${a} -> ${b}`); };
    same(old.generalAvg(grades,mode),now.generalAvg(grades,mode),'average');
    const a=old.generalSeries(grades,mode), b=now.generalSeries(grades,mode);
    assert.equal(a.length,b.length);
    a.forEach((point,i)=>{ assert.deepEqual(b[i].day,point.day); assert.equal(b[i].date,point.date); same(point.v,b[i].v,'series'); });
    for(const goal of ['subject','general']) for(const subject of ['Matematica','Latino']) for(const count of [1,2,3]) for(const target of [6,7.25])
      same(old.neededGrade(grades,mode,goal,subject,target,count),now.neededGrade(grades,mode,goal,subject,target,count),'needed');
  }
  assert.equal(shown.length,0,`${shown.length} displayed values differ, first: ${shown.slice(0,5).join(' | ')}`);
});

test('subject names',()=>{
  const known=['Italiano','Matematica','Scienze motorie','Inglese','TPSIT','Educazione civica','Storia dell’arte'];
  const tries=[...known,'italiano ','LINGUA E LETTERATURA ITALIANA','Educazione fisica','Ed. civica','Lingua inglese','Città','citta','Sistemi e reti','  Latino  ','',
    'Tecnologie e progettazione di sistemi informatici e telecomunicazioni'];
  for(const name of tries){
    assert.equal(names.subjectKey(name),oldNames.subjectKey(name),'key '+name);
    for(const list of [[],known,['lingua inglese','Motoria']])
      assert.equal(names.resolveSubject(name,list),oldNames.resolveSubject(name,list),'resolve '+name);
  }
});

// Deliberate difference: the old code folded every non-Latin name to "" and merged them.
test('non-Latin subject names stay distinct',()=>{
  assert.equal(oldNames.resolveSubject('Ελληνικά',['Русский']),'Русский');
  assert.equal(names.resolveSubject('Ελληνικά',['Русский']),'Ελληνικά');
});

// JSON drops undefined and turns NaN into null, so these must not reach the core raw.
test('no subject, empty book, broken values',()=>{
  const row=(subject,value,day)=>({subject,value,date:'2026-10-0'+day,ts:0});
  const books=[[],[row('Storia',7,1)],[row('Storia',7,1),row('Storia',NaN,2),row('Latino',8,3)]];
  const shown=value=>String(value); // NaN and null must match exactly
  for(const grades of books) for(const mode of ['all','subjects']){
    assert.equal(shown(now.generalAvg(grades,mode)),shown(old.generalAvg(grades,mode)));
    assert.deepEqual(now.generalSeries(grades,mode).map(p=>shown(p.v)),old.generalSeries(grades,mode).map(p=>shown(p.v)));
    for(const subject of [undefined,'','Storia','Assente']){
      for(const goal of ['subject','general'])
        assert.equal(shown(now.neededGrade(grades,mode,goal,subject,6,1)),shown(old.neededGrade(grades,mode,goal,subject,6,1)));
      const extra=old.withGrades(grades,subject,8,1);
      assert.equal(shown(now.generalAvg(extra,mode)),shown(old.generalAvg(extra,mode)));
    }
  }
});
