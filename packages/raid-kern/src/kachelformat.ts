// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/kachelformat.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Binärformat für gebackene Stadtteile: kleiner JSON-Kopf, danach Zahlenfelder. Vom Backwerkzeug (Node) geschrieben, von Client und
// Server gelesen. Zwei Fassungen, auspacken liest beide und liefert dieselbe Struktur:
//   GRK1  Felder unverändert – für welt/grundrisse.grk (Kollision und Häuser auf dem Server, muss bitgleich bleiben) und alte Kacheln
//   GRK2  Stadtkacheln (kacheln/*.grk), nach gzip knapp ein Drittel so groß; Aufbau siehe packenKachel

export type Feldtyp = 'f32' | 'u8' | 'u16' | 'u32' | 'i16';
type Feld = Float32Array | Uint8Array | Uint16Array | Uint32Array | Int16Array;
const BAUER: Record<Feldtyp, { new (b: ArrayBuffer, o: number, n: number): Feld; BYTES_PER_ELEMENT: number }> = {
  f32: Float32Array, u8: Uint8Array, u16: Uint16Array, u32: Uint32Array, i16: Int16Array,
};
const MAGIE = 0x314b5247; // "GRK1"
const MAGIE2 = 0x324b5247; // "GRK2"

/** gzip-gepackt? (Broweg liefert ohne Kompression aus, deshalb liegen die .grk dort vorgepackt) */
export const istGzip = (b: ArrayBuffer) => b.byteLength > 2 && new Uint8Array(b, 0, 2)[0] === 0x1f && new Uint8Array(b, 0, 2)[1] === 0x8b;
/** .grk aus einer Antwort lesen, vorgepackte Dateien im Browser entpacken (DecompressionStream) */
export const grkPuffer = async (r: Response) => grkEntpacken(await r.arrayBuffer());
export async function grkEntpacken(b: ArrayBuffer): Promise<ArrayBuffer> {
  if (!istGzip(b)) return b;
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export interface Paket {
  meta: Record<string, unknown>;
  felder: Record<string, Feld>;
}

function typVon(f: Feld): Feldtyp {
  if (f instanceof Float32Array) return 'f32';
  if (f instanceof Uint8Array) return 'u8';
  if (f instanceof Uint16Array) return 'u16';
  if (f instanceof Uint32Array) return 'u32';
  return 'i16';
}

/** GRK1 schreiben: jedes Feld Byte für Byte wie im Speicher */
export function packen(p: Paket): Uint8Array {
  const kopfFelder: Record<string, { typ: Feldtyp; anzahl: number; offset: number }> = {};
  let offset = 0;
  for (const [name, f] of Object.entries(p.felder)) {
    kopfFelder[name] = { typ: typVon(f), anzahl: f.length, offset };
    offset += Math.ceil(f.byteLength / 4) * 4;
  }
  const kopf = new TextEncoder().encode(JSON.stringify({ meta: p.meta, felder: kopfFelder }));
  const kopfLaenge = Math.ceil(kopf.length / 4) * 4;
  const aus = new Uint8Array(8 + kopfLaenge + offset);
  const dv = new DataView(aus.buffer);
  dv.setUint32(0, MAGIE, true);
  dv.setUint32(4, kopfLaenge, true);
  aus.set(kopf, 8);
  aus.fill(0x20, 8 + kopf.length, 8 + kopfLaenge);
  const basis = 8 + kopfLaenge;
  for (const [name, f] of Object.entries(p.felder)) {
    aus.set(new Uint8Array(f.buffer, f.byteOffset, f.byteLength), basis + kopfFelder[name].offset);
  }
  return aus;
}

// ---------- GRK2 ----------
// Eine Wand besteht aus vielen Vierecken mit eigenen Punkten; fast jeder Wert stand schon ein paar Punkte vorher da. Deshalb je Punkt ein
// Verweis-Byte (0 = neuer Wert, n = derselbe wie n Punkte vorher) und daneben nur die neuen Werte. Mehrbyte-Werte liegen in Ebenen (erst
// alle niedrigen Bytes, dann die höheren), das packt gzip besser.
//   lage     *pos   je Achse Verweise; neue Werte in ganzen Millimetern als Unterschied zum vorigen Punkt
//   richtung *nor   Verweis je Punkt (alle drei Achsen); neue Werte 16 Bit. Nicht 8 Bit: hausdetail/raster.ts rechnet den Wandanfang aus
//                   Normale mal Wandlänge zurück, mit 8 Bit lägen Fenster an langen Wänden bis 12 cm daneben
//   wert     *fass  je Achse Verweise; neue Werte unverändert als f32 (verlustfrei: darin stecken Schlüsselzahlen für den Schattierer)
//   sprung   u32    Unterschied zum vorigen Index
//   roh      Rest   unverändert (Stil, Art)
type Packart = 'lage' | 'richtung' | 'wert' | 'sprung' | 'roh';
interface Feldkopf { typ: Feldtyp; art: Packart; anzahl: number; offset: number; bytes: number; neu?: number[]; ebenen?: number }

/** Schritte je Meter. Fest und mit gemeinsamem Nullpunkt für alle Kacheln: gleiche Lage bleibt gleiche Lage, auch über Kachelgrenzen.
 *  Dezimal, weil backen.ts auf Zentimeter rundet – solche Lagen kommen bitgenau zurück, alle anderen auf 0,5 mm je Achse. */
const LAGE_JE_METER = 1000;
const RICHTUNG = 32767;
/** so weit zurück reichen die Verweise (Punkte) */
const WEIT = 16, WEIT_RICHTUNG = 64;

const falten = (d: number) => ((d << 1) ^ (d >> 31)) >>> 0; // kleine negative Zahlen → kleine Zahlen
const entfalten = (z: number) => (z >>> 1) ^ -(z & 1);

/** Verweise finden: gleich(i, j) vergleicht zwei Punkte; neu bekommt die Punkte ohne Vorgänger */
function verweise(n: number, weit: number, gleich: (i: number, j: number) => boolean, neu: (i: number) => void): Uint8Array {
  const aus = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const bis = Math.min(weit, i);
    let j = 1; while (j <= bis && !gleich(i, i - j)) j++;
    if (j <= bis) aus[i] = j; else neu(i);
  }
  return aus;
}
/** Zahlen byteweise in Ebenen zerlegen, so viele wie die größte braucht */
function inEbenen(z: ArrayLike<number>): { daten: Uint8Array; ebenen: number } {
  const n = z.length; let alle = 0; for (let i = 0; i < n; i++) alle |= z[i];
  let ebenen = 1; while (ebenen < 4 && alle >>> (8 * ebenen)) ebenen++;
  const daten = new Uint8Array(n * ebenen);
  for (let e = 0; e < ebenen; e++) for (let i = 0; i < n; i++) daten[e * n + i] = z[i] >>> (8 * e);
  return { daten, ebenen };
}
function verketten(teile: Uint8Array[]): Uint8Array {
  const aus = new Uint8Array(teile.reduce((s, t) => s + t.length, 0)); let o = 0;
  for (const t of teile) { aus.set(t, o); o += t.length; }
  return aus;
}
const bytesVon = (f: Feld) => new Uint8Array(f.buffer, f.byteOffset, f.byteLength);

