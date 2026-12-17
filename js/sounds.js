/** Suoni dei pulsanti, uno stile per grafica. Generati dal browser, nessun file audio. Sono spenti finché l'utente non li accende. */
import {read} from './preferences.js';
import {getDesign} from './theme.js';

const STYLE = {'':'classica','01':'quaderno','02':'lavagna','03':'pagella','04':'svizzero','05':'brutalista','06':'terminale','07':'aero','08':'bento','09':'riso','10':'cianotipia','11':'novanta'};
let ctx = null, master = null;

function start() {
  if (ctx) return ctx.state === 'suspended' ? ctx.resume() : null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp);
  comp.connect(ctx.destination);
  return null;
}
function level() {
  const v = Number(read('volume', '60'));
  return (Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 60) / 100 * 0.8;
}
function tone(o){
  const t = ctx.currentTime + (o.at||0)
  const osc = ctx.createOscillator(), g = ctx.createGain()
  osc.type = o.type||'sine'
  osc.frequency.setValueAtTime(o.f, t)
  if(o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.d)
  const v = o.v==null ? 0.5 : o.v
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(v, t + (o.a||0.004))
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.d)
  let node = osc
  if(o.lp){ const f = ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=o.lp; osc.connect(f); node=f }
  node.connect(g); g.connect(master)
  osc.start(t); osc.stop(t + o.d + 0.05)
}
function noise(o){
  const t = ctx.currentTime + (o.at||0)
  const len = Math.max(1, Math.floor(ctx.sampleRate*o.d))
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for(let i=0;i<len;i++) data[i] = (Math.random()*2-1)
  const src = ctx.createBufferSource(); src.buffer = buf
  const f = ctx.createBiquadFilter(); f.type = o.ft||'bandpass'; f.frequency.setValueAtTime(o.f, t)
  if(o.to) f.frequency.exponentialRampToValueAtTime(o.to, t+o.d)
  f.Q.value = o.q||1
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(o.v||0.4, t + (o.a||0.003))
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.d)
  src.connect(f); f.connect(g); g.connect(master)
  src.start(t)
}

