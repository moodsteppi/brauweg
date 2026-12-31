/**
 * Das Labyrinth unter dem Riesenbett. Grundriss und Wände stehen im Kern (bett.ts), jede Wand ist dort ein eigenes Möbel wie im Kleiderschrank; hier bekommt
 * sie ihr Gesicht: Bücher, Umzugskisten und altes Gerät vom Alien, ringsum die Decke, die bis auf den Boden hängt. Man schaut fast immer von oben hinein,
 * die Menschen wie das Alien. Deshalb muss jede Wand vor allem von oben zeigen, was sie ist.
 *
 * Hell ist es nur an den Lämpchen, an den Eingängen und in ein paar Streifen (bettlicht.ts). Matratze und Bettdecke sehen nur die Menschen: Das Alien bekommt
 * sie durchscheinend (tischglas.ts) und darunter das Labyrinth, aufgeschnitten wie den Kleiderschrank.
 */
import type { Moebel, MoebelArt } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BETT, BETTARTEN, bettfach, BETTTUEREN } from '@brauweg/schuhkarton-kern/jagd/bett';

import { amBoden, FARBE, FLECK, lage, wuerfel, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { AM_KABEL, LAEMPCHEN } from '../bettlicht';
import { alsUmriss, HOLZ, kasten, kreis, rundeck, type Haus } from './formen';
import { vor, type Bau } from './riesenmoebel';
import { beideSeiten, BUNT, laengs } from './schrank';

const R = Math.PI / 2;
/** Sie fallen weg wie eine Mauer, statt durchscheinend zu werden: Von oben sähe man sonst nur Striche über Striche. */
export const istBettwand = (m: Moebel): boolean => BETTARTEN.has(m.art) && m.dicke > 1.6;
/** Der Saum über einem Eingang hängt frei in der Luft, wie die Matratze. Das Alien sieht beides nicht, sonst wäre der Eingang für es zu. */
export const schwebt = (m: Moebel): boolean => m.art === 'riesenbett' || (m.art === 'bettsaum' && m.dicke < m.y);

const DECKE: Anstrich = { farbe: '#d6a548', muster: 'flausch', gross: 1.6, linie: 0 }, FUTTER: Anstrich = { farbe: '#f0dfb8', muster: 'karo', gross: 1.4, linie: 0 };
/** So hoch ist die Borte am Saum. */
const BORTE = 0.24;
const SEITEN: Anstrich = { farbe: '#f4e8cc', muster: 'papier', linie: 0.8, linienfarbe: '#a08a6a' };
const GEHAEUSE: Anstrich = { farbe: '#6d7486', muster: 'stift', linie: 1.2 }, DUNKEL: Anstrich = { farbe: '#3b3d4a', muster: 'stift', linie: 1 };
const LEITERPLATTE: Anstrich = { farbe: '#3f8a63', muster: 'stift', linie: 1.1 };

/** Leuchtet aus sich heraus, damit man sieht, woher das Licht kommt. */
const leuchte = (farbe: string): Anstrich => ({ farbe, licht: [0.75, 0.95], linie: 0.8 });
/** Ein Lämpchen, flach in der Zeichenebene: Aus der Nähe, in der man es sieht, ist eine Kugel nur teurer. */
const punkt = (k: Bastler, x: number, y: number, r: number, farbe: string, z = 0.012): void => k.blatt(kreis(r, 6).map(([p, q]): P2 => [p + x, q + y]), leuchte(farbe), [], z);
/** Eine Zeile Alien-Schrift in der Zeichenebene: Kringel, Haken und Punkte, dieselbe Zeile sieht immer gleich aus. */
function schrift(k: Bastler, x: number, y: number, lang: number, hoch: number, farbe: string, saat: number, breite = 1.4): void {
  const z = wuerfel(saat), schritt = hoch * 0.95, r = hoch * 0.34;
  for (let p = x; p < x + lang - r; p += schritt) {
    const art = Math.floor(z() * 5);
    k.bei(lage(p + r, y, 0), () => {
      if (art === 0) k.bogen(0, 0, r, farbe, breite, 0, Math.PI * 2, 7);
      if (art === 1) { k.zug([[-r, -r], [0, r], [r, -r]], farbe, breite, 0); k.zug([[-r * 0.2, -r * 0.5], [r * 0.2, -r * 0.5]], farbe, breite, 0); }
      if (art === 2) { k.bogen(0, 0, r, farbe, breite, 0.6, 4.6, 6); k.zug([[0, 0], [r, 0]], farbe, breite, 0); }
      if (art === 3) { k.zug([[0, -r], [0, r]], farbe, breite, 0); k.zug([[-r * 0.8, r * 0.3], [r * 0.8, r * 0.6]], farbe, breite, 0); }
      if (art === 4) { k.zug([[-r, r * 0.6], [r, r * 0.6]], farbe, breite, 0); k.zug([[-r * 0.6, -r * 0.4], [r * 0.6, -r * 0.4]], farbe, breite, 0); }
    });
  }
}

/** Ein Buch, das liegt: Deckel, Seiten, Deckel, der Rücken bei −x. Es füllt b × t ganz aus. */
function liegendes(k: Bastler, b: number, h: number, t: number, farbe: string, saat: number, titel = false): void {
  const deckel: Anstrich = { farbe, muster: 'stoff', gross: 3, linie: 1.1 }, dick = Math.min(0.05, h * 0.22);
  k.quader(b, dick, t, { ...deckel, linie: 0 });
  k.bei(lage(0.03, dick, 0), () => k.quader(b - 0.1, h - 2 * dick, t - 0.08, { ...SEITEN, linie: 0 }));
  k.bei(lage(-b / 2 + 0.02, dick, 0), () => k.quader(0.04, h - 2 * dick, t, { ...deckel, linie: 0 }));
  k.bei(lage(0, h - dick, 0), () => k.quader(b, dick, t, deckel));
  if (!titel) return;
  k.bei(amBoden(0, h + 0.008, 0), () => {
    k.zug(kasten(b - 0.24, t - 0.24), FARBE.creme, 1.8, 0, true);
    if (t > 0.9) { k.blatt(kasten(b * 0.5, 0.26), { farbe: FARBE.creme, linie: 0.8 }, [], 0.002); schrift(k, -b * 0.2, 0, b * 0.42, 0.15, FARBE.tinte, saat); }
  });
}
/** Ein Stapel liegender Bücher, jedes ein wenig anders hingelegt. Das oberste ist genau so breit wie der Stapel: Darauf steht man. */
function stapel(k: Bastler, b: number, t: number, h: number, saat: number): void {
  const n = Math.max(1, Math.round(h / 0.27)), z = wuerfel(saat), je = h / n;
  for (let i = 0; i < n; i++) {
    const oben = i === n - 1, schmal = oben ? 0 : 0.03 + z() * 0.07, farbe = BUNT[(saat + i * 3) % BUNT.length]!;
    k.bei(lage((z() - 0.5) * schmal, i * je, (z() - 0.5) * schmal, i % 2 ? Math.PI : 0), () => liegendes(k, b - schmal, je, t - schmal, farbe, saat + i, oben));
  }
}

/** Ein Umzugskarton mit Klebeband, von oben erkennt man ihn an der Naht. */
function karton(k: Bastler, b: number, h: number, t: number, saat: number): void {
  const farbe = [FARBE.pappe, FARBE.pappeHell, '#c08f5c'][saat % 3]!, quer = saat % 2 === 0, [l, w] = quer ? [b, t] : [t, b];
  k.quader(b, h, t, { farbe, muster: 'pappe', gross: 1.4, linie: 1.2 });
  k.bei(lage(0, 0, 0, quer ? 0 : R), () => {
    k.bei(amBoden(0, h + 0.006, 0), () => {
      k.zug([[-l / 2, 0], [l / 2, 0]], FARBE.pappeTief, 1.6, 0);
      k.blatt(kasten(l, Math.min(0.2, w * 0.3)), { farbe: '#e8cf95', muster: 'band', linie: 0.7, linienfarbe: FARBE.pappeTief }, [], 0.003);
      if (w > 0.8) schrift(k, -l * 0.36, w * 0.3, l * 0.42, 0.18, '#7a4a34', saat, 2);
    });
    vor(k, w / 2 + 0.008, saat % 4 < 2 ? 0 : Math.PI, () => { k.blatt([[-0.1, h - 0.26], [0.1, h - 0.26], [0.1, h], [-0.1, h]], { farbe: '#e8cf95', muster: 'band', linie: 0.6 }); if (l > 0.8) schrift(k, -l * 0.34, h * 0.42, l * 0.6, 0.22, '#7a4a34', saat + 1, 2); });
  });
}

/** Lautsprecher: rund und in der Mitte eine Kuppel, daneben ein Lämpchen. */
function membran(k: Bastler, r: number): void {
  k.blatt(kreis(r, 14), { farbe: '#2b2c36', linie: 1.6 }, [], 0.012);
  k.blatt(kreis(r * 0.74, 14), { farbe: '#575b6c', linie: 1 }, [], 0.018);
  k.bogen(0, 0, r * 0.52, '#2b2c36', 1.4, 0, Math.PI * 2, 12);
  k.blatt(kreis(r * 0.26, 10), { farbe: FARBE.senf, linie: 1.1 }, [], 0.026);
}
/** Kabelrolle, die auf der Kante steht: zwei Scheiben und dazwischen das aufgewickelte Kabel. Ihre Achse liegt längs z. */
function kabelrolle(k: Bastler, r: number, dick: number, farbe: string): void {
  const holz: Anstrich = { ...HOLZ, farbe: '#c79a66', linie: 1.2 };
  k.bei(lage(0, r, 0, 0, R), () => {
    for (const y of [-dick / 2, dick / 2 - 0.07]) k.bei(lage(0, y, 0), () => k.drehkoerper([[0, 0], [r, 0], [r, 0.07], [0, 0.07]], 14, holz));
    k.bei(lage(0, -dick / 2 + 0.07, 0), () => k.drehkoerper([[r * 0.78, 0], [r * 0.84, (dick - 0.14) * 0.3], [r * 0.8, (dick - 0.14) * 0.6], [r * 0.82, dick - 0.14]], 14, { farbe, muster: 'stoff', gross: 0.6, linie: 0 }));
  });
  for (const s of [0, 1]) k.bei(lage(0, r, 0, s * Math.PI), () => { k.bei(lage(0, 0, dick / 2 + 0.006), () => { k.bogen(0, 0, r * 0.2, FARBE.holzTief, 2.4); for (let i = 0; i < 4; i++) { const w = 0.5 + i * R; k.zug([[Math.cos(w) * r * 0.3, Math.sin(w) * r * 0.3], [Math.cos(w) * r * 0.86, Math.sin(w) * r * 0.86]], FARBE.holzTief, 1.4, 0); } }); });
}

/** Zwei Boxen nebeneinander, auf beiden Seiten kommt Musik heraus. */
function boxen(k: Bastler, l: number, dick: number, h: number): void {
  const breit = l / 2;
  for (const s of [-1, 1]) k.bei(lage((s * breit) / 2, 0, 0), () => {
    k.quader(breit - 0.02, h, dick, { farbe: s < 0 ? '#7a3358' : '#5f7f92', muster: 'tischholz', linie: 1.4 });
    beideSeiten(k, dick, () => { k.bei(lage(0, 0.56, 0), () => membran(k, 0.38)); k.bei(lage(0, 1.28, 0), () => membran(k, 0.22)); punkt(k, 0.3, 1.66, 0.06, '#ff8a6b'); });
    k.bei(amBoden(0, h + 0.006, 0), () => { k.zug(kasten(breit - 0.16, dick - 0.12), FARBE.creme, 1.2, 0, true); for (const x of [-0.16, 0, 0.16]) k.zug([[x, -0.08], [x, 0.08]], FARBE.tinte, 1.8, 0); });
  });
}
/** Hochkant gestellte Platinen, zwischen ihnen ist Luft; von oben sieht man die Kanten mit allem, was darauf gelötet ist. */
function platinen(k: Bastler, l: number, dick: number, h: number): void {
  const z = wuerfel(53);
  k.quader(l, 0.12, dick, DUNKEL);
  for (const [i, tief] of [-0.36, 0, 0.36].entries()) {
    const hoch = h - [0.02, 0.16, 0][i]!;
    k.bei(lage(0, 0.1, tief * dick), () => k.quader(l - 0.06, hoch - 0.1, 0.06, { ...LEITERPLATTE, farbe: ['#3f8a63', '#35776f', '#3f8a63'][i]! }));
  }
  // Kontakte an der Oberkante.
  k.bei(lage(0, h - 0.2, 0), () => { for (const s of [-1, 1]) for (let x = -l / 2 + 0.2; x < l / 2 - 0.1; x += 0.22) k.bei(amBoden(x, 0.206, s * 0.36 * dick), () => k.blatt(kasten(0.13, 0.09), { farbe: FARBE.senf })); });
  beideSeiten(k, 0.72 * dick + 0.07, (seite) => {
    for (const [x, y, b, hh] of [[-0.75, 1.25, 0.42, 0.34], [0.1, 0.62, 0.56, 0.5], [0.8, 1.3, 0.3, 0.3], [-0.7, 0.5, 0.24, 0.42]] as const) k.bei(lage(x, y, 0), () => {
      k.bei(lage(0, -hh / 2, 0.03), () => k.brett(b, hh, 0.06, DUNKEL));
      for (const s of [-1, 1]) k.blatt(kasten(b - 0.08, 0.05).map(([p, q]): P2 => [p, q + s * (hh / 2 + 0.02)]), { farbe: '#dfe6c8' }, [], 0.01);
      schrift(k, -b * 0.4, 0, b * 0.8, 0.12, '#aeb6c6', 7 + seite, 1);
    });
    for (const [a, b] of [[[-0.5, 1.2], [-0.2, 0.9]], [[0.45, 0.75], [0.7, 1.1]], [[-0.55, 0.5], [-0.2, 0.55]]] as const) k.zug([a, [b[0], a[1]], b], '#bfe0a4', 1.6, 0.012);
    for (let i = 0; i < 5; i++) punkt(k, -0.95 + i * 0.13, 1.62, 0.05, z() < 0.65 ? '#7dffb0' : '#ff8a6b');
  });
}
/** Ein flacher Bildschirm, daneben hochkant die Tastatur. */
function bildschirm(k: Bastler, l: number, dick: number, h: number): void {
  const breit = l * 0.64, x = -(l - breit) / 2, tb = l - breit - 0.04, tx = (l - tb) / 2;
  k.bei(lage(x, 0, 0), () => {
    k.quader(breit, h, dick * 0.8, GEHAEUSE);
    beideSeiten(k, dick * 0.4, (seite) => {
      if (seite) { for (let y = 0.5; y < h - 0.4; y += 0.14) k.zug([[-breit * 0.3, y], [breit * 0.3, y]], '#454a59', 2, 0.008); return; }
      k.bei(lage(0, h / 2 + 0.08, 0), () => {
        k.blatt(rundeck(breit - 0.18, h - 0.42, 0.08), { farbe: '#2e6f9a', licht: [0.55, 0.8], linie: 1.4 }, [], 0.01);
        for (const [i, w] of [0.62, 0.4, 0.7, 0.3].entries()) schrift(k, -breit * 0.36, 0.44 - i * 0.24, breit * w, 0.15, '#bfeaff', 21 + i, 1.8);
        k.blatt(kasten(0.09, 0.17), { farbe: '#e6fbff', licht: [0.8, 1] }, [], 0.016);
      });
      punkt(k, breit / 2 - 0.12, 0.11, 0.05, '#7fc8ff');
    });
    k.bei(amBoden(0, h + 0.006, 0), () => { for (let p = -breit / 2 + 0.16; p < breit / 2 - 0.1; p += 0.13) k.zug([[p, -0.08], [p, 0.08]], '#454a59', 2, 0); });
  });
  k.bei(lage(tx, 0, 0), () => {
    k.quader(tb, h - 0.12, dick * 0.44, { ...GEHAEUSE, farbe: '#d9d2c0' });
    beideSeiten(k, dick * 0.22, () => { for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) k.blatt(kasten(0.115, 0.135).map(([p, q]): P2 => [p + (i - 1.5) * 0.145, q + 0.24 + j * 0.175]), { farbe: (i * 3 + j) % 11 === 0 ? FARBE.terrakotta : FARBE.creme, linie: 0.7 }, [], 0.02); });
  });
}
/** Kabelrollen auf einer Kiste, in der noch mehr Kabel steckt. */
function rollen(k: Bastler, l: number, dick: number, h: number): void {
  const r = l / 4, unten = h - 2 * r;
  k.quader(l, unten, dick, { farbe: '#6f7f5a', muster: 'stift', linie: 1.3 });
  beideSeiten(k, dick, () => { for (const x of [-0.7, 0, 0.7]) k.bei(lage(x, 0.38, 0), () => { k.blatt(rundeck(0.5, 0.3, 0.06), DUNKEL, [], 0.01); punkt(k, 0, 0.32, 0.05, '#7fc8ff'); }); });
  for (const [s, farbe] of [[-1, '#c2604f'], [1, '#4f8fb0']] as const) k.bei(lage(s * r, unten, 0), () => kabelrolle(k, r - 0.01, dick - 0.04, farbe));
}
/** Ein Rechner, so groß wie ein Schuppen. Obendrauf der Lüfter, ringsum Schalter, Schlitze und Lämpchen. */
function rechner(k: Bastler, b: number, t: number, h: number): void {
  const z = wuerfel(37);
  k.quader(b, 0.14, t, DUNKEL);
  k.bei(lage(0, 0.14, 0), () => k.quader(b - 0.06, h - 0.24, t - 0.06, { ...GEHAEUSE, farbe: '#7f879b', gross: 1.6 }));
  k.bei(lage(0, h - 0.1, 0), () => k.quader(b, 0.1, t, { ...GEHAEUSE, farbe: '#5d6477' }));
  k.bei(amBoden(0, h + 0.008, 0), () => {
    const r = 0.78, [mx, my] = [-0.2, 0.16];
    k.bei(lage(mx, my, 0), () => {
      k.blatt(kreis(r, 20), { farbe: '#22242e', linie: 1.8 }, [], 0.001);
      for (let i = 0; i < 5; i++) k.bei(lage(0, 0, 0, 0, 0, (i * 2 * Math.PI) / 5), () => k.blatt([[0.12, -0.05], [r * 0.55, -0.28], [r * 0.9, -0.2], [r * 0.92, 0.12], [r * 0.5, 0.1], [0.12, 0.09]], { farbe: '#8f98ad', linie: 1 }, [], 0.006));
      k.blatt(kreis(0.17, 10), { farbe: FARBE.terrakotta, linie: 1.2 }, [], 0.012);
      for (const q of [0.4, 0.6]) k.bogen(0, 0, q, '#3b3d4a', 1.6, 0, Math.PI * 2, 16);
      for (let i = 0; i < 8; i++) { const w = (i * Math.PI) / 4 + 0.2; punkt(k, Math.cos(w) * (r + 0.09), Math.sin(w) * (r + 0.09), 0.055, i % 2 ? '#7fc8ff' : '#7dffb0', 0.004); }
    });
    for (const [x, y] of [[-1, 0.98], [1, 0.98], [-1, -0.98], [1, -0.98]] as const) k.bei(lage(x * (b / 2 - 0.12), y, 0), () => { k.blatt(kreis(0.06, 8), { farbe: '#c9cede', linie: 0.8 }, [], 0.002); });
    k.bei(lage(0.1, -0.86, 0), () => { k.blatt(kasten(1.5, 0.28), { farbe: FARBE.creme, linie: 1 }, [], 0.002); schrift(k, -0.66, 0, 1.36, 0.17, FARBE.tinte, 91); });
  });
  for (const [dreh, weit, l] of [[0, t / 2, b], [Math.PI, t / 2, b], [R, b / 2, t], [-R, b / 2, t]] as const) vor(k, weit - 0.02, dreh, () => {
    // Links Schlitze, rechts ein Feld mit Schaltern; nach hinten hinaus eine kleine grüne Anzeige.
    for (let y = 0.4; y < 1.5; y += 0.16) k.zug([[-l * 0.42, y], [-l * 0.14, y]], '#3b3d4a', 3, 0.01);
    k.bei(lage(l * 0.2, 0.98, 0), () => {
      k.blatt(rundeck(l * 0.42, 0.98, 0.06), DUNKEL, [], 0.008);
      if (dreh === Math.PI || dreh === -R) { k.blatt(rundeck(l * 0.36, 0.42, 0.05).map(([x, y]): P2 => [x, y + 0.2]), { farbe: '#1f5f46', licht: [0.5, 0.75], linie: 1 }, [], 0.014); k.zug([[-0.36, 0.2], [-0.2, 0.2], [-0.12, 0.33], [-0.02, 0.06], [0.06, 0.2], [0.34, 0.2]], '#a8ffcf', 2, 0.02); }
      else schrift(k, -l * 0.17, 0.3, l * 0.34, 0.16, '#c9cede', 60 + Math.round(dreh), 1.4);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
        const [x, y] = [(i - 1.5) * 0.2, -0.16 - j * 0.2];
        if (z() < 0.55) punkt(k, x, y, 0.06, ['#7dffb0', '#7fc8ff', '#ff8a6b'][Math.floor(z() * 3)]!, 0.016); else k.blatt(kasten(0.12, 0.1).map(([p, q]): P2 => [p + x, q + y]), { farbe: FARBE.creme, linie: 0.7 }, [], 0.016);
      }
    });
  });
}