function feldPacken(name: string, f: Feld): { art: Packart; daten: Uint8Array; neu?: number[]; ebenen?: number } {
  const n = f.length / 3;
  if (f instanceof Uint32Array) {
    const d = new Uint32Array(f.length); for (let i = 0; i < d.length; i++) d[i] = falten((f[i] - (i ? f[i - 1] : 0)) | 0);
    return { art: 'sprung', ...inEbenen(d) };
  }
  if (!(f instanceof Float32Array) || !Number.isInteger(n)) return { art: 'roh', daten: bytesVon(f) };
  if (name.endsWith('pos')) {
    const q = new Int32Array(f.length);
    for (let i = 0; i < q.length; i++) {
      if (!(Math.abs(f[i]) < 1e6)) throw new Error(`Lage außerhalb des Rasters: ${name}[${i}] = ${f[i]}`); // auch NaN
      q[i] = Math.round(f[i] * LAGE_JE_METER);
    }
    const teile: Uint8Array[] = [], neu: number[] = [], sprung: number[] = [];
    for (let a = 0; a < 3; a++) {
      const vorher = sprung.length;
      teile.push(verweise(n, WEIT, (i, j) => q[i * 3 + a] === q[j * 3 + a], (i) => sprung.push(falten(q[i * 3 + a] - (i ? q[i * 3 - 3 + a] : 0)))));
      neu.push(sprung.length - vorher);
    }
    const e = inEbenen(sprung);
    return { art: 'lage', daten: verketten([...teile, e.daten]), neu, ebenen: e.ebenen };
  }
  if (name.endsWith('nor') && f.every((v) => Math.abs(v) <= 1)) {
    const q = Int16Array.from(f, (v) => Math.round(v * RICHTUNG)), neu: number[] = [];
    const v = verweise(n, WEIT_RICHTUNG, (i, j) => q[i * 3] === q[j * 3] && q[i * 3 + 1] === q[j * 3 + 1] && q[i * 3 + 2] === q[j * 3 + 2], (i) => neu.push(i));
    const w = new Uint16Array(neu.length * 3); neu.forEach((i, k) => { for (let a = 0; a < 3; a++) w[a * neu.length + k] = q[i * 3 + a]; });
    const daten = new Uint8Array(w.length * 2); for (let i = 0; i < w.length; i++) { daten[i] = w[i]; daten[w.length + i] = w[i] >>> 8; }
    return { art: 'richtung', daten: verketten([v, daten]), neu: [neu.length] };
  }
  if (name.endsWith('fass')) {
    const b = new Uint32Array(f.slice().buffer), teile: Uint8Array[] = [], neu: number[] = [], werte: number[] = [];
    for (let a = 0; a < 3; a++) {
      const vorher = werte.length;
      teile.push(verweise(n, WEIT, (i, j) => b[i * 3 + a] === b[j * 3 + a], (i) => werte.push(b[i * 3 + a])));
      neu.push(werte.length - vorher);
    }
    return { art: 'wert', daten: verketten([...teile, bytesVon(new Uint32Array(werte))]), neu };
  }
  return { art: 'roh', daten: bytesVon(f) };
}

