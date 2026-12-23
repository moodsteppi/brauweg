/**
 * Die Zustände der Fangjagd: springen, fallen, hochziehen, klettern, bauen, Brett und Ballon tragen, im Glas
 * sitzen und wieder herauskommen. Die Regeln dazu stehen im Kern; hier steht nur, wie es aussieht.
 *
 * Wer die Figur dabei bewegt, ist immer die Szene. Was hier von Hand gehalten wird (Kante, Sprosse, Glasrand),
 * richtet sich nach der gemessenen Bewegung (`hoch`, `vor`, `hoehe`) und bleibt deshalb im Raum stehen.
 */
import type { Koerperbau } from './figuren';
import { GANGARTEN } from './gang';
import { anstrengung, atem, gehen, knien, laufen, umschauen, type Lauf, type Zustandsart } from './grundhaltung';
import { klettere, KLETTERARTEN, type Kletterart } from './klettern';
import { fasse } from './last';
import { fuesse, fuss, haende, hand, lege, type Pose, type Seite } from './pose';
import { klemme, mische, spur, stufe, welle } from './rechnen';

/** Hand an einen Punkt vor der Figur, in Metern; `x` zählt nach außen. */
const fasseAn = (p: Pose, s: Seite, bau: Koerperbau, x: number, y: number, z: number, mehr: { ell?: number; auf?: number; raum?: number } = {}): void =>
  hand(p, s, { raum: 1, rx: x / bau.bein, ry: y / bau.bein, rz: z / bau.bein, ...mehr });

/** Absprung und Steigen: erst lang gestreckt, dann werden die Knie angezogen. */
function springt(p: Pose, l: Lauf): void {
  const auf = stufe(0, 0.1, l.t), hocke = stufe(0.09, 0.27, l.t), aus = stufe(0.3, 0.6, l.t);
  lege(p, { beckenY: mische(0.9, 1.06, auf) - hocke * 0.06, kipp: 0.12 * auf - aus * 0.06 });
  p.stauch += auf * 0.1 - hocke * 0.07;
  p.beuge += mische(0.3, -0.05, auf) + hocke * 0.16;
  p.brustGier += hocke * 0.2;
  p.kopfNick -= 0.22 * auf;
  // Beide Arme reißen hoch; danach bleibt einer oben, der andere geht zur Seite. So liest man den Sprung auch von oben.
  hand(p, 'L', { x: mische(0.35, 0.3, auf), y: mische(-0.55, 0.86, auf), z: mische(-0.5, 0.3, auf), ell: 0.5 });
  hand(p, 'R', { x: mische(0.35, 0.3 + hocke * 0.4, auf), y: mische(-0.55, 0.82 - hocke * 0.35, auf), z: mische(-0.5, 0.25, auf), ell: 0.6 });
  fuss(p, 'L', { x: 1.05, y: hocke * 0.42, z: hocke * 0.36, kipp: mische(0.9, 0.15, hocke) * auf, dreh: 0.1, knie: 0.1 });
  fuss(p, 'R', { x: 1.05, y: hocke * 0.22, z: -hocke * 0.42 - 0.08 * auf, kipp: mische(0.9, 1.1, hocke) * auf, dreh: 0.1, knie: 0.1 });
  lege(p, { auge: 1.15, blickY: 0.5, braue: 0.7, zorn: 0.2, mundBreit: 0.8, mundBogen: 0.5, mundAuf: 0.42 });
}

