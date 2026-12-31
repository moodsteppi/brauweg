/**
 * Das Herz von Tropfstadt: der leuchtende Stein in seiner Maschine, das Wasserrad mit Rinne und Pumpwerk, der Brunnen, das Rathaus aus einer halben Quietscheente und über allem der
 * Abfluss. Was stillsteht, baut `baueMarkt`; was sich dreht, fährt oder schwimmt, hängt an Gelenken (`Getriebe`).
 */
import type { Bone, Matrix4 } from 'three';

import { ABFLUSS, AUFZUG, BAUPLAETZE, BRUNNEN, KANAL, KANALWASSER, PFLASTER, RINNE, STEINPLATZ, TORHOEHE, WASSERRAD } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { FLECK, lage, wuerfel, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis } from '../formen';
import { glueht, HIMMEL, HOLZ, KUPFER, papp, R, schatten, STAHL, STEINLICHT, WARM } from './bau';

const P = PFLASTER, ST = STEINPLATZ, BR = BRUNNEN, RAD = WASSERRAD, platz = (id: string) => BAUPLAETZE.find((p) => p.id === id)!;
/** z zeigt von `a` nach `b`. */
const entlang = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): Matrix4 => lage(a.x, a.y, a.z, Math.atan2(b.x - a.x, b.z - a.z), Math.atan2(a.y - b.y, Math.hypot(b.x - a.x, b.z - a.z)));
const zahnrad = (r: number, n: number): P2[] => Array.from({ length: n * 4 }, (_, i): P2 => { const w = ((i + 0.5) / (n * 4)) * 2 * Math.PI, q = i % 4 < 2 ? r : r * 0.82; return [Math.cos(w) * q, Math.sin(w) * q]; });

export function baueMarkt(k: Bastler, fein: boolean): void {
  steinmaschine(k, fein); radgestell(k); brunnen(k, fein); pumpwerk(k); rathaus(k, fein); abfluss(k, fein);
}

// ---------------------------------------------------------------- Der Stein

