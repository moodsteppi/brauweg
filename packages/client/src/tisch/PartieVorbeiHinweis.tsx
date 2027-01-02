import { useEffect, useRef, useState } from 'react';

import { t } from '../i18n';
import type { PartieVorbei } from '../useTable';
import { useZuruecktaste } from '../zuruecktaste';

import '../screens/hub-neu.css';

/** Damit bedient man den Hinweis. Kart, BroCooked und BroLegends hören am Fenster auf dieselben Tasten. */
const TASTEN: ReadonlySet<string> = new Set(['Enter', ' ', 'Tab']);

/**
 * „Diese Partie ist vorbei" an jedem Tisch, den der Server nicht mehr spielt.
 *
 * Zehn Minuten nach dem Ende und nach jedem Neustart kennt er die Partie nicht
 * mehr. Wer dann zurückkommt, sieht den alten Spielstand oder ein endloses
 * Laden, und kein Zug geht mehr durch. useTable merkt das und meldet es als
 * `brauweg:partie-vorbei`; gehört wird wie beim Kisten- und beim Cup-Hinweis
 * einmal für alle Spiele. Anders als diese bleibt er stehen, bis jemand ihn
 * beantwortet: Von selbst geht es hier nicht weiter.
 */
export function PartieVorbeiHinweis({ onZurueck }: { onZurueck: () => void }): React.JSX.Element | null {
  const [vorbei, setVorbei] = useState<PartieVorbei | null>(null);

  useEffect(() => {
    const hoeren = (e: Event): void => setVorbei((e as CustomEvent<PartieVorbei | null>).detail);
    window.addEventListener('brauweg:partie-vorbei', hoeren);
    return () => window.removeEventListener('brauweg:partie-vorbei', hoeren);
  }, []);

  if (!vorbei) return null;
  return (
    <Hinweis
      vorbei={vorbei}
      onZu={() => {
        setVorbei(null);
        window.dispatchEvent(new Event('brauweg:partie-vorbei-zu'));
      }}
      onZurueck={() => {
        setVorbei(null);
        onZurueck();
      }}
    />
  );
}

function Hinweis({
  vorbei,
  onZu,
  onZurueck,
}: {
  vorbei: PartieVorbei;
  onZu: () => void;
  onZurueck: () => void;
}): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
    return () => {
      if (dialog.open) dialog.close?.();
    };
  }, []);

  /** Escape und die Zurück-Taste. Ohne Spielstand gibt es hinter dem Hinweis nichts zu sehen. */
  const weg = vorbei.mitSicht ? onZu : onZurueck;
  useZuruecktaste(() => {
    weg();
    return true;
  });

  /**
   * Eine Taste gehört dem Hinweis erst, wenn sie hier gedrückt wurde. Wer beim
   * Aufgehen noch eine hält, drückt damit keinen Knopf, und das Loslassen
   * bekommt weiter das Spiel — sonst liefe die Figur danach von selbst.
   */
  const hierGedrueckt = useRef(new Set<string>());

  return (
    <dialog
      ref={ref}
      className="spe spe-schicht"
      aria-labelledby="partie-vorbei-titel"
      onCancel={(e) => {
        e.preventDefault();
        weg();
      }}
      onKeyDown={(e) => {
        if (!TASTEN.has(e.key)) return;
        if (!e.repeat) hierGedrueckt.current.add(e.key);
        if (hierGedrueckt.current.has(e.key)) e.stopPropagation();
        else e.preventDefault();
      }}
      onKeyUp={(e) => {
        if (hierGedrueckt.current.delete(e.key)) e.stopPropagation();
      }}
    >
      <div className="spe-frage">
        <h2 id="partie-vorbei-titel" className="hb-titel">
          {vorbei.status === 'finished' ? t('tisch.vorbei.partie') : t('tisch.vorbei.tisch')}
        </h2>
        <button
          type="button"
          className="hb-kn is-gold is-haupt is-breit"
          data-pad-zurueck={vorbei.mitSicht ? undefined : ''}
          onClick={onZurueck}
        >
          {t('tisch.online.zurSpielauswahl')}
        </button>
        {vorbei.mitSicht && (
          <button type="button" className="hb-leise-knopf" data-pad-zurueck="" onClick={onZu}>
            {t('tisch.schliessen')}
          </button>
        )}
      </div>
    </dialog>
  );
}
