// Motorklang der fahrbaren Autos (docs/RAID-UMWELT.md, Tom 22.12.: „so dass sie real klingen und episch sind wie in rennspielen“)
//
// Verfahren wie in Rennspielen: Beim Laden werden je Bauart kurze, nahtlos schleifende Aufnahmen auf mehreren Drehzahlstufen
// gerechnet, getrennt nach Last (Gas) und Schub (Fuß vom Gas). Im Spiel laufen alle Stufen gleichzeitig und im selben Takt; überblendet
// wird nur die Lautstärke, die Tonhöhe folgt über die Abspielgeschwindigkeit. Es gibt keine Tondateien.
//
// Gerechnet wird der Verbrennungstakt selbst: je Zündung ein Druckstoß (steiler Anstieg, langsames Abklingen), je Zylinder leicht
// anders stark und verschieden weit vom Sammelrohr entfernt, dann Auspuffrohr (Welle läuft hin und her), Schalldämpfer, Ansaugtrakt
// und mechanisches Klappern. Dass die Zylinder ungleich sind, macht den Unterschied zum Synthesizer: Es entstehen Teiltöne unterhalb
// der Zündfolge (das „Brabbeln“).
//
// Aufbau: 1 Bauarten · 2 Klangerzeugung (reine Rechnung) · 3 Laden in Häppchen · 4 Antrieb (Gänge, Drehzahl, ohne Ton) · 5 Tonwerk
// (Knoten; läuft auch mit OfflineAudioContext) · 6 Schnittstelle zum Spiel
import { nachAbstand, tonwerk } from '../klang.ts';

export interface MotorLage {
  /** m/s (rückwärts negativ), Gaspedal −1…1, Boost 0…1, seitliches Rutschen 0…1 */
  tempo: number; gas: number; boost: number; rutsch: number;
  /** Karosserieform (FORMEN in fahrzeuge.ts) */
  form: number;
}
export interface FremderMotor { id: number; abstand: number; pan: number; tempo: number; boost: number; form: number }

const klemm = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const weich = (v: number) => { const x = klemm(v); return x * x * (3 - 2 * x); };

// ───────────────────────────────────────────── 1 Bauarten ─────────────────────────────────────────────

interface Bauart {
  /** Zündwinkel je Zylinder in Grad (ein Arbeitsspiel = 720°), Stärke je Zylinder, Laufzeit im Krümmer in ms (ungleich lange Rohre) */
  winkel: number[]; staerke: number[]; kruemmer: number[];
  /** Leerlauf und Höchstdrehzahl (1/min) */
  leer: number; rot: number;
  /** Tempo in m/s, bei dem der Gang die Höchstdrehzahl erreicht; Schaltdauer in s */
  gaenge: number[]; schalt: number;
  /** Auspuff: Laufzeit hin und zurück in ms, Rückwurf, zweite kurze Kammer in ms; Schalldämpfer in Hz, Anteil, der hell daran vorbeigeht */
  rohr: number; rueck: number; kammer: number; topf: number; leck: number;
  /** Druckstoß: Abklingen in ms (kürzer = heller), Rauschen der Strömung, Verzerrung unter Last */
  abfall: number; stroemung: number; zerre: number;
  /** Ansaugtrakt: zwei Eigentöne in Hz und Lautstärke */
  saug1: number; saug2: number; saug: number;
  /** Ventile und Kette, Nageln (Diesel), Turbo, Knallen im Schub, Gesamtlautstärke */
  klapper: number; nageln: number; turbo: number; knall: number; laut: number;
}

/** Reihenfolge wie FORMEN in fahrzeuge.ts */
const BAUARTEN: Bauart[] = [
  // Steilheck: Vierzylinder mit Turbo, frech, knallt im Schub
  { winkel: [0, 180, 360, 540], staerke: [1, 0.86, 0.95, 0.8], kruemmer: [0, 0.42, 0.2, 0.62], leer: 900, rot: 6800,
    gaenge: [6.6, 11.6, 17.4, 24.4, 31.5, 39], schalt: 0.15, rohr: 8.8, rueck: 0.34, kammer: 3.3, topf: 1500, leck: 0.62,
    abfall: 1.1, stroemung: 0.15, zerre: 1.5, saug1: 240, saug2: 690, saug: 0.5, klapper: 0.05, nageln: 0, turbo: 1, knall: 1, laut: 1 },
  // Kombi: Fünfzylinder – ungerade Zylinderzahl, dadurch das typische Wummern zwischen den Tönen
  { winkel: [0, 144, 288, 432, 576], staerke: [1, 0.84, 0.94, 0.79, 0.9], kruemmer: [0, 0.35, 0.75, 0.15, 0.55], leer: 820, rot: 6500,
    gaenge: [6.8, 11.9, 17.8, 24.8, 32, 39.5], schalt: 0.18, rohr: 11.1, rueck: 0.34, kammer: 2.8, topf: 1250, leck: 0.52,
    abfall: 1.3, stroemung: 0.14, zerre: 1.4, saug1: 210, saug2: 600, saug: 0.5, klapper: 0.05, nageln: 0, turbo: 0.75, knall: 0.55, laut: 0.98 },
  // Limousine: Reihensechszylinder, seidig, obenheraus ein Schrei
  { winkel: [0, 120, 240, 360, 480, 600], staerke: [1, 0.94, 0.97, 0.88, 0.92, 0.9], kruemmer: [0, 0.1, 0.2, 0.45, 0.55, 0.65], leer: 760, rot: 7000,
    gaenge: [7.2, 12.4, 18.2, 25, 32, 39.5], schalt: 0.13, rohr: 11.4, rueck: 0.3, kammer: 2.15, topf: 1450, leck: 0.6,
    abfall: 1.0, stroemung: 0.11, zerre: 1.3, saug1: 260, saug2: 820, saug: 0.65, klapper: 0.035, nageln: 0, turbo: 0.3, knall: 0.5, laut: 0.98 },
  // Geländewagen: großer V8 mit Kreuzwelle – die Bänke zünden ungleich, daher das tiefe Blubbern
  { winkel: [0, 90, 180, 270, 360, 450, 540, 630], staerke: [1, 0.72, 0.78, 0.95, 0.7, 0.98, 0.92, 0.75],
    kruemmer: [0, 1.7, 1.9, 0.2, 1.75, 0.1, 0.3, 2], leer: 680, rot: 5700,
    gaenge: [8, 14, 21, 29, 39], schalt: 0.22, rohr: 16.5, rueck: 0.4, kammer: 4.4, topf: 980, leck: 0.46,
    abfall: 1.9, stroemung: 0.14, zerre: 1.6, saug1: 170, saug2: 460, saug: 0.55, klapper: 0.04, nageln: 0, turbo: 0, knall: 0.7, laut: 1.04 },
  // Transporter: Vierzylinder-Diesel, nagelt, dreht nicht hoch, Lader pfeift
  { winkel: [0, 180, 360, 540], staerke: [1, 0.93, 0.97, 0.9], kruemmer: [0, 0.3, 0.15, 0.45], leer: 800, rot: 4400,
    gaenge: [6, 10.5, 16, 23, 31, 39], schalt: 0.28, rohr: 13.6, rueck: 0.36, kammer: 5.1, topf: 720, leck: 0.26,
    abfall: 1.7, stroemung: 0.18, zerre: 1.2, saug1: 190, saug2: 520, saug: 0.4, klapper: 0.07, nageln: 1, turbo: 0.8, knall: 0, laut: 0.95 },
  // Kleinstwagen: Dreizylinder, schnarrt
  { winkel: [0, 240, 480], staerke: [1, 0.85, 0.92], kruemmer: [0, 0.35, 0.6], leer: 950, rot: 6400,
    gaenge: [7.4, 12.8, 19, 26.5, 37], schalt: 0.24, rohr: 6.25, rueck: 0.32, kammer: 4.7, topf: 1350, leck: 0.55,
    abfall: 1.2, stroemung: 0.15, zerre: 1.3, saug1: 290, saug2: 780, saug: 0.75, klapper: 0.07, nageln: 0, turbo: 0, knall: 0.15, laut: 0.9 },
];
const bauart = (form: number) => klemm(form | 0, 0, BAUARTEN.length - 1);

// ───────────────────────────────────────── 2 Klangerzeugung (reine Rechnung) ─────────────────────────────────────────

/** Abtastrate der Aufnahmen: 32 kHz reichen (oberhalb von 12 kHz ist bei einem Auspuff nichts) und sparen ein Drittel Speicher */
const RATE = 32000;
/** Einschwingen vor dem Schleifenanfang: Die Aufnahme beginnt so, wie sie aufhört, dadurch gibt es keine Nahtstelle */
const VORLAUF = 7680;
const LAST_STUFEN = 6, SCHUB_STUFEN = 6;

interface Aufnahme { puffer: AudioBuffer; drehzahl: number }