/** Bücher, dicht an dicht, mal der Rücken und mal die Seiten nach vorn. */
function buecherreihe(k: Bastler, l: number, dick: number, h: number, saat: number): void {
  const z = wuerfel(saat), n = Math.max(3, Math.round(l / 0.3)), mass = Array.from({ length: n }, () => 0.75 + z() * 0.6), summe = mass.reduce((a, b) => a + b, 0);
  let x = -l / 2;
  for (let i = 0; i < n; i++) {
    const b = (mass[i]! / summe) * l, hoch = i === 0 || i === n - 1 ? h : h - Math.floor(z() * 4) * 0.07, farbe = BUNT[(saat + i * 3 + (i % 2)) % BUNT.length]!, ruecken = i % 3 === 1 ? Math.PI : 0;
    k.bei(lage(x + b / 2, 0, 0, ruecken), () => {
      k.quader(b - 0.012, hoch, dick, { farbe, muster: 'stoff', gross: 3, linie: 1 });
      // Von oben die Seiten zwischen den Deckeln, vorn der Rücken mit seinen Bünden, hinten wieder Seiten.
      k.bei(amBoden(0, hoch + 0.006, 0), () => k.blatt([[-b / 2 + 0.045, -dick / 2 + 0.06], [b / 2 - 0.045, -dick / 2 + 0.06], [b / 2 - 0.045, dick / 2], [-b / 2 + 0.045, dick / 2]], { ...SEITEN, linie: 0.7 }));
      vor(k, dick / 2 + 0.006, Math.PI, () => k.blatt([[-b / 2 + 0.045, 0.05], [b / 2 - 0.045, 0.05], [b / 2 - 0.045, hoch], [-b / 2 + 0.045, hoch]], { ...SEITEN, linie: 0.7 }));
      vor(k, dick / 2 + 0.006, 0, () => { for (const y of [0.22, 0.3, hoch - 0.3]) k.zug([[-b / 2 + 0.02, y], [b / 2 - 0.02, y]], FARBE.creme, 1.6, 0); if (b > 0.24) k.bei(lage(0, hoch * 0.56, 0, 0, 0, R), () => schrift(k, -0.4, 0, 0.8, Math.min(0.2, b * 0.62), FARBE.creme, saat + i, 1.5)); });
    });
    x += b;
  }
}

