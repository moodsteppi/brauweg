/**
 * Brosiedler-Oberfläche: Bauplätze suchen und sagen, was am Bauplatz fehlt.
 *
 * Reine Funktionen über dem Spielstand, aus dem Spielbildschirm gelöst,
 * damit man sie prüfen kann. Entschieden wird immer von `pruefeBauen` des
 * Kerns (CLAUDE.md: Der Client bildet keine Regel nach) — hier wird nur
 * gesucht, sortiert und vorab weggelassen, was der Kern sicher ablehnt.
 */

import { BAUSTOFFE, GEBAEUDE, pruefeBauen, reichweiteVon, type Baustoff, type GebaeudeId, type Kosten, type Spielstand } from '../kern';

/**
 * Der beste Bauplatz um ein Feld (Mitte der Grundfläche), an dem der Kern
 * den Bau erlauben würde — Kosten außen vor, die zeigt der Geist selbst.
 * „Beste“: nah, ohne Wald zu roden, und für Betriebe an einer Straße.
 * Beim Anspielen stand der Geist nach der Wahl eines Gebäudes fast immer
 * rot auf dem Kontor oder im Wald, und nach jeder gesetzten Hütte rot auf
 * ihr. Jetzt springt er dorthin, wo es geht.
 *
 * Mit `insel` zählen nur Plätze auf dieser Insel, gesucht wird dann über die
 * ganze Insel statt im Kreis `weite`: „Kontor bauen“ aus der Inseltafel
 * suchte vorher um die Kameramitte und landete bei einer Insel am Bildrand
 * auf der Nachbarinsel.
 *
 * Was ans Ufer muss, prüft der Kern nur an Plätzen, deren Rand Wasser
 * berührt: Ein Kontor ohne gültigen Platz kostete sonst rund 7 200
 * Bauprüfungen in einem einzigen Tipp.
 */
