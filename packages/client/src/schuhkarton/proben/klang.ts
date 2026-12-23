/**
 * Probeseite für den Klang: oben anhören, unten messen.
 *
 * Gemessen wird immer die echte Klasse SchuhkartonKlang an einem OfflineAudioContext, nie ein Nachbau.
 * Der Kontext hält dafür alle 100 ms an und lässt den Zeitgeber einen Schritt tun, wie es im Spiel
 * `setInterval` macht. `window.klangprobe` gibt einem Skript dieselben Messungen ohne Knöpfe.
 */
import { holeEinstellungen, setzeEinstellungen } from '../../klang';
import { EREIGNISSE, SchuhkartonKlang, STIMMUNGEN, type Phase, type Sicht } from '../klang';
import {
  EREIGNIS_DB, HERZ_DB, MUSIK_DB, SPITZE_HOECHSTENS, STIMME_DB, ZIEL, ZIEL_HERZ, ZIEL_MUSIK, ZIEL_STIMME, ZIEL_STIMME_EIGEN,
} from '../klang/aussteuerung';
import { KLAENGE, STUFEN } from '../klang/ereignisse';
import { endwert, handy, klanglaenge, lautheit, RATE, wahreSpitze, zaehleQuellen, type Messung } from '../klang/messen';
import { gleichzeitig, zufallAus } from '../klang/schicht';

const PHASEN: readonly Phase[] = ['tag', 'nacht', 'flucht', 'ende'];
const SICHTEN: readonly Sicht[] = ['mensch', 'alien'];
/** Drei Startwerte je Klang: Die Streuung darf keinen Ausreißer verstecken. */
const SAAT = [1, 2, 3] as const;

interface Handlung { um: number; tu: (k: SchuhkartonKlang) => void }
interface Aufnahme extends Messung {
  kanaele: Float32Array[];
  ende: number;
  stand: ReturnType<SchuhkartonKlang['stand']>;
}

/** Spielt Handlungen durch die echte Klasse und nimmt sie auf. */
async function nimmAuf(sekunden: number, handlungen: readonly Handlung[], sicht: Sicht = 'mensch', saat = 1, schritte = true): Promise<Aufnahme> {
  const off = new OfflineAudioContext(2, Math.ceil(sekunden * RATE), RATE);
  const quellen = zaehleQuellen(off);
  const klang = new SchuhkartonKlang({ kontext: off, sicht, zufall: saat });
  klang.start();
  const offen = [...handlungen].sort((a, b) => a.um - b.um);
  const tu = (bis: number): void => {
    while (offen.length && offen[0]!.um <= bis + 1e-6) offen.shift()!.tu(klang);
  };
  tu(0);
  klang.takt();
  if (schritte) {
    const zeiten = new Set<number>(offen.map((h) => h.um));
    for (let t = 0.1; t < sekunden - 0.01; t += 0.1) zeiten.add(Math.round(t * 1000) / 1000);
    // Der Kontext hält nur auf Blöcken von 128 Werten; zwei Halte im selben Block wären ein Fehler.
    const bloecke = new Set([...zeiten].filter((t) => t > 0).map((t) => Math.ceil((t * RATE) / 128)));
    for (const b of bloecke) {
      const t = (b * 128) / RATE;
      void off.suspend(t).then(() => {
        tu(t);
        klang.takt();
        return off.resume();
      });
    }
  }
  const puffer = await off.startRendering();
  const stand = klang.stand();
  klang.entsorgen();
  const kanaele = [puffer.getChannelData(0), puffer.getChannelData(1)];
  return {
    kanaele, stand, spitze: wahreSpitze(kanaele), lautheit: lautheit(kanaele), handy: lautheit(kanaele.map(handy)),
    laenge: klanglaenge(kanaele), ende: endwert(kanaele), stimmen: gleichzeitig(quellen()),
  };
}

/** Beide Regler auf voll und Spielregler offen; danach steht alles wieder wie vorher. */
async function vollAuf<T>(tu: () => Promise<T>): Promise<T> {
  const vorher = { ...holeEinstellungen() };
  setzeEinstellungen({ sounds: 100, musik: 100 });
  try {
    return await tu();
  } finally {
    setzeEinstellungen(vorher);
  }
}

// ---------------------------------------------------------------- Messreihen

export interface Zeile extends Messung { name: string; gruppe: string; ziel: number; ende: number; verworfen: number; kurve?: number[] }

const SEKUNDEN: Partial<Record<string, number>> = { sieg_mensch: 4, sieg_alien: 4.5, kippen: 3.5 };

