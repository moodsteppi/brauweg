/**
 * Die Heizung klopft: In vier Glasrohren steht das heiße Wasser verschieden hoch. Ein Druck auf ein Handrad lässt ein Stück vom vollen Rohr ins leere nebenan, bis alle vier an der
 * Linie stehen. Falsch machen kann man nichts, nur einen Umweg: Deshalb gibt es keinen Patzer, und wo beide gleich hoch stehen, ruckelt das Rad nur.
 */
import { useRef, type ReactNode } from 'react';

import { hilft } from '@brauweg/schuhkarton-kern/jagd/spiele/heizung';
import type { HeizungAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { baueHeiztafel, DAVOR, GLAS, HOCH, JE_DRUCK, OBENAUF, pegel, QUER, RAD, saeule, uhrBei } from '../werkfeld/heizung';
import { nein } from '../werkfeld/regung';
import { Buehne, Taste, Zeigertasten, klemme, nach, useBau, useBilder, useHand, useTasten, useWerkstatt, weich, type Offenteil, type Ort } from './Buehne';

const { soll: SOLL, voll: VOLL } = SPIEL.heizung;
/** Die Feder im Wasserspiegel: So hart zieht sie ihn an seinen Platz, und so stark bremst sie. Sie schwingt zweimal über, dann steht er. */
const FEDER = { hart: 190, bremst: 9.5 } as const, KIPPT = { hart: 150, bremst: 6 } as const;
/** So lange (s) läuft ein Stück durchs Verbindungsrohr, und in diesem Abstand klopft es in der Leitung. */
const LAEUFT = 0.42, KLOPFT = 1.15;
/** So lange (s) bläst am Ende das Ventil. */
const BLAEST = 1.5;
/** Eine feste Schrittweite: Bei wenig Bildern in der Sekunde schaukelte sich die Feder sonst auf. */
const SCHRITT = 1 / 120;
interface Saeule { h: number; v: number; /** Schräglage des Spiegels in Grad und ihre Geschwindigkeit. */ k: number; kv: number }

export function Heizung({ fertig, hoch, vormachen, stand, ziehe }: Offenteil<HeizungAufgabe>): ReactNode {
  const l = hoch ? HOCH : QUER, { sanft } = useWerkstatt(), teile = useBau((m) => baueHeiztafel(m, hoch), [hoch]), hand = useHand('greift', -24, 0.84), handOrt = useRef<Ort>(l.ruht), um = useRef(0);
  const saeulen = useRef<Saeule[] | null>(null), fluss = useRef<{ ventil: number; nachRechts: boolean; ab: number } | null>(null), klemmt = useRef<{ ventil: number; ab: number } | null>(null);
  /** Wie weit jedes Rad gedreht ist und wie weit es soll (Grad). */
  const ist = useRef(l.rad.map(() => 0)), dreh = useRef(l.rad.map(() => 0)), fertigUm = useRef<number | null>(null), zuletzt = useRef(0);

  useBilder((t) => {
    const dt = klemme(t - um.current, 0, 0.05), a = stand()?.aufgabe ?? null;
    um.current = zuletzt.current = t;
    // Ist die Zeit um, gilt es auch so als geschafft: Dann laufen sie von selbst gleich.
    const ziel = fertig ? l.rohr.map(() => SOLL) : a?.rohre ?? [];
    fertigUm.current = fertig ? fertigUm.current ?? t : null;
    const seit = fertigUm.current === null ? -1 : t - fertigUm.current, s = (saeulen.current ??= ziel.length ? ziel.map((h) => ({ h, v: 0, k: 0, kv: 0 })) : null);
    // Solange es klopft, zuckt alle gut eine Sekunde das Wasser in allen Rohren.
    const schlag = (t % KLOPFT) / KLOPFT, klopft = !fertig && !sanft ? Math.exp(-schlag * 9) : 0;
    l.rohr.forEach((x, i) => {
      const e = s?.[i], soll = ziel[i] ?? SOLL;
      if (!e) { teile.wasser[i]!.weg(); teile.spiegel[i]!.weg(); teile.gut[i]!.weg(); teile.leuchtet[i]!.weg(); teile.hauch[i]!.weg(); for (const b of teile.blasen[i]!) b.weg(); teile.kappen[i]!.setze(x, l.oben, { z: DAVOR }); return; }
      if (sanft) Object.assign(e, { h: soll, v: 0, k: 0, kv: 0 });
      else for (let rest = dt; rest > 1e-6; rest -= SCHRITT) { const d = Math.min(rest, SCHRITT); e.v += (FEDER.hart * (soll - e.h) - FEDER.bremst * e.v) * d; e.h += e.v * d; e.kv += (-KIPPT.hart * e.k - KIPPT.bremst * e.kv) * d; e.k += e.kv * d; }
      const voll = klemme(e.h, 0.06, VOLL - 0.02) + 0.05 * klopft * Math.sin(t * 60 + i), y = pegel(l, voll), ruht = !a && !fertig ? false : soll === SOLL;
      teile.wasser[i]!.setze(x, l.unten, { z: DAVOR, sy: saeule(l.unten - y) });
      teile.spiegel[i]!.setze(x, y, { z: DAVOR, dreh: klemme(e.k, -15, 15) });
      // Bläschen steigen auf und platzen am Spiegel. Je höher der Druck, desto mehr kocht es.
      teile.blasen[i]!.forEach((b, j) => {
        const lauf = sanft ? (0.18 + j * 0.19) % 1 : (t * (0.42 + 0.09 * (j % 3)) + j * 0.37 + i * 0.21) % 1, hoehe = l.unten - y - 14;
        if (hoehe * lauf < 4 || (fertig && j > 1)) { b.weg(); return; }
        b.setze(x + Math.sin(j * 2.4 + i) * (GLAS - 10) + (sanft ? 0 : 2 * Math.sin(t * 5 + j)), l.unten - hoehe * lauf, { z: DAVOR + GLAS - 1 - Math.abs(Math.sin(j * 2.4 + i)) * 6, s: lauf > 0.9 ? 1 + (lauf - 0.9) * 5 : 0.7 + 0.3 * lauf });
      });
      if (ruht) { teile.gut[i]!.setze(x, l.quer + 1, { z: DAVOR + GLAS + 1 }); teile.leuchtet[i]!.setze(x, (l.oben + l.unten) / 2, { z: 5, s: sanft ? 1 : 1 + 0.035 * Math.sin(t * 2.4 + i) }); } else { teile.gut[i]!.weg(); teile.leuchtet[i]!.weg(); }
      // Zum Schluss atmet einer nach dem anderen auf: Die Kappe hebt sich, ein Wölkchen entweicht.
      const auf = seit - 0.25 - i * 0.14, hebt = auf > 0 && auf < 0.7 && !sanft ? Math.sin((Math.PI * auf) / 0.7) : 0;
      teile.kappen[i]!.setze(x, l.oben - 9 * hebt, { z: DAVOR, dreh: (i % 2 ? 7 : -7) * hebt });
      if (auf > 0 && auf < 1 && !sanft) teile.hauch[i]!.setze(x + (i % 2 ? 16 : -16) * auf, l.oben - 20 - 42 * auf, { z: DAVOR + 20, s: (0.4 + auf) * klemme((1 - auf) * 4) }); else teile.hauch[i]!.weg();
    });

    // Was eben hinüberschwappt, läuft als Perlenkette durch das Verbindungsrohr.
    const f = fluss.current, lauf = f ? (t - f.ab) / LAEUFT : 9;
    teile.tropfen.forEach((d, i) => {
      const k = lauf - i * 0.09;
      if (!f || sanft || k <= 0 || k >= 1) { d.weg(); return; }
      const von = l.rohr[f.ventil + (f.nachRechts ? 0 : 1)]!, bis = l.rohr[f.ventil + (f.nachRechts ? 1 : 0)]!;
      d.setze(von + (bis - von) * weich(k), l.quer + 3 * Math.sin(k * 9 + i * 2), { z: DAVOR + 11, s: 0.75 + 0.35 * Math.sin(Math.PI * k) });
    });

    const nr = klemmt.current && t - klemmt.current.ab < 0.45 ? klemmt.current : null, hier = a && !fertig ? a.rohre : null, helfen = hier ? hilft(hier) : [];
    l.rad.forEach((p, i) => {
      ist.current[i]! += (dreh.current[i]! - ist.current[i]!) * (sanft ? 1 : Math.min(1, dt * 13));
      // Nichts zu holen: Es sitzt fest und ruckelt. Ohne Bewegung wird es dafür einen Augenblick kleiner.
      const fest = nr?.ventil === i, ruck = fest && !sanft ? nein(t - nr!.ab) : 0;
      teile.raeder[i]!.setze(p.x + 0.25 * ruck, p.y, { dreh: ist.current[i]! + ruck, s: fest && sanft ? 0.93 : 1 });
      const d = hier ? Math.sign(hier[i]! - hier[i + 1]!) : 0;
      if (d !== 0) teile.pfeile[i]!.setze(p.x + (sanft ? 0 : d * 3.5 * Math.sin(t * 5)), l.quer, { z: DAVOR + 20, dreh: d > 0 ? 0 : 180 }); else teile.pfeile[i]!.weg();
      if (hier && d === 0) teile.gleich[i]!.setze(p.x, l.quer, { z: DAVOR + 18 }); else teile.gleich[i]!.weg();
    });

    // Das Überdruckventil: Erst klappert der Deckel im Takt, am Ende fliegt er hoch und lässt allen Dampf ab.
    const blaest = seit >= 0 && seit < BLAEST ? Math.sin(Math.PI * klemme(seit / BLAEST) ** 0.6) : 0, v = l.ventil, u = uhrBei(hoch);
    teile.deckel.setze(v.x, v.y - 2 - (sanft ? 8 * Number(blaest > 0) : 4 * klopft + 26 * blaest), { z: 22, dreh: sanft ? 0 : 3 * klopft * Math.sin(t * 50) + 9 * blaest * Math.sin(t * 23) });
    teile.wolken.forEach((w, i) => {
      const k = sanft ? i / teile.wolken.length : (seit * 1.5 - i * 0.085) % 1;
      if (blaest <= 0 || k <= 0 || (!sanft && seit * 1.5 - i * 0.085 > 1.9)) { w.weg(); return; }
      // Nach oben und zu beiden Seiten; quer steht es am Rand und bläst deshalb zur Mitte hin.
      const seite = (i % 2 ? 1 : -1) * (18 + 9 * (i % 4)) - (hoch ? 0 : 46);
      w.setze(v.x + seite * k * 1.6, v.y - 16 - (hoch ? 40 : 62) * k, { z: 40 + 5 * (i % 4), s: (0.45 + 1.15 * k) * klemme((1 - k) * 3.5) });
    });
    const unruhe = s && !fertig ? s.reduce((n, e) => n + Math.abs(e.h - SOLL), 0) : 0, druck = klemme(unruhe / 9);
    teile.zeiger.setze(u.x, u.y, { dreh: -70 + 140 * (fertig ? 0 : 0.35 + 0.65 * druck) + (sanft || fertig ? 0 : 5 * Math.sin(t * 37) * (0.3 + druck)) });

    const vor = vormachen && helfen.length ? l.rad[helfen[0]!]! : null, w = t % 1.1, drueckt = vor !== null && w > 0.4 && w < 0.8, k = klemme((w - 0.4) / 0.4);
    // Vorgemacht: hinfahren, zupacken, ein Stück drehen.
    const dorthin = vor ? (drueckt ? { x: vor.x + Math.sin(k * 1.4) * (RAD - 12), y: vor.y - Math.cos(k * 1.4) * (RAD - 12) } : { x: vor.x + 4, y: vor.y - RAD + 6 }) : vormachen ? l.ruht : { x: l.ruht.x + 60, y: l.ruht.y + 280 };
    handOrt.current = nach(handOrt.current, dorthin);
    hand.setze(handOrt.current, drueckt, undefined, OBENAUF - 20);
  });

  const drehe = (ventil: number): void => {
    const a = stand()?.aufgabe, t = zuletzt.current;
    if (!a) return;
    const nachRechts = a.rohre[ventil]! > a.rohre[ventil + 1]!, urteil = ziehe({ spiel: 'heizung', ventil }, { x: l.rad[ventil]!.x, y: l.quer });
    if (urteil === 'nichts') { klemmt.current = { ventil, ab: t }; return; }
    fluss.current = { ventil, nachRechts, ab: t };
    dreh.current[ventil]! += nachRechts ? JE_DRUCK : -JE_DRUCK;
    // Beide Spiegel bekommen einen Stoß in die Richtung, in die es läuft, und schaukeln nach.
    for (const i of [ventil, ventil + 1]) { const e = saeulen.current?.[i]; if (e) e.kv += (nachRechts ? 1 : -1) * 190; }
  };
  useTasten((code) => {
    const nr = Number(/^(?:Digit|Numpad)([1-3])$/.exec(code)?.[1] ?? 0) - 1;
    if (nr < 0) return false;
    drehe(nr);
    return true;
  });

  return (
    <Buehne finger={{
      jeder: true,
      runter: (o) => {
        const ventil = l.rad.reduce((best, p, i) => (Math.abs(o.x - p.x) < Math.abs(o.x - l.rad[best]!.x) ? i : best), 0), p = l.rad[ventil]!;
        if (Math.abs(o.x - p.x) <= l.nah.x && o.y >= p.y - l.nah.hoch && o.y <= p.y + l.nah.runter) drehe(ventil);
      },
    }} zeiger={{ ab: l.rad[0]!, halte: [...l.rad] }}>
      {!hoch && l.rad.map((p, i) => <Taste key={i} x={p.x + RAD + 20} y={p.y + 26} an={String(i + 1)} />)}
      {!hoch && <Zeigertasten x={34} y={326} />}
    </Buehne>
  );
}
