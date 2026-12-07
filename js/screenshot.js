import {resolveSubject,subjectKey} from './subject-names.js';
import {imageSize} from './image-size.js';
import {gradeRegions,glyphMask,matchGlyph,cleanCrop,detailFields,isoGradeDate,gradeDatePattern} from './grade-layout.js';
import {parseGrade} from './calculations.js';
import {TYPES} from './data.js';

export function recognizeRows(text, subjects) {
  const rows = [];
  let subject = '';
  for (const line of text.split(/\r?\n/)) {
    const date = line.match(gradeDatePattern);
    const type = TYPES.find(t => line.toLowerCase().includes(t.toLowerCase()));
    const clean = line.replace(date?.[0] || '\u0000',' ').replace(/\b\d{1,2}:\d{2}\b/g,' ');
    const tokens = clean.split(/[\s|;]+/).filter(s => parseGrade(s));
    const known = [...subjects].sort((a,b)=>b.length-a.length).find(s => clean.toLowerCase().includes(s.toLowerCase()));
    const full=clean.split(/[\s|;]+/).filter(s=>s && !parseGrade(s) && s.toLowerCase()!==type?.toLowerCase()).join(' ');
    const resolved=resolveSubject(full,subjects);
    if(resolved!==full || subjects.includes(resolved)) subject=resolved;
    else if (known) subject = known;
    else {
      const name = clean.split(/[\s|;]+/).filter(s => s && !parseGrade(s) && s.toLowerCase() !== type?.toLowerCase()).join(' ');
      if (/^[\p{L}][\p{L} '\u2019-]{1,39}$/u.test(name)) subject = name;
    }
    for (const raw of tokens) rows.push({subject:resolveSubject(subject,subjects), raw, date:isoGradeDate(date), type:type || TYPES[0]});
  }
  return rows;
}

function signature(row) {
  const subject=subjectKey(row.subject);
  return JSON.stringify([subject,row.value,row.date,row.type]);
}

export function duplicateReasons(existing, candidates) {
  const stored=new Set(existing.map(signature)), seen=new Set();
  return candidates.map(row=>{
    if (!row || !row.subject.trim() || !Number.isFinite(row.value) || !row.date) return '';
    const key=signature(row);
    if (stored.has(key)) return 'Già nel registro';
    if (seen.has(key)) return 'Ripetuto nello screenshot';
    seen.add(key);
    return '';
  });
}

async function readImage(file,worker,subjects,active){
  const [width,height]=imageSize(await file.arrayBuffer());
  if (!width || !height || width*height>16000000) throw new RangeError('Lo screenshot supera 16 megapixel o ha dimensioni non valide.');
  const image=await createImageBitmap(file);
  if (image.width*image.height>16000000) {image.close();throw new RangeError('Lo screenshot supera 16 megapixel.');}
  const canvas=document.createElement('canvas');
  const ratio=Math.min(1,4096/Math.max(image.width,image.height));
  canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,canvas.width,canvas.height);image.close();
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  const regions=gradeRegions(pixels);
  if(!regions.length)return recognizeRows((await worker.recognize(canvas)).data.text,subjects);
  const templates=await (await fetch(new URL('./grade-glyphs.json',import.meta.url))).json();
  const rows=[];
  async function recognizeCrop(box,score){
    const crop=cleanCrop(pixels,box,score);
    canvas.width=crop.width;canvas.height=crop.height;
    ctx.putImageData(new ImageData(crop.data,crop.width,crop.height),0,0);
    await worker.setParameters({tessedit_pageseg_mode:score?'7':'6',tessedit_char_whitelist:score?'0123456789½+-,/oO':''});
    return (await worker.recognize(canvas)).data.text.trim();
  }
  for(const region of regions){
    if(!active())break;
    const fields=detailFields(await recognizeCrop(region.details,false));
    const raw=matchGlyph(glyphMask(pixels,region.badge),templates) ?? await recognizeCrop(region.badge,true);
    if(!parseGrade(raw) || !fields.subject.trim())continue;
    rows.push({...fields,subject:resolveSubject(fields.subject,subjects),raw});
  }
  if(!rows.length && active()){
    await worker.setParameters({tessedit_pageseg_mode:"3",tessedit_char_whitelist:""});
    return recognizeRows((await worker.recognize(file)).data.text,subjects);
  }
  return rows;
}

export function clipboardImage(event) {
  return [...(event.clipboardData?.files || [])].find(file=>file.type.startsWith('image/'));
}

export function openScreenshot(subjects, existing, save, source) {
  const d = document.createElement('dialog');
  d.dataset.screenshot='';
  d.setAttribute('aria-label','Importa da screenshot');
  d.innerHTML = `<h2>Importa da screenshot</h2><p>Scegli un file o incolla uno screenshot con Ctrl+V (⌘V su Mac). La lettura avviene nel browser.</p>
    <input type="file" accept="image/*" hidden><div class="panel-actions"><button class="btn-primary screenshot-action" type="button" data-pick>Scegli uno screenshot</button><button class="btn" type="button" data-paste>Incolla immagine</button></div><p role="status"></p>
    <form><div class="ocr-rows"></div><div class="panel-actions"><button class="btn-primary" hidden>Importa voti</button>
    <button type="button" class="btn">Chiudi</button></div></form>`;
  document.body.append(d);
  const file = d.querySelector('input'), status = d.querySelector('[role=status]'), rows = d.querySelector('.ocr-rows');
  const submit = d.querySelector('form .btn-primary');
  const pick=d.querySelector('[data-pick]'), paste=d.querySelector('[data-paste]');
  pick.onclick=()=>file.click();
  let worker;
  let busy=false;
  d.querySelector('form .btn').onclick = () => d.close();
  d.onclose = () => d.remove();
  function readRow(box) {
    const f=box.elements;
    return {...parseGrade(f.raw.value),subject:f.subject.value.trim(),date:f.date.value,type:f.type.value,note:''};
  }
  function emptyPopup(){
    const popup=document.createElement('dialog');
    popup.setAttribute('aria-label','Nessun nuovo voto');
    popup.innerHTML='<h2>Nessun nuovo voto</h2><p>Non è stato trovato nessun nuovo voto nello screenshot.</p><button class="btn-primary" type="button">OK</button>';
    document.body.append(popup);
    popup.querySelector('button').onclick=()=>popup.close();
    popup.onclose=()=>popup.remove();
    status.textContent='Puoi scegliere o incollare un altro screenshot.';
    popup.showModal();
  }
  function refresh(reportEmpty=false){
    const boxes=[...rows.children];
    const reasons=duplicateReasons(existing(),boxes.map(readRow));
    boxes.forEach((box,i)=>{if(reasons[i])box.remove();});
    const count=rows.children.length;
    [...rows.children].forEach((box,i)=>{box.querySelector('legend').textContent='Voto '+(i+1);});
    submit.hidden=!count;
    submit.disabled=!count;
    submit.textContent='Importa ('+count+')';
    if(!count && reportEmpty)emptyPopup();
  }
  rows.onchange=()=>refresh(true);
  function addRow(r) {
    const box = document.createElement('fieldset');
    box.innerHTML = '<legend></legend><label>Materia<input name="subject" required maxlength="40"></label><label>Voto<input name="raw" required maxlength="6"></label><label>Data<input name="date" type="date" required></label><label>Prova<select name="type"></select></label><button type="button" class="lnk">Escludi</button>';
    const fields = box.elements;
    for (const type of TYPES) fields.namedItem('type').add(new Option(type,type));
    for (const [key,value] of Object.entries(r)) fields.namedItem(key).value = value;
    box.querySelector('button').onclick = () => { box.remove(); refresh(); };
    rows.append(box);
  }
  async function loadImage(img) {
    if (!img || busy || !d.open) return;
    file.value='';
    rows.replaceChildren(); submit.hidden = true;
    if (img.size > 16*1024*1024) {status.textContent='Lo screenshot supera 16 MiB.';return;}
    busy=pick.disabled=paste.disabled=file.disabled=true;
    status.textContent = 'Caricamento del lettore…';
    try {
      const {default:ocr} = await import('../ocr/tesseract.js');
      if (!d.open) return;
      worker = await ocr.createWorker('ita',1,{
        workerPath:new URL('../ocr/worker.min.js',import.meta.url).href,
        corePath:new URL('../ocr/tesseract-core-lstm.wasm.js',import.meta.url).href,
        langPath:new URL('../ocr/',import.meta.url).href,
        logger:m=>{
        if (m.status==='recognizing text') status.textContent='Lettura '+Math.round(m.progress*100)+'%';
      }});
      if (!d.open) return;
      const found=await readImage(img,worker,subjects,()=>d.open);
      if (!d.open) return;
      if (found.length > 500) throw new Error('too many');
      found.forEach(addRow);
      status.textContent='Controlla le date. Se una data è vuota, inserisci quella riportata nel registro.';
      refresh(true);
    } catch (error) {
      status.textContent = error instanceof RangeError ? error.message : 'Lettura non riuscita. Riprova con uno screenshot PNG o JPEG leggibile.';
    }
    finally {worker?.terminate(); worker=null;busy=pick.disabled=paste.disabled=file.disabled=false;}
  }
  async function pasteImage() {
    if (!d.open || busy) return;
    paste.disabled=true;
    try {
      const items=await navigator.clipboard.read();
      for (const item of items) {
        const type=item.types.find(type=>type.startsWith('image/'));
        if (type) return loadImage(await item.getType(type));
      }
      if (!busy) status.textContent='Negli appunti non c’è un’immagine.';
    } catch {
      if (!busy) status.textContent='Premi Ctrl+V (⌘V su Mac) oppure scegli il file.';
    } finally {paste.disabled=busy;}
  }
  file.onchange = () => loadImage(file.files[0]);
  paste.onclick=pasteImage;
  d.addEventListener('paste',event=>{
    const image=clipboardImage(event);
    if (!image) return;
    event.preventDefault();
    loadImage(image);
  });
  d.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const batch=[];
    for (const box of rows.children) {
      const f=box.elements;
      const score=parseGrade(f.raw.value), subject=f.subject.value.trim();
      if (!score || !subject) {status.textContent='Controlla materia e voto della riga '+(batch.length+1)+'.';return;}
      batch.push({...score,subject,date:f.date.value,type:f.type.value,note:''});
    }
    if (!batch.length) return;
    try {if(save(batch)===false){rows.replaceChildren();refresh(true);}else d.close();} catch(error) {status.textContent=error.message;}
  };
  d.showModal();
  if (source==='clipboard') pasteImage();
  else if (source instanceof Blob) loadImage(source);
}
