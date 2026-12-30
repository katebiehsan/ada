// Ada: Java-Editor. Oberflaeche aus Second Brain, darunter echtes Java 25 (engine.js).
import { JavaEngine } from '../engine.js';

const edAppend = (...els) => { els.forEach(e => e && e.setAttribute && e.setAttribute('data-ed', '')); document.body.append(...els); };
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOUCH = matchMedia('(pointer: coarse)').matches;
// iPhone nach Geraet, nicht nach Fensterbreite (sonst zaehlt schmales Split View als iPhone)
const IS_PHONE = TOUCH && Math.min(screen.width, screen.height) < 600;
const phone = () => IS_PHONE;
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const $ = (s, el) => (el || document).querySelector(s);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const ICON = {
  plus: SFI('plus', { b: 2.4 }),
  run: SFI('play.fill'),
  stop: SFI('stop.fill'),
  close: SFI('xmark', { b: 2.4 }),
  doc: SFI('document', { b: 2.4 }),
  chev: SFI('chevron.down', { b: 3 }),
  enter: SFI('return', { b: 2.4 }),
  pencil: SFI('pencil', { b: 2.4 }),
  copy: SFI('document.on.document', { b: 2.4 }),
  trash: SFI('trash', { b: 2.4 }),
  gear: SFI('gearshape', { b: 2.4 }),
  share: SFI('square.and.arrow.up', { b: 2.4 }),
  import: SFI('square.and.arrow.down', { b: 2.4 }),
  folder: SFI('folder', { b: 2.4 }),
  undo: SFI('arrow.uturn.backward', { b: 2.4 }),
  redo: SFI('arrow.uturn.forward', { b: 2.4 }),
  find: SFI('magnifyingglass', { b: 2.4 }),
  fmt: SFI('text.alignleft', { b: 2.4 }),
  cmt: SFI('text.quote', { b: 2.4 }),
  up: SFI('chevron.up', { b: 3 })
};
const ico = k => h('span', { html: ICON[k], style: 'display:contents' });

// ---------- Speicher (Browser) ----------
const LS_FILES = 'ada.files.v1', LS_OPEN = 'ada.open.v1', LS_PREF = 'ada.pref.v1';
// Einmalig: vorhandene Dateien unter die aktuellen Schlüssel holen (erkannt an der Endung)
try {
  const old = Object.keys(localStorage).find((k) => k !== LS_FILES && k.endsWith('.files.v1'));
  if (old && !localStorage.getItem(LS_FILES)) {
    const pre = old.slice(0, -'.files.v1'.length);
    for (const [from, to] of [[old, LS_FILES], [pre + '.open.v1', LS_OPEN], [pre + '.pref.v1', LS_PREF]]) {
      const v = localStorage.getItem(from);
      if (v !== null) { localStorage.setItem(to, v); localStorage.removeItem(from); }
    }
  }
} catch {}
function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

const S = {
  files: new Map(), openId: null, seeded: false, view: 'code', run: null, out: [], pref: lsGet(LS_PREF) || {}
};
function saveLocal() {
  clearTimeout(saveT);
  const o = {};
  for (const [id, f] of S.files) o[id] = { name: f.name, code: f.code, t: f.t, del: !!f.del };
  if (!lsSet(LS_FILES, o) && window.SBToast) SBToast({ title: 'Nicht gespeichert. Speicher voll oder gesperrt.', type: 'error' });
  lsSet(LS_OPEN, S.openId);
}
let saveT = null;
function saveLocalSoon() { clearTimeout(saveT); saveT = setTimeout(saveLocal, 250); }
(() => {
  const o = lsGet(LS_FILES);
  if (o && typeof o === 'object') for (const id in o) {
    const f = o[id];
    if (f && typeof f.name === 'string' && typeof f.code === 'string') S.files.set(id, { id, name: f.name, code: f.code, t: +f.t || 0, del: !!f.del });
  }
  S.openId = lsGet(LS_OPEN);
})();
const visible = () => [...S.files.values()].filter(f => !f.del).sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }));
const cur = () => { const f = S.files.get(S.openId); return f && !f.del ? f : null; };
const newId = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- Dateien ----------
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RESERVED = new Set(('abstract assert boolean break byte case catch char class const continue default do double else enum extends false final finally float for goto if implements import instanceof int interface long native new null package private protected public return short static strictfp super switch synchronized this throw throws transient true try var void volatile while yield record String _').split(' '));
const HELLO = 'void main() {\n    IO.println("Hello World!");\n}\n';
const TEMPLATES = [
  { id: 'vl', title: 'Hello World', sub: 'void main() wie in der Vorlesung', code: () => HELLO, pos: [1, 31] },
  { id: 'input', title: 'Mit Eingabe', sub: 'IO.readln und IO.println', code: () => 'void main() {\n    String eingabe = IO.readln("Eingabe: ");\n    IO.println("Du hast " + eingabe + " eingegeben.");\n}\n', pos: [1, 4] },
  { id: 'class', title: 'Klassisch', sub: 'public class mit static main', code: n => 'public class ' + n + ' {\n\n    public static void main(String[] args) {\n        System.out.println("Hello World!");\n    }\n}\n', pos: [3, 43] },
  { id: 'scanner', title: 'Scanner', sub: 'Eingabe mit java.util.Scanner', code: n => 'import java.util.Scanner;\n\npublic class ' + n + ' {\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        System.out.print("Zahl: ");\n        int zahl = sc.nextInt();\n        System.out.println("Doppelt: " + zahl * 2);\n    }\n}\n', pos: [6, 8] }
];
function normName(raw) {
  let n = (raw || '').trim().replace(/\.java$/i, '').replace(/\s+/g, '');
  return n;
}
function nameError(base, exceptId) {
  if (!base) return 'Gib einen Namen ein.';
  if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(base)) return 'Nur Buchstaben, Ziffern und _, am Anfang keine Ziffer. Umlaute und Leerzeichen gehen nicht.';
  if (RESERVED.has(base)) return 'Dieser Name ist in Java reserviert.';
  if (visible().some(f => f.id !== exceptId && f.name.toLowerCase() === (base + '.java').toLowerCase())) return 'Eine Datei mit diesem Namen gibt es schon.';
  return '';
}
function createFile(name, code) {
  const f = { id: newId(), name, code, t: Date.now(), del: false };
  S.files.set(f.id, f);
  saveLocalSoon(); renderFiles();
  return f;
}
function touch(f) { f.t = Date.now(); saveLocalSoon(); }
function openFile(id) {
  const f = S.files.get(id);
  if (!f || f.del) return;
  if (S.openId && S.openId !== id) saveLocal();
  if (S.openId !== id) stopRun(false);
  S.openId = id;
  lsSet(LS_OPEN, id);
  loadIntoEditor(f, false);
  renderFiles(); renderBar();
  resetConsole();
}
function relTime(t) {
  const d = Date.now() - t;
  if (d < 60e3) return 'gerade eben';
  if (d < 3600e3) return 'vor ' + Math.round(d / 60e3) + ' Min.';
  if (d < 86400e3) return 'vor ' + Math.round(d / 3600e3) + ' Std.';
  if (d < 2 * 86400e3) return 'gestern';
  return new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
}

