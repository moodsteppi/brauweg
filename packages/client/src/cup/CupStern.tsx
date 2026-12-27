import { zahl } from '../i18n';
import { tf } from '../i18n/einsetzen';
import './cup-stern.css';

/** Das Boost-Zeichen des Cups als Knallstern („×2"): auf den Karten im Reiter und am gewählten Spiel in der Lobby. */
export function CupStern({ faktor }: { faktor: number }): React.JSX.Element {
  return <span className={`cup-stern${faktor >= 2 ? ' is-doppelt' : ''}`}>{tf('cup.boost.faktor', { f: zahl(faktor) })}</span>;
}
