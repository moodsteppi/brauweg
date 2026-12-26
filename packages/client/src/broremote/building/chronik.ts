import { api, ApiError } from '../../api';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { bauAbzeichen, type BauErgebnis, type BauModus } from '@brauweg/building-kern';
export type BauEintrag = { partie: string; am: string; name: string; ergebnis: BauErgebnis; muenzen?: number; konto?: string; /** Der Server nimmt diese Runde nie mehr an: nicht weiter nachfragen. */ abgelehnt?: true };
const SCHLUESSEL = 'brauweg.building.chronik.v1';
export function chronikLesen(): BauEintrag[] {
  try { const a: unknown = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '[]'); return Array.isArray(a) ? a.filter(e => e && typeof e.partie === 'string' && typeof e.name === 'string' && typeof e.am === 'string' && e.ergebnis && Number.isFinite(e.ergebnis.hoehe) && ['rennen', 'standfest'].includes(e.ergebnis.modus)).slice(0, 30) : []; } catch { return []; }
}
export function chronikSchreiben(e: BauEintrag): boolean {
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify([e, ...chronikLesen().filter(r => r.partie !== e.partie)].slice(0, 30))); return true; } catch { return false; }
}
/** Ergänzt einen Eintrag an seinem Platz: Eine nachgemeldete alte Runde soll nicht vor die neueste rutschen. */
function chronikErgaenzen(partie: string, felder: Pick<BauEintrag, 'muenzen' | 'abgelehnt'>): void {
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(chronikLesen().map(e => e.partie === partie ? { ...e, ...felder } : e))); } catch { /* Voller Speicher: Der Server bucht beim nächsten Versuch nicht doppelt. */ }
}
/** Nur diese beiden Antworten gelten der Runde selbst. Abgemeldet (401), Ratengrenze (429) und 5xx gehen vorbei. */
const istEndgueltig = (f: unknown): boolean => f instanceof ApiError && ['buildingKeinStart', 'invalidInput'].includes(f.code);
const FRIST_MS = 24 * 60 * 60 * 1000;
/** Der Server zählt die 24 Stunden ab dem Rundenstart, `am` ist aber das Ende — deshalb die Dauer abziehen. */
const istOffen = (e: BauEintrag): boolean => !!e.konto && e.muenzen === undefined && !e.abgelehnt
  && Date.now() - (Date.parse(e.am) - e.ergebnis.dauer * 1000) < FRIST_MS;
/** Eine Kette statt paralleler Läufe: Menü und Rundenstart meldeten sonst dieselbe Runde zugleich. */
let kette: Promise<void> = Promise.resolve();
function nachmelden(konto: string, laufend?: string): Promise<void> {
  kette = kette.then(async () => {
    for (const e of chronikLesen().filter(r => r.konto === konto && r.partie !== laufend && istOffen(r))) {
      try { chronikErgaenzen(e.partie, { muenzen: (await api.bauErgebnis(e.partie, e.ergebnis)).muenzen }); }
      catch (f) {
        if (istEndgueltig(f)) chronikErgaenzen(e.partie, { abgelehnt: true });
        // Ohne Netz oder Anmeldung scheitern auch die übrigen. Ein 5xx kann an der einen Runde liegen und darf die anderen nicht sperren.
        else if (!(f instanceof ApiError) || f.status < 500) return;
      }
    }
  }).catch(() => undefined);
  return kette;
}
/** Beim Öffnen von Building Battle: Wer nach dem Abbruch keine neue Runde startet, verlöre die Münzen sonst nach 24 Stunden. */
export async function bauOffeneNachmelden(): Promise<void> {
  if (!chronikLesen().some(istOffen)) return;
  try { await nachmelden((await api.me()).id); } catch { /* Abgemeldet oder ohne Netz: bleibt liegen. */ }
}
/** Start und Abschluss werden einmal pro echter Runde angelegt, nicht pro Render. */
export class BauBuch {
  private readonly start: Promise<{ konto: string } | null>;
  constructor(readonly partie: string, modus: BauModus) {
    this.start = api.bauStart(partie, modus).catch(() => null);
    // Nebenher und ohne darauf zu warten: Die laufende Runde merkt davon nichts.
    void this.start.then(start => start ? nachmelden(start.konto, partie) : undefined);
  }
  async speichern(ergebnis: BauErgebnis, name: string): Promise<string> {
    const eintrag: BauEintrag = { partie: this.partie, am: new Date().toISOString(), name, ergebnis };
    const lokal = chronikSchreiben(eintrag);
    const start = await this.start;
    if (!start) return lokal ? t('broremote.bau.lohn.geraet') : t('broremote.bau.lohn.ohneSpeicher');
    eintrag.konto = start.konto; chronikSchreiben(eintrag);
    try {
      const antwort = await api.bauErgebnis(this.partie, ergebnis);
      chronikSchreiben({ ...eintrag, muenzen: antwort.muenzen });
      return antwort.muenzen === 0 ? t('broremote.bau.lohn.kontoLeer') : tf('broremote.bau.lohn.konto', { n: antwort.muenzen });
    } catch (f) {
      if (istEndgueltig(f)) chronikErgaenzen(this.partie, { abgelehnt: true });
      return t('broremote.bau.lohn.ohneKonto');
    }
  }
}
export { bauAbzeichen };
