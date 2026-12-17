/** Gestione centralizzata di tema chiaro/scuro e grafica, persistenti tra le visite. */
const THEME_KEY = 'registro-voti-theme';
const DESIGN_KEY = 'registro-voti-design';
let activeTheme = 'light';
let activeDesign = '';

/** Grafiche selezionabili. La prima è quella di sempre e usa i gradienti, le altre hanno una palette propria. */
export const DESIGNS = [
  ['', 'Classica', 'La grafica di sempre, con il gradiente a scelta.', ['#08203e', '#557c93', '#f3f5fa', '#2e5ad6']],
  ['01', 'Quaderno a quadretti', 'Penna blu per i voti buoni, rossa per gli altri.', ['#fbfcff', '#1b3e9a', '#d3222a', '#ffe96b']],
  ['02', 'Lavagna', 'Gesso su ardesia, oppure pennarelli su lavagna bianca.', ['#1d2b28', '#f1efe4', '#ffd86b', '#8ccbff']],
  ['03', 'Pagella', 'Un documento con carta filigranata e timbro.', ['#f1f5ef', '#1d5a43', '#6a2c8e', '#a8241c']],
  ['04', 'Svizzero', 'Una griglia, un rosso, numeri enormi.', ['#f4f4f2', '#111111', '#e4002b', '#7a7a75']],
  ['05', 'Neo-brutalista', 'Bordi spessi, ombre piene, etichette colorate.', ['#efeaff', '#ffe14d', '#2f4cff', '#ff5c7a']],
  ['06', 'Terminale', 'Monitor a fosfori ambra, oppure carta termica.', ['#120d05', '#ffbf3d', '#ffd37a', '#ff5a47']],
  ['07', 'Vetro aero', 'Cielo, vetro smerigliato e bottoni a gel.', ['#2ea8f2', '#e9fff0', '#0a8fe0', '#37c964']],
  ['08', 'Bento pastello', 'Tessere pastello e una barra flottante.', ['#faf8f4', '#e4dcfd', '#cff3df', '#2b2bd9']],
  ['09', 'Risograph', 'Due inchiostri stampati fuori registro.', ['#f5f3ee', '#0a64b5', '#ff3d9a', '#ffe73a']],
  ['10', 'Cianotipia', 'Disegno tecnico su blu, o inchiostro blu su carta.', ['#0c4378', '#ffffff', '#ffe27a', '#bfeaff']],
  ['11', 'Desktop anni 90', 'Finestre, bottoni in rilievo e barra delle applicazioni.', ['#008080', '#c0c0c0', '#000080', '#39ff5a']]
];
const DESIGN_IDS = DESIGNS.map(item => item[0]);

export function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (error) { /* Tema predefinito se lo storage è bloccato. */ }
  activeTheme = saved === 'light' || saved === 'dark' ? saved : 'light';
  document.documentElement.dataset.theme = activeTheme;
  updateThemeColor();
  return activeTheme;
}

export function setTheme(theme) {
  if (theme !== 'light' && theme !== 'dark') return activeTheme;
  activeTheme = theme;
  document.documentElement.dataset.theme = theme;
  updateThemeColor();
  try { localStorage.setItem(THEME_KEY, theme); } catch (error) { /* La UI resta utilizzabile anche senza storage. */ }
  return activeTheme;
}

function updateThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = '#08203e';
}

export function getTheme() {
  return activeTheme;
}

/** Carica i fogli di stile della grafica scelta e toglie quelli della precedente. */
function applyDesign(id) {
  const root = document.documentElement;
  document.querySelectorAll('link[data-design-css]').forEach(link => link.remove());
  if (!id) { delete root.dataset.design; return; }
  root.dataset.design = id;
  ['fonts', 'common', 'd' + id].forEach(name => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('../css/designs/' + name + '.css', import.meta.url).href;
    link.dataset.designCss = '';
    // I grafici si disegnano sulla larghezza reale, quindi li ridisegniamo a stile caricato.
    link.addEventListener('load', () => window.dispatchEvent(new Event('resize')));
    document.head.append(link);
  });
}

export function initDesign() {
  let saved = '';
  try { saved = localStorage.getItem(DESIGN_KEY) || ''; } catch (error) { /* Grafica classica se lo storage è bloccato. */ }
  activeDesign = DESIGN_IDS.includes(saved) ? saved : '';
  // Lo script in index.html può aver già inserito i fogli di stile.
  const loaded = document.documentElement.dataset.design === activeDesign && (!activeDesign || document.querySelector('link[data-design-css]'));
  if (!loaded) applyDesign(activeDesign);
  return activeDesign;
}

export function setDesign(id) {
  if (!DESIGN_IDS.includes(id)) return activeDesign;
  activeDesign = id;
  applyDesign(id);
  try { localStorage.setItem(DESIGN_KEY, id); } catch (error) { /* La UI resta utilizzabile anche senza storage. */ }
  return activeDesign;
}

export function getDesign() {
  return activeDesign;
}
