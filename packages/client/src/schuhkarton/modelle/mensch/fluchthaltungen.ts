/** Haltungen, die es nur in den Fluchtfilmen gibt (jagd/modelle/flucht/ablauf.ts): reiten, im Sitzen winken, auf etwas surfen, an etwas über dem Kopf hängen, aus einem Loch spähen, am Lagerfeuer sitzen, sich an den Ohren der Kreatur festhalten und sie drücken. Regeln hat keine davon. */
import { GANGARTEN } from './gang';
import { atem, laufen, type Lauf, type Zustandsart } from './grundhaltung';
import { fuesse, fuss, haende, hand, lege, type Pose } from './pose';
import { klemme, stufe, welle } from './rechnen';

/** Rittlings, die Hände vorn im Fell oder Gefieder, und es wirft sie auf und ab. */
function reitet(p: Pose, l: Lauf): void {
  const hopst = welle(l.t * 2.6), weht = welle(l.t * 1.1);
  lege(p, { beckenY: 0.42 + hopst * 0.05, beckenZ: -0.05, kipp: 0.08 });
  p.beuge += 0.42 - hopst * 0.06;
  p.stauch += hopst * 0.02;
  p.kopfNick -= 0.34;
  p.kopfRoll += weht * 0.06;
  fuesse(p, { x: 2.1, y: 0.08 + hopst * 0.03, z: 0.12, kipp: 0.15, dreh: 0.35, knie: 0.5 });
  haende(p, { x: 0.16, y: -0.42, z: 0.72, ell: 0.35, auf: 0.1 });
  lege(p, { auge: 1.2, braue: 0.6, mundBreit: 1.15, mundBogen: 0.9, mundAuf: 0.32 + hopst * 0.08 });
}
/** Sitzt, eine Hand stützt, die andere winkt: Auf Wiedersehen. */
function winkt(p: Pose, l: Lauf): void {
  const w = welle(l.t * 1.9);
  lege(p, { beckenY: 0.32, beckenZ: -0.08, kipp: -0.06 });
  p.stauch += atem(l) * 0.01;
  p.brustGier += w * 0.08;
  p.kopfRoll += w * 0.09;
  fuesse(p, { x: 1.1, y: 0.1, z: 0.88, kipp: -0.4, dreh: 0.14, knie: 0.3 });
  fuss(p, 'L', { y: 0.16 + 0.05 * welle(l.t * 0.8) });
  hand(p, 'L', { x: 0.45, y: 0.72, z: 0.14 + w * 0.06, ell: 0.35, auf: 0.75, finger: 1 });
  p.handLx += w * 0.36;
  hand(p, 'R', { x: 0.36, y: -0.72, z: -0.2, ell: 0.2, auf: 0.5 });
  lege(p, { auge: 1.1, lid: 1, braue: 0.55, mundBreit: 1.2, mundBogen: 1, mundAuf: 0.38 });
}
/** Quer auf einem Brett, tief in den Knien, die Arme wie auf einem Drahtseil. Wohin er schaut, ist links von ihm: Die Figur steht also um eine Vierteldrehung zur Fahrt. */
function surft(p: Pose, l: Lauf): void {
  const w = welle(l.t * 0.85), v = welle(l.t * 1.9 + 0.2);
  lege(p, { beckenY: 0.68 + v * 0.04, beckenZ: -0.12, beckenX: w * 0.08, kipp: 0.04 + v * 0.03, roll: w * 0.07 });
  p.beuge += 0.34 + v * 0.05;
  p.neige += w * 0.12;
  p.stauch += v * 0.015;
  p.brustGier += 0.45;
  p.kopfGier += 0.85;
  p.kopfNick -= 0.16;
  fuesse(p, { x: 2.5, y: 0.02, z: 0, dreh: 0.32, knie: 0.55 });
  hand(p, 'L', { x: 0.86, y: 0.1 + w * 0.26, z: 0.24, ell: 0.45, auf: 0.55, finger: 0.7 });
  hand(p, 'R', { x: 0.86, y: 0.16 - w * 0.26, z: -0.06, ell: 0.45, auf: 0.55, finger: 0.7 });
  lege(p, { auge: 1.2, blickX: 0.35, braue: 0.7, mundBreit: 1.25, mundBogen: 1, mundAuf: 0.42 });
}
/** So hoch über dem Ort der Figur sind beim Hängen die Hände, bei allen gleich: Der Griff ist im Film für alle derselbe, und wer kurze Arme oder Beine hat, griffe sonst darunter ins Leere. */
export const GRIFFHOEHE = 0.98;
/** Hängt mit beiden Händen an einem Griff über dem Kopf; die Beine schwingen nach. */
function haengtDran(p: Pose, l: Lauf): void {
  // Bei einem langen Rumpf wie dem des Churro sitzen die Schultern tiefer darunter, und die Füße müssen höher.
  const w = welle(l.t * 0.9), v = welle(l.t * 0.9 - 0.12), lang = Math.max(0, l.bau.rumpf - 0.33);
  lege(p, { beckenY: 1, beckenZ: 0, kipp: 0.05 + w * 0.07, wurzelY: (GRIFFHOEHE - l.bau.bein - l.bau.rumpf - l.bau.arm + lang * 0.05) / l.bau.bein });
  p.kopfNick -= 0.22;
  p.stauch += 0.03;
  haende(p, { x: 0.1, y: 0.98, z: 0.06, ell: 0.25, auf: 0.1 });
  for (const [s, m] of [['L', 1], ['R', -1]] as const) fuss(p, s, { x: 0.8, y: 0.12 + lang * 0.8 + m * v * 0.1, z: -0.2 - v * 0.3 + m * w * 0.1, kipp: 0.7, dreh: 0.1, knie: 0.35 });
  lege(p, { auge: 1.3, blickY: -0.3, braue: 0.9, mundBreit: 1.1, mundBogen: 0.7, mundAuf: 0.45 });
}
/** Rennt und stemmt dabei etwas über den Kopf: das Papierboot, die Seife, den Kleiderbügel. */
function traegtHoch(p: Pose, l: Lauf): void {
  laufen(p, l);
  p.brustGier *= 0.3;
  p.kopfNick -= 0.12;
  haende(p, { x: 0.34, y: 0.94, z: 0.1, ell: 0.6, auf: 0.7 });
}
/** Schaut über einen Rand, die Finger darauf. `tempo`: wohin der Kopf gedreht ist, −1 bis 1. */
function spaeht(p: Pose, l: Lauf): void {
  const hin = Math.max(-1, Math.min(1, l.tempo)), blinzelt = stufe(0.94, 1, welle(l.t * 0.45));
  p.kopfGier += hin * 0.85;
  p.brustGier += hin * 0.2;
  haende(p, { x: 0.42, y: -0.06, z: 0.55, ell: 0.5, auf: 0.2 });
  lege(p, { auge: 1.3 * (1 - blinzelt), blickX: hin * 0.7, braue: 0.8, zorn: -0.4, mundBreit: 0.6, mundBogen: 0.1, mundAuf: 0.08 });
}

