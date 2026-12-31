/**
 * Der Tonweg des Kartrennens: ein AudioContext für alles, drei Regler-Wege
 * (Töne, Musik, Umgebung) und zwei kleine Bausteine, aus denen alle
 * Einzelklänge gemacht sind (`ton`, `rausch`).
 *
 * Seit dem 08.12.2026 heilt er sich selbst. Vorher entstand der Kontext nur
 * in `klangWecken()` aus dem Los-/Bereit-Tippen, und wurde nie wieder
 * angestoßen. Robin: „man hat nicht immer die Motorsounds“. Die Wege, auf
 * denen er stumm blieb:
 *
 * - **Online nach Neuladen oder Wiederverbinden:** Der Server weiß, dass man
 *   schon bereit war, also gibt es keinen Bereit-Knopf mehr — und ohne ihn
 *   keinen Kontext. Das ganze Rennen (und der Rest des Cups) blieb stumm.
 * - **BroRemote am Fernseher:** Dort wurde der Kontext in einem Effekt
 *   geweckt, nicht in einer Geste. Safari und viele Fernseh-Browser lassen
 *   ihn dann angehalten.
 * - **iOS nach Sperre, Anruf oder App-Wechsel:** Der Kontext steht danach auf
 *   `suspended`/`interrupted`, und ein `resume()` ohne Geste wird oft
 *   abgelehnt. Bis zum Ende der Sitzung kam kein Ton mehr.
 *
 * Darum jetzt: Jedes Bild prüft `wachHalten()`, ob der Kontext läuft, und
 * versucht es sonst sekündlich neu; jedes Tippen während des Rennens weckt
 * ihn (`gestenWecker`), und ein geschlossener Kontext wird neu gebaut.
 */

import { holeEinstellungen } from '../../klang';

export interface Tonweg {
  ktx: AudioContext | null;
  rauschen: AudioBuffer | null;
  /** Einzelklänge und Motor (Sound-Regler). */
  sfx: GainNode | null;
  /** Musik (Musik-Regler). */
  musik: GainNode | null;
  /** Hintergrund der Welt: Wind, Wellen, Grillen (Sound-Regler, leiser). */
  umgebung: GainNode | null;
  /** Zählt hoch, wenn der Kontext neu gebaut wurde — wer Knoten hält, baut sie dann neu. */
  generation: number;
}

export const weg: Tonweg = { ktx: null, rauschen: null, sfx: null, musik: null, umgebung: null, generation: 0 };

/** Wie in `klang.ts`: Regler quadratisch, damit die untere Hälfte nutzbar bleibt. */
const pegel = (regler: number): number => (regler / 100) ** 2;

/** Die Musik leiser als die Töne: Schub und Treffer müssen über den Tanz hinweg zu hören sein. */
export const MUSIK_ANTEIL = 0.3;
/** Die Umgebung ist Kulisse: unter dem Motor, nie darüber. */
export const UMGEBUNG_ANTEIL = 0.35;

function rauschenBauen(k: BaseAudioContext): AudioBuffer {
  const n = k.sampleRate;
  const b = k.createBuffer(1, n * 2, n);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  return b;
}

function regelnAnpassen(): void {
  const e = holeEinstellungen();
  if (weg.sfx) weg.sfx.gain.value = pegel(e.sounds);
  if (weg.musik) weg.musik.gain.value = pegel(e.musik) * MUSIK_ANTEIL;
  if (weg.umgebung) weg.umgebung.gain.value = pegel(e.sounds) * UMGEBUNG_ANTEIL;
}

/** Steht der Kontext so, dass ein `resume()` ihn wieder zum Klingen bringt? */
const angehalten = (k: AudioContext): boolean => (k.state as string) === 'suspended' || (k.state as string) === 'interrupted';

/**
 * Den Kontext holen, bei Bedarf bauen und wecken. Steht beides auf 0, entsteht
 * gar keiner. Ohne Geste aufgerufen, entsteht er angehalten; die nächste Geste
 * (`gestenWecker`) oder `wachHalten` stößt ihn dann an.
 */
export function kontext(): AudioContext | null {
  const e = holeEinstellungen();
  if (!e.sounds && !e.musik) return null;
  if (weg.ktx && weg.ktx.state === 'closed') weg.ktx = null;
  if (!weg.ktx) {
    const Bau = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Bau) return null;
    let k: AudioContext;
    try {
      k = new Bau({ latencyHint: 'interactive' });
    } catch {
      return null;
    }
    weg.ktx = k;
    weg.rauschen = rauschenBauen(k);
    weg.sfx = k.createGain();
    weg.sfx.connect(k.destination);
    weg.musik = k.createGain();
    weg.musik.connect(k.destination);
    weg.umgebung = k.createGain();
    weg.umgebung.connect(k.destination);
    weg.generation += 1;
  }
  // Regler können sich während des Rennens ändern (Einstellungsblatt).
  regelnAnpassen();
  if (angehalten(weg.ktx)) void weg.ktx.resume().catch(() => undefined);
  return weg.ktx;
}

let letzterVersuch = -Infinity;

/**
 * Jedes Bild aufrufen: Regler nachziehen und einen stehengebliebenen Kontext
 * höchstens einmal je Sekunde wieder anstoßen. Fehlt er ganz (kein Tippen vor
 * dem Rennen), wird er hier gebaut — angehalten, bis die erste Geste kommt.
 */