function steinmaschine(k: Bastler, fein: boolean): void {
  const n = fein ? 26 : 16;
  k.bei(lage(ST.x, 0, ST.z), () => {
    // Zwei Deckel von Marmeladengläsern als Stufen.
    const [[r1, y1], [r2, y2]] = ST.stufen;
    schatten(k, 0, P, 0, r1 + 0.5, r1 + 0.5, 0.45, FLECK.rund);
    k.stueck(() => k.drehkoerper([[r1, P], [r1, y1 - 0.05], [r1 - 0.05, y1], [r2 - 0.1, y1]], n, papp('#c2604f', 1.4)));
    k.stueck(() => k.drehkoerper([[r2, y1], [r2, y2 - 0.05], [r2 - 0.05, y2], [0, y2]], n, papp('#e9dcc2', 1.4)));
    for (let i = 0; i < n; i++) { const w = ((i + 0.5) / n) * 2 * Math.PI; k.linie([Math.cos(w) * r1 * 1.003, P + 0.03, Math.sin(w) * r1 * 1.003], [Math.cos(w) * r1 * 1.003, y1 - 0.06, Math.sin(w) * r1 * 1.003], 1.2, '#7a3040'); }
    // Der Sockel: eine Fassung vom Raumschiff, darum sechs Lagen Kupferdraht.
    k.stueck(() => k.drehkoerper([[0.94, y2], [0.94, y2 + 0.16], [0.7, y2 + 0.24], [0.7, y2 + 0.94], [0.9, y2 + 1], [0.86, y2 + 1.14], [0.42, y2 + 1.2], [0.3, y2 + 1.05]], fein ? 14 : 10, papp('#8f86ad', 1.4)));
    for (let i = 0; i < 5; i++) k.stueck(() => k.drehkoerper([[0.72, y2 + 0.26 + i * 0.13], [0.8, y2 + 0.29 + i * 0.13], [0.8, y2 + 0.35 + i * 0.13], [0.72, y2 + 0.38 + i * 0.13]], fein ? 14 : 10, { ...KUPFER, farbe: i % 2 ? '#d08a55' : '#e0a066', linie: 0.8 }));
    for (let i = 0; i < 10; i++) { const w = (i / 10) * 2 * Math.PI; k.bei(lage(Math.sin(w) * 0.95, y2 + 0.08, Math.cos(w) * 0.95, w), () => k.blatt(kreis(0.05, 6), glueht(i % 2 ? STEINLICHT : '#ff9ed2', 1.1))); }
    // Vier Klauen aus Löffelstielen halten ihn, oben ein Ring, von dem die Kabel abgehen.
    for (let i = 0; i < 4; i++) k.stueck(() => k.bei(lage(0, 0, 0, i * R + 0.4), () => {
      k.schlauch([[0, y2 + 0.9, 0.8], [0, y2 + 1.4, 1.02], [0, 3, 1.05], [0, 3.9, 0.86], [0, 4.5, 0.5]], (t) => 0.1 - 0.045 * t, 6, STAHL);
      k.bei(lage(0, 2.66, 0.9, 0, 0.1), () => k.quader(0.16, 0.34, 0.2, papp('#6d6780', 1))); k.bei(lage(0, 2.9, 1.17), () => k.blatt(kreis(0.045, 6), glueht('#ffd98a', 1.1)));
    }));
    k.stueck(() => k.drehkoerper([[0.56, 4.42], [0.62, 4.5], [0.56, 4.6], [0.4, 4.62], [0.4, 4.44], [0.56, 4.42]], fein ? 14 : 10, papp('#8f86ad', 1.3)));
    for (let i = 0; i < 6; i++) { const w = (i / 6) * 2 * Math.PI + 0.3; k.stueck(() => k.schlauch([[Math.cos(w) * 0.5, 4.56, Math.sin(w) * 0.5], [Math.cos(w) * 0.44, 4.95, Math.sin(w) * 0.44], [Math.cos(w) * 0.12, 5.24, Math.sin(w) * 0.12], [0, 5.3, 0]], 0.035, 5, papp(['#c8483a', '#eab04a', '#5f8fae'][i % 3]!, 0.7))); }
    // Zwei dicke Kabel laufen am Boden davon: eins zum Pumpwerk, eins unter die Terrasse.
    k.stueck(() => k.schlauch([[-0.75, y2 + 0.5, -0.5], [-1.2, 1.2, -0.9], [-1.75, 0.68, -1.3], [-2.2, P + 0.06, -1.9], [-3, P + 0.05, -3.4], [-3.4, P + 0.05, -5.8]], 0.05, 5, papp('#3a3350', 0.8)));
    k.stueck(() => k.schlauch([[-0.6, y2 + 0.5, 0.7], [-1.1, 1.2, 1.2], [-1.5, 0.66, 1.6], [-1.9, P + 0.06, 2.2], [-3.6, P + 0.05, 3.6], [-4.8, P + 0.05, 5.5]], 0.05, 5, papp('#3a3350', 0.8)));
    // Ein Pult mit Zeigern: Hier steht immer ein Glimmer und passt auf.
    k.stueck(() => k.bei(lage(-1.18, y2, 0.25, -R + 0.2), () => {
      k.quader(0.62, 0.5, 0.26, papp('#8f86ad', 1.2), 0.01);
      k.bei(lage(0, 0.5, 0.02, 0, -0.7), () => { k.blatt(kasten(0.62, 0.4), papp('#3f3a5c', 1.2), [], 0.06); k.blatt(kreis(0.11, 10).map(([x, y]): P2 => [x - 0.16, y]), { farbe: '#fdf3e0', licht: [0.1, 0.6], linie: 0.9 }, [], 0.07); k.linie([-0.16, 0, 0.08], [-0.1, 0.07, 0.08], 1.2, '#c8483a'); for (let i = 0; i < 4; i++) k.blatt(kreis(0.035, 6).map(([x, y]): P2 => [x + 0.06 + (i % 2) * 0.13, y + (i < 2 ? 0.07 : -0.06)]), glueht(['#ff6b5e', '#ffd98a', STEINLICHT, '#ff9ed2'][i]!, 1.1), [], 0.07); });
    }));
    k.bei(lage(0, 3.1, 0), () => { for (const w of [0, R]) k.bei(lage(0, 0, 0, w), () => k.fleck(FLECK.schein, 2.6, 2.4, STEINLICHT, 0.02, 0.3)); });
    k.bei(lage(0, y2 + 0.02, 0, 0, -R), () => k.fleck(FLECK.schein, 2, 2, STEINLICHT, 0, 0.3));
  });
}

// ---------------------------------------------------------------- Rad und Rinne

