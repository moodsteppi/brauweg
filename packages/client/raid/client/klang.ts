// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/klang.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Geräusche ohne Dateien: Rauschen und Töne mit Hüllkurven (WebAudio). Startet erst nach der ersten Eingabe.
// 23.12.: Waffen, Mechanik und Treffer aus Schichten (waffenklang.ts), Hall nach Ort (klang.raum), Quellenbudget und Begrenzer am Ausgang.
// 23.12. abends: je Waffe ein eigener Kanal (EIGENARTEN: Sättigung, Färbung, Zusatzschichten), im Raum gefärbt, Waffensumme mit Kompressor.
import { Akzent, Stimmen, ferne, hallAntwort, kommando, metall, rauschZweige, rezept, schuss as schussBauen, stoss, weichKurve, type Ereignis, type Raum, type Werk, type Zweig } from './waffenklang.ts';
let ctx: AudioContext | null = null;
let rauschen: AudioBuffer | null = null;
let haupt: GainNode | null = null;
let lautFaktor = 1;
/** 23.12.: höchstens 60 gleichzeitige Tonquellen, am Handy 30 – die leisesten fallen zuerst weg */
const stimmen = new Stimmen(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 30 : 60);
const akzent = new Akzent();
let werk: Werk | null = null;
let hallEin: GainNode | null = null, raumJetzt: Raum = 'strasse';
const hallNetz: Partial<Record<Raum, ConvolverNode>> = {};
/** Lautstärke aus dem Esc-Menü, 0 … 1 – sitzt vor dem Begrenzer, gilt also für alles */
export function klangLautstaerke(v: number) { lautFaktor = Math.max(0, Math.min(1, v)); if (haupt) haupt.gain.value = 0.55 * lautFaktor; }
/** 23.12.: Grenze der gleichzeitigen Tonquellen (Probe, Einstellungen) und wie viele gerade laufen */
export function klangGrenze(n: number) { stimmen.grenze = Math.max(4, Math.round(n)); }
export function klangQuellen() { return ctx ? stimmen.zahl(ctx.currentTime) : 0; }

/** Hall eines Orts: Antwort einmal je Ort erzeugen, den ConvolverNode behalten */
function hallKnoten(r: Raum): ConvolverNode {
  const c = ctx!, da = hallNetz[r]; if (da) return da;
  const [l, re] = hallAntwort(r, c.sampleRate, Math.random), b = c.createBuffer(2, l.length, c.sampleRate);
  b.getChannelData(0).set(l); b.getChannelData(1).set(re);
  const k = c.createConvolver(); k.normalize = false; k.buffer = b; k.connect(haupt!);
  return (hallNetz[r] = k);
}

// ───────────────────────── Eigenart je Waffe ─────────────────────────
// Die Rezepte (waffenklang.ts) lagen paarweise dicht beieinander: Pistole/Sturmgewehr und Revolver/Schrot nur ~2,5 dB Unterschied im Mittel
// über Bänder und Zeit. Hier bekommt jede Waffe einen eigenen Kanal: Sättigung (nah dicht und laut, fern unverändert), Färbung und
// Zusatzschichten. Der Hall läuft durch dieselbe Hauptfärbung, damit man die Waffe auch am Nachklang erkennt.

