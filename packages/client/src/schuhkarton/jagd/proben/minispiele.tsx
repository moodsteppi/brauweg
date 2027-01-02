/**
 * Die Minispiele des Alien zum Selbstspielen: Dahinter läuft eine echte Runde, jeder Zug geht durch `leseAktion` wie über die
 * Leitung. Zu sehen ist nur das Werkfeld, aus der Kamera, vor der es im Haus steht; das Haus selbst fehlt, damit die Seite schnell da ist.
 * Mit Haus und Kameraflug: runde.html?rolle=alien&lage=pflicht&spiel=kabel. Ohne Schalter wählt man unten ein Spiel und sieht danach Zeit und Fehler. Schalter in der Adresse:
 *   spiel=kessel|fliege|suppe|kabel|socken|rohr|muell|katze|teller|buecher|lampe|schalter   sofort dieses
 *         |magnet|frost|nagler|schweiss|schaum|netz|pfropfen|schwerkraft|harpune|kaugummi|harz|dornen|biber|algen|faden                    ebenso, mit einer Waffe an ihrem Ausgang
 *   ab=geht|weg                              Stufe, in der es losgeht (Voreinstellung geht)
 *   anpfiff=1                                das erste der Runde: Da ist noch nichts kaputt, und es ist schon dort (nicht mit kabel und lampe: Im Dunkeln beginnt keine)
 *   punkte=<n>                               so viele gute Züge sind schon getan; bei den Tellern so viele Sekunden durchgehalten
 *   fehler=1                                 immer wieder ein falscher Zug, für Bilder
 *   guete=hoch                               mit Schatten und feinen Linien, wie auf einem guten Gerät
 *   verzug=<ms je Richtung>   saat=<Zahl>   en=1
 * Auf `window.probe` liegen die Runde, jeder gesendete Zug und die Zeiten.
 */
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Color, PerspectiveCamera, WebGLRenderer } from 'three';

import { leseAktion } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { hilft } from '@brauweg/schuhkarton-kern/jagd/spiele/heizung';
import { passt } from '@brauweg/schuhkarton-kern/jagd/spiele/rohr';
import { spielzeit, wackelt } from '@brauweg/schuhkarton-kern/jagd/spiele/teller';
import { DURCHGAENGE, STATIONEN, WAFFE_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Aktion, Sicht, SpielArt, SpielSicht, SpielZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIELE, STOERT, TAKT, WAFFENSPIELE, istWaffenspiel } from '@brauweg/schuhkarton-kern/jagd/werte';

import '@fontsource-variable/nunito';
import '../../../styles.css';
import '../../schuhkarton.css';
import { setzeSprachwahl } from '../../../i18n';
import { verbindeGeraete } from '../eingabe/geraete';
import { Minispiel } from '../minispiele/Minispiel';
import { fortschritt } from '../minispiele/zugbuch';
import { richtungAus } from '../kamera';
import { endlage } from '../werkfeld/lage';
import type { Werkfeld } from '../werkfeld/werkfeld';

const wahl = new URLSearchParams(location.search);
const verzug = Math.max(0, Number(wahl.get('verzug')) || 0), guete = wahl.get('guete') === 'hoch' ? 'hoch' : 'niedrig';
// Ausdrücklich auch Deutsch: Die Wahl bleibt im Speicher des Browsers liegen.
setzeSprachwahl(wahl.has('en') ? 'en' : 'de');
const NAMEN: Record<SpielArt, string> = {
  kessel: 'Kessel', fliege: 'Fliege', suppe: 'Suppe', kabel: 'Kabel', socken: 'Socken', rohr: 'Rohr', muell: 'Müll', katze: 'Katze', teller: 'Teller', buecher: 'Bücher', lampe: 'Lampe', schalter: 'Schalter', fernseher: 'Fernseher', motor: 'Motor', wanne: 'Wanne', heizung: 'Heizung', planet: 'Planet',
  magnet: 'Magnetkanone', frost: 'Froststrahler', nagler: 'Nagler', schweiss: 'Schweißstrahler', schaum: 'Schaumkanone', netz: 'Netzwerfer', pfropfen: 'Pfropfenschießer', schwerkraft: 'Schwerkraftkanone', harpune: 'Pömpelharpune', kaugummi: 'Kaugummikanone', harz: 'Harzspritze', dornen: 'Dornenwerfer', biber: 'Stammkanone', algen: 'Algenwerfer', faden: 'Nähkanone',
};
const ALLE: readonly SpielArt[] = [...SPIELE, ...WAFFENSPIELE];
type Ab = 'geht' | 'weg';