/** Fallen: Die Arme rudern, je länger, desto wilder. Am Ballon schwebt sie dagegen seelenruhig. */
function faellt(p: Pose, l: Lauf): void {
  const ruhig = l.last === 'schnur', panik = ruhig ? 0 : stufe(0.1, 0.45, l.t), w = l.t * mische(1.5, 1.9, panik);
  const a = welle(w), b = welle(w + 0.25);
  lege(p, { beckenY: 1, kipp: ruhig ? -0.08 : 0.16 + panik * 0.06, roll: a * 0.1 * panik });
  p.beuge += 0.1 + b * 0.08 * panik;
  p.brustGier += a * 0.24 * panik;
  p.kopfNick += ruhig ? 0.12 : 0.02;
  for (const [s, g] of [['L', 1], ['R', -1]] as const) {
    hand(p, s, { x: mische(0.75, 0.62, panik), y: mische(0.3, 0.3 + g * a * 0.55, panik), z: mische(0.1, g * b * 0.62, panik), ell: 0.8 });
    fuss(p, s, {
      x: 1.35, dreh: 0.2, knie: 0.2, kipp: mische(0.35, 0.3 - g * b * 0.4, panik),
      y: ruhig ? 0.08 + g * welle(l.t * 0.6) * 0.05 : 0.2 - g * a * 0.16 * panik, z: ruhig ? g * welle(l.t * 0.6) * 0.18 : g * mische(0.2, 0.46 * b, panik),
    });
  }
  if (ruhig) lege(p, { auge: 1, blickY: -0.5, braue: 0.4, mundBreit: 0.9, mundBogen: 0.7 });
  else lege(p, { auge: 1.35, blickY: -0.7, braue: 1, zorn: -0.8, mundBreit: 0.75, mundBogen: -0.1, mundAuf: 0.3 + panik * 0.5 });
}

/** Nach der Sprungfeder: eine Faust voran, die Beine hinterher, und es macht Spaß. */
function fliegt(p: Pose, l: Lauf): void {
  const raus = stufe(0, 0.14, l.t), w = welle(l.t * 1.3), dreh = welle(l.t * 0.45);
  lege(p, { beckenY: 1.04, kipp: 0.34 * raus, roll: dreh * 0.12, gier: dreh * 0.16 });
  p.stauch += 0.09;
  p.beuge -= 0.06;
  p.kopfNick -= 0.42;
  hand(p, 'R', { x: 0, y: 0.99, z: 0.16, ell: 0.2 });
  hand(p, 'L', { x: 0.42, y: -0.6 + w * 0.05, z: -0.52, ell: 0.7 });
  fuss(p, 'L', { x: 0.9, y: 0.04 + w * 0.05, z: -0.2 + w * 0.12, kipp: 1.15, dreh: 0.1 });
  fuss(p, 'R', { x: 0.9, y: 0.3 - w * 0.05, z: -0.46 - w * 0.12, kipp: 1.35, dreh: 0.1 });
  lege(p, { auge: 1.2, blickY: 0.7, braue: 0.8, mundBreit: 1.2, mundBogen: 0.9, mundAuf: 0.62 });
}

/** So lange dauert das Hochziehen an einer Kante. */
export const ZIEHDAUER = 0.35;
/** Wie weit vor dem Ursprung die Kante beim Greifen liegt. */
export const KANTENABSTAND = 0.26;
/** Höhe der Kante über den Füßen, wenn die Szene kein Tempo mitgibt. */
const KANTENHOEHE = 0.7;

/**
 * Hochziehen. Die Hände bleiben auf der Kante liegen, während der Körper an ihnen vorbei nach oben kommt. Wie
 * hoch die Kante liegt, sagt das Tempo: Höhe geteilt durch `ZIEHDAUER`.
 */
