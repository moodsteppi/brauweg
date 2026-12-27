import { api } from '../../api';

/**
 * Darf „Ein Handy für alle" ohne Anmeldung angeboten werden? Der Weg braucht
 * keinen Server, die Freigabe des Spiels steht aber dort (`/api/games`, ohne
 * Konto lesbar). Ohne Netz gilt die letzte Antwort; ein Gerät, das noch nie
 * eine hatte, weiß es nicht — sonst stünde das Spiel in der Produktion offline
 * da, bevor es freigegeben ist.
 */
const MERKER = 'brauweg.tabro.frei';

export async function geraetFrei(): Promise<'ja' | 'nein' | 'unbekannt'> {
  try {
    const frei = (await api.games()).some((s) => s.id === 'tabro' && s.availability === 'playable');
    try { localStorage.setItem(MERKER, frei ? 'ja' : 'nein'); } catch { /* dann eben nur für jetzt */ }
    return frei ? 'ja' : 'nein';
  } catch {
    try {
      const alt = localStorage.getItem(MERKER);
      return alt === 'ja' || alt === 'nein' ? alt : 'unbekannt';
    } catch { return 'unbekannt'; }
  }
}