let saat = Number(wahl.get('saat')) || 1;
/** Eine Runde, in der das Alien gerade diese Panne repariert, vorgespult bis zur gewünschten Stufe. */
function rundeMit(art: SpielArt, ab: Ab): Runde {
  for (;;) {
    const r = new Runde({ startwert: saat++, sitze: [{ rolle: 'alien', name: 'Alien', bot: false }, { rolle: 'mensch', name: 'Mensch', bot: true }, { rolle: 'mensch', name: 'Mensch', bot: true }] });
    const { alien } = r.welt;
    r.schritt();
    if (wahl.has('anpfiff') && !istWaffenspiel(art) && STOERT[art] !== 'dunkel') { if (alien.pflicht?.spiel !== art) continue; return r; }
    while (alien.pflicht && !r.vorbei) r.schritt();
    Object.assign(alien.hand, STATIONEN[art]);
    if (istWaffenspiel(art)) {
      const { nr } = DURCHGAENGE.find((d) => WAFFE_FUER[d.art] === art)!;
      // Die Kaugummikanone liegt erst da, wenn im Rolltor das Loch ist und das Seil hängt.
      if (art === 'kaugummi') Object.assign(r.welt.flieger, { seil: r.welt.zeit, loch: r.welt.zeit });
      r.welt.durchgaenge[nr]!.zustand = 'offen'; r.schritt();
      Object.assign(r.welt.waffen.find((w) => w.art === art)!, { lage: 'hand' }); alien.waffe = { art, seit: r.welt.zeit }; Object.assign(alien.hand, STATIONEN[art]);
      if (!r.handeln(0, { art: 'zumachen' })) continue;
    } else {
      r.welt.pannen = [{ spiel: art, seit: r.welt.zeit }];
      if (!r.handeln(0, { art: 'reparieren', spiel: art })) continue;
    }
    while (ab === 'weg' && alien.pflicht?.stufe === 'geht') r.schritt();
    return r;
  }
}

