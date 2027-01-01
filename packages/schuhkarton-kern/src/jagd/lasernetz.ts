/**
 * Das Lasernetz der Weltraumspinne im Spinnentunnel: fünf Ebenen quer über den Gang, davor, dazwischen und dahinter je ein Platz. Zu Fuß kommt man nur mit dem Knopf
 * hindurch: Die Fäden schwingen, die Lücke geht im Takt auf und zu, und wer drückt, wenn sie am weitesten offen ist, springt darüber, rutscht darunter durch oder dreht sich daran vorbei.
 *
 * Anders als auf den Blättern der Liane (blattsprung.ts) kommt der Augenblick immer wieder: Wer wartet, verpasst nichts. Der Takt zählt für jeden von da an, wo er vor der Ebene
 * steht; so stören sich mehrere darin nicht, und es braucht keine Uhr. Für die Kreatur, wer auf ihr sitzt, und den Flitzer gilt das Netz nicht.
 *
 * Hier geht es nur vorwärts und zurück, die Füße bleiben am Boden: Wie man an welcher Lücke vorbeikommt, ist allein Sache des Bildes (netzbild.ts im Client).
 * Reine Rechnung wie alles in bewegung.ts, von dort gerufen; Server und Gerät rechnen dasselbe. Zahlen: NETZ in werte.ts.
 */
import type { Vorfall } from './bewegung.js';
import { VERBINDUNG } from './grund.js';
import type { Lauffigur, Netzgang, Netzwas, Punkt } from './typen.js';
import { MENSCH, NETZ } from './werte.js';

const EPS = 1e-6;
const rund = (v: number): number => Math.round(v * 1e4) / 1e4;

/** In der Mitte des Gangs entlang stehen alle Plätze. */
export const NETZMITTE = (VERBINDUNG.z0 + VERBINDUNG.z1) / 2;
/** So viele Plätze sind es: einer mehr als Ebenen. */
export const PLAETZE = NETZ.ebenen + 1;
/** Hier steht man auf Platz `nr`, 0 ist der auf der Seite des Bads. */
export const platzX = (nr: number): number => rund(NETZ.erster + nr * NETZ.abstand);
/** Hier hängt Ebene `nr`: zwischen Platz `nr` und dem nächsten. */
export const ebeneX = (nr: number): number => rund(NETZ.erster + (nr + 0.5) * NETZ.abstand);
const VON = platzX(0), BIS = platzX(NETZ.ebenen);
/** Diese Ebene liegt vor ihm, wenn er von Platz `platz` in Richtung `hin` will; am Ende keine mehr. */
export const ebeneVor = ({ platz, hin }: Pick<Netzgang, 'platz' | 'hin'>): number | null => { const nr = hin > 0 ? platz : platz - 1; return nr < 0 || nr >= NETZ.ebenen ? null : nr; };

/** Zwischen dem ersten und dem letzten Platz. Wer genau auf einem der beiden steht, ist noch draußen: So kommt man hinaus. `rand`: So weit davor zählt es schon dazu. */
export const imNetz = (p: Punkt, rand = 0): boolean => p.x > VON + EPS - rand && p.x < BIS - EPS + rand && p.z > VERBINDUNG.z0 && p.z < VERBINDUNG.z1;

// ---------------------------------------------------------------- Der Takt

/** Mit jedem Treffer hintereinander geht alles ein wenig schneller. */
export const netztempo = (folge: number): number => 1 + NETZ.flotter * Math.min(folge, NETZ.folge);
/** So viele Sekunden, nachdem man sich hingestellt hat, ist die Lücke zum ersten Mal am weitesten, und danach alle `takt`. */
export const netztakt = (folge: number): { erst: number; takt: number } => ({ erst: NETZ.erst / netztempo(folge), takt: NETZ.takt / netztempo(folge) });
/** So weit ist es bis zu dem Augenblick, der am nächsten liegt: unter null kommt er noch, darüber ist er vorbei. */
export function netzabstand(seit: number, folge: number): number {
  const { erst, takt } = netztakt(folge), t = seit - erst;
  return t - takt * Math.max(0, Math.round(t / takt));
}
/** So weit steht die Lücke gerade offen, 0 bis 1. Im ganzen Fenster ist sie weit, dazwischen zieht sie sich zusammen. */
export const netzoffen = (seit: number, folge: number): number => (1 + Math.cos((2 * Math.PI * netzabstand(seit, folge)) / netztakt(folge).takt)) / 2;

export type Netzdruck = 'zaehltNicht' | 'frueh' | 'gut' | 'genau' | 'spaet';
export function netzdruck(seit: number, folge: number): Netzdruck {
  if (seit < NETZ.pause - EPS) return 'zaehltNicht';
  const d = netzabstand(seit, folge);
  if (Math.abs(d) <= NETZ.fenster.genau + EPS) return 'genau';
  if (Math.abs(d) <= NETZ.fenster.gut + EPS) return 'gut';
  return d < 0 ? 'frueh' : 'spaet';
}
/** So lange dauert eine Ebene. */
export const netzdauer = (folge: number): number => rund(NETZ.hindurch / netztempo(Math.max(0, folge - 1)));

// ---------------------------------------------------------------- Der Weg

const weich = (a: number, b: number, t: number): number => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
/** So viel des Wegs zum nächsten Platz liegt hinter ihm, wenn `u` der Zeit um ist. Er holt erst aus und fängt sich am Ende; gerade in der Mitte ist er in der Ebene. */
export const netzweg = (u: number): number => weich(NETZ.holtAus, 1 - NETZ.holtAus, u);