const S = {
  classica:{
    click:()=>tone({f:520,to:380,d:.06,type:'sine',v:.35}),
    tab:()=>tone({f:440,d:.08,type:'sine',v:.3}),
    toggle:()=>{tone({f:360,d:.05,v:.3});tone({f:540,d:.07,at:.05,v:.3})},
    ok:()=>{tone({f:523,d:.12,v:.3});tone({f:784,d:.18,at:.09,v:.3})},
    err:()=>{tone({f:220,d:.14,type:'triangle',v:.35});tone({f:185,d:.2,at:.1,type:'triangle',v:.35})},
    open:()=>tone({f:300,to:520,d:.14,v:.3})
  },
  quaderno:{
    click:()=>{noise({f:3200,q:2,d:.03,v:.5});tone({f:900,to:500,d:.025,type:'square',v:.08})},
    tab:()=>{noise({f:2400,to:1200,q:1,d:.08,v:.35});noise({f:3000,q:2,d:.02,at:.07,v:.3})},
    toggle:()=>{noise({f:3600,q:3,d:.02,v:.5});noise({f:2800,q:3,d:.02,at:.06,v:.5})},
    ok:()=>{noise({f:2600,to:3600,q:1,d:.12,v:.4});noise({f:3500,q:2,d:.03,at:.13,v:.4})},
    err:()=>{noise({f:1800,to:600,q:.8,d:.3,v:.5});noise({f:700,q:.8,d:.2,at:.1,v:.3})},
    open:()=>noise({f:1500,to:2800,q:.7,d:.18,v:.3})
  },
  lavagna:{
    click:()=>{noise({f:1200,q:.7,d:.045,v:.6});tone({f:140,to:90,d:.05,v:.25})},
    tab:()=>{noise({f:1600,q:.6,d:.06,v:.5});noise({f:1000,q:.6,d:.05,at:.07,v:.4})},
    toggle:()=>{noise({f:1300,q:.7,d:.04,v:.55});noise({f:1300,q:.7,d:.04,at:.07,v:.55})},
    ok:()=>{[0,.07,.14].forEach(a=>noise({f:1400+a*3000,q:.7,d:.045,at:a,v:.5}))},
    err:()=>noise({f:900,to:2500,q:.4,d:.35,v:.45,a:.05}),
    open:()=>{noise({f:800,to:1800,q:.5,d:.22,v:.4,a:.06})}
  },
  pagella:{
    click:()=>{noise({f:2200,q:1.5,d:.025,v:.6});tone({f:180,to:90,d:.05,type:'triangle',v:.4})},
    tab:()=>{noise({f:2600,q:2,d:.02,v:.5});tone({f:260,d:.04,type:'triangle',v:.3,at:.01})},
    toggle:()=>{noise({f:3000,q:2,d:.02,v:.5});tone({f:700,d:.2,v:.12,at:.03,type:'sine'})},
    ok:()=>{tone({f:110,to:60,d:.18,type:'triangle',v:.9});noise({f:500,q:.6,d:.12,v:.7})},
    err:()=>{tone({f:150,d:.1,type:'sawtooth',v:.25,lp:600});noise({f:2000,q:1,d:.06,v:.5,at:.12});noise({f:2000,q:1,d:.06,v:.5,at:.2})},
    open:()=>{noise({f:1400,to:3000,q:.6,d:.2,v:.3,a:.05});tone({f:1200,d:.25,v:.12,at:.18})}
  },
  svizzero:{
    click:()=>tone({f:1400,d:.022,v:.45}),
    tab:()=>tone({f:1000,d:.03,v:.4}),
    toggle:()=>{tone({f:900,d:.025,v:.4});tone({f:1400,d:.025,at:.045,v:.4})},
    ok:()=>{tone({f:1000,d:.04,v:.4});tone({f:1500,d:.06,at:.06,v:.4})},
    err:()=>{tone({f:500,d:.06,v:.45});tone({f:500,d:.06,at:.09,v:.45})},
    open:()=>tone({f:700,d:.05,v:.35})
  },
  brutalista:{
    click:()=>{tone({f:160,to:60,d:.11,type:'square',v:.35,lp:900});noise({f:900,q:.5,d:.03,v:.5})},
    tab:()=>{tone({f:220,to:120,d:.09,type:'square',v:.3,lp:1100})},
    toggle:()=>{tone({f:120,to:200,d:.08,type:'square',v:.3,lp:900});tone({f:200,to:120,d:.09,at:.07,type:'square',v:.3,lp:900})},
    ok:()=>{tone({f:260,d:.09,type:'square',v:.3,lp:1800});tone({f:390,d:.09,at:.08,type:'square',v:.3,lp:1800});tone({f:520,d:.16,at:.16,type:'square',v:.3,lp:1800})},
    err:()=>{tone({f:110,to:55,d:.32,type:'sawtooth',v:.4,lp:700});noise({f:300,q:.4,d:.2,v:.6})},
    open:()=>{tone({f:90,to:260,d:.18,type:'square',v:.3,lp:900})}
  },
  terminale:{
    click:()=>{tone({f:880,d:.035,type:'square',v:.2})},
    tab:()=>{tone({f:660,d:.03,type:'square',v:.18});tone({f:990,d:.03,at:.04,type:'square',v:.18})},
    toggle:()=>{tone({f:440,d:.04,type:'square',v:.18});tone({f:880,d:.05,at:.05,type:'square',v:.18})},
    ok:()=>{[660,880,1320].forEach((f,i)=>tone({f,d:.07,at:i*.07,type:'square',v:.18}))},
    err:()=>{tone({f:140,d:.28,type:'square',v:.25,lp:900})},
    open:()=>{tone({f:300,to:900,d:.14,type:'square',v:.16});noise({f:4000,ft:'highpass',d:.1,v:.06})}
  },
  aero:{
    click:()=>{tone({f:1250,to:1700,d:.09,v:.28});tone({f:2500,d:.06,v:.08,at:.01})},
    tab:()=>{tone({f:880,to:1320,d:.12,v:.25})},
    toggle:()=>{tone({f:700,to:1100,d:.1,v:.25});tone({f:1400,to:2000,d:.1,v:.2,at:.07})},
    ok:()=>{[784,1047,1319].forEach((f,i)=>{tone({f,d:.5,v:.22,at:i*.08});tone({f:f*2,d:.3,v:.05,at:i*.08})})},
    err:()=>{tone({f:330,d:.25,v:.3,type:'triangle'});tone({f:262,d:.35,v:.3,type:'triangle',at:.12})},
    open:()=>{tone({f:500,to:1500,d:.22,v:.2});noise({f:5000,ft:'highpass',d:.18,v:.05,a:.05})}
  },
  bento:{
    click:()=>tone({f:700,to:300,d:.08,v:.5}),
    tab:()=>{tone({f:520,to:340,d:.09,v:.4})},
    toggle:()=>{tone({f:400,to:700,d:.07,v:.4});tone({f:700,to:900,d:.07,v:.3,at:.06})},
    ok:()=>{tone({f:660,to:500,d:.1,v:.4});tone({f:990,to:740,d:.12,at:.08,v:.35});tone({f:1320,to:990,d:.16,at:.16,v:.3})},
    err:()=>{tone({f:300,to:180,d:.16,v:.5});tone({f:260,to:140,d:.2,at:.12,v:.45})},
    open:()=>{tone({f:350,to:760,d:.16,v:.4})}
  },
  riso:{
    click:()=>{noise({f:700,q:.7,d:.05,v:.6});tone({f:130,to:70,d:.06,type:'triangle',v:.5})},
    tab:()=>{noise({f:1800,to:600,q:.6,d:.1,v:.4})},
    toggle:()=>{noise({f:900,q:.8,d:.035,v:.55});noise({f:1300,q:.8,d:.035,at:.06,v:.55})},
    ok:()=>{tone({f:95,to:55,d:.15,type:'triangle',v:.9});noise({f:400,q:.5,d:.12,v:.7});noise({f:2500,q:1,d:.2,at:.12,v:.2})},
    err:()=>{noise({f:300,q:.4,d:.25,v:.7});tone({f:70,d:.25,type:'sawtooth',v:.3,lp:300})},
    open:()=>{noise({f:500,to:2500,q:.5,d:.25,v:.4,a:.08})}
  },
  cianotipia:{
    click:()=>{noise({f:4200,q:4,d:.018,v:.6});tone({f:2000,d:.03,v:.1})},
    tab:()=>{noise({f:3500,q:4,d:.015,v:.5});noise({f:4500,q:4,d:.015,at:.04,v:.5})},
    toggle:()=>{tone({f:1800,d:.03,type:'triangle',v:.3});noise({f:5000,q:4,d:.015,at:.04,v:.4})},
    ok:()=>{noise({f:3800,q:4,d:.015,v:.5});noise({f:3800,q:4,d:.015,at:.06,v:.5});tone({f:2400,d:.2,v:.12,at:.1})},
    err:()=>{noise({f:1200,to:300,q:1,d:.25,v:.5})},
    open:()=>{noise({f:2000,to:4500,q:2,d:.18,v:.3})}
  },
  novanta:{
    click:()=>{tone({f:1000,d:.04,type:'square',v:.15,lp:3000});noise({f:3000,q:1,d:.01,v:.2})},
    tab:()=>{tone({f:800,d:.04,type:'square',v:.15,lp:3000})},
    toggle:()=>{tone({f:600,d:.04,type:'square',v:.15,lp:3000});tone({f:900,d:.05,at:.05,type:'square',v:.15,lp:3000})},
    ok:()=>{[523,659,784,1047].forEach((f,i)=>tone({f,d:.45-i*.04,at:i*.05,type:'triangle',v:.22}))},
    err:()=>{[196,233,277].forEach(f=>tone({f,d:.4,type:'square',v:.1,lp:1200}))},
    open:()=>{tone({f:1568,d:.25,type:'triangle',v:.3});tone({f:1175,d:.3,at:.12,type:'triangle',v:.3})}
  }
}

