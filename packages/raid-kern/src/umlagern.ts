// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/umlagern.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Umlagern im Versteck (Tom, 22.12.: „kein richtiges Inventartransferieren möglich“): einzelne Sachen zwischen Mann und Lager bewegen.
// Vorher nahm das Lager nur Beute, und nur alles auf einmal. Jetzt hat es zwei Teile: `lager` für Beute (zählt Punkte, Bauteile für den
// Ausbau) und `fach` für Ausrüstung – Waffen, Heilung, Westen, Würfe, Munition, Bretter. Reine Rechnung ohne Raum, der Server ruft sie auf.
import { DINGE, fernHand, herausnehmen, type Art, type Inventar, MAX_BRETTER, PLAETZE, STAPEL_MAX, waehlen, zahlVon } from './kampf.js';

/** ein Feld im Ausrüstungsfach; stapelbare Sorten liegen immer auf einem Feld zusammen */
export interface FachStueck { art: Art; n: number; stufe: number; magazin: number }
export interface Speicher { lager: Art[]; fach: FachStueck[] }
export interface Ergebnis { ok: boolean; text: string }
export const LAGER_MAX = 30, FACH_MAX = 16;

const nein = (text: string): Ergebnis => ({ ok: false, text });
const einzeln = (art: Art) => DINGE[art].typ === 'nah' || DINGE[art].typ === 'fern';
const mitZahl = (n: number, art: Art) => (n > 1 ? `${n}× ${DINGE[art].name}` : DINGE[art].name);
/** ist für das Stück noch Platz im Fach (eigenes Feld oder vorhandener Stapel)? */
const passtInsFach = (s: Speicher, art: Art) => (!einzeln(art) && s.fach.some((f) => f.art === art)) || s.fach.length < FACH_MAX;
function insFach(s: Speicher, q: FachStueck) {
  const da = einzeln(q.art) ? undefined : s.fach.find((f) => f.art === q.art);
  if (da) da.n += q.n; else s.fach.push(q);
}

/** vom Mann ins Lager; platz = Platz der Leiste (1–5), ohne = Rucksack, Munition, Bretter, Nahkampfwaffe */
export function einlegen(i: Inventar, s: Speicher, art: Art, n: number, platz?: number): Ergebnis {
  if (!DINGE[art] || !Number.isInteger(n) || n < 1) return nein('');
  if (art === 'koffer') return nein('Der Koffer muss mit raus'); // wie beim Einlagern mit X
  if (DINGE[art].typ === 'wert') {
    let k = 0;
    while (k < n && s.lager.length < LAGER_MAX && herausnehmen(i, art, 1)) { s.lager.push(art); k++; }
    return k ? { ok: true, text: `${mitZahl(k, art)} eingelagert` } : nein(s.lager.length >= LAGER_MAX ? 'Lager voll' : '');
  }
  if (!passtInsFach(s, art)) return nein('Lager voll');
  const q = herausnehmen(i, art, n, platz);
  if (!q) return nein('');
  insFach(s, { art, n: q.n, stufe: q.stufe ?? 0, magazin: q.mag ?? 0 });
  return { ok: true, text: `${mitZahl(q.n, art)} eingelagert` };
}

/** aus dem Lager zum Mann; nr = Feld im Fach (−1 = Beute), platz = Zielplatz der Leiste – belegt heißt tauschen */
export function entnehmen(i: Inventar, s: Speicher, art: Art, n: number, nr = -1, platz?: number): Ergebnis {
  if (!DINGE[art] || !Number.isInteger(n) || n < 1) return nein('');
  if (DINGE[art].typ === 'wert') {
    let k = 0;
    for (; k < n && i.rucksack.length < i.platz; k++) { const j = s.lager.lastIndexOf(art); if (j < 0) break; s.lager.splice(j, 1); i.rucksack.push(art); if (art === 'marke') i.marken.push('?'); }
    if (k) i.version++;
    return k ? { ok: true, text: `${mitZahl(k, art)} geholt` } : nein(s.lager.includes(art) ? 'Rucksack voll' : '');
  }
  // Mitspieler greifen gleichzeitig zu: gilt die Nummer nicht mehr, das nächste Feld derselben Sorte nehmen
  const k = s.fach[nr]?.art === art ? nr : s.fach.findIndex((f) => f.art === art), f = s.fach[k];
  if (!f) return nein('');
  const weg = (m: number) => { f.n -= m; if (f.n <= 0) s.fach.splice(s.fach.indexOf(f), 1); i.version++; };
  const typ = DINGE[art].typ;
  if (typ === 'nah') {
    const alt: FachStueck | null = i.nah === 'faust' ? null : { art: i.nah, n: 1, stufe: i.nahStufe, magazin: 0 };
    i.nah = art; i.nahStufe = f.stufe; weg(1); if (alt) insFach(s, alt);
    return { ok: true, text: `${DINGE[art].name} genommen` };
  }
  if (typ === 'muni') { const m = Math.min(n, f.n); i.muni[art as 'muni_p'] += m; weg(m); return { ok: true, text: `${mitZahl(m, art)} geholt` }; }
  if (typ === 'bau') {
    const m = Math.min(n, f.n, MAX_BRETTER - i.bretter); if (m < 1) return nein('Bretter: Hände voll');
    i.bretter += m; weg(m); return { ok: true, text: `${mitZahl(m, art)} geholt` };
  }
  const max = STAPEL_MAX[art] ?? 1, ziel = Number.isInteger(platz) && platz! >= 1 && platz! <= PLAETZE ? platz! - 1 : -1;
  const hinein = (p: number, m: number) => { i.plaetze[p] = { art, n: m, stufe: f.stufe, magazin: f.magazin }; if (typ === 'fern' && !fernHand(i)) waehlen(i, p + 1); };
  if (ziel >= 0) {
    const q = i.plaetze[ziel];
    if (q && q.art === art && max > 1) { const m = Math.min(n, f.n, max - q.n); if (m < 1) return nein('Mehr passt nicht auf einen Platz'); q.n += m; weg(m); return { ok: true, text: `${mitZahl(m, art)} geholt` }; }
    const m = Math.min(n, f.n, max);
    if (q && m < f.n && !passtInsFach(s, q.art)) return nein('Lager voll'); // Tausch braucht ein freies Feld, wenn vom Stapel etwas liegen bleibt
    if (i.aktiv === ziel + 1) { i.laden = 0; i.heilen = 0; i.heilArt = null; }
    hinein(ziel, m); weg(m); if (q) insFach(s, { ...q });
    if (i.heilArt && !zahlVon(i, i.heilArt)) { i.heilen = 0; i.heilArt = null; } // das Stück, das gerade angewendet wird, liegt jetzt im Lager
    return { ok: true, text: q ? `${DINGE[q.art].name} gegen ${DINGE[art].name} getauscht` : `${mitZahl(m, art)} geholt` };
  }
  let rest = Math.min(n, f.n); const wollte = rest;
  if (max > 1) for (const p of i.plaetze) if (p?.art === art && p.n < max && rest > 0) { const m = Math.min(max - p.n, rest); p.n += m; rest -= m; }
  for (let p = 0; p < PLAETZE && rest > 0; p++) if (!i.plaetze[p]) { const m = Math.min(max, rest); hinein(p, m); rest -= m; }
  if (rest === wollte) return nein('Alle Plätze voll – zieh es auf den Platz, den du tauschen willst');
  weg(wollte - rest);
  return { ok: true, text: `${mitZahl(wollte - rest, art)} geholt` };
}
