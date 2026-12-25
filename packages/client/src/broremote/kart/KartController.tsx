/**
 * Handy als Lenkrad fürs Kartrennen in BroRemote (KartArena rechnet am Fernseher).
 *
 * Gesendet wird `steuerung` mit x = Lenken (−1 … 1) und den gehaltenen Tasten
 * drift / bremse / item. Wie beim Bau-Controller wiederholt das Handy den Stand
 * alle 150 ms, solange etwas gehalten wird: Der Raum setzt eine Eingabe nach
 * 600 ms ohne Wiederholung zurück (EINGABE_PAUSE_MS), damit ein weggelegtes
 * Handy nicht ewig Vollgas lenkt.
 *
 * Lenken per Joystick (Standard seit 08.12.2026), Pfeiltasten oder Neigen wie im Online-Rennen
 * (Lenkrad quer halten); die Wahl merkt sich das Gerät (lenkartLaden).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Aktion, KartPrivat, Taste } from '@brauweg/broremote-kern';

import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { ItemBild } from '../../minispiele/kart/ItemBild';
import { ITEMS, type Item } from '../../minispiele/kart/items';
import { type Lenkart, Lenkknauf, lenkartLaden, lenkartWaehlen } from '../../minispiele/kart/Rennbild';

const WIEDERHOLEN_MS = 150;

type Halten = { links: boolean; rechts: boolean; drift: boolean; bremse: boolean; item: boolean };
const NICHTS: Halten = { links: false, rechts: false, drift: false, bremse: false, item: false };

export function KartController({ kart, senden }: { kart: KartPrivat; senden: (a: Aktion) => void }): React.JSX.Element {
  const [lenkart, setLenkart] = useState<Lenkart>(lenkartLaden);
  const halten = useRef<Halten>({ ...NICHTS });
  const neigung = useRef(0);
  const knauf = useRef(0);
  const [gedrueckt, setGedrueckt] = useState<Halten>({ ...NICHTS });
  const zuletzt = useRef('');

  const stand = useCallback((): Aktion => {
    const h = halten.current;
    const taste = (h.rechts ? 1 : 0) - (h.links ? 1 : 0);
    const x = taste !== 0 ? taste : lenkart === 'neigen' ? Math.round(neigung.current * 100) / 100 : lenkart === 'joystick' ? Math.round(knauf.current * 100) / 100 : 0;
    const tasten: Taste[] = [];
    if (h.drift) tasten.push('drift');
    if (h.bremse) tasten.push('bremse');
    if (h.item) tasten.push('item');
    return { art: 'steuerung', x, y: 0, tasten };
  }, [lenkart]);

  // Sofort senden, wenn sich etwas ändert; sonst alle 150 ms wiederholen, solange etwas wirkt.
  const schicken = useCallback(() => {
    const a = stand();
    const text = JSON.stringify(a);
    const ruhig = a.art === 'steuerung' && a.x === 0 && a.tasten.length === 0;
    // Ruhe einmal melden, dann schweigen; alles andere wird wiederholt.
    if (text === zuletzt.current && ruhig) return;
    zuletzt.current = text;
    senden(a);
  }, [stand, senden]);
  useEffect(() => {
    const takt = setInterval(schicken, WIEDERHOLEN_MS);
    return () => clearInterval(takt);
  }, [schicken]);

  // Neigen: quer gehalten wie ein Lenkrad (beta), hochkant über gamma — dieselbe Rechnung wie Rennbild.
  useEffect(() => {
    if (lenkart !== 'neigen') return;
    const bei = (e: DeviceOrientationEvent): void => {
      const quer = window.matchMedia?.('(orientation: landscape)').matches;
      const winkelLage = screen.orientation?.angle ?? 90;
      const winkel = (quer ? (winkelLage === 270 ? -1 : 1) * (e.beta ?? 0) : e.gamma) ?? 0;
      const tot = Math.abs(winkel) < 3 ? 0 : winkel - Math.sign(winkel) * 3;
      neigung.current = Math.max(-1, Math.min(1, tot / 25));
    };
    window.addEventListener('deviceorientation', bei);
    return () => window.removeEventListener('deviceorientation', bei);
  }, [lenkart]);

  // Im Hintergrund oder beim Verlassen nichts mehr halten.
  useEffect(() => {
    const los = (): void => {
      halten.current = { ...NICHTS };
      setGedrueckt({ ...NICHTS });
      senden({ art: 'reset' });
    };
    const sicht = (): void => {
      if (document.hidden) los();
    };
    window.addEventListener('blur', los);
    document.addEventListener('visibilitychange', sicht);
    return () => {
      window.removeEventListener('blur', los);
      document.removeEventListener('visibilitychange', sicht);
    };
  }, [senden]);

  const knopf = (was: keyof Halten, an: boolean): void => {
    if (halten.current[was] === an) return;
    halten.current = { ...halten.current, [was]: an };
    setGedrueckt(halten.current);
    schicken();
  };
  const griff = (was: keyof Halten) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      knopf(was, true);
    },
    onPointerUp: () => knopf(was, false),
    onPointerCancel: () => knopf(was, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    'aria-pressed': gedrueckt[was],
  });

  const item = kart.item && kart.item !== 'kreisel' && (ITEMS as readonly string[]).includes(kart.item) ? (kart.item as Item) : null;
  const kopf =
    kart.phase === 'countdown'
      ? kart.countdown > 0
        ? tf('broremote.kart.start', { n: kart.countdown })
        : t('broremote.kart.los')
      : kart.phase === 'ende'
        ? kart.gewonnen
          ? t('broremote.bau.gewonnen')
          : tf('broremote.kart.platz', { n: kart.platz, von: kart.spielerzahl })
        : kart.phase === 'ziel'
          ? tf('broremote.kart.imZiel', { n: kart.platz })
          : `${tf('broremote.bau.platz', { n: kart.platz })} · ${tf('broremote.kart.runde', { n: kart.runde, von: kart.runden })}`;

  const gross: React.CSSProperties = { touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', borderRadius: 22, border: '3px solid rgba(255,255,255,0.25)', font: '900 22px Nunito, sans-serif', color: '#fff' };
  const an = (x: boolean, farbe: string): React.CSSProperties => ({ ...gross, background: x ? farbe : 'rgba(30,36,60,0.85)', transform: x ? 'scale(0.96)' : undefined });
  return (
    <div className="br-kartcontroller" style={{ display: 'grid', gap: 12, userSelect: 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <strong style={{ font: '900 22px Nunito, sans-serif' }} role="status">
          {kopf}
        </strong>
        <span style={{ minWidth: 56, minHeight: 56, display: 'grid', placeItems: 'center', borderRadius: 16, background: 'rgba(30,36,60,0.85)' }} aria-label={item ? tf('broremote.kart.item', { name: t(`kart.item.${item}`) }) : kart.item === 'kreisel' ? t('broremote.kart.kreisel') : t('broremote.kart.keinItem')}>
          {item ? <ItemBild item={item} gross={44} /> : kart.item === 'kreisel' ? '🌀' : '·'}
        </span>
      </div>
      <div className="br-modus" role="group" aria-label={t('kart.lenken')}>
        {(['joystick', 'tasten', 'neigen'] as const).map((a) => (
          <button key={a} type="button" aria-pressed={lenkart === a} onClick={() => void lenkartWaehlen(a).then(setLenkart)}>
            {a === 'joystick' ? '🕹️' : a === 'tasten' ? '◀ ▶' : '📱'} {t(`kart.lenken.${a}`)}
          </button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {lenkart === 'tasten' ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button type="button" aria-label={t('broremote.steuer.links')} style={{ ...an(gedrueckt.links, '#2f6fd0'), minHeight: 150, fontSize: 44 }} {...griff('links')}>
              ◀
            </button>
            <button type="button" aria-label={t('broremote.steuer.rechts')} style={{ ...an(gedrueckt.rechts, '#2f6fd0'), minHeight: 150, fontSize: 44 }} {...griff('rechts')}>
              ▶
            </button>
          </div>
        ) : lenkart === 'joystick' ? (
          <div style={{ display: 'grid', placeItems: 'center', minHeight: 150, background: '#1e243c', borderRadius: 16 }}>
            <Lenkknauf
              gross={140}
              onWert={(w) => {
                // Sofort senden nur bei spürbarer Änderung (Zwanzigstel): Jede Fingerbewegung einzeln wären 60 Nachrichten je Sekunde.
                const vorher = Math.round(knauf.current * 20);
                knauf.current = w;
                if (Math.round(w * 20) !== vorher) schicken();
              }}
            />
          </div>
        ) : (
          <p className="br-leise" style={{ alignSelf: 'center', margin: 0 }}>
            {t('broremote.kart.kippen')}
          </p>
        )}
        <button type="button" style={{ ...an(gedrueckt.drift, '#e08a1e'), minHeight: 150, background: gedrueckt.drift ? '#e08a1e' : 'linear-gradient(#ffd25a,#e0a21e)', color: '#5a3500' }} {...griff('drift')}>
          DRIFT
          <small style={{ display: 'block', font: '700 12px Nunito, sans-serif' }}>{t('broremote.kart.driftHilfe')}</small>
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <button type="button" style={{ ...an(gedrueckt.bremse, '#8c2a1a'), minHeight: 70 }} {...griff('bremse')}>
          {t('broremote.kart.bremse')}
        </button>
        <button type="button" disabled={!item && kart.item !== 'kreisel'} style={{ ...an(gedrueckt.item, '#16a3a3'), minHeight: 70, opacity: item || kart.item === 'kreisel' ? 1 : 0.5 }} {...griff('item')}>
          Item
          <small style={{ display: 'block', font: '700 12px Nunito, sans-serif' }}>{t('broremote.kart.itemHilfe')}</small>
        </button>
      </div>
    </div>
  );
}
