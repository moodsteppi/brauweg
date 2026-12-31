/**
 * Die Mini-Karte oben links: die Strecke als Linie von oben, die Abkürzung
 * gestrichelt, jedes Kart als Punkt in seiner Farbe (das eigene größer und
 * mit Rand). Sie wird mit der Anzeige neu gezeichnet (alle 120 ms) — das
 * genügt, und die Bühne bleibt davon unberührt.
 */

import { useMemo } from 'react';

import type { Rennen } from './rennen';
import type { Strecke } from './strecke';
import stil from './kart.module.css';

/** Jede wievielte Abtastung in die Linie kommt (die Karte ist klein). */
const DUENNER = 6;

function pfad(punkte: readonly { x: number; z: number }[], zu: boolean): string {
  const teile: string[] = [];
  for (let i = 0; i < punkte.length; i += DUENNER) {
    const p = punkte[i]!;
    teile.push(`${teile.length === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.z.toFixed(1)}`);
  }
  const letzter = punkte[punkte.length - 1]!;
  teile.push(`L${letzter.x.toFixed(1)} ${letzter.z.toFixed(1)}`);
  return teile.join(' ') + (zu ? ' Z' : '');
}

/** `gross`: wessen Punkte hervorgehoben sind (sonst nur der eigene); `klasse` ersetzt die feste Ecke oben links. */
export function MiniKarte({ strecke, rennen, gross = [rennen.ich], klasse = stil.karte }: { strecke: Strecke; rennen: Rennen; gross?: readonly number[]; klasse?: string | undefined }): React.JSX.Element {
  const karte = useMemo(() => {
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const p of strecke.proben) {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    }
    const rand = 14;
    return {
      box: `${x0 - rand} ${z0 - rand} ${x1 - x0 + 2 * rand} ${z1 - z0 + 2 * rand}`,
      haupt: pfad(strecke.proben, true),
      neben: strecke.nebenwege.map((nw) => pfad(nw.proben, false)),
      start: strecke.proben[0]!,
    };
  }, [strecke]);
  return (
    <svg className={klasse} viewBox={karte.box} aria-hidden>
      <path d={karte.haupt} className={stil.karteRand} />
      <path d={karte.haupt} className={stil.karteBahn} />
      {karte.neben.map((d, i) => (
        <path key={i} d={d} className={stil.karteNeben} />
      ))}
      <circle cx={karte.start.x} cy={karte.start.z} r={7} className={stil.karteStart} />
      {rennen.fahrer.map((f, i) =>
        gross.includes(i) ? null : <circle key={i} cx={f.kart.x} cy={f.kart.z} r={9} fill={f.farbe} className={stil.kartePunkt} />,
      )}
      {/* Das eigene Kart zuletzt, damit es oben liegt. */}
      {gross.map((i) => {
        const f = rennen.fahrer[i]!;
        return <circle key={i} cx={f.kart.x} cy={f.kart.z} r={13} fill={f.farbe} className={stil.karteIch} />;
      })}
    </svg>
  );
}
