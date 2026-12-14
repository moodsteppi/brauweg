/**
 * BroLegends: das Kartenbild von oben — einmal gemalt, zweimal gebraucht:
 * als Bodentextur der Bühne und als Minikarte. Die Arena ist eine Eisscholle
 * im Meer: außen Wasser, darauf Schnee, die Lanes als festgetretene Wege, in
 * der Mitte ein zugefrorener Fluss mit der Drachengrube.
 *
 * Zweite Fassung (Tom, 08.12.2026: „noch zu billig — Texturen, mehr Details"): Die Lanes sind gepflasterte Wege
 * mit Schneerand statt einer hellen Linie, der Schnee hat Wehen und Glitzer, der Fluss Risse und Stege, die
 * Lager einen Steinkreis, die Stützpunkte ein Eisparkett. Alles kommt aus `rausch`, also bei jedem Malen gleich.
 *
 * Dritte Fassung (neue Karte, 14.12.2026): Lanes, Dschungel und Stege folgen dem Schwung der Lanes (`kern/karte.ts`);
 * der Fluss steigt zu den Rändern hin an, so dass die Lanes ihn deutlich schräg kreuzen.
 */

import { LADEN_RADIUS } from './laden';
import { BRUNNEN, BRUNNEN_RADIUS, BUESCHE, HALB_X, HALB_Z, HINDERNISSE, LAGER, NEXUS, TUERME, WEG, biege, grundX, laneX } from './karte';

/** Ausschnitt der Welt, den das Bild zeigt (Meter). */
export const BILD_X = 34;
export const BILD_Z = 68;

/** Weltpunkt → Bildpunkt (0–1). Oben im Bild ist z = −BILD_Z, also die Seite von Team 0. */
export const bildU = (x: number): number => (x + BILD_X) / (BILD_X * 2);
export const bildV = (z: number): number => (z + BILD_Z) / (BILD_Z * 2);

/** Fester „Zufall“ aus zwei Zahlen — das Bild soll bei jedem Malen gleich aussehen. */
function rausch(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Der zugefrorene Fluss: eine flache S-Kurve durch die Drachengrube, punktgespiegelt wie die Karte. In der Mitte
 * liegt er quer, zu den Rändern steigt er an — die Lanes kreuzen ihn darum deutlich schräg.
 */
const FLUSS = [
  { x: -HALB_X - 4, z: -5 },
  { x: -12, z: 3 },
  { x: 12, z: -3 },
  { x: HALB_X + 4, z: 5 },
] as const;

function flussPunkt(t: number): { x: number; z: number } {
  const u = 1 - t;
  const [a, b, c, d] = FLUSS;
  const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const;
  return { x: k[0] * a.x + k[1] * b.x + k[2] * c.x + k[3] * d.x, z: k[0] * a.z + k[1] * b.z + k[2] * c.z + k[3] * d.z };
}

/** Wo der Fluss bei x liegt (die Kurve läuft in x nur vorwärts, also genügt eine Halbierungssuche). */
function flussZ(x: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i += 1) {
    const m = (lo + hi) / 2;
    if (flussPunkt(m).x < x) lo = m;
    else hi = m;
  }
  return flussPunkt((lo + hi) / 2).z;
}

/** Wo eine Lane den Fluss kreuzt und in welche Richtung sie dort läuft — für die Stege. */
export function steg(lane: number): { x: number; z: number; wx: number; wz: number } {
  let z = 0;
  for (let i = 0; i < 12; i += 1) z = flussZ(laneX(lane, z));
  const x = laneX(lane, z);
  const wx = laneX(lane, z + 1) - laneX(lane, z - 1);
  const l = Math.hypot(wx, 2);
  return { x, z, wx: wx / l, wz: 2 / l };
}

