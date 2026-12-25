import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { KATALOG } from '@brauweg/game-tafelrunde';
import { api } from '../api';
import { t } from '../i18n';
import { kartenBild } from '../figuren3d/grafik-neu';
import { KARTE } from '../minispiele/dreckbro/Brett';
import { motivBildPfad } from '../minispiele/mememory/bildpfad';
import { SammlungSeite } from '../minispiele/mememory/SammlungSeite';
import { Vorschlagskasten } from '../minispiele/mememory/Vorschlagskasten';
import { FARBZEICHEN, rangName } from '../minispiele/partykiste/sicht';
import { Fehler, Laedt } from './Zustand';

function MememoryAlbum({ istAufsicht }: { istAufsicht: boolean }) {
  /*
   * „Meme hochladen" (06.12.2026) oeffnet den vorhandenen Vorschlagskasten
   * (docs/MEMEMORY-VORSCHLAGSKASTEN.md) — derselbe Weg wie im Mememory-Menue,
   * nur ohne Umweg dorthin. Freigeben bleibt Sache der Aufsicht.
   */
  const [kasten, setKasten] = useState(false);
  const [katalog, setKatalog] = useState<Awaited<ReturnType<typeof api.mememoryMotive>>>();
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);
  useEffect(() => {
    let aktiv = true;
    setFehler(false);
    api.mememoryMotive().then(k => { if (aktiv) setKatalog(k); }).catch(() => { if (aktiv) setFehler(true); });
    return () => { aktiv = false; };
  }, [versuch]);
  if (fehler) return <Fehler text={t('sammlung.ladeFehler')} knopf={t('sammlung.erneut')} onKnopf={() => setVersuch(n => n + 1)} />;
  if (!katalog) return <Laedt text={t('sammlung.laedt')} />;
  return <>
    <button type="button" className="hb-kn is-gold sam-hochladen" onClick={() => setKasten(true)}>{t('sammlung.memeHochladen')}</button>
    <SammlungSeite grund={katalog.grund} hochgeladen={katalog.hochgeladen} namen={katalog.namen} />
    {/* An `body` und nicht hier: Die Reiter der Startseite schieben sich mit
        `transform`, und darin wird `position: fixed` zum Kasten des Reiters —
        der Kasten lag beim ersten Versuch drei Bildschirme weit links. */}
    {kasten && createPortal(<Vorschlagskasten istAufsicht={istAufsicht} onFertig={() => setKasten(false)} />, document.body)}
  </>;
}

export default function SammlungKartenalbum({ spiel, istAufsicht = false }: { spiel: string; istAufsicht?: boolean }) {
  if (spiel === 'mememory') return <MememoryAlbum istAufsicht={istAufsicht} />;
  // Feldherr stand hier bis zum 06.12.2026: Dort gibt es nichts zu sammeln,
  // und das Album zeigte nur die Kartentexte des Regelwerks.
  if (spiel === 'partykiste') return <div className="sam-albumraster ist-spielblatt">{FARBZEICHEN.flatMap((farbe, i) =>
    Array.from({length: 13}, (_, r) => <div key={farbe + r} className="sam-partykarte" data-rot={i < 2}>{rangName(r + 2)} {farbe}</div>))}</div>;
  const motive = bildMotive(spiel);
  return <div className="sam-albumraster">{motive.map(k => <figure key={k.name}>
    {k.bild && <img loading="lazy" src={k.bild} alt="" />}
    <figcaption><strong>{k.name}</strong>{k.text && <p>{k.text}</p>}</figcaption>
  </figure>)}</div>;
}

function bildMotive(spiel: string): { name: string; bild: string | null; text: string }[] {
  return spiel === 'dreckbro'
    ? Object.entries(KARTE).map(([id,k]) => ({ name:k.name, bild:'/kartentisch/dreckbro/karte-' + id + '.webp', text:k.text }))
    : spiel === 'tafelrunde' ? KATALOG.map(k => ({ name:k.name, bild:kartenBild(k.id), text:'' }))
    : ['krone','anker','diamant','joker'].map(id => ({ name:t(`sammlung.brobluff.${id}`), bild:'/kartentisch/brobluff/motiv-' + id + '.webp', text:'' }));
}

/**
 * Die drei Gurt-Memes des Spielers — die Mememory-Kachel im Reiter „Alle".
 *
 * Leere Faecher zeigen den Kartenruecken: Drei Plaetze sind die Form des Gurts,
 * und ein frisches Konto soll sehen, dass da Karten hineingehoeren. Bis zum
 * 23.12.2026 standen dort dunkle Felder — das sah aus wie Bilder, die nicht laden.
 * Solange die Antwort fehlt, bleiben sie dunkel, sonst blitzte bei jedem Besuch
 * kurz der Ruecken auf, bevor die eigenen Memes kommen.
 */
function GurtVorschau() {
  const [gurt, setGurt] = useState<string[] | null>(null);
  useEffect(() => {
    let aktiv = true;
    api.mememorySammlung().then(a => { if (aktiv) setGurt(a.gurt); }).catch(() => { if (aktiv) setGurt([]); });
    return () => { aktiv = false; };
  }, []);
  return <span className="sam-albumvorschau ist-gurt">{[0, 1, 2].map(i => {
    const kennung = gurt?.[i];
    const bild = kennung ? motivBildPfad(kennung) : gurt && '/mememory/karte-ruecken.webp';
    return <span key={i} className={`sam-vorschaufach${kennung ? '' : ' ist-leer'}`}>{bild && <img loading="lazy" src={bild} alt="" />}</span>;
  })}</span>;
}

/**
 * Kompakte Vorschau eines Album-Spiels fuer den Reiter „Alle" (06.12.2026):
 * ein Blick auf das, was im eigenen Reiter wartet, statt eines Knopfs
 * „Karten ansehen". Antippen fuehrt dorthin (SammlungNeu).
 */
export function AlbumVorschau({ spiel }: { spiel: string }) {
  if (spiel === 'mememory') return <GurtVorschau />;
  if (spiel === 'partykiste') return <span className="sam-albumvorschau ist-spielblatt">{[[12, 0], [11, 1], [10, 2]].map(([r, f]) =>
    <span key={r} className="sam-partykarte" data-rot={f! < 2}>{rangName(r! + 2)} {FARBZEICHEN[f!]}</span>)}</span>;
  return <span className="sam-albumvorschau">{bildMotive(spiel).slice(0, 3).map(k =>
    <span key={k.name} className="sam-vorschaufach">{k.bild && <img loading="lazy" src={k.bild} alt="" />}</span>)}</span>;
}