function radgestell(k: Bastler): void {
  // Zwei Böcke aus Bleistiften tragen die Achse.
  for (const s of [-1, 1]) for (const q of [-1, 1]) k.stueck(() => {
    const z = RAD.z + s * 0.52;
    k.schlauch([[RAD.x + q * 0.95, 0.02, z], [RAD.x + q * 0.06, RAD.y + 0.12, z]], 0.075, 6, papp(q > 0 ? '#eab04a' : '#e2694f', 1));
    k.bei(lage(RAD.x + q * 0.95, 0, z), () => k.drehkoerper([[0.17, 0], [0.17, 0.12], [0.1, 0.16]], 7, papp('#6d6780')));
  });
  k.stueck(() => k.schlauch([[RAD.x, RAD.y, RAD.z - 0.62], [RAD.x, RAD.y, -6.86]], 0.07, 7, STAHL));
  // Die Rinne: ein Trinkhalm, längs aufgeschnitten.
  const a = RINNE.von, b = RINNE.nach, l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) + 0.35;
  k.stueck(() => k.bei(entlang(a, b), () => {
    const profil = [[-0.24, 0.17], [-0.2, 0.02], [-0.1, -0.08], [0.1, -0.08], [0.2, 0.02], [0.24, 0.17]] as const;
    for (let i = 0; i + 1 < profil.length; i++) {
      const [x0, y0] = profil[i]!, [x1, y1] = profil[i + 1]!, w = Math.hypot(x1 - x0, y1 - y0);
      k.bei(lage((x0 + x1) / 2, (y0 + y1) / 2, l / 2 - 0.35, 0, 0, Math.atan2(y1 - y0, x1 - x0)).multiply(lage(0, 0, 0, 0, -R)), () => k.blatt(kasten(w, l), { farbe: i % 2 ? '#f4efe6' : '#e2694f' }));
    }
    for (const x of [-0.24, 0.24]) k.linie([x, 0.17, -0.35], [x, 0.17, l - 0.35], 1.6);
  }));
}

// ---------------------------------------------------------------- Brunnen und Pumpwerk