/** Tonstoß: von → bis Hz, Dauer s, Pegel, Beginn s nach dem Schuss */
interface Tonschicht { von: number; bis: number; dauer: number; laut: number; ab: number; form?: OscillatorType }
export interface Eigenart {
  /** Sättigung: 1 = kaum, 4 = stark verdichtet */
  dichte: number;
  /** Färbung des Kanals: [Art, Hz, Güte, dB]; die erste gilt auch für den Hall */
  farbe: [BiquadFilterType, number, number, number][];
  pegel: number;
  /** Zusatzschichten aus Rauschen, nur bis 40 m */
  rausch: Zweig[];
  toene: Tonschicht[];
  /** rollende Echos, auch aus der Ferne zu hören */
  echos?: Zweig[];
}
const zw = (art: BiquadFilterType, hz: number, q: number, ab: number, dauer: number, laut: number, hzEnde?: number, anstieg?: number): Zweig => ({ art, hz, q, ab, dauer, laut, hzEnde, anstieg });
export const EIGENARTEN: Record<string, Eigenart> = {
  // trockenes „Pak“ in den Mitten, danach hell der Schlitten; kein Bauch
  pistole: { dichte: 2.2, farbe: [['peaking', 1150, 0.9, 8], ['lowshelf', 170, 0.7, -7]], pegel: 2.1,
    rausch: [zw('bandpass', 1250, 1.2, 0, 0.07, 1.1, 900), zw('bandpass', 4600, 4, 0.052, 0.022, 0.7)], toene: [{ von: 2350, bis: 2320, dauer: 0.07, laut: 0.1, ab: 0.054, form: 'triangle' }] },
  // runder, schwerer Schlag im Bauch mit singender Trommel, Höhen weich
  revolver: { dichte: 1.8, farbe: [['peaking', 330, 1.1, 8], ['highshelf', 2600, 0.7, -6]], pegel: 0.95,
    rausch: [zw('bandpass', 420, 1.4, 0, 0.3, 1.2, 240)], toene: [{ von: 330, bis: 165, dauer: 0.3, laut: 0.55, ab: 0, form: 'triangle' }, { von: 1180, bis: 1172, dauer: 0.42, laut: 0.045, ab: 0.02 }] },
  // Nähmaschine: hell, winzig, der Verschluss tackt hörbar mit
  mp: { dichte: 2, farbe: [['peaking', 2300, 0.8, 7], ['lowshelf', 220, 0.7, -6]], pegel: 2.5,
    rausch: [zw('bandpass', 2500, 1.5, 0, 0.035, 0.9), zw('bandpass', 5600, 5, 0.038, 0.014, 1)], toene: [{ von: 860, bis: 700, dauer: 0.035, laut: 0.3, ab: 0, form: 'square' }] },
  // hartes, stählernes „Krack“, Schaftfeder singt, zwei Schläge von den Fassaden zurück
  sturm: { dichte: 3.4, farbe: [['peaking', 3000, 0.8, 9], ['lowshelf', 120, 0.7, 2], ['peaking', 700, 1, -6]], pegel: 1.35,
    rausch: [zw('highpass', 4200, 0.8, 0, 0.03, 0.9), zw('bandpass', 2700, 1, 0.1, 0.07, 0.42), zw('bandpass', 2100, 1, 0.19, 0.09, 0.24)],
    toene: [{ von: 1720, bis: 1690, dauer: 0.16, laut: 0.12, ab: 0.012, form: 'triangle' }] },
  // breite Wand aus Schrot: Doppelschlag, langes Zischen, tiefer Boden; die Pumpe bleibt im Rezept
  schrot: { dichte: 2.6, farbe: [['highshelf', 2200, 0.7, 9], ['peaking', 330, 0.9, -5], ['lowshelf', 75, 0.7, 2]], pegel: 0.95,
    rausch: [zw('highpass', 2400, 0.6, 0.022, 0.3, 0.75, 5200, 0.004), zw('bandpass', 1700, 0.5, 0.022, 0.12, 0.9)], toene: [{ von: 60, bis: 36, dauer: 0.34, laut: 0.5, ab: 0.022 }] },
  // Peitschenknall zuerst, der Druck kommt hinterher, dann rollt es dreimal über die Dächer
  gewehr: { dichte: 2, farbe: [['highshelf', 5200, 0.7, 6], ['peaking', 900, 0.8, 4]], pegel: 0.85,
    rausch: [zw('highpass', 6200, 0.8, 0, 0.022, 1.6), zw('lowpass', 700, 0.9, 0.055, 0.3, 0.8, 160, 0.006)], toene: [{ von: 5200, bis: 1500, dauer: 0.03, laut: 0.3, ab: 0 }],
    echos: [zw('bandpass', 760, 0.7, 0.36, 0.3, 0.34, 420, 0.03), zw('bandpass', 600, 0.7, 0.74, 0.36, 0.22, 330, 0.05), zw('bandpass', 460, 0.7, 1.2, 0.45, 0.14, 260, 0.07)] },
  // hohles Rohr: tiefer Ton, dann Fauchen, das wegzieht
  werfer: { dichte: 1.8, farbe: [['peaking', 210, 1.6, 7], ['highshelf', 3500, 0.7, 2]], pegel: 0.95,
    rausch: [zw('bandpass', 1500, 1.4, 0.12, 1.1, 0.5, 5200, 0.25)], toene: [{ von: 190, bis: 105, dauer: 0.4, laut: 0.7, ab: 0, form: 'triangle' }] },
};
export const eigenart = (art: string): Eigenart => EIGENARTEN[art] ?? EIGENARTEN.pistole;
/** Sättigungskurve für Eingang ±4 (vorher auf ±1 geteilt): leise 1 : 1, laut weich gegen 1/dichte */
export function dichteKurve(k: number, n = 2049): Float32Array<ArrayBuffer> {
  const d = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) d[i] = Math.tanh(((i / (n - 1)) * 2 - 1) * 4 * k) / k;
  return d;
}
/** Raum: tiefe Mitten dröhnen, Höhen schlucken Möbel und Putz. Fremde Schüsse ab WAND_AB m kommen drinnen durch die Wand (dumpf, leiser). */
const RAUM_DROEHN = 6, RAUM_HOEHEN = -5, WAND_AB = 14, WEIT_IM_RAUM = 0.08;
/** Waffensumme: `weich` weicht kurz zurück, wenn ein Zombie warnt; danach Raumfärbung und Kompressor (nur Waffen, Warnklänge gehen daran vorbei) */
interface Waffenweg { weich: GainNode; hall: GainNode; weit: GainNode; wand: BiquadFilterNode; droehn: BiquadFilterNode; hoehen: BiquadFilterNode; kanal: Record<string, { ein: AudioNode; hall: AudioNode; weit: AudioNode }> }
let weg: Waffenweg | null = null;
function wegBauen(c: AudioContext, ziel: AudioNode, hall: AudioNode, weit: AudioNode): Waffenweg {
  const g = () => c.createGain(), f = (art: BiquadFilterType, hz: number, q: number, db = 0) => { const b = c.createBiquadFilter(); b.type = art; b.frequency.value = hz; b.Q.value = q; b.gain.value = db; return b; };
  const weich = g(), droehn = f('peaking', 190, 0.9), hoehen = f('highshelf', 3200, 0.7), k = c.createDynamicsCompressor(), nach = g();
  k.threshold.value = -20; k.knee.value = 8; k.ratio.value = 5; k.attack.value = 0.006; k.release.value = 0.14; nach.gain.value = 0.6;
  weich.connect(droehn).connect(hoehen).connect(k).connect(nach).connect(ziel);
  const wand = f('lowpass', 750, 0.6), leiser = g(); leiser.gain.value = 0.6; wand.connect(leiser).connect(weich);
  const hw = g(), ww = g(); hw.connect(hall); ww.connect(weit);
  return { weich, hall: hw, weit: ww, wand, droehn, hoehen, kanal: {} };
}
/** Kanal einer Waffe, beim ersten Schuss gebaut und behalten; `durchWand` = drinnen gehört, draußen geschossen */
function kanalVon(art: string, durchWand: boolean) {
  const c = ctx!, w = weg!, name = (EIGENARTEN[art] ? art : 'pistole') + (durchWand ? '|wand' : ''), da = w.kanal[name]; if (da) return da;
  const e = eigenart(art), ein = c.createGain(), satt = c.createWaveShaper(), aus = c.createGain();
  ein.gain.value = 0.25; satt.curve = dichteKurve(e.dichte); aus.gain.value = e.pegel;
  let k: AudioNode = ein.connect(satt);
  for (const [typ, hz, q, db] of e.farbe) { const b = c.createBiquadFilter(); b.type = typ; b.frequency.value = hz; b.Q.value = q; b.gain.value = db; k = k.connect(b); }
  k.connect(aus).connect(durchWand ? w.wand : w.weich);
  const hallFarbe = (ziel: AudioNode) => { const [typ, hz, q, db] = e.farbe[0]!, b = c.createBiquadFilter(); b.type = typ; b.frequency.value = hz; b.Q.value = q; b.gain.value = db * 0.7; b.connect(ziel); return b; };
  return (w.kanal[name] = { ein, hall: hallFarbe(w.hall), weit: hallFarbe(w.weit) });
}
/** Zusatzschichten eines Schusses. Eigenes Ereignis mit halber Lautheit: wird es eng, fallen sie vor dem Schuss selbst weg. */
function eigenartSpielen(art: string, abstand: number, pan: number, schuss: Ereignis, ziel: AudioNode) {
  const c = ctx!, e = eigenart(art), f = ferne(abstand, rezept(art).reichweite), jetzt = c.currentTime, nah = abstand <= 40;
  const zweige = [...(nah ? e.rausch : []), ...(e.echos && raumJetzt !== 'raum' ? e.echos : [])], toene = nah ? [...e.toene] : [];
  // Augenzwinkern: jeder zwanzigste eigene Revolverschuss pfeift als Querschläger davon
  if (art === 'revolver' && abstand < 1 && Math.random() < 0.05) toene.push({ von: 2600, bis: 820, dauer: 0.55, laut: 0.11, ab: 0.14 });
  const n = (zweige.length ? 1 : 0) + toene.length, laut = schuss.laut * 0.5;
  if (!n || !stimmen.platz(jetzt, n, laut)) return;
  const t = jetzt + f.verzug, v = 0.97 + Math.random() * 0.06;
  const tp = c.createBiquadFilter(); tp.type = 'lowpass'; tp.frequency.value = f.tiefpass; tp.Q.value = 0.5;
  const g = c.createGain(); g.gain.value = schuss.laut; const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
  tp.connect(g).connect(p).connect(ziel);
  const quellen: AudioScheduledSourceNode[] = []; let ende = t;
  if (zweige.length) { const r = rauschZweige(werk!, tp, t, zweige, v); quellen.push(r.q); ende = r.ende; }
  for (const o of toene) { const r = stoss(werk!, tp, t + o.ab, o.von * v, o.bis * v, o.dauer, o.laut, o.form ?? 'sine', 0.0015); quellen.push(r.q); ende = Math.max(ende, r.ende); }
  stimmen.anmelden({ ende, laut, n, waffe: false, quellen, g }); // waffe: false – der Schuss selbst zählt schon in die Dichte
}
/** Schuss über den Kanal der Waffe */
function schussSpielen(art: string, abstand: number, pan: number) {
  if (!ctx || !werk || !weg) return;
  const k = kanalVon(art, raumJetzt === 'raum' && abstand > WAND_AB);
  const e = schussBauen({ ...werk, ziel: k.ein, hall: k.hall, weit: k.weit }, art, abstand, pan, ctx.currentTime);
  if (e) eigenartSpielen(art, abstand, pan, e, k.ein);
}
/** Warnklang (Zombie, Schrei) setzt ein, während geschossen wird: Waffen und ihr Hall weichen gut eine halbe Sekunde um 6 dB zurück */
function waffenWeichen(jetzt: number) {
  if (!weg || stimmen.waffenDichte(jetzt) > 0.97) return;
  for (const g of [weg.weich.gain, weg.hall.gain]) { g.cancelScheduledValues(jetzt); g.setTargetAtTime(0.5, jetzt, 0.04); g.setTargetAtTime(1, jetzt + 0.6, 0.2); }
}

export function klangStarten() {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return; }
  ctx = new AudioContext();
  // Ausgang: Lautstärke → Kompressor als Begrenzer (−1 dBFS, 20:1) → weiche Kappe (bleibt unter 0,98) → Lautsprecher
  const bg = ctx.createDynamicsCompressor(); bg.threshold.value = -1; bg.knee.value = 0; bg.ratio.value = 20; bg.attack.value = 0.001; bg.release.value = 0.12;
  const halb = ctx.createGain(); halb.gain.value = 0.5;
  const kappe = ctx.createWaveShaper(); kappe.curve = weichKurve();
  bg.connect(halb).connect(kappe).connect(ctx.destination);
  haupt = ctx.createGain(); haupt.gain.value = 0.55 * lautFaktor; haupt.connect(bg);
  rauschen = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = rauschen.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  hallEin = ctx.createGain(); hallEin.connect(hallKnoten(raumJetzt));
  const weitEin = ctx.createGain(); weitEin.connect(hallKnoten('platz'));
  werk = { c: ctx, rausch: rauschen, ziel: haupt, hall: hallEin, weit: weitEin, stimmen, z: Math.random };
  weg = wegBauen(ctx, haupt, hallEin, weitEin);
}
for (const e of ['pointerdown', 'keydown', 'touchstart']) addEventListener(e, klangStarten, { once: false, passive: true });
// 13.12.: Kontext und Rauschpuffer schon beim Laden anlegen (startet „suspended“, die erste Eingabe setzt nur fort) – das Anlegen
// kostete sonst beim ersten Klick im Spiel ~55 ms (Ruckler direkt nach dem Ladebildschirm, wenn man die Maus fängt)
try { klangStarten(); } catch { ctx = null; }