/** fester Zufall je Aufnahme (Regel 2 in RAID-UMWELT.md) */
function wuerfel(saat: number) {
  const s = new Uint32Array([(saat * 2654435761) >>> 0 || 1]);      // im Feld statt in einer Variablen: sonst legt der Browser je Zahl ein Objekt an
  return () => { let x = s[0]; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; s[0] = x; return (x >>> 0) / 4294967296; };
}
const neuerPuffer = (n: number, kanaele = 1) => new AudioBuffer({ length: n, numberOfChannels: kanaele, sampleRate: RATE });

/** Bandfilter-Zahlen (Biquad, Scheitel 0 dB): [b, a1, a2] */
function band(hz: number, guete: number): [number, number, number] {
  const w = 2 * Math.PI * Math.min(hz, RATE * 0.45) / RATE, al = Math.sin(w) / (2 * guete), a0 = 1 + al;
  return [al / a0, -2 * Math.cos(w) / a0, (1 - al) / a0];
}
const tief = (hz: number) => 1 - Math.exp(-2 * Math.PI * hz / RATE);

/** auf gleiche Lautheit bringen, Gleichanteil weg, einzelne Ausreißer weich gestaucht (sonst bestimmt eine Fehlzündung den Pegel der ganzen Schleife) */
function angleichen(d: Float32Array, rms: number) {
  let m = 0; for (let i = 0; i < d.length; i++) m += d[i]; m /= d.length;
  let q = 0; for (let i = 0; i < d.length; i++) { const v = d[i] - m; q += v * v; }
  const f = rms / Math.sqrt(q / d.length + 1e-12);
  for (let i = 0; i < d.length; i++) { const v = (d[i] - m) * f, a = Math.abs(v); d[i] = a < 0.5 ? v : Math.sign(v) * (0.5 + 0.48 * Math.tanh((a - 0.5) / 0.48)); }
}

/** Arbeitsfelder, einmal angelegt und immer wieder benutzt: 72 Aufnahmen mit je fünf neuen Feldern ließen sonst die Speicherbereinigung mitten ins Bild fallen */
let bank: Float32Array[] | null = null;
function werkbank(n: number) {
  if (!bank || bank[0].length < n) bank = Array.from({ length: 5 }, () => new Float32Array(Math.max(n, RATE * 2)));
  return bank.map((f) => f.subarray(0, n).fill(0));
}

/** Eine Aufnahme: `last` 0 = Schub/Leerlauf, 1 = Vollgas. Unterbricht sich selbst (yield), damit kein Bild stockt. */
function* aufnahme(b: Bauart, soll: number, last: number, saat: number): Generator<undefined, Aufnahme> {
  const z = wuerfel(saat), zyl = b.winkel.length, leerlauf = soll < b.leer * 1.05;
  const dauer = leerlauf ? 1.8 : last > 0.5 ? 0.98 : 0.9;
  const spiele = Math.max(6, Math.round(dauer * soll / 120));       // Arbeitsspiele je Schleife, ganze Zahl
  const n = Math.round(spiele * 120 / soll * RATE), je = n / spiele;
  const [druck, fluss, saug, stoss, rausch] = werkbank(n);
  for (let i = 0; i < n; i++) rausch[i] = z() * 2 - 1;

  // Schwankung von Zündung zu Zündung: unter Last gering, im Schub groß (unvollständige Verbrennung), im Leerlauf dazwischen
  const schwankung = leerlauf ? 0.16 : last > 0.5 ? 0.07 : 0.27, zeitSchwank = leerlauf ? 0.003 : last > 0.5 ? 0.0016 : 0.0026;
  // Druckstoß = steile Front (unter Last fast eine Stoßwelle) und langsames Abklingen; die Front macht die Obertöne bis 5 kHz
  const abkl = b.abfall * (last > 0.5 ? 1 : 1.5) * RATE / 1000, front = (last > 0.5 ? 0.045 : leerlauf ? 0.16 : 0.12) * RATE / 1000;
  const lang = Math.min(je * 0.7, abkl * 7), halb = je * 0.25, qa = Math.exp(-1 / abkl), qf = Math.exp(-1 / front);   // halb: 180° Kurbelwelle = Ausschieben durch den Kolben
  yield;
  for (let s = 0; s < spiele; s++) {
    for (let c = 0; c < zyl; c++) {
      const w = (s + b.winkel[c] / 720 + (z() - 0.5) * 2 * zeitSchwank) * je;
      let a = b.staerke[c] * (1 + (z() - 0.5) * 2 * schwankung);
      if (last < 0.5 && !leerlauf) { const q = z(); if (q < 0.1) a *= 0.3; else if (q > 0.93) a *= 1.6; }   // Aussetzer und Nachbrenner
      // Auspuffstoß: Ventil öffnet, Druck entweicht schlagartig, danach schiebt der Kolben den Rest hinaus
      const t0 = w + b.kruemmer[c] * RATE / 1000, i0 = Math.ceil(t0);
      let ea = a * Math.exp(-(i0 - t0) / abkl), ef = a * Math.exp(-(i0 - t0) / front);
      for (let i = i0; i < t0 + lang; i++, ea *= qa, ef *= qf) { const k = ((i % n) + n) % n; druck[k] += ea - ef; fluss[k] += ea - ef; }
      for (let i = i0; i < t0 + halb; i++) { const q = Math.sin(Math.PI * (i - t0) / halb), k = ((i % n) + n) % n; druck[k] += a * 0.06 * q * q; fluss[k] += a * 0.22 * q * q; }
      // Ansaugen 360° später: der Zylinder zieht Luft, der Ansaugtrakt antwortet
      const e0 = w + je * 0.5, gross = 0.25 + 0.75 * last;
      for (let i = Math.ceil(e0); i < e0 + halb * 1.15; i++) { const q = Math.sin(Math.PI * (i - e0) / (halb * 1.15)); saug[((i % n) + n) % n] -= gross * q * q; }
      // Mechanik: Ventile setzen auf (zweimal je Zylinder und Arbeitsspiel), beim Diesel schlägt die Verbrennung an den Block
      stoss[Math.floor(w + je * 0.31) % n] += b.klapper * (0.5 + z());
      stoss[Math.floor(w + je * 0.77) % n] += b.klapper * (0.4 + 0.8 * z());
      if (b.nageln) {
        const h = b.nageln * (0.75 + 0.5 * z()) * (leerlauf ? 1.1 : 0.55 + 0.6 * last), k = Math.floor(w - je * 0.17 + 2 * n);
        for (let i = 0; i < 18; i++) stoss[(k + i) % n] += h * (z() * 2 - 1) * (1 - i / 18) * 0.6;
        stoss[k % n] += h;
      }
    }
    if ((s & 1) === 1) yield;
  }

  // Wellenlauf durch Rohr, Kammer und Schalldämpfer; Ansaugtrakt und Mechanik als Eigentöne
  const d1 = new Float32Array(Math.round(b.rohr * RATE / 1000)), d2 = new Float32Array(Math.round(b.kammer * RATE / 1000));
  const k1 = tief(650 + 500 * last), k2 = tief(3200), kn = tief(320), kp = tief(480), kt = tief(b.topf * (0.62 + 0.38 * last));
  const kante = leerlauf ? 0.7 : 0.9 + 2.3 * last, leck = b.leck * (0.45 + 0.55 * last), zerre = 0.35 + 0.3 * b.zerre * last, turb = b.stroemung * (0.7 + 0.5 * last);
  const [sb1, sc1, sd1] = band(b.saug1, 2.6), [sb2, sc2, sd2] = band(b.saug2, 2.2), saugLaut = b.saug * (0.18 + 1.1 * last) * 0.8;
  const [mb1, mc1, md1] = band(b.nageln ? 1250 : 2300, 7), [mb2, mc2, md2] = band(b.nageln ? 2150 : 3700, 9), [mb3, mc3, md3] = band(b.nageln ? 3300 : 5600, 8);
  const puffer = neuerPuffer(n), aus = puffer.getChannelData(0), hoch = Math.exp(-2 * Math.PI * 28 / RATE);
  let p1 = 0, p2 = 0, l1 = 0, l2 = 0, t1 = 0, h = 0, ha = 0, nah = 0, f1 = 0, mittel = 0, tp = 0, tq = 0;
  let u1 = 0, u2 = 0, v1 = 0, v2 = 0, x1 = 0, x2 = 0, e1 = 0, e2 = 0, g1 = 0, g2 = 0, o1 = 0, o2 = 0, m1 = 0, m2 = 0;
  const l1n = d1.length, l2n = d2.length, vor = Math.min(VORLAUF, n);
  for (let i = -vor; i < n; i++) {
    if ((i & 2047) === 0) yield;
    const k = i < 0 ? i + n : i, w = rausch[k];
    // Strömungsrauschen sitzt auf den Druckstößen, nicht dahinter: der Motor „atmet“ im Takt
    f1 += 0.35 * (w - f1);
    const ein = druck[k] + fluss[k] * (0.6 * f1 + 0.4 * w) * turb;
    l1 += k1 * (d1[p1] - l1); const y1 = ein - b.rueck * l1; d1[p1] = y1; if (++p1 === l1n) p1 = 0;
    l2 += k2 * (d2[p2] - l2); const y2 = y1 - 0.3 * l2; d2[p2] = y2; if (++p2 === l2n) p2 = 0;
    t1 += kt * (y2 - t1);
    const r = t1 + leck * (y2 - t1);
    h = hoch * (h + r - ha); ha = r; nah += kn * (h - nah);          // Abstrahlung am Endrohr: Tiefen kommen schwächer aus dem dünnen Rohr
    // Präsenz vor der Kennlinie: erst die Kanten der Druckstöße anheben, dann stauchen – andersherum frisst der Grundton die Obertöne
    const roh = h - 0.8 * nah; tp += kp * (roh - tp);
    const q = (roh + kante * (roh - tp)) * zerre + 0.22; let s = q / Math.sqrt(1 + q * q);     // unsymmetrische Kennlinie: der Überdruck wird steiler als der Sog
    mittel += 0.002 * (s - mittel); s = (s - mittel) / zerre; tq += kp * (s - tq); s += 0.5 * (s - tq);
    // Ansaugtrakt
    const sq = saug[k] * (1 + 0.55 * w);
    const a1 = sb1 * (sq - u2) - sc1 * v1 - sd1 * v2; const a2 = sb2 * (sq - u2) - sc2 * x1 - sd2 * x2;
    u2 = u1; u1 = sq; v2 = v1; v1 = a1; x2 = x1; x1 = a2;
    // Mechanik
    const st = stoss[k], c1 = mb1 * (st - e2) - mc1 * g1 - md1 * g2, c2 = mb2 * (st - e2) - mc2 * o1 - md2 * o2, c3 = mb3 * (st - e2) - mc3 * m1 - md3 * m2;
    e2 = e1; e1 = st; g2 = g1; g1 = c1; o2 = o1; o1 = c2; m2 = m1; m1 = c3;
    if (i >= 0) aus[i] = s + saugLaut * (a1 + 1.4 * a2) + 2.2 * (c1 + 0.8 * c2 + 0.55 * c3);
  }
  yield;
  angleichen(aus, 0.17);
  return { puffer, drehzahl: spiele * 120 * RATE / n };
}