/** Die hängende Decke in Falten, von oben gesehen eine Welle. Außen läuft man gegen z = `dick` / 2, tiefer als eine Hand breit liegt nirgends eine Falte. */
function faltenwurf(k: Bastler, l: number, dick: number, h: number, saat: number): void {
  const teile = Math.max(4, Math.round(l / 0.16)), welle = (i: number): number => (i <= 0 || i >= teile ? 0 : -0.035 + 0.035 * Math.sin(i * 1.05 + saat)), aussen: P2[] = Array.from({ length: teile + 1 }, (_, i): P2 => [-l / 2 + (i * l) / teile, -dick / 2 - welle(i)]);
  const schicht = (oben: number, hoch: number, stoff: Anstrich): void => k.bei(amBoden(0, oben, 0), () => k.platte([...aussen, [l / 2, dick / 2], [-l / 2, dick / 2]], hoch, stoff, stoff, stoff));
  schicht(h, h - BORTE, DECKE);
  schicht(BORTE, BORTE, { ...DECKE, farbe: FARBE.terrakotta });
  vor(k, dick / 2, 0, () => {
    for (let i = 1; i < teile; i++) if (welle(i) < welle(i - 1) && welle(i) <= welle(i + 1)) { const x = aussen[i]![0]; k.linie([x, BORTE + 0.1 + (i % 5) * 0.12, welle(i) + 0.004], [x, h - 0.2 - (i % 3) * 0.35, welle(i) + 0.004], 1.1, '#9a7227'); }
    k.linie([-l / 2, h - 0.04, 0.012], [l / 2, h - 0.04, 0.012], 1.4);
  });
  vor(k, dick / 2 + 0.004, Math.PI, () => k.blatt([[-l / 2, 0], [l / 2, 0], [l / 2, h - 0.5], [-l / 2, h - 0.5]], FUTTER));
}
/** Eine Wäscheklammer. Sie hält den hochgezogenen Saum. */
function klammer(k: Bastler): void {
  const holz: Anstrich = { ...HOLZ, farbe: '#e0b77e', linie: 1.2 };
  for (const s of [-1, 1]) k.bei(lage(s * 0.07, 0, 0.09, 0, 0, s * 0.09), () => k.brett(0.11, 0.66, 0.14, holz));
  k.bei(lage(0, 0.36, 0.1), () => k.bogen(0, 0, 0.1, '#6d7486', 3));
}

