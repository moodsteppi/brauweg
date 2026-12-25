import { Fragment } from 'react';

import { t } from '../../i18n';

/**
 * Ein übersetzter Satz, in dem eine Lücke mehr ist als Text: ein fetter Name, ein Bild, eine Taste. Der Satz bleibt
 * EIN Schlüssel, damit jede Sprache die Lücke dort haben kann, wo sie hingehört — wer um das `<b>` herum
 * Bruchstücke übersetzt, legt die deutsche Wortstellung über jede Sprache.
 */
export function Satz({ text, teile }: { text: string; teile: Readonly<Record<string, React.ReactNode>> }): React.JSX.Element {
  return (
    <>
      {t(text)
        .split(/\{(\w+)\}/)
        .map((stueck, i) => (
          <Fragment key={i}>{i % 2 ? teile[stueck] : stueck}</Fragment>
        ))}
    </>
  );
}