/** Zugang für eigene Klangdateien (tiere/, autobild/): null, solange der Browser noch keinen Ton erlaubt */
export const tonwerk = () => (ctx && haupt ? { ctx, haupt, rauschen: rauschen! } : null);
/** lauter in der Nähe; pan -1 links … 1 rechts. vorrang > 1: Warnklänge (Zombies, Schreie), fallen im Budget zuletzt weg */
const ladeUhren: ReturnType<typeof setTimeout>[] = [];
const ereignisVon = new WeakMap<AudioNode, Ereignis>();
export function ausgang(laut: number, pan = 0, vorrang = 1): AudioNode | null {
  if (!ctx || !haupt || laut < 0.01) return null;
  const jetzt = ctx.currentTime;
  if (!stimmen.platz(jetzt, 2, laut * vorrang)) return null;
  if (vorrang > 1) waffenWeichen(jetzt);
  const g = ctx.createGain(); g.gain.value = laut;
  const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
  g.connect(p).connect(haupt);
  ereignisVon.set(g, stimmen.anmelden({ ende: jetzt + 0.05, laut: laut * vorrang, n: 0, waffe: false, quellen: [], g }));
  return g;
}
/** Quelle beim Budget des Klangs anmelden, der an `ziel` hängt. ausgang() prüft nur 2 Plätze; Klänge mit mehr Schichten fragen
 *  hier je Quelle nach – ist kein Platz (oder der Klang schon abgeschnitten), wird die Quelle gleich wieder gestoppt. */
function merk(ziel: AudioNode, q: AudioScheduledSourceNode, ende: number) {
  const e = ereignisVon.get(ziel); if (!e) return;
  const jetzt = ctx!.currentTime;
  if (!stimmen.laufend.includes(e) || !stimmen.platz(jetzt, 1, e.laut)) { try { q.stop(); } catch { /* schon gestoppt */ } return; }
  e.quellen.push(q); e.n++; e.ende = Math.max(e.ende, ende);
}
const WARNUNG = 4;

export function knall(ziel: AudioNode, dauer: number, freq: number, q = 0.8, start = 1) {
  const c = ctx!, t = c.currentTime;
  const s = c.createBufferSource(); s.buffer = rauschen;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * 0.15, t + dauer); f.Q.value = q;
  const g = c.createGain(); g.gain.setValueAtTime(start, t); g.gain.exponentialRampToValueAtTime(0.001, t + dauer);
  s.connect(f).connect(g).connect(ziel);
  s.start(t, Math.random() * 0.5); s.stop(t + dauer + 0.05); merk(ziel, s, t + dauer + 0.05);
}
export function ton(ziel: AudioNode, dauer: number, von: number, bis: number, art: OscillatorType = 'sine', laut = 1) {
  const c = ctx!, t = c.currentTime;
  const o = c.createOscillator(); o.type = art; o.frequency.setValueAtTime(von, t); o.frequency.exponentialRampToValueAtTime(bis, t + dauer);
  const g = c.createGain(); g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.001, t + dauer);
  o.connect(g).connect(ziel); o.start(t); o.stop(t + dauer + 0.05); merk(ziel, o, t + dauer + 0.05);
}
/** 23.12.: Metall der Mechanik (kräftig, knackig) und Schichten aus waffenklang.ts an einem ausgang() */
function blech2(ziel: AudioNode, hz: number, laut = 1, nachklang = 0.06, koerper = 0.5, ab = 0) {
  if (!werk) return; const t = ctx!.currentTime + ab;
  for (const q of metall(werk, ziel, t, hz, laut, nachklang, koerper)) merk(ziel, q, t + nachklang + 0.06);
}
function schichten(ziel: AudioNode, zweige: Parameters<typeof rauschZweige>[3], ab = 0) {
  if (!werk) return; const r = rauschZweige(werk, ziel, ctx!.currentTime + ab, zweige); merk(ziel, r.q, r.ende);
}
function druck(ziel: AudioNode, von: number, bis: number, dauer: number, laut: number, form: OscillatorType = 'sine', ab = 0) {
  if (!werk) return; const r = stoss(werk, ziel, ctx!.currentTime + ab, von, bis, dauer, laut, form); merk(ziel, r.q, r.ende);
}
/** Akzent der Kommandotruppe (höchstens alle 20 s, siehe Akzent) */
function kommandoSpielen(ab = 0) {
  const a = ausgang(0.42); if (!a || !werk) return;
  const t = ctx!.currentTime + ab; for (const q of kommando(werk, a, t)) merk(a, q, t + 1.3);
}

export const nachAbstand = (d: number, weit = 60) => Math.max(0, 1 - d / weit) ** 1.6;

/** Motor des eigenen Autos (12.12.): zwei Sägezähne (Grundton + Oktave leicht verstimmt) durch einen Tiefpass, Drehzahl aus dem Tempo,
 *  Gas öffnet den Filter. Läuft dauerhaft, solange man im Auto sitzt; sonst auf 0 geblendet. */
let motor: { o1: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode } | null = null;
export function motorKlang(an: boolean, tempo: number, gas: number) {
  if (!ctx || !haupt) return;
  if (!motor) {
    if (!an) return;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = 'sawtooth'; o2.detune.value = 9;
    f.type = 'lowpass'; f.Q.value = 2; g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g).connect(haupt);
    o1.start(); o2.start();
    motor = { o1, o2, f, g }; stimmen.fest += 2; // läuft dauerhaft, zählt fest ins Budget
  }
  const t = ctx.currentTime, v = Math.abs(tempo);
  // Gangstufen: Drehzahl steigt je Gang an und fällt beim Schalten (alle 7 m/s) zurück
  const gang = Math.min(4, Math.floor(v / 7)), imGang = (v - gang * 7) / 7;
  const hz = 34 + gang * 6 + imGang * 38 + Math.max(0, gas) * 8;
  motor.o1.frequency.setTargetAtTime(hz, t, 0.06);
  motor.o2.frequency.setTargetAtTime(hz * 2, t, 0.06);
  motor.f.frequency.setTargetAtTime(260 + Math.max(0, gas) * 700 + v * 25, t, 0.08);
  motor.g.gain.setTargetAtTime(an ? 0.1 + Math.max(0, gas) * 0.05 : 0, t, an ? 0.08 : 0.25);
}

/** Grundton (Hz) und Nachklang (s) der Hülsen je Waffe */
const HUELSENTON: Record<string, [number, number]> = { pistole: [3500, 0.15], mp: [3900, 0.12], revolver: [3000, 0.18], sturm: [2700, 0.2], gewehr: [1950, 0.32], schrot: [620, 0.05] };

