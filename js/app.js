import {BookConflict,mergeBook} from './sync.js';
import {resolveSubject} from './subject-names.js';
/** Avvio dell'app: stato, coordinamento schermate, form ed eventi UI. */
import {FIREBASE_CONFIG, FB_VERSION} from './firebase-config.js';
import {TYPES, defaultState, normalize, readBackup} from './data.js';
import {applyPreferences,read,remember} from './preferences.js';
import {welcome,designNews,showPrivacy,privacyKey} from './dialogs.js';
import {clipboardImage,duplicateReasons,openScreenshot} from './screenshot.js';
import {parseGrade} from './calculations.js';
import {newId, $, esc, f2, cls, todayISO, validDate} from './utils.js';
import {store} from './store.js';
import {drawChart, resetCharts} from './charts.js';
import {setTheme, initTheme, setDesign, initDesign} from './theme.js';
import {initSounds, play as playSound} from './sounds.js';
import {initializeFirebase, isFirebaseReady, signInWithGoogle, signOutCurrentUser, emailAccount, refreshUserData, saveUserData, deleteCurrentAccount, isDeletingAccount, wasDocumentDeletedOnLastAttempt} from './firebase.js';
import {emptyCard, rowHTML, viewOverview, afterOverview, viewSubject, afterSubject, viewGrades, viewSim, simOut, wiOut, viewSettings, viewReportCard} from './pages.js';

const LS_KEY = 'registro-voti-v1';
const FB_VER = FB_VERSION;
const TABS = [['panoramica','Panoramica'],['materie','Materie'],['voti','Voti'],['pagella','Pagella'],['simulatore','Simulatore'],['impostazioni','Impostazioni']];
const PERIODS = [['all','Anno'],['q1','1° quadr.'],['q2','2° quadr.']];
const PERIOD_LABEL = {all:"tutto l'anno", q1:'1° quadrimestre', q2:'2° quadrimestre'};

// Stato locale separato per ospite e per UID: un account non può ritrovarsi
// sullo schermo la cache locale lasciata da un altro account Google.
let currentStorageKey = LS_KEY + ':guest';
function localLoad() {
  try { const raw = localStorage.getItem(currentStorageKey); return raw ? JSON.parse(raw) : null; }
  catch (error) { return null; }
}
function localSave(book=state, before=unsyncedBase) {
  try {
    localStorage.setItem(currentStorageKey, JSON.stringify(user ? {book, before, legacyCopy} : book));
    return true;
  } catch { return false; }
}
function replaceState(nextState) {
  Object.keys(state).forEach(key => { delete state[key]; });
  Object.assign(state, nextState);
  store.state = state;
}
const initialState = localLoad();
const state = initialState ? normalize(initialState) : defaultState();
store.state = state;

let connectingAccount=false;
let saving = false;
let unsyncedBase = null;
let lastLocalEdit = structuredClone(state);
let legacyCopy = null;
let oldCache = null;
let remoteDuringSave = null;
let localFailure = false;
let saveTimer = null;
let syncTimer = null;
let syncMode = 'connecting';
let user = null;
let deletingLocally = false;
let privacyRead = read(privacyKey,'')==='ok';
let loginPrivacyDialog = null;
let authenticating = false;
let restoringSession = false;
const loginPage = $('#loginPage');
const emailForm = $('#emailForm');

function renderLoginControls(message) {
  const ready = privacyRead && isFirebaseReady();
  const disabled = !ready || connectingAccount || authenticating;
  emailForm.querySelector('fieldset').disabled = disabled;
  loginPage.querySelector('[data-a="signin"]').disabled = disabled;
  loginPage.querySelector('[data-a="retrylogin"]').hidden = !privacyRead || ready || connectingAccount;
  loginPage.querySelector('[data-a="guest"]').disabled = authenticating || (connectingAccount && restoringSession);
  if (message !== undefined) $('#loginStatus').textContent = message;
}

function openLoginPrivacy() {
  if (loginPage.hidden || loginPrivacyDialog?.open) return;
  loginPrivacyDialog = showPrivacy(() => {
    privacyRead = true;
    renderLoginControls('');
    initDb();
  }, privacyRead ? undefined : () => actions.guest());
}