// ---------- Oberfläche ----------
const app = h('div', { id: 'ed-app' });
const fileList = h('div', { class: 'files', role: 'list' });
// Titel-Menue: Dateiliste, Aktionen, Programmdateien
const titleName = h('b', null, '');
const titleBtn = h('button', { class: 'edt', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Dateien', onclick: () => setMenu(!menuOpen()) }, titleName, ico('chev'));
const menuItem = (icon, label, fn, cls) => h('button', { class: 'fm-it' + (cls ? ' ' + cls : ''), type: 'button', role: 'menuitem', onclick: () => { setMenu(false); fn(); } }, ico(icon), h('span', null, label));
const bootEl = h('span', null, 'Java wird geladen …');
const syncEl = h('div', { class: 'sync', 'data-s': 'loading' }, h('i'), bootEl);
const trashBtn = h('button', { class: 'iconbtn sm', type: 'button', 'aria-label': 'Papierkorb', title: 'Papierkorb', hidden: true, onclick: () => { setMenu(false); trashSheet(); }, html: ICON.trash });
const fmenu = h('div', { class: 'fmenu', role: 'menu', 'aria-label': 'Dateien' },
  h('div', { class: 'fm-h' }, 'Dateien'),
  fileList,
  h('div', { class: 'fm-sep' }),
  menuItem('plus', 'Neue Datei', () => newFileSheet()),
  h('div', { class: 'fm-row' },
    menuItem('copy', 'Duplizieren', () => { const f = cur(); if (f) dupFile(f); }),
    menuItem('pencil', 'Umbenennen …', () => fileSheet()),
    menuItem('trash', 'Löschen', () => { const f = cur(); if (f) deleteFile(f); }, 'danger')),
  h('div', { class: 'fm-sep' }),
  menuItem('find', 'Suchen und Ersetzen …', () => fOpenBar(true)),
  menuItem('cmt', 'Zeile kommentieren', () => toggleComment(cm)),
  menuItem('fmt', 'Code formatieren', () => formatCode(cm)),
  h('div', { class: 'fm-sep' }),
  menuItem('import', 'Importieren …', () => picker.click()),
  menuItem('share', 'Teilen …', () => shareFile()),
  menuItem('folder', 'Programmdateien …', () => dataSheet()),
  h('div', { class: 'fm-sep' }),
  h('div', { class: 'fm-foot' },
    syncEl,
    trashBtn,
    h('button', { class: 'iconbtn sm', type: 'button', 'aria-label': 'Hilfe und Einstellungen', title: 'Hilfe und Einstellungen', onclick: () => { setMenu(false); infoSheet(); }, html: ICON.gear })));
const menuOpen = () => fmenu.classList.contains('open');
function setMenu(open) {
  if (open === menuOpen()) return;
  if (open) {
    renderFiles();
    const r = titleBtn.getBoundingClientRect();
    fmenu.style.left = Math.max(8, Math.round(r.left)) + 'px';
    fmenu.style.top = Math.round(r.bottom + 6) + 'px';
  }
  fmenu.classList.toggle('open', open);
  titleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
document.addEventListener('pointerdown', e => { if (menuOpen() && !fmenu.contains(e.target) && !titleBtn.contains(e.target)) setMenu(false); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && menuOpen()) { e.preventDefault(); setMenu(false); titleBtn.focus(); } });

// ---------- Import und Teilen ----------
const picker = h('input', { type: 'file', accept: '.java,.txt,.json,text/plain,application/json', multiple: true, hidden: true });
picker.addEventListener('change', async () => {
  const picked = [...picker.files];
  picker.value = '';
  let last = null, count = 0;
  for (const file of picked) {
    if (/\.json$/i.test(file.name)) { await restoreBackup(file); continue; }
    const raw = file.name.replace(/\.(java|txt)$/i, '').replace(/[^A-Za-z0-9_$]/g, '_').replace(/^(?=\d)/, '_') || 'Import';
    let base = raw, i = 2;
    while (nameError(base) && i < 1000) base = raw + i++;
    last = createFile(base + '.java', await file.text()); count++;
  }
  if (last) { openFile(last.id); toast(count === 1 ? 'Importiert' : count + ' Dateien importiert'); }
  else if (!cur() && visible().length) openFile(visible()[0].id);
});
// Alles sichern: eine JSON-Datei mit allen Dateien; Laden legt sie dazu, nichts wird überschrieben ('ada' bleibt als Kennung alter Sicherungen)
async function sendFile(file) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function backupAll() {
  saveLocal();
  const files = visible().map(f => ({ name: f.name, code: f.code, t: f.t }));
  if (!files.length) { toast('Noch nichts zu sichern'); return; }
  const day = new Date().toISOString().slice(0, 10);
  await sendFile(new File([JSON.stringify({ app: 'ada', v: 1, saved: day, pref: S.pref, files }, null, 1)], 'Ada-Sicherung-' + day + '.json', { type: 'application/json' }));
}
async function restoreBackup(file) {
  let d = null;
  try { d = JSON.parse(await file.text()); } catch (e) { /* unten */ }
  if (!d || d.app !== 'ada' || !Array.isArray(d.files)) { toast({ title: 'Keine Ada-Sicherung', desc: file.name, type: 'error' }); return 0; }
  let n = 0;
  for (const x of d.files) {
    if (!x || typeof x.name !== 'string' || typeof x.code !== 'string') continue;
    const raw = x.name.replace(/\.java$/i, '').replace(/[^A-Za-z0-9_$]/g, '_').replace(/^(?=\d)/, '_') || 'Import';
    let base = raw, i = 2;
    while (nameError(base) && i < 1000) base = raw + i++;
    createFile(base + '.java', x.code); n++;
  }
  toast(n === 1 ? '1 Datei geladen' : n + ' Dateien geladen');
  return n;
}
async function shareFile() {
  const f = cur();
  if (!f) return;
  await sendFile(new File([f.code], f.name, { type: 'text/plain' }));
}

// Ein Knopf für Ausführen und Stopp: läuft das Programm (oder wartet auf Eingabe), ist er der Stopp (setStatus tauscht Symbol und Beschriftung)
const RUN_TITLE = 'Ausführen (' + (IS_MAC ? '⌘' : 'Strg') + ' Enter)';
const runBtn = h('button', { class: 'btn primary run', onclick: () => runBtn.classList.contains('busy') ? stopRun(true) : run(), title: RUN_TITLE, 'aria-label': 'Ausführen' }, ico('run'));
// Klammerpaare für die Bildschirmtastatur von iOS (siehe inputRead)
const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"' };
const pairsOn = () => S.pref.pairs !== false;
const hintsOn = () => S.pref.hints !== false;
function quoteOpens(line, ch) {
  let n = 0;
  for (let i = 0; i < ch; i++) { if (line[i] === '\\') { i++; continue; } if (line[i] === '"') n++; }
  return n % 2 === 0;
}

const edHost = h('div', { class: 'edhost' }, h('div', { class: 'loading-ed', id: 'ed-loading' }, 'Dateien werden geladen …'));
const MOD = IS_MAC ? '⌘' : 'Strg';
// Suchen und Ersetzen (Leiste über dem Code)
const fIn = (ph, label, enter) => h('input', { type: 'text', placeholder: ph, 'aria-label': label, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: enter });
const fFind = fIn('Suchen', 'Suchen', 'search');
const fRepl = fIn('Ersetzen durch', 'Ersetzen durch', 'done');
const fCount = h('span', { class: 'f-count', 'aria-live': 'polite' });
const fCase = h('button', { class: 'f-tg', type: 'button', 'aria-pressed': 'false', 'aria-label': 'Groß- und Kleinschreibung beachten', title: 'Groß- und Kleinschreibung beachten' }, 'Aa');
const fToggle = h('button', { class: 'iconbtn f-rt', type: 'button', 'aria-expanded': 'false', 'aria-label': 'Ersetzen ein- oder ausblenden', title: 'Ersetzen' }, ico('chev'));
const fPrev = h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Vorheriger Treffer', title: 'Vorheriger Treffer (⇧' + MOD + ' G)', html: ICON.up });
const fNext = h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Nächster Treffer', title: 'Nächster Treffer (' + MOD + ' G)' }, ico('chev'));
const fClose = h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Suche schließen', title: 'Schließen (Esc)', html: ICON.close });
const fOne = h('button', { class: 'f-txt', type: 'button' }, 'Ersetzen');
const fAll = h('button', { class: 'f-txt', type: 'button' }, 'Alle');
const fBar = h('div', { class: 'fbar', role: 'search', 'aria-label': 'Suchen und Ersetzen' },
  h('div', { class: 'f-row' }, fToggle, h('div', { class: 'f-box' }, fFind, fCount), fCase, fPrev, fNext, fClose),
  h('div', { class: 'f-row rep' }, h('span', { class: 'f-sp' }), h('div', { class: 'f-box' }, fRepl), fOne, fAll));
const paneCode = h('section', { class: 'pane code', 'aria-label': 'Code' }, fBar, edHost);

const statusEl = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
const outEl = h('pre', { class: 'out' });
const extraEl = h('div');
const cscroll = h('div', { class: 'cscroll' }, outEl, extraEl);
const inField = h('input', { type: 'text', id: 'console-input', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'send', placeholder: 'Eingabe', disabled: true, 'aria-label': 'Eingabe für das Programm' });
const sendBtn = h('button', { class: 'iconbtn sm', 'aria-label': 'Eingabe senden', disabled: true, onclick: () => sendInput(), html: ICON.enter });
const cin = h('div', { class: 'cin' }, h('span', { class: 'prompt', 'aria-hidden': 'true' }, '›'), inField, sendBtn);
inField.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sendInput(); } });
const conGrip = h('div', { class: 'cgrip', 'aria-hidden': 'true' });
const conHead = h('div', { class: 'chead', title: 'Tippen: ein- oder ausklappen (' + (IS_MAC ? '⌘' : 'Strg') + ' J) · Ziehen: Höhe', 'aria-expanded': 'false' }, h('b', null, 'Konsole'), statusEl);
// iPhone: der Stand des einmaligen Java-Downloads steht in der Konsolenleiste statt als Meldung über dem Code
const offEl = h('span', { class: 'off-hint' });
conHead.append(offEl);
window.Offline?.watch(t => { offEl.textContent = t.startsWith('Lädt') ? t : ''; });
const paneCon = h('section', { class: 'pane console', 'aria-label': 'Konsole' },
  conGrip, conHead, cscroll, cin);
const panes = h('div', { class: 'panes' }, paneCode, paneCon);
const main = h('main', { class: 'main' }, panes);
app.append(main);
edAppend(app, fmenu, picker);
document.getElementById('title-slot').append(titleBtn);
const undoBtn = h('button', { class: 'iconbtn hist', type: 'button', 'aria-label': 'Rückgängig', title: 'Rückgängig (' + MOD + ' Z)', disabled: true, html: ICON.undo });
const redoBtn = h('button', { class: 'iconbtn hist', type: 'button', 'aria-label': 'Wiederholen', title: 'Wiederholen (⇧' + MOD + ' Z)', disabled: true, html: ICON.redo });
document.getElementById('act-slot').append(undoBtn, redoBtn, runBtn);
// Gemeinsamer Toast (js/toast.js): toast('Text') oder toast({ title, desc, type, action })
function toast(msg) { return SBToast(msg); }

// Höhe an sichtbaren Bereich anpassen (Bildschirmtastatur)
if (window.visualViewport) {
  const vv = window.visualViewport;
  const fit = () => { document.documentElement.style.setProperty('--app-h', Math.round(vv.height) + 'px'); };
  vv.addEventListener('resize', fit); fit();
}
// iPad im Fenster statt im Vollbild: Platz für die Fensterknöpfe (css/app.css). Safari meldet den Bildschirm immer hochkant.
if (TOUCH && !IS_PHONE && (navigator.standalone || matchMedia('(display-mode: standalone)').matches)) {
  const kurz = Math.min(screen.width, screen.height), lang = Math.max(screen.width, screen.height), root = document.documentElement;
  const nah = (a, b) => Math.abs(a - b) <= 4;
  const pruefe = () => {
    const w = innerWidth, hoch = nah(w, kurz) && innerHeight > w;
    let fenster = !(nah(w, lang) || hoch);
    // Volle Breite, aber niedriger: Fenster, außer die Bildschirmtastatur nimmt den Platz (dann bleibt der Stand)
    if (!fenster && (hoch ? lang : kurz) - innerHeight > 100) {
      const a = document.activeElement;
      fenster = a && (a.isContentEditable || /^(INPUT|TEXTAREA)$/.test(a.tagName)) ? root.hasAttribute('data-fenster') : true;
    }
    root.toggleAttribute('data-fenster', fenster);
  };
  addEventListener('resize', pruefe); pruefe();
}

// ---------- Editor ----------
const cm = CodeMirror(edHost, {
  value: '', mode: 'text/x-java', lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: false, smartIndent: true,
  matchBrackets: true, autoCloseBrackets: S.pref.pairs !== false, styleActiveLine: true, lineWrapping: IS_PHONE,
  inputStyle: TOUCH ? 'contenteditable' : 'textarea', spellcheck: false, autocorrect: false, autocapitalize: false,
  gutters: ['CodeMirror-linenumbers', 'err-gutter'],
  extraKeys: {
    Tab: c => c.somethingSelected() ? c.indentSelection('add') : c.replaceSelection('    ', 'end'),
    'Shift-Tab': c => c.indentSelection('subtract'),
    'Cmd-Enter': () => run(), 'Ctrl-Enter': () => run(), 'Cmd-R': () => run(), 'Ctrl-R': () => run(),
    'Cmd-S': () => { saveNow(); }, 'Ctrl-S': () => { saveNow(); },
    'Cmd-/': c => toggleComment(c), 'Ctrl-/': c => toggleComment(c),
    'Cmd-D': c => dupLine(c), 'Ctrl-D': c => dupLine(c),
    'Alt-Up': c => moveLines(c, -1), 'Alt-Down': c => moveLines(c, 1),
    'Cmd-Alt-L': c => formatCode(c), 'Ctrl-Alt-L': c => formatCode(c), 'Shift-Alt-F': c => formatCode(c),
    Esc: c => { if (!fOpenNow()) return CodeMirror.Pass; fCloseBar(); }
  }
});
// Umgebrochene Zeilen (iPhone) bleiben eingerückt, wie in IntelliJ: hängender Einzug
cm.on('renderLine', (inst, line, elt) => {
  if (!inst.getOption('lineWrapping')) return;
  const off = CodeMirror.countColumn(line.text, null, inst.getOption('tabSize')) * inst.defaultCharWidth();
  elt.style.textIndent = '-' + off + 'px';
  elt.style.paddingLeft = (4 + off) + 'px';
});

