/*
 * Frühskript: läuft synchron im <head>, bevor die App startet.
 *
 * Bis zum 09.12.2026 stand das als zwei Inline-Skripte in index.html — und
 * lief auf jeder Ausgabe über unseren Server NIE: Die Inhaltsrichtlinie
 * (server/src/http/app.ts, script-src nur 'self') blockt Inline-Skripte.
 * Vite setzt keine Richtlinie, lokal fiel es nicht auf. Folgen: kein
 * Querformat am PC (html.hub-breit), keine Tablet-Spalte (html.tablet), kein
 * PC-Zoom. Gesehen am ersten echten PC-Client-Test (Robin, 09.12.2026):
 * Handyspalte trotz 1600 px breitem Fenster.
 *
 * Als Datei unter public/ kommt es von 'self' und darf laufen. Der Server
 * liefert es mit no-cache aus (kein Hash im Namen), ein Deploy greift also
 * sofort. Kein type="module": Module laufen verzögert, das hier muss vor dem
 * ersten Bild stehen.
 */

(function () {
  var KURZ = 740;
  var meta = document.querySelector('meta[name="viewport"]');
  function istTablet() {
    var kurz = Math.min(screen.width, screen.height);
    var grob = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    return grob && kurz >= 700;
  }
  function anpassen() {
    if (!meta || !istTablet()) return;
    document.documentElement.classList.add('tablet');
    var quer = window.innerWidth > window.innerHeight;
    var kurz = Math.min(screen.width, screen.height);
    var lang = Math.max(screen.width, screen.height);
    var breite = Math.round(quer ? (KURZ * lang) / kurz : KURZ);
    document.documentElement.classList.toggle('tablet-quer', quer);
    meta.setAttribute('content', 'width=' + breite + ', viewport-fit=cover, user-scalable=no');
  }
  anpassen();
  window.addEventListener('orientationchange', function () { setTimeout(anpassen, 50); });
  window.addEventListener('resize', anpassen);
})();

(function () {
  var GRUND_HOEHE = 1040;
  var html = document.documentElement;
  // Querformat am PC (Robin, 09.12.2026: „Alles quer“, im PC-Client und
  // auf der Webseite am PC — das kehrt die Handyspalte vom Morgen
  // desselben Tages um). Gilt bei feinem Zeiger; ob das Fenster quer und
  // breit genug ist, entscheidet das CSS (hub-breit.css, pc-rahmen.css,
  // src/pc-breit.ts). Zurück zur Handyspalte: ?hubbreit=aus (gemerkt),
  // wieder an mit ?hubbreit=an.
  try {
    var breit = new URLSearchParams(location.search).get('hubbreit');
    if (breit === 'aus') localStorage.setItem('brauweg.hubbreit', 'aus');
    if (breit === 'an') localStorage.removeItem('brauweg.hubbreit');
    var fein = window.matchMedia && matchMedia('(pointer: fine) and (hover: hover)').matches;
    if (fein && localStorage.getItem('brauweg.hubbreit') !== 'aus') html.classList.add('hub-breit');
  } catch (e) {}
  try {
    var wahl = new URLSearchParams(location.search).get('pcgross');
    if (wahl === 'aus') localStorage.setItem('brauweg.pcgross', 'aus');
    if (wahl === 'an') localStorage.removeItem('brauweg.pcgross');
    if (localStorage.getItem('brauweg.pcgross') === 'aus') return;
  } catch (e) {}
  function anpassen() {
    var pc = window.matchMedia && matchMedia('(pointer: fine) and (hover: hover)').matches;
    var faktor = 1;
    if (pc && !html.classList.contains('tablet') && window.innerWidth >= 700) {
      // Auch verkleinern (Robin, 09.12.2026): Auf einem Full-HD-Schirm
      // ist das Fenster nur ~900 hoch, ohne Zoom waere die Spalte dann
      // breiter als ein Handy. So fuellt sie immer die volle Hoehe im
      // iPhone-Verhaeltnis. Unter 0,7 wird die Schrift zu klein.
      faktor = Math.max(0.7, Math.min(1.8, window.innerHeight / GRUND_HOEHE, (window.innerWidth * 0.95) / 480));
      // Querformat: Entworfen ist es fuer 1600 x 900. Groessere Fenster
      // vergroessern, damit auf 1440p nicht alles klein in der Ecke steht;
      // verkleinert wird nie, und die Breite bleibt mindestens 1280.
      // Nur solange das Hub offen ist (html.hub-offen, HubRahmen.tsx):
      // Spiele und Tische sind noch als Handyspalte gebaut und brauchen
      // weiter deren Zoom, sonst fehlt ihnen unten ein Stueck.
      if (html.classList.contains('hub-breit') && html.classList.contains('hub-offen') && window.innerWidth >= 1100 && window.innerWidth > window.innerHeight) {
        faktor = Math.max(1, Math.min(1.8, window.innerHeight / 900, window.innerWidth / 1280));
      }
      faktor = Math.floor(faktor * 100) / 100;
    }
    if (Math.abs(faktor - 1) < 0.04) faktor = 1;
    var alt = html.style.getPropertyValue('--pc-zoom');
    if (alt === String(faktor) || (!alt && faktor === 1)) return;
    html.classList.toggle('pc-gross', faktor !== 1);
    html.style.zoom = faktor !== 1 ? String(faktor) : '';
    if (faktor !== 1) html.style.setProperty('--pc-zoom', String(faktor));
    else html.style.removeProperty('--pc-zoom');
  }
  anpassen();
  window.addEventListener('resize', anpassen);
  // Das Hub meldet sich beim Oeffnen und Schliessen (HubRahmen.tsx).
  window.addEventListener('brauweg:zoom', anpassen);
})();