/** Langsame Verläufe nur alle 64 Abtastwerte ausrechnen und dazwischen gerade verbinden (u läuft über die Schleife von 0 bis 1) */
function* langsam(n: number, f: (u: number) => number): Generator<undefined, Float32Array> {
  const d = new Float32Array(n); let a = f(0);
  for (let i = 0; i < n; i += 64) { const e = Math.min(n, i + 64), b = f(e / n); for (let k = i; k < e; k++) d[k] = a + (b - a) * (k - i) / (e - i); a = b; if ((i & 16383) === 0) yield; }
  return d;
}

/** Rauschschleife mit fester Färbung, nahtlos wie oben. baender: [Hz, Güte, Anteil] */
function* rauschSchleife(sek: number, kanaele: number, baender: [number, number, number][], tp: number, unruhe: number, saat: number): Generator<undefined, AudioBuffer> {
  const n = Math.round(sek * RATE), p = neuerPuffer(n, kanaele);
  for (let c = 0; c < kanaele; c++) {
    const z = wuerfel(saat + c * 77), roh = new Float32Array(n), d = p.getChannelData(c);
    // langsames An- und Abschwellen (Böen, Fahrbahn), aus Sinusschwingungen mit ganzer Periodenzahl, damit die Schleife schließt
    const wellen = [2, 3, 5, 7, 11, 17].map((m) => [m, z() * 6.28, 1 / Math.sqrt(m)]);
    for (let i = 0; i < n; i++) roh[i] = z() * 2 - 1;
    yield;
    for (const [hz, g, anteil] of baender) {
      const [b0, a1, a2] = band(hz, g); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = -4000; i < n; i++) { const x = roh[i < 0 ? i + n : i], y = b0 * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; if (i >= 0) d[i] += y * anteil; }
      yield;
    }
    const k = tief(tp); let l = 0;
    for (let i = -2000; i < n; i++) { const j = i < 0 ? i + n : i; l += k * (d[j] - l); if (i >= 0) roh[i] = l; }
    const huelle = yield* langsam(n, (u) => { let v = 0; for (const [m, ph, a] of wellen) v += a * Math.sin(2 * Math.PI * m * u + ph); return Math.max(0.15, 1 + unruhe * v * 0.5); });
    for (let i = 0; i < n; i++) d[i] = roh[i] * huelle[i];
    angleichen(d, 0.17); yield;
  }
  return p;
}

/** Reifenquietschen: Gummi haftet und reißt ab, viele hundert Mal je Sekunde – zwei Reifen, leicht verstimmt, zitternde Tonhöhe */
function* quietschen(): Generator<undefined, AudioBuffer> {
  const sek = 1.7, n = Math.round(sek * RATE), p = neuerPuffer(n), d = p.getChannelData(0), z = wuerfel(4711);
  for (const [hz, laut] of [[705, 1], [842, 0.7], [1190, 0.35]]) {
    const w = [3, 5, 8, 13, 21, 34, 55].map((m) => [m, z() * 6.28, 0.044 / Math.sqrt(m)]), am = [2, 7, 12, 19, 31].map((m) => [m, z() * 6.28]);
    const zittern = yield* langsam(n, (u) => { let f = 1; for (const [m, q, a] of w) f += a * Math.sin(2 * Math.PI * m * u + q); return f; });
    const staerke = yield* langsam(n, (u) => { let a = 1; for (const [m, q] of am) a += 0.22 * Math.sin(2 * Math.PI * m * u + q); return laut * Math.max(0.1, a); });
    let summe = 0; for (let i = 0; i < n; i++) summe += zittern[i];
    const schritt = 2 * Math.PI * Math.round(summe * hz / RATE) / summe; let x = 0;   // ganze Zahl Schwingungen, sonst knackt die Naht
    for (let i = 0; i < n; i++) {
      x += zittern[i] * schritt;
      d[i] += staerke[i] * (Math.sin(x) + 0.55 * Math.sin(2 * x + 0.4) + 0.42 * Math.sin(3 * x + 1.1) + 0.2 * Math.sin(4 * x) + 0.12 * Math.sin(5 * x + 2));
      if ((i & 8191) === 0) yield;
    }
  }
  const r = (yield* rauschSchleife(sek, 1, [[1500, 1.2, 1], [3200, 1.5, 0.5]], 7000, 0.4, 99)).getChannelData(0);
  for (let i = 0; i < n; i++) d[i] += r[i] * 2.4;
  angleichen(d, 0.17); return p;
}

/** Einzelklänge (einmal abgespielt) – `f(t, Zufall)` je Abtastwert, danach auf die Spitze gebracht */
function* einzel(sek: number, f: (t: number, w: number) => number, spitze = 0.9, saat = 7): Generator<undefined, AudioBuffer> {
  const n = Math.round(sek * RATE), p = neuerPuffer(n), d = p.getChannelData(0), z = wuerfel(saat); let m = 1e-9;
  for (let i = 0; i < n; i++) { d[i] = f(i / RATE, z() * 2 - 1); m = Math.max(m, Math.abs(d[i])); if ((i & 4095) === 4095) yield; }
  const rand = Math.min(n >> 2, 480);
  for (let i = 0; i < n; i++) d[i] *= spitze / m * Math.min(1, (n - i) / rand);
  return p;
}

/** Fehlzündung im Auspuff: Schlag, durchs Rohr gefärbt. weite = wie dumpf */
function knallen(saat: number, rohrMs: number, abkling: number, hell: number) {
  const dl = new Float32Array(Math.round(rohrMs * RATE / 1000)); let p = 0, l = 0, t = 0, h = 0;
  const kh = tief(hell), kt = tief(1800);
  return einzel(0.24, (s, w) => {
    t += kh * (w - t); h += 0.2 * (w - h);
    const huelle = Math.exp(-s / abkling) * Math.min(1, s / 0.0004), ein = (t * 2.2 + 0.25 * w) * huelle + 1.2 * Math.exp(-s / 0.0016) * Math.min(1, s / 0.0003);
    l += kt * (dl[p] - l); const y = ein - 0.62 * l; dl[p] = y; if (++p === dl.length) p = 0;
    return Math.tanh(1.8 * y) + 0.7 * Math.sin(2 * Math.PI * (62 * s + 1.1 * (1 - Math.exp(-s / 0.018)))) * Math.exp(-s / 0.045);
  }, 0.9, saat);
}