// ---------- Bearbeiten: Verlauf, Kommentar, Zeilen, Formatieren ----------
function updateHist() {
  const n = cm.historySize();
  undoBtn.disabled = !n.undo; redoBtn.disabled = !n.redo;
}
undoBtn.addEventListener('pointerdown', e => e.preventDefault()); // Fokus (und Tastatur) im Code lassen
redoBtn.addEventListener('pointerdown', e => e.preventDefault());
undoBtn.addEventListener('click', () => { cm.undo(); updateHist(); });
redoBtn.addEventListener('click', () => { cm.redo(); updateHist(); });
cm.on('cursorActivity', updateHist);

function selLines(c) {
  const set = new Set();
  for (const s of c.listSelections()) {
    const a = s.from(), b = s.to();
    const end = (b.line > a.line && b.ch === 0) ? b.line - 1 : b.line; // Auswahl bis Zeilenanfang nimmt die letzte Zeile nicht mit
    for (let l = a.line; l <= end; l++) set.add(l);
  }
  return [...set].sort((x, y) => x - y);
}
function toggleComment(c) {
  const lines = selLines(c).filter(l => c.getLine(l).trim());
  if (!lines.length) return;
  const all = lines.every(l => /^\s*\/\//.test(c.getLine(l)));
  c.operation(() => {
    if (all) {
      for (const l of lines) {
        const t = c.getLine(l), i = t.search(/\S/);
        const n = t.startsWith('// ', i) ? 3 : 2;
        c.replaceRange('', { line: l, ch: i }, { line: l, ch: i + n });
      }
    } else {
      const col = Math.min(...lines.map(l => c.getLine(l).search(/\S/)));
      for (const l of lines) c.replaceRange('// ', { line: l, ch: col });
    }
  });
}
function dupLine(c) {
  const s = c.listSelections()[0], a = s.from(), b = s.to();
  c.operation(() => {
    if (s.empty()) {
      const t = c.getLine(a.line);
      c.replaceRange('\n' + t, { line: a.line, ch: t.length });
      c.setCursor({ line: a.line + 1, ch: a.ch });
    } else {
      const t = c.getRange(a, b);
      c.replaceRange(t, b);
      const e = c.posFromIndex(c.indexFromPos(b) + t.length);
      c.setSelection(b, e);
    }
  });
}
function moveLines(c, dir) {
  const s = c.listSelections()[0], lines = selLines(c);
  const a = lines[0], b = lines[lines.length - 1];
  if (dir < 0 ? a === 0 : b >= c.lastLine()) return;
  const block = c.getRange({ line: a, ch: 0 }, { line: b, ch: c.getLine(b).length });
  c.operation(() => {
    if (dir < 0) c.replaceRange(block + '\n' + c.getLine(a - 1), { line: a - 1, ch: 0 }, { line: b, ch: c.getLine(b).length });
    else c.replaceRange(c.getLine(b + 1) + '\n' + block, { line: a, ch: 0 }, { line: b + 1, ch: c.getLine(b + 1).length });
    c.setSelection({ line: s.anchor.line + dir, ch: s.anchor.ch }, { line: s.head.line + dir, ch: s.head.ch });
  });
}
// Einrückung richten (auswahl oder ganze Datei); leere Zeilen bleiben leer
function formatCode(c) {
  const sel = c.somethingSelected();
  const from = sel ? c.getCursor('from').line : c.firstLine(), to = sel ? c.getCursor('to').line : c.lastLine();
  c.operation(() => {
    for (let l = from; l <= to; l++) {
      if (!c.getLine(l).trim()) continue;
      if (l > c.firstLine()) c.getStateAfter(l - 1, true); // Zustand genau berechnen, sonst gilt eine Leerzeile als oberste Ebene
      c.indentLine(l, 'smart');
    }
  });
}

// ---------- Suchen und Ersetzen ----------
let fList = [], fMarks = [], fCurMark = null, fTimer = null;
const fOpenNow = () => fBar.classList.contains('open');
const fCaseOn = () => fCase.getAttribute('aria-pressed') === 'true';
const posCmp = (a, b) => a.line - b.line || a.ch - b.ch;
function fClear() { fMarks.forEach(m => m.clear()); fMarks = []; if (fCurMark) { fCurMark.clear(); fCurMark = null; } }
function fMark() {
  fClear(); fList = [];
  const q = fFind.value;
  if (q) cm.operation(() => {
    const c = cm.getSearchCursor(q, { line: 0, ch: 0 }, { caseFold: !fCaseOn() });
    while (c.findNext() && fList.length < 20000) {
      const r = { from: c.from(), to: c.to() };
      fList.push(r);
      if (fList.length <= 1500) fMarks.push(cm.markText(r.from, r.to, { className: 'cm-find' }));
    }
  });
  fShowCount();
}
function fIndex() {
  const s = cm.listSelections()[0];
  return fList.findIndex(m => posCmp(m.from, s.from()) === 0 && posCmp(m.to, s.to()) === 0);
}
function fShowCount() {
  const q = fFind.value, i = fIndex();
  fCount.classList.toggle('none', !!q && !fList.length);
  fCount.textContent = !q ? '' : !fList.length ? '0' : (i >= 0 ? (i + 1) + '/' : '') + fList.length + (fList.length >= 20000 ? '+' : '');
}
function fGo(i) {
  const m = fList[i];
  if (fCurMark) fCurMark.clear();
  cm.setSelection(m.from, m.to);
  fCurMark = cm.markText(m.from, m.to, { className: 'cm-find-cur' });
  cm.scrollIntoView({ from: m.from, to: m.to }, 80);
  fShowCount();
}
function fStep(dir, fromStart) {
  if (!fFind.value) { fFind.focus(); return; }
  fMark();
  if (!fList.length) return;
  const s = cm.listSelections()[0];
  let i;
  if (dir > 0) { const p = fromStart ? s.from() : s.to(); i = fList.findIndex(m => posCmp(m.from, p) >= 0); if (i < 0) i = 0; }
  else { const p = s.from(); i = -1; fList.forEach((m, k) => { if (posCmp(m.from, p) < 0) i = k; }); if (i < 0) i = fList.length - 1; }
  fGo(i);
}
function fChanged() { if (!fOpenNow()) return; if (fCurMark) { fCurMark.clear(); fCurMark = null; } clearTimeout(fTimer); fTimer = setTimeout(fMark, 150); }
function fSetReplace(on) { fBar.classList.toggle('rep-open', on); fToggle.setAttribute('aria-expanded', on ? 'true' : 'false'); requestAnimationFrame(() => cm.refresh()); }
function fOpenBar(withReplace) {
  closeOverlay();
  fBar.classList.add('open');
  if (withReplace !== undefined) fSetReplace(!!withReplace);
  const t = cm.getSelection();
  if (t && !t.includes('\n') && t.length <= 200) fFind.value = t;
  fFind.focus(); fFind.select();
  fMark();
  requestAnimationFrame(() => cm.refresh());
}
function fCloseBar() {
  if (!fOpenNow()) return;
  fBar.classList.remove('open'); fClear(); fList = []; fCount.textContent = '';
  requestAnimationFrame(() => cm.refresh());
  cm.focus();
}
function fReplaceOne() {
  if (!fFind.value) return;
  const t = cm.getSelection(), q = fFind.value;
  if (t && (fCaseOn() ? t === q : t.toLowerCase() === q.toLowerCase())) { if (fCurMark) { fCurMark.clear(); fCurMark = null; } cm.replaceSelection(fRepl.value, 'end'); }
  fStep(1);
}
function fReplaceAll() {
  if (!fFind.value) return;
  fMark();
  const n = fList.length;
  if (!n) return;
  const list = fList.slice();
  fClear();
  cm.operation(() => { for (let i = n - 1; i >= 0; i--) cm.replaceRange(fRepl.value, list[i].from, list[i].to, '+replaceAll'); });
  fMark();
  toast({ title: n === 1 ? '1 Treffer ersetzt' : n + ' Treffer ersetzt', type: 'success', action: { label: 'Rückgängig', fn: () => { cm.undo(); fMark(); } } });
}
fFind.addEventListener('input', () => { fMark(); if (fList.length) { const s = cm.listSelections()[0]; const i = fList.findIndex(m => posCmp(m.from, s.from()) >= 0); fGo(i < 0 ? 0 : i); } });
fFind.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fStep(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { e.preventDefault(); fCloseBar(); } });
fRepl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fReplaceOne(); } else if (e.key === 'Escape') { e.preventDefault(); fCloseBar(); } });
fCase.addEventListener('click', () => { fCase.setAttribute('aria-pressed', fCaseOn() ? 'false' : 'true'); fMark(); });
fToggle.addEventListener('click', () => fSetReplace(!fBar.classList.contains('rep-open')));
fPrev.addEventListener('click', () => fStep(-1));
fNext.addEventListener('click', () => fStep(1));
fClose.addEventListener('click', fCloseBar);
fOne.addEventListener('click', fReplaceOne);
fAll.addEventListener('click', fReplaceAll);

let loadingDoc = false;
function loadIntoEditor(f, keepCursor) {
  if (!f) return;
  if (cm.getValue() === f.code) return;
  loadingDoc = true;
  const c = cm.getCursor();
  cm.setValue(f.code);
  if (!keepCursor) cm.clearHistory();
  else cm.setCursor(c);
  loadingDoc = false;
  clearMarks();
  updateHist();
  if (fOpenNow()) fMark();
  requestAnimationFrame(() => cm.refresh());
}
const TYPO = s => s.replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"').replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'").replace(/\u2014/g, '--').replace(/\u2013/g, '-').replace(/\u00A0/g, ' ');
cm.on('beforeChange', (c, ch) => {
  if (ch.origin !== '+input' && ch.origin !== '*compose') return;
  const t = ch.text.map(TYPO);
  if (t.some((x, i) => x !== ch.text[i])) ch.update(ch.from, ch.to, t);
});
cm.on('change', () => {
  if (loadingDoc) return;
  const f = cur();
  if (!f) return;
  f.code = cm.getValue();
  touch(f);
  if (marks.length) clearMarks();
});
cm.on('change', () => { updateHist(); fChanged(); });

