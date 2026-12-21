/**
 * Probe-Cup je Konto (21.12.2026): Für ein Konto, das ihn im Dev-Bereich
 * (`/dev/cup`, http/cup-routen.ts) einschaltet, ist überall „heute" ein
 * gewählter Cup-Tag — der Reiter, die Buchung am Partie-Ende und die
 * Hausspieler an seinem Suchtisch. So lässt sich das Turnier auf staging vor
 * dem 24.12. genau so spielen, wie es dann laufen wird, ohne `CUP_HEUTE` für
 * alle umzustellen.
 *
 * Bewusst nur im Speicher: Gefüllt wird die Tabelle allein über die
 * Dev-Routen, und die gibt es auf der Produktion nicht — dort bleibt sie
 * bauartbedingt leer. Ein Neustart (jeder Deploy) schaltet die Probe ab; das
 * ist für einen Testmodus richtig und braucht keine Migration.
 */

const probe = new Map<string, string>();

export function cupProbeSetzen(accountId: string, tag: string | null): void {
  if (tag) probe.set(accountId, tag);
  else probe.delete(accountId);
}

export function cupProbeTag(accountId: string): string | undefined {
  return probe.get(accountId);
}

/** Der Probe-Tag eines Tisches: der des ersten Kontos daran, das einen hat. */
export function cupProbeFuerKonten(ids: readonly (string | null | undefined)[]): string | undefined {
  for (const id of ids) {
    const tag = id ? probe.get(id) : undefined;
    if (tag) return tag;
  }
  return undefined;
}

/** Nur für Tests. */
export function cupProbeLeeren(): void {
  probe.clear();
}
