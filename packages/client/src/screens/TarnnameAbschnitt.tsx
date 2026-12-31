/**
 * Tarnname (Robin, 10.12.2026; Server: tarnname.ts).
 *
 * Nur für Admins: Mit Häkchen heißt das Konto ÜBERALL anders — am Tisch, in
 * der Gruppe, bei Freunden, in Ranglisten und unten in der eigenen Anzeige —,
 * und das Profilbild ist weg. So lassen sich Videos unter anderem Namen
 * aufnehmen. Der Name ist der erste freie aus der eigenen Liste, sonst ein
 * Bot-Name, fest je Konto.
 *
 * Ob man Admin ist, weiß nur der Server; antwortet er auf die Abfrage nicht
 * mit einem Stand (403 für alle anderen), bleibt der Abschnitt einfach weg.
 *
 * Nach einer Änderung lädt die App neu: Der Name steckt in vielen
 * zwischengespeicherten Ansichten (Konto, Gruppe, Freunde), und ein halb
 * getarnter Bildschirm wäre bei einer Aufnahme schlimmer als ein kurzes Laden.
 */

import { useEffect, useState } from 'react';

import { ApiError, api } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';

type Stand = { an: boolean; eigene: string[]; name: string };

export function TarnnameAbschnitt({ neuLaden = () => window.location.reload() }: { neuLaden?: () => void } = {}): React.JSX.Element | null {
  const [stand, setStand] = useState<Stand | null>(null);
  const [text, setText] = useState('');
  const [meldung, setMeldung] = useState('');
  const [laeuft, setLaeuft] = useState(false);

  useEffect(() => {
    let aktiv = true;
    api.tarnname().then((s) => {
      if (!aktiv) return;
      setStand(s);
      setText(s.eigene.join('\n'));
    }).catch(() => undefined);
    return () => { aktiv = false; };
  }, []);

  if (!stand) return null;

  const speichern = (neu: { an: boolean; eigene: string[] }): void => {
    setLaeuft(true);
    setMeldung('');
    api.tarnnameSetzen(neu).then((s) => {
      setStand(s);
      setText(s.eigene.join('\n'));
      if (s.name !== stand.name) {
        setMeldung(tf('tarnname.umbenannt', { name: s.name }));
        window.setTimeout(neuLaden, 900);
      } else {
        setMeldung(t('tarnname.gespeichert'));
        setLaeuft(false);
      }
    }).catch((e: unknown) => {
      setMeldung(e instanceof ApiError ? t(e.messageKey) : t('tarnname.fehler'));
      setLaeuft(false);
    });
  };
  const eigeneAusText = (): string[] => text.split('\n').map((z) => z.trim()).filter(Boolean);

  return (
    <section className="hb-blk">
      <h2 className="hb-ab">{t('tarnname.titel')}</h2>
      <div className="hb-karte hb-einst-karte">
        <label className="hb-klein hb-ohne-rand" style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={stand.an}
            disabled={laeuft}
            onChange={(e) => speichern({ an: e.target.checked, eigene: eigeneAusText() })}
            style={{ width: 24, height: 24, flex: 'none' }}
          />
          <span>{stand.an ? tf('tarnname.schalterAn', { name: stand.name }) : t('tarnname.schalter')}</span>
        </label>
        <p className="hb-klein hb-ohne-rand">
          {t('tarnname.text')}
        </p>
        <label className="hb-klein hb-ohne-rand" htmlFor="tarnname-liste">
          {t('tarnname.liste')}
        </label>
        <textarea
          id="tarnname-liste"
          rows={4}
          value={text}
          maxLength={600}
          disabled={laeuft}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            const eigene = eigeneAusText();
            if (eigene.join('\n') !== stand.eigene.join('\n')) speichern({ an: stand.an, eigene });
          }}
          placeholder={t('tarnname.beispiel')}
          style={{ width: '100%', boxSizing: 'border-box', fontSize: '1rem', padding: 10, borderRadius: 10, fontFamily: 'inherit' }}
        />
        {meldung && <p className="hb-klein hb-ohne-rand" role="status">{meldung}</p>}
      </div>
    </section>
  );
}