export function maleKarte(c: HTMLCanvasElement, breit: number, hoch: number): void {
  c.width = breit;
  c.height = hoch;
  const g = c.getContext('2d');
  if (!g) return;
  const X = (x: number): number => bildU(x) * breit;
  const Z = (z: number): number => bildV(z) * hoch;
  const m = breit / (BILD_X * 2);

  // Meer
  const meer = g.createLinearGradient(0, 0, 0, hoch);
  meer.addColorStop(0, '#2b6f9e');
  meer.addColorStop(0.5, '#215a85');
  meer.addColorStop(1, '#2b6f9e');
  g.fillStyle = meer;
  g.fillRect(0, 0, breit, hoch);
  for (let i = 0; i < 90; i += 1) {
    g.fillStyle = `rgba(255,255,255,${0.04 + rausch(i, 3) * 0.06})`;
    g.beginPath();
    g.ellipse(rausch(i, 1) * breit, rausch(i, 2) * hoch, 6 + rausch(i, 4) * 16, 2 + rausch(i, 5) * 3, 0, 0, Math.PI * 2);
    g.fill();
  }

  // Scholle: abgerundet, mit hellem Eisrand
  const rand = 3.2;
  const scholle = (zu: number): void => {
    g.beginPath();
    g.roundRect(X(-HALB_X - rand - zu), Z(-HALB_Z - rand - zu), (HALB_X + rand + zu) * 2 * m, (HALB_Z + rand + zu) * 2 * m, 9 * m);
  };
  scholle(1.2);
  g.fillStyle = '#9fd6ee';
  g.fill();
  scholle(0);
  const schnee = g.createLinearGradient(0, Z(-HALB_Z), 0, Z(HALB_Z));
  schnee.addColorStop(0, '#e4f0fb');
  schnee.addColorStop(0.5, '#f4f9fd');
  schnee.addColorStop(1, '#fbeeea');
  g.fillStyle = schnee;
  g.fill();
  g.save();
  scholle(0);
  g.clip();

  // Dschungel: dunklerer, bläulicher Schnee zwischen den Lanes — im Grundriss ein Rechteck mit runden Ecken,
  // mit den Lanes gebogen.
  g.fillStyle = 'rgba(120,170,190,0.28)';
  g.beginPath();
  dschungelUmriss().forEach((p, i) => (i === 0 ? g.moveTo(X(p.x), Z(p.z)) : g.lineTo(X(p.x), Z(p.z))));
  g.closePath();
  g.fill();
  // Schneewehen: große weiche Flecken, hell und schattig, damit die Fläche nicht wie ein Blatt Papier liegt.
  for (let i = 0; i < 520; i += 1) {
    const x = (rausch(i, 11) - 0.5) * 2 * (HALB_X + 3);
    const z = (rausch(i, 12) - 0.5) * 2 * (HALB_Z + 3);
    const innen = Math.abs(grundX(x, z)) < 12.5 && Math.abs(z) < 41;
    const hell = rausch(i, 17) > 0.5;
    g.fillStyle = innen ? (hell ? `rgba(190,225,235,${0.06 + rausch(i, 13) * 0.08})` : `rgba(50,105,125,${0.05 + rausch(i, 13) * 0.08})`) : hell ? `rgba(255,255,255,${0.1 + rausch(i, 13) * 0.14})` : `rgba(120,160,200,${0.05 + rausch(i, 13) * 0.09})`;
    g.beginPath();
    g.ellipse(X(x), Z(z), (1.2 + rausch(i, 14) * 3.4) * m, (0.6 + rausch(i, 15) * 1.6) * m, rausch(i, 16) * 3, 0, Math.PI * 2);
    g.fill();
  }
  // Windrippen im Schnee: kurze, gebogene Striche.
  g.lineCap = 'round';
  for (let i = 0; i < 380; i += 1) {
    const x = (rausch(i, 31) - 0.5) * 2 * HALB_X;
    const z = (rausch(i, 32) - 0.5) * 2 * HALB_Z;
    const l = 0.8 + rausch(i, 33) * 2.2;
    g.strokeStyle = rausch(i, 34) > 0.5 ? `rgba(255,255,255,${0.25 + rausch(i, 35) * 0.3})` : `rgba(110,150,185,${0.12 + rausch(i, 35) * 0.14})`;
    g.lineWidth = (0.08 + rausch(i, 36) * 0.1) * m;
    g.beginPath();
    g.moveTo(X(x - l / 2), Z(z));
    g.quadraticCurveTo(X(x), Z(z + (rausch(i, 37) - 0.5) * 0.8), X(x + l / 2), Z(z + (rausch(i, 38) - 0.5) * 0.4));
    g.stroke();
  }
  // Gefrorenes Gras und Moos im Dschungel: dunkle Büschel.
  for (let i = 0; i < 420; i += 1) {
    const z = (rausch(i, 42) - 0.5) * 80;
    const x = biege((rausch(i, 41) - 0.5) * 24, z).x;
    g.strokeStyle = `rgba(${40 + rausch(i, 43) * 30},${95 + rausch(i, 44) * 40},${105 + rausch(i, 45) * 30},${0.3 + rausch(i, 46) * 0.3})`;
    g.lineWidth = 0.09 * m;
    for (let k = -1; k <= 1; k += 1) {
      g.beginPath();
      g.moveTo(X(x), Z(z));
      g.lineTo(X(x + k * 0.22), Z(z - 0.4 - rausch(i, 47 + k) * 0.3));
      g.stroke();
    }
  }
  // Glitzer: winzige weiße Punkte.
  g.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 700; i += 1) {
    const x = (rausch(i, 51) - 0.5) * 2 * HALB_X;
    const z = (rausch(i, 52) - 0.5) * 2 * HALB_Z;
    g.fillRect(X(x), Z(z), 0.09 * m, 0.09 * m);
  }
  // Schatten unter Felsen und Tannen: Die Kulisse steht sonst wie aufgeklebt auf dem Schnee.
  for (const h of HINDERNISSE) {
    const v = g.createRadialGradient(X(h.x), Z(h.z), h.r * 0.3 * m, X(h.x), Z(h.z), h.r * 1.5 * m);
    v.addColorStop(0, 'rgba(40,80,110,0.42)');
    v.addColorStop(1, 'rgba(40,80,110,0)');
    g.fillStyle = v;
    g.beginPath();
    g.arc(X(h.x), Z(h.z), h.r * 1.5 * m, 0, Math.PI * 2);
    g.fill();
  }

  // Zugefrorener Fluss quer durch die Mitte
  const fluss = (breite: number, farbe: string): void => {
    g.strokeStyle = farbe;
    g.lineWidth = breite * m;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(X(FLUSS[0].x), Z(FLUSS[0].z));
    g.bezierCurveTo(X(FLUSS[1].x), Z(FLUSS[1].z), X(FLUSS[2].x), Z(FLUSS[2].z), X(FLUSS[3].x), Z(FLUSS[3].z));
    g.stroke();
  };
  fluss(9, 'rgba(255,255,255,0.75)');
  fluss(7.6, '#8fcfe6');
  fluss(6.2, '#bfe7f5');
  fluss(3, 'rgba(225,246,252,0.7)');
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 0.25 * m;
  for (let i = 0; i < 60; i += 1) {
    const x = (rausch(i, 21) - 0.5) * 2 * HALB_X;
    const z = (rausch(i, 22) - 0.5) * 5 + flussZ(x);
    // Risse im Eis: ein Knick, manchmal ein Ast.
    const kx = x + (rausch(i, 23) - 0.5) * 3;
    const kz = z + (rausch(i, 24) - 0.5) * 1.8;
    g.beginPath();
    g.moveTo(X(x), Z(z));
    g.lineTo(X(kx), Z(kz));
    g.lineTo(X(kx + (rausch(i, 25) - 0.5) * 2.4), Z(kz + (rausch(i, 26) - 0.5) * 1.6));
    if (i % 3 === 0) {
      g.moveTo(X(kx), Z(kz));
      g.lineTo(X(kx + (rausch(i, 27) - 0.5) * 1.6), Z(kz + (rausch(i, 28) - 0.5) * 1.6));
    }
    g.stroke();
  }

  // Lanes: festgetretener Schnee mit dunklerem Saum
  const lane = (weite: number, farbe: string): void => {
    g.strokeStyle = farbe;
    g.lineWidth = weite * m;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const weg of WEG) {
      g.beginPath();
      g.moveTo(X(NEXUS[0].x), Z(NEXUS[0].z));
      for (const p of weg) g.lineTo(X(p.x), Z(p.z));
      g.lineTo(X(NEXUS[1].x), Z(NEXUS[1].z));
      g.stroke();
    }
  };
  // Schneerand, dunkler Saum, Bett aus Erde — darauf die Pflastersteine.
  lane(9.6, 'rgba(255,255,255,0.8)');
  lane(8.2, 'rgba(95,125,150,0.6)');
  lane(7, '#8c7f72');
  lane(6.4, '#a59887');
  const stein = (x: number, z: number, i: number, wx: number, wz: number): void => {
    const hell = 150 + rausch(i, 61) * 60;
    g.fillStyle = `rgb(${hell + 18},${hell + 8},${hell - 8})`;
    g.save();
    g.translate(X(x), Z(z));
    g.rotate(Math.atan2(wz, wx) + (rausch(i, 62) - 0.5) * 0.3);
    const b = (0.55 + rausch(i, 63) * 0.4) * m;
    const t = (0.4 + rausch(i, 64) * 0.25) * m;
    g.beginPath();
    g.roundRect(-b / 2, -t / 2, b, t, 0.12 * m);
    g.fill();
    g.strokeStyle = 'rgba(60,50,45,0.35)';
    g.lineWidth = 0.05 * m;
    g.stroke();
    // Schnee in mancher Fuge.
    if (rausch(i, 65) > 0.72) {
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.fillRect(-b / 2, -t / 2, b * 0.7, t * 0.35);
    }
    g.restore();
  };
  let nr = 0;
  for (const weg of WEG) {
    const punkte = [NEXUS[0], ...weg, NEXUS[1]];
    for (let k = 0; k < punkte.length - 1; k += 1) {
      const a = punkte[k]!;
      const b = punkte[k + 1]!;
      const lang = Math.hypot(b.x - a.x, b.z - a.z);
      const wx = (b.x - a.x) / lang;
      const wz = (b.z - a.z) / lang;
      for (let d = 0; d < lang; d += 0.62) {
        for (let q = -2.7; q <= 2.7; q += 0.82) {
          nr += 1;
          const versatz = (Math.round(d / 0.62) % 2) * 0.4;
          stein(a.x + wx * d - wz * (q + versatz - 0.2) + (rausch(nr, 66) - 0.5) * 0.12, a.z + wz * d + wx * (q + versatz - 0.2) + (rausch(nr, 67) - 0.5) * 0.12, nr, wx, wz);
        }
      }
    }
  }
  // Stege aus Holz, wo die Lanes über den Fluss gehen — längs der Lane gedreht, sie kreuzt ihn ja schräg.
  for (const lane of [0, 1]) {
    const st = steg(lane);
    g.save();
    g.translate(X(st.x), Z(st.z));
    g.rotate(Math.atan2(st.wz, st.wx) - Math.PI / 2);
    g.fillStyle = 'rgba(30,60,80,0.35)';
    g.fillRect(-4.2 * m, -5.2 * m, 8.4 * m, 10.4 * m);
    g.fillStyle = '#6b4a2e';
    g.fillRect(-3.9 * m, -4.9 * m, 7.8 * m, 9.8 * m);
    for (let k = 0; k < 13; k += 1) {
      g.fillStyle = k % 2 === 0 ? '#a9794a' : '#96683d';
      g.fillRect(-3.7 * m, (-4.8 + k * 0.74) * m, 7.4 * m, 0.64 * m);
    }
    g.fillStyle = '#4e3520';
    g.fillRect(-3.9 * m, -4.9 * m, 0.35 * m, 9.8 * m);
    g.fillRect(3.55 * m, -4.9 * m, 0.35 * m, 9.8 * m);
    g.restore();
  }
  // Turmsockel: ein Steinkranz in Teamfarbe unter jedem Turm, dazu der Kreis, in dem er schießt.
  for (const t of TUERME) {
    const f = t.team === 0 ? '70,150,255' : '255,95,80';
    g.strokeStyle = `rgba(${f},0.22)`;
    g.lineWidth = 0.3 * m;
    g.setLineDash([1.2 * m, 1.2 * m]);
    g.beginPath();
    g.arc(X(t.x), Z(t.z), 8.5 * m, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#7d8a96';
    g.beginPath();
    g.arc(X(t.x), Z(t.z), 3 * m, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = `rgba(${f},0.9)`;
    g.lineWidth = 0.45 * m;
    g.stroke();
    g.fillStyle = '#aab6c0';
    g.beginPath();
    g.arc(X(t.x), Z(t.z), 2.3 * m, 0, Math.PI * 2);
    g.fill();
  }

  // Basen: Teamfarbe um Nexus und Brunnen
  NEXUS.forEach((n, team) => {
    const f = team === 0 ? ['rgba(70,150,255,0.55)', 'rgba(70,150,255,0)'] : ['rgba(255,95,80,0.55)', 'rgba(255,95,80,0)'];
    const v = g.createRadialGradient(X(n.x), Z(n.z), 2 * m, X(n.x), Z(n.z), 15 * m);
    v.addColorStop(0, f[0]!);
    v.addColorStop(1, f[1]!);
    g.fillStyle = v;
    g.beginPath();
    g.arc(X(n.x), Z(n.z), 15 * m, 0, Math.PI * 2);
    g.fill();
    // Eisparkett um den Nexus: Ringe und Speichen, wie ein eingelassenes Wappen.
    g.strokeStyle = team === 0 ? 'rgba(210,235,255,0.75)' : 'rgba(255,225,215,0.75)';
    g.lineWidth = 0.22 * m;
    for (const rr of [4.2, 6.4, 8.6]) {
      g.beginPath();
      g.arc(X(n.x), Z(n.z), rr * m, 0, Math.PI * 2);
      g.stroke();
    }
    for (let k = 0; k < 12; k += 1) {
      const w = (k / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(X(n.x + Math.cos(w) * 4.2), Z(n.z + Math.sin(w) * 4.2));
      g.lineTo(X(n.x + Math.cos(w) * 8.6), Z(n.z + Math.sin(w) * 8.6));
      g.stroke();
    }
    const b = BRUNNEN[team]!;
    g.fillStyle = team === 0 ? 'rgba(70,150,255,0.3)' : 'rgba(255,95,80,0.3)';
    g.beginPath();
    g.arc(X(b.x), Z(b.z), BRUNNEN_RADIUS * m, 0, Math.PI * 2);
    g.fill();
    // Bis hierhin hat der Laden offen: eine goldene Punktlinie um den Stützpunkt.
    g.strokeStyle = 'rgba(255,200,60,0.85)';
    g.lineWidth = 0.35 * m;
    g.setLineDash([0.5 * m, 1.1 * m]);
    g.beginPath();
    g.arc(X(b.x), Z(b.z), LADEN_RADIUS * m, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = team === 0 ? 'rgba(40,120,235,0.9)' : 'rgba(235,70,55,0.9)';
    g.lineWidth = 0.5 * m;
    g.setLineDash([1.4 * m, 0.9 * m]);
    g.beginPath();
    g.arc(X(b.x), Z(b.z), BRUNNEN_RADIUS * m, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
  });

  // Büsche: eine Wiese aus hohem Gras — auch auf der Minikarte zu erkennen.
  for (const b of BUESCHE) {
    const v = g.createRadialGradient(X(b.x), Z(b.z), b.r * 0.2 * m, X(b.x), Z(b.z), b.r * 1.15 * m);
    v.addColorStop(0, 'rgba(70,140,62,0.9)');
    v.addColorStop(0.8, 'rgba(96,168,78,0.75)');
    v.addColorStop(1, 'rgba(96,168,78,0)');
    g.fillStyle = v;
    g.beginPath();
    g.arc(X(b.x), Z(b.z), b.r * 1.15 * m, 0, Math.PI * 2);
    g.fill();
  }

  // Lager und Drachengrube
  for (const l of LAGER) {
    const r = l.typ === 'drache' ? 6 : 3.6;
    g.fillStyle = l.typ === 'drache' ? 'rgba(110,70,170,0.34)' : 'rgba(80,110,90,0.26)';
    g.beginPath();
    g.arc(X(l.x), Z(l.z), r * m, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = l.typ === 'drache' ? 'rgba(150,90,220,0.8)' : 'rgba(70,100,80,0.5)';
    g.lineWidth = 0.35 * m;
    g.stroke();
    // Steinkreis um das Lager; die Drachengrube bekommt dazu Brandspuren.
    const steine = l.typ === 'drache' ? 22 : 13;
    for (let k = 0; k < steine; k += 1) {
      const w = (k / steine) * Math.PI * 2 + rausch(k, l.x + 71) * 0.2;
      const hell = 105 + rausch(k, l.z + 72) * 50;
      g.fillStyle = `rgb(${hell},${hell + 8},${hell + 18})`;
      g.beginPath();
      g.ellipse(X(l.x + Math.cos(w) * r), Z(l.z + Math.sin(w) * r), (0.3 + rausch(k, 73) * 0.2) * m, (0.24 + rausch(k, 74) * 0.14) * m, w, 0, Math.PI * 2);
      g.fill();
    }
    if (l.typ === 'drache') {
      for (let k = 0; k < 9; k += 1) {
        const w = rausch(k, 81) * Math.PI * 2;
        const d = rausch(k, 82) * 4.4;
        g.fillStyle = `rgba(60,30,90,${0.14 + rausch(k, 83) * 0.14})`;
        g.beginPath();
        g.ellipse(X(l.x + Math.cos(w) * d), Z(l.z + Math.sin(w) * d), (0.8 + rausch(k, 84) * 1.2) * m, (0.4 + rausch(k, 85) * 0.6) * m, w, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.restore();
}

/** Der Umriss des Dschungels: im Grundriss ein Rechteck (x ±12,5, z ±41) mit runden Ecken, gebogen wie die Lanes. */
function dschungelUmriss(): { x: number; z: number }[] {
  const r = 8;
  const ecken = [
    { x: 12.5 - r, z: 41 - r, w0: 0 },
    { x: -12.5 + r, z: 41 - r, w0: Math.PI / 2 },
    { x: -12.5 + r, z: -41 + r, w0: Math.PI },
    { x: 12.5 - r, z: -41 + r, w0: (Math.PI * 3) / 2 },
  ];
  const punkte: { x: number; z: number }[] = [];
  for (const e of ecken) {
    for (let k = 0; k <= 6; k += 1) {
      const w = e.w0 + (k / 6) * (Math.PI / 2);
      punkte.push({ x: e.x + Math.cos(w) * r, z: e.z + Math.sin(w) * r });
    }
    // Zwischen zwei Ecken die lange Seite in Schritten, damit sie dem Schwung folgt.
    const naechste = ecken[(ecken.indexOf(e) + 1) % 4]!;
    const von = punkte[punkte.length - 1]!;
    const nach = { x: naechste.x + Math.cos(naechste.w0) * r, z: naechste.z + Math.sin(naechste.w0) * r };
    for (let k = 1; k < 20; k += 1) punkte.push({ x: von.x + ((nach.x - von.x) * k) / 20, z: von.z + ((nach.z - von.z) * k) / 20 });
  }
  return punkte.map((p) => biege(p.x, p.z));
}
