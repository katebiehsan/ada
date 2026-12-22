// Laedt Java und die JARs im Hintergrund in den Speicher, damit der Editor ohne Netz laeuft.
// Die Liste (Datei, Groesse) gehoert zu java-web 0.1.3; bei einem Update neu erzeugen und CACHE hochzaehlen.
(() => {
  const CACHE = 'ada-java-0.1.3'; // gleicher Name wie in sw.js
  const FILES = [
  ['vendor/java-web/java-web-worker.js', 462856],
  ['vendor/java-web/boot.pack', 6156801],
  ['vendor/java-web/jdk/app.pack', 3960634],
  ['vendor/java-web/jdk/javac.pack', 6294731],
  ['vendor/java-web/jdk/image.jar', 32692790],
  ['vendor/java-web/jdk/java.compiler.jar', 242567],
  ['vendor/java-web/jdk/java.datatransfer.jar', 95684],
  ['vendor/java-web/jdk/java.desktop.jar', 21916648],
  ['vendor/java-web/jdk/java.instrument.jar', 33530],
  ['vendor/java-web/jdk/java.logging.jar', 200765],
  ['vendor/java-web/jdk/java.management.jar', 1601042],
  ['vendor/java-web/jdk/java.management.rmi.jar', 175777],
  ['vendor/java-web/jdk/java.naming.jar', 961172],
  ['vendor/java-web/jdk/java.net.http.jar', 1636117],
  ['vendor/java-web/jdk/java.prefs.jar', 77989],
  ['vendor/java-web/jdk/java.rmi.jar', 384548],
  ['vendor/java-web/jdk/java.scripting.jar', 73556],
  ['vendor/java-web/jdk/java.security.jgss.jar', 1072664],
  ['vendor/java-web/jdk/java.security.sasl.jar', 148001],
  ['vendor/java-web/jdk/java.sql.jar', 144113],
  ['vendor/java-web/jdk/java.sql.rowset.jar', 529175],
  ['vendor/java-web/jdk/java.transaction.xa.jar', 2851],
  ['vendor/java-web/jdk/java.xml.crypto.jar', 1396307],
  ['vendor/java-web/jdk/java.xml.jar', 12325451],
  ['vendor/java-web/jdk/javaweb.tls.jar', 23425],
  ['vendor/java-web/jdk/jdk.compiler.jar', 8524550],
  ['vendor/java-web/jdk/jdk.httpserver.jar', 300373],
  ['vendor/java-web/jdk/jdk.internal.md.jar', 473848],
  ['vendor/java-web/jdk/jdk.internal.opt.jar', 165426],
  ['vendor/java-web/jdk/jdk.jartool.jar', 597669],
  ['vendor/java-web/jdk/jdk.localedata.jar', 27607372],
  ['vendor/java-web/jdk/jdk.management.jar', 121538],
  ['vendor/java-web/jdk/jdk.net.jar', 35606],
  ['vendor/java-web/jdk/jdk.nio.mapmode.jar', 649],
  ['vendor/java-web/jdk/jdk.security.jgss.jar', 37904],
  ['vendor/java-web/jdk/jdk.unsupported.jar', 45575],
  ['vendor/java-web/jdk/jdk.zipfs.jar', 210374],
  ['lib/junit.jar', 2738080],
  ['lib/junit4.jar', 384581],
  ['lib/hamcrest.jar', 45024],
  ];
  const TOTAL = FILES.reduce((sum, f) => sum + f[1], 0);
  const MB = Math.round(TOTAL / 1e6);
  let text = 'Wird vorbereitet …';
  let running = false;
  const listeners = new Set();
  const say = (t) => { text = t; listeners.forEach((fn) => fn(t)); };

  window.Offline = {
    /** Ruft fn sofort und bei jeder Aenderung mit dem Stand als Text auf. */
    watch(fn) { listeners.add(fn); fn(text); return () => listeners.delete(fn); },
    start,
  };

  if (!('serviceWorker' in navigator) || !window.caches) { say('In diesem Browser nicht möglich.'); return; }
  navigator.serviceWorker.register('sw.js').catch(() => say('Offline-Speicher konnte nicht eingerichtet werden.'));

  async function start() {
    if (running) return;
    running = true;
    try {
      await navigator.serviceWorker.ready;
      const cache = await caches.open(CACHE);
      // Schon geladenes Java unter früherer Kennung übernehmen statt neu zu laden
      for (const key of await caches.keys()) {
        if (key === CACHE || !key.endsWith('-java-0.1.3')) continue;
        const old = await caches.open(key);
        for (const req of await old.keys()) await cache.put(req, await old.match(req));
        await caches.delete(key);
      }
      const have = new Set((await cache.keys()).map((r) => r.url));
      const missing = FILES.filter((f) => !have.has(new URL(f[0], location.href).href));
      if (!missing.length) { say('Bereit. Ada läuft ohne Netz.'); return; }
      if (!navigator.onLine) { say('Noch nicht vollständig. Einmal mit Netz öffnen.'); return; }
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      let done = TOTAL - missing.reduce((sum, f) => sum + f[1], 0);
      if (window.SBToast && !matchMedia('(max-width: 700px)').matches) SBToast({ title: 'Java wird für offline geladen', desc: MB + ' MB, einmalig. Am besten im WLAN.' });
      for (const [path, size] of missing) {
        say('Lädt: ' + Math.floor((done / TOTAL) * 100) + ' % von ' + MB + ' MB');
        const response = await fetch(path, { cache: 'no-cache' });
        if (response.status !== 200) throw new Error(path + ' ' + response.status);
        await cache.put(path, response);
        done += size;
      }
      say('Bereit. Ada läuft ohne Netz.');
      if (window.SBToast) SBToast({ title: 'Offline bereit', type: 'success' });
    } catch (error) {
      console.warn(error);
      say('Unterbrochen. Geht beim nächsten Öffnen weiter.');
      if (window.SBToast) SBToast({ title: 'Offline-Download unterbrochen', type: 'error' });
    } finally {
      running = false;
    }
  }
  addEventListener('online', start);
})();
