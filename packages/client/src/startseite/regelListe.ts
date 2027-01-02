import { t } from '../i18n';
import { regelSchalter } from '../regelschalter';

/**
 * Die Ja/Nein-Regeln eines Regelsatzes mit ihren Namen — eine Liste für das
 * Regel-Blatt und für das Vorschlagsfenster, damit beide dasselbe sagen.
 * „Ohne Neunen“ (Doppelkopf) ist im Regelsatz die Blattwahl `deck`, fühlt sich
 * aber wie ein Schalter an und steht deshalb vorneweg.
 */
export function regelListe(spiel: string, config: Record<string, unknown> | undefined): { key: string; name: string; an: boolean }[] {
  const flags = regelSchalter(config ?? {}).filter(([key]) => t(`regel.${key}`) !== `regel.${key}`);
  return [
    ...(spiel === 'doppelkopf' && config ? [{ key: 'scharf', name: t('sg.regeln.ohneNeunen'), an: config.deck === 'without9' }] : []),
    ...flags.map(([key, value]) => ({ key, name: t(`regel.${key}`), an: value === true })),
    // Schwimmen: die Geberwahl hat keinen `regel.*`-Text im Wörterbuch, darum steht sie hier.
    ...(spiel === 'schwimmen' && config && !flags.some(([key]) => key === 'geberwahl')
      ? [{ key: 'geberwahl', name: t('sg.regeln.geberwahl'), an: config.geberwahl === true }]
      : []),
  ];
}
