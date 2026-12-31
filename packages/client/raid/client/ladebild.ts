// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/ladebild.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Ladebildschirm als kleine Szene (Tom 23.12.: „mach die Ladescreens interaktiver und spannender“): Göttingen bei Nacht – Altes
// Rathaus, Türme der Johanniskirche, Gänseliesel –, Nebel, und je weiter das Laden ist, desto mehr Zombies wanken heran. Maus oder
// Finger führen eine Taschenlampe; wer im Licht steht, weicht zurück (kleiner Zähler).
//
// Gezeichnet wird in einem eigenen Worker auf einer OffscreenCanvas: der Haupt-Thread steht beim Laden immer wieder still (gemessen
// 15 von 59 s, einmal 3,9 s am Stück), dort würde die Szene ständig einfrieren und das Laden bremsen. Geht das nicht (alter
// Browser, Regel gegen blob-Worker), zeichnet dieselbe Funktion sparsam im Haupt-Thread.
//
// Keine zusätzlichen Dateien: alle Umrisse stehen unten als Text. Sie sind aus den eigenen Spieldaten abgezeichnet – Rathaus und
// Johannis aus den gebackenen Kacheln (Blick vom Markt nach Westen), Zombie und Gänseliesel aus public/modelle.

export interface Ladebild {
  /** echter Ladefortschritt 0…1 */
  fortschritt(anteil: number): void;
  /** alles abbauen: Worker, Zeitgeber, Ereignisse, Stile */
  ende(): void;
}

interface Umrisse { zeichen: string; zombie: string[][]; liesel: string }
interface Start { umrisse: Umrisse; b: number; h: number; sparsam: boolean; ruhe: boolean; takt: number }
type Nachricht = { art: 'groesse'; b: number; h: number } | { art: 'stand'; wert: number } | { art: 'licht'; x: number; y: number };
type Flaeche = OffscreenCanvas | HTMLCanvasElement;
type Stift = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const TIPPS = ['Tipp: Die Ausgänge öffnen erst in der letzten Nacht – grüner Kreis auf der Karte.', 'Tipp: Kopfschüsse machen doppelten Schaden.',
  'Tipp: Der Koloss ist langsam, aber hält ein ganzes Magazin aus – lieber ausweichen.', 'Tipp: Mit H heilen, mit R nachladen, mit Q die Waffe wechseln.', 'Tipp: Beute steckt in Kisten – E gedrückt halten, bis der Deckel aufspringt.',
  'Tipp: Neben dem Nahkampf hast du fünf freie Plätze für Waffen, Verbände, Westen und Granaten. Was in der Hand liegt, benutzt du mit der Feuertaste.', 'Tipp: Grüne Munitionskisten haben eine Waffe drin, beschlagene Truhen etwas Wertvolles.',
  'Tipp: Im Versteck sind deine Sachen sicher – Barrikaden halten Zombies auf.', 'Tipp: Den Link aus der Adresszeile teilen holt Freunde in dein Team.'];
const TIPP_SEKUNDEN = 6;

const STIL = `
#laden.szene { justify-content: flex-start; gap: 6px; padding-top: max(4.5vh, env(safe-area-inset-top)); box-sizing: border-box; cursor: crosshair; touch-action: none; background: #0a0d18; overflow: hidden; }
#laden.szene > * { pointer-events: none; }
#laden.szene > h1, #laden.szene > .unter, #laden.szene > .mitmachen { position: relative; }
#laden.szene > canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
#laden.szene h1 { filter: drop-shadow(0 2px 10px #000c); }
#laden.szene .unter { opacity: .85; text-shadow: 0 1px 4px #000; }
#laden.szene .leiste { position: absolute; left: 50%; bottom: 82px; transform: translateX(-50%); margin: 0; background: #05070cb0; box-shadow: 0 0 0 1px #ffffff2e, 0 2px 12px #000a; }
#laden.szene .was { position: absolute; left: 0; right: 0; bottom: 56px; text-align: center; opacity: .95; text-shadow: 0 1px 3px #000, 0 0 8px #000; }
#laden.szene .tipp { bottom: 22px; opacity: .85; text-shadow: 0 1px 3px #000, 0 0 8px #000; transition: opacity .35s; }
#laden.szene .tipp.wechsel { opacity: 0; }
#laden.szene .zaehler { position: absolute; right: calc(env(safe-area-inset-right) + 22px); top: 18px; padding: 6px 14px 7px; border-radius: 11px; background: linear-gradient(180deg, #1d1828e6, #120f19e6); border: 1px solid #d9a85a59; font: 600 12px/1.2 system-ui, sans-serif; text-align: center; color: #cfc6b8; }
#laden.szene .zaehler b { display: block; font-size: 24px; line-height: 1.05; color: #ffd27a; font-variant-numeric: tabular-nums; }
#laden.szene .mitmachen { font-size: 14px; color: #ffe2a6; text-shadow: 0 1px 4px #000, 0 0 10px #000; transition: opacity .5s; }
#laden.szene .mitmachen.aus { opacity: 0; }
@media (max-height: 480px) {
  #laden.szene { padding-top: 10px; gap: 2px; } #laden.szene h1 { font-size: 26px; } #laden.szene .unter { font-size: 12px; } #laden.szene .mitmachen { font-size: 12px; }
  #laden.szene .leiste { bottom: 52px; height: 8px; } #laden.szene .was { bottom: 31px; font-size: 12px; } #laden.szene .tipp { bottom: 10px; font-size: 12px; }
  #laden.szene .zaehler { top: 10px; right: calc(env(safe-area-inset-right) + 12px); padding: 4px 10px 5px; font-size: 11px; } #laden.szene .zaehler b { font-size: 19px; }
}
@media (prefers-reduced-motion: reduce) { #laden.szene .tipp, #laden.szene .mitmachen, #laden.szene .leiste div { transition: none; } }
`;