const mischen = (h: number, w: number) => { h = Math.imul(h ^ w, 0x01000193); return h ^ (h >>> 15); };
/** Prüfsumme über ganze Wörter (FNV-artig): ein gekipptes Bit im Zwischenspeicher soll auffallen und keine zackigen Häuser bauen.
 *  Jeder Schritt ist umkehrbar, ein einzelnes falsches Wort ändert die Summe also immer. Vier Spuren nebeneinander rechnen schneller. */
function pruefsumme(b: ArrayBufferLike, ab: number): number {
  const w = new Uint32Array(b, ab), n = w.length, vier = n - (n % 4);
  let h = 0x811c9dc5, h1 = 1, h2 = 2, h3 = 3, i = 0;
  for (; i < vier; i += 4) { h = mischen(h, w[i]); h1 = mischen(h1, w[i + 1]); h2 = mischen(h2, w[i + 2]); h3 = mischen(h3, w[i + 3]); }
  for (; i < n; i++) h = mischen(h, w[i]);
  return mischen(mischen(mischen(h, h1), h2), h3) >>> 0;
}

/** Stadtkachel als GRK2 schreiben. Kopf: Magie, Prüfsumme (über alles ab Byte 8), Gesamtlänge, Länge des JSON-Kopfs; dann JSON-Kopf und Felder */
export function packenKachel(p: Paket): Uint8Array {
  const kopfFelder: Record<string, Feldkopf> = {}, teile: Uint8Array[] = [];
  let offset = 0;
  for (const [name, f] of Object.entries(p.felder)) {
    const { daten, ...rest } = feldPacken(name, f);
    kopfFelder[name] = { typ: typVon(f), anzahl: f.length, offset, bytes: daten.length, ...rest };
    teile.push(daten); offset += Math.ceil(daten.length / 4) * 4;
  }
  const kopf = new TextEncoder().encode(JSON.stringify({ meta: p.meta, felder: kopfFelder }));
  const kopfLaenge = Math.ceil(kopf.length / 4) * 4, basis = 16 + kopfLaenge;
  const aus = new Uint8Array(basis + offset), dv = new DataView(aus.buffer);
  dv.setUint32(0, MAGIE2, true); dv.setUint32(8, aus.length, true); dv.setUint32(12, kopfLaenge, true);
  aus.set(kopf, 16); aus.fill(0x20, 16 + kopf.length, basis);
  Object.values(kopfFelder).forEach((k, i) => aus.set(teile[i], basis + k.offset));
  dv.setUint32(4, pruefsumme(aus.buffer, 8), true);
  return aus;
}