/** Sitzt am Feuer, die Hände zur Wärme hin, und wiegt sich ein wenig: Es ist geschafft. */
function amFeuer(p: Pose, l: Lauf): void {
  const w = welle(l.t * 0.32), reibt = stufe(0.55, 0.8, welle(l.t * 0.21));
  // Etwas über dem Boden: Bei zwei Figuren steckte der Hosenboden sonst im Gras.
  lege(p, { beckenY: 0.28, beckenZ: -0.12, kipp: 0.02, roll: w * 0.05 });
  p.stauch += atem(l) * 0.012;
  p.beuge += 0.2;
  p.kopfRoll += w * 0.08;
  fuesse(p, { x: 1.2, y: 0.04, z: 0.95, kipp: -0.35, dreh: 0.2, knie: 0.5 });
  haende(p, { x: 0.34 - 0.24 * reibt, y: -0.1 + 0.03 * welle(l.t * 3) * reibt, z: 0.82, ell: 0.4, auf: 0.6 });
  lege(p, { auge: 1.05, lid: 0.9, braue: 0.4, mundBreit: 1.1, mundBogen: 0.95, mundAuf: 0.12 });
}

/** Eine Hand an eine Stelle, gemessen von den Füßen der Figur in Metern: Am Ohr der Kreatur sollen kurze wie lange Arme ankommen. */
const fasst = (p: Pose, l: Lauf, s: 'L' | 'R', x: number, y: number, z: number, auf: number): void => hand(p, s, { raum: 1, rx: x / l.bau.bein, ry: y / l.bau.bein, rz: z / l.bau.bein, ell: 0.4, auf });
/** Hier fasst er sie an den Ohren, von seinen Füßen aus (jagd/modelle/flucht/momo.ts setzt ihn passend hin). */
export const OHRGRIFF = { x: 0.3, y: 0.3, z: 0.2 } as const;
/** Sitzt der Kreatur im Nacken und hält sich an ihren Ohren fest. `tempo`: 1 = es geht steil dahin, er duckt sich und reißt die Augen auf. */
function haeltOhren(p: Pose, l: Lauf): void {
  const wild = Math.max(0, Math.min(1, l.tempo)), w = welle(l.t * 1.3), lang = Math.max(0, l.bau.rumpf - 0.33);
  lege(p, { beckenY: 0.36 + w * 0.02, beckenZ: -0.1, kipp: 0.06 + wild * 0.12 });
  p.beuge += 0.12 + wild * 0.14 + lang * 0.9;
  p.kopfNick -= 0.12 + wild * 0.16 + lang * 0.7;
  p.kopfRoll += w * 0.07;
  fuesse(p, { x: 3.4, y: 0.02, z: 0.75, kipp: -0.2, dreh: 0.5, knie: 0.4 });
  for (const s of ['L', 'R'] as const) fasst(p, l, s, OHRGRIFF.x, OHRGRIFF.y + w * 0.01, OHRGRIFF.z, 0.2);
  lege(p, { auge: 1.15 + wild * 0.2, braue: 0.6 + wild * 0.3, mundBreit: 1.35 - wild * 0.2, mundBogen: 1, mundAuf: 0.1 + wild * 0.55 + w * 0.02 });
}
/** Kniet halb links neben ihr, drückt die Backe an ihren Kopf und schließt die Augen. */
function druecktSie(p: Pose, l: Lauf): void {
  const w = welle(l.t * 0.8), da = stufe(0, 0.35, l.t);
  lege(p, { beckenY: 0.8 - 0.1 * da, beckenZ: -0.05, kipp: 0.05, roll: w * 0.03 });
  p.beuge += 0.2 * da;
  p.neige += (0.2 + w * 0.04) * da;
  p.kopfRoll += (0.3 + w * 0.05) * da;
  p.stauch += atem(l) * 0.015;
  fuesse(p, { x: 1.2, y: 0, z: 0 });
  fasst(p, l, 'R', 0.42, 0.62, 0.3, 0.3);
  fasst(p, l, 'L', 0.08, 0.36, 0.42, 0.3);
  lege(p, { auge: 1 - da, lid: 1, braue: 0.5, mundBreit: 1.2, mundBogen: 1, mundAuf: 0.12 });
}