// Färbung: Methoden und Klassen zusätzlich zum Java-Modus
const KNOWN_CLS = new Set(['IO', 'System', 'Math', 'String', 'Integer', 'Double', 'Long', 'Character', 'Boolean', 'Arrays', 'Scanner', 'Random', 'StringBuilder', 'Float', 'Short', 'Byte', 'Object']);
const NOT_TYPE = new Set(['return', 'new', 'else', 'throw', 'case', 'yield', 'do', 'in', 'instanceof']);
const FLOW = new Set(['if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'return', 'yield', 'new', 'throw', 'throws', 'try', 'catch', 'finally']);
const KW_PAREN = new Set(['if', 'for', 'while', 'switch', 'catch', 'synchronized', 'return', 'new', 'throw', 'else', 'do', 'try', 'case']);
cm.addOverlay({
  token(stream) {
    if (stream.peek() === ' ' && !/[^ ]/.test(stream.string.slice(0, stream.pos))) {
      const col = stream.pos;
      if (col % 4 === 0 && stream.match(/^ {4}/)) return col === 0 ? null : 'indent';
      stream.next();
      return null;
    }
    if (/[{}()\[\];,.]/.test(stream.peek())) { stream.next(); return 'jpunct'; }
    if (stream.match(/^[A-Za-z_$][\w$]*/)) {
      const w = stream.current();
      if (FLOW.has(w)) return 'jflow';
      // wie in der Vorlage: ein Name vor dem Punkt (System.out, Model.X) ist hellblau
      if (/^[A-Z]/.test(w) && stream.match(/^\s*\./, false)) return 'jobj';
      if (KNOWN_CLS.has(w)) return 'jclass';
      if (/^[A-Z][A-Z0-9_]+$/.test(w)) return 'jconst';
      if (/^[A-Z]/.test(w)) return 'jclass';
      if (!KW_PAREN.has(w) && stream.match(/^\s*\(/, false)) {
        // Deklaration (wie in IntelliJ eigene Farbe): davor steht ein Typ, z. B. "double schnitt(" oder "int[] f("
        const m = /([\w$]+|\]|>)\s+$/.exec(stream.string.slice(0, stream.start));
        return m && !NOT_TYPE.has(m[1]) ? 'jmethod jdecl' : 'jmethod';
      }
      return null;
    }
    stream.next();
    return null;
  }
});

// Bildschirmtastatur von iOS: Klammern ergänzen und Vorschläge zeigen
cm.on('inputRead', (c, ch) => {
  const t = ch.text.join('\n');
  if (t.length !== 1) return;
  if (TOUCH && pairsOn()) {
    const p = cm.getCursor(), line = cm.getLine(p.line), next = line[p.ch];
    if (t === '"') {
      if (next === '"' && quoteOpens(line, p.ch)) { cm.replaceRange('', p, { line: p.line, ch: p.ch + 1 }, 'pair'); return; }
      if (!quoteOpens(line, p.ch) && (next === undefined || /[\s)\]};,]/.test(next))) { cm.replaceRange('"', p, p, 'pair'); cm.setCursor(p); return; }
    } else if (PAIRS[t]) {
      if (next === undefined || /[\s)\]};,]/.test(next)) { cm.replaceRange(PAIRS[t], p, p, 'pair'); cm.setCursor(p); }
    } else if (')]}'.includes(t) && next === t) {
      cm.replaceRange('', p, { line: p.line, ch: p.ch + 1 }, 'pair');
      return;
    }
  }
  if (hintsOn() && !phone() && /[A-Za-z_.]/.test(t)) {
    const tok = cm.getTokenAt(cm.getCursor());
    if (tok.type && /string|comment/.test(tok.type)) return;
    const before = cm.getLine(cm.getCursor().line).slice(0, cm.getCursor().ch);
    if (t === '.' || /[A-Za-z_]\w$/.test(before)) cm.showHint({ hint: javaHint, completeSingle: false, closeCharacters: /[\s()\[\]{};:>,=+\-*\/!&|<"']/ });
  }
});

// ---------- Vorschläge ----------
const JKW = ['abstract', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'continue', 'default', 'do', 'double', 'else', 'false', 'final', 'finally', 'float', 'for', 'if', 'import', 'int', 'long', 'new', 'null', 'private', 'public', 'return', 'short', 'static', 'switch', 'throw', 'throws', 'true', 'try', 'var', 'void', 'while', 'yield'];
const JCLS = ['IO', 'System', 'Math', 'String', 'Integer', 'Double', 'Long', 'Character', 'Boolean', 'Arrays', 'Scanner', 'Random', 'StringBuilder', 'Exception', 'RuntimeException', 'ArithmeticException', 'NumberFormatException', 'IllegalArgumentException', 'ArrayIndexOutOfBoundsException', 'NullPointerException'];
// "name(" = mit Argumenten (Cursor in die Klammer), "name()" = ohne Argumente
const JSTATIC = {
  IO: ['println(', 'print(', 'readln('],
  System: ['out', 'err', 'in', 'exit(', 'currentTimeMillis()', 'nanoTime()'],
  'System.out': ['println(', 'print(', 'printf('], 'System.err': ['println(', 'print('],
  Math: ['abs(', 'max(', 'min(', 'pow(', 'sqrt(', 'round(', 'floor(', 'ceil(', 'random()', 'PI', 'E', 'floorDiv(', 'floorMod(', 'cbrt(', 'hypot(', 'sin(', 'cos(', 'tan(', 'log(', 'log10(', 'exp(', 'signum(', 'toRadians(', 'toDegrees(', 'addExact(', 'multiplyExact('],
  Integer: ['parseInt(', 'valueOf(', 'toString(', 'toBinaryString(', 'toHexString(', 'MAX_VALUE', 'MIN_VALUE', 'max(', 'min(', 'sum(', 'compare('],
  Double: ['parseDouble(', 'valueOf(', 'toString(', 'isNaN(', 'MAX_VALUE', 'MIN_VALUE', 'compare('],
  Long: ['parseLong(', 'MAX_VALUE', 'MIN_VALUE', 'toString('],
  Character: ['isDigit(', 'isLetter(', 'isLetterOrDigit(', 'isUpperCase(', 'isLowerCase(', 'isWhitespace(', 'toUpperCase(', 'toLowerCase(', 'getNumericValue('],
  Boolean: ['parseBoolean('], String: ['valueOf(', 'format(', 'join('],
  Arrays: ['toString(', 'sort(', 'fill(', 'copyOf(', 'copyOfRange(', 'equals(', 'deepToString(']
};
const JINST = {
  String: ['length()', 'charAt(', 'equals(', 'equalsIgnoreCase(', 'compareTo(', 'substring(', 'indexOf(', 'lastIndexOf(', 'contains(', 'startsWith(', 'endsWith(', 'toUpperCase()', 'toLowerCase()', 'trim()', 'strip()', 'isEmpty()', 'isBlank()', 'replace(', 'split(', 'toCharArray()', 'repeat(', 'concat(', 'matches('],
  Scanner: ['nextInt()', 'nextLine()', 'next()', 'nextDouble()', 'nextLong()', 'nextBoolean()', 'hasNext()', 'hasNextInt()', 'hasNextLine()', 'close()'],
  Random: ['nextInt(', 'nextDouble()', 'nextBoolean()', 'nextLong()'],
  StringBuilder: ['append(', 'toString()', 'length()', 'charAt(', 'reverse()', 'insert(', 'deleteCharAt(', 'setCharAt(', 'indexOf('],
  '[]': ['length', 'clone()'],
  Exception: ['getMessage()', 'printStackTrace()', 'toString()']
};
function scanNames(code) {
  const vars = new Map(), methods = new Map();
  const clean = code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
  let m;
  const mre = /\b(?:void|int|long|double|float|boolean|char|byte|short|String|[A-Z]\w*)(?:\[\])*\s+([a-z_$][\w$]*)\s*\(([^)]*)\)\s*(?:throws\s+[\w\s,]+)?\{/g;
  while ((m = mre.exec(clean))) methods.set(m[1], m[2].trim().length > 0);
  const vre = /\b(int|long|double|float|boolean|char|byte|short|String|var|Scanner|Random|StringBuilder|[A-Z]\w*Exception)((?:\s*\[\])*)\s+([a-zA-Z_$][\w$]*)\s*(?=[=;,):\[])/g;
  while ((m = vre.exec(clean))) if (!methods.has(m[3])) vars.set(m[3], m[1] + (m[2] ? '[]' : ''));
  return { vars, methods };
}
function javaHint(c) {
  const cur = c.getCursor();
  const before = c.getLine(cur.line).slice(0, cur.ch);
  const mk = (items, from) => {
    const list = items.map(it => {
      const args = it.endsWith('(');
      const noargs = it.endsWith('()');
      const name = it.replace(/\(\)?$/, '');
      return { text: name + (args || noargs ? '()' : ''), displayText: name + (args ? '(…)' : noargs ? '()' : ''), args, hint: (cm2, data, comp) => {
        cm2.replaceRange(comp.text, data.from, data.to, 'complete');
        if (comp.args) cm2.setCursor({ line: data.from.line, ch: data.from.ch + comp.text.length - 1 });
      } };
    });
    return list.length ? { list, from: { line: cur.line, ch: from }, to: cur } : null;
  };
  let m = /([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)?)\.([A-Za-z_$][\w$]*)?$/.exec(before);
  if (m) {
    const q = m[1], pre = m[2] || '';
    let items = JSTATIC[q];
    if (!items) {
      const { vars } = scanNames(c.getValue());
      const t = vars.get(q.split('.').pop());
      if (t) items = t.endsWith('[]') ? JINST['[]'] : /Exception$/.test(t) ? JINST.Exception : JINST[t];
    }
    if (!items) return null;
    const f = items.filter(x => x.toLowerCase().startsWith(pre.toLowerCase()) && x.replace(/\(\)?$/, '') !== pre);
    return mk(f, cur.ch - pre.length);
  }
  m = /(^|[^\w$.])([A-Za-z_$][\w$]*)$/.exec(before);
  if (!m || m[2].length < 2) return null;
  const pre = m[2];
  const { vars, methods } = scanNames(c.getValue());
  const pool = new Set([...vars.keys(), ...JKW, ...JCLS]);
  const items = [];
  for (const [n, a] of methods) if (n !== 'main') items.push(n + (a ? '(' : '()'));
  for (const n of pool) items.push(n);
  const lp = pre.toLowerCase();
  const f = [...new Set(items)].filter(x => { const n = x.replace(/\(\)?$/, ''); return n.toLowerCase().startsWith(lp) && n !== pre; })
    .sort((a, b) => (b.startsWith(pre) - a.startsWith(pre)) || a.length - b.length || a.localeCompare(b)).slice(0, 12);
  return mk(f, cur.ch - pre.length);
}
function saveNow() { if (cur()) { saveLocal(); toast('Gespeichert'); } }

// Fehler im Editor markieren
let marks = [], errLines = [];
function clearMarks() {
  cm.operation(() => {
    marks.forEach(m => m.clear ? m.clear() : null);
    marks = [];
    cm.clearGutter('err-gutter');
    errLines.forEach(l => { cm.removeLineClass(l, 'background', 'cm-errline'); cm.removeLineClass(l, 'background', 'cm-warnline'); });
    errLines = [];
  });
}
function markLines(list) {
  clearMarks();
  cm.operation(() => {
    const seen = new Set();
    for (const e of list) {
      const ln = (e.line | 0) - 1;
      if (ln < 0 || ln >= cm.lineCount()) continue;
      errLines.push(cm.addLineClass(ln, 'background', e.warn ? 'cm-warnline' : 'cm-errline'));
      // Fehler stehen vor Warnungen in der Liste: ein roter Punkt bleibt rot
      if (!e.warn || !seen.has(ln + '|false')) cm.setGutterMarker(ln, 'err-gutter', h('div', { class: e.warn ? 'err-dot warn' : 'err-dot' }));
      const key = ln + '|' + !!e.warn;
      if (seen.has(key)) continue;
      seen.add(key);
      const w = h('div', { class: e.warn ? 'cm-widget warn' : 'cm-widget' }, e.hint ? h('span', null, e.hint) : null, h('b', null, e.title));
      marks.push(cm.addLineWidget(ln, w));
    }
  });
  // Nur zu Fehlern springen, nicht zu blossen Warnungen
  if (list.length && !list[0].warn) {
    const ln = Math.max(0, (list[0].line | 0) - 1);
    cm.scrollIntoView({ line: ln, ch: 0 }, 80);
  }
}

// ---------- Darstellung ----------
function renderFiles() {
  trashBtn.hidden = !trashed().length;
  const list = visible();
  fileList.replaceChildren(...list.map(f => h('button', {
    class: 'frow', role: 'listitem', 'aria-current': f.id === S.openId ? 'true' : 'false',
    onclick: () => { openFile(f.id); closeOverlay(); }
  }, h('span', { html: ICON.doc, style: 'display:contents' }), h('span', null, h('span', { class: 'n' }, f.name), h('span', { class: 'm' }, relTime(f.t))))));
  if (!list.length) fileList.append(h('div', { class: 'empty', style: 'padding:12px' }, 'Noch keine Dateien.'));
}
function renderBar() {
  const f = cur();
  titleName.replaceChildren(...(f ? [f.name.replace(/\.java$/, ''), h('span', { class: 'ext' }, '.java')] : ['Keine Datei']));
  document.title = f ? f.name + ' – Ada' : 'Ada';
}
function closeOverlay() { setMenu(false); }
// iPad quer: Konsole rechts neben dem Code, anfangs offen. Sonst unten: schmal als Statusleiste, aufgeklappt in der zuletzt gezogenen Höhe (⌘J).
// Die ganze Kopfzeile ist der Griff: tippen klappt ein/aus, ziehen folgt dem Finger und rastet beim Loslassen ein.
const CON_BAR = 38, CON_MIN = 96, CODE_MIN = 140;
const SIDE = matchMedia('(min-width: 900px) and (orientation: landscape)');
function conOn() { return !panes.classList.contains('con-off'); }
function conMax() { return Math.max(CON_MIN, panes.clientHeight - CODE_MIN); }
function setConH(px, save) {
  const v = Math.round(Math.min(panes.clientHeight ? conMax() : Infinity, Math.max(CON_MIN, px)));
  panes.style.setProperty('--con-h', v + 'px');
  if (save) { S.pref.conH = v; lsSet(LS_PREF, S.pref); }
}
function setConW(px, save) {
  const v = Math.round(Math.min(window.innerWidth * 0.6, Math.max(240, px)));
  document.documentElement.style.setProperty('--con-w', v + 'px');
  if (save) { S.pref.conW = v; lsSet(LS_PREF, S.pref); }
}
function setCon(open, anim) {
  if (open === conOn()) return;
  if (SIDE.matches && anim) { S.pref.conSide = open; lsSet(LS_PREF, S.pref); }
  if (open && !SIDE.matches && !panes.style.getPropertyValue('--con-h') && panes.clientHeight) setConH(panes.clientHeight / 3, false);
  if (!anim) panes.classList.add('con-snap');
  panes.classList.toggle('con-off', !open);
  conHead.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (!open && document.activeElement === inField) inField.blur();
  const done = () => { panes.classList.remove('con-snap'); cm.refresh(); };
  if (anim && !REDUCE) setTimeout(done, 260); else requestAnimationFrame(() => requestAnimationFrame(done));
}
function showCon() { if (!conOn()) setCon(true, true); }
// Beim Start und beim Drehen: rechts offen (oder wie zuletzt gelassen), unten zu
function conLage() {
  conHead.title = 'Tippen: ein- oder ausklappen (' + (IS_MAC ? '⌘' : 'Strg') + ' J) · Ziehen: ' + (SIDE.matches ? 'Breite' : 'Höhe');
  if (S.pref.conW) setConW(S.pref.conW, false);
  setCon(SIDE.matches && S.pref.conSide !== false, false);
  requestAnimationFrame(() => cm.refresh());
}
setCon(false, false); conLage();
SIDE.addEventListener('change', conLage);
if (S.pref.conH) requestAnimationFrame(() => setConH(S.pref.conH, false));
window.addEventListener('resize', () => { // nicht speichern: Tastatur und kleines Fenster sollen die gewählte Größe nicht verkleinern
  if (S.pref.conH) setConH(S.pref.conH, false);
  if (S.pref.conW) setConW(S.pref.conW, false);
});
// iPad quer: an der Kante oder am Kopf ziehen ändert die Breite, tippen klappt ein und aus
function zieheBreite(e) {
  const el = e.currentTarget, x0 = e.clientX, open0 = conOn(), w0 = open0 ? paneCon.getBoundingClientRect().width : 44;
  el.setPointerCapture(e.pointerId);
  let dragging = false, w = w0, raf = 0;
  const apply = () => { raf = 0; document.documentElement.style.setProperty('--con-w', Math.round(w) + 'px'); cm.refresh(); };
  const move = ev => {
    if (!dragging) {
      if (Math.abs(x0 - ev.clientX) < 4) return;
      dragging = true; panes.classList.add('con-drag'); panes.classList.remove('con-off');
    }
    w = Math.min(window.innerWidth * 0.6, Math.max(44, w0 + x0 - ev.clientX));
    if (!raf) raf = requestAnimationFrame(apply);
  };
  const up = ev => {
    el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!dragging) { if (ev.type === 'pointerup' && el === conHead) setCon(!open0, true); return; }
    const open = w >= 160;
    setConW(open ? w : S.pref.conW || 320, open);
    panes.classList.remove('con-drag');
    if (!open) setCon(false, true); else { S.pref.conSide = true; lsSet(LS_PREF, S.pref); conHead.setAttribute('aria-expanded', 'true'); }
    cm.refresh();
  };
  el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
conGrip.addEventListener('pointerdown', e => { if (SIDE.matches && !(e.button > 0)) { e.preventDefault(); zieheBreite(e); } });
conHead.addEventListener('pointerdown', e => {
  if (e.button > 0 || e.target.closest('button')) return;
  e.preventDefault();
  if (SIDE.matches) { zieheBreite(e); return; }
  const noSel = ev => ev.preventDefault();
  document.addEventListener('selectstart', noSel, true);
  const sel0 = window.getSelection && window.getSelection(); if (sel0 && sel0.rangeCount) sel0.removeAllRanges();
  conHead.setPointerCapture(e.pointerId);
  const y0 = e.clientY, open0 = conOn(), h0 = panes.clientHeight - paneCode.offsetHeight, max = conMax();
  const samples = [{ y: y0, t: e.timeStamp }];
  let dragging = false, h = h0, raf = 0, cmH = h0;
  const apply = () => {
    raf = 0;
    panes.style.gridTemplateRows = 'minmax(0, 1fr) ' + Math.round(h) + 'px';
    if (Math.abs(h - cmH) > 24) { cmH = h; cm.refresh(); }
  };
  const move = ev => {
    const dy = y0 - ev.clientY;
    if (!dragging) { if (Math.abs(dy) < 4) return; dragging = true; panes.classList.add('con-drag'); }
    samples.push({ y: ev.clientY, t: ev.timeStamp });
    if (samples.length > 6) samples.shift();
    let v = h0 + dy;
    if (v > max) v = max + (v - max) * 0.2;
    if (v < CON_BAR) v = CON_BAR - (CON_BAR - v) * 0.2;
    h = v;
    if (!raf) raf = requestAnimationFrame(apply);
  };
  const up = ev => {
    document.removeEventListener('selectstart', noSel, true);
    conHead.removeEventListener('pointermove', move); conHead.removeEventListener('pointerup', up); conHead.removeEventListener('pointercancel', up);
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!dragging) { if (ev.type === 'pointerup') setCon(!open0, true); return; }
    const a = samples[0], b = samples[samples.length - 1];
    const vy = (b.y - a.y) / Math.max(1, b.t - a.t);
    const open = vy < -0.4 || (vy <= 0.4 && h >= (CON_BAR + CON_MIN) / 2);
    if (open && h >= CON_MIN) setConH(h, true);
    else if (open && !panes.style.getPropertyValue('--con-h')) setConH(panes.clientHeight / 3, false);
    panes.classList.remove('con-drag');
    panes.style.gridTemplateRows = '';
    if (open === conOn()) setTimeout(() => cm.refresh(), REDUCE ? 0 : 260);
    else setCon(open, true);
  };
  conHead.addEventListener('pointermove', move); conHead.addEventListener('pointerup', up); conHead.addEventListener('pointercancel', up);
});

