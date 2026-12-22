// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/klang.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Geräusche ohne Dateien: Rauschen und Töne mit Hüllkurven (WebAudio). Startet erst nach der ersten Eingabe.
let ctx: AudioContext | null = null;
let rauschen: AudioBuffer | null = null;
let haupt: GainNode | null = null;
let lautFaktor = 1;
/** Lautstärke aus dem Esc-Menü, 0 … 1 */
export function klangLautstaerke(v: number) { lautFaktor = Math.max(0, Math.min(1, v)); if (haupt) haupt.gain.value = 0.55 * lautFaktor; }

export function klangStarten() {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return; }
  ctx = new AudioContext();
  haupt = ctx.createGain(); haupt.gain.value = 0.55 * lautFaktor; haupt.connect(ctx.destination);
  rauschen = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = rauschen.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
for (const e of ['pointerdown', 'keydown', 'touchstart']) addEventListener(e, klangStarten, { once: false, passive: true });
// 13.12.: Kontext und Rauschpuffer schon beim Laden anlegen (startet „suspended“, die erste Eingabe setzt nur fort) – das Anlegen
// kostete sonst beim ersten Klick im Spiel ~55 ms (Ruckler direkt nach dem Ladebildschirm, wenn man die Maus fängt)
try { klangStarten(); } catch { ctx = null; }

/** Zugang für eigene Klangdateien (tiere/, autobild/): null, solange der Browser noch keinen Ton erlaubt */
export const tonwerk = () => (ctx && haupt ? { ctx, haupt, rauschen: rauschen! } : null);
/** lauter in der Nähe; pan -1 links … 1 rechts */
const ladeUhren: ReturnType<typeof setTimeout>[] = [];
export function ausgang(laut: number, pan = 0): AudioNode | null {
  if (!ctx || !haupt || laut < 0.01) return null;
  const g = ctx.createGain(); g.gain.value = laut;
  const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
  g.connect(p).connect(haupt);
  return g;
}

export function knall(ziel: AudioNode, dauer: number, freq: number, q = 0.8, start = 1) {
  const c = ctx!, t = c.currentTime;
  const s = c.createBufferSource(); s.buffer = rauschen;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * 0.15, t + dauer); f.Q.value = q;
  const g = c.createGain(); g.gain.setValueAtTime(start, t); g.gain.exponentialRampToValueAtTime(0.001, t + dauer);
  s.connect(f).connect(g).connect(ziel);
  s.start(t, Math.random() * 0.5); s.stop(t + dauer + 0.05);
}
export function ton(ziel: AudioNode, dauer: number, von: number, bis: number, art: OscillatorType = 'sine', laut = 1) {
  const c = ctx!, t = c.currentTime;
  const o = c.createOscillator(); o.type = art; o.frequency.setValueAtTime(von, t); o.frequency.exponentialRampToValueAtTime(bis, t + dauer);
  const g = c.createGain(); g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.001, t + dauer);
  o.connect(g).connect(ziel); o.start(t); o.stop(t + dauer + 0.05);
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
    motor = { o1, o2, f, g };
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