function setLogin(visible) {
  loginPage.hidden = !visible;
  $('.rail').hidden = $('.wrap').hidden = visible;
  document.body.classList.toggle('login-active',visible);
  if (visible) {
    privacyRead ||= read(privacyKey,'')==='ok';
    renderLoginControls(privacyRead ? '' : 'Conferma la lettura dell’informativa per accedere.');
    $('#loginTitle').focus();
    if (privacyRead) initDb();
    else openLoginPrivacy();
  } else {
    // I grafici sono stati disegnati mentre la pagina era nascosta e hanno bisogno della larghezza vera.
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    loginPrivacyDialog?.close();
  }
}

async function authenticate(operation) {
  if (!privacyRead || !isFirebaseReady() || connectingAccount || authenticating || loginPage.hidden) return;
  authenticating = true;
  renderLoginControls('Operazione in corso…');
  try { renderLoginControls(await operation() || ''); }
  catch (error) {
    const messages = {
      'auth/weak-password':'Scegli una password più robusta.',
      'auth/operation-not-allowed':'Questo metodo di accesso non è abilitato.',
      'auth/popup-blocked':'Consenti le finestre popup e riprova.',
      'auth/popup-closed-by-user':'Accesso interrotto.'
    };
    renderLoginControls(messages[error.code] || 'Operazione non riuscita. Controlla i dati e la connessione.');
  } finally {
    authenticating = false;
    renderLoginControls();
  }
}

function setSync(mode) {
  syncMode = mode;
  const element = $('#sync');
  if (!element) return;
  const labels = {
    connecting: ['busy','Connessione…'], busy: ['busy','Sincronizzazione in corso'],
    ok: ['ok','Sincronizzato'],
    signedout: ['','Modalità ospite'],
    nofb: ['','Modalità locale: Firebase non configurato'],
    local: ['','Salvato su questo dispositivo'],
    late: ['','Connessione non disponibile'],
    err: ['err','Errore di salvataggio'],
    syncerr: ['err','Errore di salvataggio sul cloud · copia locale disponibile']
  };
  const label = labels[mode] || labels.local;
  element.className = 'sync ' + label[0];
  element.lastElementChild.textContent = label[1];
  const note = $('#storageNote');
  if (note) note.textContent = storageText();
}

function storageText() {
  const messages = {
    ok:'Le modifiche sono confermate dal cloud.',
    busy:'Il registro sta inviando le modifiche al cloud.',
    local:'Il registro è salvato in questo browser.',
    syncerr:'Le modifiche restano in questo browser. Riprova con «Aggiorna dal cloud».',
    err:'Controlla lo spazio e le impostazioni del browser, poi riprova.',
    signedout:'Accedi per sincronizzare il registro del tuo account.'
  };
  return messages[syncMode] || 'In attesa della connessione.';
}
store.storageText = storageText;
store.hasLegacyCopy = ()=>!!legacyCopy;

function renderAcct() {
  const element = $('#acct');
  if (!element) return;
  element.innerHTML = user
    ? '<button class="btn" type="button" data-a="signout" title="' + esc(user.email || '') + '">Esci</button>'
    : '<button class="btn" type="button" data-a="connect">Accedi</button>';
}

function cloudBook(raw) {
  // Native clients start with an empty cloud book.
  return raw ? normalize(raw) : {...defaultState(), grades:[], demo:false};
}

async function flush() {
  if (!user || !unsyncedBase || saving || deletingLocally || isDeletingAccount() || !navigator.onLine) return;
  saving = true;
  const session = user;
  const before = unsyncedBase, sent = structuredClone(state);
  setSync('busy');
  try {
    const saved = await saveUserData(remote => {
      const current = cloudBook(remote);
      return {...mergeBook(current,before,sent), savedAt:Math.max(Date.now(),current.savedAt+1)};
    });
    if (user !== session) return;
    if (deletingLocally) { saving=false; return; }
    const changed = lastLocalEdit.savedAt !== sent.savedAt;
    const remote = remoteDuringSave && remoteDuringSave.savedAt > saved.savedAt ? remoteDuringSave : saved;
    const view = changed ? {...mergeBook(remote,sent,state), savedAt:state.savedAt} : remote;
    unsyncedBase = changed ? remote : null;
    replaceState(view);
    lastLocalEdit = structuredClone(state);
    localFailure = !localSave();
    saving = false;
    remoteDuringSave = null;
    setSync('ok');
    renderAll();
    if (unsyncedBase) void flush();
  } catch (error) {
    if (user !== session) return;
    saving = false;
    remoteDuringSave = null;
    if (deletingLocally) return;
    setSync(localFailure ? 'err' : (navigator.onLine ? 'syncerr' : 'local'));
    if (error instanceof BookConflict) toast(error.message);
    if (['unavailable','deadline-exceeded','aborted'].includes(error?.code)) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(flush, 15000);
    }
  }
}

