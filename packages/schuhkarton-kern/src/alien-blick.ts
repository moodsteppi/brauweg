/**
 * Was das Alien sehen KANN.
 *
 * Aufgabe: In jedem Takt den scharfen Bereich und die verdeckten Figuren bestimmen. Nur im scharfen Bereich
 * sieht das Alien Menschen. Außerhalb fehlen sie ihm ganz; wer sich dort bewegt, ist ein unscharfer Fleck.
 * Die eigene Hand verdeckt, was aus Sicht des Alien unter ihr liegt, und verkleinert beim Greifen den scharfen
 * Bereich. Nachts gilt der Kegel der Taschenlampe. Schrank, Decke, Vorhang und Zwischenwände versperren die
 * Sicht. Mit angehobener Wand oder gedrehtem Haus sieht das Alien von der anderen Seite.
 *
 * Gerechnet wird mit dem Auge dort, wo die Kamera des Alien steht (kamera.ts im Client): Was im Bild hinter
 * dem Schrank läge, fehlt auch auf der Leitung. Außenwände versperren nichts, denn der Client klappt die
 * zugewandte Wand weg. Die Drehung des Hauses ändert deshalb die Sicht, aber nichts an der Welt.
 *
 * Pappfigur: Eine stehende wird gerechnet wie ein Mensch und kommt in sicht.ts auch als solcher heraus. Unter teile['alien-blick'].gestalten stehen alle aufrechten Gestalten im scharfen Bereich,
 * Menschen wie Pappfiguren, ohne Kennung und in neutraler Reihenfolge.
 *
 * Liest: alien.blick (folgt schon dem Ziel), hand, waende, drehung, wachBis; welt.moebel.
 * Schreibt: alien.scharfRadius, alien.stimmung, Mensch.verdeckt und Moebel.attrappe.verdeckt (für JEDE neu, auch wieder falsch).
 * Zahlen: ALIEN.scharfTag, ALIEN.scharfLampe, BLICK.
 * Nicht hier: das Weglassen selbst. Was daraus für die Leitung folgt, entscheidet allein sicht.ts.
 */
import { alienWach } from './bewegung.js';
import { DECKUNG, HAUS, grundflaeche } from './haus.js';
import type { Aktion, AlienStimmung, Kontext, Punkt, Punkt3, Rechteck, RegelteilFabrik, Teilsicht, Wand, Welt } from './typen.js';
import { stehendePappe, type Gestalt } from './welt.js';
import { ALIEN, BLICK, MOEBEL } from './werte.js';

/** Ein Klotz im Blickfeld. Höhen über dem Schreibtisch; der Hausboden liegt auf HAUS.boden. */
interface Klotz extends Rechteck { von: number; bis: number }

/** Wo das Alien hineinschaut: immer von vorn oben, dazu flach durch jede abgehobene Wand. */
export function augen(welt: Welt): Punkt3[] {
  const a = welt.alien, b = welt.zimmer * HAUS.zimmerBreite, mx = b / 2, mz = HAUS.tiefe / 2;
  const weit = BLICK.auge.abstand[welt.zimmer], weg = Math.cos(BLICK.auge.neigung) * weit;
  const liste: Punkt3[] = [{
    x: mx + Math.sin(a.drehung) * weg, y: BLICK.auge.ziel + Math.sin(BLICK.auge.neigung) * weit, z: mz + Math.cos(a.drehung) * weg,
  }];
  const { abstand, hoehe: y } = BLICK.wandAuge;
  const davor: Record<Wand, Punkt> = { vorn: { x: mx, z: HAUS.tiefe + abstand }, links: { x: -abstand, z: mz }, rechts: { x: b + abstand, z: mz } };
  for (const wand of ['vorn', 'links', 'rechts'] as const) if (a.waende[wand] >= BLICK.wandOffen) liste.push({ ...davor[wand], y });
  return liste;
}

/** Schneidet die Strecke p–q den Klotz? Dasselbe Verfahren wie streckeTrifft() in haus.ts, mit Höhe. */
function trifft(p: Punkt3, q: Punkt3, k: Klotz): boolean {
  let t0 = 0, t1 = 1;
  const achsen: [number, number, number, number][] = [
    [p.x, q.x - p.x, k.x - k.b / 2, k.x + k.b / 2],
    [p.y, q.y - p.y, k.von, k.bis],
    [p.z, q.z - p.z, k.z - k.t / 2, k.z + k.t / 2],
  ];
  for (const [start, weg, von, bis] of achsen) {
    if (Math.abs(weg) < 1e-12) { if (start < von || start > bis) return false; continue; }
    const a = (von - start) / weg, b = (bis - start) / weg;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return false;
  }
  return true;
}

