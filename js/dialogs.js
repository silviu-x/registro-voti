import {read,remember} from './preferences.js';
import {privacyContact} from './privacy-config.js';
import {DESIGNS} from './theme.js';
export const privacyKey='privacy-v4';
function modal(title,body){
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-label',title);
  dialog.innerHTML='<h2>'+title+'</h2>'+body;
  document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.showModal();
  return dialog;
}
export function showPrivacy(done, asGuest){
  const d=modal('Privacy e copyright',`
    <p>In modalità ospite, voti, materie, date e note restano in questo browser. Anche tema, dimensione del testo e presa visione vengono ricordati sul dispositivo.</p>
    <p>Se accedi, Google Firebase gestisce l’autenticazione e Firestore conserva i dati del registro associati al tuo identificativo. La sincronizzazione serve a ritrovare i voti sui tuoi dispositivi. La password viene inviata al servizio di autenticazione, senza essere salvata nel registro.</p>
    <p>Gli screenshot scelti da file o incollati dagli appunti vengono elaborati nel browser. Gli appunti vengono letti solo quando scegli di incollare. Il lettore e il modello italiano vengono caricati dal sito quando servono. Solo i voti confermati entrano nel registro.</p>
    <p class="contact"></p>
    <p>Puoi usare il registro come ospite. Dopo l’accesso il sito ricorda la sessione su questo browser. Su un dispositivo condiviso usa «Esci» al termine.</p>
    <details><summary>Conservazione, diritti e fornitori</summary>
    <p>L’hosting riceve dati tecnici di connessione, come l’indirizzo IP. Il registro utilizza la memoria del browser per le funzioni richieste. Non include strumenti pubblicitari o di analisi del pubblico.</p>
    <p>Per creare l’account, consentire l’accesso e sincronizzare il registro su tua richiesta, la base giuridica indicata è l’esecuzione del servizio richiesto (art. 6, par. 1, lett. b GDPR). Firebase Authentication tratta l’identificativo e l’email. Firestore conserva materie, voti, date, tipo di prova, note e impostazioni. I dati del registro restano nel cloud fino alla cancellazione. Puoi correggerli, esportarli o eliminare l’account dalle impostazioni. Le copie locali su altri dispositivi e i file esportati si cancellano separatamente.</p>
    <p>Il collegamento per scaricare l’app contatta GitHub quando lo apri. I fornitori possono trattare dati anche fuori dallo Spazio economico europeo. Consulta le informazioni di Google su localizzazione e garanzie per i trasferimenti.</p>
    <p>Se sei minorenne, usa il tuo registro personale. Puoi usare la modalità ospite senza creare un account. Ritaglia sugli elementi che vuoi importare ed evita nomi e dati di compagni o docenti.</p>
    <p>Puoi chiedere accesso, rettifica, cancellazione, limitazione e, quando applicabile, portabilità dei dati. Puoi presentare un reclamo al Garante.</p>
    <p><a href="https://firebase.google.com/support/privacy" target="_blank" rel="noopener">Privacy e trattamento dei dati in Firebase</a> · <a href="https://www.garanteprivacy.it/" target="_blank" rel="noopener">Garante Privacy</a></p></details>
    <p>© Registro Voti. I contenuti inseriti restano dei rispettivi autori. Marchi e componenti di terzi appartengono ai rispettivi titolari.</p>
    <button class="btn-primary">Ho letto e continuo</button>`);
  d.querySelector('.contact').textContent=privacyContact||'Informativa in bozza: i recapiti del titolare devono essere completati dal gestore.';
  const accept=d.querySelector('button');
  accept.onclick=()=>{remember(privacyKey,'ok');d.close();done?.();};
  if(asGuest){
    d.addEventListener('cancel',e=>e.preventDefault());
    const actions=document.createElement('div');
    actions.className='panel-actions';
    const guest=document.createElement('button');
    guest.type='button';
    guest.className='btn';
    guest.textContent='Continua come ospite';
    guest.onclick=()=>{d.close();asGuest();};
    d.append(actions);
    actions.append(accept,guest);
  }
  return d;
}
/** Avviso unico per chi usava già il registro: ci sono nuove grafiche. */
export function designNews(settings){
  if(read('design-news','')==='seen'||document.querySelector('dialog[data-news]'))return;
  const names=DESIGNS.slice(1).map(item=>'<li>'+item[1]+'</li>').join('');
  const d=modal('Nuove grafiche per il registro','<p>Ora puoi scegliere tra 12 grafiche, ognuna con tema chiaro e scuro. La grafica Classica resta com’è, con i suoi gradienti.</p><ul class="news-list">'+names+'</ul><p>Trovi la scelta in Impostazioni → Grafica.</p><div class="panel-actions"><button class="btn-primary" type="button">Scegli la grafica</button><button class="btn" type="button">Più tardi</button></div>');
  d.dataset.news='';
  d.addEventListener('close',()=>remember('design-news','seen'));
  d.querySelector('.btn-primary').onclick=()=>{d.close();settings();};
  d.querySelector('.btn').onclick=()=>d.close();
}
export function welcome(settings){
  if(read('welcome','')==='seen'){designNews(settings);return;}
  remember('design-news','seen');
  const d=modal('Il tuo registro, come lo preferisci','<p>In Impostazioni → Grafica puoi cambiare tema, gradiente e dimensione del testo.</p><div class="panel-actions"><button class="btn-primary">Apri impostazioni</button><button class="btn">Continua</button></div>');
  d.onclose=()=>remember('welcome','seen');
  d.querySelector('.btn-primary').onclick=()=>{d.close();settings();};
  d.querySelector('.btn').onclick=()=>d.close();
}