function ziehtHoch(p: Pose, l: Lauf): void {
  const { bau } = l, B = bau.bein, u = klemme(l.t / ZIEHDAUER, 0, 1);
  const kante = Math.max(0, (l.tempo > 0 ? l.tempo * ZIEHDAUER : KANTENHOEHE) - l.hoch), vorn = KANTENABSTAND - l.vor;
  const drueber = spur(u, [0.15, 0], [0.55, 1], [1, 0.15]), knie = stufe(0.3, 0.62, u), los = stufe(0.78, 1, u);
  lege(p, { beckenY: mische(0.98, 0.8, stufe(0.4, 0.85, u)), beckenZ: -0.05 + drueber * 0.1 });
  p.beuge += drueber * 0.75;
  p.stauch += (1 - stufe(0, 0.4, u)) * 0.07;
  p.brustGier += knie * (1 - los) * 0.16;
  p.kopfNick += -0.45 * (1 - drueber) - drueber * 0.3;
  haende(p, { x: 0.3, y: mische(-0.3, -0.6, los), z: 0.35 });
  for (const s of ['L', 'R'] as const) fasseAn(p, s, bau, Math.max(0.13, bau.schulter * 0.95), kante + 0.03, vorn + 0.05, { ell: 0.55 + drueber * 0.4, auf: 0.35 * (1 - los), raum: 1 - los });
  // Das rechte Knie schwingt zuerst auf die Kante, das linke Bein kommt nach.
  const tritt = Math.min(kante / B, 0.85);
  fuss(p, 'R', { x: 1.3, y: knie * tritt + Math.sin(Math.PI * knie) * 0.12, z: mische(0.1, klemme(vorn / B, -0.1, 0.5), knie), kipp: 0.5 * (1 - knie), dreh: 0.35, knie: 0.9 * (1 - los) });
  const nach = stufe(0.55, 1, u);
  fuss(p, 'L', { x: 1.05, y: Math.sin(Math.PI * nach) * 0.3, z: -0.1 - Math.sin(Math.PI * nach) * 0.45, kipp: mische(0.9, 0, stufe(0.8, 1, u)), dreh: 0.1 });
  anstrengung(p, l, 0.55);
  lege(p, { auge: mische(1, 0.5, drueber), blickY: 0.6 * (1 - drueber), mundAuf: 0.1 });
}

const steigt = (art: Kletterart) => (p: Pose, l: Lauf): void => klettere(p, l.bau, art, l.hoehe);

/** Weiche Knie, der Kopf kreist, Sterne ziehen ihre Runde. */
function benommen(p: Pose, l: Lauf): void {
  const a = welle(l.t * 0.95), b = welle(l.t * 0.95 + 0.25), knick = Math.max(0, welle(l.t * 1.9 + 0.1));
  lege(p, { beckenY: 0.86 - knick * 0.05, sterne: 1 });
  p.beckenX += a * 0.2;
  p.neige -= a * 0.17;
  p.beuge += 0.12 + b * 0.12;
  p.kopfRoll += -a * 0.28;
  p.kopfNick += 0.1 + b * 0.18;
  hand(p, 'L', { x: 0.52 + a * 0.12, y: -0.62 + a * 0.1, z: 0.24 + b * 0.12, ell: 0.5 });
  hand(p, 'R', { x: 0.52 - a * 0.12, y: -0.62 - a * 0.1, z: 0.24 - b * 0.12, ell: 0.5 });
  fuss(p, 'L', { x: 1.5, z: 0.12, dreh: 0.3 });
  fuss(p, 'R', { x: 1.5, z: -0.12, dreh: 0.3 });
  lege(p, { auge: 0.5, blickX: a * 0.9, blickY: b * 0.7, zorn: -0.7, braue: 0.6, mundBreit: 0.6, mundBogen: -0.35, mundAuf: 0.24 });
}

/** So weit vor dem Ursprung steht die Scheibe, wenn die Figur dagegen klopft. */
export const SCHEIBENABSTAND = 0.36;
/** Ein Durchlauf im Glas: klopfen, dann umsehen. */
export const GLASTAKT = 4.6;