/** Boost-Einsatz: tiefer Schlag (Tonhöhe fällt), Knack am Anfang, dahinter das Zischen */
function kickKlang() {
  let ph = 0, t = 0, a = 0, b = 0;
  return einzel(1.15, (s, w) => {
    ph += (34 + 92 * Math.exp(-s / 0.055)) / RATE;
    const schlag = Math.tanh(2.6 * Math.sin(2 * Math.PI * ph) * Math.exp(-s / 0.2)) * Math.min(1, s / 0.002);
    t += 0.12 * (w - t); const knack = t * 3.2 * Math.exp(-s / 0.016);
    // Zischen: schwillt in 60 ms an, die Mitte wandert nach oben – klingt wie Gas, das unter Druck einströmt
    const k = tief(1600 + 5200 * weich(s / 0.3)); a += k * (w - a); b += tief(900 + 1500 * weich(s / 0.3)) * (a - b);
    const zisch = (a - b) * weich(s / 0.06) * (Math.exp(-s / 0.3) + 0.12 * Math.exp(-s / 0.7));
    return 0.95 * schlag + knack + 0.85 * zisch;
  }, 0.95, 21);
}

/** Schubumluftventil: Druck entweicht, dabei flattert die Luft am Verdichter zurück („tschu-tu-tu“) */
function abblasen(flattern: number, saat: number) {
  let a = 0, b = 0, ph = 0;
  return einzel(0.62, (s, w) => {
    const k = 5200 * Math.exp(-s / 0.34) + 900; a += tief(k) * (w - a); b += tief(k * 0.38) * (a - b);
    ph += (30 - 26 * s) / RATE; const puls = 0.5 + 0.5 * Math.cos(2 * Math.PI * ph);
    return (a - b) * Math.min(1, s / 0.008) * Math.exp(-s / 0.2) * (1 - flattern + flattern * puls * puls * 1.5);
  }, 0.85, saat);
}

/** Anlasser: Magnetschalter, dann dreht der Elektromotor gegen die Verdichtung – er wird in jedem Takt langsamer („nga-nga-nga“) */
const ANLASSEN = 0.62;
function anlasser() {
  let ph = 0, l = 0, t = 0, d = 0;
  return einzel(ANLASSEN + 0.05, (s, w) => {
    const verdichtung = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * (s - 0.05) * 8.6), 1.6), an = weich((s - 0.03) / 0.05) * (1 - weich((s - ANLASSEN + 0.06) / 0.06));
    ph += 372 * (1 - 0.24 * verdichtung) * (0.75 + 0.25 * weich(s / 0.2)) / RATE;
    const x = 2 * Math.PI * ph; const zahn = Math.sin(x) + 0.6 * Math.sin(2 * x + 0.6) + 0.5 * Math.sin(3 * x + 1) + 0.35 * Math.sin(5 * x) + 0.22 * Math.sin(8 * x + 2);
    t += 0.3 * (w - t); d += tief(90) * (w - d);
    const roh = (zahn * (0.55 + 0.45 * verdichtung) + t * 1.3 * (0.4 + verdichtung) + d * 7 * verdichtung) * an + 3 * t * Math.exp(-s / 0.006);
    l += tief(2600) * (roh - l); return l;
  }, 0.8, 31);
}

/** Motor steht: zwei, drei Rucker, dann knistert nichts mehr */
const nachRucken = () => { let l = 0; return einzel(0.42, (s, w) => { l += tief(700) * (w - l); const r = Math.exp(-Math.pow((s % 0.115) / 0.018, 2) * 0.5) * Math.exp(-s / 0.16); return (Math.sin(2 * Math.PI * 31 * s) * 0.9 + l * 1.6) * r; }, 0.7, 41); };

/** Schaltruck: Antriebsstrang schlägt an (dumpfes Klacken) */
const klacken = () => { let l = 0; return einzel(0.13, (s, w) => { l += tief(1100) * (w - l); return Math.sin(2 * Math.PI * (74 * s + 0.5 * (1 - Math.exp(-s / 0.012)))) * Math.exp(-s / 0.028) + l * 1.4 * Math.exp(-s / 0.009); }, 0.8, 51); };

// ───────────────────────────────────────────── 3 Laden in Häppchen ─────────────────────────────────────────────

interface Satz { last: Aufnahme[]; schub: Aufnahme[]; fertig: boolean }
interface Gemeinsam {
  rollen: AudioBuffer; wind: AudioBuffer; quietsch: AudioBuffer; anlasser: AudioBuffer; kick: AudioBuffer; blas: AudioBuffer; blasKurz: AudioBuffer;
  ruck: AudioBuffer; klack: AudioBuffer; knall: AudioBuffer[];
}
const saetze: Satz[] = BAUARTEN.map(() => ({ last: [], schub: [], fertig: false }));
const gemeinsam: Partial<Gemeinsam> = {};
let gemeinsamFertig = false;

function* alleArbeit(): Generator<undefined, void> {
  const g = gemeinsam;
  g.anlasser = yield* anlasser(); g.kick = yield* kickKlang(); g.blas = yield* abblasen(0.55, 61); g.blasKurz = yield* abblasen(0.95, 62);
  g.knall = [];
  for (const [saat, rohr, abkling, hell] of [[71, 7.5, 0.011, 2600], [72, 9, 0.017, 1700], [73, 6, 0.008, 3600], [74, 11, 0.024, 1300]]) g.knall.push(yield* knallen(saat, rohr, abkling, hell));
  g.ruck = yield* nachRucken(); g.klack = yield* klacken();
  // Rollen: Fahrbahnrauschen, der hohle Ton der Luft im Reifen (~220 Hz) und das Zischen des Profils
  g.rollen = yield* rauschSchleife(1.9, 1, [[95, 0.8, 1.5], [220, 3, 0.5], [820, 0.8, 0.75], [1900, 0.9, 0.3]], 5000, 0.18, 81);
  // Wind: links und rechts unabhängig gerechnet, dadurch umgibt er einen
  g.wind = yield* rauschSchleife(2.6, 2, [[130, 0.7, 1], [480, 0.6, 1], [1300, 0.7, 0.6], [3400, 0.8, 0.22]], 6500, 0.42, 91);
  g.quietsch = yield* quietschen();
  gemeinsamFertig = true;
  for (;;) {
    const i = dringend >= 0 && !saetze[dringend].fertig ? dringend : saetze.findIndex((s) => !s.fertig);
    if (i < 0) { bank = null; return; }
    const b = BAUARTEN[i], s = saetze[i];
    // je eine Aufnahme, dann neu entscheiden: steigt jemand in einen noch nicht gerechneten Wagen, kommt der zuerst dran
    if (s.last.length < LAST_STUFEN) { const von = b.leer * 1.4, k = s.last.length; s.last.push(yield* aufnahme(b, von * Math.pow(b.rot / von, k / (LAST_STUFEN - 1)), 1, 1000 + i * 100 + k)); }
    else if (s.schub.length < SCHUB_STUFEN) { const k = s.schub.length; s.schub.push(yield* aufnahme(b, b.leer * Math.pow(b.rot / b.leer, k / (SCHUB_STUFEN - 1)), 0, 1050 + i * 100 + k)); }
    else s.fertig = true;
  }
}
let arbeit: Generator<undefined, void> | null = typeof AudioBuffer === 'undefined' ? null : alleArbeit(), dringend = -1, gerechnet = 0;

/** Rechnet höchstens `ms` Millisekunden weiter; true, wenn alle Aufnahmen fertig sind. (Proben rufen es mit Infinity auf.) */
export function motorenVorbereiten(ms = Infinity): boolean {
  if (!arbeit) return true;
  const t0 = performance.now(); let jetzt = t0;
  do { if (arbeit.next().done) { arbeit = null; break; } jetzt = performance.now(); } while (jetzt - t0 < ms);
  gerechnet += performance.now() - t0;
  return !arbeit;
}
/** für Proben: Speicher der Aufnahmen in Byte, Rechenzeit in ms und die Aufnahmen selbst */
export function motorenStand() {
  let b = 0; const alle = [...saetze.flatMap((s) => [...s.last, ...s.schub].map((a) => a.puffer)), ...Object.values(gemeinsam).flat()] as AudioBuffer[];
  for (const p of alle) b += p.length * p.numberOfChannels * 4;
  return { bytes: b, ms: gerechnet, saetze, gemeinsam };
}
/** Hintergrund: 2,5 ms rechnen, 14 ms Pause – fällt weder beim Laden noch im Spiel auf */
const haeppchen = () => { if (!motorenVorbereiten(2.5)) setTimeout(haeppchen, 14); };
if (arbeit && typeof document !== 'undefined') setTimeout(haeppchen, 1200);

// ───────────────────────────────────────── 4 Antrieb (Gänge, Drehzahl, ohne Ton) ─────────────────────────────────────────