function commit() {
  state.savedAt = Math.max(Date.now(),lastLocalEdit.savedAt+1);
  const before = user ? (unsyncedBase || lastLocalEdit) : null;
  if (oldCache && !legacyCopy) legacyCopy=oldCache;
  localFailure = !localSave(state,before);
  if (localFailure) {
    replaceState(structuredClone(lastLocalEdit));
    setSync('err');
    return false;
  }
  unsyncedBase = before;
  lastLocalEdit = structuredClone(state);
  setSync(saving?'busy':'local');
  clearTimeout(saveTimer);
  if (user) saveTimer = setTimeout(flush,350);
  return true;
}

function onRemote(snapshot) {
  if (isDeletingAccount() || deletingLocally || snapshot.metadata.hasPendingWrites || snapshot.metadata.fromCache) return;
  clearTimeout(syncTimer);
  const remote = cloudBook(snapshot.exists() ? snapshot.data() : null);
  if (saving) { remoteDuringSave=remote; return; }
  if (unsyncedBase) { void flush(); return; }
  if (oldCache && oldCache.savedAt>remote.savedAt && !legacyCopy) legacyCopy=oldCache;
  oldCache=null;
  replaceState(remote);
  lastLocalEdit = structuredClone(state);
  localFailure = !localSave();
  setSync('ok');
  renderAll();
}

window.addEventListener('online',()=>{ if (unsyncedBase) void flush(); });
window.addEventListener('offline',()=>{ if(user) setSync(localFailure?'err':unsyncedBase?'local':'late'); });

function onUserChanged(nextUser) {
  const previous = user;
  clearTimeout(saveTimer);
  clearTimeout(syncTimer);
  saving = false;
  remoteDuringSave = null;
  if (previous?.uid !== nextUser?.uid) {
    $('dialog[data-screenshot]')?.close();
    closeForm();
    Object.assign(ui,{confirmDel:null,confirmClear:false,confirmAccountDelete:false,pendingImport:null,
      subject:null,fSubject:'',fType:'',lastSubject:null,simSubject:null,wiSubject:null});
  }
  user = nextUser;
  store.user = nextUser;
  if (privacyRead || !nextUser) remember('resume-account',nextUser?'yes':'no');
  currentStorageKey = LS_KEY + (nextUser ? ':user:' + nextUser.uid : ':guest');
  const cached = localLoad();
  oldCache = nextUser && cached?.v===1 ? normalize(cached) : null;
  unsyncedBase = nextUser && cached?.before ? normalize(cached.before) : null;
  legacyCopy = nextUser ? cached?.legacyCopy || null : null;
  localFailure = false;
  replaceState(cached ? normalize(cached.book || cached) : defaultState());
  lastLocalEdit = structuredClone(state);
  renderAcct();
  renderAll();
  if (nextUser) {
    emailForm.reset();
    updateEmailMode();
    setLogin(false);
    welcome(()=>go('impostazioni'));
    setSync(unsyncedBase?'local':'connecting');
    syncTimer = setTimeout(() => setSync(unsyncedBase?'local':'late'), 10000);
    if (unsyncedBase) saveTimer=setTimeout(flush,350);
  } else {
    setSync(cached?'local':'signedout');
    if (previous) setLogin(true);
  }
}

function initDb() {
  if(!privacyRead || connectingAccount || isFirebaseReady()) return;
  restoringSession = read('resume-account','no')==='yes';
  connectingAccount=true;
  renderLoginControls('Connessione…');
  initializeFirebase(FIREBASE_CONFIG, FB_VER, {
    onUser: onUserChanged,
    onSnapshot: onRemote,
    onStatus: setSync
  }).then(()=>{
    renderLoginControls(isFirebaseReady() ? '' : 'Accesso online non configurato.');
  }).catch(function () {
    setSync('local');
    renderLoginControls('Connessione account non riuscita. Puoi riprovare.');
  }).finally(()=>{
    connectingAccount=false;
    restoringSession=false;
    renderLoginControls();
  });
}