/** Im Marmeladenglas: mit den Fäusten an die Scheibe, dann die Hand über die Augen und Ausschau nach den anderen. */
function imGlas(p: Pose, l: Lauf): void {
  const { bau } = l, u = ((l.t + l.nummer * 0.55) % GLASTAKT) / GLASTAKT, schaut = spur(u, [0, 1], [0.05, 0], [0.5, 0], [0.57, 1], [1, 1]), klopft = 1 - schaut;
  const h = welle(l.t * 2.6), faust = (g: number): number => Math.max(0, g * h) * klopft, seite = spur(u, [0.55, 0], [0.65, 1], [0.76, 1], [0.86, -1], [0.97, -1], [1, 0]) * schaut;
  p.stauch += atem(l) * 0.012;
  p.beckenZ += klopft * 0.16;
  p.beuge += klopft * (0.16 + Math.abs(h) * 0.05);
  p.kopfNick -= 0.14 * klopft;
  p.kopfGier += seite * 0.95;
  p.brustGier += seite * 0.3;
  const hoch = bau.bein + bau.rumpf * 0.95, y = hoch + klopft * 0.05;
  fasseAn(p, 'L', bau, 0.12, y, SCHEIBENABSTAND - 0.06 - faust(-1) * 0.12, { ell: 0.5, auf: 0.75 * schaut });
  // Die Rechte klopft mit und geht dann als Sonnenschirm an die Stirn.
  fasseAn(p, 'R', bau, 0.12, y, SCHEIBENABSTAND - 0.06 - faust(1) * 0.12, { ell: mische(0.5, 0.9, schaut), auf: 0, raum: klopft });
  hand(p, 'R', { kopf: schaut, kx: 0.42, ky: 0.5, kz: 1.12 });
  fuss(p, 'L', { x: 1.1, z: 0.16 * klopft });
  fuss(p, 'R', { x: 1.1, z: -0.3 * klopft, kipp: 0.3 * klopft });
  lege(p, { auge: 1.2, blickX: seite * 0.8, blickY: klopft * 0.4, zorn: -0.9, braue: 0.6, mundBreit: 0.7, mundBogen: mische(-0.7, -0.2, schaut), mundAuf: klopft * (0.35 + Math.abs(h) * 0.25) });
}

/** Ein Durchlauf beim Bauen: drei Hammerschläge, dann ein Streifen Klebeband. */
export const BAUTAKT = 2.4;
/** Hier trifft der Hammer, in Metern vor und über dem Ursprung. */
export const WERKSTUECK = { vor: 0.46, hoch: 0.16 };

function baut(p: Pose, l: Lauf): void {
  const { bau } = l, u = (l.t % BAUTAKT) / BAUTAKT, klebt = spur(u, [0.5, 0], [0.56, 1], [0.95, 1], [1, 0]);
  // Ausholen dauert länger als der Schlag; so sieht er nach Wucht aus.
  const s = klemme(u / 0.5, 0, 0.9999) * 3 % 1, hoch = u < 0.5 ? spur(s, [0, 0], [0.55, 1], [0.68, 1], [0.86, 0], [1, 0]) : 0, zieht = spur(u, [0.58, 0], [0.76, 1]), drueckt = spur(u, [0.76, 0], [0.84, 1], [0.95, 1]);
  const { vor, hoch: tief } = WERKSTUECK, arbeit = tief + 0.05;
  knien(p);
  p.beuge += mische(0.5 - hoch * 0.34, 0.42 + drueckt * 0.14, klebt);
  p.brustGier += -hoch * 0.3 * (1 - klebt);
  p.kopfNick += 0.1;
  const oben = bau.bein * 0.5 + bau.rumpf * 0.86 + bau.arm * 0.75;
  fasseAn(p, 'R', bau, mische(mische(0.03, 0.17, hoch), mische(-0.06, 0.17, zieht), klebt), mische(mische(arbeit + 0.03, oben, hoch), arbeit + 0.1 - drueckt * 0.09, klebt), mische(mische(vor - 0.12, 0.12, hoch), vor - 0.08, klebt), { ell: 0.5 });
  fasseAn(p, 'L', bau, mische(0.15, 0.12, klebt), arbeit + mische(-0.02, 0.1 - drueckt * 0.09, klebt), vor - 0.1, { ell: 0.5 });
  lege(p, { hammer: 1 - klebt, rolle: klebt, streifen: klebt * stufe(0.05, 0.2, zieht), auge: 0.9, blickY: -0.8, zorn: 0.6, braue: -0.1, mundBreit: 0.55, mundBogen: 0.15 + klebt * 0.3 });
}

/** Ein Griff am Deckel: drehen, nachfassen. */
export const DREHTAKT = 0.9;