/** Rechnet aus Tempo, Pedal und Boost, was Motor und Getriebe tun. Das Spiel selbst kennt keine Gänge. */
export class Antrieb {
  gang = 0; drehzahl = 0; last = 0; lader = 0; tempo = 0; schub = 0;
  /** Ereignisse dieses Bildes */
  hoch = false; runter = false; boostAn = false; boostAus = false; gasWeg = false;
  private b: Bauart; private vAlt = 0; private schaltRest = 0; private seitSchalten = 9; private boostAlt = 0; private uhr = 0; private gleich = 0; private pAlt = 0; private neu = true;
  boostZeit = 0;
  constructor(form: number) { this.b = BAUARTEN[bauart(form)]; this.drehzahl = this.b.leer; }

  schritt(v: number, gas: number, boost: number, dt: number) {
    const b = this.b, letzter = b.gaenge.length - 1;
    this.uhr += dt; this.seitSchalten += dt; this.hoch = this.runter = this.boostAn = this.boostAus = this.gasWeg = false;
    if (this.neu) { this.neu = false; this.tempo = this.vAlt = Math.abs(v); while (this.gang < letzter && this.tempo / b.gaenge[this.gang] > 0.8) this.gang++; }
    // Das Tempo kommt aus dem 30-Hz-Takt des Raums in Stufen; ohne Glätten hört man die Stufen in der Tonhöhe
    const betrag = Math.abs(v);
    this.tempo += (betrag - this.tempo) * (1 - Math.exp(-dt / 0.05));
    const a = dt > 0 ? klemm((this.tempo - this.vAlt) / dt, -40, 40) : 0; this.vAlt = this.tempo;
    this.schub += (a - this.schub) * (1 - Math.exp(-dt / 0.09));
    const rueck = v < -0.2 || (gas < 0 && v < 0.3);
    let p = klemm(rueck ? -gas : gas);
    if (gas === 0 && this.schub > 0.8) p = Math.min(1, this.schub / 4);   // Mitfahrer und fremde Wagen: Pedal aus der Beschleunigung erraten
    const voll = boost > 0.05;
    if (voll) p = 1;
    this.boostAn = voll && this.boostAlt <= 0.05; this.boostAus = !voll && this.boostAlt > 0.05; this.boostAlt = boost;
    this.boostZeit = voll ? this.boostZeit + dt : 0;
    this.gasWeg = p < 0.1 && this.pAlt >= 0.5; this.pAlt = p > this.pAlt ? p : this.pAlt + (p - this.pAlt) * Math.min(1, dt * 12);

    // Gangwahl: unter Gas ausdrehen; hält man das Höchsttempo, in den Schongang; Boost schaltet zurück (Drehzahlsprung = Kick)
    const nIn = (g: number) => this.tempo / b.gaenge[g], n = nIn(this.gang);
    this.gleich = p > 0.5 && !voll && Math.abs(this.schub) < 0.5 && this.tempo > 12 ? this.gleich + dt : 0;
    if (this.schaltRest <= 0 && !rueck) {
      const frei = this.seitSchalten > b.schalt + 0.22;
      if (this.boostAn && this.gang > 0 && nIn(this.gang - 1) < 0.96) this.schalten(this.gang - 1, 0.07);
      else if (voll && this.boostZeit < 0.55 && n < 1.25) { /* im Schlag nicht schalten: der Schub soll am Stück kommen, zur Not am Begrenzer */ }
      else if (frei && this.gang < letzter && p > 0.25 && n > (voll ? 0.975 : 0.945)) this.schalten(this.gang + 1, voll ? b.schalt * 0.62 : b.schalt);
      else if (frei && this.gleich > 1.1 && this.gang < letzter && n > 0.74) this.schalten(this.gang + 1, b.schalt);
      else if (this.gang > 0 && frei && n < (p > 0.6 ? 0.47 : 0.34)) {
        let g = this.gang - 1; while (g > 0 && nIn(g) < (p > 0.6 ? 0.5 : 0.36)) g--;
        this.schalten(g, b.schalt * 0.8);
      }
    }
    if (rueck) this.gang = 0;
    // Drehzahl: hängt am Tempo; beim Anfahren schleift die Kupplung, der Motor dreht schon höher als die Räder
    const anfahr = (0.3 + 0.16 * p + (voll ? 0.16 : 0)) * b.rot;
    const rad = nIn(this.gang) * b.rot * (rueck ? 0.62 : 1);
    let ziel = Math.max(b.leer, rad); if (this.gang === 0 && p > 0.05) ziel = Math.max(ziel, b.leer + (anfahr - b.leer) * Math.min(1, p * 1.2));
    const amRad = rad >= ziel * 0.98;
    const tau = this.schaltRest > 0 ? 0.045 : amRad ? 0.03 : ziel > this.drehzahl ? 0.11 : 0.2;
    this.drehzahl += (Math.min(b.rot * 1.02, ziel) - this.drehzahl) * (1 - Math.exp(-dt / tau));
    // Last: Zugkraftabriss beim Schalten, danach schiebt er mit etwas Überschuss wieder an
    let l = p <= 0.02 ? 0 : p * (0.68 + 0.32 * klemm((this.schub + 0.5) / 2.5)); if (voll) l = 1;
    if (this.schaltRest > 0) { this.schaltRest -= dt; l = 0; }
    this.last += (l - this.last) * (1 - Math.exp(-dt / (l < this.last ? 0.018 : 0.035)));
    // Lader: braucht Abgas, läuft träge hoch
    const lz = voll ? 1 : this.last * klemm((this.drehzahl / b.rot - 0.2) / 0.5) * 0.85;
    this.lader += (lz - this.lader) * (1 - Math.exp(-dt / (lz > this.lader ? (voll ? 0.16 : 0.42) : 0.3)));
  }
  private schalten(g: number, dauer: number) { if (g > this.gang) this.hoch = true; else this.runter = true; this.gang = g; this.schaltRest = dauer; this.seitSchalten = 0; }
  /** Drehzahl mit Leben: Leerlauf schwankt langsam, nach dem Schalten federt der Antriebsstrang, unter Last zittert sie ein wenig */
  get klingend() {
    const b = this.b, u = this.uhr, still = klemm(1 - (this.drehzahl - b.leer) / (b.leer * 0.5));
    const feder = this.schaltRest <= 0 && this.seitSchalten < 0.8 ? 0.016 * Math.sin((this.seitSchalten - b.schalt) * 46) * Math.exp(-(this.seitSchalten - b.schalt) * 6.5) : 0;
    return this.drehzahl * (1 + still * (0.017 * Math.sin(u * 1.9) + 0.012 * Math.sin(u * 4.7 + 1) + 0.006 * Math.sin(u * 11.3)) + (1 - still) * (0.003 * Math.sin(u * 23 + 2 * Math.sin(u * 7.1)) + 0.005 * Math.sin(u * 0.83) + 0.004 * Math.sin(u * 2.17)) + klemm(feder, -0.03, 0.03));
  }
}

// ───────────────────────────────────────────── 5 Tonwerk ─────────────────────────────────────────────

/** AudioParam, das nur bei hörbarer Änderung neu gesetzt wird (die Hälfte der Werte steht in den meisten Bildern still) */
class Regler {
  private alt = NaN;
  constructor(private p: AudioParam, start: number) { p.value = start; this.alt = start; }
  auf(v: number, t: number, tau: number) { if (Math.abs(v - this.alt) <= Math.abs(this.alt) * 0.002 + 1e-5) return; this.alt = v; this.p.setTargetAtTime(v, t, tau); }
}

/** Aufnahmen einer Bauart, die im selben Takt laufen. Alle starten im selben Augenblick und bekommen stets dieselbe Drehzahl – ihre
 *  Zündungen liegen dadurch immer übereinander, und beim Überblenden löscht sich nichts aus. */
class Laeufer {
  private quellen: AudioBufferSourceNode[] = []; private gewichte: Regler[] = []; private nAlt = 0;
  constructor(private c: BaseAudioContext, private satz: Aufnahme[], ziel: AudioNode, drehzahl: number, t: number) {
    for (const a of satz) {
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = a.puffer; s.loop = true; s.playbackRate.value = drehzahl / a.drehzahl;
      s.connect(g).connect(ziel); this.gewichte.push(new Regler(g.gain, 0)); this.quellen.push(s); s.start(t);
    }
    this.nAlt = drehzahl;
  }
  setzen(drehzahl: number, laut: number, t: number, tau: number) {
    if (Math.abs(drehzahl - this.nAlt) > this.nAlt * 0.0004) { this.nAlt = drehzahl; this.quellen.forEach((s, i) => s.playbackRate.setTargetAtTime(drehzahl / this.satz[i].drehzahl, t, tau)); }
    const n = this.satz.length; let i = 0; while (i < n - 2 && drehzahl > this.satz[i + 1].drehzahl) i++;
    const u = klemm(Math.log(drehzahl / this.satz[i].drehzahl) / Math.log(this.satz[i + 1].drehzahl / this.satz[i].drehzahl));
    // gleicher Takt, aber verschiedene Resonanzen: weder reine Spannungs- noch reine Leistungsblende, dazwischen bleibt die Lautstärke gerade
    for (let k = 0; k < n; k++) this.gewichte[k].auf(k === i ? laut * Math.pow(1 - u, 0.72) : k === i + 1 ? laut * Math.pow(u, 0.72) : 0, t, 0.02);
  }
  aus(t: number) { for (const s of this.quellen) s.stop(t); }
}