/** Zeichnet die Szene. Läuft als Text im Worker, deshalb darf sie NICHTS von außerhalb ihrer Klammern benutzen. */
function zeichner(leinwand: Flaeche, start: Start, melde: (zahl: number) => void) {
  const g = leinwand.getContext('2d', { alpha: false }) as Stift;
  const { umrisse, sparsam, ruhe } = start;
  let B = 0, H = 0, stand = 0, gezeigt = 0, laeuft = true;
  const neu = (b: number, h: number): [Flaeche, Stift] => {
    const c: Flaeche = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(b, h) : Object.assign(document.createElement('canvas'), { width: b, height: h });
    return [c, c.getContext('2d') as Stift];
  };
  /** wiederholbarer Zufall: die Stadt sieht jedes Mal gleich aus */
  const wuerfel = (saat: number) => () => { saat = (saat + 0x6d2b79f5) | 0; let t = Math.imul(saat ^ (saat >>> 15), 1 | saat); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const misch = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
  const klemm = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  // ---------- Umrisse auspacken: Punktabstände als ein Zeichen, größere als „!“ und zwei; Leerzeichen trennt Züge, „|“ Helligkeitsstufen ----------
  interface Umriss { stufen: Path2D[]; kopf: [number, number] }
  const Z = umrisse.zeichen, M = (Z.length - 1) >> 1;
  const auspacken = (text: string): Umriss => {
    let oben = 1e9; const alle: [number, number][] = [];
    const stufen = text.split('|').map((ebene, nr) => {
      const p = new Path2D();
      for (const zug of ebene.split(' ')) {
        let i = 0, x = 0, y = 0, erst = true;
        const zahl = () => { if (zug[i] !== '!') return Z.indexOf(zug[i++]) - M; const v = Z.indexOf(zug[i + 1]) * Z.length + Z.indexOf(zug[i + 2]) - 1000; i += 3; return v; };
        while (i < zug.length) { x += zahl(); y += zahl(); if (erst) p.moveTo(x, y); else p.lineTo(x, y); erst = false; if (!nr) { alle.push([x, y]); oben = Math.min(oben, y); } }
        p.closePath();
      }
      return p;
    });
    const k = alle.filter((q) => q[1] < oben + 34), xs = k.map((q) => q[0]);
    return { stufen, kopf: [(Math.min(...xs) + Math.max(...xs)) / 2, oben + 27] };
  };
  const zombieBilder = umrisse.zombie.map((r) => r.map(auspacken)), liesel = auspacken(umrisse.liesel);

  // ---------- Kulisse: einmal dunkel, einmal angeleuchtet (nur dort zu sehen, wo die Lampe hinzeigt) ----------
  const HORIZONT = 0.6, FUSS = 0.655;
  let dunkel!: Flaeche, hell!: Flaeche, lieselDunkel!: Flaeche, lieselHell!: Flaeche, nebel!: Flaeche, fleck!: Flaeche, fleckStift!: Stift, rand!: Flaeche;
  let fenster: { x: number; y: number; b: number; h: number; ab: number; puls: number }[] = [];
  let lieselOrt = { x: 0, y: 0, b: 0, h: 0, fuss: 0 };
  const zug = (s: Stift, p: number[]) => { s.beginPath(); for (let i = 0; i < p.length; i += 2) if (i) s.lineTo(p[i], p[i + 1]); else s.moveTo(p[0], p[1]); s.closePath(); s.fill(); };

  function johannis(s: Stift, licht: boolean) { // 12 Einheiten je Meter, Boden bei y = 815
    const [grund, seite, dach, tief, front] = licht ? ['#8d7f6a', '#5d5447', '#59626b', '#1b1a1c', '#a08f76'] : ['#1a213a', '#141a2f', '#1d2541', '#0c1020', '#1f2745'];
    s.fillStyle = grund;
    zug(s, [106, 815, 106, 470, 101, 462, 101, 402, 109, 398, 114, 338, 119, 398, 112, 398, 112, 303, 107, 303, 107, 294, 112, 294, 112, 204, 108, 203, 108, 195, 146, 181, 146, 158, 142, 158, 164, 140, 166, 129, 168, 140, 190, 158, 187, 158, 187, 181, 223, 195, 223, 203,
      220, 204, 220, 294, 224, 294, 224, 303, 220, 303, 220, 362, 252, 312, 251, 300, 257, 300, 256, 312, 285, 362, 286, 303, 282, 303, 282, 294, 286, 294, 286, 203, 282, 203, 282, 183, 300, 183, 295, 167, 318, 153, 320, 140, 317, 140, 335, 62, 354, 140, 351, 140, 351, 153, 377, 167,
      372, 183, 388, 183, 388, 203, 385, 203, 385, 294, 389, 294, 389, 303, 385, 303, 378, 398, 382, 338, 388, 398, 396, 402, 396, 462, 389, 470, 389, 815]);
    s.fillStyle = seite; for (const x of [112, 286]) { s.fillRect(x, 204, 31, 216); s.fillRect(x + 76, 204, x === 112 ? 32 : 23, 216); } // abgewandte Achteckseiten
    s.fillStyle = front; s.fillRect(143, 204, 45, 216); s.fillRect(317, 204, 45, 216);
    s.fillStyle = dach; zug(s, [108, 196, 146, 181, 187, 181, 223, 196]); zug(s, [142, 158, 166, 138, 190, 158]); zug(s, [317, 140, 335, 62, 354, 140]); zug(s, [295, 167, 318, 153, 351, 153, 377, 167]);
    s.fillStyle = tief; // Schallfenster
    for (const [x, b] of [[118, 19], [149, 33], [193, 20], [291, 19], [323, 33], [362, 19]]) { s.beginPath(); s.moveTo(x, 292); s.lineTo(x, 236); s.quadraticCurveTo(x + b * 0.1, 220, x + b / 2, 212); s.quadraticCurveTo(x + b * 0.9, 220, x + b, 236); s.lineTo(x + b, 292); s.fill(); }
    s.fillStyle = dach; zug(s, [234, 484, 108, 672, 108, 815, 389, 815, 389, 672]); s.fillStyle = grund; zug(s, [232, 510, 150, 632, 150, 815, 312, 815, 312, 632]);
  }
  function rathaus(s: Stift, licht: boolean) { // 14 Einheiten je Meter, Boden bei y = 468
    const [wand, dach, dachL, tief, laube, stein] = licht ? ['#a3967b', '#7c4433', '#8d5140', '#17171a', '#b3a487', '#8a5a46'] : ['#0f1424', '#141a2e', '#182038', '#070a13', '#131930', '#1b2340'];
    s.fillStyle = dach; zug(s, [129, 330, 129, 224, 364, 224, 364, 154, 405, 154, 405, 125, 402, 123, 402, 100, 408, 84, 414, 60, 419, 10, 422, 0, 425, 10, 430, 60, 437, 84, 443, 100, 443, 123, 438, 125, 438, 154, 620, 154, 668, 240, 668, 330]);
    s.fillStyle = dachL; zug(s, [402, 100, 408, 84, 414, 60, 419, 10, 422, 0, 422, 100]); s.fillStyle = tief; s.fillRect(407, 105, 9, 16); s.fillRect(419, 105, 9, 16); s.fillRect(431, 105, 8, 16);
    s.fillStyle = wand; s.fillRect(120, 324, 250, 144); s.fillRect(364, 249, 305, 219); for (let x = 364; x < 664; x += 20.2) s.fillRect(x, 237, 12.5, 14); // Zinnenkranz
    zug(s, [666, 230, 672, 230, 672, 237, 684, 237, 684, 230, 691, 230, 691, 265, 688, 268, 688, 305, 679, 325, 670, 305]); s.fillRect(664, 323, 33, 145); // Eckturm
    s.fillStyle = stein; s.fillRect(364, 251, 305, 3); s.fillRect(364, 366, 305, 3); s.fillRect(120, 324, 76, 3);
    s.fillStyle = laube; zug(s, [195, 468, 195, 322, 191, 310, 210, 310, 270, 240, 330, 310, 346, 310, 346, 322, 343, 322, 343, 468]);
    s.fillStyle = stein; zug(s, [238, 326, 268, 281, 299, 326, 293, 326, 268, 290, 245, 326]); s.fillRect(191, 310, 155, 3);
    s.fillStyle = tief; for (const x of [213, 255, 298]) { s.beginPath(); s.moveTo(x, 440); s.lineTo(x, 395); s.quadraticCurveTo(x + 16, 366, x + 32, 395); s.lineTo(x + 32, 440); s.fill(); }
    for (const [x, y, b, h] of FENSTER_RATHAUS) { s.fillStyle = stein; s.fillRect(x - 3, y - 3, b + 6, h + 6); s.fillStyle = tief; s.fillRect(x, y, b, h); }
    s.fillStyle = laube; s.fillRect(346, 438, 330, 30); s.fillStyle = stein; s.fillRect(346, 436, 330, 3); // Terrasse
  }
  const FENSTER_RATHAUS: [number, number, number, number][] = [385, 437, 489, 541, 593, 635].flatMap((x, i): [number, number, number, number][] => [[x, 284, i < 5 ? 26 : 18, 52], [x, 384, i < 5 ? 24 : 16, 34]]).concat([[140, 352, 18, 34], [168, 352, 18, 34], [259, 336, 20, 24]]);

  /** Fenster, vor denen gleich ein Haus steht, wieder streichen */
  const verdecken = (x: number, b: number) => { fenster = fenster.filter((f) => f.x + f.b < x || f.x > x + b); };
  /** Bürgerhaus mit Giebel zum Markt; Fachwerk nur im Licht deutlich */
  function giebelhaus(s: Stift, x: number, fuss: number, b: number, h: number, licht: boolean, fern: number, zufall: () => number, mitFenster: boolean) {
    const trauf = h * (0.5 + zufall() * 0.12), schief = (zufall() - 0.5) * b * 0.06, wand = licht ? ['#94866f', '#a58f6c', '#857c72'][Math.floor(zufall() * 3)] : misch([9, 12, 22], [34, 43, 72], fern);
    s.fillStyle = wand; zug(s, [x, fuss, x, fuss - trauf, x + b / 2 + schief, fuss - h, x + b, fuss - trauf, x + b, fuss]);
    s.fillStyle = licht ? '#4b2f27' : misch([13, 17, 31], [40, 50, 82], fern); const d = b * 0.06;
    zug(s, [x - d, fuss - trauf + d, x + b / 2 + schief, fuss - h - d, x + b + d, fuss - trauf + d, x + b + d * 0.2, fuss - trauf + d * 1.8, x + b / 2 + schief, fuss - h + d, x - d * 0.2, fuss - trauf + d * 1.8]);
    if (zufall() < 0.6) s.fillRect(x + b * 0.7, fuss - trauf - (h - trauf) * 0.72, b * 0.09, (h - trauf) * 0.42);
    const reihen = b > H * 0.12 ? 3 : 2, je = b > H * 0.12 ? 4 : 3;
    s.strokeStyle = licht ? '#3a2a20' : misch([15, 20, 36], [38, 47, 78], fern); s.lineWidth = Math.max(0.6, b * 0.018);
    s.beginPath(); for (let r = 0; r <= reihen; r++) { const y = fuss - trauf * (0.3 + 0.7 * r / reihen); s.moveTo(x, y); s.lineTo(x + b, y); } for (let k = 1; k < je; k++) { s.moveTo(x + b * k / je, fuss - trauf); s.lineTo(x + b * k / je, fuss - trauf * 0.3); } s.stroke();
    for (let r = 0; r < reihen; r++) for (let k = 0; k < je; k++) {
      const fb = b / je * 0.42, fh = trauf * 0.7 / reihen * 0.55, fx = x + b * (k + 0.5) / je - fb / 2, fy = fuss - trauf * (0.3 + 0.7 * (r + 1) / reihen) + trauf * 0.7 / reihen * 0.22;
      s.fillStyle = licht ? '#15161a' : misch([5, 7, 13], [24, 31, 54], fern); s.fillRect(fx, fy, fb, fh);
      const an = zufall(); if (mitFenster && an < 0.4) fenster.push({ x: fx, y: fy, b: fb, h: fh, ab: 0.06 + zufall() * 0.9, puls: zufall() * 9 });
    }
  }

  function kulisse() {
    fenster = [];
    const fuss = H * FUSS, mond = { x: B * 0.665, y: H * 0.235, r: H * 0.085 };
    const bauen = (licht: boolean): Flaeche => {
      const [c, s] = neu(B, H), zufall = wuerfel(7);
      if (!licht) {
        const h = s.createLinearGradient(0, 0, 0, fuss); h.addColorStop(0, '#070a17'); h.addColorStop(0.45, '#141b38'); h.addColorStop(0.8, '#2f3a62'); h.addColorStop(1, '#56618a'); s.fillStyle = h; s.fillRect(0, 0, B, H);
        const st = wuerfel(3); for (let i = 0; i < (sparsam ? 90 : 170); i++) { s.fillStyle = `rgba(214,224,255,${(0.15 + st() * 0.6).toFixed(2)})`; const r = st() < 0.12 ? 1.8 : 1; s.fillRect(st() * B, st() * st() * H * 0.5, r, r); }
        const hof = s.createRadialGradient(mond.x, mond.y, mond.r * 0.8, mond.x, mond.y, mond.r * 6); hof.addColorStop(0, 'rgba(214,220,240,.42)'); hof.addColorStop(0.3, 'rgba(150,165,210,.16)'); hof.addColorStop(1, 'rgba(120,140,200,0)'); s.fillStyle = hof; s.fillRect(0, 0, B, H);
        const mf = s.createRadialGradient(mond.x - mond.r * 0.3, mond.y - mond.r * 0.3, 0, mond.x, mond.y, mond.r); mf.addColorStop(0, '#f6f3e4'); mf.addColorStop(1, '#cfd0cf'); s.fillStyle = mf; s.beginPath(); s.arc(mond.x, mond.y, mond.r, 0, 7); s.fill();
        s.fillStyle = 'rgba(140,146,160,.17)'; for (const [a, b, r] of [[-0.35, -0.2, 0.24], [0.1, -0.42, 0.16], [0.22, 0.12, 0.3], [-0.2, 0.4, 0.2], [0.52, -0.2, 0.12]]) { s.beginPath(); s.arc(mond.x + a * mond.r, mond.y + b * mond.r, r * mond.r, 0, 7); s.fill(); }
      }
      // ferne Dächer
      for (let x = -B * 0.02; x < B; ) { const b = H * (0.05 + zufall() * 0.045); giebelhaus(s, x, fuss, b, H * (0.1 + zufall() * 0.055), licht, 0.85, zufall, !licht); x += b * 0.93; }
      const mj = H * 0.55 / 753; if (!licht) verdecken(B * 0.665 - 146 * mj, 292 * mj); s.save(); s.translate(B * 0.665 - 247 * mj, fuss - 815 * mj); s.scale(mj, mj); johannis(s, licht); s.restore();
      if (!licht) { const d = s.createLinearGradient(0, fuss - H * 0.3, 0, fuss); d.addColorStop(0, 'rgba(96,110,156,0)'); d.addColorStop(1, 'rgba(96,110,156,.42)'); s.fillStyle = d; s.fillRect(0, fuss - H * 0.3, B, H * 0.3); } // Dunst vor der Kirche
      for (const [x, b, h] of [[0.12, 0.15, 0.24], [0.2, 0.12, 0.21], [0.745, 0.13, 0.22], [0.81, 0.15, 0.25], [0.885, 0.13, 0.2]]) { if (!licht) verdecken(B * x, H * b); giebelhaus(s, B * x, fuss + H * 0.004, H * b, H * h, licht, 0.35, zufall, !licht); }
      const mr = H * 0.4 / 468, rx = B * 0.4 - 408 * mr, ry = fuss + H * 0.008 - 468 * mr; if (!licht) verdecken(rx + 120 * mr, 577 * mr); s.save(); s.translate(rx, ry); s.scale(mr, mr); rathaus(s, licht); s.restore();
      if (!licht) FENSTER_RATHAUS.forEach(([x, y, b, h], i) => fenster.push({ x: rx + x * mr, y: ry + y * mr, b: b * mr, h: h * mr, ab: 0.1 + ((i * 7) % FENSTER_RATHAUS.length) / FENSTER_RATHAUS.length * 0.86, puls: i }));
      // Marktplatz: Pflasterreihen, nach vorn größer
      const boden = s.createLinearGradient(0, fuss, 0, H); for (const [a, f] of licht ? [[0, '#4d4a44'], [1, '#7a7468']] as const : [[0, '#2a3252'], [0.25, '#161c31'], [1, '#080a12']] as const) boden.addColorStop(a, f); s.fillStyle = boden; s.fillRect(0, fuss, B, H - fuss);
      const st = wuerfel(11); let y = fuss + H * 0.006;
      while (y < H) {
        const t = (y - HORIZONT * H) / (H * (1 - HORIZONT)), hr = Math.max(1.6, H * 0.034 * t), br = hr * 2.1; let x = -st() * br;
        while (x < B) { const b = br * (0.75 + st() * 0.5), v = st(); s.fillStyle = licht ? `rgba(${v < 0.5 ? '20,18,16' : '226,214,190'},${(0.1 + 0.22 * v).toFixed(2)})` : `rgba(${v < 0.55 ? '2,3,8' : '122,140,196'},${(v < 0.55 ? 0.28 : 0.13 * v).toFixed(2)})`; s.beginPath(); s.ellipse(x + b / 2, y + hr / 2, b * 0.46, hr * 0.42, 0, 0, 7); s.fill(); x += b; }
        y += hr;
      }
      if (!licht) { // nasses Pflaster spiegelt den Mond
        s.save(); s.globalCompositeOperation = 'lighter'; s.translate(mond.x, fuss); s.scale(1, 3.4); const sp = s.createRadialGradient(0, H * 0.02, 0, 0, H * 0.02, H * 0.13); sp.addColorStop(0, 'rgba(120,134,178,.34)'); sp.addColorStop(1, 'rgba(120,134,178,0)'); s.fillStyle = sp; s.fillRect(-H * 0.2, 0, H * 0.4, H * 0.16); s.restore();
      }
      return c;
    };
    dunkel = bauen(false); hell = bauen(true);
    // Gänseliesel vorn: Schale, Laube und Figur aus dem Modell, Säule und Sockel dazu
    const ml = H * 0.56 / 615, fl = H * 0.79; lieselOrt = { x: B * 0.862 - 150 * ml, y: fl - 640 * ml, b: Math.ceil(300 * ml), h: Math.ceil(660 * ml), fuss: fl };
    const figur = (licht: boolean): Flaeche => {
      const [c, s] = neu(lieselOrt.b, lieselOrt.h); s.scale(ml, ml); s.translate(150, 640);
      const [a, b] = licht ? ['#1e2422', '#9db0a2'] : ['#05070d', '#151c31'];
      s.fillStyle = a; s.fillRect(-10, -400, 20, 300); // Säule unter der Figur
      zug(s, [-120, 0, -112, -26, 112, -26, 120, 0]); zug(s, [-46, -26, -34, -52, -38, -100, 38, -100, 34, -52, 46, -26]); s.fillStyle = b; s.fillRect(-112, -26, 224, 4); s.fillRect(-10, -300, 5, 180);
      s.fillStyle = a; s.fill(liesel.stufen[0], 'evenodd'); s.fillStyle = b; s.fill(liesel.stufen[1], 'evenodd');
      return c;
    };
    lieselDunkel = figur(false); lieselHell = figur(true);
    // Randabdunklung
    const [rc, rs] = neu(Math.ceil(B / 8), Math.ceil(H / 8)); rs.scale(1 / 8, 1 / 8); const v = rs.createRadialGradient(B / 2, H * 0.5, H * 0.45, B / 2, H * 0.5, B * 0.62); v.addColorStop(0, 'rgba(3,4,9,0)'); v.addColorStop(1, 'rgba(3,4,9,.72)'); rs.fillStyle = v; rs.fillRect(0, 0, B, H);
    const u = rs.createLinearGradient(0, H * 0.8, 0, H); u.addColorStop(0, 'rgba(3,4,9,0)'); u.addColorStop(1, 'rgba(3,4,9,.8)'); rs.fillStyle = u; rs.fillRect(0, 0, B, H); rand = rc;
    [fleck, fleckStift] = neu(Math.ceil(H * 0.4), Math.ceil(H * 0.4));
  }
  /** Nebelschwaden: weiches Rauschen, waagerecht nahtlos */
  function nebelBauen() {
    const w = 256, h = 64, [c, s] = neu(w, h), bild = s.createImageData(w, h), z = wuerfel(5), feld = Array.from({ length: 4 }, (_, o) => Float32Array.from({ length: (8 << o) * ((4 << o) + 1) }, z));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let n = 0; for (let o = 0; o < 4; o++) { const nx = 8 << o, fx = x / w * nx, fy = y / h * (4 << o), ix = Math.floor(fx), iy = Math.floor(fy), g2 = (t: number) => t * t * (3 - 2 * t), a = g2(fx - ix), b = g2(fy - iy), f = (i: number, j: number) => feld[o][(i % nx) + j * nx]; n += ((f(ix, iy) * (1 - a) + f(ix + 1, iy) * a) * (1 - b) + (f(ix, Math.min(iy + 1, 4 << o)) * (1 - a) + f(ix + 1, Math.min(iy + 1, 4 << o)) * a) * b) * 0.5 ** (o + 1); }
      const i = (y * w + x) * 4; bild.data[i] = 158; bild.data[i + 1] = 172; bild.data[i + 2] = 212; bild.data[i + 3] = 255 * klemm((n - 0.34) * 2.1) * Math.sin(Math.PI * (y + 0.5) / h) ** 1.3;
    }
    s.putImageData(bild, 0, 0); nebel = c;
  }
  function schwaden(t: number, tempo: number, y: number, h: number, breit: number, a: number) {
    const b = Math.round(B * breit); let x = -Math.round((((t * tempo * H) % b) + b) % b); g.globalAlpha = a; for (; x < B; x += b) g.drawImage(nebel, x, y * H, b, h * H); g.globalAlpha = 1;
  }

  // ---------- Zombies: tiefe 0 = hinten am Rathaus, 1 = direkt vor einem ----------
  interface Gestalt { bahn: number; tiefe: number; tempo: number; phase: number; bild: Umriss[]; spiegel: boolean; gross: number; ab: number; licht: number; belichtet: number; flucht: number; ruhe: number; wank: number; weite: number }
  const z0 = wuerfel(21), gestalten: Gestalt[] = [];
  const ANZAHL = sparsam ? 7 : 10;
  for (let i = 0; i < ANZAHL; i++) {
    const bahn = (((i * 0.618) % 1) * 2 - 1) * 0.95, rechts = bahn < 0, zweite = z0() < 0.5; // Blick zur Mitte
    gestalten.push({ bahn, tiefe: -0.04 - z0() * 0.1, tempo: 0.05 + z0() * 0.045, phase: z0(), bild: zombieBilder[zweite ? 1 : 0], spiegel: zweite === rechts, gross: 0.93 + z0() * 0.16, ab: i < 3 ? 0 : (i - 2) / ANZAHL * 0.85, licht: 0, belichtet: 0, flucht: 0, ruhe: 0, wank: z0() * 6, weite: z0() });
  }
  const lampe = { x: 0.5, y: 0.7, zx: 0.5, zy: 0.7, r: 0.15, selbst: 0, an: 1 };
  let zahl = 0;
  const ort = (z: Gestalt) => { const t = klemm(z.tiefe) ** 1.25, fuss = H * (FUSS + 0.012 + (0.93 - FUSS) * t); return { x: B / 2 + z.bahn * B * (0.3 + 0.13 * t), fuss, m: (fuss - H * HORIZONT) * 1.36 * z.gross / 400 }; };

  function bewegen(dt: number) {
    gezeigt += (stand - gezeigt) * Math.min(1, dt * 1.5); lampe.selbst += dt;
    // Ohne Eingabe schwenkt die Lampe von selbst langsam über den Platz (zählt nicht)
    const eigen = lampe.selbst < 5; if (!eigen) { const t = lampe.selbst - 5; lampe.zx = 0.5 + 0.34 * Math.sin(t * 0.45); lampe.zy = 0.7 + 0.05 * Math.sin(t * 0.9); }
    const zieh = 1 - Math.exp(-dt * (eigen ? 22 : 2)); lampe.x += (lampe.zx - lampe.x) * zieh; lampe.y += (lampe.zy - lampe.y) * zieh;
    const lx = lampe.x * B, ly = lampe.y * H, r = lampe.r * H;
    for (const z of gestalten) {
      if (gezeigt < z.ab) continue;
      const o = ort(z), hoch = 400 * o.m, dx = (o.x - lx) / (r + hoch * 0.16), dy = Math.max(0, o.fuss - hoch - ly, ly - o.fuss) / r;
      const trifft = klemm(1.25 - Math.hypot(dx, dy) * 1.25) * lampe.an; z.licht += (trifft - z.licht) * Math.min(1, dt * 14);
      if (z.flucht > 0) { // weicht zurück, vom Licht weg
        z.flucht -= dt; z.tiefe = Math.max(-0.02, z.tiefe - dt * 0.52 * klemm(z.flucht * 2.5)); z.bahn = klemm(z.bahn + Math.sign(o.x - lx || 1) * dt * 0.12, -1.02, 1.02); z.phase -= dt * 1.5; if (z.flucht <= 0) z.ruhe = 0.5 + z.gross * 0.4;
      } else if (z.ruhe > 0) z.ruhe -= dt;
      else {
        const ziel = (0.2 + 0.72 * gezeigt) * (0.72 + 0.28 * z.weite); z.belichtet = trifft > 0.3 ? z.belichtet + dt * trifft : Math.max(0, z.belichtet - dt);
        const v = z.tiefe < ziel ? z.tempo * (0.6 + gezeigt) * (1 - 0.8 * klemm(z.licht)) : 0; z.tiefe += v * dt; z.phase += dt * (v > 0 ? 0.62 : 0.22);
        if (z.belichtet > 0.32) { z.belichtet = 0; z.flucht = 1.1; if (eigen) melde(++zahl); }
      }
      z.wank += dt * 0.7;
    }
  }

  const FERN = [52, 63, 100], NAH = [6, 8, 14], NAH1 = [17, 23, 40], NAH2 = [30, 40, 66], L0 = [20, 26, 22], L1 = [78, 98, 80], L2 = [186, 200, 158];
  function gestaltZeichnen(z: Gestalt) {
    const o = ort(z), t = klemm(z.tiefe) ** 0.6, da = klemm((z.tiefe + 0.04) / 0.07), n = z.bild.length, u = z.bild[((Math.floor(z.phase * n) % n) + n) % n], l = klemm(z.licht) * (0.55 + 0.45 * t);
    if (da <= 0) return;
    g.globalAlpha = 0.36 * da; g.fillStyle = '#020308'; g.beginPath(); g.ellipse(o.x, o.fuss, 95 * o.m, 15 * o.m, 0, 0, 7); g.fill(); g.globalAlpha = da;
    const zittern = z.belichtet > 0 && !ruhe ? Math.sin(z.wank * 140) * 4 * o.m : 0, neig = Math.sin(z.wank * 2) * 0.045 + (z.flucht > 0 ? 0.1 * klemm(z.flucht * 3) * (z.spiegel ? 1 : -1) * (z.bild === zombieBilder[1] ? -1 : 1) : 0);
    // Lampe in den Maßen der Gestalt: hell ist nur, was wirklich im Kegel liegt
    const vx = lampe.x * B - o.x - zittern, vy = lampe.y * H - o.fuss, c = Math.cos(neig), s0 = Math.sin(neig), gx = (vx * c + vy * s0) / (z.spiegel ? -o.m : o.m), gy = (vy * c - vx * s0) / o.m, gr = lampe.r * H * 1.25 / o.m;
    g.save(); g.translate(o.x + zittern, o.fuss); g.rotate(neig); g.scale(z.spiegel ? -o.m : o.m, o.m);
    [[NAH, L0], [NAH1, L1], [NAH2, L2]].forEach(([a, b], i) => { const aus = a.map((v, k) => v + (FERN[k] - v) * (1 - t) * 0.85);
      if (l < 0.02) g.fillStyle = misch(aus, aus, 0); else { const v = g.createRadialGradient(gx, gy, 0, gx, gy, gr), voll = 0.7 + 0.3 * t; v.addColorStop(0, misch(aus, b, voll)); v.addColorStop(0.45, misch(aus, b, voll * 0.8)); v.addColorStop(0.75, misch(aus, b, voll * 0.28)); v.addColorStop(1, misch(aus, aus, 0)); g.fillStyle = v; }
      g.fill(u.stufen[i], 'evenodd'); });
    if (l < 0.6) { // glimmende Augen, solange kein Licht darauf fällt
      g.globalAlpha = da * (0.35 + 0.65 * t) * (1 - l / 0.6); g.fillStyle = '#ff5a2a'; const [kx, ky] = u.kopf, s = z.bild === zombieBilder[1] ? -5 : 5; g.beginPath(); g.arc(kx + s - 7, ky, 3.4, 0, 7); g.arc(kx + s + 7, ky + 1, 3.4, 0, 7); g.fill();
      g.globalAlpha *= 0.1; for (const r of [9, 14, 20]) { g.beginPath(); g.arc(kx + s, ky, r, 0, 7); g.fill(); }
    }
    g.restore(); g.globalAlpha = 1;
  }
  /** Lichtfleck: die angeleuchtete Fassung nur im Kreis der Lampe */
  function anleuchten(q: Flaeche, qx: number, qy: number, a: number) {
    const f = fleck.width, r = f / 2, lx = lampe.x * B, ly = lampe.y * H, s = fleckStift; s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, f, f); s.drawImage(q, qx - lx + r, qy - ly + r);
    s.globalCompositeOperation = 'destination-in'; const v = s.createRadialGradient(r, r, 0, r, r, r); v.addColorStop(0, 'rgba(0,0,0,.95)'); v.addColorStop(0.5, 'rgba(0,0,0,.72)'); v.addColorStop(0.78, 'rgba(0,0,0,.2)'); v.addColorStop(1, 'rgba(0,0,0,0)'); s.fillStyle = v; s.fillRect(0, 0, f, f);
    g.globalAlpha = a * lampe.an; g.drawImage(fleck, lx - r, ly - r); g.globalAlpha = 1;
  }
  function zeichnen(t: number) {
    const lx = lampe.x * B, ly = lampe.y * H, r = lampe.r * H;
    g.globalCompositeOperation = 'source-over'; g.drawImage(dunkel, 0, 0);
    for (const f of fenster) if (stand >= f.ab) { // je weiter das Laden, desto mehr Fenster sind hell
      g.globalAlpha = ruhe ? 0.85 : 0.78 + 0.14 * Math.sin(t * 2.3 + f.puls) * Math.sin(t * 5.1 + f.puls * 2); g.fillStyle = '#ffb648'; g.fillRect(f.x, f.y, f.b, f.h); g.globalAlpha *= 0.16; g.fillRect(f.x - f.b * 0.5, f.y - f.h * 0.35, f.b * 2, f.h * 1.7); } g.globalAlpha = 1;
    anleuchten(hell, 0, 0, 0.8);
    schwaden(t, 0.012, 0.5, 0.24, 0.9, 0.5);
    const reihe = gestalten.filter((z) => gezeigt >= z.ab).sort((a, b) => a.tiefe - b.tiefe); let lieselDa = false;
    const brunnen = () => { lieselDa = true; g.drawImage(lieselDunkel, lieselOrt.x, lieselOrt.y); anleuchten(lieselHell, lieselOrt.x, lieselOrt.y, 1); };
    let mitte = false;
    for (const z of reihe) { const o = ort(z); if (!mitte && z.tiefe > 0.4) { mitte = true; schwaden(t, -0.02, 0.62, 0.22, 1.15, 0.42); } if (!lieselDa && o.fuss > lieselOrt.fuss) brunnen(); gestaltZeichnen(z); }
    if (!mitte) schwaden(t, -0.02, 0.62, 0.22, 1.15, 0.42); if (!lieselDa) brunnen();
    schwaden(t, 0.035, 0.74, 0.34, 1.5, 0.36);
    // Strahl aus der Hand unten in der Mitte, im Nebel sichtbar
    g.globalCompositeOperation = 'lighter'; const hx = B * 0.5 + (lampe.x - 0.5) * B * 0.12, hy = H * 1.04, w = Math.atan2(ly - hy, lx - hx), nx = -Math.sin(w), ny = Math.cos(w), sg = g.createLinearGradient(hx, hy, lx, ly);
    sg.addColorStop(0, 'rgba(255,236,190,.05)'); sg.addColorStop(0.6, 'rgba(255,236,190,.028)'); sg.addColorStop(1, 'rgba(255,236,190,0)'); g.fillStyle = sg;
    for (const q of [0.25, 0.4, 0.54, 0.66, 0.77, 0.87]) { const a = H * 0.02 * q, e = r * q; g.beginPath(); g.moveTo(hx - nx * a, hy - ny * a); g.lineTo(lx - nx * e, ly - ny * e); g.lineTo(lx + nx * e, ly + ny * e); g.lineTo(hx + nx * a, hy + ny * a); g.closePath(); g.fill(); } // sechs Schichten = weicher Rand
    const k = g.createRadialGradient(lx, ly, 0, lx, ly, r * 1.35); k.addColorStop(0, 'rgba(255,232,180,.2)'); k.addColorStop(0.55, 'rgba(255,226,170,.09)'); k.addColorStop(1, 'rgba(255,220,160,0)'); g.fillStyle = k; g.fillRect(lx - r * 1.4, ly - r * 1.4, r * 2.8, r * 2.8);
    g.globalCompositeOperation = 'source-over'; g.drawImage(rand, 0, 0, B, H);
  }

  function groesse(b: number, h: number) { B = leinwand.width = Math.max(16, Math.round(b)); H = leinwand.height = Math.max(16, Math.round(h)); kulisse(); if (ruhe) stehend(); }
  /** prefers-reduced-motion: ein stehendes Bild, nur neu gezeichnet, wenn ein Fenster dazukommt oder die Größe wechselt */
  function stehend() { gezeigt = 1; lampe.x = 0.6; lampe.y = 0.72; gestalten.forEach((z, i) => { z.tiefe = 0.1 + ((i * 0.37) % 1) * 0.6; const o = ort(z); z.licht = klemm(1.25 - Math.abs(o.x - lampe.x * B) / (lampe.r * H) * 1.25); }); zeichnen(0); }
  nebelBauen(); groesse(start.b, start.h);
  if (!ruhe) {
    let zuletzt = 0, zeit = 0; const naechstes: (f: (t: number) => void) => void = typeof requestAnimationFrame === 'function' ? (f) => { requestAnimationFrame(f); } : (f) => { setTimeout(() => f(performance.now()), start.takt); };
    const schleife = (jetzt: number) => { if (!laeuft) return; naechstes(schleife); const d = jetzt - zuletzt; if (d < start.takt - 4) return; zuletzt = jetzt; const dt = Math.min(0.1, d / 1000); zeit += dt; bewegen(dt); zeichnen(zeit); };
    naechstes(schleife);
  }
  return {
    nachricht(m: Nachricht) {
      if (m.art === 'groesse') groesse(m.b, m.h);
      else if (m.art === 'licht') { lampe.zx = m.x; lampe.zy = m.y; lampe.selbst = 0; }
      else { const vorher = fenster.filter((f) => stand >= f.ab).length; stand = m.wert; if (ruhe && fenster.filter((f) => stand >= f.ab).length !== vorher) stehend(); }
    },
    halt() { laeuft = false; },
  };
}

