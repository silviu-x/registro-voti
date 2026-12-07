import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const config=await readFile(new URL('../js/firebase-config.js',import.meta.url),'utf8');
const version=/FB_VERSION\s*=\s*['"]([^'"]+)/.exec(config)?.[1];
if(!version) throw new Error('Versione CDN Firebase assente');
const firebase=await fetch('https://www.gstatic.com/firebasejs/'+version+'/firebase-auth.js');
if(!firebase.ok) throw new Error('Impossibile verificare il CDN Firebase: '+firebase.status);
await firebase.body?.cancel();
const vendors=[
  ['tesseract.js','6.0.1','tesseract.js','da6267cfe5036ae718a59eece3b5744a4655b0b8faa9f16259362b783d74c9bb'],
  ['tesseract.js','6.0.1','worker.min.js','38645599043239c0eb6db08a6504a92dcdc292200535f3e9339cd77c4443b842'],
  ['tesseract.js-core','6.0.0','tesseract-core-lstm.wasm.js','775a35df6f2ae100e02609443e6bd5cafcd07983dd6175454ca4a432a7730687'],
  ['@tesseract.js-data/ita','1.0.0','ita.traineddata.gz','f702fcfad297ce028ede3626d1467b67939f23ff23595f9badd54681cf25a4d3']
];
for(const [, , file,expected] of vendors){
  const bytes=await readFile(new URL('../ocr/'+file,import.meta.url));
  const content=file.endsWith('.js')?bytes.toString('utf8').replace(/\r\n/g,'\n'):bytes;
  if(createHash('sha256').update(content).digest('hex')!==expected) throw new Error('Hash OCR non corrispondente: '+file);
}
const packages=new Map([['firebase',version],...vendors.map(([name,version])=>[name,version])]);
for(const [name,version] of packages){
  const result=await fetch('https://api.osv.dev/v1/query',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({package:{ecosystem:'npm',name},version})
  });
  if(!result.ok) throw new Error('OSV non raggiungibile: '+result.status);
  const {vulns=[]}=await result.json();
  console.log(name,version,vulns.map(item=>item.id).join(', ') || 'nessun advisory OSV');
  if(vulns.length) process.exitCode=1;
}
