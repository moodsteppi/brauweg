/**
 * Pömpelharpune am Klo, von oben: Der Strudel wirft den Deckel hoch, und er fällt wieder zu. Jeder Saugnapf, der haftet, hängt an einem Seil und hält ihn unten fest;
 * nach dem dritten rührt er sich nicht mehr. Wer zu früh oder zu spät schießt, trifft das Wasser.
 */
import { klafft, wurf } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/harpune';
import type { HarpuneAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../../farben';
import type { Feld } from '../lage';
import type { Modell, Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { plopp, pocht } from '../regung';
import { aufFeld, FAELLT, prallt, QUADRAT, strahle, unterwegs, type Raumort, type Waffenbau } from './gemeinsam';

const { trifft, naepfe, drueckt, flug } = SPIEL.harpune, GRAD = Math.PI / 180;
const NAEPFE = Array.from({ length: naepfe }, (_, i) => i), TROPFEN = Array.from({ length: 9 }, (_, i) => i);
/** Der Deckel in Einheiten, wenn das Fenster 262 breit ist: so groß, dass er auf dem echten Klo liegt; hochkant ist er schmaler, damit er ganz ins Bild passt. `achse`: So weit unter dem oberen Rand des Fensters hängt er in den Scharnieren. */
const DECKEL = { quer: 340, hoch: 272, l: 270, achse: 8, dick: 12 } as const;
/** Weiter als bis hier klappt er nicht auf, und nur so viel davon neigt er sich wirklich: Den Rest macht er sich kürzer. Von oben sieht das gleich aus, und er schlägt nicht durch die Waffe. */
const OFFEN = 72, NEIGT = 0.35;
/** So hoch steht der Stiel des Pömpels; dort hängt das Seil. */
const STIEL = 58;
interface Teile { deckel: Teil; strudel: Teil; tropfen: Teil[]; naepfe: Teil[]; seile: Teil[]; fliegt: Teil; leine: Teil; faellt: Teil; platsch: Teil; ziel: Teil }

const einheit = (f: Feld): number => f.b / 262;
/** Hochkant ist er größer gebaut und neigt sich dafür weniger: So bleibt seine Kante in beiden Maßen gleich tief unter Zielring und Waffe. */
const neigt = (f: Feld, winkel: number): number => (winkel * NEIGT) / einheit(f);
/** Eine Stelle auf dem Deckel, `ab` Einheiten vor der Achse und `hoch` über ihm, wenn er um `winkel` Grad offen steht. */
function amDeckel(f: Feld, winkel: number, x: number, ab: number, hoch: number): Raumort & { kipp: number; sy: number } {
  const w = winkel * GRAD, n = neigt(f, w), sy = Math.cos(w) / Math.cos(n);
  return { x, y: f.y + DECKEL.achse * einheit(f) + ab * Math.cos(w) - hoch * Math.sin(n), z: ab * sy * Math.sin(n) + hoch * Math.cos(n), kipp: -n / GRAD, sy };
}
function saugnapf(m: Modell, r: number): void {
  m.schatten(4, 6, 0.4, r * 1.25, r * 1.25, 0.35);
  m.rund(0, 0, 0, [[0, 0], [r, 0], [r * 1.04, 4], [r * 0.9, 11], [r * 0.56, 19], [r * 0.34, 23], [0, 23]], { farbe: '#f0bf3a', muster: 'stift' }, { ecken: 20 });
  m.strich(oval(0, 0, r * 0.98), '#fbe39a', 2.6, 6);
  m.rund(0, 0, 22, [[0, 0], [5.4, 0], [5, STIEL - 26], [0, STIEL - 26]], { farbe: '#e2b777', muster: 'dielen' }, { ecken: 10 });
  m.rund(0, 0, STIEL - 5, [[0, 0], [7.4, 0], [7.4, 4], [5, 7], [0, 7]], FARBE.creme, { ecken: 10 });
}

export const harpunenbau: Waffenbau<HarpuneAufgabe, Teile> = {
  weise: 'schuss', flug, fenster: QUADRAT,
  richtig: (a) => a.stellen[a.fest] ?? null,
  baue(m, f, hoch) {
    const u = einheit(f), cx = f.x + f.b / 2, oben = f.y + DECKEL.achse * u, b = DECKEL[hoch ? 'hoch' : 'quer'] * u, l = DECKEL.l * u, r = trifft * f.b;
    const w = (b / u) * 0.33, loch = eckig(cx - w * u, oben + 42 * u, 2 * w * u, 186 * u, 82 * u);
    m.stueck(() => {
      // Unter der Brille die Schüssel, ganz unten das Wasser.
      m.blatt(eckig(cx - (w + 12) * u, oben + 30 * u, 2 * (w + 12) * u, 210 * u, 90 * u), '#2f6f86', 1);
      m.pappe(`${eckig(cx - b / 2 - 5 * u, oben - 6 * u, b + 10 * u, l + 14 * u, 106 * u)}${loch}`, { farbe: '#d99a5b', muster: 'dielen' }, { z: 9, dick: 8, rand: '#b9793f' });
      for (const s of [-1, 1]) { m.kasten(cx + s * 78 * u, oben - 2 * u, 8, 40 * u, 20 * u, 12, '#c3cfd2'); m.rund(cx + s * 78 * u, oben - 2 * u, 20, [[0, 0], [5 * u, 0], [4 * u, 3], [0, 3]], '#8d9da1', { ecken: 8 }); }
      // Vorn an der Brille sitzen die Haken, an denen die Seile ziehen.
      for (const i of NAEPFE) m.rund(cx + (i - 1) * 84 * u, oben + (DECKEL.l + 3) * u, 9, [[0, 0], [9 * u, 0], [8 * u, 5], [0, 6]], '#c3cfd2', { ecken: 10 });
    });
    return {
      strudel: m.teil('strudel', () => {
        m.blatt(oval(0, 0, 92 * u, 80 * u), { farbe: '#8fd3dc', muster: 'papier', licht: [0.1, 0.2] }, 0.4);
        for (let arm = 0; arm < 3; arm++) m.strich(`M${Array.from({ length: 13 }, (_, i) => { const k = i / 12, w = arm * ((2 * Math.PI) / 3) + k * 3.6, q = (74 * (1 - k) + 9) * u; return `${(Math.cos(w) * q).toFixed(1)} ${(Math.sin(w) * q).toFixed(1)}`; }).join('L')}`, '#ffffff', 7 * u, 1.2);
        m.blatt(oval(0, 0, 12 * u), '#2f6f86', 1.8);
      }),
      deckel: m.teil('deckel', () => {
        m.pappe(eckig(-b / 2, 0, b, l, 100 * u), { farbe: '#e8745a', muster: 'papier' }, { z: DECKEL.dick, dick: DECKEL.dick - 1, rand: '#c4553e' });
        // Drei Augen und ein Grinsen, wie auf dem echten.
        for (const [x, y, g] of [[-64, 84, 25], [0, 58, 30], [64, 84, 25]] as const) { m.blatt(oval(x * u, y * u, g * u), FARBE.creme, DECKEL.dick + 0.6, 1.4); m.blatt(oval((x + 3) * u, (y + 5) * u, g * 0.46 * u), FARBE.tinte, DECKEL.dick + 1.4); }
        m.strich(`M${-82 * u} ${138 * u}Q0 ${228 * u} ${82 * u} ${138 * u}`, FARBE.tinte, 7 * u, DECKEL.dick + 0.6);
        m.blatt(`M${-13 * u} ${179 * u}H${13 * u}L${11 * u} ${207 * u}H${-11 * u}Z`, FARBE.creme, DECKEL.dick + 1.4, 1.2);
      }),
      tropfen: m.teile('tropfen', TROPFEN, (i) => m.kugel(0, 0, 0, (5 + (i % 3) * 1.6) * u, { farbe: '#bfe8f2', linie: 1, licht: [0.2, 0.2] }, { ecken: 8 })),
      naepfe: m.teile('napf', NAEPFE, () => saugnapf(m, r * 0.94)), fliegt: m.teil('fliegt', () => saugnapf(m, r * 0.94)), faellt: m.teil('faellt', () => saugnapf(m, r * 0.94)),
      seile: m.teile('seil', NAEPFE, () => m.schlauch('M0 0V-10', 2.7, FARBE.creme, { ecken: 6 })), leine: m.teil('leine', () => m.schlauch('M0 0V-10', 2.2, FARBE.creme, { ecken: 6 })),
      platsch: m.teil('platsch', () => { m.strich(oval(0, 0, r), '#ffffff', 6, 0); m.strich(oval(0, 0, r * 0.62), '#d9f4fa', 4, 0); }),
      // Dorthin soll der nächste. Der Ring bleibt stehen, wo der Deckel hinfällt, auch wenn er gerade oben ist.
      ziel: m.teil('ziel', () => { const d = `${oval(0, 0, r)}M${-r * 0.42} ${-r * 0.42}L${r * 0.42} ${r * 0.42}M${r * 0.42} ${-r * 0.42}L${-r * 0.42} ${r * 0.42}`; m.strich(d, FARBE.tinte, 9, 0); m.strich(d, { farbe: '#fff6cf', licht: [0.5, 0.5] }, 5, 1); }),
    };
  },
  male(teile, { a, zeit, t, schuss, muendung, fertig, sanft }, f) {
    const { deckel, strudel, tropfen, naepfe: kleben, seile, fliegt, leine, faellt, platsch, ziel } = teile, u = einheit(f), cx = f.x + f.b / 2, oben = f.y + DECKEL.achse * u, mitte = { x: cx, y: oben + 136 * u };
    if (!a) { for (const e of [strudel, ...tropfen, ...kleben, ...seile, fliegt, leine, faellt, platsch, ziel]) e.weg(); deckel.setze(cx, oben); return; }
    const inDerLuft = schuss !== null && schuss.k < 1, steckt = a.fest - (inDerLuft && schuss.trifft ? 1 : 0), stand = { ...a, fest: steckt }, zu = steckt >= naepfe || fertig;
    // Liegt er, klappert er noch ein bisschen: Unter ihm drückt das Wasser.
    const winkel = zu ? 0 : Math.max(OFFEN * klafft(stand, zeit), sanft ? 0 : 1.6 * Math.abs(Math.sin(t * 21)));
    const d = amDeckel(f, winkel, cx, 0, 0);
    deckel.setze(cx, d.y, { z: 9, kipp: d.kipp, sy: d.sy });
    strudel.setze(mitte.x, mitte.y, { z: 2, dreh: sanft ? 0 : t * (zu ? 40 : 330), s: zu ? 0.94 : 1 });
    // Unter der vorderen Kante spritzt es heraus, solange er steigt.
    const { k } = wurf(stand, zeit), hoch = (k - 0.08) / 0.7;
    tropfen.forEach((g, i) => {
      if (zu || sanft || hoch <= 0 || hoch >= 1) { g.weg(); return; }
      const w = ((i + 0.5) / TROPFEN.length) * Math.PI, weit = (78 + 70 * hoch + 9 * (i % 4)) * u;
      g.setze(mitte.x + Math.cos(w) * weit, mitte.y + 20 * u + Math.sin(w) * weit, { z: 10 + 150 * hoch * (1 - hoch) + 12 * hoch * (i % 3), s: 1.1 * (1 - hoch * hoch) });
    });
    kleben.forEach((g, i) => {
      const stelle = a.stellen[i];
      if (!stelle || i >= steckt) { g.weg(); seile[i]!.weg(); return; }
      // Er kommt an, drückt sich platt und federt zurück.
      const o = aufFeld(f, stelle), da = schuss?.trifft && i === schuss.nr ? plopp(schuss.seit - flug + 0.06, 0.24) : 1, p = amDeckel(f, winkel, o.x, o.y - oben, DECKEL.dick), e = amDeckel(f, winkel, o.x, o.y - oben, DECKEL.dick + STIEL * 0.92);
      g.setze(p.x, p.y, { z: p.z + 9, kipp: p.kipp, s: 1.18 - 0.18 * da, sz: 0.55 + 0.45 * da });
      const haken = { x: cx + (i - 1) * 84 * u, y: oben + (DECKEL.l + 3) * u, z: 16 };
      strahle(seile[i]!, { x: e.x, y: e.y, z: e.z + 9 }, haken);
    });
    const naechste = a.stellen[a.fest];
    if (naechste && !fertig) { const o = aufFeld(f, naechste); ziel.setze(o.x, o.y, { z: 84, s: sanft ? 1 : pocht(t, 0.06) }); } else ziel.weg();
    if (inDerLuft) {
      const p = unterwegs(muendung, { ...aufFeld(f, schuss.ziel), z: 20 }, schuss.k);
      fliegt.setze(p.x, p.y, { z: p.z, kipp: 24 * (1 - schuss.k), dreh: sanft ? 0 : 160 * schuss.k });
      strahle(leine, muendung, { ...p, z: p.z + 40 });
    } else { fliegt.weg(); leine.weg(); }
    const seit = schuss && !schuss.trifft ? schuss.seit - flug : -1;
    if (!schuss || seit < 0 || seit > FAELLT) { faellt.weg(); platsch.weg(); return; }
    // War der Deckel oben, liegt er jetzt im Wasser und geht unter. Sonst prallt er ab.
    const o = aufFeld(f, schuss.ziel), nass = klafft({ ...a, fest: schuss.nr }, schuss.um + flug) > drueckt && Math.hypot((o.x - mitte.x) / 92, (o.y - mitte.y) / 80) < u;
    if (!nass) { platsch.weg(); prallt(faellt, o, seit, sanft, 26); return; }
    faellt.setze(o.x, o.y + 10 * seit, { z: 6 - 20 * seit, s: 1 - 0.7 * (seit / FAELLT), dreh: sanft ? 0 : 200 * seit });
    platsch.setze(o.x, o.y, { z: 8, s: 0.6 + 2.2 * seit });
  },
};
