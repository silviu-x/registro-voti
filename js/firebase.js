/**
 * Integrazione Firebase: autenticazione Google, listener Firestore,
 * salvataggio e cancellazione definitiva dell'account.
 * Le regole Firestore restano la barriera di sicurezza principale.
 */
let auth = null;
let db = null;
let currentUser = null;
let userDocument = null;
let unsubscribeSnapshot = null;
let firestoreSdk = null;
let authSdk = null;
let firebaseReady = false;
let deletingAccount = false;
let documentDeletedOnLastAttempt = false;

export function isFirebaseConfigured(config) {
  return !!config && Object.keys(config).every(key => {
    const value = config[key];
    return value && String(value).indexOf('INCOLLA') < 0;
  });
}

export function isFirebaseReady() {
  return firebaseReady;
}

export async function initializeFirebase(config, version, callbacks) {
  if (!isFirebaseConfigured(config)) {
    callbacks.onStatus('nofb');
    return;
  }

  try {
    const base = 'https://www.gstatic.com/firebasejs/' + version + '/';
    const modules = await Promise.all([
      import(base + 'firebase-app.js'),
      import(base + 'firebase-auth.js'),
      import(base + 'firebase-firestore.js')
    ]);

    const app = modules[0].initializeApp(config);
    authSdk = modules[1];
    firestoreSdk = modules[2];
    auth = authSdk.getAuth(app);

    // Cache Firestore solo in memoria: i dati locali offline sono gestiti
    // dall'app nella chiave separata per UID, non in una cache IndexedDB condivisa.
    db = firestoreSdk.getFirestore(app);

    await auth.authStateReady();
    firebaseReady = true;
    authSdk.onAuthStateChanged(auth, function (user) {
      currentUser = user;
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }
      userDocument = null;

      callbacks.onUser(user);
      if (!user) {
        callbacks.onStatus('signedout');
        return;
      }

      userDocument = firestoreSdk.doc(db, 'users', user.uid);
      callbacks.onStatus('connecting');
      unsubscribeSnapshot = firestoreSdk.onSnapshot(
        userDocument,
        {includeMetadataChanges: true},
        callbacks.onSnapshot,
        function () { callbacks.onStatus('err'); }
      );
    });
  } catch (error) {
    firebaseReady = false;
    callbacks.onStatus('local');
    throw error;
  }
}

export function signInWithGoogle() {
  if (!firebaseReady || !auth) return Promise.reject(new Error('Firebase non è disponibile.'));
  return authSdk.signInWithPopup(auth, new authSdk.GoogleAuthProvider());
}

export function signOutCurrentUser() {
  if (!firebaseReady || !auth) return Promise.reject(new Error('Firebase non è disponibile.'));
  return authSdk.signOut(auth);
}

export function saveUserData(update) {
  const ref = userDocument, owner = currentUser;
  if (!firebaseReady || !ref || !owner) return Promise.reject(new Error('Registro cloud indisponibile.'));
  return firestoreSdk.runTransaction(db, async transaction => {
    const snapshot = await transaction.get(ref);
    if (currentUser !== owner || deletingAccount) throw new Error('Sessione cambiata.');
    const data = update(snapshot.exists() ? snapshot.data() : null);
    transaction.set(ref, data);
    return data;
  });
}

export function refreshUserData() {
  if (!userDocument || deletingAccount) return Promise.reject(new Error('Registro cloud indisponibile.'));
  return firestoreSdk.getDocFromServer(userDocument);
}

/**
 * Elimina prima il documento privato e poi l'utente Firebase Authentication.
 * La riautenticazione Google è richiesta da Firebase per le operazioni sensibili.
 */
export async function deleteCurrentAccount(password) {
  if (!firebaseReady || !auth || !currentUser || !userDocument) {
    throw new Error('Devi aver effettuato l’accesso per eliminare l’account.');
  }
  const user = currentUser;
  deletingAccount = true;
  documentDeletedOnLastAttempt = false;

  try {
    if(user.providerData.some(p=>p.providerId==='password')){
      await authSdk.reauthenticateWithCredential(user,authSdk.EmailAuthProvider.credential(user.email,password));
    } else await authSdk.reauthenticateWithPopup(user, new authSdk.GoogleAuthProvider());

    // Interrompe il listener prima di cancellare il documento: non deve tentare di risalvarlo.
    if (unsubscribeSnapshot) {
      unsubscribeSnapshot();
      unsubscribeSnapshot = null;
    }

    await firestoreSdk.deleteDoc(userDocument);
    documentDeletedOnLastAttempt = true;
    await authSdk.deleteUser(user);

    userDocument = null;
    currentUser = null;

    // Elimina, quando possibile, anche la cache persistente Firestore di questo browser.
    // Se un'altra scheda usa ancora il database, Firebase può rifiutare la pulizia:
    // in quel caso il documento cloud e l'account risultano comunque eliminati.
    try {
      await firestoreSdk.terminate(db);
      await firestoreSdk.clearIndexedDbPersistence(db);
    } catch (cacheError) {
      // Pulizia della cache best-effort; non annulla la cancellazione cloud già completata.
    }
  } catch (error) {
    if (documentDeletedOnLastAttempt) {
      try {
        await firestoreSdk.terminate(db);
        await firestoreSdk.clearIndexedDbPersistence(db);
      } catch (cacheError) {
        // La cancellazione cloud del documento è già avvenuta; la pulizia locale resta best-effort.
      }
    }
    throw error;
  } finally {
    deletingAccount = false;
  }
}

export function isDeletingAccount() {
  return deletingAccount;
}

export function wasDocumentDeletedOnLastAttempt() {
  return documentDeletedOnLastAttempt;
}

export async function emailAccount(mode,email,password){
  if(!firebaseReady) throw new Error('Servizio indisponibile');
  if(mode==='reset') return authSdk.sendPasswordResetEmail(auth,email);
  if(mode==='register') return authSdk.createUserWithEmailAndPassword(auth,email,password);
  return authSdk.signInWithEmailAndPassword(auth,email,password);
}