/** Was von diesem Stück aus nach außen zeigt: nach vorn ins Zimmer oder zum Fußende hin. */
const nachAussen = (k: Bastler, { b, t }: { b: number; t: number }, bau: (l: number, dick: number) => void): void => (b >= t ? bau(b, t) : k.bei(lage(0, 0, 0, R), () => bau(t, b)));
/** Ein Lämpchen am Kabel, falls auf dieser Wand eines liegt. */
function kabellampe(k: Bastler, { x, z, b, t, y: h }: Moebel): void {
  for (const l of AM_KABEL) if (Math.abs(l.x - x) < b / 2 && Math.abs(l.z - z) < t / 2) k.bei(lage(l.x - x, h, l.z - z), () => {
    k.quader(0.2, 0.05, 0.2, DUNKEL);
    k.bei(lage(0, 0.14, 0), () => k.kugel(0.11, 8, leuchte(l.farbe)));
    const ende = b >= t ? [(l.x < x ? 1 : -1) * (b / 2 - 0.05) - (l.x - x), 0] as const : [0, -((l.z < z ? 1 : -1) * (t / 2 - 0.05) - (l.z - z))] as const;
    k.bei(amBoden(0, 0.02, 0), () => k.zug([[0, 0], [ende[0] * 0.3 + ende[1] * 0.12, ende[1] * 0.3 + ende[0] * 0.12], [ende[0] * 0.7 - ende[1] * 0.1, ende[1] * 0.7 - ende[0] * 0.1], [ende[0], ende[1]]], '#23242e', 4, 0));
  });
}