function befreit(p: Pose, l: Lauf): void {
  const u = (l.t % DREHTAKT) / DREHTAKT, dreh = spur(u, [0, -1], [0.66, 1], [1, -1]), fasst = spur(u, [0.66, 0], [0.83, 1], [1, 0]), kraft = 1 - fasst;
  lege(p, { beckenY: 1.03 });
  p.stauch += 0.05;
  p.gier += dreh * 0.12;
  p.brustGier += dreh * 0.34;
  p.neige -= dreh * 0.1;
  p.kopfNick -= 0.28;
  // Beide Hände wandern in dieselbe Richtung, also zählt x links nach außen und rechts nach innen.
  for (const [s, g] of [['L', 1], ['R', -1]] as const) hand(p, s, { x: 0.3 + g * dreh * 0.3, y: 0.66 + fasst * 0.2, z: 0.66 - g * dreh * 0.12, ell: 0.7, auf: 0.3 });
  fuesse(p, { x: 1.35, kipp: 0.42, dreh: 0.25 });
  fuss(p, 'L', { z: 0.14 });
  fuss(p, 'R', { z: -0.22 });
  anstrengung(p, l, kraft * 0.85);
}

/** So lange dauert das Aussteigen, so weit geht es dabei nach vorn, und so hoch ist der Rand davor. */
export const AUSSTIEG = { dauer: 1, weg: 0.5, rand: 0.14 };

/** Erst ein Bein über den Rand, kurz rittlings, dann das andere. Der Blick geht zurück, eine Hand winkt. */
function steigtAus(p: Pose, l: Lauf): void {
  const { bau } = l, B = bau.bein, u = klemme(l.t / AUSSTIEG.dauer, 0, 1);
  // Alles gilt gegen den Rand, nicht gegen die Figur; am Ende zählt wieder nur, wo die Szene sie hingestellt hat.
  const gilt = 1 - stufe(0.82, 1, u), ab = (z: number): number => ((z - l.vor) / B) * gilt;
  const schritt = (von: number, bis: number): { y: number; z: number; w: number } => {
    const w = stufe(von, bis, u), y = Math.sin(Math.PI * w);
    return { w, y: (y * (AUSSTIEG.rand + 0.07)) / B, z: ab(w * AUSSTIEG.weg) };
  };
  const r = schritt(0.06, 0.4), li = schritt(0.55, 0.9), sitzt = spur(u, [0.2, 0], [0.42, 1], [0.58, 1], [0.8, 0]), winkt = spur(u, [0.22, 0], [0.38, 1], [0.8, 1], [1, 0]);
  lege(p, { beckenY: mische(0.97, Math.max(0.86, (AUSSTIEG.rand + bau.boden) / B), sitzt), beckenZ: ab(mische(0, AUSSTIEG.weg, spur(u, [0.1, 0], [0.45, 0.5], [0.55, 0.5], [0.9, 1]))) });
  p.beckenX += (li.y - r.y) * 0.18;
  p.neige += (r.y - li.y) * 0.22;
  p.beuge += 0.12 + sitzt * 0.06;
  p.brustGier += winkt * 0.3;
  p.kopfGier += winkt * 0.8;
  p.kopfRoll += winkt * welle(l.t * 1.6) * 0.08;
  fuss(p, 'R', { x: 1.15, y: r.y, z: r.z, kipp: Math.sin(Math.PI * r.w) * 0.35, dreh: 0.3, knie: Math.sin(Math.PI * r.w) * 0.8 });
  fuss(p, 'L', { x: 1.15, y: li.y, z: li.z, kipp: Math.sin(Math.PI * li.w) * 0.7, dreh: 0.3, knie: Math.sin(Math.PI * li.w) * 0.8 });
  hand(p, 'L', { x: mische(0.2, 0.52 + welle(l.t * 2.6) * 0.24, winkt), y: mische(-0.9, 0.86, winkt), z: 0.05, ell: winkt, auf: winkt });
  hand(p, 'R', { x: 0.45, y: -0.6, z: 0.25, ell: 0.5 });
  lege(p, { auge: mische(1, 0, stufe(0.35, 0.45, u) * (1 - stufe(0.75, 0.85, u))), lid: 1, braue: 0.6, mundBreit: 1.15, mundBogen: 0.95, mundAuf: 0.35 * winkt });
}