function zeile(name: string, gruppe: string, ziel: number, a: readonly Aufnahme[]): Zeile {
  const hoechst = (f: (x: Aufnahme) => number): number => Math.max(...a.map(f));
  const mittel = (f: (x: Aufnahme) => number): number => a.reduce((s, x) => s + f(x), 0) / a.length;
  return {
    name, gruppe, ziel, spitze: hoechst((x) => x.spitze), lautheit: mittel((x) => x.lautheit), handy: mittel((x) => x.handy),
    laenge: hoechst((x) => x.laenge), stimmen: hoechst((x) => x.stimmen), ende: hoechst((x) => x.ende),
    verworfen: hoechst((x) => x.stand.verworfen + x.stand.verworfeneNoten), kurve: kurve(a[0]!),
  };
}

/** Je Bildspalte Tiefst- und Höchstwert. */
function kurve(a: Aufnahme, spalten = 280): number[] {
  const k = a.kanaele;
  const n = Math.max(1, Math.min(k[0]!.length, Math.ceil((a.laenge + 0.05) * RATE)));
  const aus: number[] = [];
  for (let s = 0; s < spalten; s += 1) {
    let tief = 0, hoch = 0;
    for (let i = Math.floor((s * n) / spalten); i < Math.floor(((s + 1) * n) / spalten); i += 1) for (const c of k) {
      if (c[i]! < tief) tief = c[i]!;
      if (c[i]! > hoch) hoch = c[i]!;
    }
    aus.push(tief, hoch);
  }
  return aus;
}

async function messeEreignisse(): Promise<Zeile[]> {
  return vollAuf(async () => {
    const zeilen: Zeile[] = [];
    for (const name of EREIGNISSE) {
      const a: Aufnahme[] = [];
      for (const saat of SAAT) a.push(await nimmAuf(SEKUNDEN[name] ?? 2.8, [{ um: 0, tu: (k) => k.ereignis(name) }], 'mensch', saat, false));
      zeilen.push(zeile(name, KLAENGE[name].stufe, ZIEL[KLAENGE[name].stufe], a));
    }
    return zeilen;
  });
}

async function messeStimmen(): Promise<Zeile[]> {
  return vollAuf(async () => {
    const zeilen: Zeile[] = [];
    for (const sicht of SICHTEN) for (const s of STIMMUNGEN) {
      const a: Aufnahme[] = [];
      for (const saat of SAAT) a.push(await nimmAuf(4, [{ um: 0, tu: (k) => k.stimme(s) }], sicht, saat, false));
      zeilen.push(zeile(s, sicht, ZIEL_STIMME_EIGEN[s] ?? ZIEL_STIMME, a));
    }
    return zeilen;
  });
}

const MUSIK_SEKUNDEN: Record<Phase, number> = { tag: 38, nacht: 33, flucht: 26, ende: 26 };

/** Musik zählt im Mittel über einen Durchgang, nicht in ihrem lautesten Augenblick. */
async function messeMusik(): Promise<Zeile[]> {
  return vollAuf(async () => {
    const zeilen: Zeile[] = [];
    for (const p of PHASEN) {
      const a = await nimmAuf(MUSIK_SEKUNDEN[p], [{ um: 0, tu: (k) => k.phase(p) }]);
      zeilen.push({ ...zeile(p, 'musik', ZIEL_MUSIK[p], [a]), lautheit: lautheit(a.kanaele, Infinity), handy: lautheit(a.kanaele.map(handy), Infinity) });
    }
    const herz = await nimmAuf(5, [{ um: 0, tu: (k) => k.blickNah(1) }]);
    zeilen.push(zeile('herz_nah', 'herz', ZIEL_HERZ, [herz]));
    return zeilen;
  });
}

/** Eine Runde im Kleinen: alle Phasen mit Übergängen und ein Blick, der kommt und geht. */
async function messeAblauf(): Promise<{ zeile: Zeile; wechsel: ReturnType<SchuhkartonKlang['stand']>['wechsel']; herzVerlauf: { nah: number; lautheit: number }[] }> {
  return vollAuf(async () => {
    const a = await nimmAuf(44, [
      { um: 0, tu: (k) => k.phase('tag') }, { um: 9.3, tu: (k) => k.phase('nacht') }, { um: 21.1, tu: (k) => k.phase('tag') },
      { um: 28.4, tu: (k) => k.phase('flucht') }, { um: 37.2, tu: (k) => k.phase('ende') },
    ]);
    const herzVerlauf: { nah: number; lautheit: number }[] = [];
    for (const nah of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
      const h = await nimmAuf(4, [{ um: 0, tu: (k) => k.blickNah(nah) }]);
      herzVerlauf.push({ nah, lautheit: h.lautheit });
    }
    return { zeile: { ...zeile('ablauf', 'szene', 0, [a]), kurve: kurve(a, 1500) }, wechsel: a.stand.wechsel, herzVerlauf };
  });
}

