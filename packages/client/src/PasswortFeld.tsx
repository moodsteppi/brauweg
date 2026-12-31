import { useState } from 'react';

import { t } from './i18n';

/**
 * Ein Passwortfeld mit Auge zum Anzeigen (Tom, 01.12.2026: „bei Anmelden und
 * Account erstellen sich das Passwort anzeigen können"). Am Handy tippt man
 * sich leicht vertan — besonders bei 12 Zeichen Mindestlänge.
 *
 * Nimmt alle Eigenschaften eines <input> außer `type`; das wechselt das Auge.
 */
export function PasswortFeld(
  props: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>,
): React.JSX.Element {
  const [sichtbar, setSichtbar] = useState(false);
  return (
    <span className="passwort-feld">
      <input {...props} type={sichtbar ? 'text' : 'password'} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
      <button
        type="button"
        className="passwort-auge"
        onClick={() => setSichtbar((s) => !s)}
        aria-label={t(sichtbar ? 'passwort.verbergen' : 'passwort.anzeigen')}
        aria-pressed={sichtbar}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {sichtbar && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </span>
  );
}