function updateEmailMode() {
  const {mode,password} = emailForm.elements;
  password.required = mode.value !== 'reset';
  password.closest('.field').hidden = !password.required;
  password.autocomplete = mode.value === 'register' ? 'new-password' : 'current-password';
  emailForm.querySelector('[type=submit]').textContent = mode.value==='login' ? 'Accedi con email' : mode.selectedOptions[0].text;
}
emailForm.elements.mode.addEventListener('change',updateEmailMode);
emailForm.addEventListener('submit',e=>{
  e.preventDefault();
  const {mode,email,password}=emailForm.elements;
  authenticate(async ()=>{
    const task=mode.value;
    await emailAccount(task,email.value.trim(),password.value);
    password.value='';
    if (task==='reset') return 'Se l’indirizzo è registrato, controlla la tua posta.';
  });
});

const ui = {tab:'panoramica',period:'all',subject:null,fSubject:'',fType:'',confirmDel:null,confirmClear:false,confirmAccountDelete:false,pendingImport:null,editId:null,formOpen:false,lastSubject:null,simGoal:'subject',simSubject:null,simTarget:6,wiSubject:null,wiGrade:'7'};
store.ui = ui;

const formFields=['frmSubject','frmNew','frmGrade','frmDate','frmType','frmNote'];
let initialForm=null;
function formValues(){ return JSON.stringify(formFields.map(id=>$('#'+id)?.value)); }
function dirtyForm(){ return ui.formOpen && initialForm!==formValues(); }
function mayDiscard(){ return !dirtyForm() || window.confirm('Scartare le modifiche al voto?'); }
window.addEventListener('beforeunload',event=>{
  if (!dirtyForm()) return;
  event.preventDefault();
  event.returnValue='';
});
function openForm(id,subject,force=false){
  if (!force && !mayDiscard()) return;
  ui.editId=id||null; ui.formOpen=true;
  var g=id?state.grades.filter(function(x){return x.id===id;})[0]:null;
  var sel=g?g.subject:(subject||ui.lastSubject||ui.subject||state.subjects[0]);
  var h='<form id="gradeForm" class="card panel" novalidate><div class="panel-head"><h2>'+(g?'Modifica voto':'Nuovo voto')+'</h2><button class="lnk" type="button" data-a="closeform">Chiudi</button></div>'+(g?'':'<div class="panel-actions"><button class="btn-primary" type="button" data-a="screenshot">Importa da screenshot</button><button class="btn" type="button" data-a="pastescreenshot">Incolla immagine</button></div>')+'<div class="form-grid">'+
    '<div class="field"><label for="frmSubject">Materia</label><select id="frmSubject">'+state.subjects.map(function(n){return '<option value="'+esc(n)+'"'+(n===sel?' selected':'')+'>'+esc(n)+'</option>';}).join('')+'<option value="__new">＋ Nuova materia…</option></select></div>'+
    '<div class="field" id="newWrap" hidden><label for="frmNew">Nome della materia</label><input id="frmNew" type="text" maxlength="40" autocomplete="off"></div>'+
    '<div class="field wide"><label for="frmGrade">Voto <span class="hint">7, 7+, 7½, 6-, 5/6</span></label><input id="frmGrade" type="text" maxlength="6" autocomplete="off" value="'+(g?esc(g.label):'')+'"><div class="keys">'+
    [2,3,4,5,6,7,8,9,10].map(function(k){return '<button class="key" type="button" data-a="key" data-k="'+k+'">'+k+'</button>';}).join('')+'<span class="sep"></span>'+
    '<button class="key m" type="button" data-a="mod" data-m="-" aria-label="meno">−</button><button class="key m" type="button" data-a="mod" data-m="½" aria-label="e mezzo">½</button><button class="key m" type="button" data-a="mod" data-m="+" aria-label="più">+</button></div></div>'+
    '<div class="field"><label for="frmDate">Data</label><input id="frmDate" type="date" value="'+(g?esc(g.date):todayISO())+'"></div>'+
    '<div class="field"><label for="frmType">Prova</label><select id="frmType">'+TYPES.map(function(t){return '<option'+(g&&g.type===t?' selected':'')+'>'+t+'</option>';}).join('')+'</select></div>'+
    '<div class="field wide"><label for="frmNote">Note <span class="hint">argomento o commento</span></label><input id="frmNote" type="text" maxlength="120" autocomplete="off" value="'+(g?esc(g.note):'')+'"></div></div>'+
    '<p class="err" id="frmErr" role="alert" hidden></p><div class="panel-actions"><button class="btn-primary" type="submit">Salva</button>'+(g?'':'<button class="btn" type="button" data-a="savemore">Salva e aggiungi un altro</button>')+'</div></form>';
  $('#formHost').innerHTML=h;
  initialForm=formValues();
  $('#frmGrade').focus();
  var gf=$('#gradeForm'); if(gf.scrollIntoView) gf.scrollIntoView({block:'nearest'});
}
function closeForm(){ ui.formOpen=false; ui.editId=null; $('#formHost').innerHTML=''; }
function formErr(msg){ var e=$('#frmErr'); e.textContent=msg; e.hidden=false; }
function saveForm(more){
  if (!ui.formOpen) return;
  if (ui.editId && !state.grades.some(grade=>grade.id===ui.editId)) return formErr('Il voto è cambiato. Riaprilo.');
  var sv=$('#frmSubject').value, subject=sv;
  if(sv==='__new'){
    subject=$('#frmNew').value.trim();
    if(!subject) return formErr('Scrivi il nome della materia.');
  }
  var p=parseGrade($('#frmGrade').value);
  if(!p){
    var raw=$('#frmGrade').value.trim();
    return formErr(raw?'Voto non valido. Usa un numero da 2 a 10, anche 7+, 7½, 6- oppure 5/6.':'Scrivi il voto.');
  }
  var date=$('#frmDate').value;
  if(!validDate(date)) return formErr('Scegli una data valida per la prova.');
  var type=$('#frmType').value, note=$('#frmNote').value.trim();
  if (!ui.editId && state.grades.length >= 500) return formErr('Hai raggiunto il limite di 500 voti salvabili online.');
  var ex=state.subjects.filter(function(n){return n.toLowerCase()===subject.toLowerCase();})[0];
  if(ex) subject=ex; else { if(state.subjects.length >= 60) return formErr('Hai raggiunto il limite di 60 materie.'); state.subjects.push(subject); }
  if(state.demo){ state.grades=state.grades.filter(function(g){return !g.demo;}); state.demo=false; }
  var target=ui.editId?state.grades.filter(function(x){return x.id===ui.editId;})[0]:null;
  if(target){ target.subject=subject; target.value=p.value; target.label=p.label; target.date=date; target.type=type; target.note=note; }
  else { state.grades.push({id:newId(),subject:subject,value:p.value,label:p.label,date:date,type:type,note:note,ts:Date.now(),demo:false}); }
  if (!commit()) return formErr('Errore di salvataggio. I campi sono ancora disponibili.');
  ui.lastSubject=subject;
  if(more&&!ui.editId){
    renderAll(); openForm(null,subject,true);
    $('#frmDate').value=date; $('#frmType').value=type;
    initialForm=formValues();
  } else { closeForm(); renderAll(); }
}