// ---------- Konsole ----------
function nearBottom() { return cscroll.scrollHeight - cscroll.scrollTop - cscroll.clientHeight < 40; }
function scrollEnd() { cscroll.scrollTop = cscroll.scrollHeight; }
function renderOut() {
  const stick = nearBottom();
  outEl.replaceChildren(...S.out.map(seg => seg.k === 'o' ? document.createTextNode(seg.s) : h('span', { class: seg.k }, seg.s)));
  if (stick) scrollEnd();
}
function appendOut(segs) {
  const stick = nearBottom();
  for (const s of segs) {
    const last = S.out[S.out.length - 1];
    if (last && last.k === s.k) last.s += s.s; else S.out.push({ k: s.k, s: s.s });
    const ln = outEl.lastChild;
    const kindOf = n => n && (n.nodeType === 3 ? 'o' : n.className);
    if (ln && kindOf(ln) === s.k) { if (ln.nodeType === 3) ln.appendData(s.s); else ln.append(s.s); }
    else outEl.append(s.k === 'o' ? document.createTextNode(s.s) : h('span', { class: s.k }, s.s));
  }
  if (stick) scrollEnd();
}
// Das Band über dem Code zeigt den Lauf: läuft, fertig, Fehler
function ribbon(kind) {
  const st = kind === 'running' || kind === 'input' ? 'busy' : kind === 'done' ? 'ok' : kind === 'error' ? 'bad' : '';
  const b = document.body;
  if ((b.dataset.run || '') === st) return;
  if (st) { delete b.dataset.run; void b.offsetWidth; b.dataset.run = st; } else delete b.dataset.run;
}
function setStatus(kind, text) {
  // Läuft schon: nur den Text tauschen, sonst startet der Spinner bei jedem Takt neu
  if (kind === 'running' && statusEl.dataset.s === kind) { statusEl.lastChild.textContent = text; return; }
  statusEl.dataset.s = kind;
  ribbon(kind);
  const lead = kind === 'running' ? h('span', { class: 'spin', 'aria-hidden': 'true' })
    : kind === 'done' ? h('span', { style: 'display:contents', html: SFI('checkmark', { cls: 'check', b: 3 }) }) : null;
  statusEl.replaceChildren(...[lead, h('span', null, text)].filter(Boolean));
  const busy = kind === 'running' || kind === 'input';
  if (busy !== runBtn.classList.contains('busy')) {
    runBtn.classList.toggle('busy', busy);
    runBtn.replaceChildren(ico(busy ? 'stop' : 'run'));
    runBtn.title = busy ? 'Stopp' : RUN_TITLE;
    runBtn.setAttribute('aria-label', busy ? 'Stopp' : 'Ausführen');
  }
}
function resetConsole() {
  S.out = [];
  outEl.replaceChildren();
  extraEl.replaceChildren();
  setStatus('idle', '');
  setInput(false);
}
function setInput(on) {
  inField.disabled = !on; sendBtn.disabled = !on;
  cin.classList.toggle('want', on);
  inField.placeholder = on ? 'Antwort eingeben, dann Enter' : 'Eingabe';
}

