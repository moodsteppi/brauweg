/**
 * /probe/kegeln?fall=menue|spiel|bots|kurz — Pinguin-Kegeln ohne Server und
 * ohne Anmeldung (nur im Dev-Server). `bots` lässt zwei Bots gegeneinander
 * spielen: für Bildschirmfotos und zum fps-Messen.
 */
import { KegelnLokal } from '../../minispiele/kegeln/Lokal';

export function ProbeKegeln(): React.JSX.Element {
  const fall = new URLSearchParams(window.location.search).get('fall') ?? 'menue';
  const zurueck = () => { window.location.href = '/probe/kegeln'; };
  if (fall === 'bots') return <KegelnLokal onBack={zurueck} start={{ spieler: [{ name: 'Kegel-Kurt', bot: 'experte' }, { name: 'Strike-Susi', bot: 'standard' }], durchgaenge: 5 }} />;
  if (fall === 'spiel') return <KegelnLokal onBack={zurueck} start={{ spieler: [{ name: 'Du', bot: null }, { name: 'Kegel-Kurt', bot: 'standard' }], durchgaenge: 10 }} />;
  if (fall === 'kurz') return <KegelnLokal onBack={zurueck} start={{ spieler: [{ name: 'Du', bot: null }], durchgaenge: 5 }} />;
  return <KegelnLokal onBack={zurueck} />;
}