export function naechsterPlatz(
  stand: Spielstand,
  spieler: number,
  art: GebaeudeId,
  fx: number,
  fy: number,
  weite: number,
  insel = -1,
): [number, number] | null {
  const def = GEBAEUDE[art];
  const n = def.groesse;
  const off = Math.floor((n - 1) / 2);
  const k = stand.karte;
  const B = k.breite;
  // Betriebe und Dienste brauchen eine Straße: Ein Platz an einer Straße schlägt einen etwas näheren ohne.
  const brauchtWeg = def.gruppe !== 'wohnen' && art !== 'kontor';
  // Wald roden kostet den Holzfäller Bäume; ihn selbst und den Förster stört Wald nicht.
  const meidetWald = !def.lage.wald && !def.foerster;
  const wertung = (x0: number, y0: number): number => {
    let baeume = 0;
    let weg = false;
    for (let y = y0 - 1; y <= y0 + n; y++) {
      for (let x = x0 - 1; x <= x0 + n; x++) {
        if (x < 0 || y < 0 || x >= B || y >= k.hoehe) continue;
        const i = y * B + x;
        const innen = x >= x0 && x < x0 + n && y >= y0 && y < y0 + n;
        if (innen && k.baum[i]) baeume++;
        if (!innen && k.strasse[i]) weg = true;
      }
    }
    let wert = (meidetWald ? baeume * 3 : 0) + (brauchtWeg && !weg ? 12 : 0);
    if (def.lage.wald) {
      // Holzfäller mitten in den Wald: Am Waldrand mit den Mindestbäumen war er beim Anspielen nach
      // zehn Minuten kahl geschlagen. Je Baum im Umkreis ein Feld Weg „gutgeschrieben“.
      const r = reichweiteVon(art) ?? 5;
      const cx = x0 + n / 2;
      const cy = y0 + n / 2;
      let wald = 0;
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
        for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
          if (x < 0 || y < 0 || x >= B || y >= k.hoehe) continue;
          if (x >= x0 && x < x0 + n && y >= y0 && y < y0 + n) continue;
          if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r && k.baum[y * B + x]) wald++;
        }
      }
      wert -= wald * 4;
    }
    return wert;
  };
  /** Berührt der Rand der Grundfläche Wasser? (Wasser ist `insel` −1; außerhalb der Karte zählt nicht.) */
  const amWasser = (x0: number, y0: number): boolean => {
    for (let d = 0; d < n; d++) {
      for (const [x, y] of [
        [x0 + d, y0 - 1],
        [x0 - 1, y0 + d],
        [x0 + n, y0 + d],
        [x0 + d, y0 + n],
      ]) {
        if (x >= 0 && y >= 0 && x < B && y < k.hoehe && k.insel[y * B + x] < 0) return true;
      }
    }
    return false;
  };

  // Kandidaten: Mitte der Grundfläche als Abstand d² zum Ausgangsfeld.
  const kandidaten: { cx: number; cy: number; d: number }[] = [];
  const ziel = insel >= 0 ? stand.inseln[insel] : undefined;
  if (insel >= 0 && !ziel) return null;
  const xa = ziel ? ziel.x0 + off : fx - weite;
  const xb = ziel ? ziel.x1 - (n - 1) + off : fx + weite;
  const ya = ziel ? ziel.y0 + off : fy - weite;
  const yb = ziel ? ziel.y1 - (n - 1) + off : fy + weite;
  for (let cy = ya; cy <= yb; cy++) {
    for (let cx = xa; cx <= xb; cx++) {
      const d = (cx - fx) ** 2 + (cy - fy) ** 2;
      if (!ziel && d > weite * weite) continue;
      const x0 = cx - off;
      const y0 = cy - off;
      if (x0 < 0 || y0 < 0 || x0 + n > B || y0 + n > k.hoehe) continue;
      if (ziel && k.insel[y0 * B + x0] !== insel) continue;
      if (def.lage.ufer && !amWasser(x0, y0)) continue;
      kandidaten.push({ cx, cy, d });
    }
  }
  // Nah zuerst; bei gleichem Abstand fest nach Lage, damit derselbe Tipp immer denselben Platz findet.
  kandidaten.sort((a, b) => a.d - b.d || a.cy - b.cy || a.cx - b.cx);

  let best: [number, number] | null = null;
  let bestWert = Infinity;
  for (const { cx, cy, d } of kandidaten) {
    // Ohne Waldbonus ist die Wertung nie negativ: Ab hier kann kein Platz mehr gewinnen.
    if (!def.lage.wald && d >= bestWert) break;
    const x0 = cx - off;
    const y0 = cy - off;
    if (!pruefeBauen(stand, spieler, art, x0, y0, false).ok) continue;
    const wert = d + wertung(x0, y0);
    if (wert < bestWert) {
      best = [cx, cy];
      bestWert = wert;
    }
  }
  return best;
}

/**
 * Aus welchem Lager ein Bau an (x, y) bezahlt würde — dieselbe Zuordnung wie
 * im Kern (eigene Insel, oder für ein Kontor auf neuer Insel das Heimatlager).
 * −1, wenn der Platz schon an der Lage scheitert.
 */
export function zahlInselFuer(stand: Spielstand, spieler: number, art: GebaeudeId, x: number, y: number): number {
  const p = pruefeBauen(stand, spieler, art, x, y, false);
  return p.ok ? p.zahlInsel : -1;
}

/**
 * Was zum Bezahlen fehlt: Taler und Baustoffe, aufgerundet. Das Lager ist
 * das des Bauplatzes (`zahlInselFuer`), nicht das der Insel unter der
 * Kamera — bei zwei Inseln im Bild oder im Kameraflug nannte der Hinweis
 * vorher Mengen aus dem falschen Lager.
 */
export function fehlmengen(
  kosten: Kosten,
  taler: number,
  lager: Partial<Record<Baustoff, number>> | null | undefined,
): { taler: number; baustoffe: [Baustoff, number][] } {
  const baustoffe: [Baustoff, number][] = [];
  for (const b of BAUSTOFFE) {
    const n = Math.ceil((kosten[b] ?? 0) - (lager?.[b] ?? 0) - 1e-9);
    if (n > 0) baustoffe.push([b, n]);
  }
  return { taler: Math.max(0, Math.ceil(kosten.taler - taler - 1e-9)), baustoffe };
}
