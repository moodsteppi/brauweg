import { useEffect, useRef, useState } from 'react';

import { api, gruppeApi, type ChatMessage, type GruppenAbruf, type GruppenFreund, type Me } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { figurVonSkin } from '../spind/skin';
import { portraitVon } from '../startseite/lobby';

/**
 * Die Freundesleiste rechts im Querformat am PC (Robin, 09.12.2026, Entwurf
 * „1-start“ unter entwuerfe/pc-client): Freunde und Clan mit Status, darunter
 * der Clanchat. Am Handy gibt es sie nicht — dort sind Freunde eine eigene
 * Seite auf dem Start.
 *
 * Gefragt wird über denselben Abruf wie auf dem Start (`/gruppe`), aber nur
 * alle 10 Sekunden: Der Start fragt ohnehin alle 2 Sekunden, und der Abruf ist
 * zugleich das Lebenszeichen für „online“ — die Leiste darf das nicht
 * verdoppeln. Einen eigenen Zustand für „im Spiel · Kartrennen“ gibt der
 * Server noch nicht her; die Leiste zeigt, was er weiß.
 */
const TAKT_MS = 10_000;
const CHAT_TAKT_MS = 4_000;

type Ansicht = 'freunde' | 'chat';

function statusVon(f: GruppenFreund): string {
  if (f.mitMir) return t('pc-client.status.mitDir');
  if (!f.online) return t('pc-client.status.offline');
  return f.inGruppe && f.gruppengroesse > 1 ? t('pc-client.status.gruppe') : t('pc-client.status.online');
}

/** Online zuerst, darin nach Name — wie in jeder Freundesliste. */
function sortiert(liste: readonly GruppenFreund[]): GruppenFreund[] {
  return [...liste].sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
}

function Freund({ f, eingeladen, onEinladen }: { f: GruppenFreund; eingeladen: boolean; onEinladen: () => void }): React.JSX.Element {
  const kannEinladen = f.online && !f.mitMir;
  return (
    <li className={`pcf-freund${f.online ? ' is-online' : ''}`}>
      <span className="pcf-bild">
        <img src={portraitVon(figurVonSkin(f.skin))} alt="" draggable={false} />
        <i aria-hidden="true" />
      </span>
      <span className="pcf-wer">
        <b>{f.name}</b>
        <small>{statusVon(f)}</small>
      </span>
      {kannEinladen && (
        <button type="button" className="pcf-einladen" disabled={eingeladen} onClick={onEinladen}>
          {eingeladen ? t('pc-client.eingeladen') : t('pc-client.einladen')}
        </button>
      )}
    </li>
  );
}

function Liste({ titel, leute, eingeladen, onEinladen }: {
  titel: string;
  leute: readonly GruppenFreund[];
  eingeladen: ReadonlySet<string>;
  onEinladen: (id: string) => void;
}): React.JSX.Element {
  const online = leute.filter((f) => f.online).length;
  return (
    <section className="pcf-gruppe">
      <h3>
        <span>{titel}</span>
        <span className="pcf-zahl">{tf('pc-client.online', { n: online })}</span>
      </h3>
      <ul>
        {sortiert(leute).map((f) => (
          <Freund key={f.id} f={f} eingeladen={eingeladen.has(f.id)} onEinladen={() => onEinladen(f.id)} />
        ))}
      </ul>
    </section>
  );
}