// ---------- Java ----------
// Echtes Java 25 (javac und JVM) ueber engine.js. Stopp beendet den Worker, danach wird Java im Hintergrund neu geladen.
const engine = new JavaEngine('./vendor/java-web/');
const JUNIT = 'org.junit.platform.console.ConsoleLauncher';
// Java laden und einmal leer uebersetzen, damit der erste echte Lauf schnell ist
let warm = null;
function preboot() {
  syncEl.dataset.s = 'loading'; bootEl.textContent = 'Java wird geladen …';
  warm = engine.run('void main() { }\n', { name: 'Warmup' }).then(
    res => { if (!res.stopped) { syncEl.dataset.s = 'ok'; bootEl.textContent = 'Java 25 bereit'; } },
    () => { syncEl.dataset.s = 'slow'; bootEl.textContent = 'Java noch nicht geladen'; });
  // Erst wenn Java laeuft, den Rest fuer offline holen, damit der Start nicht warten muss.
  // Auf dem iPhone nicht ungefragt 134 MB laden (auch im Mobilfunk): dort startet es erst über Einstellungen → Offline; schon geladenes Java wird erkannt
  warm.then(async () => {
    if (phone() && !S.pref.offline && window.caches && (await (await caches.open('ada-java-0.1.3')).keys()).length) { S.pref.offline = true; lsSet(LS_PREF, S.pref); }
    if (!phone() || S.pref.offline) window.Offline?.start();
  });
}