export const BETTBAU: Partial<Record<MoebelArt, Bau>> = {
  buecherwand(k, m) { laengs(k, m.b, m.t, (l, dick) => buecherreihe(k, l, dick, m.y, Math.round(m.x * 7 + m.z * 3))); kabellampe(k, m); },
  kistenwand(k, m) {
    const { x, z, b, t, y: h } = m, spalten = Math.max(1, Math.round(b / 1.12)), reihen = Math.max(1, Math.round(t / 1.12)), saat = Math.round(x * 5 + z * 3);
    for (let i = 0; i < spalten; i++) for (let j = 0; j < reihen; j++) {
      const bb = b / spalten, tt = t / reihen, nr = saat + i * 3 + j * 5, teilung = h * (nr % 2 ? 0.46 : 0.56);
      k.bei(lage((i + 0.5) * bb - b / 2, 0, (j + 0.5) * tt - t / 2), () => { k.quader(bb - 0.05, teilung, tt - 0.05, { farbe: '#b98a58', muster: 'pappe', gross: 1.4, linie: 1.1 }); k.bei(lage(0, teilung, 0), () => karton(k, bb - 0.01, h - teilung - (nr % 3) * 0.03, tt - 0.01, nr)); });
    }
    kabellampe(k, m);
  },
  geraetewand(k, m) {
    const { x, z, b, t, y: h } = m;
    if (Math.min(b, t) > 1) { rechner(k, b, t, h); return; }
    laengs(k, b, t, (l, dick) => (b < t ? rollen(k, l, dick, h) : z < 2 ? bildschirm(k, l, dick, h) : x < 5 ? boxen(k, l, dick, h) : platinen(k, l, dick, h)));
  },
  buecherstapel(k, { x, z, b, t, y: h }) { stapel(k, b, t, h, Math.round(x * 5 + z * 11)); },
  /** Es liegt quer über dem Gang, auf jeder Seite auf einem Stapel. Auf dem Einband ein Planet. */
  brueckenbuch(k, { b, t, y: h }) {
    liegendes(k, b, h, t, FARBE.terrakotta, 5);
    k.bei(amBoden(0, h + 0.008, 0), () => {
      k.zug(kasten(b - 0.16, t - 0.16), FARBE.senf, 2.4, 0, true);
      k.bei(lage(0, 0.14, 0), () => { k.blatt(kreis(0.24, 14), { farbe: FARBE.senf, linie: 1.2 }, [], 0.002); k.zug(kreis(0.42, 18).map(([p, q]): P2 => [p, q * 0.26 + p * 0.3]), FARBE.creme, 2.2, 0.006, true); });
      schrift(k, -0.4, -0.45, 0.84, 0.17, FARBE.creme, 77, 2);
    });
  },
  /** Ringsum die Decke. Über einem Eingang ist sie nur ein Stück Saum, und den sehen nur die Menschen. */
  bettsaum(k, m, _ecken, oben) {
    const saat = m.x + m.z;
    if (m.dicke === m.y) { nachAussen(k, m, (l, dick) => faltenwurf(k, l, dick, m.y, saat)); return; }
    k.an(oben, () => nachAussen(k, m, (l, dick) => {
      const h = m.y, bogen = 7, saum: P2[] = Array.from({ length: bogen + 1 }, (_, i): P2 => [-l / 2 + (i * l) / bogen, 0.16 * Math.sin((i * Math.PI) / bogen)]);
      k.bei(lage(0, 0, dick / 2), () => k.platte([...saum, [l / 2, h], [-l / 2, h]], dick, DECKE, FUTTER, { ...DECKE, linie: 0 }));
      vor(k, dick / 2 + 0.012, 0, () => {
        k.blatt([...saum, ...saum.map(([x, y]): P2 => [x, y + BORTE]).reverse()], { ...DECKE, farbe: FARBE.terrakotta, linie: 0.8 }, [], -0.006);
        // Hochgezogen: Die Falten laufen zur Klammer zusammen.
        for (const x of [-0.62, -0.4, -0.16, 0.16, 0.4, 0.62]) k.zug([[x, 0.36 - Math.abs(x) * 0.16], [x * 0.5, h * 0.52], [x * 0.16, h * 0.72]], '#9a7227', 1.3, 0);
        k.linie([-l / 2, h - 0.04, 0], [l / 2, h - 0.04, 0], 1.4);
        k.bei(lage(0, h * 0.62, 0), () => klammer(k));
      });
    }));
  },
};

