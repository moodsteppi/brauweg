/**
 * Einmal je Runde das ganze Haus kippen.
 *
 * Aufgabe: Nach KIPPEN.ankuendigung Sekunden Vorwarnung rutscht alles Lose zur Seite, Figuren stolpern mit,
 * Gestapeltes fällt (dass der Turm damit kaputt ist, merkt turm.ts selbst an alien.kippt), Verstecke geben
 * frei, wer darin sitzt, Tunnel unter weggerutschten Möbeln liegen offen. Danach steht nichts ineinander.
 *
 * Ablauf: Aktion → Ereignis teil/'ankuendigung' (offen für alle), das Haus neigt sich leicht → alien.kippt und
 * Ereignis 'kippen', alles rutscht ALIEN.kippenDauer lang → das Haus steht wieder gerade, Überlappendes wird
 * auseinandergestellt.
 *
 * Aktion: { art: 'kippen', richtung } mit -1 oder 1; nur wach und solange alien.gekippt falsch ist.
 * Schreibt: alien.gekippt, alien.kippt, alien.neigung (-1 bis 1, für die Anzeige), Moebel.x/y/z über verschieben(),
 *   Mensch.x/z über laufen() (beide bewegung.ts), Tunnel.verdecktVon.
 * Geräusche: rutschen. Meldet: kippen. Zahlen: ALIEN.kippenDauer, KIPPEN.
 */
