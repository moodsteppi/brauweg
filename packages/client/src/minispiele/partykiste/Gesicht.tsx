/**
 * Profilbild oder Anfangsbuchstabe eines Sitzes — für Spielerschilder,
 * Personenknöpfe, Abrechnung und Treppchen am Tisch (tisch-neu.css).
 *
 * Eigene Datei, damit Runden.tsx (Leute) und TischNeu.tsx (Kopfband) es
 * beide benutzen, ohne sich gegenseitig zu importieren.
 */
import { useState } from 'react';

import type { SeatInfo } from '../../protocol';

/** Der Name, wie ihn `namenFuer` in Runden.tsx liefert — hier nur für den Buchstaben. */
export function Gesicht({ name, bild, klasse = 'pkn-gesicht' }: { name: string; bild: string | null; klasse?: string }): React.JSX.Element {
  const [kaputt, setKaputt] = useState<string | null>(null);
  /* Kein weißer Kasten bei einem kaputten Bild (CLAUDE.md): dann der Buchstabe. */
  if (bild && bild !== kaputt) {
    return <img className={klasse} src={bild} alt="" aria-hidden="true" onError={() => setKaputt(bild)} />;
  }
  return (
    <span className={klasse} data-ersatz="" aria-hidden="true">
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
}

/** Gesicht eines Sitzes — Bild aus der Sitzliste, der Name kommt vom Aufrufer. */
export function SitzGesicht({
  sitze,
  sitz,
  name,
  klasse,
}: {
  sitze: readonly SeatInfo[];
  sitz: number;
  name: string;
  klasse?: string;
}): React.JSX.Element {
  const bild = sitze.find((s) => s.seat === sitz)?.avatarUrl ?? null;
  return <Gesicht name={name} bild={bild} klasse={klasse} />;
}
