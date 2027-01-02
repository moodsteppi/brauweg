/**
 * Wie die Hand sich bewegt, ein Takt nach dem anderen. Der Kern führt sie damit, und das Gerät des Alien führt damit die eigene voraus: Rechneten beide
 * verschieden, läge die gezeichnete Hand bald woanders als die, die zuschlägt.
 *
 * Reine Rechnung, ohne Welt: Wohin sie will und ob sie es eilig hat, sagt der Aufrufer.
 */
import { BETT, PAPPE, amHohenVorbei, bremst, obersteFlaeche, unterBett } from './arena.js';
import { DECKEL } from './aquarium.js';
import { ueberWasser } from './beckenleben.js';
import { insHaus } from './grund.js';
import type { Flaeche, Punkt, Punkt3 } from './typen.js';
import { ALIEN, DT, PANNE, TAUCHEN, WAFFE } from './werte.js';

const abstand = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Ein Takt der Hand: Sie beschleunigt und bremst mit ALIEN.handKraft, wird nie schneller als `tempo` und kommt genau
 * auf dem Ziel zur Ruhe, statt darüber hinauszuschwingen.
 */
export function handSchritt(ort: Punkt, v: Punkt, ziel: Punkt, dt: number, tempo: number = ALIEN.handTempo, kraft: number = ALIEN.handKraft): { ort: Punkt; v: Punkt } {
  const dx = ziel.x - ort.x, dz = ziel.z - ort.z, d = Math.hypot(dx, dz);
  if (d < 2e-3 && Math.hypot(v.x, v.z) <= kraft * dt) return { ort: { x: ziel.x, z: ziel.z }, v: { x: 0, z: 0 } };
  // Größtes Tempo, bei dem dieser Takt samt Bremsweg noch bis zum Ziel reicht: v·dt + v²/2a = d.
  const soll = Math.min(tempo, kraft * (Math.sqrt(dt * dt + (2 * d) / kraft) - dt)), f = d > 0 ? soll / d : 0;
  const ax = dx * f - v.x, az = dz * f - v.z, a = Math.hypot(ax, az), g = a > kraft * dt ? (kraft * dt) / a : 1;
  const neu = { x: v.x + ax * g, z: v.z + az * g };
  return { ort: { x: ort.x + neu.x * dt, z: ort.z + neu.z * dt }, v: neu };
}

/** So weit vor ihr muss das Ziel liegen, damit sie mit diesem Tempo läuft: Davor bremst sie schon. Wer sie schiebt, statt ihr ein Ziel zu zeigen, hält es so weit voraus. */
export const vorlauf = (tempo: number): number => tempo * DT + (tempo * tempo) / (2 * ALIEN.handKraft);
/** Wo sie frühestens steht, wenn sie jetzt bremst. Ein Ziel näher daran überliefe sie und käme zurück. */
export function auslauf({ ort, v }: { ort: Punkt; v: Punkt }): Punkt {
  const tempo = Math.hypot(v.x, v.z), weg = tempo > 0 ? vorlauf(Math.max(0, tempo - ALIEN.handKraft * DT)) / tempo : 0;
  return { x: ort.x + v.x * weg, z: ort.z + v.z * weg };
}

export interface Handlauf { ort: Punkt3; v: Punkt; /** Steigt sie, so schnell. */ hoch: number }
/** Was sie vorhat. */
export interface Handziel {
  ziel: Punkt;
  /** Sie schießt auf einen Griff zu. */
  eilt: boolean;
  /** Eine Panne macht sie langsam. */
  langsam: boolean;
  /** So hoch ist, was sie trägt; `null` ohne Ding. Damit bleibt sie im Haus. */
  last: number | null;
  /** Sie trägt eine Waffe: Damit kommt sie überallhin, aber langsamer. */
  bewaffnet: boolean;
  /** So hoch steht, wen sie sucht oder meint. */
  sucht: number;
  /** Sie meint jemanden und nicht eine Stelle. */
  meint: boolean;
}

/** Feiner als die Pappe vom Schuhkarton, sonst übersähe die Hand sie. */
const SCHRITTWEITE = PAPPE.dicke / 2;
export const flaechenHoehe = (p: Punkt, fest: readonly Flaeche[], hand: number): number => obersteFlaeche(p.x, p.z, fest, hand)?.y ?? 0;
export const imHaus = (p: Punkt): Punkt => insHaus(p);

export function handTakt({ ort, v, hoch }: Handlauf, w: Handziel, fest: readonly Flaeche[], dt: number): Handlauf {
  const ziel = amHohenVorbei(w.last === null ? w.ziel : imHaus(w.ziel));
  // Sucht sie jemanden oben auf dem Deckel vom Aquarium, bleibt sie darüber und trocken.
  // Zwischen den Stapeln unter dem Bett stochert sie nur, wenn sie dort etwas will. Wer in den Garten zeigt, dessen Hand zieht darüber hinweg.
  const gebremst = bremst(ort, unterBett(ziel) ? w.sucht : BETT.oben), nass = ueberWasser(ort) && w.sucht < DECKEL.hoehe - 0.05, zaeh = nass ? TAUCHEN.hand : 1;
  const tempo = ALIEN.handTempo * (w.eilt ? ALIEN.sprint : 1) * (w.langsam ? PANNE.langsam : 1) * (w.bewaffnet ? WAFFE.tempo : 1) * (gebremst ? ALIEN.geistern : 1) * zaeh;
  // In der Wand bremst sie sofort: Mit ihrer gewöhnlichen Kraft wäre sie halb hindurch, bevor man etwas davon merkt.
  const s = handSchritt(ort, v, ziel, dt, tempo, ALIEN.handKraft * (w.eilt || gebremst ? 2 * ALIEN.sprint : 1));
  // Sie steigt vor der Kante, nicht erst darüber.
  const weg = abstand(ziel, s.ort), weit = Math.min(weg, tempo * ALIEN.voraus);
  let hoehe = flaechenHoehe(s.ort, fest, w.sucht);
  for (let d = SCHRITTWEITE; d < weit + SCHRITTWEITE; d += SCHRITTWEITE) {
    const t = Math.min(d, weit) / (weg || 1);
    hoehe = Math.max(hoehe, flaechenHoehe({ x: s.ort.x + (ziel.x - s.ort.x) * t, z: s.ort.z + (ziel.z - s.ort.z) * t }, fest, w.sucht));
  }
  // Im Aquarium trägt sie das Wasser: Riff und Scheibe hebt nichts an, sie ist auf der Höhe dessen, den sie sucht.
  if (nass) hoehe = w.sucht;
  // Wer an einem Tischbein hängt, ist höher als der Boden darunter.
  if (weg < ALIEN.umschau && w.meint) hoehe = Math.max(hoehe, w.sucht);
  // Was sie hält, hängt unter ihr und soll über die anderen Möbel hinweg.
  const h = handSchritt({ x: ort.y, z: 0 }, { x: hoch, z: 0 }, { x: hoehe + ALIEN.schweben + (w.last ?? 0), z: 0 }, dt, ALIEN.handTempo * zaeh);
  // Ist sie noch zu tief, wartet sie an der Kante, bis sie darüber hinwegkommt.
  const frei = nass || h.ort.x >= flaechenHoehe(s.ort, fest, w.sucht) + ALIEN.luft;
  return { ort: { x: frei ? s.ort.x : ort.x, y: h.ort.x, z: frei ? s.ort.z : ort.z }, v: frei ? s.v : { x: 0, z: 0 }, hoch: h.v.x };
}