const eigen = (r: Runde): NonNullable<NonNullable<Sicht['alien']['pflicht']>['eigen']> | undefined => r.sichtFuer(0, r.letztesEreignis).alien.pflicht?.eigen;
/** Ein guter oder falscher Zug, wo man ihn der Aufgabe ansieht. */
function zugFuer(a: SpielSicht, gut: boolean, um: number): SpielZug | null {
  if (a.art === 'rohr') return gut ? { spiel: 'rohr', teil: a.teile.findIndex((t, i) => i >= a.voll && !passt(t)) } : null;
  if (a.art === 'muell') { const st = a.stuecke[a.getan]; return st && um >= a.tauschtBis ? { spiel: 'muell', seite: ((st.sorte === 'glas') === a.glasLinks) === gut ? 'links' : 'rechts', um } : null; }
  if (a.art === 'katze') { const n = a.naepfe[a.treffer]; return n ? { spiel: 'katze', winkel: gut ? n.winkel : n.winkel > 0 ? n.winkel - 0.3 : n.winkel + 0.3 } : null; }
  if (a.art === 'teller') { const nr = a.faellt.findIndex((_, i) => wackelt(a, i, um) > (gut ? 0.3 : 0) === gut); return nr < 0 ? null : { spiel: 'teller', teller: nr, um }; }
  if (a.art === 'buecher') { const x = a.plan.find((b) => b.landet > um)?.x ?? 0.5; return { spiel: 'buecher', x: gut ? x : x > 0.5 ? 0.1 : 0.9, um }; }
  if (a.art === 'lampe') { const nr = a.drin.indexOf(false), o = a.sicherungen[nr]; return gut && o ? { spiel: 'lampe', nr, ...o } : null; }
  if (a.art === 'heizung') { const ventil = hilft(a.rohre)[0]; return gut && ventil !== undefined ? { spiel: 'heizung', ventil } : null; }
  if (a.art === 'fliege') return { spiel: 'fliege', x: gut ? a.x : a.x > 0.5 ? 0 : 1, y: a.y };
  if (a.art === 'kabel') {
    const kabel = a.verbunden.indexOf(null), k = a.kabel[kabel];
    return k ? { spiel: 'kabel', kabel, stecker: a.stecker.findIndex((s, i) => !a.verbunden.includes(i) && (s.form === k.form) === gut) } : null;
  }
  if (a.art === 'socken') for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) {
    const eine = a.socken[i]!, andere = a.socken[j]!;
    if (!eine.weg && !andere.weg && (eine.muster === andere.muster) === gut) return { spiel: 'socken', a: i, b: j };
  }
  return null;
}
function spieleVor(r: Runde, punkte: number): void {
  let nr = eigen(r)?.nr ?? 0, winkel = 0;
  const tu = (zug: SpielZug): void => { r.handeln(0, { art: 'spiel', nr: ++nr, zug }); };
  for (let i = 0; i < 15 * TAKT; i++) {
    const a = eigen(r)?.aufgabe;
    if (!a) return;
    if ((a.art === 'teller' ? spielzeit(a, r.welt.zeit) : a.art === 'suppe' ? a.runden : fortschritt(a).stand) >= punkte) return;
    if (a.art === 'kessel') {
      if (a.haeltSeit === null) tu({ spiel: 'kessel', haelt: true });
      else if (a.becher && (r.welt.zeit - a.haeltSeit) * a.becher.tempo >= (a.becher.von + a.becher.bis) / 2) tu({ spiel: 'kessel', haelt: false });
    } else if (a.art === 'suppe') {
      winkel += 0.4;
      tu({ spiel: 'suppe', winkel: Math.atan2(Math.sin(winkel), Math.cos(winkel)) });
    } else if (i % 6 === 5 || a.art === 'teller' || a.art === 'buecher') { const zug = zugFuer(a, true, r.welt.zeit); if (zug) tu(zug); }
    r.schritt();
  }
}

interface Zeit { spiel: SpielArt; sekunden: number | null; fehler: number }
const probe: { runde: Runde | null; getan: { a: Aktion; um: number }[]; zeiten: Zeit[]; starte(art: SpielArt, ab?: Ab): void } = { runde: null, getan: [], zeiten: [], starte };
Object.assign(window, { probe });

let sicht: Sicht | null = null, fehler = 0, wegSeit = 0, gesperrt = false, beendet = false;
const hoerer = new Set<() => void>();
const spaeter = (f: () => void): void => { if (verzug > 0) setTimeout(f, verzug); else f(); };
const zeige = (s: Sicht | null): void => { sicht = s; for (const f of hoerer) f(); };
const tu = (a: Aktion): void => {
  probe.getan.push({ a, um: performance.now() });
  const r = probe.runde;
  spaeter(() => { const sauber = leseAktion(JSON.parse(JSON.stringify(a))); if (sauber && r === probe.runde) r?.handeln(0, sauber); });
};