function renderChrome(){
  $('#tabs').innerHTML = TABS.map(function(tab){
    return '<button class="tab" type="button" data-a="tab" data-t="' + tab[0] + '" aria-label="' + tab[1] + '"' + (ui.tab === tab[0] ? ' aria-current="page"' : '') + '>' + tab[1] + '</button>';
  }).join('');
  $('#seg').innerHTML = PERIODS.map(function(period){
    return '<button type="button" data-a="period" data-p="' + period[0] + '" aria-pressed="' + (ui.period === period[0]) + '">' + period[1] + '</button>';
  }).join('');
  $('#banner').innerHTML = state.demo ? '<div class="demo"><span><b>Dati di esempio.</b> Spariscono quando inserisci il tuo primo voto.</span><button class="btn" type="button" data-a="democlear">Inizia con i miei voti</button></div>' : '';
  const date = new Date(), year = date.getMonth() >= 8 ? date.getFullYear() : date.getFullYear() - 1;
  $('#yearLine').textContent = 'Anno scolastico ' + year + '/' + String(year + 1).slice(2);
  renderAcct();
}

function renderTab(){
  resetCharts();
  const host = $('#view');
  let html;
  if (ui.tab === 'materie') html = viewSubject();
  else if (ui.tab === 'voti') html = viewGrades();
  else if (ui.tab === 'pagella') html = viewReportCard();
  else if (ui.tab === 'simulatore') html = viewSim();
  else if (ui.tab === 'impostazioni') html = viewSettings();
  else html = viewOverview();
  host.innerHTML = html;
  if (ui.tab === 'panoramica') afterOverview();
  else if (ui.tab === 'materie') afterSubject();
  else if (ui.tab === 'simulatore') { simOut(); wiOut(); }
}
function renderAll(){ renderChrome(); renderTab(); setSync(syncMode); }
let toastTimer = null;
function toast(message){
  const element = $('#toast');
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.hidden = true; }, 2400);
}
function go(tab){
  if (location.hash === '#' + tab) { ui.tab = tab; ui.confirmDel = null; renderAll(); }
  else location.hash = tab;
}
function onHash(){
  const tab = location.hash.slice(1);
  if (TABS.some(item => item[0] === tab)) {
    ui.tab = tab;
    ui.confirmDel = null;
    ui.confirmClear = false;
    renderAll();
    window.scrollTo(0, 0);
  }
}