function feldAuspacken(name: string, k: Feldkopf, d: Uint8Array): Feld {
  const kaputt = () => new Error(`GRK2-Feld ${name} beschädigt`), Bauer = BAUER[k.typ], n = k.anzahl / 3;
  if (!Bauer || !Number.isInteger(k.anzahl) || k.anzahl < 0) throw kaputt();
  if (k.art === 'roh') {
    if (d.length !== k.anzahl * Bauer.BYTES_PER_ELEMENT) throw kaputt();
    return new Bauer(d.slice().buffer, 0, k.anzahl); // Kopie: sonst hielte das kleine Feld die ganze Datei im Speicher
  }
  if (k.art === 'sprung') {
    const e = k.ebenen!, m = k.anzahl, aus = new Uint32Array(m);
    if (!(e >= 1 && e <= 4) || d.length !== m * e) throw kaputt();
    let v = 0;
    for (let i = 0; i < m; i++) {
      let z = d[i]; for (let b = 1; b < e; b++) z |= d[b * m + i] << (8 * b);
      v = (v + entfalten(z)) >>> 0; aus[i] = v;
    }
    return aus;
  }
  const neu = k.neu ?? [], summe = neu.reduce((s, x) => s + x, 0), aus = new Float32Array(k.anzahl);
  if (!Number.isInteger(n) || neu.some((x) => !Number.isInteger(x) || x < 0)) throw kaputt();
  if (k.art === 'richtung') {
    const m = summe * 3; if (d.length !== n + m * 2) throw kaputt();
    let q = 0;
    for (let i = 0; i < n; i++) {
      const j = d[i], o = i * 3;
      if (j) { if (j > i) throw kaputt(); const g = o - j * 3; aus[o] = aus[g]; aus[o + 1] = aus[g + 1]; aus[o + 2] = aus[g + 2]; continue; }
      if (q >= summe) throw kaputt();
      for (let a = 0; a < 3; a++) { const p = n + a * summe + q; aus[o + a] = ((d[p] | (d[p + m] << 8)) << 16 >> 16) / RICHTUNG; }
      q++;
    }
    if (q !== summe) throw kaputt();
    return aus;
  }
  if (neu.length !== 3) throw kaputt();
  if (k.art === 'lage') {
    const e = k.ebenen!; if (!(e >= 1 && e <= 4) || d.length !== n * 3 + summe * e) throw kaputt();
    const mm = new Int32Array(n), s = new Int32Array(summe), ab0 = n * 3; let p = 0;
    for (let b = 0; b < e; b++) for (let i = 0, q = ab0 + b * summe; i < summe; i++) s[i] |= d[q + i] << (8 * b);
    for (let a = 0; a < 3; a++) {
      const ab = a * n, ende = p + neu[a]; let v = 0;
      for (let i = 0, o = a; i < n; i++, o += 3) {
        const j = d[ab + i];
        if (j) { if (j > i) throw kaputt(); v = mm[i - j]; aus[o] = aus[o - j * 3]; }
        else { if (p >= ende) throw kaputt(); v = (v + entfalten(s[p++])) | 0; aus[o] = v / LAGE_JE_METER; }
        mm[i] = v;
      }
      if (p !== ende) throw kaputt();
    }
    return aus;
  }
  if (k.art === 'wert') {
    if (d.length !== n * 3 + summe * 4) throw kaputt();
    const werte = new Uint32Array(d.slice(n * 3).buffer), b = new Uint32Array(aus.buffer); let p = 0; // als Bits, damit auch -0 und NaN bleiben
    for (let a = 0; a < 3; a++) {
      const ab = a * n, ende = p + neu[a];
      for (let i = 0, o = a; i < n; i++, o += 3) {
        const j = d[ab + i];
        if (j) { if (j > i) throw kaputt(); b[o] = b[o - j * 3]; }
        else { if (p >= ende) throw kaputt(); b[o] = werte[p++]; }
      }
      if (p !== ende) throw kaputt();
    }
    return aus;
  }
  throw kaputt();
}

function auspacken2(puffer: ArrayBuffer): Paket {
  const dv = new DataView(puffer);
  if (puffer.byteLength < 16 || puffer.byteLength % 4 || dv.getUint32(8, true) !== puffer.byteLength) throw new Error('GRK2-Paket unvollständig');
  if (dv.getUint32(4, true) !== pruefsumme(puffer, 8)) throw new Error('GRK2-Paket beschädigt (Prüfsumme)');
  const kopfLaenge = dv.getUint32(12, true), basis = 16 + kopfLaenge;
  const kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(puffer, 16, kopfLaenge))), felder: Record<string, Feld> = {};
  for (const [name, k] of Object.entries(kopf.felder as Record<string, Feldkopf>)) felder[name] = feldAuspacken(name, k, new Uint8Array(puffer, basis + k.offset, k.bytes));
  return { meta: kopf.meta, felder };
}

/** Paket lesen, GRK1 oder GRK2 */
export function auspacken(puffer: ArrayBuffer): Paket {
  const dv = new DataView(puffer), magie = puffer.byteLength >= 8 ? dv.getUint32(0, true) : 0;
  if (magie === MAGIE2) return auspacken2(puffer);
  if (magie !== MAGIE) throw new Error('kein GRK-Paket');
  const kopfLaenge = dv.getUint32(4, true);
  const kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(puffer, 8, kopfLaenge)));
  const basis = 8 + kopfLaenge;
  const felder: Record<string, Feld> = {};
  for (const [name, f] of Object.entries(kopf.felder as Record<string, { typ: Feldtyp; anzahl: number; offset: number }>)) {
    felder[name] = new BAUER[f.typ](puffer, basis + f.offset, f.anzahl);
  }
  return { meta: kopf.meta, felder };
}