/** Das Brett liegt auf der rechten Schulter, der linke Arm schwingt weit und hält das Gleichgewicht. */
function traegtBrett(p: Pose, l: Lauf): void {
  if (l.gang.anteil < 0.98) { p.stauch += atem(l) * 0.012; umschauen(p, l, 0.35); }
  gehen(p, l, 0.8);
  p.neige += 0.09;
  p.beuge += l.gang.anteil * 0.12;
  p.kopfRoll -= 0.08;
  fasse(p, 'schulter', l.bau, 0);
  lege(p, { zorn: 0.4, braue: -0.05, mundBreit: 0.75, mundBogen: 0.15, mundAuf: l.gang.sprint * 0.15 });
}

/** Der Ballon zieht nach oben: auf Zehenspitzen, lange leichte Sätze, die Arme gestreckt. */
function traegtBallon(p: Pose, l: Lauf): void {
  const w = l.gang.anteil, zug = 0.5 + 0.5 * welle(l.zeit * 0.55), hopp = Math.abs(Math.sin(l.gang.phase * Math.PI * 2));
  gehen(p, l, 0, 0.6);
  p.stauch += 0.06 + zug * 0.02;
  p.beckenY += (1 - w) * (0.02 + zug * 0.05);
  p.wurzelY += w * hopp * 0.03;
  // Im Stand hebt es sie auf die Zehen; im Lauf rollt der Fuß ab wie sonst.
  for (const s of ['L', 'R'] as const) p[`fuss${s}kipp`] += (1 - w) * (0.25 + zug * 0.3);
  p.beuge += w * 0.1;
  p.kopfNick -= 0.16;
  p.kopfRoll += welle(l.zeit * 0.28) * 0.06;
  fasse(p, 'schnur', l.bau, 0);
  lege(p, { auge: 1.1, blickY: 0.7 * (1 - w), braue: 0.6, mundBreit: 0.9, mundBogen: 0.7, mundAuf: 0.12 });
}

/** Schlüssel sind die Namen, die auch der Kern der Fangjagd verwendet. */
export const JAGDZUSTAENDE = {
  springt: { haltung: springt, haerte: 26, geste: 0.3, luft: true },
  faellt: { haltung: faellt, haerte: 15, geste: 0.3, luft: true },
  fliegt: { haltung: fliegt, haerte: 20, geste: 0.3, luft: true },
  zieht_hoch: { haltung: ziehtHoch, haerte: 30, geste: 0, haengt: true },
  klettert_leiter: { haltung: steigt(KLETTERARTEN.leiter), haerte: 17, geste: 0, haengt: true },
  klettert_netz: { haltung: steigt(KLETTERARTEN.netz), haerte: 17, geste: 0, haengt: true },
  klettert_seil: { haltung: steigt(KLETTERARTEN.seil), haerte: 17, geste: 0, haengt: true },
  benommen: { haltung: benommen, haerte: 18, geste: 0.3 },
  im_glas: { haltung: imGlas, haerte: 13, geste: 0.8 },
  baut: { haltung: baut, haerte: 16, geste: 0 },
  befreit: { haltung: befreit, haerte: 15, geste: 0 },
  steigt_aus: { haltung: steigtAus, haerte: 18, geste: 0.3 },
  traegt_brett: { haltung: traegtBrett, gangart: GANGARTEN.brett, geste: 0, traegt: 'schulter' },
  traegt_ballon: { haltung: traegtBallon, gangart: GANGARTEN.ballon, geste: 0, traegt: 'schnur' },
  unangreifbar: { haltung: laufen, gangart: GANGARTEN.laufen, blinkt: true },
} as const satisfies Record<string, Zustandsart>;