function brunnen(k: Bastler, fein: boolean): void {
  const n = fein ? 22 : 14;
  k.bei(lage(BR.x, 0, BR.z), () => {
    schatten(k, 0, P, 0, BR.r + 0.4, BR.r + 0.4, 0.4, FLECK.rund);
    // Das Becken ist der Deckel einer Cremedose, außen mit Fliesenstücken beklebt.
    k.stueck(() => k.drehkoerper([[BR.r, P], [BR.r, BR.y - 0.06], [BR.r - 0.04, BR.y], [BR.r - 0.2, BR.y], [BR.r - 0.24, BR.y - 0.05], [BR.r - 0.26, 0.42], [0.2, 0.42]], n, papp('#e6eef2', 1.4)));
    for (let i = 0; i < n; i++) { const w = ((i + 0.5) / n) * 2 * Math.PI; k.bei(lage(Math.sin(w) * (BR.r + 0.006), 0.53, Math.cos(w) * (BR.r + 0.006), w), () => k.blatt([[-0.13, -0.15], [0.12, -0.14], [0.13, 0.13], [-0.11, 0.15]], { farbe: ['#7fb7c9', '#5f8fae', '#b9d6de', '#eab04a'][i % 4]!, linie: 0.7 })); }
    // Die Säule: eine Garnrolle, eine Murmel, eine Mutter und oben eine Schale aus einem Kronkorken.
    k.stueck(() => k.drehkoerper([[0.34, 0.42], [0.34, 0.8], [0.2, 0.86], [0.2, 1.3], [0.3, 1.36], [0.3, 1.46], [0.12, 1.5]], 10, papp('#d9a566', 1.2)));
    k.stueck(() => k.drehkoerper([[0.21, 0.88], [0.25, 0.92], [0.25, 1.24], [0.21, 1.28]], 10, { farbe: '#c2604f', muster: 'welle', linie: 0.9 }));
    k.stueck(() => k.drehkoerper([[0.1, 1.48], [0.5, 1.62], [0.6, 1.76], [0.55, 1.77], [0.45, 1.68], [0, 1.64]], fein ? 16 : 11, papp('#eab04a', 1.2)));
    k.stueck(() => k.bei(lage(0, 1.98, 0), () => k.kugel(0.24, 10, { farbe: '#8fd0e0', linie: 1.2, licht: [0.1, 0.35] })));
    k.stueck(() => k.bei(lage(0, 2.16, 0), () => k.drehkoerper([[0.11, 0], [0.11, 0.1], [0.06, 0.14], [0.05, 0.3]], 6, STAHL)));
  });
  // Von der Pumpe her kommt das Wasser in einem Knickhalm.
  const w = platz('pumpwerk');
  k.stueck(() => k.schlauch([[w.x + 1.1, 3.05, w.z + 0.3], [w.x + 1.4, 3.6, w.z + 0.6], [w.x + 2, 3.75, -6], [13, 3.75, -2.2], [13.5, 3.62, -0.5], [13.6, 3.2, 0.2], [13.6, 2.4, 0.4]], 0.1, 7, papp('#f4efe6', 1.1)));
  for (const [x, y, z] of [[w.x + 1.7, 3.7, -6.7], [12, 3.75, -3.9], [13.3, 3.68, -1.3]] as const) k.stueck(() => k.bei(lage(x, y, z), () => k.kugel(0.13, 7, papp('#e2694f', 0.9))));
}
function pumpwerk(k: Bastler): void {
  const w = platz('pumpwerk'), h = w.h, z = wuerfel(99);
  schatten(k, w.x, P, w.z + 0.1, w.b / 2 + 0.4, w.t / 2 + 0.4);
  k.bei(lage(w.x, w.y0, w.z), () => {
    // Eine Keksdose, Rand oben umgebördelt; vorn ein Rohrlager für die Achse des Rads.
    k.stueck(() => {
      k.quader(w.b, h, w.t, papp('#6f95a8', 1.6), 0.015, z);
      for (const y of [0.12, h - 0.16]) k.bei(lage(0, y, 0), () => k.quader(w.b + 0.08, 0.12, w.t + 0.08, papp('#a9b3bd', 1.2)));
      for (const s of [-1, 1]) for (const y of [0.45, 1.3, 2.1]) k.bei(lage(s * 1.12, y, w.t / 2 + 0.01), () => k.blatt(kreis(0.06, 6), papp('#dfe6ea', 0.9)));
    });
    k.stueck(() => k.bei(lage(0, RAD.y - w.y0, w.t / 2 + 0.03), () => { k.blatt(kreis(0.34, 14), papp('#a9b3bd', 1.4)); k.blatt(kreis(0.2, 12), papp('#4d4668', 1), [], 0.02); }));
    // Tür, Fenster, Anzeige.
    k.bei(lage(0.86, 0, w.t / 2 + 0.012), () => { k.blatt([[-0.26, 0], [0.26, 0], [0.26, 0.9], [0.14, 1.06], [-0.14, 1.06], [-0.26, 0.9]], { ...HOLZ, farbe: '#c97a52' }); k.blatt(kreis(0.03, 5).map(([a, b]): P2 => [a - 0.17, b + 0.5]), { farbe: '#fdf3e0' }, [], 0.01); });
    k.bei(lage(-0.8, 0.95, w.t / 2 + 0.012), () => { k.blatt(kreis(0.36, 14), papp('#fdf3e0', 1.4)); k.blatt(kreis(0.29, 14), { farbe: '#fff7df', licht: [0.1, 0.7] }, [], 0.01); for (let i = 0; i < 7; i++) { const g = Math.PI * (1.15 - (i / 6) * 1.3); k.linie([Math.cos(g) * 0.23, Math.sin(g) * 0.23, 0.02], [Math.cos(g) * 0.28, Math.sin(g) * 0.28, 0.02], 1.2, i > 4 ? '#c8483a' : '#2d2a32'); } });
    // Auf dem Dach ein Flansch: Hier geht der Halm zum Brunnen ab.
    k.stueck(() => k.bei(lage(1.1, h, 0.3), () => k.drehkoerper([[0.24, 0], [0.24, 0.06], [0.14, 0.1], [0.14, 0.2]], 9, STAHL)));
  });
}

// ---------------------------------------------------------------- Rathaus und Abfluss