let queue = [], flushT = 0, errText = '', askT = 0, tickT = 0;
// Endlose Ausgabe: nur das Ende behalten, wie die Konsole in IntelliJ
const MAX_OUT = 30000;
function onOutput(r, text, stream) {
  if (S.run !== r) return;
  if (stream === 'err' && errText.length < 40000) errText += text;
  const k = stream === 'out' ? 'o' : 'e';
  const last = queue[queue.length - 1];
  if (last && last.k === k) { last.s += text; if (last.s.length > 4 * MAX_OUT) last.s = last.s.slice(-MAX_OUT); }
  else queue.push({ k, s: text });
  if (!flushT) flushT = setTimeout(flushOut, 80);
  if (r.phase === 'run' && r.reads) askLater(r);
}
// Warnungen von javac aus der Fehlerausgabe lesen
function javaWarnings(text) {
  return Array.from(text.matchAll(/^(?:\/str\/)?[\w$]+\.java:(\d+): warning: (?:\[[\w-]+\] )?(.*)$/gm), m => ({ line: +m[1], title: m[2], warn: true }));
}
function warnLabel(r) {
  const n = r.warnings ? r.warnings.length : 0;
  return n ? ' · ' + n + (n === 1 ? ' Warnung' : ' Warnungen') : '';
}
// Uebersetzt ohne Fehler: Warnungen an die Zeile schreiben, nicht in die Konsole
function takeWarnings(r) {
  r.warnings = javaWarnings(errText);
  if (!r.warnings.length) return;
  clearTimeout(flushT); flushT = 0;
  S.out = []; queue = []; errText = '';
  outEl.replaceChildren();
  if (r.fileId === S.openId && cur() && cur().code === r.code) markLines(r.warnings);
}
function flushOut() {
  clearTimeout(flushT); flushT = 0;
  if (!queue.length) return;
  const segs = queue.splice(0).map(x => ({ k: x.k, s: x.s.replace(/\/str\//g, '') }));
  const n = segs.reduce((a, x) => a + x.s.length, 0) + S.out.reduce((a, x) => a + x.s.length, 0);
  if (n <= MAX_OUT) appendOut(segs);
  else trimOut(S.out.concat(segs));
  if (S.run && S.run.phase === 'run') showCon();
}
function trimOut(all) {
  const keep = [];
  let room = MAX_OUT;
  for (let i = all.length - 1; i >= 0 && room > 0; i--) {
    const s = all[i].s.length > room ? all[i].s.slice(-room) : all[i].s;
    keep.unshift({ k: all[i].k, s });
    room -= s.length;
  }
  S.out = keep;
  renderOut();
  scrollEnd();
}
// Liest das Programm, wird das Eingabefeld aktiv, sobald die Ausgabe kurz ruht
function askLater(r) {
  clearTimeout(askT);
  askT = setTimeout(() => {
    if (S.run !== r || r.phase !== 'run') return;
    r.asking = true;
    showCon();
    setStatus('input', 'Eingabe möglich');
    inField.focus({ preventScroll: true });
  }, 450);
}
function sendInput() {
  const r = S.run;
  if (!r || r.phase !== 'run' || !r.reads) return;
  const v = inField.value;
  inField.value = '';
  flushOut();
  appendOut([{ k: 'i', s: v }, { k: 'o', s: '\n' }]);
  scrollEnd();
  r.asking = false;
  r.sent = true;
  setStatus('running', 'Läuft …');
  engine.input(v + '\n');
}

// Kommentare und Zeichenketten ausblenden, damit die Suche nach main und @Test nicht darueber stolpert
function strip(code) {
  return code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$|"""[\s\S]*?"""|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/gm, m => m.startsWith('/') ? ' ' : '""');
}
// Welche Klasse startet? void main() ohne Klasse: die Datei selbst. Sonst die Klasse mit main.
function javaTarget(code, base) {
  const s = strip(code);
  const pkg = /^\s*package\s+([\w.]+)\s*;/m.exec(s);
  const re = /[{}]|(?<![.\w$])(?:class|record|enum|interface)\s+([A-Za-z_$][\w$]*)|\bvoid\s+main\s*\(|@(?:Test|ParameterizedTest|RepeatedTest|TestFactory)\b/g;
  let depth = 0, type = null, top = false, inType = null, testType = null, m;
  while ((m = re.exec(s))) {
    if (m[0] === '{') depth++;
    else if (m[0] === '}') depth--;
    else if (m[1]) { if (depth === 0) type = m[1]; }
    else if (m[0][0] === '@') { if (!testType) testType = depth > 0 ? type : base; }
    else if (depth === 0) top = true;
    else if (depth === 1 && !inType) inType = type;
  }
  const full = n => (pkg ? pkg[1] + '.' : '') + n;
  const hasMain = top || !!inType;
  if (!hasMain && testType) {
    // JUnit 4 (org.junit.Test) oder JUnit 5 (org.junit.jupiter)
    const four = /\bimport\s+(static\s+)?org\.junit\.(?!jupiter)/.test(s) && !/org\.junit\.jupiter/.test(s);
    return { test: full(testType), four, hasMain };
  }
  return { main: full(top ? base : inType || base), hasMain };
}

function clearConsole() {
  S.out = []; queue = []; errText = '';
  outEl.replaceChildren(); extraEl.replaceChildren();
}
function elapsed(r) {
  const ms = Math.round(performance.now() - r.t0);
  return ms < 1000 ? ms + ' ms' : (ms / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' s';
}
async function run() {
  const f = cur();
  if (!f) { toast('Leg zuerst eine Datei an.'); return; }
  if (S.run) return;
  saveLocal();
  clearConsole();
  clearMarks();
  const base = f.name.replace(/\.java$/, '');
  const target = javaTarget(f.code, base);
  const r = S.run = { fileId: f.id, code: f.code, base, target, phase: 'boot', asking: false, t0: performance.now(), reads: /\b(readln|readLine|Scanner|System\s*\.\s*in)\b/.test(strip(f.code)) };
  const labels = { boot: 'Java wird geladen …', compile: 'Übersetzt …', run: 'Läuft …' };
  setInput(false);
  setStatus('running', labels.boot);
  tickT = setInterval(() => {
    if (r.asking) return;
    const s = (performance.now() - r.t0) / 1000;
    if (s > 1) setStatus('running', labels[r.phase].replace(' …', ' … ' + s.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s'));
  }, 100);
  try {
    await warm;
    if (S.run !== r) return;
    const res = await engine.run(r.code, {
      name: base,
      main: target.test ? JUNIT : target.main,
      jars: !target.test ? [] : target.four ? ['junit.jar', 'junit4.jar', 'hamcrest.jar'] : ['junit.jar'],
      args: target.test ? ['execute', '--disable-banner', '--disable-ansi-colors', '--details=tree', '--include-engine=' + (target.four ? 'junit-vintage' : 'junit-jupiter'), '--select-class', target.test] : [],
      onOutput: (text, stream) => onOutput(r, text, stream),
      onPhase: phase => {
        if (S.run !== r) return;
        r.phase = phase;
        if (phase === 'run') takeWarnings(r);
        if (phase === 'run') { r.t0 = performance.now(); if (r.reads) { setInput(true); askLater(r); } }
        setStatus('running', labels[phase]);
      }
    });
    if (S.run !== r) return;
    finish(r, res);
  } catch (err) {
    if (S.run !== r) return;
    endRun();
    showCon();
    setStatus('error', 'Java-Fehler');
    extraEl.append(note('Java konnte nicht starten', h('p', null, String(err.message || err)), h('p', null, 'Prüf die Internetverbindung und starte noch einmal. Hilft das nicht, lade die Seite neu.')));
  }
}
function endRun() {
  clearInterval(tickT); clearTimeout(askT);
  flushOut();
  S.run = null;
  setInput(false);
}
function stopRun(manual) {
  if (!S.run) return;
  endRun();
  engine.stop();
  if (manual) setStatus('stopped', 'Gestoppt');
  preboot();
}
function finish(r, res) {
  const dur = elapsed(r);
  endRun();
  if (res.stopped) return;
  syncEl.dataset.s = 'ok'; bootEl.textContent = 'Java 25 bereit'; // auch wenn der Lauf den Warmlauf ersetzt hat
  // Nach einer Eingabe braucht Java einen Neustart: gleich im Hintergrund, mit etwas Luft zum Speichern
  if (r.sent) setTimeout(() => { if (!S.run) { engine.stop(); preboot(); } }, 300);
  const file = r.base + '.java';
  const same = r.fileId === S.openId && cur() && cur().code === r.code;
  if (res.compileError) {
    const errors = [];
    const re = /^(?:\/str\/)?[\w$]+\.java:(\d+): error: (.*)$/gm;
    let m;
    while ((m = re.exec(errText))) {
      const rest = errText.slice(re.lastIndex).split(/\n(?=\S+\.java:\d+:|\d+ error)/)[0];
      const sym = /^\s*symbol:\s+(.*)$/m.exec(rest);
      errors.push({ line: +m[1], title: m[2] + (sym ? ': ' + sym[1].replace(/\s+/g, ' ') : '') });
    }
    setStatus('error', errors.length > 1 ? errors.length + ' Fehler beim Kompilieren' : '1 Fehler beim Kompilieren');
    if (same) markLines(errors.concat(javaWarnings(errText)));
    if (!errors.length || !same) showCon();
    const pub = /is public, should be declared in a file named ([\w$]+)\.java/.exec(errText);
    if (pub && !nameError(pub[1], r.fileId)) {
      showCon();
      extraEl.append(note(null, h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { renameFile(cur(), pub[1] + '.java'); run(); } }, 'Datei in ' + pub[1] + '.java umbenennen'))));
    }
    return;
  }
  if (r.target.test && finishTests(r, same, dur)) return;
  if (res.code !== 0 && !r.target.hasMain && !r.target.test) {
    clearConsole();
    showCon();
    setStatus('error', 'Keine main-Methode');
    extraEl.append(note(null, h('p', null, 'In ' + file + ' fehlt eine main-Methode: void main() { … }')));
    return;
  }
  if (res.code === 0) {
    setStatus('done', 'Beendet · ' + dur + warnLabel(r));
  } else {
    showCon();
    const ex = /Exception in thread "[^"]*" ([\w.$]+)(?::[ \t]*(.*))?/.exec(errText);
    const where = new RegExp('\\b' + escRe(r.base) + '\\.java:(\\d+)');
    const text = ex ? errText.slice(ex.index) : S.out.map(x => x.s).join('');
    const at = where.exec(text);
    if (at && same && ex) markLines([{ line: +at[1], title: ex[1].split('.').pop() + (ex[2] ? ': ' + ex[2] : '') }, ...(r.warnings || [])]);
    setStatus('error', ex ? 'Abgebrochen' : 'Beendet mit Exit-Code ' + res.code);
  }
  requestAnimationFrame(scrollEnd);
}
// JUnit-Ausgabe ohne die internen Zeilen, fehlgeschlagene Tests im Code markiert
function finishTests(r, same, dur) {
  const text = S.out.map(x => x.s).join('');
  const sum = /\[\s+(\d+) tests successful[\s\S]*?\[\s+(\d+) tests failed/.exec(text);
  if (!sum) return false;
  const good = +sum[1], bad = +sum[2], all = good + bad;
  const clean = text.replace(/\n*Test run finished after[\s\S]*$/, '\n')
    .replace(/^╷\n/m, '')
    .replace(/^ +MethodSource .*\n/gm, '')
    .replace(/^ {7}(org\.junit\.|junit\.|org\.opentest4j\.|org\.hamcrest\.|java\.base\/).*\n/gm, '');
  S.out = [{ k: 'o', s: clean }];
  renderOut();
  showCon();
  const where = new RegExp('\\b' + escRe(r.base) + '\\.java:(\\d+)');
  const marksFound = [];
  for (const block of text.split(/^ +=> /m).slice(1)) {
    const at = where.exec(block.split(/^ {2}JUnit /m)[0]);
    if (at) marksFound.push({ line: +at[1], title: block.split('\n')[0].replace(/^(org\.opentest4j\.|org\.junit\.|java\.lang\.)/, '') });
  }
  if (same) markLines(marksFound.concat(r.warnings || []));
  if (!all) setStatus('error', 'Keine Tests gefunden');
  else if (bad) setStatus('error', bad + ' von ' + all + (all === 1 ? ' Test' : ' Tests') + ' fehlgeschlagen');
  else setStatus('done', all + (all === 1 ? ' Test' : ' Tests') + ' bestanden · ' + dur + warnLabel(r));
  requestAnimationFrame(() => { cscroll.scrollTop = 0; });
  return true;
}
function note(title, ...kids) { return h('div', { class: 'note' }, title ? h('h4', null, title) : null, ...kids); }

// ---------- Sheets ----------
let openSheetClose = null;
function sheet(title, body, onClose) {
  if (openSheetClose) openSheetClose(true);
  const scrim = h('div', { class: 'scrim' });
  const closeBtn = h('button', { class: 'iconbtn sm', 'aria-label': 'Schließen', html: ICON.close });
  const grab = h('div', { class: 'grab' });
  const head = h('div', { class: 'sh-head' }, h('h3', null, title), closeBtn);
  const el = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, grab, head, h('div', { class: 'sh-body' }, body));
  edAppend(scrim, el);
  const prevFocus = document.activeElement;
  requestAnimationFrame(() => requestAnimationFrame(() => { scrim.classList.add('open'); el.classList.add('open'); }));
  let closed = false;
  function close(instant) {
    if (closed) return;
    closed = true;
    openSheetClose = null;
    document.removeEventListener('keydown', onKey);
    scrim.classList.remove('open');
    el.classList.remove('open');
    el.style.transform = '';
    const rm = () => { scrim.remove(); el.remove(); };
    if (instant || REDUCE) rm(); else setTimeout(rm, 260);
    if (onClose) onClose();
    if (prevFocus && prevFocus.focus && !TOUCH) prevFocus.focus({ preventScroll: true });
  }
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  scrim.addEventListener('click', () => close());
  closeBtn.addEventListener('click', () => close());
  // Ziehen zum Schließen (Handy)
  let y0 = null, t0 = 0, dy = 0;
  const startDrag = e => { if (!phone()) return; y0 = e.clientY; t0 = Date.now(); dy = 0; el.style.transition = 'none'; e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId); };
  const moveDrag = e => { if (y0 === null) return; dy = e.clientY - y0; el.style.transform = 'translateY(' + (dy > 0 ? dy : dy / 6) + 'px)'; };
  const endDrag = () => {
    if (y0 === null) return;
    const v = Math.abs(dy) / Math.max(1, Date.now() - t0);
    y0 = null;
    el.style.transition = '';
    if (dy > 110 || (dy > 12 && v > 0.11)) close(); else el.style.transform = '';
  };
  for (const g of [grab, head]) { g.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; startDrag(e); }); g.addEventListener('pointermove', moveDrag); g.addEventListener('pointerup', endDrag); g.addEventListener('pointercancel', endDrag); }
  openSheetClose = close;
  return close;
}
function newFileSheet() {
  closeOverlay();
  let tpl = 'vl';
  const input = h('input', { type: 'text', id: 'new-name', value: suggestName(), autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done' });
  const err = h('div', { class: 'err', 'aria-live': 'polite' });
  const chips = h('div', { class: 'chips' }, TEMPLATES.map(t => h('button', { class: 'chip', 'aria-pressed': t.id === tpl ? 'true' : 'false', onclick: ev => { tpl = t.id; [...chips.children].forEach(c => c.setAttribute('aria-pressed', c === ev.currentTarget)); } }, h('b', null, t.title), h('span', null, t.sub))));
  const create = () => {
    const base = normName(input.value);
    const msg = nameError(base);
    if (msg) { err.textContent = msg; input.focus(); return; }
    const t = TEMPLATES.find(x => x.id === tpl);
    const f = createFile(base + '.java', t.code(base));
    openFile(f.id);
    close();
    setTimeout(() => { cm.focus(); cm.setCursor({ line: t.pos[0], ch: t.pos[1] }); }, 280);
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); create(); } });
  input.addEventListener('input', () => { err.textContent = ''; });
  const close = sheet('Neue Datei', h('div', { style: 'display:flex;flex-direction:column;gap:16px' },
    h('div', { class: 'field' }, h('label', { for: 'new-name' }, 'Name'), input, err),
    h('div', { class: 'field' }, h('div', { class: 'lbl' }, 'Vorlage'), chips),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: create }, 'Anlegen'))));
  if (!TOUCH) setTimeout(() => { input.focus(); input.select(); }, 60);
}
function suggestName() {
  for (let i = 1; i < 100; i++) { const n = 'Uebung' + i; if (!nameError(n)) return n; }
  return 'Neu';
}
function renameFile(f, newName) {
  const oldBase = f.name.replace(/\.java$/, ''), newBase = newName.replace(/\.java$/, '');
  f.name = newName;
  const re = new RegExp('(\\bclass\\s+)' + escRe(oldBase) + '(?![\\w$])');
  let classToo = false;
  if (re.test(f.code)) { f.code = f.code.replace(re, '$1' + newBase); classToo = true; loadIntoEditor(f, true); }
  touch(f); renderFiles(); renderBar();
  return classToo;
}
// Löschen sofort, mit „Rückgängig“ im Toast statt Rückfrage. Der Code bleibt gespeichert, damit nichts verloren geht.
function deleteFile(f) {
  f.del = true; touch(f); saveLocal();
  const v = visible();
  if (v.length) openFile(v[0].id); else { S.openId = null; loadingDoc = true; cm.setValue(''); loadingDoc = false; renderBar(); renderFiles(); newFileSheet(); }
  toast({ title: 'Gelöscht', desc: f.name, action: { label: 'Rückgängig', fn: () => {
    f.del = false; touch(f); saveLocal(); openFile(f.id);
  } } });
}
// ---------- Papierkorb (gelöschte Dateien; endgültig gelöscht wird nur von Hand) ----------
const trashed = () => [...S.files.values()].filter(f => f.del && f.code).sort((a, b) => b.t - a.t);
function restoreFile(f) {
  const old = f.name.replace(/\.java$/, '');
  let base = old, i = 2;
  while (nameError(base, f.id) && i < 1000) base = old + i++;
  if (base !== old) {
    f.code = f.code.replace(new RegExp('(\\bclass\\s+)' + escRe(old) + '(?![\\w$])'), '$1' + base);
    f.name = base + '.java';
  }
  f.del = false; touch(f); saveLocal(); openFile(f.id);
}
function trashSheet() {
  const list = h('div', { class: 'datalist' });
  const refresh = () => {
    const files = trashed();
    trashBtn.hidden = !files.length;
    list.replaceChildren(...(files.length ? files.map(f => h('div', { class: 'datarow' }, h('span', null, f.name),
      h('button', { class: 'btn', onclick: () => { close(); restoreFile(f); toast({ title: 'Wiederhergestellt', desc: f.name, type: 'success' }); } }, 'Wiederherstellen'),
      h('button', { class: 'iconbtn sm', 'aria-label': f.name + ' endgültig löschen', html: ICON.trash, onclick: () => {
        S.files.delete(f.id); saveLocal(); refresh();
        toast({ title: 'Endgültig gelöscht', desc: f.name, action: { label: 'Rückgängig', fn: () => { S.files.set(f.id, f); saveLocal(); refresh(); } } });
      } }))) : [h('p', { class: 'muted' }, 'Der Papierkorb ist leer.')]));
  };
  const close = sheet('Papierkorb', h('div', { class: 'info' }, list));
  refresh();
}
function dupFile(f) {
  const base = f.name.replace(/\.java$/, '');
  let n = base + 'Kopie', i = 2;
  while (nameError(n)) n = base + 'Kopie' + i++;
  const code = f.code.replace(new RegExp('(\\bclass\\s+)' + escRe(base) + '(?![\\w$])'), '$1' + n);
  const nf = createFile(n + '.java', code);
  openFile(nf.id); toast('Kopie angelegt');
}
function fileSheet() {
  const f = cur();
  if (!f) { newFileSheet(); return; }
  const input = h('input', { type: 'text', id: 'rename', value: f.name.replace(/\.java$/, ''), autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done' });
  const err = h('div', { class: 'err', 'aria-live': 'polite' });
  const doRename = () => {
    const base = normName(input.value);
    if (base + '.java' === f.name) { close(); return; }
    const msg = nameError(base, f.id);
    if (msg) { err.textContent = msg; return; }
    const classToo = renameFile(f, base + '.java');
    close();
    toast(classToo ? 'Umbenannt, Klassenname angepasst' : 'Umbenannt');
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doRename(); } });
  input.addEventListener('input', () => { err.textContent = ''; });
  const delBtn = h('button', { class: 'btn danger', onclick: () => { close(); deleteFile(f); } }, 'Löschen');
  const dupBtn = h('button', { class: 'btn', onclick: () => { close(); dupFile(f); } }, 'Duplizieren');
  const close = sheet(f.name, h('div', { style: 'display:flex;flex-direction:column;gap:16px' },
    h('div', { class: 'field' }, h('label', { for: 'rename' }, 'Name'), input, err),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: doRename }, 'Umbenennen')),
    h('div', { class: 'actions' }, dupBtn, delBtn)));
}
// ---------- Programmdateien (liest und schreibt dein Java-Code, bleiben gespeichert) ----------
const INTERNAL = /-(test|besuch)\.txt$/; // Dateien des Selbsttests
function dataSheet() {
  const list = h('div', { class: 'datalist' }, h('p', { class: 'muted' }, 'Java wird geladen …'));
  const input = h('input', { type: 'file', multiple: true, hidden: true });
  const refresh = async () => {
    try {
      const names = (await engine.listFiles()).filter(n => !n.startsWith('.') && !INTERNAL.test(n));
      list.replaceChildren(...(names.length ? names.map(n => h('div', { class: 'datarow' }, h('span', null, n),
        h('button', { class: 'iconbtn sm', 'aria-label': n + ' löschen', html: ICON.trash, onclick: async () => {
          if (S.run) { toast('Stopp erst das Programm.'); return; }
          await engine.removeFile(n); preboot(); refresh(); toast({ title: 'Gelöscht', desc: n });
        } }))) : [h('p', { class: 'muted' }, 'Noch keine Dateien.')]));
    } catch (e) { list.replaceChildren(h('p', { class: 'muted' }, String(e.message || e))); }
  };
  input.addEventListener('change', async () => {
    const picked = [...input.files];
    input.value = '';
    for (const file of picked) await engine.writeFile(file.name.replace(/[/\\]/g, '_'), new Uint8Array(await file.arrayBuffer()));
    refresh();
  });
  sheet('Programmdateien', h('div', { class: 'info', style: 'display:flex;flex-direction:column;gap:16px' },
    h('p', null, 'Dateien, die dein Programm liest oder schreibt. Im Code reicht der Dateiname.'),
    list, input,
    h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => input.click() }, 'Datei hinzufügen'))));
  refresh();
}
function infoSheet() {
  closeOverlay();
  const size = S.pref.size || 'm';
  const opts = h('div', { class: 'opts', role: 'group', 'aria-label': 'Schriftgröße' }, [['s', 'Klein'], ['m', 'Mittel'], ['l', 'Groß']].map(([k, l]) =>
    h('button', { 'aria-pressed': k === size ? 'true' : 'false', onclick: ev => { setSize(k); [...opts.children].forEach(c => c.setAttribute('aria-pressed', c === ev.currentTarget)); } }, l)));
  const M = IS_MAC ? '⌘' : 'Strg';
  sheet('Hilfe und Einstellungen', h('div', { class: 'info', style: 'display:flex;flex-direction:column;gap:18px' },
    h('div', { class: 'field' }, h('div', { class: 'lbl' }, 'Schriftgröße im Code'), opts),
    toggle('Vorschläge beim Tippen', 'hints', 'Zeigt zum Beispiel nach IO. die passenden Methoden. Für Klausurtraining abschalten.'),
    toggle('Klammern automatisch schließen', 'pairs', 'Aus ( wird () und aus { wird {}.'),
    phone() ? null : h('div', null, h('h4', null, 'Tastatur'), h('ul', null,
      h('li', null, M + ' + Enter führt aus, ' + M + ' + . stoppt.'),
      h('li', null, M + ' + J klappt die Konsole, ' + M + ' + K leert sie.'),
      h('li', null, M + ' + S speichert, Tab rückt ein.'),
      h('li', null, M + ' + F sucht, ' + M + ' + / kommentiert, ' + M + ' + D dupliziert die Zeile, Alt + Pfeil verschiebt sie.'),
      h('li', null, 'Code formatieren: im Dateimenü oder ' + M + ' + Alt + L.'))),
    h('div', null, h('h4', null, 'Offline'), offlineLine()),
    h('div', null, h('h4', null, 'Speicher'), h('p', null, 'Deine Dateien liegen nur auf diesem Gerät. Mit „Alles sichern“ bekommst du eine Datei, die du in iCloud ablegen und später oder auf einem anderen Gerät wieder laden kannst.'),
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => { backupAll(); } }, 'Alles sichern'), h('button', { class: 'btn', type: 'button', onclick: () => { closeOverlay(); picker.click(); } }, 'Sicherung laden')))));
}
function offlineLine() {
  const p = h('p', { 'aria-live': 'polite' });
  if (window.Offline && phone() && !S.pref.offline) {
    const b = h('button', { class: 'btn', type: 'button', onclick: () => { S.pref.offline = true; lsSet(LS_PREF, S.pref); b.replaceWith(p); window.Offline.watch(t => { p.textContent = t; }); window.Offline.start(); } }, 'Java für offline laden (134 MB)');
    return b;
  }
  if (window.Offline) window.Offline.watch(t => { p.textContent = t; });
  return p;
}
function toggle(label, key, help) {
  const on = S.pref[key] !== false;
  const sw = h('button', { class: 'sw', type: 'button', role: 'switch', 'aria-label': label, 'aria-checked': on ? 'true' : 'false', onclick: () => {
    const v = sw.getAttribute('aria-checked') !== 'true';
    S.pref[key] = v; lsSet(LS_PREF, S.pref);
    if (key === 'pairs') cm.setOption('autoCloseBrackets', v);
    sw.setAttribute('aria-checked', v ? 'true' : 'false');
  } }, h('i'));
  return h('div', { class: 'field' }, h('div', { class: 'swrow' }, h('span', null, label), sw), help ? h('div', { class: 'small', style: 'font-size:13px;color:var(--text2)' }, help) : null);
}
function setSize(k) {
  S.pref.size = k; lsSet(LS_PREF, S.pref);
  if (k === 'm') document.documentElement.removeAttribute('data-size'); else document.documentElement.setAttribute('data-size', k);
  requestAnimationFrame(() => cm.refresh());
}
if (S.pref.size && S.pref.size !== 'm') document.documentElement.setAttribute('data-size', S.pref.size);