/** Steht im Weg, wer hier zu Fuß ankommt, auch aus der Luft? */
export const verfaengtSich = (f: Lauffigur): boolean => f.liegt === 0 && f.y > -EPS && f.y < VERBINDUNG.hoch && imNetz(f);
/** Auf dem nächsten Platz, mit dem Gesicht dorthin, wohin er will. Läuft er nirgends hin, dann dorthin, wohin er schaut; an den Enden hinein. */
export function beginneNetz(f: Lauffigur, lenkung: Punkt): Netzgang {
  const platz = Math.min(NETZ.ebenen, Math.max(0, Math.round((f.x - VON) / NETZ.abstand)));
  const hin = platz === 0 ? 1 : platz === NETZ.ebenen ? -1 : (lenkung.x || Math.sin(f.winkel)) < 0 ? -1 : 1;
  return { platz, hin, lage: 'steht', seit: 0, dauer: 0, weiter: false, folge: 0, patzer: 0, daneben: 0, spaet: false };
}

/** Ein Takt darin. `true`: Er ist an einem Ende angekommen oder hinausgelaufen, ab hier geht er wieder selbst. */
export function windeDurch(f: Lauffigur, n: Netzgang, lenkung: Punkt, drueckt: boolean, dt: number, vorfaelle: Vorfall[]): boolean {
  const melde = (was: Netzwas, nr: number, genau = false): void => { vorfaelle.push({ art: 'netz', was, nr, hin: n.hin, folge: n.folge, genau }); };
  const los = (lage: Netzgang['lage'], dauer: number, seit = 0): void => { n.lage = lage; n.dauer = dauer; n.seit = seit; };
  n.seit = rund(n.seit + dt);
  if (n.lage === 'steht') {
    // Der Stick sagt nur, in welche Richtung. An den beiden Enden geht es damit einfach hinaus.
    const will = Math.abs(lenkung.x) > NETZ.lenkt ? Math.sign(lenkung.x) as 1 | -1 : n.hin;
    if (will !== n.hin) { n.hin = will; n.seit = 0; n.folge = n.daneben = 0; }
    const nr = ebeneVor(n);
    if (nr === null) return true;
    const wie = drueckt ? netzdruck(n.seit, n.folge) : 'zaehltNicht';
    if (wie === 'gut' || wie === 'genau') {
      n.folge++; n.daneben = 0;
      n.weiter = wie === 'genau';
      los('huscht', netzdauer(n.folge));
      melde('huscht', nr, n.weiter);
    } else if (wie !== 'zaehltNicht') {
      n.folge = 0;
      n.patzer++; n.daneben++; n.spaet = wie === 'spaet';
      // Ganz vorn geht es nicht weiter zurück, da zuckt er nur noch einmal.
      const zurueck = n.daneben >= NETZ.daneben, hinter = n.platz - n.hin;
      if (zurueck) n.daneben = 0;
      if (zurueck && hinter >= 0 && hinter <= NETZ.ebenen) { los('zurueck', NETZ.zurueck); melde('zurueck', nr); } else { los('zuckt', NETZ.zuckt); melde('streift', nr); }
    }
  } else if (n.seit >= n.dauer - EPS) {
    const rest = Math.max(0, n.seit - n.dauer);
    if (n.lage === 'huscht') {
      n.platz += n.hin;
      const nr = ebeneVor(n);
      if (nr === null) { f.x = platzX(n.platz); f.z = NETZMITTE; f.y = 0; return true; }
      // Genau getroffen: in einem Fluss gleich noch durch die nächste.
      if (n.weiter) { n.weiter = false; los('huscht', n.dauer, rest); melde('huscht', nr, true); } else los('steht', 0, rest);
    } else {
      if (n.lage === 'zurueck') n.platz -= n.hin;
      los('steht', 0, rest);
    }
  }
  stelle(f, n, dt);
  return false;
}

function stelle(f: Lauffigur, n: Netzgang, dt: number): void {
  const vorher = { x: f.x, z: f.z }, hier = platzX(n.platz), heran = 1 - Math.exp(-NETZ.heran * dt);
  // Wer schräg hereinläuft oder dazwischen abspringt, gleitet auf seinen Platz.
  f.z += (NETZMITTE - f.z) * heran;
  f.y = f.y * (1 - heran) < 0.01 ? 0 : f.y * (1 - heran);
  const u = n.dauer > 0 ? Math.min(1, n.seit / n.dauer) : 0;
  if (n.lage === 'huscht') f.x = hier + n.hin * NETZ.abstand * netzweg(u);
  else if (n.lage === 'zurueck') f.x = hier - n.hin * NETZ.abstand * netzweg(u);
  else f.x = Math.abs(hier - f.x) < 1e-3 ? hier : f.x + (hier - f.x) * heran;
  f.vx = f.vz = f.vy = 0;
  f.amBoden = true;
  f.tempo = Math.min(MENSCH.leise, Math.hypot(f.x - vorher.x, f.z - vorher.z) / dt);
  const soll = (n.hin * Math.PI) / 2, fehlt = Math.atan2(Math.sin(soll - f.winkel), Math.cos(soll - f.winkel));
  f.winkel += fehlt * (1 - Math.exp(-NETZ.dreht * dt));
}