function starte(art: SpielArt, ab: Ab = 'geht'): void {
  const r = rundeMit(art, ab);
  spieleVor(r, Number(wahl.get('punkte')) || 0);
  // Die vorige Seite muss weg, sonst spielt sie mit ihrem alten Stand weiter.
  if (sicht) zeige(null);
  probe.runde = r;
  fehler = 0; gesperrt = false; beendet = false;
}
function schritt(): void {
  const r = probe.runde;
  if (!r) return;
  r.schritt();
  const p = r.welt.alien.pflicht, e = eigen(r);
  if (e && e.sperre > 0 && !gesperrt) fehler++;
  gesperrt = (e?.sperre ?? 0) > 0;
  if (wahl.has('fehler') && e?.aufgabe && e.sperre === 0 && r.welt.takt % 24 === 0) {
    const zug = e.aufgabe.art === 'suppe' ? null : zugFuer(e.aufgabe, false, r.welt.zeit);
    if (zug) r.handeln(0, { art: 'spiel', nr: e.nr + 1, zug });
    else if (e.aufgabe.art === 'kessel') { r.handeln(0, { art: 'spiel', nr: e.nr + 1, zug: { spiel: 'kessel', haelt: true } }); r.handeln(0, { art: 'spiel', nr: e.nr + 2, zug: { spiel: 'kessel', haelt: false } }); }
    else if (e.aufgabe.art === 'suppe') for (let i = 1; i < 9; i++) r.handeln(0, { art: 'spiel', nr: e.nr + i, zug: { spiel: 'suppe', winkel: (i % 2 ? -1 : 1) * (Math.PI / 4) } });
  }
  if (p?.stufe === 'weg') wegSeit = p.seit;
  // Nach fünf Sekunden springt die Stufe im selben Takt weiter, in dem es geschafft ist; deshalb zählt auch `kommt`.
  if (p && !beendet && (p.fertigUm !== null || p.stufe === 'kommt')) {
    beendet = true;
    probe.zeiten.push({ spiel: p.spiel, sekunden: p.fertigUm === null ? null : Math.round((p.fertigUm - wegSeit) * 100) / 100, fehler });
  }
  if (!p) probe.runde = null;
  const s = p ? structuredClone(r.sichtFuer(0, r.letztesEreignis)) : null;
  spaeter(() => zeige(s));
}
let faellig = performance.now();
setInterval(() => {
  const um = performance.now();
  if (um - faellig > 1000) faellig = um;
  while (faellig <= um) { faellig += 1000 / TAKT; schritt(); }
}, 10);

let werk: Werkfeld | null = null;
const haenge = (w: Werkfeld | null): void => { werk = w; };
/** Zeichnet das Werkfeld so, wie es szene.ts nach der Ankunft tut, nur vor einer leeren Wand. */
function Welt(): ReactNode {
  const flaeche = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = flaeche.current!, r = new WebGLRenderer({ canvas, antialias: true }), kamera = new PerspectiveCamera();
    r.shadowMap.enabled = guete === 'hoch';
    r.setClearColor(new Color('#5d5566'));
    let nr = 0;
    const bild = (): void => {
      nr = requestAnimationFrame(bild);
      const { clientWidth: b, clientHeight: h } = canvas;
      r.setPixelRatio(Math.min(2, devicePixelRatio)); r.setSize(b, h, false);
      if (!werk) { r.clear(); return; }
      const { ort, gier, neigung, oeffnung } = endlage(werk.spiel, b / h), hin = richtungAus(gier, neigung);
      Object.assign(kamera, { fov: oeffnung, aspect: b / h, near: 0.1, far: 80 });
      kamera.position.set(ort.x, ort.y, ort.z); kamera.lookAt(ort.x + hin.x, ort.y + hin.y, ort.z + hin.z); kamera.updateProjectionMatrix();
      r.render(werk.szene, kamera);
    };
    bild();
    return () => { cancelAnimationFrame(nr); r.dispose(); };
  }, []);
  return <canvas ref={flaeche} className="welt" />;
}

function Probe(): ReactNode {
  const s = useSyncExternalStore((f) => { hoerer.add(f); return () => { hoerer.delete(f); }; }, () => sicht);
  const z = probe.zeiten.at(-1);
  return (
    <div className="sk">
      <Welt />
      <div className="sk-spiel" style={{ background: 'none' }}>
        {!s && (
          <div className="wahl">
            {z && <p><span>{NAMEN[z.spiel]}: {z.sekunden === null ? 'liegen geblieben' : `${z.sekunden.toFixed(1)} s`}, Fehler: {z.fehler}</span></p>}
            {ALLE.map((art) => <button key={art} type="button" data-spiel={art} onClick={() => starte(art)}>{NAMEN[art]}</button>)}
          </div>
        )}
        {s && <Minispiel pflicht={s.alien.pflicht} pannen={s.alien.pannen} zeit={s.zeit} guete={guete} haenge={haenge} tu={tu} />}
      </div>
    </div>
  );
}
const erstes = ALLE.find((a) => a === wahl.get('spiel')), ab = wahl.get('ab') === 'weg' ? 'weg' : 'geht';
if (erstes) starte(erstes, ab);
verbindeGeraete();
createRoot(document.getElementById('root')!).render(<Probe />);