export function soundsOn() { return read('sound', 'off') === 'on'; }

/** Suona un evento: click, tab, toggle, ok, err oppure open. */
export function play(event, force) {
  if (!force && !soundsOn()) return;
  start();
  if (!ctx) return;
  master.gain.value = level();
  try { (S[STYLE[getDesign()]] || S.classica)[event](); } catch { /* L'audio non deve mai rompere l'app. */ }
}

/** Collega i suoni a tutta l'interfaccia con pochi ascoltatori globali. */
export function initSounds() {
  document.addEventListener('click', e => {
    if (!soundsOn()) return;
    const el = e.target.closest('button,[role=button],select');
    if (!el || el.disabled || el.tagName === 'SELECT') return;
    const a = el.dataset.a || '';
    let kind = 'click';
    if (el.classList.contains('tab')) kind = 'tab';
    else if (el.matches('.theme-option,.seg button,.chip,.key')) kind = 'toggle';
    else if (el.matches('.btn-danger,button.lnk.bad') || /delete|clear|del(yes)?$|accountdelete/i.test(a)) kind = 'err';
    play(kind);
  }, true);
  document.addEventListener('change', e => {
    if (e.target.matches('select,input[type=checkbox],input[type=radio]') && e.target.id !== 'sound') play('toggle');
  });
  document.addEventListener('submit', e => { if (e.target.id === 'gradeForm') play('ok'); }, true);
  const show = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () { play('open'); return show.apply(this, arguments); };
}