function rathaus(k: Bastler, fein: boolean): void {
  const p = platz('rathaus'), n = fein ? 24 : 15, gelb = papp('#f4c63d', 1.6), orange = papp('#ec7f3a', 1.3);
  k.bei(lage(p.x, p.y0, p.z), () => {
    k.stueck(() => k.drehkoerper([[1.98, 0], [2, 0.5], [1.94, 1.3], [1.7, 2.1], [1.25, 2.7], [0.7, 3.02], [0, 3.1]], n, gelb));
    // Der Bürzel schaut nach hinten hinaus, links und rechts die Flügel mit Fenstern darin.
    for (const s of [-1, 1]) k.stueck(() => k.bei(lage(s * 1.78, 1.25, 0.1, s * R, -0.14), () => { k.blatt([[-0.85, 0.35], [-0.6, -0.35], [0, -0.62], [0.7, -0.4], [0.95, 0.1], [0.5, 0.5], [-0.3, 0.6]], { ...papp('#e8b52c', 1.5) }, [], 0.18); for (const x of [-0.35, 0.2]) k.bei(lage(x, 0, 0.19), () => fensterchen(k, 0.17, WARM)); }));
    // Der Kopf mit dem Schnabel als Vordach, die Augen sind Fenster.
    k.stueck(() => {
      k.bei(lage(0, 3.62, 0.42), () => k.kugel(1.12, fein ? 18 : 12, gelb));
      k.bei(lage(0, 3.42, 1.36), () => { k.haut([[[-0.5, 0, 0], [0, 0.26, 0], [0.5, 0, 0], [0, -0.1, 0]], [[-0.44, 0.02, 0.4], [0, 0.18, 0.42], [0.44, 0.02, 0.4], [0, -0.06, 0.42]], [[-0.18, 0.08, 0.68], [0, 0.12, 0.7], [0.18, 0.08, 0.68], [0, 0.02, 0.7]]], orange, -1); k.haut([[[-0.4, -0.12, 0], [0, 0, 0], [0.4, -0.12, 0], [0, -0.28, 0]], [[-0.24, -0.1, 0.4], [0, -0.04, 0.42], [0.24, -0.1, 0.4], [0, -0.2, 0.42]]], papp('#d96a2c', 1.1), -1); });
    });
    for (const s of [-1, 1]) k.bei(lage(s * 0.52, 3.98, 1.33, s * 0.44, -0.32), () => { k.blatt(kreis(0.23, 12), { farbe: '#2d2540', linie: 1.4 }, [], 0.03); k.blatt(kreis(0.085, 8).map(([a, b]): P2 => [a + 0.06, b + 0.08]), glueht('#fff2c8', 1.2), [], 0.045); k.blatt(kreis(0.04, 6).map(([a, b]): P2 => [a - 0.08, b - 0.07]), glueht('#fff2c8', 0.9), [], 0.045); });
    // Portal: ein Reißverschluss als Rahmen, davor zwei Stufen, darüber eine Uhr.
    k.bei(lage(0, 0, 1.97, 0, -0.02), () => {
      const bogen = (r: number, h: number): P2[] => [[r, 0], [r, h], ...Array.from({ length: 7 }, (_, i): P2 => { const w = ((i + 0.5) / 7) * Math.PI; return [Math.cos(w) * r, h + Math.sin(w) * r]; }), [-r, h], [-r, 0]];
      k.blatt(bogen(0.56, 0.95), papp('#dfe6ea', 1.4), [], 0.04); k.blatt(bogen(0.42, 0.95), { farbe: '#ffcf83', licht: [0.12, 0.75], linie: 1.2 }, [], 0.05); k.linie([0, 0, 0.06], [0, 1.36, 0.06], 1.6);
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.blatt(kasten(0.07, 0.05).map(([a, b]): P2 => [a + s * 0.49, b + 0.1 + i * 0.1]), { farbe: '#4d4668' }, [], 0.05);
      k.bei(lage(0, 1.98, -0.16, 0, -0.3), () => { k.blatt(kreis(0.3, 14), papp('#fdf3e0', 1.5), [], 0.05); for (let i = 0; i < 12; i += 3) { const w = (i / 12) * 2 * Math.PI; k.linie([Math.cos(w) * 0.22, Math.sin(w) * 0.22, 0.06], [Math.cos(w) * 0.27, Math.sin(w) * 0.27, 0.06], 1.4); } });
    });
    k.stueck(() => { k.bei(lage(0, 0, 2.2), () => k.quader(1.5, 0.12, 0.6, papp('#e9dcc2', 1.2))); });
    for (const w of [-1.1, -0.72, 0.72, 1.1]) k.bei(lage(Math.sin(w) * 1.86, 1.42, Math.cos(w) * 1.86, w, -0.16), () => fensterchen(k, 0.24, WARM, 0.06));
    // Auf dem Kopf die Fahne mit dem Tropfen.
    k.stueck(() => { k.linie([0, 4.7, 0.42], [0, 5.9, 0.42], 4, '#e6c594'); k.bei(lage(0.02, 5.5, 0.42, 0.3), () => { k.blatt([[0, -0.2], [0.75, -0.12], [0.55, 0.08], [0.78, 0.3], [0, 0.34]], { farbe: '#5f8fae', muster: 'stoff', linie: 1.1 }); k.blatt([[0.24, -0.02], [0.34, 0], [0.36, 0.08], [0.29, 0.24], [0.2, 0.08]], { farbe: '#dff4ff' }, [], 0.01); }); });
  });
}
export function fensterchen(k: Bastler, r: number, farbe: string, vor = 0.01): void {
  k.blatt(kreis(r * 1.25, 10), papp('#7a5636', 1), [], vor); k.blatt(kreis(r, 10), glueht(farbe, 0.85), [], vor + 0.012);
  k.linie([0, -r, vor + 0.02], [0, r, vor + 0.02], 1.3, '#5a3b2a'); k.linie([-r, 0, vor + 0.02], [r, 0, vor + 0.02], 1.3, '#5a3b2a');
}
function abfluss(k: Bastler, fein: boolean): void {
  const n = fein ? 32 : 20, r = ABFLUSS.r;
  k.bei(lage(ABFLUSS.x, ABFLUSS.y, ABFLUSS.z), () => {
    // Chromring, der ein Stück herabhängt; hier leckt die Dichtung.
    k.stueck(() => k.drehkoerper([[r - 0.28, 0.5], [r - 0.28, -0.34], [r - 0.2, -0.42], [r + 0.06, -0.42], [r + 0.14, -0.3], [r + 0.14, -0.05], [r + 0.5, 0.02], [r + 0.52, 0.2]], n, papp('#cfdbe4', 1.8)));
    k.stueck(() => k.drehkoerper([[r + 0.16, -0.24], [r + 0.24, -0.2], [r + 0.24, -0.06], [r + 0.16, -0.04]], n, papp('#c2604f', 1)));
    k.bei(lage(0, 0.1, 0, 0, R), () => k.blatt(kreis(r - 0.27, n), { farbe: HIMMEL, licht: [0.95, 0] }));
    // Das Kreuz des Siebs.
    for (let i = 0; i < 3; i++) k.bei(lage(0, -0.22, 0, (i / 3) * Math.PI), () => k.quader((r - 0.27) * 2, 0.22, 0.17, papp('#8fa0b4', 1.4)));
    k.stueck(() => k.drehkoerper([[0, -0.3], [0.42, -0.28], [0.46, -0.1], [0.4, 0.04]], 14, papp('#a9b9c8', 1.3)));
    k.bei(lage(0, -0.44, 0, 0, R), () => k.fleck(FLECK.schein, 4.4, 4.4, '#cfeaff', 0.5, 0));
  });
}