export function wachHalten(jetztMs: number): AudioContext | null {
  if (typeof document !== 'undefined' && document.hidden) return weg.ktx;
  if (!weg.ktx || weg.ktx.state === 'closed') {
    if (jetztMs - letzterVersuch < 1000) return null;
    letzterVersuch = jetztMs;
    return kontext();
  }
  regelnAnpassen();
  if (angehalten(weg.ktx) && jetztMs - letzterVersuch >= 1000) {
    letzterVersuch = jetztMs;
    void weg.ktx.resume().catch(() => undefined);
  }
  return weg.ktx;
}

/** Nur für Tests: alles vergessen. */
export function wegZuruecksetzen(): void {
  weg.ktx = null;
  weg.rauschen = null;
  weg.sfx = null;
  weg.musik = null;
  weg.umgebung = null;
  letzterVersuch = -Infinity;
}

/**
 * Solange ein Rennen läuft, weckt jedes Tippen, Klicken und jede Taste den
 * Kontext. Man lenkt ohnehin dauernd — der Ton ist also spätestens beim
 * nächsten Daumen zurück. Gibt die Abmeldung zurück.
 */
export function gestenWecker(): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const wecken = (): void => {
    const k = weg.ktx;
    if (!k || k.state !== 'running') kontext();
  };
  const arten = ['pointerdown', 'touchend', 'keydown', 'click'] as const;
  for (const a of arten) window.addEventListener(a, wecken, { capture: true, passive: true });
  return () => {
    for (const a of arten) window.removeEventListener(a, wecken, { capture: true });
  };
}

/**
 * Offline aufnehmen (Hörprobe): leiht sich den Tonweg und gibt ihn danach
 * zurück. Alle Helfer rechnen mit `ktx.currentTime + verz`.
 */
export function mitLeihweg<T>(off: OfflineAudioContext, musikPegel: number, f: () => T): T {
  const alt = { ...weg };
  weg.ktx = off as unknown as AudioContext;
  weg.rauschen = rauschenBauen(off);
  weg.sfx = off.createGain();
  weg.sfx.gain.value = 1;
  weg.sfx.connect(off.destination);
  weg.musik = off.createGain();
  weg.musik.gain.value = musikPegel;
  weg.musik.connect(off.destination);
  weg.umgebung = off.createGain();
  weg.umgebung.gain.value = UMGEBUNG_ANTEIL;
  weg.umgebung.connect(off.destination);
  try {
    return f();
  } finally {
    Object.assign(weg, alt);
  }
}

// ---------------------------------------------------------------------------
// Bausteine
// ---------------------------------------------------------------------------

/** Ein Ton mit Hüllkurve; `bis` gleitet die Frequenz. */
export function ton(
  frequenz: number,
  dauer: number,
  laut: number,
  art: OscillatorType = 'sine',
  verz = 0,
  bis?: number,
  ziel: AudioNode | null = weg.sfx,
): void {
  const k = weg.ktx;
  if (!k || !ziel || laut <= 0) return;
  const t = k.currentTime + verz;
  const o = k.createOscillator();
  o.type = art;
  o.frequency.setValueAtTime(frequenz, t);
  if (bis) o.frequency.exponentialRampToValueAtTime(bis, t + dauer);
  const g = k.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(laut, t + Math.min(0.015, dauer / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  o.connect(g).connect(ziel);
  o.start(t);
  o.stop(t + dauer + 0.02);
}

/** Gefiltertes Rauschen; `bis` fährt den Filter. */
export function rausch(
  dauer: number,
  laut: number,
  filter: BiquadFilterType,
  frequenz: number,
  verz = 0,
  bis?: number,
  q = 1,
  ziel: AudioNode | null = weg.sfx,
): void {
  const k = weg.ktx;
  if (!k || !weg.rauschen || !ziel || laut <= 0) return;
  const t = k.currentTime + verz;
  const quelle = k.createBufferSource();
  quelle.buffer = weg.rauschen;
  const f = k.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(frequenz, t);
  if (bis) f.frequency.exponentialRampToValueAtTime(bis, t + dauer);
  f.Q.value = q;
  const g = k.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(laut, t + Math.min(0.02, dauer / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  quelle.connect(f).connect(g).connect(ziel);
  quelle.start(t, Math.random() * 1.5, dauer + 0.05);
}

/** Endlos laufendes Rauschen durch einen Filter in einen Lautstärkeknoten (für Dauerklänge). */
export function rauschBett(k: AudioContext, filter: BiquadFilterType, frequenz: number, q: number, ziel: AudioNode): { quelle: AudioBufferSourceNode; filter: BiquadFilterNode; laut: GainNode } | null {
  if (!weg.rauschen) return null;
  const quelle = k.createBufferSource();
  quelle.buffer = weg.rauschen;
  quelle.loop = true;
  const f = k.createBiquadFilter();
  f.type = filter;
  f.frequency.value = frequenz;
  f.Q.value = q;
  const laut = k.createGain();
  laut.gain.value = 0;
  quelle.connect(f).connect(laut).connect(ziel);
  // Versetzt starten, sonst rauschen zwei Betten im Gleichtakt (klingt wie eines, nur lauter).
  quelle.start(k.currentTime, Math.random() * 1.5);
  return { quelle, filter: f, laut };
}