/** Wo in der Rettungskapsel der rote Knopf ist, von seinen Füßen aus in Metern (KNOPF und SITZ in jagd/modelle/flucht/wurm.ts). */
export const KNOPFGRIFF = { x: 0, y: 0.36, z: 0.35 } as const;
const VORRUTSCHEN = 1, VORBEUGEN = 2;
/** Sitzt am Pult. `tempo`: 0 = die Faust ist oben, 1 = sie ist auf dem Knopf. */
function hautDrauf(p: Pose, l: Lauf): void {
  // Kurze Arme reichen nicht hin: Um so viel, wie ihnen fehlt, rutscht er auf dem Sitz nach vorn und beugt sich tiefer. Der Churro kommt mit seinem langen Rumpf auch so heran.
  const u = klemme(l.tempo, 0, 1), fehlt = l.bau.rumpf > 0.45 ? 0 : Math.max(0, 0.36 - l.bau.arm);
  lege(p, { beckenY: 0.32, beckenZ: -0.12 + (VORRUTSCHEN * fehlt * u) / l.bau.bein, kipp: -0.05 + 0.1 * u });
  p.beuge += 0.05 + (0.24 + VORBEUGEN * fehlt) * u;
  p.kopfNick += 0.05 - 0.2 * u;
  p.brustGier += 0.2 * (1 - u);
  fuesse(p, { x: 1.05, y: 0.1, z: 0.9, kipp: -0.45, dreh: 0.12, knie: 0.25 });
  hand(p, 'L', { x: 0.5, y: -0.5, z: 0.45, ell: 0.5, auf: 0.3 });
  fasst(p, l, 'R', -0.3 * (1 - u), KNOPFGRIFF.y + 0.52 * (1 - u), KNOPFGRIFF.z - 0.2 * (1 - u), 0);
  lege(p, { auge: 1.2, braue: 0.2 + 0.4 * u, zorn: 0.9, mundBreit: 1.2, mundBogen: 0.6, mundAuf: 0.1 + 0.5 * u });
}
/** In die Lehne gedrückt, die Hände an den Seiten, und der Mund steht offen. */
function haeltSich(p: Pose, l: Lauf): void {
  const r = Math.sin(l.zeit * 51), w = welle(l.t * 1.7);
  lege(p, { beckenY: 0.32, beckenZ: -0.16, kipp: -0.14 });
  p.beuge -= 0.08;
  p.stauch -= 0.03 + r * 0.01;
  p.kopfRoll += w * 0.08 + r * 0.02;
  fuesse(p, { x: 1.3, y: 0.16, z: 0.95, kipp: -0.5, dreh: 0.2, knie: 0.35 });
  haende(p, { x: 0.8, y: 0.12 + r * 0.015, z: 0.3, ell: 0.5, auf: 0.1 });
  lege(p, { auge: 1.45, lid: -1, braue: 1, mundBreit: 1.15, mundBogen: 0.35 + 0.3 * w, mundAuf: 0.75 + r * 0.05 });
}

export const FLUCHTHALTUNGEN = {
  haut_drauf: { haltung: hautDrauf, haerte: 18, haengt: true },
  haelt_sich: { haltung: haeltSich, haerte: 18, haengt: true },
  haelt_ohren: { haltung: haeltOhren, haerte: 20, haengt: true },
  drueckt_sie: { haltung: druecktSie, haerte: 12, haengt: true },
  am_feuer: { haltung: amFeuer, haerte: 10, haengt: true },
  reitet: { haltung: reitet, haerte: 20, haengt: true },
  winkt: { haltung: winkt, haerte: 16, haengt: true },
  surft: { haltung: surft, haerte: 18, haengt: true },
  haengt_dran: { haltung: haengtDran, haerte: 20, haengt: true },
  traegt_hoch: { haltung: traegtHoch, gangart: GANGARTEN.laufen },
  spaeht: { haltung: spaeht, haerte: 14, haengt: true },
} as const satisfies Record<string, Zustandsart>;