/** Szene in den vorhandenen Ladebildschirm (#laden) hängen. sparsam = Handy oder Onboard-Grafik: kleinere Fläche, 24 statt 40 Bilder/s, weniger Zombies */
export function ladebildStarten(sparsam: boolean): Ladebild {
  const laden = document.getElementById('laden');
  if (!laden) return { fortschritt() {}, ende() {} };
  const ruhe = matchMedia('(prefers-reduced-motion: reduce)').matches, finger = matchMedia('(pointer: coarse)').matches, schluss = new AbortController(), { signal } = schluss;
  const stil = document.createElement('style'); stil.textContent = STIL; document.head.appendChild(stil); laden.classList.add('szene');
  const dazu = (art: string, klasse: string) => { const e = document.createElement(art); e.className = klasse; laden.appendChild(e); return e; };

  // Tipps wechseln, solange geladen wird (Tastentipps nur mit Tastatur)
  const tipp = laden.querySelector<HTMLElement>('.tipp'), tipps = TIPPS.filter((t) => !finger || !/Mit H |E gedrückt/.test(t)); let nr = Math.floor(Math.random() * tipps.length), blende = 0;
  if (tipp) tipp.textContent = tipps[nr];
  const wechsel = window.setInterval(() => { if (!tipp) return; tipp.classList.add('wechsel'); blende = window.setTimeout(() => { tipp.textContent = tipps[nr = (nr + 1) % tipps.length]; tipp.classList.remove('wechsel'); }, ruhe ? 0 : 350); }, TIPP_SEKUNDEN * 1000);

  const zaehler = ruhe ? null : dazu('div', 'zaehler'), zahlFeld = document.createElement('b'), mitmachen = ruhe ? null : dazu('div', 'mitmachen');
  if (zaehler) { zahlFeld.textContent = '0'; zaehler.append(zahlFeld, 'zurückgedrängt'); }
  if (mitmachen) { mitmachen.textContent = finger ? 'Wisch über den Platz: Licht hält sie fern' : 'Beweg die Maus: Licht hält sie fern'; laden.querySelector('.unter')?.after(mitmachen); }
  const melde = (n: number) => { zahlFeld.textContent = String(n); mitmachen?.classList.add('aus'); };

  const masse = () => { const b = innerWidth, h = innerHeight, f = Math.min(devicePixelRatio, (sparsam ? 1000 : 1600) / Math.max(b, h)); return { b: b * f, h: h * f }; };
  let leinwand: HTMLCanvasElement | null = null, arbeiter: Worker | null = null, adresse = '', hier: ReturnType<typeof zeichner> | null = null, letzter = 0;
  const senden = (m: Nachricht) => { if (arbeiter) arbeiter.postMessage(m); else hier?.nachricht(m); };
  const leinwandNeu = () => { leinwand?.remove(); leinwand = document.createElement('canvas'); laden.prepend(leinwand); return leinwand; };
  const start = (takt: number): Start => ({ umrisse: UMRISSE, ...masse(), sparsam, ruhe, takt });
  const arbeiterWeg = () => { arbeiter?.terminate(); arbeiter = null; if (adresse) URL.revokeObjectURL(adresse); adresse = ''; };
  const imHauptThread = () => { arbeiterWeg(); try { hier = zeichner(leinwandNeu(), start(1000 / 15), melde); hier.nachricht({ art: 'stand', wert: letzter }); } catch (e) { console.warn('[laden] ohne Szene:', e); leinwand?.remove(); } };
  try {
    const flaeche = leinwandNeu().transferControlToOffscreen();
    adresse = URL.createObjectURL(new Blob([`const zeichner = ${zeichner.toString()}; let z; onmessage = (e) => { const m = e.data; if (m.flaeche) z = zeichner(m.flaeche, m.start, (n) => postMessage(n)); else z?.nachricht(m); };`], { type: 'text/javascript' }));
    arbeiter = new Worker(adresse); arbeiter.onmessage = (e: MessageEvent<number>) => melde(e.data);
    arbeiter.onerror = (e) => { e.preventDefault(); if (!signal.aborted) imHauptThread(); };
    arbeiter.postMessage({ flaeche, start: start(sparsam ? 1000 / 24 : 1000 / 40) }, [flaeche]);
  } catch { imHauptThread(); }

  if (!ruhe) {
    const licht = (e: PointerEvent) => senden({ art: 'licht', x: e.clientX / innerWidth, y: e.clientY / innerHeight });
    laden.addEventListener('pointermove', licht, { signal }); laden.addEventListener('pointerdown', licht, { signal });
  }
  addEventListener('resize', () => senden({ art: 'groesse', ...masse() }), { signal });

  return {
    fortschritt(anteil) { if (anteil === letzter || signal.aborted) return; letzter = anteil; senden({ art: 'stand', wert: anteil }); },
    ende() {
      schluss.abort(); clearInterval(wechsel); clearTimeout(blende); hier?.halt(); hier = null; arbeiterWeg();
      leinwand?.remove(); leinwand = null; zaehler?.remove(); mitmachen?.remove(); stil.remove(); laden.classList.remove('szene');
    },
  };
}

