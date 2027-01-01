/**
 * Welche Figur man selbst ist, solange man Mensch ist. Jeder sucht seine aus; was ein anderer hat, ist gesperrt, Bots nehmen den Rest.
 *
 * Eine einzige Reihe, die man seitlich wischt, egal wie viele es gibt: Der Raum soll ganz auf den Schirm passen, und mit jeder neuen Figur käme sonst
 * Höhe dazu. Die eigene rückt in die Mitte; wo es weitergeht, läuft die Reihe sichtbar aus dem Rand.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import type { AnServer, Lobby } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { merkeSkin } from '../../skin';
import { MenschG } from './Figuren';
import { Symbol } from './Symbole';
import './figurenwahl.css';

/** Bis hierhin (Punkte) gilt die Reihe als am Anschlag: Beim Einrasten bleibt oft ein Bruchteil übrig. */
const ANSCHLAG = 4;

/** Was links und rechts noch aus dem Bild ragt. */
export function ueberstand(r: { scrollLeft: number; clientWidth: number; scrollWidth: number }): { links: boolean; rechts: boolean } {
  return { links: r.scrollLeft > ANSCHLAG, rechts: r.scrollWidth - r.clientWidth - r.scrollLeft > ANSCHLAG };
}

/** Die eigene in die Mitte. Beim ersten Mal ohne Fahrt: Sie soll schon da stehen, wenn die Seite aufgeht. */
function rueckeInsBild(r: HTMLElement, sofort: boolean): void {
  const an = r.querySelector<HTMLElement>('[aria-checked="true"]');
  if (an) r.scrollTo?.({ left: an.offsetLeft - (r.clientWidth - an.offsetWidth) / 2, ...(sofort ? { behavior: 'instant' } : {}) });
}

export function Figurenwahl({ lobby, senden }: { lobby: Lobby; senden: (n: AnServer) => void }): ReactNode {
  const reihe = useRef<HTMLDivElement>(null), stand = useRef(false), [rand, setRand] = useState({ links: false, rechts: false });
  const eigene = lobby.leute.find((p) => p.id === lobby.ich)?.skin;
  const schau = (): void => {
    if (!reihe.current) return;
    const neu = ueberstand(reihe.current);
    setRand((r) => (r.links === neu.links && r.rechts === neu.rechts ? r : neu));
  };
  useLayoutEffect(() => {
    if (reihe.current) rueckeInsBild(reihe.current, !stand.current);
    stand.current = true;
    schau();
  }, [eigene]);
  // Gedreht oder das Fenster gezogen: Die Kacheln sind dann anders breit, und die eigene stünde nicht mehr in der Mitte.
  useEffect(() => {
    if (!reihe.current || typeof ResizeObserver === 'undefined') return;
    const w = new ResizeObserver(() => { if (reihe.current) rueckeInsBild(reihe.current, true); schau(); });
    w.observe(reihe.current);
    return () => w.disconnect();
  }, []);
  // Mit der Maus kann man nicht wischen. Tastatur und Controller laufen von Figur zu Figur, für sie gibt es die Pfeile nicht.
  const blaettere = (hin: -1 | 1): void => { const r = reihe.current; r?.scrollBy({ left: hin * r.clientWidth * 0.7 }); };
  return (
    <section className="sk-figurenwahl" data-links={rand.links || undefined} data-rechts={rand.rechts || undefined}>
      <h2 id="sk-figurenwahl">{t('schuhkarton.figur')}</h2>
      <div className="sk-figurenreihe" role="radiogroup" aria-labelledby="sk-figurenwahl" ref={reihe} onScroll={schau}>
        {SKINS.map((s) => {
          const wer = lobby.leute.find((p) => p.skin === s), meine = wer?.id === lobby.ich, figur = t(`schuhkarton.figur.${s}`), weg = wer !== undefined && !meine;
          return (
            // Gemerkt wird schon das Tippen: Käme jemand zuvor, bliebe es trotzdem der Wunsch fürs nächste Mal.
            <button key={s} type="button" role="radio" aria-checked={meine} disabled={weg} title={figur}
              aria-label={weg ? tf('schuhkarton.figurVergeben', { figur, name: wer.name }) : figur} onClick={() => { merkeSkin(s); if (!meine) senden({ t: 'skin', skin: s }); }}>
              <svg className="sk-figur" viewBox="-46 -158 92 100" aria-hidden="true"><MenschG id={s} /></svg>
              {weg && <small aria-hidden="true">{wer.name}</small>}
            </button>
          );
        })}
      </div>
      {rand.links && <button type="button" className="sk-figurenpfeil" data-hin="links" tabIndex={-1} aria-hidden="true" onClick={() => blaettere(-1)}><Symbol art="zurueck" /></button>}
      {rand.rechts && <button type="button" className="sk-figurenpfeil" data-hin="rechts" tabIndex={-1} aria-hidden="true" onClick={() => blaettere(1)}><Symbol art="zurueck" /></button>}
    </section>
  );
}