/** Das Schlimmste: Flucht, Herz am Anschlag, Stimme und alle 70 ms irgendein Ereignis. */
async function messeGedraenge(): Promise<{ zeile: Zeile; stand: Aufnahme['stand'] }> {
  return vollAuf(async () => {
    const r = zufallAus(7);
    const h: Handlung[] = [{ um: 0, tu: (k) => { k.phase('flucht'); k.blickNah(1); } }];
    for (let t = 0.2; t < 11; t += 0.07) {
      const name = EREIGNISSE[Math.floor(r() * EREIGNISSE.length)]!;
      const x = r() * 18;
      h.push({ um: t, tu: (k) => k.ereignis(name, { x }) });
    }
    for (let t = 0.5; t < 11; t += 1.4) h.push({ um: t, tu: (k) => k.stimme(STIMMUNGEN[Math.floor(r() * STIMMUNGEN.length)]!) });
    const a = await nimmAuf(12, h, 'mensch', 7);
    return { zeile: { ...zeile('gedraenge', 'szene', 0, [a]), kurve: kurve(a, 1500) }, stand: a.stand };
  });
}

/** Rechnet aus einer Messung die neue Tafel für aussteuerung.ts. */
function aussteuern(ereignisse: readonly Zeile[], stimmen: readonly Zeile[], musik: readonly Zeile[]): string {
  const neu = (alt: number, z: Zeile): number =>
    Math.round((alt + Math.min(z.ziel - z.lautheit, SPITZE_HOECHSTENS - z.spitze)) * 10) / 10;
  const satz = (paare: [string, number][]): string => `{\n${paare.map(([n, w]) => `  ${n}: ${w},`).join('\n')}\n}`;
  const stimme = (s: Sicht): string => satz(stimmen.filter((z) => z.gruppe === s).map((z) => [z.name, neu(STIMME_DB[s][z.name as never] ?? 0, z)]));
  const herz = musik.find((z) => z.gruppe === 'herz')!;
  return [
    `export const EREIGNIS_DB: Partial<Record<Ereignisname, number>> = ${satz(ereignisse.map((z) => [z.name, neu(EREIGNIS_DB[z.name as never] ?? 0, z)]))};`,
    `export const STIMME_DB: Record<'mensch' | 'alien', Partial<Record<Stimmung, number>>> = { mensch: ${stimme('mensch')}, alien: ${stimme('alien')} };`,
    `export const MUSIK_DB: Partial<Record<Stueckname, number>> = ${satz(musik.filter((z) => z.gruppe === 'musik').map((z) => [z.name, neu(MUSIK_DB[z.name as never] ?? 0, z)]))};`,
    `export const HERZ_DB = ${neu(HERZ_DB, herz)};`,
  ].join('\n');
}

// ---------------------------------------------------------------- Wellenbilder

const FARBEN: Record<string, string> = { fluestern: '#5f97a8', leise: '#5f97a8', mittel: '#7a3358', laut: '#c2604f', weckt: '#c2604f', mensch: '#7a3358', alien: '#5f97a8', musik: '#dba63c', herz: '#c2604f', szene: '#7a3358' };
const zahl = (w: number, stellen = 1): string => w.toFixed(stellen).replace('.', ',');

function tafel(titel: string, zeilen: readonly Zeile[], spalten = 5, breite = 1600): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const b = breite / spalten;
  const h = spalten === 1 ? 230 : 150;
  c.width = breite;
  c.height = 54 + Math.ceil(zeilen.length / spalten) * h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#efe6d2';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#2d2a32';
  g.font = '700 24px system-ui, sans-serif';
  g.fillText(titel, 16, 34);
  zeilen.forEach((z, i) => {
    const x = (i % spalten) * b + 8;
    const y = 54 + Math.floor(i / spalten) * h;
    const w = b - 16;
    g.fillStyle = '#fbf7ec';
    g.fillRect(x, y, w, h - 10);
    g.fillStyle = '#2d2a32';
    g.font = '700 15px system-ui, sans-serif';
    g.fillText(`${z.name} · ${z.gruppe}`, x + 10, y + 20);
    g.font = '500 13px system-ui, sans-serif';
    g.fillText(`${zahl(z.lautheit)} LUFS · Spitze ${zahl(z.spitze)} dB · ${zahl(z.laenge, 2)} s · ${z.stimmen} St.`, x + 10, y + 38);
    const mitte = y + 46 + (h - 62) / 2;
    const hub = (h - 62) / 2;
    g.strokeStyle = '#2d2a3240';
    g.beginPath();
    g.moveTo(x + 10, mitte);
    g.lineTo(x + w - 10, mitte);
    g.stroke();
    g.fillStyle = FARBEN[z.gruppe] ?? '#2d2a32';
    const k = z.kurve!;
    const n = k.length / 2;
    const sb = (w - 20) / n;
    // Wurzel statt linear: Sonst wären alle leisen Klänge nur ein Strich.
    const stauche = (v: number): number => Math.sign(v) * Math.sqrt(Math.abs(v));
    for (let s = 0; s < n; s += 1) {
      const hoch = stauche(k[2 * s + 1]!) * hub;
      const tief = stauche(k[2 * s]!) * hub;
      g.fillRect(x + 10 + s * sb, mitte - hoch, Math.max(1, sb), Math.max(1, hoch - tief));
    }
  });
  return c;
}