// Umrisse (erzeugt, nicht von Hand ändern): Zombie zwei Haltungen × 8 Gehbilder, je Umriss + zwei Helligkeitsstufen
const UMRISSE: Umrisse = {
  zeichen: '#%&()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz}',
  zombie: [
    [
      'I!,.BVI]QZTVPSTTEQKT:WIWL[SYTTVQPRSbLVSXM[NrSUV!1>YmNWEbC!1<NbRSNVQeRTTRVPSRRLQHJ5SLT=PCV@H!1IQWMTPVRRNWVReM^QZOQMLKBHEHPJLFQKOHY6N<W1P6R>MKQKK!08QKOGMGJIPGJKP>M+UMYTXIlUYK^BVRPXQOSKQGJEGIEQJRDQGTAKLKCL@HG3KKMICD|H!,-BVI]Q[Z_,aJUM]RW^NYJa@SO>f<USSSdMVRYLxT[V!1=XoOVCgFyNjQdRUWSXQRMPFI2JHZ;U:b:T2R]L[IdGZL]MoL[RZOdRQ[MeR_OPNMLCHBEPJKKPGGJXOQMO?MJSJMJWL[*NJJKSJQ<SFLEPKNIIEOBIDJQHEOJRLUOSVTIKJOISGMMJRJKMJT>SPOMIASIOESGXTSHVSjVVLa@YPU[SJPHMGFHEO5Z<JLK9FKJK9HMQINLDD K!.)SPYMTRMQ?QKL g!.=T]HPKYLQOlGAQHAQJNXJWPO?UIWN|I!,.AWJ^RWVX]QULKLNL[ESGFD F!,^EVLNFXGMFSLSM[UT^Ji?e[PNNHTUROOKJJRMXZSLZVTIUVhVTMPGUJTOTKXRNIQMRQV]RLMGHGDPITEPFS7KOJAIJOLSKL C!-%IWTU6XScMVRXLjQ^aFYNXL[PYJMLFM>PJMTLZRZMIIUANJKJVLPINKTDKIHMIP R!-@TOPSJRHMNL A!-BTPPYIM ?!-YYRUTBQ :!.?GSRgXxVZPVNTJKLPI^RTUQULTFZIR5LEHPSINLJSKMPLVNNIANLMRK[HNCQLMOMRHOMMSLMK s!.ZMTKQPSTNUINK v!.fKTKORUYLNI -!05LVRfXUSJRNPTPFJ<LK c6AYUNaT^Q=@',
      '>!,4BWJZR]UVQVJQKT>VITJZNVRVRSTRWQUbMXSWM!1>STX}VnSUNSQYNUPjF!1@QXMTPVRRNWVRdM_QZOQMLJDKZJQLMIGLOHJ4RANEY3Q9U<MJQLP!08QIPGMGJHPFIJO=I*TMYTXJ^RURVPYLZDSMUSPTNSQPTJQGJEGIFPISDPHRAKKJDLEIHNF@LFIGBD|<!,3CWJ]QYYaEW;WKUL]SVaIWJ_>SO@gMVLL@WTSUdNWSWLwT]a!1USWO!1=G!1?RpRQZMeRaNNLFJCTLMQLgIQMOKGJIIOEIGQ=K/V-PmRWROVANJJLSHS=UIM;HCCLJXOgHCPI=QWIWOOATJVOTHJBPHWMTWSKOLKLQLMKTDLMKTIKLIS?TLLHLPQLKKTHN=RMWUSHUSkWZIYEYORRRZTJPGLGGHFO5W;JMK?GEMLNOJI>MMIQPFCD J!.,TPUMXRMR?NKM l!.@LXSUSQQLNHMJ|=!,4BXK_SVWXUMWQRMKLOLZESFDD C!,b&dI]ST_Ih<^VUUNDXUKGQLRRUXTKKaQQSETMSSUJUVjWRLQG^IXRNIRMX_RLMGHGFPGSFOFS7JNJBGJOKRAJ <!-+JXYUOPKO8VTcNWRVMjQ]aEeL[PYKLKFM>PKMSMZQZNJHQLMKSHIEVKOILLUFOIDKHQ O!-DWPLTCPMVGMOFTOSRPK >!-^ZRUTBQ <!.@FSNR^!1MX^JaR]VMTGQEV?N?LFHORJMEAOLMRK[HMDQLMNLRIPMMRLNK q!.cFWPSRPLQQRZNLFQJ ^*JTIYJPFU^PSKgHEE',
      '5!,8DWJ[R[VVOSRRIRKU=WIWLYPVTUTSXQVdNUTXN!1=SSX!1<ZwAsFwNUQTLTOURRLXRQcRbX_OPNNLBFECQJNETAQPUk^gWNTEXJQJMJHNC#Q@OHKCPC[.NJQLR.QKOERLOGNGIGPEIJM<F)TNWUXK]S[UZMZGVOSSNXRPTKQHKDHH6OEQBJLJELDGEMF?NJHFCE|8!,6@XJ[R[Z_DX<XKUMZQVQQUJ]Je9RO?kOWKPRHNN?YTSSUS]OWSVNvT[X!1>ZuBrExPiMWRQ_Q_XaPQONLDGB@QJIKRHHIQLUPQNN;W]XoYcQPUE_HCGOGHFP@F-R.TQSBUNQLNGRGGBFKKWOhHCPHBRINXIWPN@UHVPSGK?KRFOFNMLhNTLUNSVSNNJINSKIGQMTSNIRJLMMUMNHLLIR>TLKDJMSHMDPGQNUTSIUTjYZLYHVQTNQSPYQOTJPHKDIIFN5R;HMK@EBNG9MMJQOFDE|5!,8CXLXOVRVXVUNWQRMJI[DRFDD ?!,c%iJYRUaHg;^VUTNEXUKGQLX[TJOVUNSTUITXgYTNQGULRQVMXTNHRNRRT]RLMDII6NFR6HOJAFIOMQDL 8!-0JXWSSOOSJNISJNCSUcOVSVPwaEeL[PXKEJ9NSKXQ]OIHOJIJTORLNIJJPLTLOIINHUFPLVGMLHSKpJSINILKGNHR =!-d[QVTAR <!.EHRMS^!1NYaK^S]VJTGP@SDNALFIPRKMDAOLMQK]GMEQJDSMMRKML o!.jFUPUYQMGRJ j)IULXQR_DMK D2DTGONQXNb]_Q',
      '=!,0BVI^QYUVPTVTERKU:ZKULYPVQTVTXRUbNVSXN}STV!1AUoRVMSPTRTM]@gNTJVJYacYdYWZSdPRNQKFCRKN@I:NAPIVCYHWCQCO5QBNKPKK-PJNFQLOGMHJHOFJKO=H)QOVUYK]TTTWRXNZITRSOSSMYQPUJQGLEHHHLGPELFPAILIEJEGFMI?MHKJNICE|<!,/BWI]R[VYTTFTJU;YIaSXaIXI_>ROBfMWLQOKMN@XUQUeNVSXNuTZV!1AY!1CMa7z_aXeYX^TbNRMOKD?ODIDR@J.T)N@IAQHMM>RWJWOO>VFTPRMSFIEPHWKUURLJJRLMJSDLNKSILLJS=SOPMLCJNSHM@RMSSTISTk]gHUTUNQTPYUJQEJEJJ6JEO<GMJ@DDMI8GNPFDD Y!.,UPMS@QJMSKSP o!.@LWVUQMNH h!.OLRMYKPMUT!1RTYULVFUMOFHLTCQ<THK:GG A!0*SRP]JKPKJK|=!,0BWJXOUQWWWUNVRTLKKOLZFTGED D!,aGP>Z>WI[RUaIh<]VSTRONFWWPKJIQLRQUXULVWUJSYh[SNRHTMRRVNYUNISMUcRMMBIH@NFKFP7FOJAEJOMSBJ <!-*JXVSSOOSJNISIOCSTbOWRVNjP[QQ_GYNYLZOYIKL8OINTKYQ[NIIOJIHUQRLNJJHVIOIIOHTFPMUMOHNMHSKUO]JZOSINIEKHQ >!-][RUUAQ 9!.DIRRiV!1<WYQWIYOZRSVMTHPEW?N?LGHOSIMDBNLM_EPJLGEOOLRLLK v!._FXTXXOPMLGPI 9!08NTVbYXH4 Y3FWNXVRbMF@',
      'J!,*HRJTJZPWS]XTORBRKT<WGXL^QVUUWSSaLVSYM}RSR!1ERpRVMXRTMUMeT!1JRZRSQWgSSMPKGCQKWWXUWOQMKFFEJBSLOERKQH^@T?WETCQCJ8M7C#QIMHMHJJQHKLQ/M8QNVVWLSO[UUTWRYMYK[VMZQPUJQGLEIHHLENEKFPBHKJEIGGHMK?OFKINIECGL V!.^QNQ]ZoPUNTAfMIR>M1|P!,(@TF^PYT[WW+bHWM[RV]PZJb?RO?f:USSSbMWRXMvPUSSQ!1DV!1ELWOdRkPjUlURXPYNRKD=ODMNMRLNRLMGS@L0X*O@I@SIMKO=WBXMTGTYHSMYHPNQ]!1I?kPbIfScM^QWSU^XTOQL>/PIJKSIJGWOQNO?SBYSi4NDHMTHL9PFMGHPTKOKE7JHOJIOKRIJRFTOSSSJLDRHHPJLNJU=SONILRNMPLROJITINCRKUSSJSTl^gIUTVPQ^TJRFKDJJ5HEO<FMIAEFLMKM:HKRGFC V!.*VOMS@TJLTKSP|J!,*CWKUNVV_UPUSWLKJOL]GSHFCIL O!,W9ZIXLOILFTJ_ST_Li>e[OGWTNLKJRMXZTKTVVKSXg^SNRHTMRSWNYVPNMISNRSR^QNQJMHIG@LEJEO7FPJADKOLTJM>MLLUJ E!-%JVTSSONTJM@REUR_MWRWMjO^RR^IYOYJZNYHKL8QJMSKYR[LF@TORMOIKGVKPJJLFTFMMVMOIMOGUMRSQKXM[PTHLGINHPEH ?!-W[SUTAQ 3!.DR!1UV[QXHXO^TPWIQDWBP=MGIPIHPKVNOIBMMMPL^IQJMHELNLSLLK n!.LWVPRJSRSYFMJHOKL !1@!.]DURTPVVYPNPDHJPMWMMJ Z!09LYQVTVYUMGH= I3FXQX]QWMG?',
      'Z!,,DTIULUOXRWOSWWORBPIU>TEYL^RXSUURQaLURZLZMqSSL!1COqQVMROUQSLUMePjNoVjhSRNQKNKGFQJNHQFL6Y6M?S?P0U1PQ^!1EORS_LpRnO[RXNTQWQROVRQTO[KfLWMRLJF@MKMJEO=S:K:R+LDM0D&OILCJJRJJJT7O3SNVUZKj]XNYJVSSNRTMXQQUJQILBHHILGOELDOCIKJEJBEM4LIOHDAKM|X!,+CVHZOXR[WUOS*]GXM]PVYXQdLVRYKvPVRTL!1cQeLWMcQjMkTlXTbNQLE=NEIOU8N1Y7QCQAKBTHN:Y=XNVFRWJSMXHPNR_!1MLzTpMZUbO[RPYJtGLKALFJOKKJQAO:NILLVLN<R8J1P@LKFSXIOME7JHPIGPKRILRGTNTRSILFRJHOIGW=PASINCUMTSTISTl]fIUTUNQUPYUJQGLDHG7JEO;GMJ<BLAOBIJSGD@ N!-#QP@^=T W!./TNOR?XIMGP|[!,,HQHSJUMVOWTWUPUUWJLKOL^GSJHB X!,WGVBTKSURRKZRIT6SQHLMESKUQRLXSUTQYLjBe^MFWRNGYYRJTTVISZh[SNQHUMPSVMZWPNMISNQSS^QOQIMGHF8IEP7FOJBFLOKUJL=MMMQKVKQK O!-*IUVRNSGM=TITP^LWRXLZOkRU]LXPXI[MZGKL8RIMTJYR[LJJKEUORMPIKGWKQJJLDRINNK[KZSTIMIHKHPHF G!-BUPOWNQIL A!-YZSTVAO 2!.HLVM!1LUhISM^PSSPVKRDXDR=NIHOKGPKUNOKCHQLUOWKOENLFMOKSLNL m!.MXUORKSQSZFLK !1A!.^BSVgRQRMOEOJIMWL !1C-FZmL 83FWOYUQbMF@',
      ']!,0ETIUMUNYRZWVPRMPCOIU=TFXK_RYYWPaLVRXL[OcM[QUNYC!1SM]QTKUKdOiKnQ]RROWVZWQ[ORKE;RLOGQFNBODZ8N@U?W+V=SKb!1_PmR^RkSYOSUYPUVQ_GdIXKRJJF;QKMIIN>Q;MEKFP<L8O.H9K/MIJKRJJKU6P4QMRPVUZJkYYMZGSQSNSSNYQPUIPFJDIKHMGPENERCJKJDKBFPLN6KHPIC@IM|Z!,/BXJYOWSZVWORBQIT>SGVLVOaZXOdLWRXK}QVA!1[PcKVKdPhKkRlTYTQbOQLD8OGIMW8P3Z8U;MCUHP<YDRG]LVFQVJSMWIONS[!1NQyW!1@UXSMKVTW[Gr?MK@QDMIGO&QKLFO/MGO,MKESSKTMPMF7JHPIGPJSJLRGSMUSRIMFRJHNKKNJV?QATHPCYRTHUTjYVM_GUSUNS^TJQIKCHHFM5R;HMJ<EN2IISJNLDA k!,kVPMUKPJMPK M!--GYGRJO X!.5RQ>[BMWMTKSO|]!,0HRGUK[U^TPVUWJKJPL]HSIHBIL [!,[HUATKSURRK[SPQIS6RMNQGKMHRHWQSLZVU]MhCRPQRGVPQRPNSIM4YP^LWRXL[OnSTdOXI[K[FJL8TILTKYQ]KIIMETORMPILGWKQJJLDRIMOLQLXNYSTLPJJJLDRMVUKESPRWSPRKTOUJTYiYSMQGTMRQUMYVPMMJRMRRT^QOPKLCFI:NFR7GNKBFLPKV6IMNUHULRK I!-ETPNYIL B!-^YSUV@P /!.KLTH!1<KZShISL_SSVLSDYFS?NMIMMKNHVNOLFFRMZPRDFHRF m!.PMRXTKTQSZGMK !1?!.cIRIMNQViSOPMPAJLVMOK !1K*ITMVnE !090GVOVTWZQTKRPG<KM',
      'U!,/CVJZOYSZXUNRBPJT=TEYLZPZVVURPbLURYK!1=SRK!1EQrNVDZ@pJ!1JQTWTSNRSSLSBM7VEZ6b>W>O+U7Y!1XKqPmN]RWMTPVSRNWUQ_MoPRMMJAIEHOJKGQ;T<L;T0M7Q?I!08MKPJNGNHIJQIKKR>P-QMSOWTZIkWYLYESPSLSSOYRPSJQHIDGHFO6WBKKJDLBHPJL6KJOHCBIM|T!,.CWI[PXTZVW,ZD[Na[ZPeMWRXL}RUK!1CPxC^CmG!1JSVUSWRRLRFOGM>I@YEX?eAW7PEK?THMJP?Z?XNUFRYIRLXIPLTW!1LK}QoMZSZPdRQZKeRaNPNNLBI@EQKJIS&LIVKO>T8NHLQKNUJO;RGMEGQUKPLG5JHPKINJRJJNKSKTNSTSILESIGOKKNHV@SONJLQNKSMLJTHNDSLXTTGVTjVVM]CVRTLRTQXQPSJPGJEHIFN5W<ILK;FL2IKQFDB M!-%PPA^=T V!.1UNNS@UJMSJSP|U!,/CVKUNVPWTWUPUSWLLH]FSIFBIL X!,]9WJTVRQJYRJT8SPINLIOISKUPRLXQSSR^MiBf]MGWRNFX[UJTTUHUWiWRNQGUJXNXTNHRMRQV^QNNEGFFN5W7IOJAILOKT:KLMPKVKPL O!-*HVRRRPNRHM>THTPaMVQXMvQTTOXKYPXJZNZGKL8QIMTKXR]MIHPJLLTNRMOHLHWKPJJKCSJMNL[KYSUHMIHKHPHF G!-CSQOYHL A!-[YTTUBO 1!.HKkOzTfNRMOLGMNHVMTRVUSTMTIYNW7OHHNJEPLVOOICIMMaIQINJEJPLSLMK t!.VNUKRQSZGLK !1<!.eIRIOTfRQQOQEIHXLNK !0)!0,KrWWSJROPTRDM; u7@ZXMbS]P<A',
    ],
    [
      '=!,*GSC_QTKVNaOWQSNR3JDPDXOQRQMSRQXGROGYPT[DOQJVPQYH[OUMNRJTOSDbBKBO>K7VKTNVS[WRQNLIbCm[aRULd=RbNWSXM_NULSMWPSLUOSBoOWLQNULROVIgP_W^be[]R[TUPVRRJ[EYKVNVRPSN^FXFOVCVIVWRcP_MPHRKT;L=P/J;Q<MKZ!/rT?J:REM1[(MGML@HDDBLNMZ;NDGDFK ?!.qQPM]PqBDNKKNRH|=!,)FTD^PULWP]LXQV2JEPCXSZYIIWQSYFKWRPXIbM>m!07H;VJZSZWTQMHDPGRLQPLUSPdAWS][^R_J^>SiMXSYN^JZO[@vQUIUKYHsRZhpZXSPKJPFKHTLOKLMIQFOIKWGMHPIUJQFVFY1MDQLSRSiLhOpXwMQJOJLISQUUMYUNSJKIQLMNPRWP[KZEZKZRQSM[F[AN[CWJWgR[FOERHNFVJH:V1I7KHTEP?V3MFQ;KFZJQIK>JIUHNJJLU-6NFKqGRRPVQOV@OHJGAIDECOIT@VJMOL^HSJVPTLV:NGIEFK|;!,+HTF[PVKVQTNSTVNRLNMQRU^FKKQLcIQQKRQQVLNBSDMHEG T!,_;YKU!06DCQEWSQNUYGTNJWXLNUjGTOoa[OTKWPYMWGKI=HLI !0;!,y=jNTUSSMZ9 /!-&KgSbMYSYN^K[lPXVbQV=MKDLWEKHSHQ92F !/J!-7DTTQPRWIPL B!.3LRN]Y[JQO_YOSUKRERM_ObQTNWQW[WPXDGQ[Z]TQPCRFLGFJOLRKOCCNXJTSRKLCPFKIQKYIP3IHGODGPJ ,!.?HSH]MWTSQSSNTJIH[GNG !03!.bKREnN]SYVDRCUFQDND N!0,NTTWZOHE @!08I[EZLYc@UBNL M4>_SS[OWIPFLK',
      '1!,,CWIYPVLUOaNP9JDOAXTRLSRQWIPPIXQRTIVKOQIVQQVISNZPVMTTL[GXOSCb#I=UHSLTOVSYXSPNKKPL_BVPgYbQULd;UdNVTWO_NSKTOZ<xOUIZOXFiMfPjRdIaLbCU>SMTTRrRaSSMOHSKPINJT<T1PCM@RJLGTKOLi!0:QZPgTnS_W_R]PfRWMcBWIVYRoOQNPGRLS8J<M1H;O>MKP!07M1S@I;RDK2V!0;LHHIEMDFBNOIVAPINGFCFL|0!,+EVG[PVLWR]JP;JDOAXSYXJJWQRYGKVQQXIfLTSK];o!0:K?TGTLTR^TTTPOMIEOIRJQPMUSPc?WR][_Q^Ja:P_S]OWSYO]KXO[>tQUHUCzN!1=ReNXJVOWKYCU@SLRSQrK_THCWDLCUOPMLHQIIJMKSLVPNESKQDNIGOUHODWHPFVHY0NFRKUUT]R]OgToS_ZhOeSYMfBWJWhR[FNESIMFUHF<QARHOEHANGIISDM?S2KGO;GG[HQIK=JITHNELRMNR1NFBP:IeHYNRSQWTIR@JGBKDG@NCVIOXHQKVNSKU9LGIGFL|2!,,ETF]RVKWPWTTOS1HCODWRQNU]FQRKTXMOTlJueWORJ_Q[JKJDKDHDPEU@MOKVIIKPM[KRSSPTINDREMIFG /!,}QTMTMOLILRPjSbOVTYO]JXPRkR]WZOQHSLQFMIDMWCJISFO8DIIK:M !06!-(ITBeNTTRSOX@RF !/C!-@EUTQPRXF C!.8LRO^[[JRQaXMTTDUN^RcRSOYRURNTSTFOCGPLNVKTQQJKFMFGL^AN6LHHMIQCFOJ )!.AKQH[LWTWESCwQS[HQGUHP9YHII]HNEKM e!/TN[LOHJNQV[WVSPNDRFKH d!0.NTTWZMHG !/r*AZaKQJ h3<bTRZOSMUDMK',
      '3!,.EQDXJYQTLSOYNR;JDNAXRSNRPQYKJWPSUHVKOQHVQQWISNYQUMYWKTK^HUOTBcFM/P>VGUMSNWRUTTVRPMKKOL_?mWbOVKd;VdNVTWPaKWN[?yOULROTMSOWL]KXKaLmPcMUIWJaCR;OMQOTUSpX^UVNPISLQDV=X2R5QJNEUKNLj!01WaUg]u[eThU]OTRa?fXQ_OTMZCNHRKO:H>H/G@M>KJH!0;G2MFQHI?RDK3P1RHOGMHIJBLEGFQKMNIW@OCHC|1!,-CSEZMUPULUOY0I@XSYXJJXQRYFKVQQXJfLWWHc:o!0:P?VFYOVRWZUPMGAQHROMVSPb<UQaWaP[Ja:Q_T[OWTYP]JYPZ?vQUIUJnGlK!1ECgDR<PLSRQqRcXOKICXGOCTNNGSJIINLRLXRODU@NIINVIPEXGNHUGX/MFTJWVYaf!1RblQcUZPfAhhPUISEKESHJGTJPKD@P1IDIMOHJKP=IDGMRKSQQNN6JJJ;BJaDK8IKUGMEJQR6JBVFS@IGALEH@OISINTHVNTJT:GAHJ S!-%ZOQVNTCP;I|,!,/EUG[RVKWS[5GCOCVSRMT]GQQKUWLQTkKUQYXeZWORJ^Q[LLJCLDHDQHRAKRIJLNM]JQTTOTLNARELHJKIL )!,xNUTUNSMPJIMRQjTbOWTXP]K[nTYT[NUDPGMIGOLMWCIHSEN8<CFNDROMSONKCE !00!-0JRBeNTRQUPXASD !/C!-JCUKSVOQSVHQJ E!.>MQQTOXb]JTS]XMSQEXRTOUUaTQZMBUOSSVWLQMR=EBFLWESFKENBLKJNFSKJDJPJ ,!.EIRH[MXUVDTFuQQ]JPHTIN8TMTIHJ]GNG !1>!/TOYIOHNUV]VOKKGSMOKMK !1@!0*OSUUVNJH !1G/?fOQTQ]OTHPCLK',
      '8!,*HPKRHUJVNRPSLUMc9IEOAXSRMSQQYJIWPSUIVKOQIVPQZH[PUNTSJ]F[PRBb!08UAXIUMTOVRUTTVQPMKJNL_>XOgT]MVKe:UeNVSWOaJZNWQSLTPTErQUKRPTMSPXKiNeRkTdJbPULWPREW;XMRRQ^OcLhQRMNGRLPINJS;Q-L8QKLGSINL_!0;RaPeSdTXWVe^XbahNtSRZKWHQFMCPAG7GF>5BCJCP:K!02R@I<QDK4R2TDNEHHBLEGDOLNNKTIUAOGGA|5!,)DTE]OVLWP^-J@XSYXJJXQRZFKVPQZIeLSSI_:p!08V@YGZS^ZTOMGBRGQOMWTOa:gUbOZI_;QQP[S]NWTXO^J[P[DyRUIVJzR!1=TdOWKXOWLZFV;YNRRPtFaQNLFGWDKBUOPMKGQIHKNKRKUPPNMFSJPDMIJQLNUJMCWGOETGS.KFQIQOUUXiQqTgYYWQTKRCKLNKT@M@R1KFM<GG[GK8JKTHMEMRMNR7MACN:IoHRRQYUEQBJGALDGAOFUENXIQKVPUKU:NHIEGK z!/CE^PVKT^XUPRLOERHJE !1<!/jOWXYYdNvRPXMZEPFK;NMGOQE@PXCPJFR|2!,+FUGZQVKVOXTTOS1HDODURSMT]GRQJUXLPTkJufXOQJ^Q]JOMLLCLDGDQEU?KTGKLPLdIQQKSRQTJNDSCNIEG !09!,sMUTRPmTdNVTYO^JYPRfNXPYU^OU=MJDLWDJHRGO7@E9MC@LRSUNSMO !05!-#7r?OGRgRROOKUQRO^7MJ !/D!-J<_NUQTRCWMNWWFSE C!.7Na]ZJSR_XLUTLSESSsSPZKSQQLOIKHNEIKZAL3GJGQCHNI -!.DISI]NXVVFTJyQQZHPGSHL8TLRIIJYEMLOJ f!/=@WPUTRXJPG !1T!06KTNiQWRKTQUKTEK<IM !024HV=Y^L[IQJ',
      '?!,)AXHXPRKWKgSW3IEPCWOQSQLSRQXHROFZQRUIUKPQHVQQYH_PMTJSOSCb@P@T?Q@XIUMTOUQVUTVQONKIOLa>XNcS_NVKc;RMPPNUS^MVRYMcJ[OWRSMVPSJtRULRQVMSRUPcMXRbVlVcPWMWQVMVPRLR3aPRTO]OaLgQRMOFRLOIMJQ:L<O9STUdVZPYQQIbJUMZ]OYKTI[:M5E@C4B>LDV<]!0/RLOAK?QFL3T6SJRGNDHHCKDFBM[;OCIEFJ|?!,(FTC]HsQV4IEPCWSZYIIXPRZGKVQQYI^O<o!08W@YGZS^ZTOMGAQHROMWSOb:iTaOYI_;RON^R[MXSZMaJ^RZJ!1=RUKURqNZY!1=WbPXMWPVMYFV<YMRSPsFaPNMGINKVFJDUNPKIHPIGLLLRJUOKFV?b[R^XbP[DgMZ[O[JTGS@OKIJSGGJJPZGPGKKHPKMM@RFLGIGHMLFINWB[)NDR=MEYLOML;JHSKOKIIU,7NEKrGRRQWV@PFJG;HKIBMSJRBSJOFHCGK >!,TSNWVMRJSASJMOL[IOK|=!,*GTFZOVKVNXTVNRKNMQRSYKQGaIUPMVUKOIJLXCOFFG Q!,]BXGQLR!09CCQEVSQNU[GRQJUXLNUmHqb[OSJXQYMWGJI>HJI !08!,u9q=PFTaNXRQOPJTRSN^8MIRI ,!,zMjRbMWS[N_J^oJcWZPOIRLPFCIVEKIRHQ82EAFIOKJ !/I!-ECVGWNTQUSBVNNWWFSE U!..MVZQMI C!./KRN]WWKSM[ZOSVJSEPGrRS]KTSRKRGMHRIJCUKTQQMS7MEILHOFJNJ 0!.DHTL_OXWVSMRIHKVBLMPI -!.jHSR!1=YGOGRGLB J!/4ASJNPWUTWPTMOC W!/JMRSVTOOH V!/VKROQXTSONI m!07AjOWRMSRYKUGQ@JI :3GW<Z_K[IQK',
      'H!,0GSB[GgN_H^<NGQJQEWPQSQLSRQXGROHXOT[EJXQPYHIYAP.U?VHTMUQZSTXROMLKPLWIVFXNeTaNVKa<SMNWR[KWR[KgJ[PVSSNWQSPuSSLTS^MXNaSlObJbPWIbFQIOIQMRWUeUWWTPZOcLgPRLNHRLPIMIPIM?E(G>OKJKREMLN>]&X;RMPAJ=QGM5U<VFREMCHIEKDEELZ<OCKHIJGL J!0*QNRVO[RVOXHUBUMNSLVAQG|G!,/GSB[FxJZLP>NEQBYSZXIKWPRWIPUULLU!06V;ZKXS[ZTOLHDNJRKPPMUTPc=jU_PZI_;SOM_Q[LWQ]McI_UYOwPYRTMTR]MqThOYKbN]J^LRBQHSVT^S_LVAPEWLL7TBUFOXLeV^OgIV@WLURPnG_PFDUFIDVMOJGJOIFMLLQJTMJISIQDLGDGPALIf!07T)YKM<IGTGIJX.<Q?KcLcHRRPUTHR?JF=FJIGLP@WGMEFDHL G!,ZROPSSRKT?RKNOLXJQK|J!,0ESC[IgTWMRJMPVXKRH[Lf<PHMIHJ X!,cAYHPMUFLNWGKKGLUIR=MCREXTQMU^EQRJUXKLWULQQG[>OGS_OWRSJWR[>GK^GUP[VdUYOTJVO[LPJUJNK9DKH 1!-1K[QbLXR]LVPXJahGWOcX[PNITEBHVGKHSHOEKKULPJLNGTLL !/K!-DCTKSVPNUYFQJ D!.1JSM[UVG^ZQRWHRFNKRMLSDISRBLMKUOgUXMWQ[[KUTSMQHMHRIMBTLURV7OEIJHOGIOL T!.1NVYQNI 2!/2LTQ[WWNPHKOZS]YYW:NEIISLMGPI 2!0#MTRW^QIB -+HTCTXQ[NTMOLMK V37c[L[IQK',
      'K!,4ETDZJZJhJ[HY?OFRCZPPSQLVIP>N=TFULXT[XSPMLKPMXIVGYQcUbOVKa=SMNWQ]KWQ[GwPUSSPWRSVrFrJ!1BFfNWG_GOGLLTTV]VV[UQSNQITKZ;PE]+R:SKaqZaQ^RVOUQSKTFX@XRR[OeFgLQLMGQLOJLIPIL@C+F@NIIKQDLKF,a)PFJ=QHM?PCTAXCREMCHIFLCCFLZ<NDLIJIFK !/x!-5QPJUKQ|K!,3ESC[HmHcHY@ODRCZRTNT8P>SEUMWRZYUPMHBRGNVTOc@YQ^W_Q]I^:SMSRJSNTPcKYR^GtQTUQOHWMMTITNWXxC!1BOlL]@tHRDMMRdXUNVRY:UOQMP9]<S8SEP]_o]bRWNWRTNZFZ@YNRSPaJbE^MEJJHPMTPQMOJHHWLNIGKNIFOKLRGNHRKQDKGAFPJTKOII?MMIVEfLLX4[7V*WKQIL@JISGIIV2LM>RDKdLcHRQPUSHS>JF=FJHGLQ@VHNFGDHK K!,_QOPSSSJT@RJMOMXJPK|I!,5GSDZIhTWNRJMNUZKRHZMg:OHKHGJ Z!,gBYGQMTFKNUQWKNJGLUJNNGFX@NDSEXTQMUQOVGUMORJVYJORKUTTTQVFLJ_FUP[UdUYNTKcJQJTJNJ:DKG 1!-8LYP_KXR^LWPYJbhEXNaX]QOIRLPGCHVGKISCOIKKUMQKER@J<C !/G!-BFTTRMT[DOM T!.5MVYROHKL B!.6LRL[UVG^YPSWJRIPHIN[C!1GQ_VaSLRGUFPELHSMNEXAMGRHMBUMSRQMW3NKIIIOGIOK !0;!0#LSPV^SKA r0GY=^dHYEOK',
      'G!,0CVEZHtKZKU;OCSEYTQMTRQVGSNG[CO@L=RETLXT]WSPNMJPMXJVIr[[PULc;QONWR[LWRZKiLWOVRSMWQSLtQTMROXNSQVQlSYVWPdJhOXLUMWOWDUIVXSlQRMPHRLQESFOCW-]USWUTTWRQO[HeOVRPSNYBV<_<NKJKNKGILI36AFNIb!0+W:RLOBJ>QGN4T?WDRDLDAGBCCK[<OEHBEK !/}!-3QOJWMOOL|F!,/DUE[JmIdKT;OBSEZUWXHIY3M@QDTKWRYXWQMIDPFRNMUSPcBYS^ZaP^J[?QJNJSORRKSM^Q]MZQZMbJ^TZKtNZRTLTO[RrTYVWQfE!1C>_QQdR[GOERIPDUNQLL8Z7PDTMPLNKJRMNM;UFR@Y6OES<NFXKQJL>IITGIIX09QBKkIYKRRQTSIR@NJKI>FIHELRJQCTJOFHCFK F!,[SNUVMSKSARJMOMZHOK w!/jETKNMRYRTORL r!/zKUTZPYHfOVRP[@V9^?JMDZEMUJPK|D!,1FUFZOVLUNXTWNRJNOUZKQGXMZHPJYDOHKIGJ X!,eBXHQLUFKNYIKHPMKGS=NCSGXSPOUXFTOJWVKROLVVNKZVSZ@GK^GUO[VdUYOTJVPZKQKUJNK:CKH /!-4L]Q_LXS]MaK_gIWO^W^QT>MKDLWFJISHOASGKNGS@I<C !/G!-:FSTTXIOL B!.5LRM]VWLRK]YOSWHSCMQSK_HHMQKLM]SqRSRLUNVUNRFHMTVdY[W:MFIHSKNHPICLXKTSSLNCQGLEUJTQQMT2IHHNFINJ U!.5MVXQNI /!.MJVMdSUSQRNRIIKTCKOQF 6!0*MUQW]QJB x!03LROYJ[P[Z=P@ 14?aTRYNSMTELJ',
    ],
  ],
  liesel: 'O!)VJUJQMUQWOTVVNQKTPPSPPSOWNYKYMRHVKMKPLSKPMQNSRQQQSNPQNZJX?Y@]MOMIMOMQNQRWOQHYI]NPLOMQRUL[LeNNHCNNMRQTKOLSNWSTRQQNPNPKQOOQOSQXNVQSOXUaLRRROROSOmORLQNQPQRTMTQSOgMRNRRSORO_NPKNMQQPSQPQNRLRPQRROWKQRSPTNTPRO^KTOQMRNSQPQQNUOTPRNTSTQSUQ^YYTRSQRQP!1mOQNPLTK^HYGTNQJSJNJPGNJSKMFKJOBRINMMLOMRJOMMONNOEQLOJMKOHSKKJO?OMSKMKOIMLPLOLPISKNLKMNNOBPMROPMNLLNNNOHPKNMPLQLLLU>OGQKMHRFOIQNOSQPSPRLPGNJKMIQKTMOL7LFPMQMPMNMJNJDGCOMRHNLNMMOMQNSNOIIFI>DJFNEQLRPRMPMOLMLLNMLJMKQIKJHKBO@QLRNPNJIVFOJQHLIJMMJ M!)]PNPPOSNPLOMN Q!)]POSTLOLNOL I!)gSNPQOVNRMNNMMH Q!)gSNPQMXNPMNNKOK L!*TQNOQNmLWMRMOMNRBN= Q!*TQNUXNVO_RXNPLNMNLG a!*[QNPRMWPbMOMEOI @!*fPNOPPRNYMVNONM O!*xQOPSNPLONN 7!+*QNOQJUMKQM H!+*ZNWPPQNPJOKSKOJKIOONPN h!+*TOQQOQNRMNKJ _!+0QOTVSVOPHOIPNJSLPM >!+1QONUSSNSJOIONNQJ !1>!+6WURRPPNOIKLL !08!+7PNPONRJRKTNOOM !0;!+;RNSPPSNOHONN y!+;SORREPNM F!+=QNOQORLM !06!+CXNRPOQJeKSOTMRMUJJJPQDNMNOI]LZNOLFNMLONNV<Z?PPNUQQQMQK 7!+CYO_VSNSLVKUOVRS[R_SqNUQVNPEOMOPJOIKGMLJMKPJQMOQISJRLSMSPTSQRNSPQQPPNPMOLKJLKILLOLPJSJYNOO9OMMPMRLKMPOgIFIJHPITJUORQQPPPNPMMLQLUJTNURTYPQGMIPKSLTNVPVEOMOPHNJP=R<U8QM y!+CTNVPQRTUPMNHQOQSX^UaOQLOMQMWNONOMFJDMLMQRZNOKNLQMRNNMJLKPLKJMGLCPM !1=!+hQNOQQTOUOSNPNN !09!+iPNPOOPM_MOOK !0.!+lROQSPUNOLHKN !1H!+lQNQRLPLVNONMPK !1]!+lQPQWORLOMQNNNNQF !/q!+mQNOPQSPVNQMMLPNNOI !/k!+}QNPPMWNO !1c!+}PNQPPWNO !/q!,%PNQQQVNUMSNPNEMJ <!,%RNTPTSQROSNRMRLQJPMNPKNKNLLLMQOPSROTLPLNNJQJQK ]!,%VNSSQWOSNQLOMMPJRMONMMMQLSOSPSOPINIKMKPKRK !1]!,%QNPPPSMWOUNOKJNKPK !0%!,*SOPQNSOXOPLNMMNH !1O!,*QNPPQVNVNPMPMNPIMIPM !/U!,/PORUNQMNNMNL !1x!,/QOOSNQMPNMQL !0-!,0QOOQOSNONM !1I!,0QNOQOTMO !/j!,3QUNONN N!,4QNPPQSPPGONO !1f!,4PNORORMO !1V!,6QQOQNOMN !/w!,7QNPPOQNPLN !0#!,ASNPQQWNPJPMNOG !02!,AROPPOUORJPMNOF s!,AUNPQOWNPEPNNOKOJQN !1D!,ASNPQOWNPJPMNOG !/k!,BQNPPPWNQMM !/q!,BQNQPPXNPLNNI &!,BQNYOPYNPDONM ;!,BQN]OOPOTPSNOLPENMN S!,BQN^OPPNXNPAONNPJ !1M!,BQNSOPPOXNPJOMNOK !1Z!,BQNQQNTNRNOMN !1c!,BQNOQOVNPMN h!,EQNPPOQNPMO !/o!,SdNTRQRSUS^OQJMKQMQSPVOPQO[NOINJQPPRQURQVNXHOOPPQMPNQRQTPPQHQLRQQVOQTLRHPMQRPVOPQPROYNOINJRQQXQPROPLQNSSUNRLMLOKPMQRQXPPQOWNPIOMPOPRPOQPVQPQNPQOWNOKOTWO[KSORMP6ONLLJO!/jPMUOPNNMINNMO3RKLKOCQLPKLIOEQJLKM@PI +!,SUNPQJWMVNOMAPM ?!,StNVRRSSUQVPSJQMRQQUOPQOQOWKSSTOWOPKONQRTMSOQSQOQOpOPJRPPSOOQObOPJRPQSQOQOnNRPSORO]LTOQOP!/yONNNLMLO/PMUNPNNLINNNO/SENMMONNOASHKLO<OMRNPNMKPLLLN:QKRCSGTJ p!,SWNPQN_NOMIIF !1A!,SROOPLUNOOJ !1M!,SdNQRPTLdKPLRQPSOPQO_O!2-KSSPOQOkLSORNP6OMKKKOBRKPKOMMNMNO:PMUIOMOLMOMQNSNONBQLTNRNNMHOMNPJULPNOMHPNBQLXOQNNMLMKOLQMOODQKQMVNPMNLLNIQMNOHQLPGLIODOMQMVPPMMKMNKONNSESHQM !04!,TQNPPPTOP J!,pJXPSSUISJUORMQLNNPKXLRQTSSTPUOOPOhTRPWLRIPLTRPqOQNNLMMINKKQHTNPMM?K8OHQNTOOQLROPWVUOONMLSHKCSKMLLQMROVNOMOLLCHNMRJMJJI C!-=QNOQPSNPLL !1h!-EQNOQNPNN N!-nQPPSOTNPLNOI !09!.EQQOQNPMN|N!)VMTIQLSNROQQPOYRRURPORKOLOKNOMPMQLHOMRNRQQOQLTPOQNSKUSPQLOJQIMJIKMK K!)^QNPQQMQQPMPRNPNNIPMN M!)}JSPRSORMNJ N!*:MYKXGXNTMRNRNNKPOQQQRLQOPMQPPNOMOKPLUIRIRIPGOL 8!*VLRQQQNPNNM h!*aMTQSPGON ^!*zNTQSY]T]TcVtOIM9K;KGNHLKNKKHKI >!+#KRNSIWOQQNWDPM M!+1MTLTNVPSSPVLRHNLLMPIMN q!+1MRQPPOOMON !/z!+<PTQPONOMML !0+!+>MQRSOSPPPOOMRLRN[NQPPPIfLTNSORPRN[NQLNKSMNLLIPP>ONMSMWMPMUIONONRPPROQPR[QOSESLQPPQOTQPPUQOONPLMHPLTMPRQSQPONT*U8NLLLCNIRKO !/y!+FIVNSPQTFPL !1Y!+NNQRXXgQXOJK;H@ !/j!+[MQPQRNON !0.!+hMRURQSQPOLNKMOLL !/j!+mMWPR N!+wLRNTSSPJOI !1B!+zMTQURMOLOL !/b!,1MQOWQVQRMQMSRSNTPUU[NUSTPLK8NMQMTNdOVPVOPLNKPDMIOMDNJPAOMNIPKNOH &!,:MQNQSP]NSNMM !/r!,AQOQQNROSNPKNLOLONMNQNONONJQK !0#!,ASNSQSMSOQROVLPKOLGNPOTMQJOMNNH 4!,LCPMQPPRP[OZNQNCL !08!,[NST^MRRROKOEMJ x!,jMSKOLRRPSORROMOI !1c!,oJQNQPPRPPQPxPSPPOEO/OH K!,qKTPRWNPMLL !/k!,yMQO]QYNSQPO9OI %!-#NSLROQSbP8 R!-,CRKTNSPPRLQOPSOUQSROQRTPPNOKHLQMONRNPLRLUOPNNK h!-2LSKQQSVKOL 8!-?NSKTSRPOOMQJOJNO x!-ALTRQPOOM !/k!-FKXRTNgRPO/OK L!-LLQQOORJPMUOUPSOUSPRLMKPKRNMLRJLK !0;!-MMTQTKUSSQQO@NI !1e!-UMUQ_ Z!-fMTROOK !0;!-pMSSSOHON J!-uKTJOMQNQQPpNONNMJMJKLSMOLNNL !/k!-vNXQVOA !0;!-}MRPRPRQQOKOMNNOM x!..LSSRPJNM !/k!.6MQMSNQSTNVNRPWNSQTO[GYNSSTNSPXNRPQWWRPUTRONLQIRLRNOSLROQPQQPOQKPPPSRWQPNOMKLPNZMPMVKPKSMSQKTOQOTTPTO_LQNOKRPTNPPQSWPZNWLVNPQORQO[QTMUJPQNRQOROSKSMOMNLQMPPROQMPAMJSLPLLKGNNNPMOMKTKO/ONNPMOMNOLTKO!/uOKOPKLPNRLO.OPJO0NAPI !1e!.FLWRTOI z!.GMSPWMTQRNSQV >!/%]PHRFNFPMMJOPM !02!/&RONPAO Z!/&TNfPHRHMFP !1D!/&ZNRQDPKN C!/<QNQQOQNPLO !05!/SQWSPxN!1APQOQKNLDOAQ5O5NKONMIPHM',
};
