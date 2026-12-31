import { useEffect, useState } from 'react';

import { api } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';

/**
 * Die Golfkurse mit Sternen — für Golf in der Gruppe und die Golf-Reise.
 *
 * **Sterne im Konto** (Robin, 29.11.2026): Golf meldet am Partieende je Kurs
 * die Gesamtzahl der Schläge als Bestleistung `kurs:<kennung>`
 * (game-golf/src/bestleistung.ts); der Server behält je Konto die beste. Die
 * Sterne rechnet die Oberfläche aus diesem Bestwert und den Zielen hier — sie
 * sind kein eigener Datensatz, also kann nichts auseinanderlaufen.
 *
 * Die Ziele hängen am Par der Kurse (Bahnkarten unter
 * minispiele/golf/karten/neu): ★ bis Par + 6, ★★ bis Par + 2, ★★★ ab Par − 1.
 * Sterne schalten die nächste Insel der Golf-Reise frei; mit der Gruppe ist
 * jeder Kurs offen.
 */

export interface KursDaten {
  readonly id: string;
  readonly name: string;
  readonly par: number;
  /** Sterne, die man allein zum Freischalten braucht (0 = frei). */
  readonly ab: number;
}

export interface Kurs extends KursDaten {
  readonly sterne: number;
  readonly bestwert: number | null;
  /** Sternziele in Schlägen für ★, ★★, ★★★. */
  readonly ziele: readonly [number, number, number];
}

export const KURS_DATEN: readonly KursDaten[] = [
  { id: 'burghof', get name() { return t('spielart.golf.burghof.name'); }, par: 18, ab: 0 },
  { id: 'piratenbucht', get name() { return t('spielart.golf.piratenbucht.name'); }, par: 19, ab: 1 },
  { id: 'eisberg', get name() { return t('spielart.golf.eisberg.name'); }, par: 18, ab: 4 },
  // Die Expertenkurse (seit dem 06.12.2026): erst mit Sternen von den drei Inseln davor.
  { id: 'wolkeninseln', get name() { return t('spielart.golf.wolkeninseln.name'); }, par: 21, ab: 7 },
  { id: 'vulkangipfel', get name() { return t('spielart.golf.vulkangipfel.name'); }, par: 21, ab: 10 },
];

export function zieleVon(par: number): readonly [number, number, number] {
  return [par + 6, par + 2, par - 1];
}

export function sterneFuer(bestwert: number | null, par: number): number {
  if (bestwert === null) return 0;
  return zieleVon(par).filter((ziel) => bestwert <= ziel).length;
}

function mitBestwerten(bestwerte: ReadonlyMap<string, number>): Kurs[] {
  return KURS_DATEN.map((k) => {
    const bestwert = bestwerte.get(k.id) ?? null;
    return { ...k, bestwert, sterne: sterneFuer(bestwert, k.par), ziele: zieleVon(k.par) };
  });
}

/** Beispielwerte, solange es keinen Server gibt (Hub-Probe) — damit die Probe nicht leer aussieht. */
const PROBE = new Map([
  ['burghof', 20],
  ['piratenbucht', 25],
]);

function istProbe(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('dev') === 'hub';
  } catch {
    return false;
  }
}

/**
 * Die Kurse mit den eigenen Bestwerten. Ohne Antwort vom Server (Probe)
 * gelten Beispielwerte; antwortet er, sind es die echten — auch null.
 */
export function useKurse(aktiv = true): readonly Kurs[] {
  const [kurse, setKurse] = useState<readonly Kurs[]>(() => mitBestwerten(new Map()));
  useEffect(() => {
    if (!aktiv) return;
    let lebt = true;
    Promise.resolve()
      .then(() => api.eigeneBestleistungen('golf'))
      .then((liste) => {
        if (!lebt) return;
        const karte = new Map<string, number>();
        for (const b of liste) if (b.inhaltId.startsWith('kurs:')) karte.set(b.inhaltId.slice(5), b.wert);
        setKurse(mitBestwerten(karte));
      })
      // Beispielwerte nur in der Hub-Probe (`?dev=hub`). Fällt der Abruf im echten Betrieb aus,
      // gibt es keine geschenkten Sterne — sonst schaltete ein Netzaussetzer Inseln frei.
      .catch(() => lebt && setKurse(mitBestwerten(istProbe() ? PROBE : new Map())));
    return () => {
      lebt = false;
    };
  }, [aktiv]);
  return kurse;
}

export function inselVon(id: string): string {
  return `/start/gruppe/insel-${id}.webp`;
}

export function Sterne({ n }: { n: number }): React.JSX.Element {
  return (
    <span className="gg-sterne" aria-label={tf('sg.golf.sterne', { n })}>
      {[0, 1, 2].map((i) => (
        <i key={i} data-an={i < n || undefined}>
          ★
        </i>
      ))}
    </span>
  );
}
