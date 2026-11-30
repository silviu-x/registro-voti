// Locate the coloured grade badges, then follow the surrounding card or table row.
export function gradeRegions({width:w,height:h,data}) {
  const end=Math.floor(w*(w>h*1.4?.08:.26)), min=Math.max(12,w*.021);
  const bands=[];
  let band=null;
  for(let y=0;y<=h;y++){
    let left=end,right=0,count=0;
    if(y<h) for(let x=0;x<end;x++){
      const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2];
      if(Math.max(r,g,b)-Math.min(r,g,b)>45 && Math.max(r,g,b)>60){
        left=Math.min(left,x);right=x;count++;
      }
    }
    const width=right-left+1;
    if(width>=min && width<w*.23 && count>width*.52){
      if(!band) band={left,right,top:y,bottom:y};
      band.left=Math.min(left,band.left);band.right=Math.max(right,band.right);band.bottom=y;
    } else if(band){
      const bw=band.right-band.left+1,bh=band.bottom-band.top+1;
      if(bh>=8 && bw/bh>1.25 && bw/bh<4.5) bands.push(band);
      band=null;
    }
  }
  if(!bands.length)return [];
  function similar(a,b){return Math.abs(a.left-b.left)<w*.018 && Math.abs(a.right-b.right)<w*.027;}
  const best=bands.reduce((a,b)=>bands.filter(c=>similar(b,c)).length>bands.filter(c=>similar(a,c)).length?b:a);
  return bands.filter(b=>similar(b,best)).map(b=>{
    const x=Math.max(0,b.left-Math.max(4,Math.round((b.right-b.left)*.13))),cy=(b.top+b.bottom)>>1,base=(cy*w+x)*4;
    function background(y){const i=(y*w+x)*4;return [0,1,2].every(k=>Math.abs(data[i+k]-data[base+k])<8);}
    let top=cy,bottom=cy;
    while(top>0 && background(top-1))top--;
    while(bottom+1<h && background(bottom+1))bottom++;
    const mobile=(b.right-b.left)>w*.09;
    const start=b.right+Math.round((b.right-b.left)*(mobile?.08:1.5));
    return {badge:[b.left,b.top,b.right+1,b.bottom+1],details:[start,top,Math.floor(w*(mobile?.89:.49)),bottom+1],mobile};
  });
}

// Produce a high-contrast crop with a white margin for isolated text recognition.
export function cleanCrop(image,box,score=false){
  const [l,t,r,b]=box, scale=score?Math.max(1,Math.min(5,Math.ceil(100/(b-t)))):Math.max(1,Math.min(3,Math.ceil(90/(b-t))));
  const width=(r-l)*scale+24,height=(b-t)*scale+24,data=new Uint8ClampedArray(width*height*4).fill(255);
  const bg=(t*image.width+l)*4;
  const dark=score || image.data[bg]<140;
  for(let y=12;y<height-12;y++) for(let x=12;x<width-12;x++){
    const i=((t+Math.floor((y-12)/scale))*image.width+l+Math.floor((x-12)/scale))*4;
    const brightness=(image.data[i]+image.data[i+1]+image.data[i+2])/3;
    const ink=score?Math.min(image.data[i],image.data[i+1],image.data[i+2])>145:dark?brightness>95:brightness<150;
    if(ink){const j=(y*width+x)*4;data[j]=data[j+1]=data[j+2]=0;}
  }
  return {width,height,data};
}

// A shape match is used only for high-confidence, isolated glyphs in a coloured badge.
export function glyphMask(image,[left,top,right,bottom]){
  let l=right,r=left,t=bottom,b=top;
  function ink(x,y){
    const i=(y*image.width+x)*4;
    return Math.min(image.data[i],image.data[i+1],image.data[i+2])>150;
  }
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)if(ink(x,y)){
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
  }
  if(r<l || b<t)return null;
  const w=r-l+1,h=b-t+1;
  const bits=Array.from({length:384},(_,i)=>ink(l+Math.floor((i%24+.5)*w/24),t+Math.floor((Math.floor(i/24)+.5)*h/16))?'1':'0').join('');
  return {ratio:w/h,bits};
}
export function matchGlyph(mask,templates){
  if(!mask)return null;
  const scores=templates.map(s=>{
    let diff=0;
    for(let i=0;i<384;i++)if(mask.bits[i]!==s.bits[i])diff++;
    return {raw:s.raw,error:diff/384+Math.abs(Math.log(mask.ratio/s.ratio))*.28};
  }).sort((a,b)=>a.error-b.error);
  const best=scores[0],other=scores.find(s=>s.raw!==best.raw);
  return best && best.error<.12 && (!other || other.error-best.error>.045)?best.raw:null;
}

export const gradeDatePattern=/(?<!\d)(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4}|\d{2})(?!\d)/;
export function isoGradeDate(match){
  if(!match)return '';
  const [,day,month,year]=match;
  const iso=(year.length===2?'20':'')+year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0');
  const parsed=new Date(iso+'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10)===iso ? iso : '';
}

export function detailFields(text){
  const date=text.match(gradeDatePattern);
  const lines=text.split(/\n/);
  const names=lines.map(line=>{
    if(!date && !/^[\p{L}][\p{L} '\u2019-]+$/u.test(line.trim()))return '';
    const index=date ? line.indexOf(date[0]) : -1;
    return (index<0?line:line.slice(0,index)).replace(/\s+[a-z&@#]{1,2}$/,'').replace(/^[^\p{L}]+|[^\p{L}]+$/gu,'').trim();
  }).filter(s=>s.length>2);
  const name=names.filter(s=>!/^(scritto|orale|pratico|laboratorio)$/i.test(s)).join(' ').trim();
  const type=/pratic/i.test(text)?'Pratico':/laboratorio/i.test(text)?'Laboratorio':/[og]rale/i.test(text)?'Orale':'Scritto';
  return {subject:name,type,date:isoGradeDate(date)};
}