/** Kennlinie für „Druck“: leise fast gerade, laut immer gedrängter */
const KENNLINIE = (() => { const d = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; d[i] = Math.tanh(1.7 * x + 0.12) - Math.tanh(0.12); } return d; })();

class EigenerWagen {
  readonly antrieb: Antrieb; readonly aus: GainNode;
  private last: Laeufer; private schub: Laeufer; private b: Bauart; private dauer: AudioScheduledSourceNode[] = [];
  private druck: Regler; private koerper: Regler; private schrei: Regler; private offen: Regler; private laut: Regler; private gesamt: Regler;
  private pfeifHz: Regler; private pfeif: Regler; private pfeifRauschHz: Regler; private pfeifRausch: Regler; private rueckHz: Regler; private rueck: Regler;
  private rollen: Regler; private rollenHz: Regler; private wind: Regler; private windHz: Regler; private quietsch: Regler; private quietschHz: Regler; private strahl: Regler;
  private alter = 0; private zuendung: number; private knallZeit = 0; private knallKraft = 0; private rutsch = 0; private ende = -1; private kickRest = 0; private zufall = wuerfel(Date.now() & 0xffff);

  constructor(private w: Tonwerk, readonly form: number, laeuftSchon: boolean) {
    const c = w.c, t = c.currentTime, g = gemeinsam as Gemeinsam, s = saetze[form], b = this.b = BAUARTEN[form];
    this.antrieb = new Antrieb(form); this.zuendung = laeuftSchon ? 0 : ANLASSEN * 0.86;
    const start = laeuftSchon ? b.leer : b.leer * 0.4;
    const knoten = <T extends AudioNode>(k: T, ziel: AudioNode) => { k.connect(ziel); return k; };
    this.aus = knoten(c.createGain(), w.summe); this.gesamt = new Regler(this.aus.gain, laeuftSchon ? 0 : 1); this.gesamt.auf(1, t, 0.08);
    // Motor: Aufnahmen → Druck (Kennlinie) → Körper (tief) → Schrei (Mitten) → Öffnung (Tiefpass) → Lautstärke
    const laut = knoten(c.createGain(), this.aus); this.laut = new Regler(laut.gain, 0);
    const offen = knoten(c.createBiquadFilter(), laut); offen.type = 'lowpass'; offen.Q.value = 0.5; this.offen = new Regler(offen.frequency, 1200);
    const schrei = knoten(c.createBiquadFilter(), offen); schrei.type = 'peaking'; schrei.frequency.value = 2000; schrei.Q.value = 0.8; this.schrei = new Regler(schrei.gain, 0);
    const koerper = knoten(c.createBiquadFilter(), schrei); koerper.type = 'lowshelf'; koerper.frequency.value = 135; this.koerper = new Regler(koerper.gain, 0);
    const form1 = knoten(c.createWaveShaper(), koerper); form1.curve = KENNLINIE;
    const druck = knoten(c.createGain(), form1); this.druck = new Regler(druck.gain, 1);
    this.last = new Laeufer(c, s.last, druck, start, t); this.schub = new Laeufer(c, s.schub, druck, start, t);
    const schleife = (p: AudioBuffer, ziel: AudioNode, ab = 0) => { const q = c.createBufferSource(); q.buffer = p; q.loop = true; q.connect(ziel); q.start(t, ab); this.dauer.push(q); return q; };
    const ton = (ziel: AudioNode, art: OscillatorType) => { const o = c.createOscillator(); o.type = art; o.connect(ziel); o.start(t); this.dauer.push(o); return new Regler(o.frequency, 100); };
    // Lader: dünner Ton plus schmales Rauschen auf derselben Höhe
    const pf = knoten(c.createGain(), this.aus); this.pfeif = new Regler(pf.gain, 0); this.pfeifHz = ton(pf, 'sine');
    const pr = knoten(c.createGain(), this.aus); this.pfeifRausch = new Regler(pr.gain, 0);
    const pb = knoten(c.createBiquadFilter(), pr); pb.type = 'bandpass'; pb.Q.value = 9; this.pfeifRauschHz = new Regler(pb.frequency, 3000); schleife(g.wind, pb, 0.7);
    // Rückwärtsgang: gerade verzahnt, singt
    const rg = knoten(c.createGain(), this.aus); this.rueck = new Regler(rg.gain, 0); this.rueckHz = ton(rg, 'triangle');
    // Fahrbahn, Wind, Reifen, Boost-Strahl
    const ro = knoten(c.createGain(), this.aus); this.rollen = new Regler(ro.gain, 0); const rf = knoten(c.createBiquadFilter(), ro); rf.type = 'lowpass'; this.rollenHz = new Regler(rf.frequency, 400); schleife(g.rollen, rf);
    const wi = knoten(c.createGain(), this.aus); this.wind = new Regler(wi.gain, 0); const wf = knoten(c.createBiquadFilter(), wi); wf.type = 'lowpass'; this.windHz = new Regler(wf.frequency, 600); schleife(g.wind, wf);
    const qu = knoten(c.createGain(), this.aus); this.quietsch = new Regler(qu.gain, 0); this.quietschHz = new Regler(schleife(g.quietsch, qu).playbackRate, 1);
    const st = knoten(c.createGain(), this.aus); this.strahl = new Regler(st.gain, 0); const sf = knoten(c.createBiquadFilter(), st); sf.type = 'bandpass'; sf.frequency.value = 2900; sf.Q.value = 0.7; schleife(g.wind, sf, 1.4);
    if (!laeuftSchon) this.einmal(g.anlasser, 0.17);
  }

  private einmal(p: AudioBuffer, laut: number, hoehe = 1, in_ = 0, ziel: AudioNode = this.aus) {
    const c = this.w.c, q = c.createBufferSource(), g = c.createGain(); q.buffer = p; q.playbackRate.value = hoehe; g.gain.value = laut; q.connect(g).connect(ziel); q.start(c.currentTime + in_);
    q.onended = () => g.disconnect();
  }
  private knalle(laut: number) { const k = (gemeinsam as Gemeinsam).knall, z = this.zufall; this.einmal(k[Math.floor(z() * k.length)], laut * (0.55 + 0.45 * z()), 0.82 + 0.45 * z()); }

