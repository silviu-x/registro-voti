const repository = 'silviu-x/registro-voti-android';
const dismissalKey = 'registro-voti.android-offer.dismissed';

async function showAndroidOffer() {
  if (!/Android/i.test(navigator.userAgent) || !/Mobile/i.test(navigator.userAgent)) return;
  try {
    if (localStorage.getItem(dismissalKey)) return;
  } catch { /* Il browser può disabilitare la memoria locale. */ }

  const offer = document.getElementById('androidOffer');
  const link = document.getElementById('androidDownload');
  document.getElementById('dismissAndroid').addEventListener('click', () => {
    offer.hidden = true;
    try { localStorage.setItem(dismissalKey, '1'); } catch { /* Chiuso per questa visita. */ }
  });
  offer.hidden = false;

  link.addEventListener('click', async event => {
    if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (link.getAttribute('aria-busy')==='true') return;
    link.setAttribute('aria-busy','true');
    const fallback=link.href;
    try {
      const response = await fetch('https://api.github.com/repos/' + repository + '/releases/latest');
      if (!response.ok) throw new Error('Release non disponibile');
      const release = await response.json();
      const assets = release.assets.filter(asset =>
        asset.state === 'uploaded' && /\.apk$/i.test(asset.name) &&
        asset.browser_download_url.startsWith('https://github.com/' + repository + '/releases/download/')
      );
      const apk = assets.length === 1 ? assets[0] : assets.find(asset => /universal/i.test(asset.name));
      if (apk) {
        link.href = apk.browser_download_url;
        link.textContent = 'Scarica l’APK';
      }
    } catch { link.href=fallback; }
    finally { link.removeAttribute('aria-busy'); window.location.assign(link.href); }
  });
}

showAndroidOffer();
