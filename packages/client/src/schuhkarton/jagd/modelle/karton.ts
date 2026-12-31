/**
 * Der Schuhkarton: Hier fangen die Menschen an, und hierhin steckt das Alien, wen es erwischt. Von innen eine Kiste mit Wänden aus Pappe,
 * viermal so hoch wie ein Mensch, und ringsum Bastelsachen, über die man hinaufhüpft (KARTONSACHEN, gebaut in `moebelbau.ts`). Von außen
 * ein ganz gewöhnlicher Karton mitten im Zimmer.
 *
 * Unten in der Wand, auf die beim Anpfiff alle schauen, ist ein Loch (STARTLOCH), groß genug zum Hindurchlaufen. Sind alle draußen, klebt ein Flicken darauf.
 *
 * Die anderen Wege hinaus gehören auch dazu (KARTONWEGE im Kern), und alle beginnen oben auf den Sachen: zwei Pappröhren über einem Loch im Boden, zwei
 * Löcher in der Pappe und ein Seil über den Rand. Offen ist immer genau einer. Der leuchtet, und ein grüner Pfeil zeigt auf ihn, damit man
 * ihn schon vom Boden aus findet. Die anderen sind zugeklebt oder vollgestopft; hängt das Seil gerade nicht, ist dort nur Wand. Dazu lehnt
 * immer die Leiter aus Streichhölzern an der Pappe (LEITER): Sie trägt Gelb statt Grün, damit niemand sie für den schnellen Weg hält.
 */
import { Matrix4, type Bone } from 'three';

