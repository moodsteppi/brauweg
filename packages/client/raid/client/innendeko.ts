// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/innendeko.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Raumausstattung (22.12., Robin: Innenräume „muss zusammenpassen und detailreicher sein“): Lampen über Tischen, Teppiche, Vorhänge,
// Heizkörper, Wandschmuck je Hausart. Nur Bild – keine Kollision, keine Beute; Zufall aus dem Standort, damit er überall gleich ist.
import { KAT, type Haeuser, type Kasten } from '../../../raid-kern/src/haeuser.ts';
import type { Bauer } from './moebelbild.ts';

type Farbe = [number, number, number];
/** wie in moebelbild.ts: Farbwerte unverändert, das Möbel-Material dämpft sie */
const F = (n: number): Farbe => [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
/** Lampenlicht: Werte über 1,5 erkennt der Möbel-Shader und lässt sie leuchten */
const LICHT: Farbe = [2, 1.7, 1.2];
const SCHWARZ = F(0x1c1b1a), WEISS = F(0xece8df), METALL = F(0xb4b8bc), TAFEL = F(0x23302a), KREIDE = F(0xd8dcd6);
const TEPPICH: [Farbe, Farbe, Farbe][] = [[F(0x7a2e2a), F(0xc9a765), F(0x4a1f22)], [F(0x2f4a5e), F(0xc4b89a), F(0x1f3040)], [F(0x5a6a4c), F(0xd6cba8), F(0x38452f)], [F(0x8a7a66), F(0xe0d6c2), F(0x5c4f41)]];
const VORHANG = [0x9c4f4f, 0x5e7f95, 0xb9a77e, 0x6f7d5a, 0xd0c8b8, 0x7a5f86].map(F);
const RAHMEN = [0x2a2220, 0x8a6a44, 0xd8d2c4, 0xb8963c].map(F), MOTIV = [0x5a7a8a, 0x8a6a4a, 0x6a8a5a, 0xb0a080, 0x7a5a6a, 0x3a4a5a, 0xb5643c].map(F);

export function ausstattung(b: Bauer, hs: Haeuser, h: number, kaesten: Kasten[], kat: number) {
  const ring = hs.ringVon(h), n = ring.length / 2, z = hs.boden[h], hoch = hs.hoehe[h], stil = hs.stil ? hs.stil[h] / 255 : 0.5, tuer = hs.tuerVon(h);
  let saat = (Math.abs(Math.round(ring[0] * 13 + ring[1] * 31)) % 100000) + 7;
  const zf = () => ((saat = (saat * 48271) % 2147483647) / 2147483647), aus = <T,>(l: T[]) => l[Math.floor(zf() * l.length)];
  const wohnt = kat === KAT.WOHNUNG, lokal = kat === KAT.GASTRO || kat === KAT.KNEIPE || kat === KAT.BAECKER || kat === KAT.WIRTSHAUS || kat === KAT.RATSKELLER;
  const schirm = lokal ? aus([F(0x2c3a34), F(0x7a3a26), SCHWARZ, F(0x9a7a3c)]) : aus([F(0xd8cdb8), F(0x9c5a3c), F(0x46545c)]);

  // ---- Lampen über Tischen und Theken: Kabel, zweistufiger Schirm, leuchtende Unterseite
  const lampe = (x: number, y: number, ux: number, uy: number, breit: number) => {
    const u = Math.max(1.85, Math.min(hoch - 0.55, 2.05));
    if (hoch < 2.4) return;
    b.quader(x, y, ux, uy, 0.02, 0.02, z + u + 0.26, z + hoch, SCHWARZ);
    const r = breit / 2, form = stil < 0.35 ? [[r, 0.02], [r * 0.96, 0.06], [r * 0.55, 0.19], [r * 0.18, 0.26], [0.02, 0.3]] : stil < 0.7 ? [[r * 0.9, 0.02], [r, 0.03], [r * 0.7, 0.24], [r * 0.64, 0.25]] : [[r * 0.7, 0.02], [r * 0.98, 0.1], [r * 0.9, 0.2], [r * 0.5, 0.29], [0.02, 0.31]]; // Glocke, Kegel, Kugel
    b.dreh(x, y, z + u, form as [number, number][], schirm, 1, 14);
    b.quader(x, y, ux, uy, breit * 0.62, breit * 0.62, z + u + 0.01, z + u + 0.025, LICHT);
  };
  let lampen = 0;
  for (const k of kaesten) {
    if (lampen >= 26) break;
    if (k.art === 'tisch' && (lokal || wohnt || kat === KAT.THEATER) || k.art === 'theke' && lokal) {
      const m = k.w > 2.2 ? 3 : k.w > 1.5 ? 2 : 1;
      for (let i = 0; i < m; i++) { const a = m === 1 ? 0 : (i - (m - 1) / 2) * (k.w / m); lampe(k.x + k.ux * a, k.y + k.uy * a, k.ux, k.uy, m === 1 ? 0.42 : 0.3); lampen++; }
    }
  }

  // ---- Teppiche: Rand, Bordüre, Feld; vor Sofa und Bett, unter dem Esstisch
  const teppich = (x: number, y: number, ux: number, uy: number, w: number, t: number) => {
    for (const [sa, sb] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (hs.bei(x + ux * sa * w / 2 - uy * sb * t / 2, y + uy * sa * w / 2 + ux * sb * t / 2) !== h) return;
    const [f, bo, r] = aus(TEPPICH);
    b.quader(x, y, ux, uy, w, t, z + 0.002, z + 0.010, r); b.quader(x, y, ux, uy, w - 0.12, t - 0.12, z + 0.002, z + 0.013, bo); b.quader(x, y, ux, uy, w - 0.3, t - 0.3, z + 0.002, z + 0.016, f);
    for (let a = -w / 2 + 0.45; a < w / 2 - 0.3; a += 0.42) b.quader(x + ux * a, y + uy * a, (ux - uy) * 0.7071, (uy + ux) * 0.7071, 0.15, 0.15, z + 0.002, z + 0.019, bo);
  };
  if (wohnt) {
    let da = 0;
    for (const k of kaesten) {
      if (da >= 3) break;
      if (k.art === 'tisch') { teppich(k.x, k.y, k.ux, k.uy, 2.5, 1.8); da++; }
      else if ((k.art === 'sofa' || k.art === 'bett') && zf() < 0.75) {
        const s = hs.bei(k.x - k.uy * (k.t / 2 + 0.6), k.y + k.ux * (k.t / 2 + 0.6)) === h ? 1 : -1, d = k.t / 2 + 0.75;
        teppich(k.x - k.uy * s * d, k.y + k.ux * s * d, k.ux, k.uy, 1.9, 1.2); da++;
      }
    }
  }
  // Gangschilder über den Supermarktregalen
  if (kat === KAT.SUPERMARKT && hoch > 2.5) { let nr = 0; for (const k of kaesten) if (k.art === 'gondel' && !k.lager) {
    const f = [F(0xc8342a), F(0x2f7d46), F(0x2a5fa8), F(0xd89a20)][nr++ % 4], o = Math.min(hoch - 0.35, 2.55);
    for (const a of [-0.45, 0.45]) b.quader(k.x + k.ux * a, k.y + k.uy * a, k.ux, k.uy, 0.008, 0.008, z + o + 0.13, z + hoch, METALL);
    b.koerper(k.x, k.y, k.ux, k.uy, 1.2, 0.03, z + o - 0.14, z + o + 0.14, f, 1, 0.008);
    for (const s of [-1, 1]) { const d = s * 0.017; b.quader(k.x + k.ux * 0.12 - k.uy * d, k.y + k.uy * 0.12 + k.ux * d, k.ux, k.uy, 0.6, 0.003, z + o + 0.01, z + o + 0.06, WEISS, 1.1); b.quader(k.x + k.ux * 0.02 - k.uy * d, k.y + k.uy * 0.02 + k.ux * d, k.ux, k.uy, 0.4, 0.003, z + o - 0.07, z + o - 0.035, WEISS, 1.1); b.quader(k.x - k.ux * 0.42 - k.uy * d, k.y - k.uy * 0.42 + k.ux * d, k.ux, k.uy, 0.15, 0.003, z + o - 0.08, z + o + 0.08, WEISS, 1.1); }
  } }
  // Fußmatte hinter der Tür
  b.quader(tuer.x + tuer.nx * 0.55, tuer.y + tuer.ny * 0.55, tuer.ux, tuer.uy, 0.95, 0.55, z + 0.002, z + 0.014, F(0x3a342c));

  // ---- Wände: P(a, tief) = Punkt an der Wand; frei() prüft Möbel davor, Tür und Trennwände
  type Wand = { x: number; y: number; ux: number; uy: number; nx: number; ny: number };
  // grob (Haus weiter weg): aufgemalte Feinheiten unter 4 mm Dicke (Kreide, Zeiger, Plakattext, zweites Motiv) fehlen
  const tafel = (w: Wand, a: number, breit: number, z0: number, z1: number, tief: number, f: Farbe, hell = 1, vor = 0) =>
    b.grob && tief < 0.004 ? undefined : b.quader(w.x + w.ux * a + w.nx * (vor + tief / 2), w.y + w.uy * a + w.ny * (vor + tief / 2), w.ux, w.uy, breit, tief, z + z0, z + z1, f, hell);
  const frei = (w: Wand, a: number, breit: number, z0: number) => {
    const cx = w.x + w.ux * a + w.nx * 0.25, cy = w.y + w.uy * a + w.ny * 0.25;
    if (Math.hypot(cx - tuer.x, cy - tuer.y) < 0.9 + breit / 2) return false;
    if (hs.bei(cx, cy) !== h) return false;
    return !kaesten.some((k) => k.h > z0 && Math.abs((k.x - cx) * w.ux + (k.y - cy) * w.uy) < (Math.abs(k.ux * w.ux + k.uy * w.uy) * k.w + Math.abs(k.ux * w.uy - k.uy * w.ux) * k.t) / 2 + breit / 2 + 0.04
      && Math.abs((k.x - cx) * w.nx + (k.y - cy) * w.ny) < (Math.abs(k.ux * w.nx + k.uy * w.ny) * k.w + Math.abs(-k.uy * w.nx + k.ux * w.ny) * k.t) / 2 + 0.24);
  };
  const bild = (w: Wand, a: number, breit: number, bh: number, m: number) => {
    const r = aus(RAHMEN), f = aus(MOTIV), g = aus(MOTIV);
    tafel(w, a, breit, m - bh / 2, m + bh / 2, 0.03, r); tafel(w, a, breit - 0.07, m - bh / 2 + 0.035, m + bh / 2 - 0.035, 0.006, WEISS, 1, 0.03);
    tafel(w, a, breit - 0.17, m - bh / 2 + 0.085, m + bh / 2 - 0.085, 0.004, f, 1.1, 0.036); tafel(w, a, breit - 0.17, m - bh / 2 + 0.085, m - bh * 0.08, 0.003, g, 0.8, 0.04);
    tafel(w, a + (zf() - 0.5) * breit * 0.4, breit * 0.16, m - bh * 0.1, m + bh * 0.12, 0.003, aus(MOTIV), 1.2, 0.043);
  };
  const uhr = (w: Wand, a: number) => { tafel(w, a, 0.3, 1.95, 2.25, 0.035, SCHWARZ); tafel(w, a, 0.25, 1.975, 2.225, 0.005, WEISS, 1.2, 0.035); tafel(w, a, 0.015, 2.1, 2.2, 0.004, SCHWARZ, 1, 0.04); tafel(w, a + 0.035, 0.07, 2.093, 2.107, 0.004, SCHWARZ, 1, 0.04); };
  const garderobe = (w: Wand, a: number) => {
    tafel(w, a, 1.0, 1.6, 1.72, 0.03, F(0x6b4a30));
    for (let i = 0; i < 4; i++) { const q = a - 0.36 + i * 0.24; tafel(w, q, 0.03, 1.6, 1.66, 0.09, METALL, 1, 0.03); if (zf() < 0.6) { const f = aus(VORHANG); tafel(w, q, 0.2, 0.85 + zf() * 0.2, 1.6, 0.1, f, 0.7, 0.04); tafel(w, q, 0.13, 1.2, 1.64, 0.12, f, 0.85, 0.04); } }
  };
  const schiefer = (w: Wand, a: number) => {
    tafel(w, a, 0.86, 1.15, 2.2, 0.03, F(0x6b4a30)); tafel(w, a, 0.76, 1.2, 2.15, 0.006, TAFEL, 1, 0.03); tafel(w, a, 0.4, 2.02, 2.07, 0.003, KREIDE, 1, 0.036);
    for (let i = 0; i < 6; i++) { const l = 0.25 + zf() * 0.2; tafel(w, a - 0.33 + l / 2, l, 1.88 - i * 0.11, 1.9 - i * 0.11, 0.003, KREIDE, 0.8, 0.036); tafel(w, a + 0.29, 0.08, 1.88 - i * 0.11, 1.9 - i * 0.11, 0.003, KREIDE, 0.8, 0.036); }
  };
  const plakat = (w: Wand, a: number, f: Farbe) => {
    tafel(w, a, 0.62, 1.1, 1.98, 0.008, WEISS); tafel(w, a, 0.56, 1.5, 1.94, 0.003, f, 1.1, 0.008); tafel(w, a, 0.24, 1.6, 1.84, 0.003, aus(MOTIV), 1.3, 0.011);
    for (let i = 0; i < 4; i++) tafel(w, a - 0.04 * (i % 2), 0.46 - 0.08 * (i % 3), 1.4 - i * 0.07, 1.425 - i * 0.07, 0.003, SCHWARZ, 1, 0.008);
  };
  const weissbild = (w: Wand, a: number) => {
    tafel(w, a, 1.5, 1.05, 2.05, 0.025, METALL); tafel(w, a, 1.44, 1.08, 2.02, 0.004, WEISS, 1.15, 0.025); tafel(w, a, 0.6, 1.02, 1.05, 0.07, METALL);
    for (let i = 0; i < 5; i++) tafel(w, a - 0.45 + zf() * 0.7, 0.2 + zf() * 0.35, 1.85 - i * 0.14, 1.862 - i * 0.14, 0.002, aus([F(0x2a4a9a), F(0xa83030), SCHWARZ]), 1, 0.029);
  };
  const karte = (w: Wand, a: number) => {
    tafel(w, a, 1.5, 2.12, 2.17, 0.05, F(0x6b4a30)); tafel(w, a, 1.4, 1.05, 2.13, 0.008, F(0x9dbccb), 1, 0.01);
    for (let i = 0; i < 9; i++) tafel(w, a + (zf() - 0.5) * 0.95, 0.15 + zf() * 0.3, 1.25 + zf() * 0.35, 1.65 + zf() * 0.3, 0.003, aus([F(0xa9b878), F(0xc7b47a), F(0x7d9a62)]), 1, 0.018 + i * 0.0004);
  };
  const spiegel = (w: Wand, a: number) => { tafel(w, a, 0.7, 0.3, 2.0, 0.03, F(0x8a6a44)); tafel(w, a, 0.62, 0.34, 1.96, 0.004, F(0xc2d0d6), 1.1, 0.03); };
  const schmuck = (w: Wand, a: number, platz: number) => {
    const q = zf();
    if (wohnt) { if (q < 0.2) garderobe(w, a); else if (q < 0.3) uhr(w, a); else if (q < 0.55 && platz > 1.5) { for (let i = -1; i <= 1; i++) bild(w, a + i * 0.44, 0.34, 0.42, 1.55 + i * i * 0.05); } else bild(w, a, 0.5 + zf() * 0.35, 0.45 + zf() * 0.25, 1.55); }
    else if (lokal) { if (q < 0.3) schiefer(w, a); else if (q < 0.45) garderobe(w, a); else if (q < 0.55) uhr(w, a); else if (platz > 1.5) { bild(w, a - 0.4, 0.5, 0.65, 1.6); bild(w, a + 0.35, 0.4, 0.4, 1.7); } else bild(w, a, 0.5, 0.65, 1.6); }
    else if (kat === KAT.ARZT || kat === KAT.APOTHEKE) { if (q < 0.2) uhr(w, a); else plakat(w, a, aus([F(0x3f8fa8), F(0x5aa06a), F(0xc86a50)])); }
    else if (kat === KAT.BUERO || kat === KAT.ZENTRALE || kat === KAT.BANK) { if (q < 0.45 && platz > 1.6) weissbild(w, a); else if (q < 0.6) uhr(w, a); else if (q < 0.8) plakat(w, a, aus(MOTIV)); else bild(w, a, 0.8, 0.55, 1.55); }
    else if (kat === KAT.SCHULE || kat === KAT.BIBLIOTHEK) { if (q < 0.6 && platz > 1.6) karte(w, a); else if (q < 0.75) uhr(w, a); else plakat(w, a, aus(MOTIV)); }
    else if (kat === KAT.KLEIDUNG || kat === KAT.FRISEUR) { if (q < 0.5) spiegel(w, a); else plakat(w, a, aus(MOTIV)); }
    else if (kat === KAT.MUSEUM || kat === KAT.THEATER) bild(w, a, Math.min(1.4, platz - 0.3), 0.9, 1.6);
    else if (q < 0.8) plakat(w, a, aus([F(0xd84a3a), F(0xe8b030), F(0x3a7bd8), F(0x48a858)])); else uhr(w, a);
  };

  // Topfpflanze (Blätter als schmale Wülste, halb vertrocknet) und Stehlampe, dicht an der Wand
  const pflanze = (w: Wand, a: number) => {
    const x = w.x + w.ux * a + w.nx * 0.27, y = w.y + w.uy * a + w.ny * 0.27, welk = zf() < 0.4, gr = welk ? [F(0x8a7a44), F(0x6f6a3a), F(0x9a8450)] : [F(0x3f6b34), F(0x2f5528), F(0x547c3c)], hg = 0.45 + zf() * 0.5;
    b.dreh(x, y, z, [[0.11, 0], [0.15, 0.24], [0.16, 0.26], [0.145, 0.27]], aus([F(0xa85e3c), WEISS, F(0x4a5054)]), 1, 12); b.dreh(x, y, z, [[0.012, 0.25], [0.01, 0.25 + hg]], F(0x5a4a30), 1, 5);
    for (let i = 0; i < 13; i++) { const v = i * 2.4, r = 0.08 + zf() * 0.12, q = 0.3 + (i / 13) * hg; b.wulst(x + Math.cos(v) * r, y + Math.sin(v) * r, Math.cos(v), Math.sin(v), 0.2 + zf() * 0.1, 0.075, z + q, 0.03 + zf() * 0.05, aus(gr), 1, false, 0, 4, 3); }
  };
  const stehlampe = (w: Wand, a: number) => {
    const x = w.x + w.ux * a + w.nx * 0.24, y = w.y + w.uy * a + w.ny * 0.24, f = aus([SCHWARZ, F(0xb8944c), F(0x6b4a30)]);
    b.dreh(x, y, z, [[0.14, 0], [0.13, 0.02], [0.012, 0.035], [0.01, 1.4]], f, 1, 12); b.dreh(x, y, z, [[0.19, 1.34], [0.12, 1.62], [0.11, 1.62]], schirm, 1.1, 14); b.quader(x, y, 1, 0, 0.2, 0.2, z + 1.35, z + 1.36, LICHT);
  };
  let flaeche = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) flaeche += ring[j * 2] * ring[i * 2 + 1] - ring[i * 2] * ring[j * 2 + 1];
  const um = flaeche > 0 ? 1 : -1, abstand = 2.5 + ((stil * 7.3) % 1) * 1.2, fb = 1.05 + ((stil * 3.1) % 1) * 0.35, fh = 1.45 + ((stil * 5.7) % 1) * 0.25, stoff = aus(VORHANG);
  let mal = 0;
  for (let i = 0; i < n && mal < 60; i++) {
    const j = (i + 1) % n, ax = ring[i * 2], ay = ring[i * 2 + 1], l = Math.hypot(ring[j * 2] - ax, ring[j * 2 + 1] - ay);
    if (l < 1.2) continue;
    const ux = (ring[j * 2] - ax) / l, uy = (ring[j * 2 + 1] - ay) / l, nx = -uy * um, ny = ux * um,
      // 2 cm hinter der Wandebene: Die Außenwand hat keine Dicke, Rückseiten genau in ihrer Ebene flimmerten draußen als Bretter und Bilder durch den Putz
      w: Wand = { x: ax + nx * 0.02, y: ay + ny * 0.02, ux, uy, nx, ny };
    // Brandwand = draußen steht an drei Punkten ein anderes Haus: dort zeichnet der Wand-Shader zwar das Fensterraster, wir bleiben im selben Raster
    const zahl = l > 2.2 ? Math.max(1, Math.floor((l - 1.4) / abstand)) : 0, off = (l - zahl * abstand) * 0.5;
    // Fassadenrichtung wie beim Backen: kann gegen die Ringrichtung laufen, das Raster ist aber symmetrisch zur Wandmitte
    for (let q = 0; q < zahl; q++) {
      const m = off + (q + 0.5) * abstand;
      if (!wohnt) continue;
      if (q === Math.floor(zahl * 0.5) && stil > 0.25 || zahl - 1 - q === Math.floor(zahl * 0.5) && stil > 0.25) continue; // Türspalte ohne Fenster
      if (frei(w, m, fb, 0.12)) { // Heizkörper: Rippen, Verkleidung oben, Ventil
        if (b.grob) tafel(w, m, 0.925, 0.14, 0.74, 0.07, WEISS, 0.95, 0.04); // grob: ein Block statt acht Rippen
        else for (let r = 0; r < 8; r++) tafel(w, m - 0.42 + r * 0.12, 0.085, 0.14, 0.74, 0.07, WEISS, 0.95, 0.04);
        tafel(w, m, 0.98, 0.72, 0.76, 0.1, WEISS, 1, 0.03); tafel(w, m + 0.54, 0.06, 0.2, 0.27, 0.06, METALL, 1, 0.04); mal++;
      }
      if (frei(w, m, fb + 0.5, 1.0)) { // Vorhänge: Stange, je Seite drei Falten
        const o = Math.min(hoch - 0.08, 0.95 + fh + 0.18);
        tafel(w, m, fb + 0.75, o, o + 0.03, 0.03, F(0x6b4a30), 1, 0.07);
        const zu = zf() < 0.25 ? 0.42 : 0.2, tiefu = frei(w, m, fb + 0.5, 0.12) ? 0.06 : 0.85;
        if (b.grob) for (const s of [-1, 1]) tafel(w, m + s * (fb / 2 + 0.22 - 1.5 * zu * 0.42), zu * 0.44 + 3 * zu * 0.42, tiefu, o, 0.065, stoff, 0.95, 0.05); // grob: eine Bahn je Seite
        else for (const s of [-1, 1]) for (let r = 0; r < 4; r++) tafel(w, m + s * (fb / 2 + 0.22 - r * zu * 0.42), zu * 0.44, tiefu, o, 0.035 + 0.03 * (r % 2), stoff, r % 2 ? 1.1 : 0.85, 0.05);
        mal++;
      }
    }
    // Ecken: freie Wandenden bekommen Pflanze oder Stehlampe
    if (wohnt || kat === KAT.BUERO || kat === KAT.ZENTRALE || kat === KAT.ARZT || kat === KAT.BANK || kat === KAT.GASTRO || kat === KAT.FRISEUR) for (const m of [0.32, l - 0.32]) if (zf() < 0.45 && frei(w, m, 0.4, 0.05)) { if (wohnt && zf() < 0.45) stehlampe(w, m); else pflanze(w, m); mal++; }
    // Schmuck an den Pfeilern zwischen den Fenstern und an fensterlosen Stücken
    const breite = wohnt ? fb : abstand * 0.84, stellen: [number, number][] = [];
    if (!zahl) stellen.push([l / 2, l - 0.3]); else { if (off > 0.9) stellen.push([off * 0.5, off], [l - off * 0.5, off]); for (let q = 1; q < zahl; q++) stellen.push([off + q * abstand, abstand - breite - 0.2]); }
    for (const [m, platz] of stellen) if (platz > 0.75 && zf() < 0.7 && frei(w, m, Math.min(platz, 1.5), 1.05)) { schmuck(w, m, platz); mal++; }
  }
  // Trennwände: beide Seiten, alle ~2,6 m ein Stück (in Wohnungen hängt dort schon ein Bild)
  if (!wohnt && kat !== KAT.WIRTSHAUS) for (const k of kaesten) {
    if (k.art !== 'wand' || k.w < 1.4 || mal > 80) continue;
    for (const s of [-1, 1]) {
      const w: Wand = { x: k.x - k.uy * s * k.t / 2, y: k.y + k.ux * s * k.t / 2, ux: k.ux, uy: k.uy, nx: -k.uy * s, ny: k.ux * s }, m = Math.max(1, Math.floor(k.w / 2.6));
      const ohne = (q: number) => { const cx = w.x + w.ux * q, cy = w.y + w.uy * q; return !kaesten.some((o) => o !== k && o.h > 1.05 && Math.hypot(o.x - cx, o.y - cy) < Math.max(o.w, o.t) / 2 + 0.75); };
      for (let q = 0; q < m; q++) { const a = (q - (m - 1) / 2) * (k.w / m); if (zf() < 0.65 && ohne(a)) { schmuck(w, a, Math.min(1.7, k.w / m)); mal++; } }
    }
  }
}
