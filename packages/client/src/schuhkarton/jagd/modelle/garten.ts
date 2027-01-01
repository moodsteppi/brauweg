/**
 * Draußen: der Vorgarten zwischen Haus und Zaun. Wer aus einem Ausgang kommt, steht hier und ist noch nicht frei; das ist er hinter einem
 * der drei Tore. Die Strecke für den Flitzer und ihre Schranke stehen in autobahn.ts. Alles, woran man stößt, kommt mit seinen Maßen aus dem Kern (jagd/grund.ts). Die dicken Hecken, die Büsche
 * und der Boden unter dem hohen Gras stehen in gruenzeug.ts, das Gras selbst in gras.ts. Die Apfelbäume im Garten sind zum Verstecken da: ein dicker Stamm, darüber die Krone.
 */
import { INNEN, LUKENSCHACHT } from '@brauweg/schuhkarton-kern/jagd/arena';
import { ROLLTOR } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { AUTOTOR, zurFahrlinie } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { BAD } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { AUSSENWAND, BAECHE, GARAGE, GARTENTORE, GRUND, HINDERNISSE, tormitte, UMRISS, type Hindernis } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { gruenBei, GRUEN } from '@brauweg/schuhkarton-kern/jagd/gruen';

import { amBoden, FARBE, FLECK, lage, wuerfel, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { ABFLUSS, LUKE } from './ausgaenge';
import { bahnboden, gabelung, streckenstueck } from './autobahn';
import { alsUmriss, GRUBE, HOLZ, kasten, kreis, type Abteil, type Kanten, type Zufall } from './formen';
import { busch, gangboden, grasboden, heckenteil } from './gruenzeug';
import { fluchtmann } from './schilder';
import { BACHBREIT, WIESENRAND, zumBach } from './umgebung';
import { FLAECHE as WILD } from './wildgarten/feld';

const R = Math.PI / 2;
const WIESE = '#9cc381', GRAS = ['#7fae66', '#6f9f63', '#8dbb78'] as const, BLUETEN = [FARBE.creme, FARBE.senf, '#d98f8a', FARBE.terrakotta] as const;
const LATTE: Anstrich = { farbe: '#f3e3bf', muster: 'dielen', linie: 1.1 };
/** So hoch ist der Zaun ringsum. Niemand kommt darüber. */
const ZAUN = 2.5;
const von = (r: { x: number; z: number; b: number; t: number }): Kanten => ({ x0: r.x - r.b / 2, x1: r.x + r.b / 2, z0: r.z - r.t / 2, z1: r.z + r.t / 2 });

/** Ein Stück Lattenzaun längs x, vorn ist +z: spitze Latten auf zwei Querbalken. Die Balken trägt es nur auf den `seiten`, die je einer sieht. */
function zaunstueck(k: Bastler, lang: number, hoch: number, fein: boolean, seiten: readonly number[] = [1, -1]): void {
  // Der Zaun ist lang: Auf schwachen Geräten sind die Latten breiter, das spart dort fast die Hälfte.
  const n = Math.max(1, Math.round(lang / (fein ? 1.05 : 1.8))), b = lang / n, oben: P2[] = [];
  for (let i = n - 1; i >= 0; i--) { const x = -lang / 2 + i * b; oben.push([x + b - 0.05, hoch - 0.35], [x + b / 2, hoch], [x + 0.05, hoch - 0.35], ...(i ? [[x, hoch - 0.62] as P2] : [])); }
  k.bei(lage(0, 0, 0.06), () => k.platte([[-lang / 2, 0.06], [lang / 2, 0.06], ...oben], 0.12, LATTE, LATTE, { ...LATTE, linie: 0 }));
  for (const s of seiten) k.bei(lage(0, 0, s * 0.066, s > 0 ? 0 : Math.PI), () => {
    for (let i = 1; i < n; i++) k.linie([-lang / 2 + i * b, 0.06, 0], [-lang / 2 + i * b, hoch - 0.62, 0], 1.2);
    for (const y of [0.5, hoch - 1.05]) k.bei(lage(0, y, 0.05), () => k.brett(lang, 0.24, 0.1, { ...HOLZ, linie: 1 }));
  });
}
/** Von a nach b auf der Linie des Zauns, die Lücken der Tore ausgelassen. */
function zaunreihe(k: Bastler, fein: boolean, achse: 'x' | 'z', bei: number, von: number, bis: number, luecken: readonly (readonly [number, number])[], seiten?: readonly number[]): void {
  let ab = von;
  for (const [a, b] of [...luecken, [bis, bis] as const]) {
    const n = Math.max(1, Math.ceil((a - ab) / 5.4)), l = (a - ab) / n;
    for (let i = 0; i < n; i++) { const m = ab + (i + 0.5) * l; k.bei(achse === 'x' ? lage(bei, 0, m, R) : lage(m, 0, bei), () => zaunstueck(k, l, ZAUN, fein, seiten)); }
    ab = b;
  }
}

/** Ein Tor: zwei Pfosten, darüber das Fluchtschild, die Flügel stehen nach draußen offen, und auf dem Boden zeigt ein Pfeil hindurch. */
function tor(k: Bastler, fein: boolean, boden: () => void, t: (typeof GARTENTORE)[number]): void {
  const { x, z } = tormitte(t), breit = t.bis - t.von, dreh = t.achse === 'z' ? 0 : t.bei < 0 ? R : -R, pfosten: Anstrich = { farbe: FARBE.laub, muster: 'tischholz', linie: 1.5 };
  // z = 0 ist der Zaun, +z zeigt in den Garten.
  k.bei(lage(x, 0, z, dreh), () => {
    // Jeder Pfosten und jeder Flügel für sich: Wer eben hindurchrennt, hat sie oft genau zwischen sich und der Kamera, und dann werden sie durchscheinend.
    for (const s of [-1, 1]) {
      k.bei(lage(s * (breit / 2 + 0.22), 0, 0), () => k.stueck(() => { k.quader(0.44, 4.3, 0.44, pfosten); k.bei(lage(0, 4.5, 0), () => k.kugel(0.32, 9, { farbe: FARBE.senf, muster: 'stift' })); }));
      k.bei(lage(s * (breit / 2 + 0.06), 0, -0.2, s * 1.25), () => k.bei(lage(-s * (breit / 4), 0, 0), () => k.stueck(() => zaunstueck(k, breit / 2 - 0.1, 2, fein))));
    }
    k.bei(lage(0, 3.3, 0), () => k.quader(breit + 0.9, 0.24, 0.3, pfosten));
    fluchtmann(k, 0, 3.6, 0, 0, 1.6);
    boden();
  });
}

/**
 * Was zum Klettern da ist, sagt es auf dieselbe Weise: Sprossen, an denen man sich festhält, oben eine helle Kante und dazwischen Schilder,
 * auf denen es hinaufgeht. `s` ist die Seite; gebaut wird, wie man davorsteht.
 */
function griffig(k: Bastler, lang: number, tief: number, hoch: number, sprossen: boolean): void {
  const holz: Anstrich = { farbe: '#d9a566', muster: 'dielen', linie: 0 }, felder = Math.max(1, Math.round(lang / 3)), l = lang / felder;
  for (const s of [1, -1]) k.bei(lage(0, 0, s * (tief / 2), s > 0 ? 0 : Math.PI), () => {
    // Die Kante schaut fünf Zentimeter über die Hecke: Deren Oberseite ist von Hand geschnitten und liegt mal drei höher, mal drei tiefer.
    k.bei(lage(0, hoch - 0.16, 0.06), () => k.brett(lang + 0.06, 0.21, 0.12, { farbe: FARBE.senf, muster: 'stift', linie: 1.3 }));
    if (sprossen) {
      // Nur die Kanten, die man sieht: Im Garten stehen über hundert Meter davon.
      const stab = (b: number, h: number, t: number): void => { k.brett(b, h, t, holz); if (b > h) for (const y of [0, h]) k.linie([-b / 2, y, t / 2], [b / 2, y, t / 2], 1); else for (const x of [-b / 2, b / 2]) k.linie([x, 0, t / 2], [x, h, t / 2], 1); };
      for (let i = 0; i <= felder; i++) k.bei(lage(-lang / 2 + i * l, 0, 0.05), () => stab(0.13, hoch - 0.1, 0.1));
      for (let y = 0.52; y < hoch - 0.35; y += 0.6) k.bei(lage(0, y, 0.1), () => stab(lang, 0.1, 0.08));
    }
    for (let i = 0; i < Math.max(1, Math.round(lang / 4.4)); i++) {
      const n = Math.max(1, Math.round(lang / 4.4));
      k.bei(lage(-lang / 2 + ((i + 0.5) * lang) / n, 1.35, 0.17), () => {
        k.blatt(kasten(0.66, 0.78), { farbe: FARBE.creme, muster: 'papier', linie: 1.4 });
        for (const y of [-0.2, 0.04]) k.zug([[-0.19, y], [0, y + 0.18], [0.19, y]], FARBE.laubTief, 6, 0.01);
      });
    }
  });
}

function hindernis(k: Bastler, h: Hindernis, z: Zufall, ecken: number): void {
  if (h.art === 'dickhecke' || h.art === 'heckendach') { heckenteil(k, h, z, ecken > 10); return; }
  if (streckenstueck(k, h, ecken > 10)) return;
  const laengs = h.b >= h.t, lang = laengs ? h.b : h.t, tief = laengs ? h.t : h.b, dreh = laengs ? 0 : R;
  // Ohne Schatten am Fuß schwebte es: Draußen reicht die Sonne der Schattenkarte nicht hin.
  // Unter einem runden Topf ist er rund, und auf einem Stein im Bach liegt er über dem Wasser.
  k.bei(amBoden(h.x, h.rund ? 0.03 : 0.012, h.z, dreh), () => (h.rund ? k.fleck(FLECK.rund, lang / 2 + 0.45, tief / 2 + 0.45, FARBE.loch, 0.5, 0.5) : k.fleck(FLECK.kante, lang / 2 + 0.25, tief / 2 + 0.35, FARBE.loch, 0.24, 0.24)));
  k.bei(lage(h.x, 0, h.z, dreh), () => k.stueck(() => {
    switch (h.art) {
      case 'hecke': {
        // Geschnitten in Stücken, jedes in seinem Grün; obenauf ein paar Blüten.
        const n = Math.max(1, Math.round(lang / 2.4)), l = lang / n;
        for (let i = 0; i < n; i++) k.bei(lage(-lang / 2 + (i + 0.5) * l, 0, 0), () => {
          k.quader(l, h.y, tief, { farbe: GRAS[i % 3]!, muster: 'stift', gross: 2, linie: 1.3 }, 0.03, z);
          for (const s of [1, -1]) k.bei(lage(0, 0, s * (tief / 2 + 0.03), s > 0 ? 0 : Math.PI), () => { for (let j = 0; j < (ecken > 10 ? 4 : 2); j++) k.bogen((z() - 0.5) * (l - 0.5), 0.15 + z() * (h.y - 0.35), 0.13, FARBE.laubTief, 1.2, 0, Math.PI, 4); });
          for (let j = 0; j < 2; j++) k.bei(amBoden((z() - 0.5) * (l - 0.4), h.y + 0.03 + j * 0.006, (z() - 0.5) * (tief - 0.3)), () => k.blatt(kreis(0.13, 6), { farbe: BLUETEN[(i + j) % 4]!, linie: 0.8 }));
        });
        break;
      }
      case 'kasten': {
        // Eine Kiste zum Hochziehen: Die helle Kante oben sagt, wo man sich festhält.
        const holz: Anstrich = { farbe: '#c98f5a', muster: 'dielen', linie: 1.4 };
        k.quader(lang, h.y - 0.02, tief, holz);
        for (const s of [1, -1]) k.bei(lage(0, 0, s * tief / 2, s > 0 ? 0 : Math.PI), () => {
          k.bei(lage(0, h.y - 0.2, 0.03), () => k.brett(lang + 0.06, 0.19, 0.06, { farbe: FARBE.senf, muster: 'stift', linie: 1.2 }));
          for (let x = -lang / 2 + 0.2; x < lang / 2; x += 1.6) k.bei(lage(x, 0, 0.03), () => k.brett(0.2, h.y - 0.2, 0.06, { ...HOLZ, linie: 0.9 }));
        });
        k.bei(amBoden(0, h.y, 0), () => k.blatt(kasten(lang - 0.2, tief - 0.2), { farbe: '#8a6a55', muster: 'stift', linie: 1 }));
        for (let i = 0; i < lang / 0.8; i++) k.bei(amBoden((z() - 0.5) * (lang - 0.5), h.y + 0.026 + (i % 3) * 0.004, (z() - 0.5) * (tief - 0.4)), () => k.blatt(kreis(0.1 + z() * 0.05, 5), { farbe: GRAS[i % 3]!, linie: 0.8 }));
        break;
      }
      case 'zaun': { const n = Math.max(1, Math.ceil(lang / 5.4)); for (let i = 0; i < n; i++) k.bei(lage(-lang / 2 + ((i + 0.5) * lang) / n, 0, 0), () => zaunstueck(k, lang / n, h.y, ecken > 10)); break; }
      case 'rankhecke': {
        const n = Math.max(1, Math.round(lang / 2.4)), l = lang / n;
        for (let i = 0; i < n; i++) k.bei(lage(-lang / 2 + (i + 0.5) * l, 0, 0), () => {
          k.quader(l, h.y, tief, { farbe: GRAS[(i + 1) % 3]!, muster: 'stift', gross: 2, linie: 1.3 }, 0.03, z);
          for (const s of [1, -1]) k.bei(lage(0, 0, s * (tief / 2 + 0.03), s > 0 ? 0 : Math.PI), () => {
            for (let j = 0; j < (ecken > 10 ? 3 : 2); j++) k.bogen((z() - 0.5) * (l - 0.5), 0.2 + z() * (h.y - 0.6), 0.17, FARBE.laubTief, 2.2, 0.4, 2.7, 3);
            for (let j = 0; j < 3; j++) k.bei(lage((z() - 0.5) * (l - 0.5), 0.4 + z() * (h.y - 0.9), 0.01 + j * 0.006), () => k.blatt(kreis(0.14, 6), { farbe: BLUETEN[(i + j) % 4]! }));
          });
        });
        griffig(k, lang, tief, h.y, true);
        break;
      }
      case 'efeumauer': {
        k.quader(lang, h.y, tief, { farbe: '#c4b9a5', muster: 'ziegel', gross: 2, linie: 1.4 });
        for (const s of [1, -1]) k.bei(lage(0, 0, s * (tief / 2 + 0.02), s > 0 ? 0 : Math.PI), () => {
          // Dicke Ranken, an denen man hinaufkommt, und Blätter daran.
          for (let x = -lang / 2 + 0.5; x < lang / 2 - 0.2; x += 1) {
            const p: P2[] = Array.from({ length: 5 }, (_, i): P2 => [x + (z() - 0.5) * 0.4, (i / 4) * (h.y - 0.1)]);
            k.zug(p, FARBE.laubTief, 6, 0.01);
            for (const [px, py] of p.slice(1)) for (const r of ecken > 10 ? [-1, 1] : [1]) k.bei(lage(px + r * 0.18, py - 0.14, 0.03 + r * 0.004, 0, 0, r * 0.7), () => k.blatt([[0, -0.24], [0.2, 0], [0.1, 0.2], [-0.1, 0.2], [-0.2, 0]], { farbe: GRAS[Math.floor(z() * 3)]! }));
          }
        });
        griffig(k, lang, tief, h.y, false);
        break;
      }
      case 'holzstoss': {
        // Aufgestapelte Stämme, jeder so dick wie ein Kopf: Man klettert daran wie an einer Leiter.
        const n = Math.round(h.y / 0.46), dick = h.y / n;
        k.quader(lang - 0.1, h.y - 0.06, tief - dick * 0.7, { farbe: FARBE.holzTief, muster: 'dielen', linie: 0 });
        for (let i = 0; i < n; i++) for (const s of [1, -1]) k.bei(lage(-lang / 2, (i + 0.5) * dick, s * (tief / 2 - dick / 2), 0, 0, -R), () => k.drehkoerper([[0, 0], [dick / 2, 0], [dick / 2, lang], [0, lang]], ecken > 10 ? 8 : 6, { farbe: ['#b98250', '#c99463', '#ab7646'][(i + (s > 0 ? 1 : 0)) % 3]!, muster: 'dielen', linie: 1.2 }, 0.3));
        griffig(k, lang, tief, h.y, false);
        break;
      }
      case 'baum': apfelbaum(k, h.b / 2, h.y, z, ecken); break;
      case 'stein': k.drehkoerper([[h.b * 0.52, 0], [h.b * 0.5, h.y * 0.75], [h.b * 0.42, h.y], [0, h.y]], ecken > 10 ? 8 : 6, { farbe: z() < 0.5 ? '#c3c1b4' : '#b0b4ac', muster: 'stift', linie: 1.2 }, 0.5); break;
      case 'topf': {
        const r = h.b / 2;
        k.drehkoerper([[r * 0.68, 0], [r * 0.92, h.y * 0.72], [r, h.y * 0.74], [r, h.y], [r * 0.84, h.y], [r * 0.8, h.y - 0.1], [0, h.y - 0.1]], ecken > 10 ? 10 : 8, { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.2 }, 0.5);
        for (let i = 0; i < 5; i++) { const w = i * 1.257 + z(); k.bei(lage(Math.sin(w) * r * 0.4, h.y - 0.1, Math.cos(w) * r * 0.4, w, 0.5), () => k.blatt([[-0.05, 0], [0.05, 0], [0.14, 0.3], [0, 0.6], [-0.14, 0.3]], { farbe: GRAS[i % 3]!, muster: 'stift', linie: 0.9 })); }
      }
    }
  }));
}

/**
 * Ein Apfelbaum im Garten. Der Stamm ist genau so dick, wie er im Kern im Weg steht; er läuft unten in Wurzeln aus, damit man ihn als Baum erkennt, auch wenn
 * die Krone gerade durchscheinend ist. Sie sitzt so hoch, dass man darunter hindurchläuft und die Kamera den Menschen sieht.
 */
function apfelbaum(k: Bastler, r: number, hoch: number, z: Zufall, ecken: number): void {
  const n = ecken > 10 ? 8 : 6, rinde: Anstrich = { farbe: '#a87650', muster: 'dielen', linie: 1.4 }, dreh = z() * 6.28;
  k.drehkoerper([[r, 0], [r * 0.86, 0.5], [r * 0.7, hoch * 0.55], [r * 0.62, hoch + 0.5]], n, rinde);
  for (let i = 0; i < 4; i++) { const w = dreh + i * 1.57 + z() * 0.5; k.schlauch([[Math.sin(w) * r * 0.5, 0.42, Math.cos(w) * r * 0.5], [Math.sin(w) * r * 1.15, 0.16, Math.cos(w) * r * 1.15], [Math.sin(w) * r * 1.75, 0.02, Math.cos(w) * r * 1.75]], (t) => r * (0.36 - t * 0.24), 4, rinde); }
  // Ein Astloch und zwei Äste, die in die Krone gehen.
  k.bei(lage(0, 1.7, 0, dreh), () => k.bei(lage(0, 0, r * 0.8), () => k.blatt(kreis(0.24, 8).map(([x, y]): P2 => [x * 0.8, y]), { farbe: FARBE.holzTief, linie: 1.2 })));
  for (const s of [-1, 1]) k.bei(lage(0, hoch * 0.72, 0, dreh), () => k.schlauch([[0, 0, 0], [s * 0.9, 0.7, 0], [s * 1.5, 1.5, 0]], (t) => r * (0.4 - t * 0.2), 5, rinde));
  // Nirgends weiter hinaus als `KRONE.radius`: Neben dem Haus ragte sie sonst durch die Wand.
  const krone: readonly (readonly [number, number, number, number, number])[] = [[0, hoch + 2.1, 0, 2.1, 2], [1.3, hoch + 1.15, 0.4, 1.5, 0], [-1.25, hoch + 1.25, 0.3, 1.6, 1], [0.1, hoch + 1.05, -1.4, 1.5, 1], [0.2, hoch + 0.95, 1.42, 1.45, 0]];
  k.bei(lage(0, 0, 0, dreh), () => {
    for (const [x, y, zz, g, f] of krone) k.bei(lage(x, y, zz), () => k.kugel(g, ecken > 10 ? 7 : 6, { farbe: GRAS[f]!, muster: 'stift', gross: 2, linie: 1.4 }, g * 0.86));
    for (let i = 0; i < (ecken > 10 ? 6 : 4); i++) {
      const [x, y, zz, g] = krone[1 + (i % 4)]!, w = Math.atan2(x, zz) + (z() - 0.5) * 1.6, h = (z() - 0.55) * g;
      k.bei(lage(x + Math.sin(w) * g * 0.9, y + h, zz + Math.cos(w) * g * 0.9), () => k.kugel(0.24, 5, { farbe: i % 3 ? FARBE.terrakotta : FARBE.senf, linie: 0 }));
    }
  });
}

/** Dort wächst nichts: Die Garage steht mitten in der rechten Gartenseite. */
const anDerGarage = (x: number, z: number): boolean => x > UMRISS.x1 && x < GARAGE.x1 + 1.2 && z > GARAGE.z0 - 1.2 && z < GARAGE.z1 + 1.2;

/** Der Bach vor dem Rolltor, und was davon bis zur Garage übrig ist: So weit reicht das Pflaster. */
const TORBACH = von(BAECHE.find((b) => b.x > UMRISS.x1)!), VORM_TOR: Kanten = { x0: ROLLTOR.x0 - 0.5, x1: ROLLTOR.x1 + 0.5, z0: TORBACH.z1 + 0.35, z1: GARAGE.z0 - AUSSENWAND };
/**
 * Die Einfahrt: Pflaster bis an das Rolltor und dahinter zwei Fahrspuren durch den Bach, eine Furt zwischen den Trittsteinen. Alles liegt flach, denn die Regeln kennen hier nur Wiese und Wasser.
 * Aus dem Gully rinnt es in den Bach: Dorthin gehört das Papierboot (flucht/ablauf.ts).
 */
function einfahrt(k: Bastler, z: Zufall): void {
  const { x0, x1, z0, z1 } = VORM_TOR, mitte = (x0 + x1) / 2, n = 7, b = (x1 - x0) / n, t = (z1 - z0) / 2, STEIN = ['#c9c1b1', '#bdb5a6', '#d2cabb'] as const;
  k.bei(amBoden(0, 0, 0), () => {
    k.blatt(alsUmriss({ x0: x0 - 0.12, x1: x1 + 0.12, z0: z0 - 0.05, z1 }), { farbe: '#8f8778', muster: 'stift', linie: 1.2 }, [], 0.006);
    // Die Platten liegen versetzt und sind nie ganz gerade.
    for (const j of [0, 1]) for (let i = 0; i < n + j; i++) {
      const a = Math.max(x0, x0 + (i - j / 2) * b), e = Math.min(x1, x0 + (i + 1 - j / 2) * b), s = (): number => 0.04 + z() * 0.05;
      k.blatt(alsUmriss({ x0: a + s(), x1: e - s(), z0: z0 + j * t + s(), z1: z0 + (j + 1) * t - s() }), { farbe: STEIN[Math.floor(z() * 3)]!, muster: 'stift', linie: 1 }, [], 0.012);
    }
    // Zwei Reifenspuren: im Bach nur ein heller Streifen unter dem Wasser, danach plattgefahrenes Gras bis zur dicken Hecke. Es beginnt erst hinter dem Ufersand (0,35 m breit): Der liegt nur einen Millimeter tiefer, und auf ihm flackerte es.
    for (const s of [-1, 1]) {
      const x = mitte + s * 1.5;
      k.blatt(alsUmriss({ x0: x - 0.42, x1: x + 0.42, z0: TORBACH.z0 - 0.1, z1: TORBACH.z1 + 0.1 }), { farbe: '#a9d2dc', muster: 'papier' }, [], 0.018);
      k.blatt([[x - 0.4, -(TORBACH.z0 - 0.37)], [x + 0.4, -(TORBACH.z0 - 0.37)], [x + 0.34, -(TORBACH.z0 - 1.7)], [x, -(TORBACH.z0 - 2.1)], [x - 0.34, -(TORBACH.z0 - 1.7)]], { farbe: '#c3bb86', muster: 'stift' }, [], 0.005);
    }
    // Was aus dem Gully kommt, sucht sich seinen Weg zwischen den Platten hindurch.
    const { x: gx, z: gz } = ABFLUSS.b, rinnt: P2[] = [[gx - 0.34, -gz + 0.2], [gx + 0.34, -gz + 0.2], [gx + 0.28, -z0], [gx + 0.5, -TORBACH.z1 + 0.15], [gx - 0.46, -TORBACH.z1 + 0.15], [gx - 0.2, -z0]];
    k.blatt(rinnt, { farbe: '#8cc4d8', muster: 'papier', linie: 1.2, linienfarbe: '#4f8fb0' }, [], 0.022);
    for (const s of [-0.12, 0.12]) k.zug([[gx + s, -gz + 0.5], [gx + s * 1.4, -z0 + 0.1], [gx + s, -TORBACH.z1 + 0.1]], '#ffffff', 2, 0.03);
  });
}

export function baueGarten({ k, boden, fest }: Abteil, z: Zufall, fein: boolean): void {
  const ecken = fein ? 14 : 8, h0: Kanten = { x0: INNEN.x0 - 0.3, x1: INNEN.x1 + 0.3, z0: INNEN.z0 - 0.3, z1: INNEN.z1 + 0.3 }, g: Kanten = { x0: GARAGE.x0 - 0.3, x1: GARAGE.x1 + 0.3, z0: GARAGE.z0 - 0.3, z1: GARAGE.z1 + 0.3 },
    // Bad und Terrarien stehen hinten am Haus, rechts daneben liegt die Garage tiefer als die Wiese; was dazwischen liegt, hat seinen eigenen Boden (heizraum.ts): ein einziges Loch mit Ecken, denn zwei, die sich berühren, zerlegt der Dreieckschneider falsch.
    // Der Wildgarten hat seinen eigenen Boden, mit einem Flussbett darin (wildgarten/boden.ts).
    haus: P2[] = [[h0.x0, -h0.z1], [BAD.x0 - 0.3, -h0.z1], [WILD.hausX, -WILD.z0], [WILD.x0, -WILD.z0], [WILD.x0, -WILD.z1], [WILD.x1, -WILD.z1], [WILD.x1, -WILD.hausZ], [TERRARIENRAUM.x1 + 0.3, -TERRARIENRAUM.z1 - 0.3], [TERRARIENRAUM.x1 + 0.3, -h0.z1],
      [g.x0, -h0.z1], [g.x0, -g.z1], [g.x1, -g.z1], [g.x1, -g.z0], [h0.x1, -g.z0], [h0.x1, -h0.z0], [h0.x0, -h0.z0]];
  k.an(boden, () => {
    k.bei(amBoden(0, -0.04, 0), () => { k.blatt(WIESENRAND, { farbe: WIESE, muster: 'stift', gross: 6 }, [haus]); });
    for (const b of BAECHE) {
      const f = von(b), quer = b.b > b.t;
      k.bei(amBoden(0, 0, 0), () => {
        k.blatt(alsUmriss(quer ? { ...f, z0: f.z0 - 0.35, z1: f.z1 + 0.35 } : { ...f, x0: f.x0 - 0.35, x1: f.x1 + 0.35 }), { farbe: '#d9c79c', muster: 'stift', linie: 1.1 }, [], 0.004);
        k.blatt(alsUmriss(f), { farbe: '#8cc4d8', muster: 'papier', gross: 2, linie: 1.3, linienfarbe: '#4f8fb0' }, [], 0.014);
        // Wellen: So sieht man auch von weitem, dass es Wasser ist und kein Weg.
        for (let i = 0; i < (fein ? 16 : 10); i++) { const x = f.x0 + 0.6 + z() * (b.b - 1.2), y = -(f.z0 + 0.4 + z() * (b.t - 0.8)); k.zug([[x - 0.4, y], [x - 0.2, y + 0.12], [x, y], [x + 0.2, y + 0.12], [x + 0.4, y]], i % 3 ? '#ffffff' : '#4f8fb0', 2, 0.024); }
      });
    }
    einfahrt(k, wuerfel(311));
    grasboden(k, z);
    gangboden(k, z);
    bahnboden(k, fein);
    // Kurzes Gras: nur Striche am Boden, darüber stolpert kein Blick.
    for (let i = 0; i < (fein ? 110 : 70); i++) {
      const x = GRUND.x0 + 0.5 + z() * (GRUND.x1 - GRUND.x0 - 1), zz = GRUND.z0 + 0.5 + z() * (GRUND.z1 - GRUND.z0 - 1);
      if ((x > UMRISS.x0 - 0.6 && x < UMRISS.x1 + 0.6 && zz > UMRISS.z0 - 0.6) || anDerGarage(x, zz) || (x > VORM_TOR.x0 && x < VORM_TOR.x1 && zz > VORM_TOR.z0 - 0.4) || HINDERNISSE.some((h) => Math.abs(x - h.x) < h.b / 2 + 0.3 && Math.abs(zz - h.z) < h.t / 2 + 0.3) || gruenBei({ x, y: 0, z: zz }) !== null || zurFahrlinie({ x, z: zz }) < 1.2 || BAECHE.some((b) => Math.abs(x - b.x) < b.b / 2 + 0.7 && Math.abs(zz - b.z) < b.t / 2 + 0.7)) continue;
      k.bei(amBoden(x, -0.02, zz, z() * 0.8 - 0.4), () => { for (const s of [-1, 0, 1]) k.zug([[s * 0.1, 0], [s * 0.22, 0.3 + (s ? 0 : 0.14)]], GRAS[1], 2.2, 0.004); });
    }
  });
  k.an(fest, () => {
    for (const h of HINDERNISSE) hindernis(k, h, z, ecken);
    // Was im Wildgarten wächst (`wild`), zeichnet der selbst.
    for (const g of GRUEN) if (g.art === 'busch' && !g.wild) busch(k, g, z, fein);
    const luecke = (nr: number): readonly [number, number] => { const t = GARTENTORE[nr]!; return [t.von - 0.44, t.bis + 0.44]; };
    // Von außen sieht man den Zaun nur im Süden: Von dort schaut das Alien herein.
    zaunreihe(k, fein, 'x', GRUND.x0, GRUND.z0, GRUND.z1, [luecke(0)], [1]);
    zaunreihe(k, fein, 'z', GRUND.z0, GRUND.x0, GRUND.x1, [luecke(1), [AUTOTOR.von - 0.42, AUTOTOR.bis + 0.42]], [1]);
    // Rechts hört er an der Garage auf.
    zaunreihe(k, fein, 'x', GRUND.x1, GRUND.z0, GARAGE.z0 - AUSSENWAND, [luecke(2)], [-1]);
    zaunreihe(k, fein, 'z', GRUND.z1, GRUND.x0, UMRISS.x0, []);
    gabelung(k);
    for (const t of GARTENTORE) tor(k, fein, () => k.an(boden, () => k.bei(amBoden(0, 0.012, 1.7), () => {
      k.blatt(kasten(2.3, 2.2), { farbe: '#cfe6bd', muster: 'papier', linie: 1.3 });
      for (const y of [-0.65, 0.05]) k.zug([[-0.6, y], [0, y + 0.6], [0.6, y]], FARBE.laubTief, 7, 0.01);
    })), t);
    // Hinter dem Zaun: hohes Gras. Was dahinter kommt, Straße, Wald und Berge, steht in `umgebung.ts`. Im Bach und an der Garage wächst keins; gewürfelt wird trotzdem, sonst rückte alles danach woandershin.
    for (let i = 0; i < (fein ? 64 : 40); i++) {
      const w = z() * 236, d = 0.9 + z() ** 2 * 9, [x, zz] = w < 98 ? [GRUND.x0 + w, GRUND.z0 - d] : w < 159 ? [GRUND.x0 - d, GRUND.z0 + w - 98] : [GRUND.x1 + d, GRUND.z0 + Math.min(60, w - 159)];
      if (GARTENTORE.some((t) => { const m = tormitte(t); return Math.hypot(x - m.x, zz - m.z) < 4.5; }) || (zz < GRUND.z0 && Math.abs(x - (AUTOTOR.von + AUTOTOR.bis) / 2) < 2.6)) continue;
      const trocken = zumBach(x, zz) > BACHBREIT + 0.6 && !anDerGarage(x, zz);
      k.bei(lage(x, -0.04, zz, z() * 6.28), () => { for (let j = 0; j < 3; j++) k.bei(lage((j - 1) * 0.22, 0, (z() - 0.5) * 0.3, z() * 1.2 - 0.6, 0.12 + z() * 0.2, (j - 1) * -0.2), () => { const h = 1 + z() * 1.3; if (trocken) k.blatt([[-0.09, 0], [0.09, 0], [0.07, h * 0.6], [0, h], [-0.07, h * 0.6]], { farbe: GRAS[(i + j) % 3]!, muster: 'stift', linie: 0.9 }); }); });
    }
    // Unter der Kellerluke führt ein kurzer Gang unter der Wand hindurch. Man sieht ihn nur, solange man darin steckt.
    const f: Kanten = { x0: LUKENSCHACHT.x - 1.6, x1: LUKE.a.x + 1.6, z0: LUKE.a.z - 1.2, z1: LUKE.a.z + 1.2 }, holz: Anstrich = { farbe: '#8d6a4b', muster: 'dielen', linie: 1.1 };
    k.bei(amBoden(0, -GRUBE - 0.03, 0), () => k.blatt(alsUmriss({ x0: f.x0 - 8, x1: f.x1 + 8, z0: f.z0 - 8, z1: f.z1 + 8 }), { farbe: '#4d3a34', muster: 'stift', gross: 3 }));
    k.bei(amBoden(0, -GRUBE, 0), () => k.blatt(alsUmriss(f), { farbe: '#8a6a55', muster: 'stift', gross: 2, linie: 1 }));
    for (const x of [f.x0 + 0.3, (f.x0 + f.x1) / 2, f.x1 - 0.3]) for (const s of [-1, 1]) k.bei(lage(x, -GRUBE, LUKE.a.z + s * 1.15), () => k.quader(0.24, GRUBE - 0.12, 0.24, holz));
  });
}