import { deckeWeg, freierStand, handFrei, imWegFuer, kommtHervor, menschenFreistellen, stehtImHaus, stellGrenzen } from './alien-hand.js';
import { laufen, verschieben } from './bewegung.js';
import { HAUS, grundflaeche, klemme, streckeTrifft, ueberlappen, umfeldFuer } from './haus.js';
import type { Aktion, Kontext, Moebel, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { ALIEN, KIPPEN, MOEBEL } from './werte.js';
import { loslassen } from './welt.js';

/** Alles, was im offenen Haus auf dem Boden steht. */
const lose = (welt: Welt): Moebel[] => welt.moebel.filter((m) => stehtImHaus(welt, m));

/** Stellt auseinander, was sich überschneidet. Danach ist jedes Möbel frei von allen anderen und von Wänden. */
export function entwirren(welt: Welt): void {
  const g = stellGrenzen(welt);
  for (const m of lose(welt)) {
    const f = grundflaeche(m);
    const drin = f.x - f.b / 2 >= g.x0 - 1e-6 && f.x + f.b / 2 <= g.x1 + 1e-6 && f.z - f.t / 2 >= g.z0 - 1e-6 && f.z + f.t / 2 <= g.z1 + 1e-6;
    if (drin && !imWegFuer(welt, m).some((k) => ueberlappen(f, k))) continue;
    const platz = freierStand(welt, m, m);
    if (platz) Object.assign(m, platz);
  }
}

/** Was einen Tunnel verbirgt, sind Bett oder Teppich genau darüber. */
function tunnelAufdecken(welt: Welt): void {
  for (const t of welt.wege.tunnel) {
    const deckel = welt.moebel.find((m) => (m.art === 'bett' || m.art === 'teppich') && stehtImHaus(welt, m) && streckeTrifft(t, t, grundflaeche(m)));
    t.verdecktVon = deckel?.id ?? null;
  }
}

export const kippen: RegelteilFabrik = () => {
  /** Läuft die Vorwarnung? Wohin und seit wann. */
  let warnung: { richtung: -1 | 1; seit: number } | null = null;

  /** Der Augenblick, in dem es losgeht: Alle Hände los, alles auf den Boden, alle Verstecke auf. */
  function losrutschen(k: Kontext): void {
    const { welt } = k;
    for (const f of welt.menschen) {
      if (f.ort !== 'haus') continue;
      loslassen(welt, f);
      // Wer am Turm hängt, fällt mit ihm: turm.ts sieht im selben Takt alien.kippt, stellt sie hin und macht sie benommen.
      if (f.zustand === 'klettert' && welt.wege.turm.stufen.length > 0) continue;
      if (f.versteckIn !== null || welt.wege.paket.insasse === f.id) kommtHervor(welt, f);
      f.zustand = 'steht';
      f.zustandBis = 0;
      f.y = 0;
    }
    for (const m of welt.moebel) if (m.art === 'decke') deckeWeg(welt, m);
    for (const m of lose(welt)) { m.auf = null; m.y = 0; }
    // Was eben noch gestapelt war, steht jetzt am selben Fleck: nebeneinander damit, bevor es rutscht.
    entwirren(welt);
    menschenFreistellen(welt);
    const mitte = { x: (welt.zimmer * HAUS.zimmerBreite) / 2, z: HAUS.tiefe / 2 };
    k.geraeusch('rutschen', mitte.x, mitte.z, KIPPEN.lautstaerke);
  }

  function rutschen(welt: Welt, neigung: number, dt: number): void {
    const s = Math.sign(neigung), grenzen = stellGrenzen(welt);
    // Von der Wand her, auf die es zugeht: Dann macht jedes dem nächsten Platz, statt es zu bremsen.
    const reihe = lose(welt).sort((p, q) => s * (q.x - p.x) || p.id - q.id);
    for (const m of reihe) {
      const weg = KIPPEN.rutschen[MOEBEL[m.art].gewicht] * neigung * dt;
      const hindernisse = imWegFuer(welt, m).map((k) => ({ ...k, h: 1 }));
      Object.assign(m, verschieben(grundflaeche(m), weg, 0, { grenzen, hindernisse }));
    }
    const umfeld = umfeldFuer('haus', welt.zimmer, welt.moebel);
    for (const f of welt.menschen) {
      if (f.ort !== 'haus' || f.versteckIn !== null) continue;
      Object.assign(f, laufen(f, { x: neigung, z: 0 }, KIPPEN.mensch, dt, umfeld));
    }
    // Ein Schrank ist schneller als ein Mensch und schiebt ihn an der Wand sonst in sich hinein.
    menschenFreistellen(welt);
    tunnelAufdecken(welt);
  }

  return {
    name: 'kippen',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, a = welt.alien;
      if (warnung) {
        const um = welt.zeit - warnung.seit;
        a.neigung = warnung.richtung * KIPPEN.vorneigung * klemme(um / KIPPEN.ankuendigung, 0.01, 1);
        if (um < KIPPEN.ankuendigung - 1e-9) return;
        a.kippt = { richtung: warnung.richtung, seit: welt.zeit };
        warnung = null;
        k.melde({ art: 'kippen', richtung: a.kippt.richtung });
        losrutschen(k);
        return;
      }
      if (!a.kippt) return;
      const um = welt.zeit - a.kippt.seit;
      if (um >= ALIEN.kippenDauer - 1e-9) {
        a.kippt = null;
        a.neigung = 0;
        entwirren(welt);
        menschenFreistellen(welt);
        tunnelAufdecken(welt);
        return;
      }
      const hin = klemme(um / KIPPEN.rampe, 0, 1), zurueck = klemme((ALIEN.kippenDauer - um) / KIPPEN.rampe, 0, 1);
      a.neigung = a.kippt.richtung * Math.min(KIPPEN.vorneigung + (1 - KIPPEN.vorneigung) * hin, zurueck);
      rutschen(welt, a.neigung, dt);
    },
    handeln(k: Kontext, _sitz: number, aktion: Aktion): boolean {
      const { welt } = k, a = welt.alien;
      if (aktion.art !== 'kippen' || a.gekippt || !handFrei(welt)) return false;
      a.gekippt = true;
      warnung = { richtung: aktion.richtung, seit: welt.zeit };
      // Ab hier hält die Hand das Haus (handFrei), auch bevor der nächste Takt die Neigung rechnet.
      a.neigung = aktion.richtung * KIPPEN.vorneigung * 0.01;
      k.melde({ art: 'teil', teil: 'kippen', name: 'ankuendigung', offen: true });
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null {
      return warnung ? { alle: { ankuendigung: warnung.richtung } } : null;
    },
  };
};
