import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { BroIcon } from './BroIcon';
import type { Status, Verbindungswerte } from './transport';

export function Verbindungsanzeige({ status, werte, art, lokalHost = false }: { status: Status; werte: Verbindungswerte; art: 'relay' | 'lan'; lokalHost?: boolean }): React.JSX.Element {
  const online = status === 'verbunden';
  const ping = online ? werte.ping : null;
  const stufe = !online ? 'wartet' : lokalHost ? 'gut' : ping === null ? 'wartet' : ping > 200 ? 'langsam' : ping > 100 || werte.schwankung > 80 ? 'wechselnd' : 'gut';
  const text = !online ? status === 'beendet' ? t('broremote.ping.getrennt') : status === 'wiederverbinden' ? t('broremote.ping.erneut') : t('broremote.ping.verbinde') : lokalHost ? t('broremote.ping.lokal') : ping === null ? t('broremote.ping.messe') : `${ping} ms`;
  const beschreibung = !online ? werte.versuch ? tf('broremote.ping.versuch', { n: werte.versuch }) : t('broremote.ping.verbindung') : lokalHost ? t('broremote.ping.geraet') : art === 'lan' ? t('broremote.ping.host') : t('broremote.ping.server');
  return <div className={`br-netz br-netz-${stufe}`} aria-label={`${beschreibung}: ${text}`} title={online && !lokalHost ? t('broremote.ping.titel') : undefined}>
    <BroIcon name="signal" /><div><strong>{text}</strong><small>{beschreibung}{stufe === 'wechselnd' ? ` · ${t('broremote.ping.schwankend')}` : stufe === 'langsam' ? ` · ${t('broremote.ping.verzoegert')}` : ''}</small></div>
  </div>;
}
