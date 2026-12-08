/**
 * BroLegends: das Kartenbild von oben — einmal gemalt, zweimal gebraucht:
 * als Bodentextur der Bühne und als Minikarte. Die Arena ist eine Eisscholle
 * im Meer: außen Wasser, darauf Schnee, die Lanes als festgetretene Wege, in
 * der Mitte ein zugefrorener Fluss mit der Drachengrube.
 */

import { BRUNNEN, BRUNNEN_RADIUS, HALB_X, HALB_Z, LAGER, NEXUS, WEG } from './karte';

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

  // Dschungel: dunklerer, bläulicher Schnee zwischen den Lanes
  g.fillStyle = 'rgba(120,170,190,0.28)';
  g.beginPath();
  g.roundRect(X(-12.5), Z(-41), 25 * m, 82 * m, 8 * m);
  g.fill();
  for (let i = 0; i < 260; i += 1) {
    const x = (rausch(i, 11) - 0.5) * 2 * HALB_X;
    const z = (rausch(i, 12) - 0.5) * 2 * HALB_Z;
    g.fillStyle = Math.abs(x) < 12 ? `rgba(70,120,140,${0.05 + rausch(i, 13) * 0.07})` : `rgba(140,175,205,${0.05 + rausch(i, 13) * 0.08})`;
    g.beginPath();
    g.ellipse(X(x), Z(z), (1 + rausch(i, 14) * 2.5) * m, (0.6 + rausch(i, 15) * 1.4) * m, rausch(i, 16) * 3, 0, Math.PI * 2);
    g.fill();
  }

  // Zugefrorener Fluss quer durch die Mitte
  g.strokeStyle = '#bfe7f5';
  g.lineWidth = 7.5 * m;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(X(-HALB_X - 4), Z(3));
  g.bezierCurveTo(X(-10), Z(-4), X(10), Z(4), X(HALB_X + 4), Z(-3));
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 0.25 * m;
  for (let i = 0; i < 26; i += 1) {
    const x = (rausch(i, 21) - 0.5) * 2 * HALB_X;
    const z = (rausch(i, 22) - 0.5) * 5;
    g.beginPath();
    g.moveTo(X(x), Z(z));
    g.lineTo(X(x + (rausch(i, 23) - 0.5) * 4), Z(z + (rausch(i, 24) - 0.5) * 2.5));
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
  lane(8.2, 'rgba(120,150,175,0.55)');
  lane(7, '#dcc9a8');
  lane(5.4, '#ead9bb');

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
    const b = BRUNNEN[team]!;
    g.strokeStyle = team === 0 ? 'rgba(40,120,235,0.9)' : 'rgba(235,70,55,0.9)';
    g.lineWidth = 0.5 * m;
    g.setLineDash([1.4 * m, 0.9 * m]);
    g.beginPath();
    g.arc(X(b.x), Z(b.z), BRUNNEN_RADIUS * m, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
  });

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
  }
  g.restore();
}
