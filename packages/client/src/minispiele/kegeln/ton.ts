/**
 * Kegelklänge, gerechnet statt geladen: Rollen, Kegelklackern, das Quietschen
 * der Pinguine und Jubel. Es gibt dafür keine Dateien im Klangsatz
 * (docs/KLANG.md), und ein selbst ausgedachtes Wandelskript wäre der stille
 * Konventionsbruch, vor dem CLAUDE.md warnt. WebAudio-Synthese braucht keins.
 *
 * Lautstärke folgt dem Sound-Regler der Plattform (`holeEinstellungen().sounds`);
 * bei 0 entsteht gar kein AudioContext.
 */
import { holeEinstellungen } from '../../klang';

let ktx: AudioContext | null = null;
let rauschen: AudioBuffer | null = null;

function kontext(): AudioContext | null {
  const laut = holeEinstellungen().sounds;
  if (!laut) return null;
  if (!ktx) {
    const Bau = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Bau) return null;
    try { ktx = new Bau({ latencyHint: 'interactive' }); } catch { return null; }
    const n = ktx.sampleRate;
    rauschen = ktx.createBuffer(1, n, n);
    const d = rauschen.getChannelData(0);
    let braun = 0;
    for (let i = 0; i < n; i++) { braun = (braun + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = braun * 3.5; }
  }
  if (ktx.state === 'suspended') void ktx.resume();
  return ktx;
}
const pegel = () => holeEinstellungen().sounds / 100;

let roll: { quelle: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;

/** Rollgeräusch: Stärke 0 bis 1 (Tempo der Kugel); 0 lässt es ausklingen. */
export function rollen(staerke: number): void {
  const k = kontext();
  if (!k || !rauschen) return;
  if (!roll && staerke > 0.01) {
    const quelle = k.createBufferSource();
    quelle.buffer = rauschen; quelle.loop = true;
    const filter = k.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 220;
    const gain = k.createGain(); gain.gain.value = 0;
    quelle.connect(filter).connect(gain).connect(k.destination);
    quelle.start();
    roll = { quelle, gain, filter };
  }
  if (!roll) return;
  const t = k.currentTime;
  roll.gain.gain.setTargetAtTime(staerke * 0.55 * pegel(), t, 0.08);
  roll.filter.frequency.setTargetAtTime(160 + staerke * 160, t, 0.1);
  if (staerke <= 0.01) {
    const r = roll; roll = null;
    r.gain.gain.setTargetAtTime(0, t, 0.12);
    r.quelle.stop(t + 0.8);
  }
}

/** Ein Kegel wird getroffen: Holzklacken mit kurzem Nachklang. */
export function klack(staerke = 1, verzoegerung = 0): void {
  const k = kontext();
  if (!k || !rauschen) return;
  const t = k.currentTime + verzoegerung;
  const q = k.createBufferSource(); q.buffer = rauschen;
  const hp = k.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 900 + Math.random() * 900; hp.Q.value = 3;
  const g = k.createGain();
  const v = Math.min(1, staerke) * 0.9 * pegel();
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  q.connect(hp).connect(g).connect(k.destination);
  q.start(t, Math.random() * 0.5, 0.2);
  // hölzerner Grundton
  const o = k.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(420 + Math.random() * 160, t);
  const og = k.createGain(); og.gain.setValueAtTime(v * 0.5, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  o.connect(og).connect(k.destination); o.start(t); o.stop(t + 0.14);
}

/** Pinguin-Quietschen (getroffener Kegel, hoch und kurz). */
export function quietsch(hoehe = 1, verzoegerung = 0): void {
  const k = kontext();
  if (!k) return;
  const t = k.currentTime + verzoegerung;
  const o = k.createOscillator(); o.type = 'sine';
  const f = 880 * hoehe;
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.07); o.frequency.exponentialRampToValueAtTime(f * 1.2, t + 0.16);
  const vib = k.createOscillator(); vib.frequency.value = 32; const vg = k.createGain(); vg.gain.value = f * 0.06;
  vib.connect(vg).connect(o.frequency);
  const g = k.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22 * pegel(), t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  o.connect(g).connect(k.destination);
  o.start(t); vib.start(t); o.stop(t + 0.22); vib.stop(t + 0.22);
}

/** Publikum: Jubel (Strike, Spare) oder ein enttäuschtes Raunen. */
export function publikum(art: 'jubel' | 'raunen'): void {
  const k = kontext();
  if (!k || !rauschen) return;
  const t = k.currentTime;
  const q = k.createBufferSource(); q.buffer = rauschen; q.loop = true;
  const bp = k.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
  bp.frequency.setValueAtTime(art === 'jubel' ? 900 : 380, t);
  if (art === 'raunen') bp.frequency.linearRampToValueAtTime(240, t + 1.1);
  const g = k.createGain();
  const v = (art === 'jubel' ? 0.5 : 0.32) * pegel();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.25); g.gain.setTargetAtTime(0.0001, t + (art === 'jubel' ? 1.1 : 0.7), 0.3);
  q.connect(bp).connect(g).connect(k.destination);
  q.start(t); q.stop(t + 2.6);
  if (art === 'jubel') for (let i = 0; i < 6; i++) quietsch(0.9 + Math.random() * 0.6, 0.1 + Math.random() * 0.9);
}

