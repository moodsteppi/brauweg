import { useEffect, useRef, useState } from 'react';

/**
 * Kopfbild des Neujahrscups, „Drachenparade" (Tom, 27.12.2026, Entwurf 5 von
 * 5): Ein Drache schlängelt sich durch die 2027, der Ritterpinguin reitet mit.
 *
 * Fertig gerechnete Schichten statt eines großen SVG. Im Entwurf bewegten sich
 * rund 120 Einzelteile, jedes Glied für sich — auf älteren iPhones hätte jedes
 * Bild die ganze Zeichnung neu gerastert. Hier wandern elf Bilder, und nur per
 * `transform`/`opacity`. Die Schichten kommen aus `bau/einbau.mjs` im
 * Entwurfsordner „Cup-Design 2027" (außerhalb des Repos).
 *
 * Der Drache liegt teils vor, teils hinter den Ziffern; beide Hälften laufen im
 * selben Takt, sonst risse der Leib an der Naht.
 */
const BILD = '/hub/cup-drache/';

export function CupKopfbild({ aktiv }: { aktiv: boolean }): React.JSX.Element {
  const huelle = useRef<HTMLDivElement>(null);
  const [sichtbar, setSichtbar] = useState(true);
  // Weggerollt steht alles still: Eine Bewegung, die keiner sieht, kostet nur Akku.
  useEffect(() => {
    if (!huelle.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((e) => setSichtbar(e[e.length - 1]?.isIntersecting ?? true));
    io.observe(huelle.current);
    return () => io.disconnect();
  }, []);
  const teil = (datei: string, klasse = ''): React.JSX.Element => (
    <img className={klasse} src={`${BILD}${datei}.webp`} alt="" draggable={false} decoding="async" />
  );
  return (
    <div ref={huelle} className={`cup-bild${aktiv && sichtbar ? ' is-bewegt' : ''}`} aria-hidden="true">
      {teil('grund', 'is-voll')}
      {teil('knall-gold', 'cup-knall is-gold')}
      {teil('knall-rosa', 'cup-knall is-rosa')}
      {teil('knall-minze', 'cup-knall is-minze')}
      {teil('drache-hinten', 'is-voll cup-leib')}
      {teil('ziffern', 'is-voll')}
      {teil('drache-vorn', 'is-voll cup-leib')}
      {teil('pinguin', 'cup-reiter')}
      {teil('drache-kopf', 'cup-drachenkopf')}
      {teil('boeller', 'is-voll')}
      {teil('27-rosa', 'cup-27 is-rosa')}
      {teil('27-minze', 'cup-27 is-minze')}
    </div>
  );
}