export const klang = {
  /** 23.12.: Schuss aus Schichten (waffenklang.ts): Anschlag, Druck, Mechanik, Hall des Orts; fern dumpfer und um abstand/343 s später */
  schuss(art: string, abstand: number, pan: number) {
    schussSpielen(art, abstand, pan);
  },
  /** Nahkampf-Schwung: Luftzug je Waffe (Machete hell und scharf, Brecheisen tief und schwer, Fäuste kurz), dann ein dumpfer Stoß.
   *  art ist neu und freiwillig (Haken in haupt.ts), ohne sie klingt es wie das Brecheisen, nur leichter. */
  schlag(abstand: number, pan: number, art?: string) {
    const a = ausgang(nachAbstand(abstand, 25) * 0.7, pan); if (!a) return;
    if (art === 'faust') { schichten(a, [{ art: 'bandpass', hz: 900, hzEnde: 1600, q: 0.8, ab: 0, dauer: 0.1, laut: 0.35, anstieg: 0.03 }]); knall(a, 0.07, 700, 2, 0.8); return; }
    const machete = art === 'machete';
    schichten(a, [{ art: 'bandpass', hz: machete ? 1800 : 700, hzEnde: machete ? 5200 : 1900, q: machete ? 1.4 : 0.9, ab: 0, dauer: machete ? 0.16 : 0.22, laut: machete ? 0.55 : 0.6, anstieg: 0.05 }]);
    if (machete) druck(a, 3150, 3100, 0.18, 0.05, 'sine', 0.04); // Klinge singt kurz
    else { druck(a, 120, 70, 0.12, art ? 0.45 : 0.3, 'sine', 0.11); knall(a, 0.09, 900, 2, art ? 1 : 0.7); }
  },
  /** Hülse fällt: Messing hat unharmonische Teiltöne (1 : 2,76 : 5,4), dazu ein harter Klick; leiser beim zweiten Aufschlag.
   *  sorte = Waffe (freiwillig, fehlt sie: Pistole): kurze Hülsen klingen hell, die lange vom Jagdgewehr tief und lange, die Schrotpatrone
   *  ist Kunststoff und tockt nur. Drinnen fällt alles auf Dielen: dumpfer, kürzer, mit etwas Raum. */
  huelse(abstand: number, pan: number, staerke: number, sorte = 'pistole') {
    const a = ausgang(nachAbstand(abstand, 14) * Math.min(1, staerke / 4) * 0.3, pan); if (!a) return;
    const [hz, lang] = HUELSENTON[sorte] ?? HUELSENTON.pistole!, drin = raumJetzt === 'raum', f = hz * (0.9 + Math.random() * 0.2) * (drin ? 0.86 : 1), l = lang * (drin ? 0.55 : 1), v = drin ? 0.6 : 1;
    if (sorte === 'schrot') { knall(a, 0.05, 1300, 2.5, 1.6); ton(a, 0.045, f, f * 0.8, 'triangle', 0.8 * v); ton(a, 0.05, 3900, 3880, 'sine', 0.16 * v); }
    else { ton(a, l, f, f * 0.995, 'sine', 0.6 * v); ton(a, l * 0.5, f * 2.76, f * 2.75, 'sine', 0.3 * v); knall(a, 0.015, 7000, 1.5, 0.8 * v); }
    if (drin) knall(a, 0.05, 700, 2, 0.9); // Diele
    if (hallEin && ctx) { const h = ctx.createGain(); h.gain.value = drin ? 0.5 : 0.25; a.connect(h).connect(hallEin); }
  },
  /** Kopftreffer: klares, helles „Ping“ mit hartem Klick vorne – eindeutig anders als ein Körpertreffer */
  kopf(pan: number) {
    const a = ausgang(0.5, pan); if (!a) return;
    schichten(a, [{ art: 'highpass', hz: 5000, q: 1, ab: 0, dauer: 0.012, laut: 0.7 }]);
    ton(a, 0.16, 2093, 2080, 'triangle', 0.4); ton(a, 0.24, 3136, 3120, 'sine', 0.22);
  },
  /** Treffer: dumpfer Einschlag (Körper) plus kurzer heller Ticker, damit man ihn im Gefecht hört; tot = zusätzlicher schwerer Stoß.
   *  tot ist neu und freiwillig (Haken in haupt.ts) */
  treffer(zombie: boolean, abstand: number, pan: number, tot = false) {
    const a = ausgang(nachAbstand(abstand, 30) * 0.6, pan); if (!a) return;
    knall(a, 0.09, zombie ? 520 : 820, 3, 1.1); druck(a, zombie ? 150 : 190, 70, 0.08, 0.55);
    schichten(a, [{ art: 'bandpass', hz: 3200, q: 2, ab: 0, dauer: 0.016, laut: 0.35 }]);
    if (tot) druck(a, 95, 38, 0.2, 0.7, 'sine', 0.03);
  },
  /** 23.12.: eigener Zombie-Kill – kurzer tiefer Schlag und trockener Klack, klar über dem Gefecht; drei Kills in 12 s → Akzent */
  kill(pan = 0) {
    const a = ausgang(0.5, pan); if (!a) return;
    druck(a, 120, 42, 0.18, 0.9); knall(a, 0.06, 1800, 3, 0.8); blech2(a, 1300, 0.5, 0.05, 0.3);
    if (ctx && akzent.kill(ctx.currentTime)) kommandoSpielen(0.25);
  },
  biss() { const a = ausgang(0.8, 0, WARNUNG); if (a) { knall(a, 0.18, 700, 6); ton(a, 0.35, 140, 70, 'sawtooth', 0.15); } },
  /** Schreier entdeckt jemanden (13.12.): hoher, rauer Schrei, der abfällt – weit zu hören */
  schrei(abstand: number, pan: number, hoch = 1) {
    const a = ausgang(nachAbstand(abstand, 60) * 0.7 / hoch, pan, WARNUNG); if (!a) return;
    const c = ctx!, t = c.currentTime, f = (520 + Math.random() * 120) * hoch; // 20.12.: hoch > 1 = Läufer-Kreischer (Rudel)
    for (const [typ, m, v] of [['sawtooth', 1, 0.5], ['square', 1.51, 0.18]] as const) {
      const o = c.createOscillator(); o.type = typ; o.frequency.setValueAtTime(f * m * 0.8, t); o.frequency.linearRampToValueAtTime(f * m, t + 0.15); o.frequency.exponentialRampToValueAtTime(f * m * 0.55, t + 1.3);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 1.2;
      const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(v, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
      o.connect(bp).connect(g).connect(a); o.start(t); o.stop(t + 1.5); merk(a, o, t + 1.5);
    }
    knall(a, 0.5, 2200, 0.8, 0.4);
  },
  /** 20.12.: Pulk im Anmarsch – fernes Stöhnen vieler (6 Stimmen über 1,6 s, alle aus derselben Richtung; stoehnen hört nur bis 28 m, daher 14–22 m) */
  pulk(pan: number) { for (let k = 0; k < 6; k++) setTimeout(() => this.stoehnen(14 + Math.random() * 8, pan * (0.8 + Math.random() * 0.2)), k * 260 + Math.random() * 120); },
  /** 20.12.: Knurren eines lauernden Zombies im Haus – tiefer, kürzer, gedämpft (Vorwarnung, nicht Alarm) */
  knurren(abstand: number, pan: number) {
    const a = ausgang(nachAbstand(abstand, 10) * 0.35, pan, WARNUNG); if (!a) return;
    const c = ctx!, t = c.currentTime, f = 48 + Math.random() * 14;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.15, t + 0.35); o.frequency.linearRampToValueAtTime(f * 0.85, t + 0.8);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 22; lg.gain.value = 0.35; lfo.connect(lg);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
    const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    lg.connect(g.gain); o.connect(lp).connect(g).connect(a); o.start(t); lfo.start(t); o.stop(t + 1); lfo.stop(t + 1); merk(a, o, t + 1); merk(a, lfo, t + 1);
  },
  stoehnen(abstand: number, pan: number) {
    const a = ausgang(nachAbstand(abstand, 28) * 0.45, pan, WARNUNG); if (!a) return;
    const f = 70 + Math.random() * 50;
    const c = ctx!, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 0.7, t + 1.1);
    const lp = c.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 420 + Math.random() * 200; lp.Q.value = 3;
    const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.25); g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    o.connect(lp).connect(g).connect(a); o.start(t); o.stop(t + 1.3); merk(a, o, t + 1.3);
  },
  // Impfstoff-Koffer (Robin 12.12.: eigener Klang): erscheint = tiefes Signalhorn in zwei Stößen mit Grollen,
  // selbst genommen = zwei Schnappschlösser + aufsteigender Dreiklang, ein anderer hat ihn = kurzer Warnton abwärts,
  // abgelegt/Träger tot = dumpfer Fall
  kofferDa() {
    const a = ausgang(0.55); if (!a) return;
    knall(a, 1.1, 180, 1, 0.5);
    ton(a, 0.55, 196, 190, 'sawtooth', 0.12); ton(a, 0.55, 98, 96, 'sine', 0.5);
    setTimeout(() => { const b = ausgang(0.55); if (b) { ton(b, 0.9, 261, 255, 'sawtooth', 0.12); ton(b, 0.9, 130, 128, 'sine', 0.5); } }, 420);
  },
  kofferMeins() {
    const a = ausgang(0.5); if (!a) return;
    knall(a, 0.035, 6000, 9); setTimeout(() => { const b = ausgang(0.5); if (b) knall(b, 0.035, 5200, 9); }, 90);
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => { const b = ausgang(0.32); if (b) { ton(b, 0.5, f, f, 'triangle', 0.5); ton(b, 0.5, f * 2, f * 2, 'sine', 0.12); } }, 180 + i * 85));
  },
  kofferFremd() {
    const a = ausgang(0.45); if (!a) return;
    ton(a, 0.22, 880, 660, 'square', 0.12);
    setTimeout(() => { const b = ausgang(0.45); if (b) ton(b, 0.3, 660, 440, 'square', 0.12); }, 200);
  },
  /** 19.12. Nacht: Versorgungsabwurf angekündigt – zweimal Zweiklang wie eine Durchsage, darunter ein tiefes Brummen (Flugzeug) */
  abwurfAn() {
    const a = ausgang(0.5); if (!a) return;
    ton(a, 2.4, 72, 64, 'sawtooth', 0.08); ton(a, 2.4, 110, 104, 'sine', 0.18);
    [0, 380, 900, 1280].forEach((t, i) => setTimeout(() => { const b = ausgang(0.45); if (b) ton(b, 0.34, i % 2 ? 523 : 659, i % 2 ? 520 : 655, 'triangle', 0.5); }, t));
  },
  /** 19.12. Nacht: Transportflugzeug zieht vorbei – vier Propeller als brummender Sägezahn mit Schwebung (zwei leicht verstimmte
   *  Motoren, 24-Hz-Flattern), lauter bis zum nächsten Punkt (nach `bis` s, Abstand `nah` m), danach Doppler-Abfall und Ausklingen.
   *  Lautstärke nach dem nächsten Abstand (bis 400 m hörbar), Seite nach `pan` am nächsten Punkt. */
  flugzeug(bis: number, nah: number, pan = 0) {
    if (!ctx || !haupt) return;
    const laut = 0.34 * Math.max(0.15, 1 - nah / 400), a = ausgang(1, pan); if (!a) return;
    const c = ctx, t0 = c.currentTime, t1 = t0 + Math.max(0.3, bis), t2 = t1 + 9;
    const tp = c.createBiquadFilter(); tp.type = 'lowpass'; tp.frequency.setValueAtTime(350, t0); tp.frequency.linearRampToValueAtTime(900, t1); tp.frequency.linearRampToValueAtTime(260, t2);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(laut * 0.35, t0 + 0.6);
    g.gain.exponentialRampToValueAtTime(laut, t1); g.gain.exponentialRampToValueAtTime(0.0001, t2);
    const flattern = c.createOscillator(); flattern.frequency.value = 24;
    const tiefe = c.createGain(); tiefe.gain.value = 0.35; const am = c.createGain(); am.gain.value = 0.65;
    flattern.connect(tiefe).connect(am.gain);
    for (const [f, art] of [[78, 'sawtooth'], [81.5, 'sawtooth'], [156, 'triangle']] as [number, OscillatorType][]) {
      const o = c.createOscillator(); o.type = art;
      o.frequency.setValueAtTime(f * 1.04, t0); o.frequency.setValueAtTime(f * 1.04, Math.max(t0, t1 - 0.8)); o.frequency.linearRampToValueAtTime(f * 0.95, t1 + 1.2); // max: frisch gestarteter Kontext, Flugzeug nah → sonst negative Zeit (RangeError, 20.12.)
      o.connect(am); o.start(t0); o.stop(t2 + 0.1); merk(a, o, t2 + 0.1);
    }
    am.connect(tp).connect(g).connect(a); flattern.start(t0); flattern.stop(t2 + 0.1); merk(a, flattern, t2 + 0.1);
  },
  /** Landung des Abwurfs: dumpfer Aufprall, Holz knarzt */
  abwurfLandet(abstand = 0) {
    const a = ausgang(nachAbstand(abstand, 120) * 0.8); if (!a) return;
    knall(a, 0.45, 260, 1.5); ton(a, 0.3, 90, 50, 'sine', 0.7);
    setTimeout(() => { const b = ausgang(nachAbstand(abstand, 120) * 0.4); if (b) knall(b, 0.12, 1200, 5); }, 90);
  },
  kofferFaellt() { const a = ausgang(0.5); if (a) { knall(a, 0.25, 400, 3); ton(a, 0.2, 120, 70, 'sine', 0.5); } },
  /** Kiste aufklappen: kurzes Knarzen (Scharnier), dann dumpfer Holzschlag des Deckels */
  kiste(abstand = 0) {
    const a = ausgang(nachAbstand(abstand, 20) * 0.55); if (!a) return;
    ton(a, 0.16, 260, 380, 'sawtooth', 0.12);
    setTimeout(() => { const b = ausgang(nachAbstand(abstand, 20) * 0.55); if (b) { knall(b, 0.14, 500, 2.5); ton(b, 0.12, 140, 90, 'sine', 0.5); } }, 230);
  },
  /** 19.12.: Fund-Klang beim Öffnen nach Seltenheit – aufsteigender Dreiklang, je Stufe ein Ton mehr und heller; Legendär mit Glitzern */
  /** 20.12.: Schutzweste angelegt – Klettverschluss (Rauschen kurz) + aufsteigender heller Ton (Schild lädt) */
  schildAn() {
    const a = ausgang(0.45); if (!a) return;
    knall(a, 0.09, 3200, 1.5); setTimeout(() => { const b = ausgang(0.4); if (b) { ton(b, 0.35, 520, 1040, 'sine', 0.5); ton(b, 0.3, 780, 1560, 'triangle', 0.18); } }, 70);
  },
  /** 20.12.: Schild bricht (fällt auf 0) – Glas-Splittern: hohe kurze Töne abwärts + Rauschen */
  schildBricht() {
    const a = ausgang(0.5); if (!a) return;
    knall(a, 0.16, 5200, 2.5);
    for (let k = 0; k < 4; k++) ton(a, 0.12 + k * 0.03, 2600 - k * 380, 1500 - k * 260, 'triangle', 0.22);
  },
  /** 20.12.: eigener Abschuss eines Spielers – trockener Schlag + zwei helle Töne aufwärts (Quinte), kurz und deutlich über dem Kampflärm */
  erledigt() {
    const a = ausgang(0.55); if (!a) return;
    knall(a, 0.06, 2200, 3); ton(a, 0.14, 880, 880, 'square', 0.18); druck(a, 110, 40, 0.22, 0.8); // 23.12.: tiefer Schlag darunter
    if (ctx && akzent.kill(ctx.currentTime)) kommandoSpielen(0.45);
    setTimeout(() => { const b = ausgang(0.5); if (b) { ton(b, 0.32, 1319, 1325, 'triangle', 0.55); ton(b, 0.22, 2638, 2640, 'sine', 0.15); } }, 85);
  },
  fund(stufe: number, abstand = 0, pan = 0) {
    const NOTEN = [392, 494, 587, 784, 988]; // G4 H4 D5 G5 H5
    for (let k = 0; k <= Math.min(4, stufe); k++) setTimeout(() => {
      const a = ausgang(nachAbstand(abstand, 30) * 0.32, pan); if (!a) return;
      ton(a, 0.5 + k * 0.08, NOTEN[k], NOTEN[k] * 1.003, 'triangle', 0.55); ton(a, 0.35, NOTEN[k] * 2, NOTEN[k] * 2.01, 'sine', 0.18);
    }, 260 + k * 95);
    if (stufe >= 4) setTimeout(() => { const a = ausgang(nachAbstand(abstand, 30) * 0.2, pan); if (a) for (let j = 0; j < 6; j++) ton(a, 0.25 + j * 0.05, 1800 + j * 260, 2400 + j * 300, 'sine', 0.12); }, 760);
  },
  /** 19.12. Abend: Koloss setzt zum Ansturm an – tiefes, anschwellendes Brüllen (zwei verstimmte Sägezähne fallend + Rauschen), bis 45 m */
  bruellen(abstand = 0, pan = 0) {
    const a = ausgang(nachAbstand(abstand, 45) * 0.85, pan, WARNUNG); if (!a) return;
    ton(a, 0.85, 120, 62, 'sawtooth', 0.32); ton(a, 0.8, 127, 66, 'sawtooth', 0.26); ton(a, 0.6, 240, 150, 'square', 0.06);
    knall(a, 0.75, 900, 2, 0.55);
  },
  /** 19.12. Abend: Riese stampft – tiefer Erdstoß (fallender Sinus 70→30 Hz), dumpfer Knall und Geröll-Rauschen, bis 70 m */
  stampf(abstand = 0, pan = 0) {
    const a = ausgang(nachAbstand(abstand, 70) * 0.95, pan, WARNUNG); if (!a) return;
    ton(a, 1.1, 72, 28, 'sine', 0.9); ton(a, 0.5, 140, 60, 'triangle', 0.25);
    knall(a, 0.45, 700, 1.4); knall(a, 0.9, 2400, 2.5, 0.35);
  },
  /** Riese wirft einen Brocken: Ächzen + Luftzug */
  wurf(abstand = 0, pan = 0) {
    const a = ausgang(nachAbstand(abstand, 50) * 0.7, pan); if (!a) return;
    ton(a, 0.45, 150, 90, 'sawtooth', 0.22); knall(a, 0.5, 1200, 0.8, 0.2);
  },
  /** Riese fällt: langes, fallendes Brüllen und ein schwerer Aufschlag */
  rieseFaellt(abstand = 0, pan = 0) {
    const a = ausgang(nachAbstand(abstand, 80) * 0.9, pan); if (!a) return;
    ton(a, 1.8, 110, 40, 'sawtooth', 0.3); ton(a, 1.7, 116, 43, 'sawtooth', 0.24);
    setTimeout(() => { const b = ausgang(nachAbstand(abstand, 80), pan); if (b) { ton(b, 1.2, 60, 25, 'sine', 1); knall(b, 0.6, 600, 1.2); } }, 900);
  },
  /** 22.12.: jemand aus dem Team (oder ich) ist umgehauen */
  umgehauen() { const a = ausgang(0.5); if (a) { ton(a, 0.22, 420, 150, 'triangle', 0.7); ton(a, 0.4, 210, 70, 'sine', 0.6); } },
  hochgeholt() { const a = ausgang(0.45); if (a) { ton(a, 0.12, 520, 660, 'triangle', 0.5); ton(a, 0.3, 780, 1040, 'triangle', 0.5); } },
  aufheben() { const a = ausgang(0.35); if (a) { ton(a, 0.08, 900, 1300, 'triangle', 0.5); } },
  /** 19.12. Abend: Glitzern einer geschlossenen Waffenkiste in der Nähe (wie das Summen der Truhen im Battle Royale) – drei leise,
   *  helle Glöckchen aus einer Pentatonik, bis 14 m hörbar; bewachte Kisten etwas tiefer und voller */
  glitzern(abstand: number, pan = 0, wache = false) {
    const laut = nachAbstand(abstand, 14) * 0.16; if (laut < 0.01) return;
    const PENTA = [1568, 1760, 2093, 2349, 2637, 3136];
    for (let k = 0; k < 3; k++) setTimeout(() => {
      const a = ausgang(laut * (1 - k * 0.2), pan); if (!a) return;
      const f = PENTA[Math.floor(Math.random() * PENTA.length)] * (wache ? 0.5 : 1);
      ton(a, 0.55, f, f * 1.002, 'sine', 0.5); ton(a, 0.3, f * 2.01, f * 2.02, 'sine', 0.12);
    }, k * 120 + Math.random() * 40);
  },
  /** Abzug ins Leere (keine Munition): harter Hahnschlag, kurzer Metallklang, nichts danach – 23.12. knackiger */
  klick() { const a = ausgang(0.45); if (a) { knall(a, 0.03, 5000, 8, 1.3); blech2(a, 2400, 1.1, 0.04, 0.6); } },
  /** Autotür (einsteigen/aussteigen) */
  tuer(abstand = 0) { const a = ausgang(nachAbstand(abstand, 25) * 0.6); if (a) { knall(a, 0.12, 600, 4); ton(a, 0.06, 220, 160, 'square', 0.2); } },
  /** Haustür: auf = Klinke und leises Knarren, zu = dumpfer Schlag mit Schlossfalle */
  haustuer(abstand: number, auf: boolean) {
    const laut = nachAbstand(abstand, 22) * 0.45; if (laut < 0.01) return;
    const a = ausgang(laut); if (!a) return;
    if (auf) { knall(a, 0.05, 2600, 6, 0.5); ton(a, 0.32, 190, 265, 'sawtooth', 0.05); }
    else { knall(a, 0.16, 320, 2.5); knall(a, 0.04, 2200, 6, 0.4); }
  },
  /** Aufprall des Autos, staerke in m/s */
  /** 22.12.: Aufprall Blech auf Blech – Schlag im Bauch, Knautschen (mehrere Risse hintereinander), Glas ab mittlerer Wucht, Nachscheppern */
  prall(wucht: number, abstand = 0, pan = 0) {
    const a = ausgang(nachAbstand(abstand, 70) * Math.min(1.1, 0.25 + wucht / 14), pan), s = Math.min(1, wucht / 18); if (!a) return;
    ton(a, 0.32 + 0.2 * s, 74, 30, 'sine', 0.9); knall(a, 0.24 + 0.2 * s, 420, 0.8, 0.95); knall(a, 0.1, 2600, 1.2, 0.7);
    for (let i = 0; i < 3 + 5 * s; i++) setTimeout(() => { knall(a, 0.05 + Math.random() * 0.09, 900 + Math.random() * 2200, 4 + Math.random() * 5, 0.5 * (1 - i / 10)); ton(a, 0.12 + Math.random() * 0.1, 190 + Math.random() * 420, 120 + Math.random() * 160, 'triangle', 0.12); }, 12 + i * (22 + Math.random() * 26));
    if (wucht > 6) for (let i = 0; i < 5 + 8 * s; i++) setTimeout(() => ton(a, 0.05 + Math.random() * 0.1, 3200 + Math.random() * 4200, 2600 + Math.random() * 2000, 'sine', 0.05 + 0.05 * s), 50 + Math.random() * 420);
    if (wucht > 4) setTimeout(() => { knall(a, 0.25, 1500, 7, 0.22); ton(a, 0.4, 310, 240, 'triangle', 0.07); }, 300 + Math.random() * 150);
  },
  /** loses Straßenmöbel schlägt auf: Pfosten klingt, Holz knackt, Glas klirrt */
  teil(stoff: 'metall' | 'holz' | 'glas', stark: number, abstand = 0, pan = 0) {
    const l = Math.min(1, 0.1 + stark / 16), a = ausgang(nachAbstand(abstand, 45) * l, pan); if (!a) return;
    if (stoff === 'metall') { const f = 260 + Math.random() * 300; knall(a, 0.07, 2200, 3, 0.8); for (const [m, d, v] of [[1, 0.5, 0.16], [2.76, 0.34, 0.1], [5.4, 0.18, 0.06]]) ton(a, d * (0.6 + l), f * m, f * m * 0.985, 'sine', v); }
    else if (stoff === 'holz') { knall(a, 0.09, 700, 2.5, 0.9); ton(a, 0.09, 180, 95, 'triangle', 0.4); setTimeout(() => knall(a, 0.04, 1800, 5, 0.5), 25 + Math.random() * 40); }
    else for (let i = 0; i < 8; i++) setTimeout(() => ton(a, 0.06 + Math.random() * 0.1, 3400 + Math.random() * 4000, 3000, 'sine', 0.08), Math.random() * 260);
  },
  rumms(staerke: number, abstand = 0) { const a = ausgang(nachAbstand(abstand, 50) * Math.min(1, 0.3 + staerke / 20)); if (a) { knall(a, 0.35, 900, 1.5); knall(a, 0.18, 3500, 3, 0.5); ton(a, 0.3, 90, 45, 'sine', 0.6); } },
  /** Hupe: Zweiklang (Kleinwagen ~ 420/520 Hz), rechteckig durch einen Tiefpass gefärbt */
  hupe(abstand = 0) {
    const a = ausgang(nachAbstand(abstand, 90) * 0.5); if (!a) return;
    ton(a, 0.38, 415, 412, 'square', 0.16); ton(a, 0.38, 520, 517, 'square', 0.12); ton(a, 0.38, 208, 207, 'sawtooth', 0.1);
  },
  /** Autoexplosion (12.12. spät): dumpfer Schlag, langes tiefes Grollen (Rauschen in Schleife, Tiefpass fällt), Trümmerprasseln */
  /** 20.12.: Raketenwerfer – dumpfer Abschuss, dann zischender Ausstoß. 23.12.: als Schuss-Rezept 'werfer' (Abschuss, Knall, Fauchen,
   *  Hall, fern dumpf und verzögert) */
  rakete(abstand = 0, pan = 0) {
    schussSpielen('werfer', abstand, pan);
  },
  bumm(abstand = 0, pan = 0) {
    const a = ausgang(nachAbstand(abstand, 260) * 0.9, pan); if (!a) return;
    const c = ctx!, t = c.currentTime;
    ton(a, 0.9, 70, 28, 'sine', 1.2); ton(a, 0.35, 140, 40, 'triangle', 0.5);
    knall(a, 0.25, 6000, 1, 0.9);
    const s = c.createBufferSource(); s.buffer = rauschen; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(90, t + 2.6); f.Q.value = 0.7;
    const g = c.createGain(); g.gain.setValueAtTime(1.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.8);
    s.connect(f).connect(g).connect(a); s.start(t); s.stop(t + 2.9); merk(a, s, t + 2.9);
    if (hallEin && abstand < 200) { const h = c.createGain(); h.gain.value = 0.35 * Math.max(0.2, 1 - abstand / 260); a.connect(h).connect(hallEin); } // 23.12.: Explosion hallt im Ort nach
    for (let i = 0; i < 7; i++) setTimeout(() => { const b = ausgang(nachAbstand(abstand, 120) * 0.25, pan); if (b) knall(b, 0.06, 2500 + Math.random() * 3000, 5); }, 500 + Math.random() * 1400);
  },
  /** 20.12.: Molotow zerspringt – Flasche klirrt (helle Splitter, gestreut), dann Benzin fängt mit Wusch Feuer, kurzes Prasseln.
   *  Vorher nur ein gedämpftes bumm() wie eine kleine Explosion. */
  molotow(abstand = 0, pan = 0) {
    const l = nachAbstand(abstand, 60);
    const a = ausgang(l * 0.7, pan); if (!a) return;
    knall(a, 0.05, 7000, 4);                                               // Aufprall
    for (let i = 0; i < 9; i++) {                                         // Glassplitter: kurze hohe Töne, leicht verstreut
      const hz = 2600 + Math.random() * 3400, v = Math.random() * 0.16;
      setTimeout(() => { const b = ausgang(l * (0.18 + Math.random() * 0.14), pan); if (b) { ton(b, 0.05 + Math.random() * 0.05, hz, hz * 0.97, 'triangle', 0.5); knall(b, 0.02, 9000, 10, 0.4); } }, v * 1000);
    }
    setTimeout(() => {                                                    // Wusch: Rauschen schwillt an, tief gefiltert
      const b = ausgang(l * 0.8, pan); if (!b) return;
      const c = ctx!, t = c.currentTime;
      const s = c.createBufferSource(); s.buffer = rauschen; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2200, t + 0.18); f.frequency.exponentialRampToValueAtTime(700, t + 1.1); f.Q.value = 0.6;
      const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
      s.connect(f).connect(g).connect(b); s.start(t); s.stop(t + 1.25); merk(b, s, t + 1.25);
      ton(b, 0.4, 110, 60, 'sine', 0.35);
      for (let i = 0; i < 5; i++) setTimeout(() => { const p = ausgang(l * 0.15, pan); if (p) knall(p, 0.03, 3500 + Math.random() * 2000, 5); }, 250 + Math.random() * 900);
    }, 90);
  },
  /** 20.12.: Feuer knistert (Tonne, Brandfeld, Wrack) – ein bis drei kurze Knackser, selten ein dumpfer Plopp; Takt kommt vom Aufrufer */
  knistern(abstand = 0, pan = 0, groesse = 1) {
    const l = nachAbstand(abstand, 14) * Math.min(1.2, 0.5 + groesse * 0.5);
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) setTimeout(() => { const a = ausgang(l * (0.08 + Math.random() * 0.1), pan); if (a) knall(a, 0.012 + Math.random() * 0.02, 2500 + Math.random() * 4500, 4 + Math.random() * 6); }, Math.random() * 140);
    if (Math.random() < 0.15) { const a = ausgang(l * 0.12, pan); if (a) { knall(a, 0.08, 500, 2); ton(a, 0.06, 140, 90, 'sine', 0.3); } }
  },
  /** 20.12.: leeres Magazin fällt auf Pflaster – dumpfes Klappern, zweimal */
  magazin(abstand = 0, pan = 0, staerke = 2) { // 23.12.: schwerer – Blechkasten schlägt auf und klappert nach
    const a = ausgang(nachAbstand(abstand, 18) * Math.min(0.45, 0.12 + staerke * 0.09), pan); if (!a) return;
    knall(a, 0.06, 1600, 3, 1.5); blech2(a, 760 + Math.random() * 120, 1.4, 0.08, 0.9);
    schichten(a, [{ art: 'bandpass', hz: 2600, q: 3, ab: 0.045 + Math.random() * 0.02, dauer: 0.03, laut: 0.6 }]);
  },
  /** Auto fängt Feuer: Fauchen */
  brennt(abstand = 0, pan = 0) { const a = ausgang(nachAbstand(abstand, 70) * 0.5, pan); if (a) { knall(a, 0.7, 1400, 0.6, 0.6); ton(a, 0.5, 90, 60, 'sine', 0.3); } },
  /** Kugel trifft Blech */
  blech(abstand = 0, pan = 0) { const a = ausgang(nachAbstand(abstand, 50) * 0.45, pan); if (a) { knall(a, 0.05, 4500, 6); ton(a, 0.18, 1900 + Math.random() * 600, 1500, 'triangle', 0.25); } },
  /** 20.12.: Nachladen je Waffe eigen, über die Ladedauer verteilt (vorher für alle zwei gleiche Klicks).
   *  Bausteine: klick (Metall, hell), tock (Magazin/Patrone sitzt, dumpf), ratsch (Schlitten/Verschluss/Pumpe gleitet). */
  nachladen(art = 'pistole', dauer = 1.5, fehlend = 6) {
    const n = Math.max(1, Math.min(8, Math.round(fehlend)));
    for (const z of ladeUhren) clearTimeout(z); ladeUhren.length = 0;
    const bei = (anteil: number, f: () => void) => ladeUhren.push(setTimeout(f, Math.max(0, anteil * dauer * 1000)));
    // 23.12.: gleiche Zeitpunkte, aber kräftiges Metall: klick = harter Anschlag + nachklingender Stahl, tock = Magazin sitzt (dumpf + Raste),
    // ratsch = Schlitten/Verschluss gleitet und schlägt am Ende an
    const klick = (l = 0.35, hz = 3200) => { const a = ausgang(l); if (a) { knall(a, 0.03, hz * 1.3, 6); blech2(a, hz * 0.55, 0.9, 0.05, 0.4); } };
    const tock = (l = 0.4, hz = 900) => { const a = ausgang(l); if (a) { knall(a, 0.07, hz, 3, 1.1); druck(a, 200, 110, 0.07, 0.6); blech2(a, hz * 1.1, 0.45, 0.04, 0.8); } };
    const ratsch = (l = 0.35, lang = 0.12, hz = 2400) => { const a = ausgang(l); if (a) { schichten(a, [{ art: 'bandpass', hz: hz * 0.7, hzEnde: hz * 1.4, q: 2.5, ab: 0, dauer: lang, laut: 0.75, anstieg: 0.006 }]); ton(a, 0.03, 2600, 2200, 'triangle', 0.12); blech2(a, hz * 0.8, 0.8, 0.06, 0.6, lang); } };
    switch (art) {
      case 'revolver': // Trommel ausschwenken, Hülsen klimpern raus, sechs Patronen einzeln, Trommel zuschnappen
        bei(0, () => klick(0.35, 2600));
        for (let i = 0; i < 4; i++) bei(0.08 + i * 0.025, () => klick(0.18, 4200 + Math.random() * 1500));
        for (let i = 0; i < n; i++) bei(0.25 + i * (0.6 / Math.max(n, 3)), () => klick(0.22, 2800 + i * 60));
        bei(0.92, () => { klick(0.45, 2200); tock(0.25, 1200); });
        break;
      case 'schrot': // Patronen einzeln in die Röhre, zum Schluss durchrepetieren
        for (let i = 0; i < n; i++) bei(0.06 + i * (0.72 / Math.max(n, 3)), () => { tock(0.3, 700); klick(0.15, 2400); });
        bei(0.82, () => ratsch(0.4, 0.09, 1800));
        bei(0.9, () => { ratsch(0.45, 0.07, 2200); tock(0.3, 1100); });
        break;
      case 'gewehr': // Kammer auf und zurück, Patronen drücken, vor und zu
        bei(0, () => { klick(0.35, 2600); ratsch(0.3, 0.1, 2000); });
        for (let i = 0; i < Math.min(n, 5); i++) bei(0.3 + i * (0.4 / Math.max(Math.min(n, 5), 3)), () => klick(0.2, 3000));
        bei(0.82, () => ratsch(0.35, 0.09, 2200));
        bei(0.92, () => { klick(0.4, 2400); tock(0.2, 1000); });
        break;
      case 'mp': // Magazin raus, rein, Spannhebel nach hinten schlagen
        bei(0, () => klick(0.32, 2800));
        bei(0.5, () => tock(0.4, 800));
        bei(0.78, () => { ratsch(0.35, 0.06, 2600); klick(0.35, 3400); });
        break;
      case 'sturm': // schwerer: Magazin raus, rein mit Klaps, Verschlussfang
        bei(0, () => klick(0.32, 2400));
        bei(0.48, () => { tock(0.45, 650); });
        bei(0.56, () => tock(0.25, 500));
        bei(0.8, () => { ratsch(0.4, 0.1, 2000); klick(0.4, 2600); });
        break;
      default: // Pistole: Magazin raus, rein, Schlitten vor
        bei(0, () => klick(0.32, 3000));
        bei(0.55, () => tock(0.38, 1000));
        bei(0.8, () => { ratsch(0.3, 0.05, 3000); klick(0.38, 3600); });
    }
  },
  /** Nachladen abgebrochen (Waffe gewechselt, gestorben): restliche Geräusche weg */
  /** 20.12.: Waffe ziehen – je Art eigenes kurzes Geräusch (Stoff/Holster, dann Mechanik): Pistole Schlitten, Revolver Trommelklick,
   *  Schrot Pumpe ratsch-ratsch, Gewehr Kammerverschluss, MP/Sturm Spannhebel; Nahkampf ein Luftzug.
   *  23.12.: Mechanik als kräftiges Metall (gleiche Zeitpunkte), Machete singt beim Ziehen, Brecheisen klirrt schwer.
   *  stufe ist neu und freiwillig (Haken in haupt.ts): eigene seltene Waffe (Episch+) oder Werfer → Kommando-Akzent, höchstens alle 20 s */
  ziehen(art: string, abstand = 0, pan = 0, stufe = 0) {
    const laut = nachAbstand(abstand, 15);
    const a = ausgang(0.32 * laut, pan); if (!a) return;
    knall(a, 0.06, 1600, 3, 0.4); // Stoff/Holster
    const nach = (ms: number, f: (b: AudioNode) => void) => setTimeout(() => { const b = ausgang(0.36 * laut, pan); if (b) f(b); }, ms);
    const zug = (b: AudioNode, von: number, bis: number, lang: number, l = 0.7) => schichten(b, [{ art: 'bandpass', hz: von, hzEnde: bis, q: 2.5, ab: 0, dauer: lang, laut: l, anstieg: 0.008 }]);
    if (art === 'pistole') { nach(90, (b) => { zug(b, 2600, 4200, 0.045); blech2(b, 2100, 0.6, 0.04); }); nach(170, (b) => { knall(b, 0.025, 6000, 10); blech2(b, 3300, 1, 0.07, 0.6); }); }
    else if (art === 'revolver') { nach(110, (b) => { knall(b, 0.02, 6400, 12); blech2(b, 2400, 1, 0.09, 0.4); }); }
    else if (art === 'schrot') { nach(80, (b) => { zug(b, 1300, 2300, 0.07, 1.1); ton(b, 0.06, 300, 180, 'sawtooth', 0.12); blech2(b, 1100, 0.9, 0.05, 0.8); }); nach(220, (b) => { zug(b, 2300, 1500, 0.05, 1); ton(b, 0.05, 420, 260, 'sawtooth', 0.12); blech2(b, 1500, 1, 0.08, 0.9); }); }
    else if (art === 'gewehr') { nach(100, (b) => { zug(b, 1800, 3000, 0.06); blech2(b, 1900, 0.7, 0.06); }); nach(240, (b) => { knall(b, 0.04, 4800, 8); blech2(b, 2600, 1, 0.09, 0.7); }); }
    else if (art === 'mp' || art === 'sturm') { nach(100, (b) => { zug(b, art === 'sturm' ? 2000 : 2800, art === 'sturm' ? 3200 : 4400, 0.05); blech2(b, art === 'sturm' ? 1700 : 2300, 0.6, 0.05); }); nach(200, (b) => { knall(b, 0.04, 4400, 8); blech2(b, art === 'sturm' ? 2000 : 2900, 1, 0.08, 0.7); }); }
    else if (art === 'machete') { schichten(a, [{ art: 'bandpass', hz: 3800, hzEnde: 7600, q: 3, ab: 0.02, dauer: 0.3, laut: 1.1, anstieg: 0.09 }]); druck(a, 3150, 3140, 0.45, 0.12, 'sine', 0.2); druck(a, 4720, 4700, 0.3, 0.06, 'sine', 0.2); }
    else if (art === 'brecheisen') { schichten(a, [{ art: 'bandpass', hz: 1100, hzEnde: 2100, q: 2, ab: 0, dauer: 0.12, laut: 0.7, anstieg: 0.02 }]); nach(120, (b) => blech2(b, 820, 1.2, 0.2, 1)); }
    else if (art === 'werfer') { knall(a, 0.22, 900, 1.2, 0.5); nach(150, (b) => { knall(b, 0.08, 900, 3); blech2(b, 620, 1, 0.12, 1); }); }
    else if (art !== 'faust') { const b = a; knall(b, 0.22, 900, 1.2, 0.5); }
    if (abstand === 0 && ctx && akzent.gezogen(ctx.currentTime, art, stufe)) kommandoSpielen(0.32);
  },
  nachladenAus() { for (const z of ladeUhren) clearTimeout(z); ladeUhren.length = 0; },
  /** 23.12.: Ort für den Nachhall – 'strasse' (Vorgabe: kurz und dicht zwischen Häusern), 'raum' (trocken, kurz), 'platz' (weit).
   *  Der laufende Hall klingt aus, neue Klänge gehen in den neuen Ort. Die Antwort je Ort wird einmal erzeugt. */
  raum(art: Raum) {
    if (!ctx || !hallEin || art === raumJetzt || !(art === 'strasse' || art === 'raum' || art === 'platz')) return;
    const neu = hallKnoten(art);
    hallEin.connect(neu); hallEin.disconnect(hallKnoten(raumJetzt)); raumJetzt = art;
    // 23.12. abends: drinnen dröhnt der Schuss und verliert Höhen; der lange Nachhall über die Dächer bleibt fast ganz draußen
    if (weg) { const drin = art === 'raum', t = ctx.currentTime; weg.droehn.gain.setTargetAtTime(drin ? RAUM_DROEHN : 0, t, 0.05); weg.hoehen.gain.setTargetAtTime(drin ? RAUM_HOEHEN : 0, t, 0.05); weg.weit.gain.setTargetAtTime(drin ? WEIT_IM_RAUM : 1, t, 0.05); }
  },
};
