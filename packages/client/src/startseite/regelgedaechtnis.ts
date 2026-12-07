import type { StartWahl } from './StartGruppe';

/**
 * Die Regeln, wie man ein Spiel zuletzt gespielt hat — je Spiel und je
 * Spielart (Robin, 06.12.2026: „wäre cool, er speichert Regeln so, wie man
 * sie zuletzt gespielt hat“).
 *
 * Bis dahin merkte sich das Gerät nur EINE Wahl (`brauweg.heimspiel.<konto>`):
 * die des Spiels, das gerade eingestellt war. Wer von Doppelkopf zu Golf und
 * zurück wechselte, stand wieder bei der Vorgabe, und seine Hausregeln waren
 * weg. Jetzt liegt hier jede gewählte Einstellung unter ihrem Spiel und, wo es
 * Spielarten gibt, zusätzlich unter Spiel und Spielart — „Hart“ mit eigenen
 * Regeln bleibt „Hart“ mit eigenen Regeln, auch wenn man zwischendurch
 * „Standard“ gespielt hat.
 *
 * Gemerkt wird der Regelsatz nur, wenn jemand selbst etwas eingestellt hat
 * (`eigeneRegeln`). Eine blosse Kopie der Vorgabe einer Spielart fällt weg —
 * sonst friert sie ein und überstimmt später eine geänderte Vorgabe des
 * Moduls (der Tafelrunde-Fehler vom 05.12.2026, siehe `StartWahl`).
 *
 * Nur im Gerät, wie die Wahl selbst: Ohne Speicher (privater Modus) gilt
 * einfach wieder die Vorgabe.
 */

type Gedaechtnis = Readonly<Record<string, StartWahl>>;

const schluessel = (konto: string): string => `brauweg.start.regeln.v1.${konto}`;

export function liesGedaechtnis(konto: string): Gedaechtnis {
  try {
    const roh: unknown = JSON.parse(localStorage.getItem(schluessel(konto)) ?? 'null');
    if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return {};
    const gut: Record<string, StartWahl> = {};
    for (const [k, w] of Object.entries(roh as Record<string, unknown>)) {
      if (w && typeof w === 'object' && typeof (w as StartWahl).spiel === 'string') gut[k] = w as StartWahl;
    }
    return gut;
  } catch {
    return {};
  }
}

/** Was von einer Wahl ins Gedächtnis gehört: ohne die blosse Kopie einer Vorgabe. */
export function zumMerken(wahl: StartWahl): StartWahl {
  if (wahl.eigeneRegeln || !wahl.config) return wahl;
  const { config: _vorgabe, ...rest } = wahl;
  return rest;
}

/** Merkt die Wahl unter ihrem Spiel und, wenn sie eine hat, unter ihrer Spielart. */
export function merkeRegeln(konto: string, wahl: StartWahl): Gedaechtnis {
  const neu: Record<string, StartWahl> = { ...liesGedaechtnis(konto) };
  const gemerkt = zumMerken(wahl);
  neu[wahl.spiel] = gemerkt;
  if (wahl.art) neu[`${wahl.spiel}:${wahl.art}`] = gemerkt;
  try {
    localStorage.setItem(schluessel(konto), JSON.stringify(neu));
  } catch {
    /* Ohne Speicher gilt beim nächsten Mal die Vorgabe. */
  }
  return neu;
}

/**
 * Die zuletzt gespielte Wahl für ein Spiel bzw. eine Spielart, sonst nichts.
 *
 * `arten` sind die Spielarten, die es HEUTE gibt. Eine gemerkte Wahl mit einer
 * Spielart, die weggefallen ist, gilt als nicht gemerkt — sonst führte sie ins
 * Leere: Eiland hatte bis zum 06.12.2026 `nebel`, und wer zuletzt im Nebel
 * gespielt hatte, bekam beim Antippen von Eiland eine Wahl ohne Spielart-Chip.
 */
export function zuletzt(
  gedaechtnis: Gedaechtnis,
  spiel: string,
  art?: string,
  arten?: readonly string[],
): StartWahl | undefined {
  const wahl = art === undefined ? gedaechtnis[spiel] : gedaechtnis[`${spiel}:${art}`];
  if (wahl?.art !== undefined && arten !== undefined && arten.length > 0 && !arten.includes(wahl.art)) return undefined;
  return wahl;
}