import { KARTON, KARTONSACHEN, KARTONWAENDE, KARTONWEGE, LEITER, PAPPE, STARTLOCH } from '@brauweg/schuhkarton-kern/jagd/arena';
import { TUNNELNETZE } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import { KARTONWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { alsUmriss, kasten, kreis, NETZFARBEN, ROHRTIEFE, SOCKELFUELLUNG, type Abteil, type Zufall } from './formen';
import { lose, type Los } from './klappern';

const R = Math.PI / 2, { x0, x1, z0, z1 } = KARTON, H = PAPPE.hoehe, DICK = PAPPE.dicke;
/** Außen farbig bedruckt, innen nackte Pappe: So weiß man in jedem Bild, ob man drin ist. */
const AUSSEN: Anstrich = { farbe: '#c2604f', muster: 'pappe', gross: 2 }, INNEN: Anstrich = { farbe: '#dcb684', muster: 'pappe', gross: 2 }, KANTE: Anstrich = { muster: 'welle' };
/** So hoch bleibt die Pappe für das Alien stehen. Man soll noch sehen, dass es ein Karton ist, aber auch den Boden dahinter: Dort sind Löcher. */
export const KARTONSCHNITT = 1.6;
/** Das Loch in der Pappe, vom Rand der Fläche davor an gemessen: So kommt man gerade aufrecht hindurch. */
const LOCH = { breite: 1.3, hoch: 1.15 } as const;
/** Hier laufen innen die Luftlöcher und außen der helle Streifen herum. */
const BAND = H - 0.34;
type Weg = (typeof KARTONWEGE)[number];

/** Je Wand: wie man von innen davorsteht (x nach rechts, die Pappe hinter z = 0), und wie lang sie ist. */
const WAND_INNEN = [
  { m: lage(x0, 0, (z0 + z1) / 2, R), l: z1 - z0, stelle: (p: { x: number; z: number }): number => (z0 + z1) / 2 - p.z, bei: (d: Weg) => d.b.x < x0 },
  { m: lage(x1, 0, (z0 + z1) / 2, -R), l: z1 - z0, stelle: (p: { x: number; z: number }): number => p.z - (z0 + z1) / 2, bei: (d: Weg) => d.b.x > x1 },
  { m: lage((x0 + x1) / 2, 0, z0), l: x1 - x0, stelle: (p: { x: number; z: number }): number => p.x - (x0 + x1) / 2, bei: (d: Weg) => d.b.z < z0 },
  { m: lage((x0 + x1) / 2, 0, z1, Math.PI), l: x1 - x0, stelle: (p: { x: number; z: number }): number => (x0 + x1) / 2 - p.x, bei: (d: Weg) => d.b.z > z1 },
] as const;
const WEST = WAND_INNEN[0], OST = WAND_INNEN[1], NORD = WAND_INNEN[2], SUED = WAND_INNEN[3];
const wandVon = (d: Weg): (typeof WAND_INNEN)[number] => WAND_INNEN.find((w) => w.bei(d))!;
/** Dort steht man vor dem Weg: x nach rechts, z nach innen, der Boden auf der Höhe der Fläche, von der es losgeht. */
const davor = (d: Weg): Matrix4 => { const w = wandVon(d); return w.m.clone().multiply(lage(w.stelle(d.a), d.a.y, 0)); };
/** Ausgeschnitten mit einer stumpfen Schere. */
const LOCHRAND: readonly P2[] = [[-0.62, 0.02], [-0.2, 0], [0.24, 0.03], [0.63, 0.01], [0.66, 0.4], [0.6, 0.72], [0.5, 1.02], [0.2, 1.13], [-0.14, 1.09], [-0.46, 1.04], [-0.64, 0.7], [-0.6, 0.36]];

/** Das Startloch: ein Tor bis auf den Boden, mit derselben Schere. So hoch, dass niemand den Kopf einzieht, und noch ganz in dem Stück Pappe, das auch das Alien sieht. */
const TORRAND: readonly P2[] = [[-0.74, 0], [-0.7, 0.46], [-0.75, 0.86], [-0.55, 1.24], [-0.16, 1.33], [0.22, 1.36], [0.58, 1.2], [0.7, 0.84], [0.76, 0.44], [0.72, 0]];
const TOR = { breite: 1.5, hoch: 1.36 } as const;

/** Eine Seitenwand mit ihren Löchern. Unten bleibt sie auch für das Alien stehen, der Rest verschwindet. */
function wand({ k, fest, wand: hoch, krone }: Abteil, nr: number): void {
  const w = WAND_INNEN[nr]!, { m, l } = w, halb = l / 2, wege = KARTONWEGE.filter((d) => d.art === 'wandloch' && wandVon(d) === w);
  // Die langen Seiten laufen an den Ecken vor den kurzen vorbei.
  const weit = halb + (nr < 2 ? 0 : DICK), loecher = wege.map((d) => LOCHRAND.map(([x, y]): P2 => [x + w.stelle(d.a), y + d.a.y]));
  const stueck = (u: number, o: number, auf: readonly (readonly P2[])[] = []): void => k.platte([[-weit, u], [weit, u], [weit, o], [-weit, o]], DICK, { ...INNEN, linie: 1.2 }, AUSSEN, KANTE, auf);
  // Durchs Startloch laufen beim Anpfiff alle: Es reicht bis auf den Boden, und alles, was unten an der Wand entlangläuft, hört davor auf.
  const tor = wandVon(STARTLOCH) === w ? w.stelle(STARTLOCH.a) : null, rand = (TOR.breite / 2) + 0.03, stuecke: readonly P2[] = tor === null ? [[-weit, weit]] : [[-weit, tor - rand], [tor + rand, weit]];
  const imLoch = (x: number): boolean => wege.some((d) => Math.abs(x - w.stelle(d.a)) < LOCH.breite / 2 + 0.24);
  k.bei(m, () => {
    k.an(fest, () => {
      if (tor === null) stueck(0, KARTONSCHNITT);
      else k.platte([[-weit, 0], ...TORRAND.map(([x, y]): P2 => [x + tor, y]), [weit, 0], [weit, KARTONSCHNITT], [-weit, KARTONSCHNITT]], DICK, { ...INNEN, linie: 1.2 }, AUSSEN, KANTE);
      for (const [von, bis] of stuecke) k.bei(amBoden((von + bis) / 2, SOCKELFUELLUNG, -DICK / 2), () => k.blatt(kasten(bis - von - 0.06, DICK - 0.06), { ...KANTE, linie: 1.2 }));
      // Boden und Wand stoßen im Dunkeln aneinander.
      k.bei(amBoden(0, 0.034, 0.7, Math.PI), () => k.fleck(FLECK.kante, halb, 0.7, FARBE.loch, 0.34, 0.34));
      k.bei(amBoden(0, 0.036, -DICK - 0.6), () => k.fleck(FLECK.kante, halb + 0.3, 0.6, FARBE.loch, 0.3, 0.3));
    });
    k.an(hoch, () => stueck(KARTONSCHNITT, H, loecher));
    k.an(krone, () => k.bei(amBoden(0, KARTONSCHNITT + 0.004, -DICK / 2), () => k.blatt(kasten(2 * weit, DICK), { ...KANTE, linie: 1.2 })));
    // Außen ein heller Streifen und eine gedruckte Linie, oben eine Reihe Luftlöcher, durch die das Licht hereinfällt.
    k.bei(lage(0, 0, -DICK - 0.012, Math.PI), () => {
      // Von außen gesehen läuft x andersherum.
      k.an(fest, () => { for (const [von, bis] of stuecke) { k.linie([-bis, 0.22, 0], [-von, 0.22, 0], 1.2); k.blatt(kasten(bis - von, 0.26).map(([p, q]): P2 => [p - (von + bis) / 2, q + 1.2]), { farbe: FARBE.creme, muster: 'stift', linie: 1 }); } });
      k.an(hoch, () => k.blatt(kasten(2 * weit, 0.42).map(([p, q]): P2 => [p, q + BAND]), { farbe: FARBE.creme, muster: 'stift', linie: 1 }));
    });
    k.an(hoch, () => { for (let x = -halb + 0.9; x < halb - 0.5; x += 0.95) if (!imLoch(x)) for (const [tiefe, dreh, a] of [[0.012, 0, { farbe: '#fff3cf', licht: [0.75, 0.35] as const, linie: 1.4 }], [-DICK - 0.026, Math.PI, { farbe: '#3a2c2a', linie: 1.2 }]] as const) k.bei(lage(x, BAND, tiefe, dreh), () => k.blatt(kreis(0.14, 7), a)); });
  });
}

/** Mit Wachsmalstift an der Wand: So hüpft man von einem zum nächsten. */
function huepfbogen(k: Bastler, von: P2, bis: P2): void {
  const n = 7, hoch = 0.72, p = Array.from({ length: n + 1 }, (_, i): P2 => { const t = i / n; return [von[0] + (bis[0] - von[0]) * t, von[1] + (bis[1] - von[1]) * t + 4 * hoch * t * (1 - t)]; });
  for (let i = 0; i < n; i += 2) k.zug([p[i]!, p[i + 1]!], '#8a4f3c', 6);
  const [ex, ey] = p[n]!, [dx, dy] = p[n - 1]!, w = Math.atan2(ey - dy, ex - dx);
  for (const s of [-1, 1]) k.zug([[ex, ey], [ex - Math.cos(w + s * 0.6) * 0.3, ey - Math.sin(w + s * 0.6) * 0.3]], '#8a4f3c', 6);
}

/** Womit man sich eine Pappschachtel schön macht: ein Fenster, das nie aufgeht, Striche für jeden Tag, und wie man hinaufkommt. */
function bemalung({ k, wand: hoch, boden }: Abteil, z: Zufall): void {
  const an = (w: (typeof WAND_INNEN)[number], x: number, y: number, bau: () => void): void => k.an(hoch, () => k.bei(w.m, () => k.bei(lage(x, y, 0.014), bau)));
  // Fünf Tage je Bündel; das letzte ist noch nicht voll.
  an(WEST, 0.62, 2.3, () => { for (let g = 0; g < 4; g++) { const n = g === 3 ? 3 : 4; for (let i = 0; i < n; i++) k.zug([[g * 0.5 - 0.95 + i * 0.1, -0.2 + z() * 0.05], [g * 0.5 - 0.93 + i * 0.1, 0.2 + z() * 0.05]], '#7a4a34', 4); if (n === 4) k.zug([[g * 0.5 - 1.02, -0.14], [g * 0.5 - 0.58, 0.16]], '#7a4a34', 4); } });
  an(OST, OST.stelle({ x: 0, z: 33 }), 1.3, () => { k.blatt(kasten(1.5, 1.2), { farbe: '#bfe0ea', muster: 'stift', linie: 2.4 }); k.zug([[0, -0.6], [0, 0.6]], '#5f7f92', 5, 0.01); k.zug([[-0.75, 0], [0.75, 0]], '#5f7f92', 5, 0.01); k.bogen(0.4, 0.3, 0.16, FARBE.senf, 6); k.zug([[-0.6, -0.46], [-0.3, -0.2], [0, -0.46], [0.34, -0.16], [0.62, -0.46]], FARBE.laub, 5, 0.012); });
  // Drei Leute, Hand in Hand, und ein durchgestrichenes Alien.
  an(SUED, SUED.stelle({ x: 22.7, z: 0 }), 1.3, () => {
    for (const [i, farbe] of ['#5f97a8', FARBE.terrakotta, FARBE.laub].entries()) { const x = (i - 1) * 0.54; k.bogen(x, 0.5, 0.14, farbe, 5); k.zug([[x, 0.36], [x, -0.12], [x - 0.15, -0.5]], farbe, 5); k.zug([[x, -0.12], [x + 0.15, -0.5]], farbe, 5); k.zug([[x - 0.26, 0.02], [x, 0.24], [x + 0.28, 0.02]], farbe, 5); }
  });
  an(NORD, NORD.stelle({ x: 27.4, z: 0 }), 1.3, () => {
    k.bogen(0, 0, 0.5, FARBE.pflaume, 6); for (const s of [-1, 1]) { k.bogen(s * 0.18, 0.09, 0.08, FARBE.pflaume, 5); k.zug([[s * 0.18, 0.46], [s * 0.3, 0.74]], FARBE.pflaume, 5); }
    k.zug([[-0.62, -0.58], [0.62, 0.66]], FARBE.terrakotta, 9, 0.012); k.zug([[-0.62, 0.66], [0.62, -0.58]], FARBE.terrakotta, 9, 0.012);
  });
  // Von einem zum nächsten geht es immer an der Wand entlang.
  for (const [i, bis] of KARTONSACHEN.entries()) {
    const von = KARTONSACHEN[i - 1];
    if (!von) continue;
    const w = [WEST, NORD, OST, SUED].find((e) => { const quer = e === WEST || e === OST, wo = e === WEST ? x0 : e === OST ? x1 : e === NORD ? z0 : z1; return [von, bis].every((p) => Math.abs((quer ? p.x : p.z) - wo) < 0.8); })!, a = w.stelle(von), b = w.stelle(bis), s = Math.sign(b - a), quer = w === WEST || w === OST;
    an(w, 0, 0, () => huepfbogen(k, [a + s * ((quer ? von.t : von.b) / 2 + 0.05), von.y + 0.25], [b - s * ((quer ? bis.t : bis.b) / 2 + 0.05), bis.y + 0.25]));
  }
  // Der Aufkleber mit der Schuhgröße, außen an der schmalen Seite zum Sessel hin.
  k.an(hoch, () => k.bei(lage(x1 + DICK + 0.02, 2.4, 32.3, R), () => {
    k.blatt(kasten(2.3, 1.2), { farbe: FARBE.creme, muster: 'papier', linie: 1.6 });
    k.zug([[-0.95, -0.3], [-0.95, 0.25], [-0.67, 0.3], [-0.45, 0.05], [0.1, -0.12], [0.16, -0.3]], FARBE.tinte, 5, 0.01, true);
    k.zug([[0.4, 0.3], [0.75, 0.3], [0.55, 0], [0.55, -0.32]], FARBE.tinte, 5, 0.01); k.zug([[0.83, 0.3], [1.02, 0.3], [1.02, -0.32], [0.83, -0.32]], FARBE.tinte, 5, 0.01, true);
  }));
  k.an(boden, () => {
    k.bei(amBoden(0, 0.012, 0), () => { k.blatt(alsUmriss(KARTON), { farbe: '#cda06c', muster: 'pappe', gross: 2 }); });
    // Seidenpapier vom Boden bis in die Ecken.
    for (const [x, zz, g, dreh, farbe] of [[23.0, 33.2, 1.0, 0.4, '#f1e6cd'], [27.4, 35.6, 1.1, 1.1, '#f6eedb'], [26.6, 33.0, 0.8, 2.2, '#ecdfc4'], [23.4, 35.9, 0.7, 0.2, '#f1e6cd']] as const) k.bei(amBoden(x, 0.022, zz, dreh), () => { k.blatt([[-g, -g * 0.6], [-g * 0.1, -g * 0.8], [g * 0.9, -g * 0.5], [g, g * 0.4], [g * 0.2, g * 0.7], [-g * 0.8, g * 0.6]], { farbe, muster: 'papier', linie: 0.9, linienfarbe: '#a99a7f' }); k.zug([[-g * 0.6, -g * 0.2], [0, g * 0.1], [g * 0.6, -g * 0.1]], '#c9b994', 2, 0.006); });
    // Vor dem niedrigsten geht es los.
    const los = KARTONSACHEN[0]!;
    k.bei(amBoden(los.x + los.b / 2 + 0.95, 0.03, los.z, R), () => { k.zug([[0, -0.42], [0, 0.42]], '#8a4f3c', 9); k.zug([[-0.28, 0.12], [0, 0.44], [0.28, 0.12]], '#8a4f3c', 9); });
  });
}

/** Halbe Breite der Leiter, und so weit steht sie von der Pappe ab: Dazwischen ist Platz für die Füße, davor klettert, wer auf ihr ist. */
const LEITERBREIT = 0.36, LEITERWEIT = 0.16;
/** Zwei Holme und je Zug eine Sprosse, alles Streichhölzer. Unten bleibt sie auch für das Alien stehen, so weit wie die Pappe. */
function leiter({ k, fest, wand: hoch }: Abteil): void {
  const holz: Anstrich = { farbe: '#f3cf5b', muster: 'stift', linie: 1.6 }, kopf: Anstrich = { farbe: FARBE.terrakotta, muster: 'papier', linie: 1 }, abstand = H / KARTONWERTE.sprossen;
  const holme = (u: number, o: number): void => { for (const s of [-1, 1]) k.bei(lage(s * LEITERBREIT, u, LEITERWEIT), () => k.quader(0.12, o - u, 0.1, holz)); };
  const sprossen = (u: number, o: number): void => { for (let i = 1; i < KARTONWERTE.sprossen; i++) { const y = i * abstand; if (y >= u && y < o) k.bei(lage(0, y - 0.05, LEITERWEIT + 0.05), () => k.quader(2 * LEITERBREIT + 0.26, 0.1, 0.1, holz)); } };
  // Sie lehnt nur daran: Wer hinaufklettert, lässt sie klappern.
  const los: Los = { art: 'lehnt', ort: { x: KARTON.x0 + LEITERWEIT, y: 0, z: LEITER.a.z }, dreh: Math.PI / 2, weit: 0.7, hoch: H + 0.6 };
  k.bei(WEST.m, () => k.bei(lage(WEST.stelle(LEITER.a), 0, 0), () => {
    lose(k, fest, los, () => k.stueck(() => { holme(0, KARTONSCHNITT); sprossen(0, KARTONSCHNITT); }));
    lose(k, hoch, los, () => k.stueck(() => {
      holme(KARTONSCHNITT, H + 0.35); sprossen(KARTONSCHNITT, H);
      for (const s of [-1, 1]) k.bei(lage(s * LEITERBREIT, H + 0.35, LEITERWEIT), () => k.quader(0.18, 0.2, 0.16, kopf));
    }));
    k.an(hoch, () => {
      // Eine Uhr mit Pfeil nach oben, mit Wachsmalstift an die Pappe gemalt: Hier geht es hinauf, aber es dauert.
      k.bei(lage(0.76, 2.05, 0.014), () => { k.bogen(0, 0, 0.21, '#a8611f', 6); k.zug([[0, 0.13], [0, 0], [0.1, -0.04]], '#a8611f', 5); });
      k.bei(lage(0.76, 2.72, 0.014), () => { k.zug([[0, -0.32], [0, 0.28]], '#a8611f', 7); k.zug([[-0.18, 0.08], [0, 0.3], [0.18, 0.08]], '#a8611f', 7); });
      k.bei(lage(0, 1.9, 0.05), () => k.fleck(FLECK.schein, 1.0, 2.0, '#ffe2a0', 0.32, 0.38));
    });
  }));
}

export function baueKarton(a: Abteil, z: Zufall): void {
  KARTONWAENDE.forEach((_, nr) => wand(a, nr));
  bemalung(a, z);
  leiter(a);
}

// ---------------------------------------------------------------- Wege hinaus

/** Die Gelenke eines Weges, wie `ausgaenge.ts` sie führt: `frei` zeigt sich, wenn er offen ist, `flicken`, wenn nicht, `seil` rollt sich ab. */
export interface Kartongelenke { frei: Bone; flicken: Bone; seil: Bone | null }

/** Ein Flicken aus Pappe mit Klebeband an den Ecken; Zeichenebene, Mitte im Ursprung. */
function flicken(k: Bastler, b: number, h: number): void {
  k.blatt(kasten(b, h), { farbe: '#b98a55', muster: 'pappe', linie: 1.4 }, [], 0.02);
  for (const [x, y, w] of [[-1, 1, 0.75], [1, 1, -0.75], [1, -1, 0.75], [-1, -1, -0.75]] as const) k.streifen((x * b) / 2.1, (y * h) / 2.2, 0.7, 0.2, w, 0.03);
}
/** Ein grüner Pfeil aus Papier, so groß wie ein Mensch; er zeigt nach oben und leuchtet ein wenig. */
const pfeil = (k: Bastler, g: number): void => k.blatt(([[-0.14, -0.5], [0.14, -0.5], [0.14, 0.04], [0.42, 0.04], [0, 0.54], [-0.42, 0.04], [-0.14, 0.04]] as const).map(([x, y]): P2 => [x * g, y * g]), { farbe: '#8fd05e', muster: 'papier', licht: [0.35, 0.7], linie: 2.2 }, [], 0.02);
/** So weit vor der Wand hängt das Seil. */
const SEILWEIT = 0.22;

export function baueKartonweg({ k, boden }: Abteil, d: Weg, g: Kartongelenke): void {
  // Vom Boden aus sieht man die Stelle oben kaum: Davor steht ein Schein wie von einer Lampe, und unten zeigt ein Pfeil zur richtigen Wand.
  const wegweiser = (m: Matrix4, farbe: string): void => {
    const mitte = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, w = Math.atan2(d.a.x - mitte.x, d.a.z - mitte.z), weit = Math.min(Math.hypot(d.a.x - mitte.x, d.a.z - mitte.z) - 1.5, 2);
    k.bei(m, () => k.bei(lage(0, 0.6, 0.06), () => k.fleck(FLECK.schein, 1.5, 1.3, farbe, 0.5, 0.55)));
    k.bei(amBoden(mitte.x + Math.sin(w) * weit, 0.045, mitte.z + Math.cos(w) * weit, w + Math.PI), () => pfeil(k, 1.1));
  };
  if (d.art === 'bodenloch') {
    const { x, y, z } = d.a, r = 0.65, farbe = NETZFARBEN[TUNNELNETZE.findIndex((n) => n.karton?.some((p) => p.x === x && p.z === z))]!;
    // Auf dem Boden ringsum, wie bei jedem Loch: Die Farbe sagt, zu welchen Tunneln es geht.
    k.an(boden, () => k.bei(amBoden(x, 0.028, z), () => k.blatt(kreis(r + 0.2, 16), { farbe, muster: 'stift', linie: 1.2 })));
    k.an(g.frei, () => {
      k.bei(amBoden(x, y + 0.008, z), () => k.blatt(kreis(r + 0.01, 16), { farbe, muster: 'stift', licht: [0.3, 0.6], linie: 1.6 }, [kreis(r * 0.82, 16)]));
      // Ein Schacht, unten schimmert es in der Farbe des Tunnels herauf.
      k.bei(lage(x, y, z), () => {
        k.drehkoerper([[r * 0.82, 0], [r * 0.82, -ROHRTIEFE + 0.02]], 14, { farbe: '#2a1f1d', linie: 0 });
        k.bei(amBoden(0, -ROHRTIEFE + 0.03, 0), () => k.blatt(kreis(r * 0.82, 14), { farbe: '#120c0b' }));
        k.bei(amBoden(0, -ROHRTIEFE * 0.55, 0), () => k.fleck(FLECK.schein, r * 0.8, r * 0.8, farbe, 0.8, 0.9));
        for (const w of [0.4, 0.4 + R]) k.bei(lage(0, 0.75, 0, w), () => k.fleck(FLECK.schein, r * 1.1, 1.1, farbe, 0.4, 0.55));
      });
      // An beiden Wänden der Ecke ein Pfeil hinunter: Einen davon sieht man immer.
      for (const w of [SUED, x < (x0 + x1) / 2 ? WEST : OST]) k.bei(w.m, () => k.bei(lage(w.stelle(d.a), y + 0.95, 0.02, 0, 0, Math.PI), () => pfeil(k, 0.8)));
      wegweiser(SUED.m.clone().multiply(lage(SUED.stelle(d.a), y, 0)), '#ffe9b8');
    });
    // Zugestopft mit zerknüllter Pappe.
    k.an(g.flicken, () => {
      k.bei(amBoden(x, y - 0.1, z), () => k.blatt(kreis(r * 0.83, 12), { farbe: '#a87b4e', muster: 'pappe', linie: 1 }));
      for (const [px, pz, gr, dreh, kipp, ton] of [[-0.2, 0.12, 0.7, 0.4, 0.3, '#dcb684'], [0.22, 0.14, 0.6, 1.3, -0.34, '#c99a63'], [0.02, -0.22, 0.66, 2.3, 0.26, '#e4c394']] as const) k.bei(lage(x + px, y - 0.08, z + pz, dreh, kipp), () => k.bei(amBoden(0, 0.06, 0), () => { k.platte(([[-0.5, -0.3], [0, -0.44], [0.46, -0.26], [0.4, 0.2], [0.06, 0.4], [-0.42, 0.3]] as const).map(([p, q]): P2 => [p * gr, q * gr]), 0.05, { farbe: ton, muster: 'pappe', linie: 1.4 }, INNEN, KANTE); k.zug([[-0.3 * gr, 0.1 * gr], [0, -0.06 * gr], [0.3 * gr, 0.08 * gr]], '#8a5a34', 2, 0.006); }));
      k.bei(amBoden(x, y + 0.09, z), () => { for (const w of [0.5, -0.6]) k.streifen(0, 0, r * 2.1, 0.2, w, 0.02); });
    });
    return;
  }
  const m = davor(d);
  if (d.art === 'startloch') {
    k.an(g.frei, () => {
      k.bei(m, () => {
        k.zug(TORRAND, '#fff3cf', 9, 0.016);
        k.bei(lage(0, 0.66, -DICK - 0.02), () => k.fleck(FLECK.schein, 1, 0.95, '#fff3cf', 0.6, 0.65));
        // Helles Licht auf dem Boden, vom Loch bis dorthin, wo alle anfangen.
        k.bei(amBoden(0, 0.03, 0.9), () => k.blatt([[-0.7, 0.88], [0.7, 0.88], [1.05, -0.9], [-1.05, -0.9]], { farbe: '#fff0c4', licht: [0.5, 0.7], linie: 0 }));
      });
      wegweiser(m, '#ffe9b8');
    });
    k.an(g.flicken, () => k.bei(m, () => { for (const [zz, dreh] of [[0.02, 0], [-DICK - 0.03, Math.PI]] as const) k.bei(lage(0, TOR.hoch / 2 + 0.04, zz, dreh), () => flicken(k, TOR.breite + 0.2, TOR.hoch + 0.06)); }));
    return;
  }
  if (d.art === 'wandloch') {
    k.an(g.frei, () => {
      k.bei(m, () => {
        // Durch das Loch scheint das Zimmer herein, auf den Rand und auf das, worauf man steht.
        k.zug(LOCHRAND, '#fff3cf', 9, 0.016, true);
        k.bei(lage(0, 0.55, -DICK - 0.02), () => k.fleck(FLECK.schein, 0.9, 0.8, '#fff3cf', 0.7, 0.75));
        k.bei(amBoden(0, 0.03, 0.55), () => k.blatt([[-0.56, 0.5], [0.56, 0.5], [0.72, -0.5], [-0.72, -0.5]], { farbe: '#fff0c4', licht: [0.5, 0.7], linie: 0 }));
        for (const s of [-1, 1]) k.bei(lage(s * 1.05, 0.55, 0, 0, 0, s * R), () => pfeil(k, 0.62));
      });
      wegweiser(m, '#ffe9b8');
    });
    k.an(g.flicken, () => k.bei(m, () => { for (const [zz, dreh] of [[0.02, 0], [-DICK - 0.03, Math.PI]] as const) k.bei(lage(0, LOCH.hoch / 2, zz, dreh), () => flicken(k, LOCH.breite + 0.2, LOCH.hoch + 0.1)); }));
    return;
  }
  const seil: Anstrich = { farbe: '#f0c65c', muster: 'stift', linie: 1.2 }, draht: Anstrich = { farbe: '#b9c6ca', muster: 'stift', linie: 1.1 }, rand = H - d.a.y;
  // Eine Büroklammer greift über den Rand, daran hängt das Seil: innen bis auf die Fläche, außen bis auf den Boden.
  k.an(g.frei, () => {
    k.bei(m, () => {
      k.schlauch([[-0.2, rand - 0.5, 0.1], [-0.2, rand + 0.12, 0.08], [0, rand + 0.2, -DICK / 2], [0.2, rand + 0.12, -DICK - 0.08], [0.2, rand - 0.4, -DICK - 0.1]], 0.055, 6, draht);
      k.schlauch([[0.02, rand - 0.44, 0.1], [0.02, rand + 0.05, 0.1], [0.12, rand + 0.1, -DICK / 2], [0.05, rand, -DICK - 0.08]], 0.045, 5, draht);
      for (const s of [-1, 1]) k.bei(lage(s * 0.6, 0.75, 0), () => pfeil(k, 0.8));
    });
    wegweiser(m, '#ffe9b8');
  });
  k.an(g.seil!, () => k.bei(wandVon(d).m.clone().multiply(lage(wandVon(d).stelle(d.a), 0, 0)), () => {
    const unten = d.a.y;
    k.schlauch([[0, H - 0.3, 0.12], [0.03, H - 0.6, SEILWEIT], [-0.02, unten + 0.4, SEILWEIT + 0.02], [0, unten + 0.08, SEILWEIT + 0.06], [0.26, unten + 0.07, SEILWEIT + 0.2]], 0.07, 5, seil);
    k.schlauch([[0.05, H - 0.2, -DICK - 0.12], [0.02, H * 0.5, -DICK - 0.2], [0.05, 0.12, -DICK - 0.22], [0.35, 0.07, -DICK - 0.4]], 0.07, 5, seil);
    for (const [zz, ab] of [[SEILWEIT, unten + 0.35], [-DICK - 0.2, 0.5]] as const) for (let y = ab; y < H - 0.4; y += 0.5) k.bei(lage(0.01, y, zz), () => k.kugel(0.14, 6, seil, 0.12));
  }));
}
