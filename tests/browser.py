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
 def signin(uid):
  if L('#loginPage').is_hidden(): click('Accedi',L('#acct'))
  if L('[data-a=signin]').is_disabled():
   click('Leggi l’informativa sulla privacy');click('Ho letto e continuo')
  L('#loginEmail').fill(uid+'@example.test');L('#loginPassword').fill('sample-test');click('Accedi con email')
  expect(L('#loginPage')).to_be_hidden()
 def new(score='8'):
  L('.top [data-a=add]').click();L('#frmGrade').fill(score)
 def stored(key): return s.evaluate('k=>JSON.parse(localStorage.getItem(k))',key)
 click('Continua come ospite');click('Continua')
 assert s.evaluate("localStorage.getItem('rv-guest-mode')")== 'yes'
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
 click('Esci',L('#acct'));signin('two')
 expect(L('#sync')).to_contain_text('Sincronizzato')
 click('Voti');expect(L('#view')).to_contain_text('Ancora nessun voto')
 click('Esci',L('#acct'));click('Continua come ospite')
 expect(L('#view')).to_contain_text('3 voti')
 click('Impostazioni')
 L('#size').select_option('ampio')
 for theme in ['light','dark']:
  for palette in ['oceano','bosco','prugna','tramonto']:
   L('[data-theme='+theme+'][data-a=theme]').click();L('#palette').select_option(palette)
   for w,h in [(320,650),(600,280)]:
    s.set_viewport_size({'width':w,'height':h})
    assert s.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),(theme,palette,w)
 new()
 assert s.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
 assert not errors,errors
 print('Edge: draft, storage failure, double-click, repeat, offline queue after reload, reconnect, UID isolation, narrow portrait/landscape, 4 gradients × 2 themes')
