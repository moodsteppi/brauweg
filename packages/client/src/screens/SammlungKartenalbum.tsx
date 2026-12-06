import { useEffect, useState } from 'react';
import { KATALOG } from '@brauweg/game-tafelrunde';
import { api } from '../api';
import { t } from '../i18n';
import { kartenBild } from '../figuren3d/grafik-neu';
import { KARTE } from '../minispiele/dreckbro/Brett';
import { CHARAKTERE } from '../minispiele/feldherr/kern.js';
import { SammlungSeite } from '../minispiele/mememory/SammlungSeite';
import { FARBZEICHEN, rangName } from '../minispiele/partykiste/sicht';

function MememoryAlbum() {
  const [katalog, setKatalog] = useState<Awaited<ReturnType<typeof api.mememoryMotive>>>();
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);
  useEffect(() => {
    let aktiv = true;
    setFehler(false);
    api.mememoryMotive().then(k => { if (aktiv) setKatalog(k); }).catch(() => { if (aktiv) setFehler(true); });
    return () => { aktiv = false; };
  }, [versuch]);
  if (fehler) return <p role="alert">{t('sammlung.ladeFehler')} <button onClick={() => setVersuch(n => n + 1)}>{t('sammlung.erneut')}</button></p>;
  if (!katalog) return <p role="status">{t('sammlung.laedt')}</p>;
  return <SammlungSeite grund={katalog.grund} hochgeladen={katalog.hochgeladen} namen={katalog.namen} />;
}

export default function SammlungKartenalbum({ spiel }: { spiel: string }) {
  if (spiel === 'mememory') return <MememoryAlbum />;
  if (spiel === 'feldherr') return <>{CHARAKTERE.map(c => <section key={c.id}><h3>{c.nm}</h3>
    <div className="sam-albumraster">{c.karten.map(k => <article key={k.id}><strong>{k.nm}</strong><p>{k.satz}</p></article>)}</div>
  </section>)}</>;
  if (spiel === 'partykiste') return <div className="sam-albumraster ist-spielblatt">{FARBZEICHEN.flatMap((farbe, i) =>
    Array.from({length: 13}, (_, r) => <div key={farbe + r} className="sam-partykarte" data-rot={i < 2}>{rangName(r + 2)} {farbe}</div>))}</div>;
  const motive = spiel === 'dreckbro'
    ? Object.entries(KARTE).map(([id,k]) => ({ name:k.name, bild:'/kartentisch/dreckbro/karte-' + id + '.webp', text:k.text }))
    : spiel === 'tafelrunde' ? KATALOG.map(k => ({ name:k.name, bild:kartenBild(k.id), text:'' }))
    : ['Krone','Anker','Diamant','Joker'].map(name => ({ name, bild:'/kartentisch/brobluff/motiv-' + name.toLowerCase() + '.webp', text:'' }));
  return <div className="sam-albumraster">{motive.map(k => <figure key={k.name}>
    {k.bild && <img loading="lazy" src={k.bild} alt="" />}
    <figcaption><strong>{k.name}</strong>{k.text && <p>{k.text}</p>}</figcaption>
  </figure>)}</div>;
}