// ---------------------------------------------------------------- Was sich bewegt

export const BOOTE = [{ von: -7.7, bis: -4.4, zeit: 13 }, { von: -1.9, bis: 3.4, zeit: 19 }] as const;
export interface Antrieb { zeit: number; /** So weit hat sich das Rad gedreht, in Bogenmaß. */ rad: number; deck: number; /** Je Boot, wo es gerade ist und wohin es fährt. */ boote: readonly { x: number; hin: 1 | -1; dreh: number }[] }
/** Alle beweglichen Teile an einem Bastler: drei Zeichenaufrufe zusammen. */
export class Getriebe {
  private readonly rad: Bone; private readonly stein: Bone; private readonly ringe: Bone[]; private readonly deck: Bone; private readonly seil: Bone; private readonly boote: Bone[]; private readonly raeder: { b: Bone; x: number; y: number; z: number; tempo: number }[] = []; private readonly kolben: Bone; private readonly zeiger: Bone;
  constructor(k: Bastler, fein: boolean) {
    const g = (n: string): Bone => k.gelenk(n), n = fein ? 22 : 14;
    this.rad = g('rad');
    k.an(this.rad, () => {
      for (const s of [-1, 1]) k.bei(lage(0, 0, s * 0.3), () => k.blatt(kreis(RAD.r - 0.1, n), { farbe: '#d9a566', muster: 'dielen', linie: 1.5 }, [kreis(RAD.r - 0.36, n)]));
      for (let i = 0; i < 12; i++) k.bei(lage(0, 0, 0, 0, 0, (i / 12) * 2 * Math.PI), () => {
        // Schaufeln aus halben Kronkorken, abwechselnd zwei Farben.
        k.stueck(() => k.bei(lage(RAD.r - 0.2, 0, 0), () => { k.haut([[[-0.2, 0.06, -0.38], [0.02, -0.08, -0.38], [0.2, 0.08, -0.38], [0.02, -0.02, -0.38]], [[-0.2, 0.06, 0.38], [0.02, -0.08, 0.38], [0.2, 0.08, 0.38], [0.02, -0.02, 0.38]]], papp(i % 2 ? '#c2604f' : '#7fb7c9', 1), -1); }));
        if (i % 2 === 0) for (const s of [-1, 1]) k.bei(lage(RAD.r * 0.44, -0.035, s * 0.3), () => k.quader(RAD.r * 0.86, 0.07, 0.05, { ...HOLZ, linie: 0.9 }));
      });
      k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0, -0.46], [0.24, -0.44], [0.27, 0], [0.24, 0.44], [0, 0.46]], 10, { farbe: '#c9975f', muster: 'flausch', linie: 1.2 }));
    });
    this.stein = g('stein');
    k.an(this.stein, () => k.stueck(() => {
      k.drehkoerper([[0, -1.02], [0.44, -0.42], [0.5, 0.24], [0.26, 0.86], [0, 1.08]], 6, { farbe: '#a9ffe6', linie: 1.6, linienfarbe: '#2c7f78', licht: [0.5, 0.8] }, 0.9);
      for (let i = 0; i < 6; i++) { const w = -(i / 6) * 2 * Math.PI, a = (r: number, y: number): [number, number, number] => [Math.cos(w) * r, y, Math.sin(w) * r]; k.linie(a(0.445, -0.42), a(0.505, 0.24), 1.5, '#e9fff8'); k.linie(a(0.505, 0.24), a(0.262, 0.86), 1.5, '#e9fff8'); k.linie(a(0.445, -0.42), [0, -1.02, 0], 1, '#3fb8a4'); }
      for (const [w, y, s] of [[0.5, -0.75, 0.5], [2.6, -0.8, 0.42], [4.4, 0.72, 0.34]] as const) k.bei(lage(Math.cos(w) * 0.42, y, Math.sin(w) * 0.42, -w, 0, -0.5), () => k.drehkoerper([[0, -0.36 * s], [0.2 * s, 0], [0, 0.7 * s]], 5, { farbe: '#d6fff2', linie: 1, linienfarbe: '#2c7f78', licht: [0.5, 0.9] }, 0.9));
    }));
    this.ringe = [0, 1].map((i) => { const b = g(`ring${i}`); k.an(b, () => { k.stueck(() => k.drehkoerper([[0.9 - i * 0.14, -0.045], [0.97 - i * 0.14, -0.03], [0.97 - i * 0.14, 0.03], [0.9 - i * 0.14, 0.045], [0.9 - i * 0.14, -0.045]], fein ? 24 : 16, i ? KUPFER : STAHL)); for (let q = 0; q < 4; q++) { const w = (q / 4) * 2 * Math.PI; k.bei(lage(Math.cos(w) * (0.94 - i * 0.14), 0, Math.sin(w) * (0.94 - i * 0.14)), () => k.kugel(0.075, 6, glueht(i ? '#ffd98a' : STEINLICHT, 1.2, 0.8))); } }); return b; });
    this.deck = g('deck'); this.seil = g('seil');
    k.an(this.deck, () => k.stueck(() => {
      k.drehkoerper([[AUFZUG.r + 0.03, -0.13], [AUFZUG.r + 0.05, -0.02], [AUFZUG.r, 0], [0, 0]], 14, papp('#c8483a', 1.4)); k.drehkoerper([[0, -0.13], [AUFZUG.r + 0.03, -0.13]], 14, papp('#8a2f2a', 0));
      k.bei(lage(0, 0.006, 0, 0, -R), () => k.blatt(kreis(0.2, 5), { farbe: '#fdf3e0', linie: 0.9 }));
      for (const s of [-1, 1]) k.linie([s * AUFZUG.r, 0, 0], [s * 0.6, 0.4, 0], 2.2, '#e6c594');
    }));
    k.an(this.seil, () => { for (const s of [-1, 1]) k.linie([s * 0.6, 0, 0], [s * 0.6, 1, 0], 2.2, '#e6c594'); });
    this.boote = BOOTE.map((_, i) => { const b = g(`boot${i}`); k.an(b, () => boot(k, i)); return b; });
    // Zahnräder am Pumpwerk, die das Wasserrad antreibt.
    const w = platz('pumpwerk');
    for (const [r, x, y, zaehne, farbe, tempo] of [[0.5, 0, RAD.y, 12, '#eab04a', 1], [0.34, 0.78, RAD.y + 0.3, 8, '#c2604f', -1.5], [0.42, -0.86, RAD.y + 0.22, 10, '#a9b3bd', -1.2]] as const) {
      const b = g('zahn');
      this.raeder.push({ b, x: w.x + x, y, z: w.z + w.t / 2 + 0.1, tempo });
      k.an(b, () => { k.blatt(zahnrad(r, zaehne), papp(farbe, 1.3), [kreis(r * 0.45, 8)]); for (let i = 0; i < 3; i++) { const q = (i / 3) * Math.PI; k.linie([Math.cos(q) * r * 0.5, Math.sin(q) * r * 0.5, 0], [-Math.cos(q) * r * 0.5, -Math.sin(q) * r * 0.5, 0], 5, farbe); } });
    }
    this.kolben = g('kolben');
    k.an(this.kolben, () => { k.drehkoerper([[0.05, 0], [0.05, 0.9]], 6, STAHL); k.bei(lage(0, 0.9, 0), () => k.drehkoerper([[0.2, 0], [0.22, 0.06], [0.2, 0.14], [0, 0.16]], 9, papp('#c8483a', 1.1))); });
    this.zeiger = g('zeiger');
    k.an(this.zeiger, () => k.linie([0, -0.04, 0], [0, 0.23, 0], 3, '#c8483a'));
  }
  stelle(a: Antrieb, druck: number): void {
    const { zeit } = a, setze = (b: Bone, m: Matrix4): void => { b.matrix.copy(m); b.matrixWorldNeedsUpdate = true; };
    setze(this.rad, lage(RAD.x, RAD.y, RAD.z, 0, 0, -a.rad));
    setze(this.stein, lage(ST.x, 3.12 + Math.sin(zeit * 1.1) * 0.06, ST.z, zeit * 0.35));
    this.ringe.forEach((b, i) => setze(b, lage(ST.x, 3.1, ST.z, zeit * (i ? -0.7 : 0.5), i ? 0.5 + Math.sin(zeit * 0.6) * 0.5 : 0.35, zeit * (i ? 0.9 : 0.3))));
    // Eine Spur über dem Pflaster, auf dem er unten steht.
    setze(this.deck, lage(AUFZUG.x, a.deck + 0.014, AUFZUG.z));
    setze(this.seil, lage(AUFZUG.x, a.deck + 0.4, AUFZUG.z).scale({ x: 1, y: TORHOEHE + 1.1 - a.deck, z: 1 } as never));
    a.boote.forEach((l, i) => setze(this.boote[i]!, lage(l.x, KANALWASSER + Math.sin(zeit * 1.7 + i * 2) * 0.02, (KANAL.z0 + KANAL.z1) / 2, l.dreh, Math.sin(zeit * 1.3 + i) * 0.03, Math.sin(zeit * 1.9 + i) * 0.05)));
    for (const r of this.raeder) setze(r.b, lage(r.x, r.y, r.z, 0, 0, a.rad * r.tempo));
    const w = platz('pumpwerk');
    setze(this.kolben, lage(w.x - 0.7, w.y0 + w.h - 0.6 + Math.abs(Math.sin(a.rad * 1.5)) * 0.45, w.z - 0.2));
    setze(this.zeiger, lage(w.x - 0.8, w.y0 + 0.95, w.z + w.t / 2 + 0.04, 0, 0, 1.1 - druck * 2.2 + Math.sin(zeit * 9) * 0.03));
  }
}
/** Gondel aus einem Flaschendeckel: vorn hochgezogen, eine Laterne am Bug, ein Kissen darin. Sie fährt nach +x. */
function boot(k: Bastler, nr: number): void {
  const farbe = nr ? '#5f8fae' : '#c2604f';
  k.stueck(() => {
    k.drehkoerper([[0.3, -0.12], [0.43, 0], [0.46, 0.14], [0.41, 0.15], [0.36, 0.03], [0, 0]], 12, papp(farbe, 1.3));
    for (const s of [-1, 1]) k.schlauch([[s * 0.42, 0.1, 0], [s * 0.56, 0.3, 0], [s * 0.52, 0.5, 0]], (t) => 0.05 - 0.02 * t, 5, papp('#eab04a', 0.9));
    k.bei(lage(-0.1, 0.03, 0), () => k.quader(0.34, 0.09, 0.44, { farbe: '#f0e3c4', muster: 'stoff', linie: 0.9 }));
  });
  k.bei(lage(0.52, 0.42, 0), () => k.kugel(0.065, 6, glueht(WARM, 1.2, 0.7)));
  k.bei(lage(0.52, 0.42, 0, R), () => k.fleck(FLECK.schein, 0.4, 0.4, WARM, 0, 0.4));
  k.bei(lage(0, -0.02, 0, 0, -R), () => k.fleck(FLECK.rund, 0.62, 0.55, '#0c0a1c', 0.35, 0));
}