/** Eine Staubmaus: grau und rund, und bei näherem Hinsehen hat sie Ohren. */
function staubmaus(k: Bastler, r: number, saat: number): void {
  const z = wuerfel(saat), staub: Anstrich = { farbe: '#a39cae', muster: 'flausch', gross: 0.5, linie: 0.8, linienfarbe: '#5d5768' };
  k.bei(lage(0, r * 0.8, 0), () => k.kugel(r, 7, staub, r * 0.8));
  // Ohren und Augen sind flach und schauen schräg nach oben, von dort sieht man sie an.
  for (const s of [-1, 1]) { k.bei(lage(s * r * 0.55, r * 1.5, r * 0.3, 0, -0.7), () => k.blatt(kreis(r * 0.42, 7), { farbe: '#c9b4bf', linie: 1 })); k.bei(lage(s * r * 0.32, r * 1.18, r * 0.8, 0, -0.7), () => k.blatt(kreis(r * 0.13, 5), { farbe: FARBE.tinte })); }
  k.bei(amBoden(0, 0.02, 0), () => { k.zug([[0, r * 0.9], [r * 0.6, r * 1.5], [r * 0.2, r * 2.1]], '#8d8699', 2, 0); for (let i = 0; i < 5; i++) { const w = z() * 6.28, q = r * (1.1 + z() * 0.9); k.zug([[Math.cos(w) * q, Math.sin(w) * q], [Math.cos(w + 0.3) * (q + r * 0.35), Math.sin(w + 0.3) * (q + r * 0.35)]], '#8d8699', 1.2, 0); } });
}
/** Ein einzelner Socken, flach und staubig. Der zweite liegt im ganzen Haus nicht. */
function socken(k: Bastler): void {
  const umriss: P2[] = [[-0.3, 0.85], [-0.27, -0.1], [-0.16, -0.5], [0.12, -0.72], [0.6, -0.74], [0.78, -0.55], [0.74, -0.32], [0.38, -0.2], [0.25, 0.05], [0.28, 0.85]];
  k.platte(umriss, 0.07, { farbe: '#7fa7b4', muster: 'stoff', gross: 2, linie: 1.3 }, { farbe: '#7fa7b4' }, { farbe: '#5f8593' });
  for (const y of [0.6, 0.36, 0.12]) k.blatt([[-0.285, y], [0.265, y], [0.265, y + 0.11], [-0.285, y + 0.11]], { farbe: FARBE.creme, muster: 'stoff', gross: 2 }, [], 0.004);
  k.blatt([[0.46, -0.735], [0.6, -0.74], [0.78, -0.55], [0.74, -0.32], [0.5, -0.24]], { farbe: FARBE.terrakotta, muster: 'stoff', gross: 2, linie: 0.8 }, [], 0.004);
  // Vorn ein Loch, dort war einmal eine Zehe.
  k.blatt(kreis(0.07, 8).map(([x, y]): P2 => [x + 0.66, y - 0.5]), { farbe: FARBE.loch, linie: 0.8 }, [], 0.008);
}
/** Das Tagebuch liegt offen: links steht etwas, rechts hat es sich gemalt, an der Hand jemanden, der ihm bis zum Finger reicht. */
function tagebuch(k: Bastler): void {
  k.blatt(rundeck(1.72, 1.14, 0.06), { farbe: FARBE.pflaume, muster: 'stoff', gross: 3, linie: 1.4 }, [], 0.004);
  for (const s of [-1, 1]) k.bei(lage(s * 0.4, 0, 0), () => { k.platte(kasten(0.78, 1.02), 0.05, { farbe: '#fbf3de', muster: 'papier', linie: 1 }, { farbe: '#fbf3de' }, SEITEN); });
  k.bei(lage(0, 0, 0.056), () => {
    k.zug([[0, -0.52], [0, 0.52]], FARBE.tinte, 1.6, 0);
    for (let i = 0; i < 6; i++) schrift(k, -0.72, 0.38 - i * 0.145, i === 5 ? 0.3 : 0.62, 0.1, '#4a4f86', 40 + i, 1.2);
    k.bei(lage(0.4, -0.02, 0), () => {
      // Es selbst: ein großer Kopf, zwei Fühler, ein langer Arm.
      k.bogen(-0.1, 0.16, 0.15, '#7a3358', 2, 0, Math.PI * 2, 12);
      for (const s of [-1, 1]) { k.zug([[-0.1 + s * 0.06, 0.3], [-0.1 + s * 0.12, 0.4]], '#7a3358', 1.8, 0); k.bogen(-0.1 + s * 0.06, 0.19, 0.022, '#7a3358', 1.8, 0, 7, 6); }
      k.zug([[-0.17, 0.08], [-0.1, 0.05], [-0.03, 0.08]], '#7a3358', 1.6, 0);
      k.zug([[-0.18, 0.03], [-0.2, -0.36], [0.0, -0.36], [-0.02, 0.03]], '#7a3358', 2, 0);
      k.zug([[-0.02, -0.04], [0.12, -0.16], [0.16, -0.25]], '#7a3358', 2, 0);
      // Und ein kleiner Mensch.
      k.bogen(0.2, -0.24, 0.035, '#2474e5', 1.8, 0, 7, 8); k.zug([[0.2, -0.275], [0.2, -0.36], [0.17, -0.42]], '#2474e5', 1.8, 0); k.zug([[0.2, -0.36], [0.23, -0.42]], '#2474e5', 1.8, 0); k.zug([[0.2, -0.31], [0.16, -0.26]], '#2474e5', 1.8, 0);
      k.zug([[0.2, -0.05], [0.14, 0.02], [0.17, 0.06], [0.2, 0.03], [0.23, 0.06], [0.26, 0.02]], '#e2331c', 1.8, 0, true);
    });
  });
}