  /** false, wenn ausgeklungen (Knoten sind dann weg) */
  bild(l: MotorLage | null, dt: number): boolean {
    const c = this.w.c, t = c.currentTime, b = this.b, A = this.antrieb, g = gemeinsam as Gemeinsam, z = this.zufall;
    if (!l && this.ende < 0) this.ende = 0;
    if (this.ende >= 0) return this.ausgehen(dt, t);
    this.alter += dt;
    // Gas gibt man oft schon beim Einsteigen: dann springt er sofort an
    if (this.alter < this.zuendung && (Math.abs(l!.gas) > 0.1 || Math.abs(l!.tempo) > 1.5) && this.alter > 0.3) this.zuendung = this.alter;
    const an = this.alter >= this.zuendung, seit = this.alter - this.zuendung;
    A.schritt(l!.tempo, an ? l!.gas : 0, an ? l!.boost : 0, dt);
    // Anspringen: dreht kurz hoch und fällt in den Leerlauf
    const hoch = this.zuendung > 0 && an ? 0.95 * Math.min(1, seit / 0.09) * Math.exp(-Math.max(0, seit - 0.09) / 0.23) : 0;
    const dreh = !an ? b.leer * 0.4 : Math.max(A.klingend, Math.min(b.rot * 0.6, b.leer * (Math.min(1, 0.45 + seit * 9) + hoch)));
    const n = klemm(dreh / b.rot, 0, 1.05), last = Math.max(A.last, hoch * 0.55), v = A.tempo, boost = klemm(l!.boost * 1.5) * (A.boostZeit > 0 ? 1 : 0);

    // Übergänge
    if (A.boostAn) { // ganz kurze Atempause vor dem Schlag, dann alles auf einmal
      this.einmal(g.kick, 0.6, 1, 0.025, this.w.direkt); this.kickRest = 0.5; this.knallKraft = 0;
    }
    if (A.boostAus) { this.einmal(g.blas, 0.34, 0.92); this.knallKraft = Math.max(this.knallKraft, 1.2); }
    if (A.hoch) {
      this.einmal(g.klack, 0.13 + 0.08 * n, 0.95 + 0.1 * z());
      if (b.knall * n > 0.3 && last > 0.4 && z() < 0.35 + 0.5 * b.knall) this.knalle(0.3 * b.knall * n * (boost > 0.3 ? 1.35 : 1));
      if (b.turbo > 0.25 && A.lader > 0.5) this.einmal(g.blasKurz, 0.1 * b.turbo * A.lader, 1.15);
    }
    if (A.runter && last < 0.3) { this.einmal(g.klack, 0.11, 0.9); this.knallKraft = Math.max(this.knallKraft, 0.5); }
    if (A.gasWeg) { this.knallKraft = Math.max(this.knallKraft, klemm((n - 0.42) * 2)); if (b.turbo > 0.25 && A.lader > 0.42 && !A.boostAus) this.einmal(A.lader > 0.7 ? g.blas : g.blasKurz, 0.2 * b.turbo * A.lader, 1.08); }
    // Schubknallen: unregelmäßig, wird seltener und leiser, hört unter mittlerer Drehzahl auf
    if (this.knallKraft > 0.05 && last < 0.25 && b.knall > 0) {
      this.knallZeit -= dt;
      if (this.knallZeit <= 0 && n > 0.3) { this.knalle(0.42 * b.knall * Math.min(1, this.knallKraft) * (0.4 + 0.6 * n)); this.knallZeit = 0.035 + z() * z() * 0.3; }
      this.knallKraft *= Math.exp(-dt / 0.75);
    } else if (last > 0.4 && !A.hoch) this.knallKraft = 0;
    this.kickRest = Math.max(0, this.kickRest - dt);
    const kick = this.kickRest / 0.5;

    // Motor: im Schub gedeckt und leise, unter Last offen, mit Boost hell, voll und mit Druck
    const tau = 0.014;
    this.last.setzen(dreh, Math.pow(last, 0.75), t, tau); this.schub.setzen(dreh, Math.pow(1 - klemm(last), 0.75), t, tau);
    const laut = an ? b.laut * (0.085 + 0.215 * n + last * (0.13 + 0.3 * n) + 0.1 * boost + 0.07 * kick + 0.12 * hoch) : 0;
    this.laut.auf(laut, t, an && seit < 0.2 ? 0.03 : 0.022);
    this.druck.auf(1 + 0.7 * last * n + 1.5 * boost, t, 0.04);
    this.koerper.auf(1.5 + 2.5 * last * (1 - 0.5 * n) + 3.5 * boost + 2 * kick, t, 0.05);
    this.schrei.auf(-2 + 6 * last * n + 5 * boost, t, 0.06);
    this.offen.auf(1000 + 1700 * n + last * (1400 + 5200 * n) + 6000 * boost, t, 0.03);
    // Lader
    const s = A.lader * b.turbo, hz = 2300 + 5200 * A.lader + 900 * n + 60 * Math.sin(this.alter * 31);
    this.pfeifHz.auf(hz, t, 0.04); this.pfeifRauschHz.auf(hz, t, 0.04);
    this.pfeif.auf(0.011 * s * s * (1 + 0.8 * boost), t, 0.05); this.pfeifRausch.auf(0.1 * s * s * (1 + boost), t, 0.05);
    this.rueckHz.auf(120 + 210 * v, t, 0.04); this.rueck.auf(l!.tempo < -0.3 ? 0.045 * klemm(v / 3) : 0, t, 0.06);
    // Fahrbahn und Wind
    this.rollen.auf(0.17 * Math.pow(klemm(v / 34), 1.15), t, 0.08); this.rollenHz.auf(260 + 62 * v, t, 0.1);
    const luft = klemm((v - 11) / 23); this.wind.auf(0.3 * Math.pow(luft, 1.35) * (1 + 0.16 * Math.sin(this.alter * 2.3) * Math.sin(this.alter * 0.9)), t, 0.1); this.windHz.auf(420 + 3400 * luft, t, 0.12);
    this.strahl.auf(0.26 * boost * (0.75 + 0.6 * kick), t, 0.05);
    // Reifen: Rutschen aus dem Spiel, dazu Vollbremsung und durchdrehende Räder beim Boost
    let ru = l!.rutsch * klemm((v - 2) / 4); if (A.schub < -14 && v > 5) ru = Math.max(ru, 0.45); if (kick > 0.4 && v < 17) ru = Math.max(ru, 0.4 * kick);
    this.rutsch += (ru - this.rutsch) * (1 - Math.exp(-dt / (ru > this.rutsch ? 0.05 : 0.09)));
    this.quietsch.auf(this.rutsch < 0.08 ? 0 : 0.75 * Math.pow(klemm((this.rutsch - 0.08) / 0.92), 1.1), t, 0.03);
    this.quietschHz.auf(0.86 + 0.2 * this.rutsch + 0.004 * v + 0.03 * Math.sin(this.alter * 9.7), t, 0.05);
    return true;
  }

  private ausgehen(dt: number, t: number) {
    const b = this.b, A = this.antrieb;
    if (this.ende === 0) for (const r of [this.pfeif, this.pfeifRausch, this.rueck, this.rollen, this.wind, this.strahl, this.quietsch]) r.auf(0, t, 0.06);
    const e0 = this.ende; this.ende += dt;
    // Zündung aus: Drehzahl fällt, letzte Rucker, Stille
    A.drehzahl *= Math.exp(-dt / 0.24); const n = Math.max(A.drehzahl, b.leer * 0.28);
    this.last.setzen(n, 0, t, 0.03); this.schub.setzen(n, 1, t, 0.03);
    this.offen.auf(700, t, 0.08); this.druck.auf(1, t, 0.05); this.laut.auf(b.laut * 0.17 * klemm((A.drehzahl / b.leer - 0.3) / 0.6), t, 0.03);
    if (this.zuendung <= this.alter && e0 < 0.27 && this.ende >= 0.27) this.einmal((gemeinsam as Gemeinsam).ruck, 0.2);
    if (this.ende < 0.85) return true;
    this.weg(0.02); return false;
  }
  /** Knoten abräumen; vorher in `sek` ausblenden, damit nichts knackt */
  weg(sek: number) {
    const t = this.w.c.currentTime; this.gesamt.auf(0, t, sek / 4);
    this.last.aus(t + sek); this.schub.aus(t + sek); for (const q of this.dauer) q.stop(t + sek);
    this.dauer[0].onended = () => this.aus.disconnect();
  }
}

/** Wagen eines anderen: wenige Knoten (drei Stufen unter Last), dafür Entfernung, Richtung und Doppler */
class FremderWagen {
  private antrieb: Antrieb; private last: Laeufer; private offen: Regler; private laut: Regler; private pan: Regler; private aus: StereoPannerNode; private g: GainNode; private lp: BiquadFilterNode;
  private abstand = -1; private radial = 0; private b: Bauart; gesehen = true;
  constructor(private w: Tonwerk, readonly id: number, readonly form: number) {
    const c = w.c, s = saetze[form]; this.b = BAUARTEN[form]; this.antrieb = new Antrieb(form);
    this.aus = c.createStereoPanner(); this.aus.connect(w.summe); this.pan = new Regler(this.aus.pan, 0);
    this.g = c.createGain(); this.g.connect(this.aus); this.laut = new Regler(this.g.gain, 0);
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.4; this.lp.connect(this.g); this.offen = new Regler(this.lp.frequency, 800);
    this.last = new Laeufer(c, [s.schub[0], s.last[2], s.last[4]], this.lp, this.b.leer, c.currentTime);
  }
  bild(l: FremderMotor, dt: number) {
    const c = this.w.c, t = c.currentTime, A = this.antrieb, b = this.b, g = gemeinsam as Gemeinsam;
    A.schritt(l.tempo, 0, l.boost, dt);
    // Doppler: Tonhöhe folgt der Annäherung. Sprünge (Netz, neu gesetzt) würden jaulen und zählen nicht.
    const roh = this.abstand < 0 || dt <= 0 ? 0 : (l.abstand - this.abstand) / dt; this.abstand = l.abstand;
    if (Math.abs(roh) < 75) this.radial += (roh - this.radial) * (1 - Math.exp(-dt / 0.12));
    const doppler = 343 / (343 + klemm(this.radial, -70, 70)), nah = nachAbstand(l.abstand, 95), n = A.drehzahl / b.rot, boost = A.boostZeit > 0 ? 1 : 0;
    this.last.setzen(A.klingend * doppler, 1, t, 0.03);
    this.laut.auf(nah * b.laut * (0.12 + 0.2 * n + A.last * (0.1 + 0.26 * n) + 0.12 * boost), t, 0.05);
    this.offen.auf((700 + 1300 * n + A.last * (700 + 3200 * n) + 3000 * boost) * (0.25 + 0.75 * Math.exp(-l.abstand / 45)), t, 0.06); // Luft und Häuser schlucken zuerst die Höhen
    this.pan.auf(klemm(l.pan, -1, 1), t, 0.06);
    if (nah > 0.05) { if (A.boostAn) this.einmal(g.kick, 0.5); if (A.boostAus) this.einmal(g.blas, 0.35); if (A.hoch && b.knall > 0.4 && n > 0.6) this.einmal(g.knall[l.id & 3], 0.3 * b.knall); }
  }
  private einmal(p: AudioBuffer, laut: number) { const c = this.w.c, q = c.createBufferSource(), g = c.createGain(); q.buffer = p; g.gain.value = laut; q.connect(g).connect(this.lp); q.start(); q.onended = () => g.disconnect(); }
  weg() { const t = this.w.c.currentTime; this.laut.auf(0, t, 0.06); this.last.aus(t + 0.4); const e = this.aus; setTimeout(() => e.disconnect(), 600); }
}

