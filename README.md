# Registro Voti

**Quanto cambierebbe la mia media se prendessi 7 nella prossima verifica?** Registro Voti è un registro scolastico personale che puoi usare dal browser, su computer o smartphone. Raccoglie i voti per materia e ti aiuta a capire come sta andando il quadrimestre e quale risultato ti serve per recuperare.

## Cosa puoi fare

- **Tenere traccia dei voti.** Registra le valutazioni e consulta il grafico di ogni materia. La linea del 6 ti aiuta a vedere quando hai raggiunto la sufficienza.
- **Importare da screenshot.** Da Voti o Nuovo voto scegli un file oppure incolla l’immagine con l’apposito pulsante, Ctrl+V o ⌘V. Rivedi le date e conferma i voti nuovi. L’immagine viene elaborata dal browser.
- **Provare «E se prendo…».** Simula il prossimo voto per vedere come cambierebbe la media prima di aggiungere una valutazione reale.
- **Stimare la pagella.** Confronta primo quadrimestre, secondo quadrimestre e intero anno. Puoi scegliere la data di fine del primo periodo e calcolare la media generale dando lo stesso peso a ogni materia oppure a ogni singolo voto.
- **Ritrovare il registro su più dispositivi.** Dalla schermata di accesso puoi continuare come ospite oppure leggere l’informativa e accedere con lo stesso account Google o email e password. In Impostazioni puoi aggiornare il registro dal cloud o trasferirlo con una copia JSON.

La pagella arrotonda la media di ciascuna materia all’intero più vicino. Il voto assegnato dal docente può tenere conto anche dei progressi e della partecipazione.

## Avvio in locale

Il progetto usa HTML, CSS e moduli JavaScript. Per avviarlo basta un server statico. Con Python installato, apri il terminale nella cartella che contiene `index.html` ed esegui

```bash
python -m http.server 8000
```

Apri [localhost:8000](http://localhost:8000) nel browser. Se il comando Python sul tuo sistema è `python3`, usa `python3 -m http.server 8000`.

## Controlli prima del merge

- Esegui `npm ci --prefix tests`, `npm test --prefix tests` e `npm run rules --prefix tests` con Node 22 e Java 17 o successivo. Il progetto emulato è `demo-registro-voti`.
- Per il collaudo UI in Edge, installa Playwright per Python, avvia `python -m http.server 8774 --bind 127.0.0.1` dalla radice e lancia `python tests/browser.py`. Il test simula Firebase e usa un profilo temporaneo.
- Il documento Firestore v1 resta condiviso con Android e Windows. Il Web conserva per UID una copia locale e la base delle modifiche in attesa. La transazione applica la differenza al documento corrente. Se due client cambiano lo stesso campo, prevale l’ultima modifica applicata. Le eliminazioni interessano gli ID presenti al momento della conferma. Una vecchia copia locale più recente del cloud è scaricabile dalle impostazioni per un confronto esplicito.
- Le regole verificano il proprietario, i tipi e le dimensioni del contenitore v1. Le liste di v1 impediscono di validare in modo affidabile ogni singolo voto tramite regole generiche. Per una migrazione v2, introdurre documenti separati per voto con gli stessi ID, validare tipo, intervallo, data e campi per documento e mantenere una lettura v1 per backup e client esistenti. Servono un backfill verificato e il passaggio coordinato dei tre client prima di cambiare l’origine dei salvataggi.
- Il controllo settimanale verifica separatamente Firebase da CDN e i file Tesseract tramite versione, hash e advisory OSV. Firebase rimane alla versione 11.0.2. Un aggiornamento maggiore richiede verifiche di accesso, sincronizzazione e cancellazione con un account di prova.

## Pubblicare una propria copia

1. Metti `index.html`, `css/`, `js/` e `ocr/` nella radice del repository, mantenendo la struttura delle cartelle. Servi il sito su HTTPS per consentire al browser di leggere gli appunti tramite il pulsante.
2. Per usare un tuo progetto Firebase, inserisci la configurazione web in `js/firebase-config.js`. Attiva i provider Google ed Email/Password in Firebase Authentication, crea il database Firestore e pubblica le regole incluse in `firestore.rules`.
3. Aggiungi il dominio del sito ai domini autorizzati di Firebase Authentication. Per GitHub Pages il dominio è normalmente `nome-utente.github.io`. Per provare l’accesso in locale, verifica che anche `localhost` sia autorizzato.
4. Completa `js/privacy-config.js` con i dati di contatto di chi gestisce il sito.
5. In GitHub apri **Settings → Pages**, scegli **Deploy from a branch**, seleziona il ramo che contiene il progetto e la cartella **/ (root)**. Dopo la pubblicazione trovi l’indirizzo del sito nella stessa schermata.