const probe = { messeEreignisse, messeStimmen, messeMusik, messeAblauf, messeGedraenge, aussteuern, tafel, STUFEN, KLAENGE };
declare global {
  interface Window { klangprobe: typeof probe }
}
window.klangprobe = probe;

// ---------------------------------------------------------------- Bedienung

let klang = new SchuhkartonKlang();
const finde = (id: string): HTMLElement => document.getElementById(id)!;

function knopf(ort: string, text: string, tu: (k: HTMLButtonElement) => void, klasse = ''): HTMLButtonElement {
  const k = document.createElement('button');
  k.textContent = text;
  k.className = klasse;
  k.onclick = () => { klang.start(); tu(k); };
  finde(ort).append(k);
  return k;
}

function schieber(text: string, von: number, bis: number, wert: number, tu: (w: number) => void): void {
  const l = document.createElement('label');
  const s = document.createElement('input');
  Object.assign(s, { type: 'range', min: String(von), max: String(bis), step: 'any', value: String(wert) });
  s.oninput = () => { klang.start(); tu(Number(s.value)); };
  l.append(text, s);
  finde('regler').append(l);
}

let ort = 9;
let phase: Phase | null = null;
let stumm = false;
schieber('Laut', 0, 1, 1, (w) => klang.laut(w));
schieber('Blick nah', 0, 1, 0, (w) => klang.blickNah(w));
schieber('Ort x', 0, 18, 9, (w) => { ort = w; });
knopf('regler', 'Stumm', (k) => { stumm = !stumm; klang.stumm(stumm); k.setAttribute('aria-pressed', String(stumm)); });
let sicht: Sicht = 'mensch';
knopf('regler', 'Sicht: Mensch', (k) => {
  sicht = sicht === 'mensch' ? 'alien' : 'mensch';
  k.textContent = `Sicht: ${sicht === 'mensch' ? 'Mensch' : 'Alien'}`;
  klang.entsorgen();
  klang = new SchuhkartonKlang({ sicht });
  klang.start();
  klang.stumm(stumm);
  if (phase) klang.phase(phase);
});
for (const p of PHASEN) knopf('musik', p, (k) => {
  phase = p;
  klang.phase(p);
  for (const b of finde('musik').children) b.setAttribute('aria-pressed', String(b === k));
});
for (const e of EREIGNISSE) knopf('ereignisse', e, () => klang.ereignis(e, { x: ort }), KLAENGE[e].familie === 'signal' ? 'signal' : KLAENGE[e].stufe);
for (const s of STIMMUNGEN) knopf('stimmen', s, () => klang.stimme(s));

const zeige = (c: HTMLCanvasElement): void => finde('bilder').append(c);
knopf('messen', 'Alles messen', (k) => {
  void (async () => {
    k.disabled = true;
    finde('bilder').replaceChildren();
    zeige(tafel('Ereignisse', await messeEreignisse()));
    zeige(tafel('Stimme des Aliens', await messeStimmen(), 4));
    zeige(tafel('Musik und Herz', await messeMusik(), 1));
    zeige(tafel('Ablauf und Gedränge', [(await messeAblauf()).zeile, (await messeGedraenge()).zeile], 1));
    k.disabled = false;
  })();
});
knopf('messen', 'Aussteuerung', (k) => {
  void (async () => {
    k.disabled = true;
    const text = document.createElement('pre');
    text.textContent = aussteuern(await messeEreignisse(), await messeStimmen(), await messeMusik());
    finde('bilder').replaceChildren(text);
    k.disabled = false;
  })();
});

setInterval(() => {
  const s = klang.stand();
  if (s.wechsel.length || s.stimmen) finde('stand').textContent = `${s.stimmen} von 16 Stimmen, ${s.verdraengt} verdrängt, ${s.verworfen} ausgelassen`;
}, 200);
