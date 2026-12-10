/**
 * Tarnname am Tisch (Robin, 10.12.2026; Server: tarnname.ts).
 *
 * Nur für Admins: Mit Häkchen heißt man am Tisch wie einer der Bots — an jedem
 * Tisch ein anderer Name — oder wie ein Name aus der eigenen Liste. Ob man
 * Admin ist, weiß nur der Server; antwortet er auf die Abfrage nicht mit einem
 * Stand (403 für alle anderen), bleibt der Abschnitt einfach weg.
 */

import { useEffect, useState } from 'react';

import { api } from '../api';

export function TarnnameAbschnitt(): React.JSX.Element | null {
  const [stand, setStand] = useState<{ an: boolean; eigene: string[] } | null>(null);
  const [text, setText] = useState('');
  const [meldung, setMeldung] = useState('');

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
    setStand(neu);
    setMeldung('');
    api.tarnnameSetzen(neu).then((s) => {
      setStand(s);
      setText(s.eigene.join('\n'));
      setMeldung('Gespeichert. Gilt ab dem nächsten Tisch.');
    }).catch(() => setMeldung('Speichern ging nicht, bitte noch einmal.'));
  };
  const eigeneAusText = (): string[] => text.split('\n').map((z) => z.trim()).filter(Boolean);

  return (
    <section className="hb-blk">
      <h2 className="hb-ab">Admin: Tarnname</h2>
      <div className="hb-karte hb-einst-karte">
        <label className="hb-klein hb-ohne-rand" style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={stand.an}
            onChange={(e) => speichern({ an: e.target.checked, eigene: eigeneAusText() })}
            style={{ width: 24, height: 24, flex: 'none' }}
          />
          <span>Am Tisch mit zufälligem Namen spielen</span>
        </label>
        <p className="hb-klein hb-ohne-rand">
          Die Mitspieler sehen dann einen Namen wie bei den Bots, an jedem Tisch einen anderen, und kein Profilbild. Ranglisten und Freunde sehen weiter deinen echten Namen.
        </p>
        <label className="hb-klein hb-ohne-rand" htmlFor="tarnname-liste">
          Eigene Namen (einer pro Zeile, leer = Bot-Namen)
        </label>
        <textarea
          id="tarnname-liste"
          rows={4}
          value={text}
          maxLength={600}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            const eigene = eigeneAusText();
            if (eigene.join('\n') !== stand.eigene.join('\n')) speichern({ an: stand.an, eigene });
          }}
          placeholder={'zum Beispiel\nkartenhai\nSchnitzel99'}
          style={{ width: '100%', boxSizing: 'border-box', fontSize: '1rem', padding: 10, borderRadius: 10, fontFamily: 'inherit' }}
        />
        {meldung && <p className="hb-klein hb-ohne-rand" role="status">{meldung}</p>}
      </div>
    </section>
  );
}