// ---------- Tastatur ----------
document.addEventListener('keydown', e => { if (!document.body.classList.contains('mode-e')) return;
  const mod = e.metaKey || e.ctrlKey;
  // Was CodeMirror schon erledigt hat, nicht doppelt ausführen (sonst z. B. zwei Toasts bei ⌘S)
  if (mod && e.defaultPrevented && /^[rs]$|^Enter$/i.test(e.key)) return;
  if (mod && (e.key === 'Enter' || e.key === 'r' || e.key === 'R')) { e.preventDefault(); run(); }
  if (mod && (e.key === 's' || e.key === 'S')) { e.preventDefault(); saveNow(); }
  if (mod && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); clearConsole(); if (!S.run) setStatus('idle', ''); }
  if (mod && e.key === '.') { e.preventDefault(); stopRun(true); }
  if (mod && (e.key === 'j' || e.key === 'J')) { e.preventDefault(); setCon(!conOn(), true); }
  if (mod && !e.altKey && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); fOpenBar(); }
  // Kommentar per Zeichen statt Tastencode: auf deutschen Tastaturen liegt / auf Shift+7, CodeMirror erkennt dort kein Cmd-/
  if (mod && !e.altKey && e.key === '/' && !e.defaultPrevented && cm.hasFocus()) { e.preventDefault(); toggleComment(cm); }
  if (mod && (e.key === 'g' || e.key === 'G') && fOpenNow()) { e.preventDefault(); fStep(e.shiftKey ? -1 : 1); }
});
// Kein Zoom im Editor: iOS-Zwei-Finger-Zoom (gesture*) und Pinch am Trackpad (wheel mit Strg) abfangen, solange der Editor offen ist
const noZoom = e => { if (document.body.classList.contains('mode-e')) e.preventDefault(); };
['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, noZoom, { passive: false }));
document.addEventListener('wheel', e => { if (e.ctrlKey) noZoom(e); }, { passive: false });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveLocal(); });
window.addEventListener('pagehide', saveLocal);

setInterval(() => { if (menuOpen()) renderFiles(); }, 60000);

// ---------- Start ----------
if (!visible().length) createFile('HelloWorld.java', HELLO);
openFile((cur() || visible()[0]).id);
$('#ed-loading') && $('#ed-loading').remove();
preboot();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