/** Häuserfronten: ein paar frühe Rückwürfe und kurzes Ausklingen, links und rechts verschieden – nimmt dem Klang das „Direkt-aus-der-Dose“ */
function strasse(c: BaseAudioContext) {
  const r = c.sampleRate, n = Math.round(0.3 * r), p = c.createBuffer(2, n, r);
  for (let k = 0; k < 2; k++) {
    const z = wuerfel(300 + k), d = p.getChannelData(k); let l = 0;
    for (let i = 0; i < n; i++) { const s = i / r; l += 0.3 * ((z() * 2 - 1) - l); d[i] = s < 0.011 ? 0 : l * 0.5 * Math.exp(-s / 0.06) * weich((s - 0.011) / 0.02); }
    for (const ms of k ? [13, 24, 37, 58] : [11, 19, 43, 66]) { const j = Math.round(ms * r / 1000), a = 0.9 * Math.exp(-ms / 40); d[j] += a * 0.6; d[j + 1] += a * 0.4; d[j + 2] += a * 0.2; }
  }
  return p;
}

/** Alles, was an einem Tonkontext hängt. Eigener Wagen und fremde laufen durch denselben Begrenzer. */
export class Tonwerk {
  /** summe: durch den Begrenzer; direkt: daran vorbei (der Boost-Schlag darf nicht plattgedrückt werden) */
  readonly summe: GainNode; readonly direkt: GainNode; private kompressor: DynamicsCompressorNode; private ducken: Regler; private duckKnoten: GainNode; private wache: GainNode; private minus: GainNode; private ohr: AnalyserNode;
  private eigen: EigenerWagen | null = null; private alte: EigenerWagen[] = []; private fremd: FremderWagen[] = []; private an = false; private probe = new Float32Array(1024); private duck = 1;
  constructor(readonly c: BaseAudioContext, private ziel: GainNode) {
    this.summe = c.createGain();
    const k = this.kompressor = c.createDynamicsCompressor(); k.threshold.value = -20; k.knee.value = 12; k.ratio.value = 4; k.attack.value = 0.006; k.release.value = 0.14;
    const hall = c.createConvolver(); hall.normalize = false; hall.buffer = strasse(c); const hg = c.createGain(); hg.gain.value = 0.2;
    this.summe.connect(k); this.summe.connect(hall).connect(hg).connect(k);
    this.duckKnoten = c.createGain(); this.ducken = new Regler(this.duckKnoten.gain, 1); this.wache = c.createGain(); this.wache.gain.value = 0;
    // Der Begrenzer hebt von sich aus um gut 8 dB an; danach auf Spielpegel: Vollgas etwas leiser als ein Schuss, Leerlauf deutlich darunter
    const pegel = c.createGain(); pegel.gain.value = 0.52; k.connect(pegel).connect(this.duckKnoten).connect(this.wache); this.direkt = c.createGain(); this.direkt.connect(this.duckKnoten);
    // Hört, was außer den Motoren gerade klingt (Gesamtsumme minus eigener Beitrag), damit Schüsse durchkommen
    this.minus = c.createGain(); this.ohr = c.createAnalyser(); this.ohr.fftSize = 1024; this.minus.connect(this.ohr);
  }
  private wach(t: number) {
    if (!this.an) { this.an = true; this.wache.connect(this.ziel); this.wache.connect(this.minus); this.ziel.connect(this.ohr); }
    // Totmannschaltung: Kommt 0,6 s lang kein Bild (Reiter im Hintergrund, Spiel hängt), blendet der Ton von selbst aus
    const w = this.wache.gain; w.cancelScheduledValues(t); w.setTargetAtTime(1, t, 0.02); w.setTargetAtTime(0, t + 0.6, 0.12);
    const hg = -this.ziel.gain.value; if (this.minus.gain.value !== hg) this.minus.gain.value = hg;
    this.ohr.getFloatTimeDomainData(this.probe); let p = 0; for (let i = 0; i < 1024; i++) { const v = this.probe[i]; if (v > p) p = v; else if (-v > p) p = -v; }
    const d = 1 - 0.5 * klemm((p / Math.max(0.05, -hg) - 0.12) / 0.4);
    this.duck = d < this.duck ? d : this.duck + (d - this.duck) * 0.08; this.ducken.auf(this.duck, t, 0.012);
  }
  private schlafen() { if (!this.an) return; this.an = false; this.wache.disconnect(); this.ziel.disconnect(this.ohr); }

  eigener(l: MotorLage | null, dt: number, ohneAnlasser = false) {
    const t = this.c.currentTime, form = l ? bauart(l.form) : -1;
    if (this.eigen && l && this.eigen.form !== form) { this.alte.push(this.eigen); this.eigen = null; }    // umgestiegen: der alte geht aus
    if (l && !this.eigen) {
      if (gemeinsamFertig && saetze[form].fertig) this.eigen = new EigenerWagen(this, form, ohneAnlasser || Math.abs(l.tempo) > 2.5);
      else { dringend = form; motorenVorbereiten(3); }
    }
    if (this.eigen || this.alte.length || this.fremd.length) this.wach(t); else this.schlafen();
    for (let i = this.alte.length - 1; i >= 0; i--) if (!this.alte[i].bild(null, dt)) this.alte.splice(i, 1);
    if (this.eigen && !l) { this.alte.push(this.eigen); this.eigen = null; }
    this.eigen?.bild(l, dt);
  }
  fremde(liste: readonly FremderMotor[], dt: number) {
    for (const f of this.fremd) f.gesehen = false;
    if (gemeinsamFertig) for (let k = 0; k < 4; k++) {                 // die vier nächsten; wer schon klingt, bleibt bei Gleichstand dran
      let best: FremderMotor | null = null, w = 90;
      for (const l of liste) { const da = this.fremd.find((f) => f.id === l.id); if (da?.gesehen || !saetze[bauart(l.form)].fertig) continue; const a = l.abstand - (da ? 6 : 0); if (a < w) { w = a; best = l; } }
      if (!best) break;
      let f = this.fremd.find((q) => q.id === best!.id); if (f && f.form !== bauart(best.form)) { f.weg(); this.fremd.splice(this.fremd.indexOf(f), 1); f = undefined; }
      if (!f) { f = new FremderWagen(this, best.id, bauart(best.form)); this.fremd.push(f); }
      f.gesehen = true; f.bild(best, dt);
    }
    for (let i = this.fremd.length - 1; i >= 0; i--) if (!this.fremd[i].gesehen) { this.fremd[i].weg(); this.fremd.splice(i, 1); }
  }
  /** Ton aus: sofort alles weg */
  still() { this.eigen?.weg(0.03); for (const a of this.alte) a.weg(0.03); for (const f of this.fremd) f.weg(); this.eigen = null; this.alte.length = 0; this.fremd.length = 0; this.schlafen(); }
  /** für Proben */
  get stand() { return { an: this.an, eigen: this.eigen?.antrieb ?? null, alte: this.alte.length, fremde: this.fremd.length, duck: this.duck }; }
}

// ───────────────────────────────────────── 6 Schnittstelle zum Spiel ─────────────────────────────────────────

let werk: Tonwerk | null = null, stummImAuto = false;
function holen() {
  const w = tonwerk(); if (!w || w.ctx.state !== 'running') return null;
  if (!werk || werk.c !== w.ctx) werk = new Tonwerk(w.ctx, w.haupt);
  return w.haupt.gain.value > 1e-4 ? werk : (werk.still(), null);        // Lautstärke auf 0 gestellt: nichts rechnen lassen
}

/** eigener Wagen, jedes Bild; null = nicht im Auto */
export function motorKlang(l: MotorLage | null, dt: number) {
  const w = holen(); if (!w) { stummImAuto = !!l; return; }
  w.eigener(l, dt, stummImAuto); if (!l || w.stand.eigen) stummImAuto = false;   // Ton während der Fahrt eingeschaltet: Motor läuft schon
}
/** Wagen der anderen in Hörweite, jedes Bild (nach motorKlang aufrufen) */
export function fremdeMotoren(l: FremderMotor[], dt: number) { holen()?.fremde(l, dt); }