function addSubject(name){
  name=name.trim(); if(!name) return false;
  if(state.subjects.some(function(n){return n.toLowerCase()===name.toLowerCase();}) || state.subjects.length>=60) return false;
  state.subjects.push(name); return commit();
}
function importScreenshot(source){
  const owner=currentStorageKey;
  const existing=()=>state.grades.filter(g=>!(state.demo && g.demo));
  openScreenshot([...state.subjects], existing, batch=>{
    if (owner!==currentStorageKey) throw new Error('Account cambiato. Riapri lo screenshot.');
    const names=[...state.subjects], entries=existing();
    const reasons=duplicateReasons(entries,batch);
    const fresh=batch.filter((_,i)=>!reasons[i]);
    if (!fresh.length) return false;
    for (const row of fresh) {
      const canonical=resolveSubject(row.subject,names);
      if (!names.includes(canonical)) names.push(canonical);
      entries.push({...row,subject:canonical || row.subject,id:newId(),ts:Date.now(),demo:false});
    }
    if (names.length>60 || entries.length>500) throw new Error('Limite di 60 materie o 500 voti superato.');
    Object.assign(state,{subjects:names,grades:entries,demo:false});
    if (!commit()) throw new Error('Errore di salvataggio. Riprova prima di chiudere.');
    if (!dirtyForm()) closeForm();
    go('voti');
    toast('Voti importati: '+fresh.length);
  },source);
}
var actions={
  connect:function(){if(mayDiscard()){closeForm();setLogin(true);}},
  retrylogin:initDb,
  privacy:function(){showPrivacy();},
  loginprivacy:openLoginPrivacy,
  guest:function(){
    if (authenticating || (connectingAccount && restoringSession)) return;
    emailForm.reset();
    updateEmailMode();
    remember('guest-mode','yes');
    setLogin(false);
    renderAll();
    welcome(()=>go('impostazioni'));
  },
  tab:function(b){ go(b.dataset.t); },
  signin:function(){authenticate(async ()=>{await signInWithGoogle();});},
  signout:function(){ if (!mayDiscard()) return; signOutCurrentUser().catch(function(){ toast('Non è stato possibile uscire.'); }); },
  refreshcloud:async function(button){
    const session=user;
    button.disabled=true;
    try {
      const snapshot=await refreshUserData();
      if (user!==session || deletingLocally) return;
      onRemote(snapshot);
      if(!unsyncedBase) toast('Registro aggiornato dal cloud');
    } catch { if (user===session) toast('Aggiornamento dal cloud non riuscito.'); }
    finally {button.disabled=false;}
  },
  theme:function(button){ setTheme(button.dataset.theme); renderTab(); },
  design:function(button){ setDesign(button.dataset.design); renderTab(); },
  accountdeleteask:function(){ ui.confirmAccountDelete=true; renderTab(); },
  accountdeleteno:function(){ ui.confirmAccountDelete=false; renderTab(); },
  accountdeleteyes:async function(){
    if (!user) return;
    const password = user.providerData.some(p=>p.providerId==='password') ? document.querySelector('#confirmPassword')?.value : null;
    if(password===''){toast('Inserisci la password per confermare.');return;}
    const removedKey = currentStorageKey;
    clearTimeout(saveTimer);
    clearTimeout(syncTimer);
    saving = false;
    remoteDuringSave = null;
    deletingLocally = true;
    ui.confirmAccountDelete = false;
    renderTab();
    toast('Verifica il tuo account per continuare…');
    try {
      await deleteCurrentAccount(password);
      try { localStorage.removeItem(removedKey); localStorage.removeItem(LS_KEY); } catch (error) { /* ignorato */ }
      deletingLocally = false;
      toast('Account e dati eliminati. Aggiornamento…');
      window.setTimeout(function(){ window.location.reload(); }, 1100);
    } catch (error) {
      deletingLocally = false;
      const code = error && error.code ? String(error.code) : '';
      if (wasDocumentDeletedOnLastAttempt()) {
        // Il documento remoto è stato eliminato, ma Firebase Authentication non ha
        // completato la cancellazione. Non ripristinare la vecchia cache locale.
        try { localStorage.removeItem(removedKey); localStorage.removeItem(LS_KEY); } catch (storageError) { /* ignorato */ }
        replaceState(defaultState());
        toast('I voti nel database sono stati eliminati, ma l’account non è stato cancellato. Riprova.');
        window.setTimeout(function(){ window.location.reload(); }, 1800);
      } else {
        renderAll();
        if (/popup-closed|cancelled/.test(code)) toast('Eliminazione annullata.');
        else if (code === 'auth/requires-recent-login') toast('Accedi nuovamente e riprova.');
        else toast('Eliminazione non riuscita' + (code ? ' (' + code + ')' : '') + '.');
      }
    }
  },
  exportlegacy:function(){ if(legacyCopy) actions.exportjson(null,null,legacyCopy); },
  exportjson:function(_button,_event,book=state){
    var blob=new Blob([JSON.stringify(book,null,2)],{type:'application/json'}), a=document.createElement('a');
    a.href=URL.createObjectURL(blob); a.download='registro-voti-'+todayISO()+'.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(a.href); },1500);
  },
  importpick:function(){ var i=$('#impFile'); if(i) i.click(); },
  importyes:function(){
    if(!ui.pendingImport) return;
    replaceState(ui.pendingImport); state.demo=false; ui.pendingImport=null;
    if (commit()) toast('Dati caricati');
    renderAll();
  },
  importno:function(){ ui.pendingImport=null; renderTab(); },
  period:function(b){ ui.period=b.dataset.p; renderAll(); },
  add:function(){ openForm(null); },
  addfor:function(b){ openForm(null,b.dataset.s); },
  edit:function(b){ openForm(b.dataset.id); },
  screenshot:function(){importScreenshot();},
  pastescreenshot:function(){importScreenshot('clipboard');},
  closeform:function(){ if(mayDiscard()) closeForm(); },
  key:function(b){ var i=$('#frmGrade'); i.value=b.dataset.k; i.focus(); },
  mod:function(b){
    var i=$('#frmGrade'), m=/^(\d{1,2})/.exec(i.value.trim()); if(!m) return;
    var cur=i.value.trim().slice(m[1].length); i.value=m[1]+(cur===b.dataset.m?'':b.dataset.m); i.focus();
  },
  savemore:function(){ saveForm(true); },
  del:function(b){ ui.confirmDel=b.dataset.id; renderTab(); },
  delno:function(){ ui.confirmDel=null; renderTab(); },
  delyes:function(b){
    state.grades=state.grades.filter(function(g){return g.id!==b.dataset.id;});
    ui.confirmDel=null; if(commit()) toast('Voto eliminato'); renderAll();
  },
  selsubj:function(b){ ui.subject=b.dataset.s; renderTab(); },
  opensubj:function(b){ ui.subject=b.dataset.s; go('materie'); },
  democlear:function(){ state.grades=state.grades.filter(function(g){return !g.demo;}); state.demo=false; commit(); renderAll(); },
  subjadd:function(){ var i=$('#setNewSubj'); if(addSubject(i.value)) renderTab(); else { i.focus(); } },
  subjdel:function(b){ state.subjects=state.subjects.filter(function(n){return n!==b.dataset.s;}); commit(); renderTab(); },
  clearask:function(){ ui.confirmClear=true; renderTab(); },
  clearno:function(){ ui.confirmClear=false; renderTab(); },
  clearyes:function(){ state.grades=[]; state.demo=false; ui.confirmClear=false; if(commit()) toast('Voti eliminati'); renderAll(); }
};
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-a]'); if(!b) return;
  var f=actions[b.dataset.a]; if(f) f(b,e);
});
document.addEventListener('submit',function(e){ if(e.target.id==='gradeForm'){ e.preventDefault(); saveForm(false); } });
document.addEventListener('change',function(e){
  var id=e.target.id, v=e.target.value;
  if(id==='palette'||id==='size'){applyPreferences(id,v);return;}
  if(id==='sound'||id==='volume'){remember(id,v);playSound(id==='sound'&&v==='off'?'toggle':'click',true);return;}
  if(id==='impFile'){
    var fl=e.target.files&&e.target.files[0]; if(!fl) return;
    if(fl.size > 2 * 1024 * 1024){ toast('Il file supera il limite di 2 MiB.'); e.target.value=''; return; }
    const owner=currentStorageKey;
    fl.text().then(function(t){
      if (owner!==currentStorageKey) return;
      try{ ui.pendingImport=readBackup(JSON.parse(t)); renderTab(); }
      catch(err){ toast('File non valido'); }
    }).catch(()=>toast('File non leggibile'));
    return;
  }
  if(id==='frmSubject'){ $('#newWrap').hidden=v!=='__new'; if(v==='__new') $('#frmNew').focus(); }
  else if(id==='fSubject'){ ui.fSubject=v; renderTab(); }
  else if(id==='fType'){ ui.fType=v; renderTab(); }
  else if(id==='simGoal'){ ui.simGoal=v; renderTab(); }
  else if(id==='simSubject'){ ui.simSubject=v; simOut(); }
  else if(id==='wiSubject'){ ui.wiSubject=v; wiOut(); }
  else if(id==='setCut'){ if(/^\d{4}-\d{2}-\d{2}$/.test(v)){ state.settings.cutoff=v; if(!commit()) renderTab(); } }
  else if(e.target.name==='gmode'){ state.settings.mode=v; if(!commit()) renderTab(); }
});
document.addEventListener('input',function(e){
  var id=e.target.id, v=e.target.value;
  if(id==='simTarget'){ var n=parseFloat(String(v).replace(',','.')); ui.simTarget=isNaN(n)?0:n; simOut(); }
  else if(id==='wiGrade'){ ui.wiGrade=v; wiOut(); }
});
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'&&ui.formOpen&&!$('dialog[open]')) actions.closeform();
  if(e.key==='Enter'&&e.target.id==='setNewSubj'){ e.preventDefault(); actions.subjadd(); }
});
document.addEventListener('paste',event=>{
  if (!loginPage.hidden || $('dialog[open]') || (ui.formOpen ? ui.editId : ui.tab!=='voti')) return;
  const image=clipboardImage(event);
  if (!image) return;
  event.preventDefault();
  importScreenshot(image);
});
/* ---------- Avvio ---------- */
function start(){
  applyPreferences();
  initTheme();
  initDesign();
  initSounds();
  const tab = location.hash.slice(1);
  if (TABS.some(item => item[0] === tab)) ui.tab = tab;
  renderAll();
  const resume=read('resume-account','no')==='yes';
  const guest=read('guest-mode','no')==='yes';
  setSync(initialState ? 'local' : resume && privacyRead ? 'connecting' : 'signedout');
  setLogin(resume || !guest);
  if (guest && !resume && read(privacyKey,'')==='ok' && read('welcome','')==='seen') designNews(()=>go('impostazioni'));
}
window.addEventListener('hashchange', onHash);
start();