function Clanchat({ me, clubId }: { me: Me; clubId: string }): React.JSX.Element {
  const [zeilen, setZeilen] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const unten = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let lebt = true;
    let uhr: number | undefined;
    let letzte: string | undefined;
    const runde = async (): Promise<void> => {
      try {
        const { messages } = await api.clubMessages(clubId, letzte);
        if (!lebt) return;
        if (messages.length > 0) {
          letzte = messages[messages.length - 1]!.createdAt;
          setZeilen((alt) => {
            const da = new Set(alt.map((m) => m.id));
            return [...alt, ...messages.filter((m) => !da.has(m.id))].slice(-80);
          });
        }
      } catch {
        // Netzaussetzer: beim nächsten Takt wieder.
      }
      if (lebt) uhr = window.setTimeout(() => void runde(), CHAT_TAKT_MS);
    };
    void runde();
    return () => {
      lebt = false;
      window.clearTimeout(uhr);
    };
  }, [clubId]);

  useEffect(() => {
    unten.current?.scrollIntoView({ block: 'end' });
  }, [zeilen.length]);

  const senden = async (): Promise<void> => {
    const body = text.trim();
    if (!body) return;
    setText('');
    try {
      const neu = await api.postClubMessage(clubId, body);
      setZeilen((alt) => (alt.some((m) => m.id === neu.id) ? alt : [...alt, neu]));
    } catch {
      setText(body); // nichts stumm verwerfen
    }
  };

  return (
    <div className="pcf-chat">
      <div className="pcf-zeilen">
        {zeilen.length === 0 && <p className="pcf-leer">{t('pc-client.chatLeer')}</p>}
        {zeilen.map((m) =>
          m.deleted || !m.body ? null : (
            <p key={m.id} className={m.kind === 'system' ? 'is-system' : m.accountId === me.id ? 'is-ich' : undefined}>
              {m.displayName && <b>{m.displayName}: </b>}
              {m.body}
            </p>
          ),
        )}
        <div ref={unten} />
      </div>
      <form
        className="pcf-eingabe"
        onSubmit={(e) => {
          e.preventDefault();
          void senden();
        }}
      >
        <input value={text} maxLength={500} placeholder={t('pc-client.nachricht')} onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={!text.trim()}>{t('pc-client.senden')}</button>
      </form>
    </div>
  );
}

export function PcFreundesleiste({ me }: { me: Me }): React.JSX.Element {
  const [abruf, setAbruf] = useState<GruppenAbruf | null>(null);
  const [ansicht, setAnsicht] = useState<Ansicht>('freunde');
  const [eingeladen, setEingeladen] = useState<ReadonlySet<string>>(new Set());
  const clubId = me.clubs[0]?.id ?? null;

  useEffect(() => {
    let lebt = true;
    let uhr: number | undefined;
    const runde = async (): Promise<void> => {
      try {
        const a = await gruppeApi.abruf();
        if (lebt) setAbruf(a);
      } catch {
        // Ohne Gruppe-Dienst (älterer Server): Die Leiste bleibt leer, das Spiel geht weiter.
      }
      if (lebt) uhr = window.setTimeout(() => void runde(), TAKT_MS);
    };
    void runde();
    return () => {
      lebt = false;
      window.clearTimeout(uhr);
    };
  }, []);

  const einladen = (id: string): void => {
    setEingeladen((alt) => new Set([...alt, id]));
    gruppeApi
      .einladen(id)
      .then(setAbruf)
      .catch(() =>
        setEingeladen((alt) => {
          const neu = new Set(alt);
          neu.delete(id);
          return neu;
        }),
      );
  };

  const freunde = abruf?.freunde ?? [];
  const clan = abruf?.clan ?? null;

  return (
    <aside className="pcf" aria-label={t('pc-client.leiste')}>
      <div className="pcf-oben">
        {ansicht === 'freunde' ? (
          <>
            {freunde.length > 0 ? (
              <Liste titel={t('pc-client.freunde')} leute={freunde} eingeladen={eingeladen} onEinladen={einladen} />
            ) : (
              abruf && <p className="pcf-leer">{t('pc-client.keineFreunde')}</p>
            )}
            {clan && clan.mitglieder.length > 0 && (
              <Liste titel={clan.name} leute={clan.mitglieder} eingeladen={eingeladen} onEinladen={einladen} />
            )}
          </>
        ) : clubId ? (
          <Clanchat me={me} clubId={clubId} />
        ) : (
          <p className="pcf-leer">{t('pc-client.keinClan')}</p>
        )}
      </div>
      <nav className="pcf-reiter">
        {(['freunde', 'chat'] as const).map((a) => (
          <button key={a} type="button" className={ansicht === a ? 'is-an' : undefined} aria-pressed={ansicht === a} onClick={() => setAnsicht(a)}>
            {a === 'freunde' ? t('pc-client.freunde') : t('pc-client.clanchat')}
          </button>
        ))}
      </nav>
    </aside>
  );
}