/** Wo im Labyrinth etwas liegt. Alles ist flach oder steckt in einer Ecke, in die niemand hineinpasst: Gegen nichts davon läuft man. */
export const KLEINKRAM = {
  socken: { x: 1.55, z: 6.3 }, tagebuch: { x: 10.75, z: 0.72 }, murmel: { x: 11.5, z: 0.2, r: 0.17 },
  staubmaeuse: [[0.9, 6.82, 0.16], [8.48, 0.18, 0.15], [11.52, 10.5, 0.17], [0.92, 10.5, 0.16], [0.88, 7.58, 0.13]] as readonly (readonly [number, number, number])[],
} as const;

/** Was zu keiner einzelnen Wand gehört: der Boden, der Schein an den Eingängen und am Gerät, die Kabel, die umgeschlagene Decke und was vergessen wurde. */
export function bettinneres(h: Haus): void {
  const { k, boden, fest, oben } = h.schlafzimmer, { x0, x1, z0, z1, saum, oben: O, unten: U } = BETT, { kante, decke, fuss } = BETTTUEREN, spalte = (s: number): number => bettfach(s, 0).x, reihe = (r: number): number => bettfach(0, r).z;
  k.an(boden, () => {
    k.bei(amBoden(0, 0.014, 0), () => k.blatt(alsUmriss({ x0, x1: x1 - saum / 2, z0, z1: z1 - saum / 2 }), { farbe: '#a98a72', muster: 'dielen', gross: 1.5, linie: 0 }));
    // Der helle Boden im Eingang und der Schein davor, wie am Kleiderschrank: So findet man alle drei auch im Dunkeln.
    for (const [x, z, dreh, breit] of [[spalte(kante.spalte), z1, 0, 1.5], [spalte(decke.spalte), z1, 0, 1.5], [x1, reihe(fuss.reihe), R, 1.45]] as const) k.bei(lage(x, 0, z, dreh), () => {
      k.bei(amBoden(0, 0.04, 0.5), () => k.fleck(FLECK.schein, breit * 0.8, 1.3, '#ffd27a', 0.42, 0.62));
      k.bei(amBoden(0, 0.026, -saum / 2), () => k.blatt(kasten(breit, saum), { farbe: '#ffe2a0', licht: [0.3, 0.6], linie: 1.2 }));
    });
    for (const l of LAEMPCHEN) k.bei(amBoden(l.x, 0.05, l.z), () => k.fleck(FLECK.schein, l.weit * 0.62, l.weit * 0.62, l.farbe, 0.2, 0.32));
    // Kabel, von Gerät zu Gerät. Sie sind in Kurven gelegt und enden in den Kästen. Sie liegen deutlich über dem Schein der Lämpchen: Auf gleicher Höhe flackerten sie.
    for (const [farbe, punkte] of [
      ['#23242e', [[9.05, 7.1], [9.3, 6.4], [8.6, 5.9], [7.4, 6.35], [6.5, 6.0], [5.4, 6.45], [4.2, 6.2], [3.5, 5.5]]], ['#c2604f', [[10.1, 3.5], [10.9, 3.2], [11.2, 2.4], [10.6, 1.9], [10.1, 1.65]]], ['#4f8fb0', [[4.45, 8.6], [4.9, 9.6], [5.5, 10.2], [5.2, 10.9], [5.6, 11.6]]], ['#23242e', [[10.15, 8.2], [10.9, 8.6], [11.2, 9.4], [10.2, 10.1], [9.4, 9.9]]],
    ] as const) k.bei(amBoden(0, 0.064, 0), () => k.blatt(band(glatt(punkte.map(([x, z]): P2 => [x, -z])), 0.045), { farbe, linie: 0.9 }));
    k.bei(amBoden(KLEINKRAM.socken.x, 0.09, KLEINKRAM.socken.z), () => k.bei(lage(0, 0, 0, 0, 0, 0.7), () => socken(k)));
    k.bei(amBoden(KLEINKRAM.tagebuch.x, 0.062, KLEINKRAM.tagebuch.z), () => k.bei(lage(0, 0, 0, 0, 0, -0.16), () => tagebuch(k)));
    for (const [i, [x, z]] of ([[10.02, 0.5], [9.8, 1.0]] as const).entries()) k.bei(amBoden(x, 0.064, z), () => k.bei(lage(0, 0, 0, 0, 0, 0.6 + i), () => k.blatt([[-0.26, -0.03], [0.2, -0.03], [0.28, 0], [0.2, 0.03], [-0.26, 0.03]], { farbe: ['#e2331c', '#2474e5'][i]!, linie: 1 })));
  });
  k.an(fest, () => {
    const { murmel, staubmaeuse } = KLEINKRAM;
    k.bei(lage(murmel.x, murmel.r, murmel.z), () => { k.kugel(murmel.r, 10, { farbe: '#8fd0e6', licht: [0.35, 0.5], linie: 1.2 }); k.bei(lage(0, 0, 0, 0.5, -0.9), () => k.bogen(0, 0, murmel.r + 0.004, FARBE.terrakotta, 3)); });
    for (const [i, [x, z, r]] of staubmaeuse.entries()) k.bei(lage(x, 0, z, Math.atan2(BETT.x0 + 5 - x, BETT.z0 + 5 - z)), () => k.stueck(() => staubmaus(k, r, i + 3)));
  });
  // Vorn rechts ist die Decke zurückgeschlagen. Sie liegt flach auf dem Bett, dort läuft man darüber.
  k.an(oben, () => k.bei(lage(spalte(decke.spalte), 0, z1), () => {
    const b = 1.5 + 0.5, tief = 1.9;
    k.bei(amBoden(0, O + 0.035, 0), () => { k.blatt([[-b / 2 + 0.2, 0.06], [b / 2 - 0.2, 0.06], [b / 2, tief - 0.3], [b / 2 - 0.3, tief], [-b / 2 + 0.24, tief - 0.1], [-b / 2, tief - 0.5]], { ...FUTTER, linie: 1.4 }); k.zug([[b / 2 - 0.08, tief - 0.36], [b / 2 - 0.36, tief - 0.1], [-b / 2 + 0.26, tief - 0.2], [-b / 2 + 0.1, tief - 0.52]], FARBE.terrakotta, 4, 0.004); });
    // Der Wulst an der Kante, und darunter schaut der Rahmen heraus.
    k.bei(lage(0, O - 0.1, -0.02, 0, 0, R), () => k.bei(lage(0, -b / 2 + 0.1, 0), () => k.drehkoerper([[0.02, 0], [0.13, 0.06], [0.15, b / 2 - 0.1], [0.13, b - 0.26], [0.02, b - 0.2]], 8, { ...DECKE, linie: 1.2 })));
    k.bei(lage(0, U, 0.012), () => { for (const x of [-0.5, 0.5]) k.blatt(kreis(0.05, 8).map(([p, q]): P2 => [p + x, q + 0.12]), { farbe: FARBE.holzTief, linie: 0.8 }); });
  }));
}

/** Eine weiche Linie durch alle Punkte. */
function glatt(p: readonly P2[]): P2[] {
  const an = (i: number): P2 => p[Math.max(0, Math.min(p.length - 1, i))]!;
  return p.slice(0, -1).flatMap((_, i) => [0, 1, 2, 3].map((j): P2 => {
    const t = j / 4, [a, b, c, d] = [an(i - 1), an(i), an(i + 1), an(i + 2)], q = (e: 0 | 1): number => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t);
    return [q(0), q(1)];
  })).concat([p[p.length - 1]!]);
}
/** Ein Band um diese Linie, nach jeder Seite `halb` breit. */
function band(p: readonly P2[], halb: number): P2[] {
  const seite = (s: number): P2[] => p.map(([x, y], i): P2 => { const [a, b] = [p[Math.max(0, i - 1)]!, p[Math.min(p.length - 1, i + 1)]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x - (s * halb * (b[1] - a[1])) / l, y + (s * halb * (b[0] - a[0])) / l]; });
  return [...seite(-1), ...seite(1).reverse()];
}
