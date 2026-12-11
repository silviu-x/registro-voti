import json
import os

from playwright.sync_api import sync_playwright,expect
url=os.environ.get('REGISTRO_TEST_URL','http://127.0.0.1:8774/')
mock={
'app':'export const initializeApp=()=>({});',
'auth':"""let listener; const user=uid=>uid&&({uid,email:uid+'@'+('account-extra-long-'.repeat(8))+'example.test',providerData:[{providerId:'password'}]});
export const getAuth=()=>({authStateReady:()=>Promise.resolve()});
export const onAuthStateChanged=(a,cb)=>{listener=cb;queueMicrotask(()=>cb(user(sessionStorage.getItem('mock-uid'))))};
export const GoogleAuthProvider=class{};
export const signInWithEmailAndPassword=async(_a,email)=>{const uid=email.split('@')[0];sessionStorage.setItem('mock-uid',uid);listener(user(uid))};
export const signOut=async()=>{sessionStorage.removeItem('mock-uid');listener(null)};""",
'firestore':"""export const getFirestore=()=>({});
export const doc=(_db,_col,uid)=>({uid});
const snapshot=(ref)=>{const data=JSON.parse(sessionStorage.getItem('cloud:'+ref.uid));return {exists:()=>!!data,data:()=>data,metadata:{hasPendingWrites:false,fromCache:false}}};
export const onSnapshot=(ref,_o,cb)=>{queueMicrotask(()=>cb(snapshot(ref)));return()=>{}};
export const getDocFromServer=async ref=>snapshot(ref);
export const runTransaction=async(_db,fn)=>fn({get:async ref=>snapshot(ref),set:(ref,data)=>sessionStorage.setItem('cloud:'+ref.uid,JSON.stringify(data))});"""
}
with sync_playwright() as p:
 b=p.chromium.launch(channel=os.environ.get('REGISTRO_BROWSER','msedge'))
 c=b.new_context(viewport={'width':320,'height':650})
 c.route('https://www.gstatic.com/firebasejs/**',lambda r:r.fulfill(body=mock[r.request.url.rsplit('firebase-',1)[-1].removesuffix('.js')],content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'}))
 c.route('https://fonts.**/*',lambda r:r.abort())
 s=c.new_page(); errors=[]
 s.on('pageerror',lambda e: errors.append(str(e)))
 s.set_default_timeout(15000)
 s.goto(url,wait_until='domcontentloaded')
 L=s.locator
 click=lambda name,scope=s:scope.get_by_role('button',name=name,exact=True).click()
 privacy=L('dialog[open][aria-label="Privacy e copyright"]')
 def signin(uid):
  if L('#loginPage').is_hidden(): click('Accedi',L('#acct'))
  if not s.evaluate("localStorage.getItem('rv-privacy-v4')"):
   expect(privacy).to_be_visible()
   expect(L('[data-a=signin]')).to_be_disabled()
   expect(L('#emailForm button[type=submit]')).to_be_disabled()
   click('Ho letto e continuo',privacy)
  L('#loginEmail').fill(uid+'@example.test');L('#loginPassword').fill('sample-test');click('Accedi con email')
  expect(L('#loginPage')).to_be_hidden()
 def new(score='8'):
  L('.top [data-a=add]').click();L('#frmGrade').fill(score)
 def stored(key): return s.evaluate('k=>JSON.parse(localStorage.getItem(k))',key)
 expect(privacy).to_be_visible()
 s.keyboard.press('Escape')
 expect(privacy).to_be_visible()
 click('Continua come ospite',privacy);click('Continua')
 assert s.evaluate("localStorage.getItem('rv-guest-mode')")== 'yes'
 assert s.evaluate("localStorage.getItem('rv-privacy-v4')") is None
 new(); L('#frmNote').fill('bozza da conservare');s.once('dialog',lambda d:d.dismiss());click('Chiudi',L('#gradeForm'))
 expect(L('#frmNote')).to_have_value('bozza da conservare')
 s.evaluate("""()=>{ const old=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){if(k.includes(':guest'))throw new DOMException('Denied','QuotaExceededError');return old.call(this,k,v)} }""")
 click('Salva');expect(L('#frmGrade')).to_have_value('8');expect(L('#sync')).to_contain_text('Errore di salvataggio')
 s.once('dialog',lambda d:d.accept());click('Chiudi',L('#gradeForm'))
 s.reload(wait_until='domcontentloaded')
 new();L('#gradeForm button[type=submit]').dblclick()
 assert len(stored('registro-voti-v1:guest')['grades'])==1
 new();click('Salva e aggiungi un altro');expect(L('#frmGrade')).to_have_value('')
 L('#frmGrade').fill('8');click('Salva')
 assert len(stored('registro-voti-v1:guest')['grades'])==3
 signin('one')
 s.evaluate("()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});dispatchEvent(new Event('offline'))}")
 new('9');click('Salva')
 expect(L('#sync')).to_contain_text('Salvato su questo dispositivo')
 assert stored('registro-voti-v1:user:one')['before'] is not None
 assert s.evaluate("sessionStorage.getItem('cloud:one')") is None
 # Reload into an offline browser, then reconnect.
 s.add_init_script("if(sessionStorage.getItem('pause-tests')==='yes')Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false})")
 s.evaluate("sessionStorage.setItem('pause-tests','yes')")
 s.reload(wait_until='domcontentloaded')
 expect(L('#loginPage')).to_be_hidden()
 assert stored('registro-voti-v1:user:one')['before'] is not None
 s.evaluate("""()=>{sessionStorage.removeItem('pause-tests');Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});dispatchEvent(new Event('online'))}""")
 expect(L('#sync')).to_contain_text('Sincronizzato')
 assert stored('registro-voti-v1:user:one')['before'] is None
 assert s.evaluate("JSON.parse(sessionStorage.getItem('cloud:one')).grades.length")==1
 click('Esci',L('#acct'))
 expect(privacy).to_be_hidden()
 click('Leggi l’informativa sulla privacy')
 expect(privacy).to_be_visible()
 s.keyboard.press('Escape')
 expect(privacy).to_be_hidden()
 signin('two')
 expect(L('#sync')).to_contain_text('Sincronizzato')
 click('Voti');expect(L('#view')).to_contain_text('Ancora nessun voto')
 click('Esci',L('#acct'));click('Continua come ospite')
 expect(L('#view')).to_contain_text('3 voti')
 click('Impostazioni')
 previous=stored('registro-voti-v1:guest')
 long_subject='MateriaSenzaSpazi'*8
 long_note='Nota estesa '*35+'<img src=x onerror=alert(1)>'
 previous['subjects'].append(long_subject)
 previous['grades'][0].update(subject=long_subject,note=long_note)
 L('#impFile').set_input_files({'name':'backup-v1.json','mimeType':'application/json','buffer':json.dumps(previous).encode()})
 click('Sì, sostituisci')
 click('Voti')
 expect(L('#view')).to_contain_text(long_subject)
 expect(L('#view')).to_contain_text(long_note)
 expect(L('#view img')).to_have_count(0)
 assert s.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
 click('Impostazioni')
 L('#size').select_option('ampio')
 for theme in ['light','dark']:
  for palette in ['oceano','bosco','prugna','tramonto']:
   L('[data-theme='+theme+'][data-a=theme]').click();L('#palette').select_option(palette)
   for w,h in [(320,650),(600,280)]:
    s.set_viewport_size({'width':w,'height':h})
    assert s.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),(theme,palette,w)
   assert L('#sync').evaluate("""element => {
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    const style=getComputedStyle(element);
    const luminance=color=>{
      ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
      return [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(n=>n/255)
        .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
        .reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
    };
    const colors=[luminance(style.color),luminance(style.backgroundColor)].sort((a,b)=>a-b);
    return (colors[1]+.05)/(colors[0]+.05)>=4.5;
   }"""),(theme,palette)
 new()
 assert s.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
 assert not errors,errors
 print('Edge: draft, storage failure, double-click, repeat, offline queue after reload, reconnect, UID isolation, narrow portrait/landscape, 4 gradients × 2 themes')