function kloetze(welt: Welt, f: Gestalt): Klotz[] {
  const breite = welt.zimmer * HAUS.zimmerBreite;
  if (f.ort !== 'haus') {
    return [
      { x: breite / 2, z: HAUS.tiefe / 2, b: breite + 2 * HAUS.wandStaerke, t: HAUS.tiefe + 2 * HAUS.wandStaerke, von: 0, bis: HAUS.boden + HAUS.wandHoehe },
      ...DECKUNG.map((k) => ({ x: k.x, z: k.z, b: k.b, t: k.t, von: 0, bis: k.h })),
    ];
  }
  const { boden, tuer, tiefe, wandHoehe, wandStaerke } = HAUS;
  const liste: Klotz[] = [];
  for (let i = 1; i < welt.zimmer; i++) {
    const x = i * HAUS.zimmerBreite;
    liste.push(
      { x, z: tuer.von / 2, b: wandStaerke, t: tuer.von, von: boden, bis: boden + wandHoehe },
      { x, z: (tuer.bis + tiefe) / 2, b: wandStaerke, t: tiefe - tuer.bis, von: boden, bis: boden + wandHoehe },
      // Über der Tür geht die Wand weiter.
      { x, z: (tuer.von + tuer.bis) / 2, b: wandStaerke, t: tuer.bis - tuer.von, von: boden + tuer.h, bis: boden + wandHoehe },
    );
  }
  for (const m of welt.moebel) {
    // Was jemand trägt oder in der Hand hängt, ist klein und in Bewegung; die Hand rechnet extra.
    if (m.getragenVon !== null || m.inDerHand || m.id === f.moebel) continue;
    const g = grundflaeche(m), von = boden + m.y, bis = von + MOEBEL[m.art].h;
    liste.push({ ...g, von, bis });
    const decke = m.verdecktVon === null ? undefined : welt.moebel.find((n) => n.id === m.verdecktVon);
    // Eine Decke hängt über den Rand: Auch wer im Überhang steht, ist weg.
    if (decke) liste.push({ x: g.x, z: g.z, b: Math.max(g.b, MOEBEL.decke.b), t: Math.max(g.t, MOEBEL.decke.t), von, bis: bis + MOEBEL.decke.h });
  }
  return liste;
}

/** Der Punkt der Figur, der zu sehen sein muss. */
const brust = (f: Gestalt): Punkt3 => ({ x: f.x, y: (f.ort === 'haus' ? HAUS.boden : 0) + f.y + BLICK.sichthoehe, z: f.z });

function frei(welt: Welt, f: Gestalt, auchHand: boolean): boolean {
  const p = brust(f), klotz = kloetze(welt, f);
  return augen(welt).some((auge) => !(auchHand && handDavor(welt, p, auge)) && !klotz.some((k) => trifft(p, auge, k)));
}

