const groups=[
  ['Italiano','Lingua e letteratura italiana','Letteratura italiana','Lingua italiana'],
  ['Scienze motorie','Scienze motorie e sportive','Educazione fisica','Motoria'],
  ['Inglese','Lingua inglese','Lingua straniera inglese','Lingua e cultura inglese'],
  ['TPSIT','Tecnologie e progettazione di sistemi informatici e di telecomunicazioni','Tecnologie e progettazione di sistemi informatici e telecomunicazioni'],
  ['Educazione civica','Ed civica']
];
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const aliases=new Map(groups.flatMap(group=>group.map(name=>[fold(name).replace(/ /g,''),group[0]])));
export const subjectKey=name=>fold(aliases.get(fold(name).replace(/ /g,''))||name);
export function resolveSubject(name,names){
  const key=subjectKey(name),preferred=aliases.get(fold(name).replace(/ /g,''));
  return names.find(n=>fold(n)===fold(preferred||name)) || names.find(n=>subjectKey(n)===key) || preferred || name.trim();
}