export const klang = {
  schuss(art: string, abstand: number, pan: number) {
    const a = ausgang(nachAbstand(abstand, art === 'gewehr' || art === 'sturm' ? 400 : 250), pan); if (!a) return;
    if (art === 'schrot') { knall(a, 0.45, 2600, 0.7, 1.4); ton(a, 0.25, 90, 40, 'sine', 0.9); }
    else if (art === 'gewehr') { knall(a, 0.6, 4200, 0.6, 1.3); ton(a, 0.3, 120, 35, 'sine', 0.8); }
    // 19.12.: Dauerfeuer – kurz und trocken, damit sich die Schüsse nicht verschmieren; Sturmgewehr tiefer und lauter
    else if (art === 'revolver') { knall(a, 0.42, 3000, 0.75, 1.1); ton(a, 0.2, 110, 45, 'sine', 0.7); }
    else if (art === 'mp') { knall(a, 0.18, 3800, 1.1, 0.55); ton(a, 0.08, 180, 70, 'sine', 0.35); }
    else if (art === 'sturm') { knall(a, 0.32, 3600, 0.9, 0.75); ton(a, 0.14, 130, 50, 'sine', 0.5); }
    else { knall(a, 0.22, 3400, 0.9, 1); ton(a, 0.12, 160, 60, 'sine', 0.6); }
  },
  schlag(abstand: number, pan: number) { const a = ausgang(nachAbstand(abstand, 25) * 0.7, pan); if (a) knall(a, 0.09, 900, 2); },
  /** Hülse klingelt auf dem Pflaster: zwei hohe, unharmonische Teiltöne, kurz; leiser beim zweiten (schwächeren) Aufschlag */
  huelse(abstand: number, pan: number, staerke: number) {
    const a = ausgang(nachAbstand(abstand, 14) * Math.min(1, staerke / 4) * 0.22, pan); if (!a) return;
    const f = 3800 + Math.random() * 900;
    ton(a, 0.09, f, f * 0.98, 'sine', 0.7); ton(a, 0.06, f * 1.47, f * 1.45, 'sine', 0.4); knall(a, 0.02, 6000, 1, 0.5);
  },
  /** Kopftreffer: heller, kurzer Doppelklang über dem Treffer */
  kopf(pan: number) { const a = ausgang(0.5, pan); if (a) { ton(a, 0.07, 1500, 1300, 'triangle', 0.35); ton(a, 0.12, 2100, 1900, 'sine', 0.25); } },
  treffer(zombie: boolean, abstand: number, pan: number) { const a = ausgang(nachAbstand(abstand, 30) * 0.6, pan); if (a) { knall(a, 0.08, zombie ? 500 : 800, 4); ton(a, 0.06, 220, 90, 'triangle', 0.3); } },
  biss() { const a = ausgang(0.8); if (a) { knall(a, 0.18, 700, 6); ton(a, 0.35, 140, 70, 'sawtooth', 0.15); } },
  /** Schreier entdeckt jemanden (13.12.): hoher, rauer Schrei, der abfällt – weit zu hören */
  schrei(abstand: number, pan: number, hoch = 1) {
    const a = ausgang(nachAbstand(abstand, 60) * 0.7 / hoch, pan); if (!a) return;
    const c = ctx!, t = c.currentTime, f = (520 + Math.random() * 120) * hoch; // 20.12.: hoch > 1 = Läufer-Kreischer (Rudel)
    for (const [typ, m, v] of [['sawtooth', 1, 0.5], ['square', 1.51, 0.18]] as const) {
      const o = c.createOscillator(); o.type = typ; o.frequency.setValueAtTime(f * m * 0.8, t); o.frequency.linearRampToValueAtTime(f * m, t + 0.15); o.frequency.exponentialRampToValueAtTime(f * m * 0.55, t + 1.3);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 1.2;
      const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(v, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
      o.connect(bp).connect(g).connect(a); o.start(t); o.stop(t + 1.5);
    }
    knall(a, 0.5, 2200, 0.8, 0.4);
  },
  /** 20.12.: Pulk im Anmarsch – fernes Stöhnen vieler (6 Stimmen über 1,6 s, alle aus derselben Richtung; stoehnen hört nur bis 28 m, daher 14–22 m) */
  pulk(pan: number) { for (let k = 0; k < 6; k++) setTimeout(() => this.stoehnen(14 + Math.random() * 8, pan * (0.8 + Math.random() * 0.2)), k * 260 + Math.random() * 120); },
  /** 20.12.: Knurren eines lauernden Zombies im Haus – tiefer, kürzer, gedämpft (Vorwarnung, nicht Alarm) */
  knurren(abstand: number, pan: number) {
    const a = ausgang(nachAbstand(abstand, 10) * 0.35, pan); if (!a) return;
    const c = ctx!, t = c.currentTime, f = 48 + Math.random() * 14;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.15, t + 0.35); o.frequency.linearRampToValueAtTime(f * 0.85, t + 0.8);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 22; lg.gain.value = 0.35; lfo.connect(lg);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
    const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    lg.connect(g.gain); o.connect(lp).connect(g).connect(a); o.start(t); lfo.start(t); o.stop(t + 1); lfo.stop(t + 1);
  },
  stoehnen(abstand: number, pan: number) {
    const a = ausgang(nachAbstand(abstand, 28) * 0.45, pan); if (!a) return;
    const f = 70 + Math.random() * 50;
    const c = ctx!, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 0.7, t + 1.1);
    const lp = c.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 420 + Math.random() * 200; lp.Q.value = 3;
    const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.25); g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    o.connect(lp).connect(g).connect(a); o.start(t); o.stop(t + 1.3);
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
      o.connect(am); o.start(t0); o.stop(t2 + 0.1);
    }
    am.connect(tp).connect(g).connect(a); flattern.start(t0); flattern.stop(t2 + 0.1);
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
    knall(a, 0.06, 2200, 3); ton(a, 0.14, 880, 880, 'square', 0.18);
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
    const a = ausgang(nachAbstand(abstand, 45) * 0.85, pan); if (!a) return;
    ton(a, 0.85, 120, 62, 'sawtooth', 0.32); ton(a, 0.8, 127, 66, 'sawtooth', 0.26); ton(a, 0.6, 240, 150, 'square', 0.06);
    knall(a, 0.75, 900, 2, 0.55);
  },
  /** 19.12. Abend: Riese stampft – tiefer Erdstoß (fallender Sinus 70→30 Hz), dumpfer Knall und Geröll-Rauschen, bis 70 m */
  stampf(abstand = 0, pan = 0) {
    const a = ausgang(nachAbstand(abstand, 70) * 0.95, pan); if (!a) return;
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
  klick() { const a = ausgang(0.4); if (a) knall(a, 0.03, 5000, 8); },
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
  /** 20.12.: Raketenwerfer – dumpfer Abschuss, dann zischender Ausstoß */
  rakete(abstand = 0, pan = 0) {
    const a = ausgang(nachAbstand(abstand, 300), pan); if (!a) return;
    knall(a, 0.5, 1500, 0.5, 1.1); ton(a, 0.35, 85, 40, 'sine', 0.9);
    const c = ctx!, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = rauschen; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(900, t + 0.9); f.Q.value = 0.9;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.45, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    s.connect(f).connect(g).connect(a); s.start(t); s.stop(t + 1.05);
  },
  bumm(abstand = 0, pan = 0) {
    const a = ausgang(nachAbstand(abstand, 260) * 0.9, pan); if (!a) return;
    const c = ctx!, t = c.currentTime;
    ton(a, 0.9, 70, 28, 'sine', 1.2); ton(a, 0.35, 140, 40, 'triangle', 0.5);
    knall(a, 0.25, 6000, 1, 0.9);
    const s = c.createBufferSource(); s.buffer = rauschen; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(90, t + 2.6); f.Q.value = 0.7;
    const g = c.createGain(); g.gain.setValueAtTime(1.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.8);
    s.connect(f).connect(g).connect(a); s.start(t); s.stop(t + 2.9);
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
      s.connect(f).connect(g).connect(b); s.start(t); s.stop(t + 1.25);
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
  magazin(abstand = 0, pan = 0, staerke = 2) { const a = ausgang(nachAbstand(abstand, 18) * Math.min(0.4, 0.1 + staerke * 0.08), pan); if (a) { knall(a, 0.05, 1800, 4); ton(a, 0.05, 620, 540, 'triangle', 0.25); } },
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
    const klick = (l = 0.35, hz = 3200) => { const a = ausgang(l); if (a) { knall(a, 0.035, hz, 7); ton(a, 0.03, hz * 0.7, hz * 0.6, 'triangle', 0.15); } };
    const tock = (l = 0.4, hz = 900) => { const a = ausgang(l); if (a) { knall(a, 0.07, hz, 3); ton(a, 0.06, 180, 120, 'sine', 0.35); } };
    const ratsch = (l = 0.35, lang = 0.12, hz = 2400) => { const a = ausgang(l); if (a) { knall(a, lang, hz, 1.5, 0.6); ton(a, 0.03, 2600, 2200, 'triangle', 0.12); } };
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
   *  Schrot Pumpe ratsch-ratsch, Gewehr Kammerverschluss, MP/Sturm Spannhebel; Nahkampf ein Luftzug */
  ziehen(art: string, abstand = 0, pan = 0) {
    const laut = nachAbstand(abstand, 15);
    const a = ausgang(0.32 * laut, pan); if (!a) return;
    knall(a, 0.06, 1600, 3, 0.4); // Stoff/Holster
    const nach = (ms: number, f: (b: AudioNode) => void) => setTimeout(() => { const b = ausgang(0.36 * laut, pan); if (b) f(b); }, ms);
    if (art === 'pistole') { nach(90, (b) => { knall(b, 0.03, 5200, 9); ton(b, 0.04, 900, 700, 'square', 0.08); }); nach(170, (b) => knall(b, 0.025, 6000, 10)); }
    else if (art === 'revolver') { nach(110, (b) => { knall(b, 0.02, 6400, 12); ton(b, 0.05, 2400, 2300, 'triangle', 0.12); }); }
    else if (art === 'schrot') { nach(80, (b) => { knall(b, 0.07, 2200, 4); ton(b, 0.06, 300, 180, 'sawtooth', 0.12); }); nach(220, (b) => { knall(b, 0.06, 2600, 5); ton(b, 0.05, 420, 260, 'sawtooth', 0.12); }); }
    else if (art === 'gewehr') { nach(100, (b) => { knall(b, 0.05, 3400, 6); ton(b, 0.07, 700, 500, 'square', 0.06); }); nach(240, (b) => knall(b, 0.04, 4800, 8)); }
    else if (art === 'mp' || art === 'sturm') { nach(100, (b) => { knall(b, 0.05, art === 'sturm' ? 3000 : 3800, 6); ton(b, 0.06, 600, 400, 'square', 0.07); }); nach(200, (b) => { knall(b, 0.04, 4400, 8); ton(b, 0.03, 1200, 1100, 'triangle', 0.08); }); }
    else if (art !== 'faust') { const b = a; knall(b, 0.22, 900, 1.2, 0.5); }
  },
  nachladenAus() { for (const z of ladeUhren) clearTimeout(z); ladeUhren.length = 0; },
};