/** Liegt die eigene Hand zwischen Auge und Figur? Ein Kreis um die Blicklinie, größer mit etwas darin. */
function handDavor(welt: Welt, p: Punkt3, auge: Punkt3): boolean {
  const a = welt.alien, h = a.hand;
  const r = a.haelt || a.prueft ? BLICK.hand.voll : a.greift || a.anlauf ? BLICK.hand.zu : BLICK.hand.offen;
  const dx = auge.x - p.x, dy = auge.y - p.y, dz = auge.z - p.z;
  const t = Math.max(0, Math.min(1, ((h.x - p.x) * dx + (h.y - p.y) * dy + (h.z - p.z) * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(p.x + dx * t - h.x, p.y + dy * t - h.y, p.z + dz * t - h.z) < r;
}

/**
 * Steht etwas zwischen dem Alien und dieser Figur? Ohne die eigene Hand: alien-hand.ts fragt damit, ob die
 * Figur gemeint sein kann, über der sich die Hand gerade schließt.
 */
export const sichtVersperrt = (welt: Welt, f: Gestalt): boolean => !frei(welt, f, false);

export const alienBlick: RegelteilFabrik = () => {
  const vorher = new Map<string, { x: number; z: number; bewegtBis: number }>();
  let miene: AlienStimmung = 'ruhig';
  let mieneBis = 0;
  let herzen = 0, entdeckt = 0, wachBis = 0;

  /** Bewegt sich die Figur sichtbar, oder tat sie es eben noch? Nach Weg, nicht nach Tasten: Auch Rutschen zählt. */
  function bewegtSich(welt: Welt, wer: string, f: Punkt, dt: number): boolean {
    const alt = vorher.get(wer) ?? { x: f.x, z: f.z, bewegtBis: 0 };
    const tempo = dt > 0 ? Math.hypot(f.x - alt.x, f.z - alt.z) / dt : 0;
    const bewegtBis = tempo > BLICK.fleckTempo ? welt.zeit + BLICK.fleckNachhall : alt.bewegtBis;
    vorher.set(wer, { x: f.x, z: f.z, bewegtBis });
    return welt.zeit < bewegtBis;
  }

  /**
   * Die Miene sehen alle. Sie folgt nur Dingen, die das Alien selbst weiß; ein Stutzen über etwas, das es
   * nicht sieht, wäre ein Hinweis an seinen eigenen Spieler.
   */
  function stimmung(welt: Welt): void {
    const a = welt.alien;
    const funde = welt.wege.tunnel.filter((t) => t.entdeckt).length;
    const neu: AlienStimmung | null = a.wachBis > wachBis && a.schlaeft ? 'erschrocken'
      : welt.herzen < herzen ? 'traurig' : welt.herzen > herzen || funde > entdeckt ? 'froh' : null;
    if (neu) { miene = neu; mieneBis = welt.zeit + BLICK.miene; }
    herzen = welt.herzen;
    entdeckt = funde;
    wachBis = a.wachBis;
    const sucht = a.prueft !== null || a.anlauf?.art === 'pruefen' || a.schlaeft;
    a.stimmung = welt.zeit < mieneBis ? miene : sucht ? 'suchend' : 'ruhig';
  }

  return {
    name: 'alien-blick',
    start(k: Kontext): void { herzen = k.welt.herzen; },
    schritt({ welt }: Kontext, dt: number): void {
      const a = welt.alien, wach = alienWach(welt);
      const beschaeftigt = a.haelt || a.prueft ? BLICK.beimHalten : a.greift || a.anlauf ? BLICK.beimGreifen : 1;
      a.scharfRadius = (a.schlaeft ? ALIEN.scharfLampe : ALIEN.scharfTag) * beschaeftigt;
      const zuSehen = (wer: string, f: Gestalt): boolean => {
        const bewegt = bewegtSich(welt, wer, f, dt);
        const scharf = Math.hypot(f.x - a.blick.x, f.z - a.blick.z) <= a.scharfRadius;
        // Nachts gibt es außerhalb der Lampe auch keine Flecken: Dort ist es dunkel.
        const imBild = scharf || (bewegt && !a.schlaeft);
        return wach && imBild && frei(welt, f, true);
      };
      for (const f of welt.menschen) {
        const inDerHand = a.haelt?.art === 'mensch' && a.haelt.id === f.id;
        const sichtbar = zuSehen(`mensch${f.id}`, f) && f.versteckIn === null;
        f.verdeckt = !inDerHand && !sichtbar;
      }
      const pappe = new Map(stehendePappe(welt).map((g) => [g.moebel, g]));
      for (const m of welt.moebel) {
        if (m.art !== 'pappfigur') continue;
        const g = pappe.get(m.id);
        if (g) m.attrappe = { verdeckt: !zuSehen(`pappe${m.id}`, g), beleidigtBis: m.attrappe?.beleidigtBis ?? 0 };
        else { delete m.attrappe; vorher.delete(`pappe${m.id}`); }
      }
      stimmung(welt);
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht({ welt }: Kontext): Teilsicht | null {
      if (!alienWach(welt)) return null;
      const a = welt.alien;
      const scharf = (p: Punkt): boolean => Math.hypot(p.x - a.blick.x, p.z - a.blick.z) <= a.scharfRadius;
      const rund = (w: number): number => Math.round(w * 100) / 100 || 0;
      const gestalten = [
        ...welt.menschen.filter((f) => !f.verdeckt && f.ort !== 'frei' && f.versteckIn === null && welt.wege.paket.insasse !== f.id && scharf(f)),
        ...stehendePappe(welt).filter((g) => welt.moebel.some((m) => m.id === g.moebel && m.attrappe?.verdeckt === false) && scharf(g)),
      ].map((g) => ({ x: rund(g.x), z: rund(g.z), winkel: rund(g.winkel) }));
      // Nach Ort sortiert: Die Reihenfolge der Listen sagte sonst, was davon aus Pappe ist.
      gestalten.sort((p, q) => p.x - q.x || p.z - q.z || p.winkel - q.winkel);
      return { nurAlien: { gestalten } };
    },
  };
};