export function tonAus(): void {
  rollen(0);
}

// ---------------------------------------------------------------------------
// Halle und Fanfare (fertiges Spiel, 02.12.2026)
// ---------------------------------------------------------------------------

let halle: { quelle: AudioBufferSourceNode; gain: GainNode } | null = null;
let halleGewuenscht = false;
let halleTakt: ReturnType<typeof setTimeout> | null = null;
let halleNaechsterKlack = 0;

/**
 * Leise Hallen-Atmosphäre: Gemurmel und ab und zu fallen auf einer Nachbarbahn
 * Kegel. Ein Takt alle 0,5 s hält den Pegel am Sound-Regler, startet das Gemurmel
 * nach, sobald Ton erlaubt ist (erste Geste, Regler hoch), und plant die Nachbarbahn.
 */
export function atmosphaere(an: boolean): void {
  halleGewuenscht = an;
  if (!an) {
    if (halleTakt) { clearTimeout(halleTakt); halleTakt = null; }
    if (!halle) return;
    const h = halle; halle = null;
    // Sofort leise und weg, nicht erst nach Audiozeit (die bei angehaltenem Kontext stehen bleibt).
    try { h.gain.gain.cancelScheduledValues(0); h.gain.gain.value = 0; h.quelle.stop(); h.gain.disconnect(); } catch { /* schon aus */ }
    return;
  }
  if (!halleTakt) takt();
}

function takt(): void {
  halleTakt = null;
  if (!halleGewuenscht) return;
  const laut = holeEinstellungen().sounds > 0;
  const k = laut ? kontext() : null;
  if (k && rauschen && k.state === 'running') {
    if (!halle) {
      const quelle = k.createBufferSource(); quelle.buffer = rauschen; quelle.loop = true;
      const bp = k.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6;
      const gain = k.createGain(); gain.gain.value = 0;
      quelle.connect(bp).connect(gain).connect(k.destination);
      quelle.start();
      halle = { quelle, gain };
      halleNaechsterKlack = performance.now() + 4000 + Math.random() * 4000;
    }
    halle.gain.gain.setTargetAtTime(0.06 * pegel(), k.currentTime, 0.6);
    if (performance.now() > halleNaechsterKlack) {
      // Ein entferntes Abräumen auf einer Nachbarbahn: viele leise Klacks kurz hintereinander.
      for (let i = 0; i < 6; i++) klack(0.18 + Math.random() * 0.12, i * 0.025 + Math.random() * 0.06);
      halleNaechsterKlack = performance.now() + 7000 + Math.random() * 9000;
    }
  } else if (halle && ktx) {
    halle.gain.gain.setTargetAtTime(0, ktx.currentTime, 0.1);
  }
  halleTakt = setTimeout(takt, 500);
}

/** Kurze Fanfare: Strike steigt über vier Töne, Spare über zwei. */
export function fanfare(art: 'strike' | 'spare'): void {
  const k = kontext();
  if (!k) return;
  const toene = art === 'strike' ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
  toene.forEach((f, i) => {
    const t = k.currentTime + 0.05 + i * 0.09;
    for (const [typ, faktor, laut] of [['triangle', 1, 0.16], ['sine', 2, 0.05]] as const) {
      const o = k.createOscillator(); o.type = typ; o.frequency.value = f * faktor;
      const g = k.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(laut * pegel(), t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (i === toene.length - 1 ? 0.7 : 0.25));
      o.connect(g).connect(k.destination); o.start(t); o.stop(t + 0.75);
    }
  });
}
