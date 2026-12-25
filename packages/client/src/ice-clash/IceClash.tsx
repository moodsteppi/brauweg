import { useEffect, useRef, useState } from "react";
import { apiBase, wsUrl } from "../laufzeit";
import { api } from "../api";
import type { Getragen } from "../api";
import { Pinguin } from "../pinguin";
import { spiele } from "../klang";
import { hatText, t } from "../i18n";
import { tf, tn } from "../i18n/einsetzen";
import "./ice.css";
import { EisArena } from "./EisArena";
import type { Stand } from "./sicht";
import { useZuletztMelden } from "../zuletzt";
const farben = ["#4af2dc", "#ffcf63", "#bf9cff", "#ff8da4"];
/** Absage des Servers. `grund` ist ihre Kennung; ohne Text dazu gilt der mitgeschickte Satz. */
function fehlertext(n: { text: string; grund?: string }): string {
  const key = `iceclash.fehler.${n.grund}`;
  return hatText(key) ? t(key) : n.text;
}
export default function IceClash() {
  const [stand, setStand] = useState<Stand | null>(null),
    [avatar, setAvatar] = useState<Getragen>({}),
    [fortsetzen, setFortsetzen] = useState(() => {
      try {
        const z = JSON.parse(sessionStorage.getItem("ice-zugang") ?? "null");
        return z && typeof z.code === "string" && typeof z.token === "string"
          ? z
          : null;
      } catch {
        return null;
      }
    }),
    [name, setName] = useState(
      () => localStorage.getItem("ice-name") ?? t('iceclash.vorgabename'),
    ),
    [code, setCode] = useState(
      () => new URLSearchParams(location.search).get("raum") ?? "",
    ),
    [fehler, setFehler] = useState(""),
    [verbunden, setVerbunden] = useState(false),
    [aktiv, setAktiv] = useState(false),
    [ping, setPing] = useState(0),
    [info, setInfo] = useState(false),
    [kontoGeladen, setKontoGeladen] = useState(false);
  const ws = useRef<WebSocket | null>(null),
    zugang = useRef<{
      code: string;
      token: string;
    } | null>(null),
    start = useRef<Record<string, unknown>>({}),
    beenden = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const senden = (n: unknown) => {
    if (ws.current?.readyState === WebSocket.OPEN)
      ws.current.send(JSON.stringify(n));
  };
  function verbinden() {
    if (beenden.current) return;
    const w = new WebSocket(wsUrl().replace(/\/ws$/, "/ws/ice"));
    ws.current = w;
    w.onopen = () => {
      setVerbunden(true);
      setFehler("");
      w.send(
        JSON.stringify({
          ...(zugang.current
            ? { art: "weiter", ...zugang.current }
            : start.current),
          version: 2,
        }),
      );
    };
    w.onmessage = (e) => {
      const n = JSON.parse(e.data);
      if (n.art === "stand") setStand(n);
      if (n.art === "zugang") {
        zugang.current = { code: n.code, token: n.token };
        sessionStorage.setItem(
          "ice-zugang",
          JSON.stringify({ code: n.code, token: n.token }),
        );
      }
      if (n.art === "pong") setPing(Math.max(0, Date.now() - n.zeit));
      if (n.art === "fehler") {
        setFehler(fehlertext(n));
        if (n.fatal) {
          beenden.current = true;
          w.close();
          setAktiv(false);
          zugang.current = null;
          sessionStorage.removeItem("ice-zugang");
          setStand(null);
          setFortsetzen(null);
        }
      }
    };
    w.onclose = () => {
      if (ws.current !== w) return;
      setVerbunden(false);
      if (!beenden.current) timer.current = setTimeout(verbinden, 1500);
    };
    w.onerror = () => w.close();
  }
  function los(art: string) {
    spiele("tipp");
    setFortsetzen(null);
    beenden.current = false;
    zugang.current = null;
    setStand(null);
    setFehler("");
    localStorage.setItem("ice-name", name);
    start.current = {
      art,
      name: name.trim() || t('iceclash.vorgabename'),
      code: code.trim().toUpperCase(),
    };
    setAktiv(true);
    verbinden();
  }
  function wiederaufnehmen() {
    zugang.current = fortsetzen;
    beenden.current = false;
    setAktiv(true);
    setFortsetzen(null);
    verbinden();
  }
  function verlassen() {
    setFortsetzen(null);
    beenden.current = true;
    senden({ art: "verlassen" });
    ws.current?.close();
    ws.current = null;
    clearTimeout(timer.current);
    zugang.current = null;
    sessionStorage.removeItem("ice-zugang");
    if (new URLSearchParams(location.search).get("heim") === "1") { location.replace("/"); return; }
    setStand(null);
    setAktiv(false);
  }
  useEffect(() => {
    const herz = setInterval(
      () => senden({ art: "ping", zeit: Date.now() }),
      3000,
    );
    return () => {
      beenden.current = true;
      ws.current?.close();
      clearTimeout(timer.current);
      clearInterval(herz);
    };
  }, []);
  useEffect(() => {
    let lebt = true;
    void api
      .me()
      .then((me) => {
        if (lebt) {
          setAvatar(me.avatar);
          // Die Vorgabe kann aus einem Besuch in der anderen Sprache gespeichert sein.
          setName((v) =>
            v === "Pinguin" || v === t('iceclash.vorgabename')
              ? me.displayName
              : v,
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (lebt) setKontoGeladen(true);
      });
    return () => {
      lebt = false;
    };
  }, []);
  // „Zuletzt gespielt" (seit dem 28.11.2026): Die Arena hat keinen Tisch,
  // den der Server sieht, also meldet sie sich beim Öffnen selbst.
  useZuletztMelden("ice-clash");
  /*
   * Quick-Play schickt mit `?schnell=1` hierher (Startseite, Plan Abschnitt 4):
   * dann sofort die Online-Suche, dieselbe Aktion wie der Knopf — ohne
   * Zwischenmenü. Erst nach dem Kontoladen, damit der Pinguin unter dem
   * Kontonamen antritt statt als „Pinguin"; genau einmal; und nicht über eine
   * Partie hinweg, die sich fortsetzen ließe — die gehört dem Spieler.
   */
  const schnellGestartet = useRef(false);
  useEffect(() => {
    if (fortsetzen && !aktiv && !schnellGestartet.current && kontoGeladen && new URLSearchParams(location.search).get('heim') === '1') {
      schnellGestartet.current = true;
      wiederaufnehmen();
      return;
    }
    if (schnellGestartet.current || !kontoGeladen || aktiv || fortsetzen) return;
    if (new URLSearchParams(location.search).get("schnell") !== "1") return;
    schnellGestartet.current = true;
    los("online");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kontoGeladen, aktiv, fortsetzen]);
  useEffect(() => {
    if (stand?.phase === "pause") spiele("runde-ende");
    if (stand?.phase === "ende") spiele("sieg");
    if (stand?.phase === "planung") spiele("dran", 0.6);
  }, [stand?.phase]);
  // Kalender-Belohnung: Die Arena kennt kein Konto, also legt der Sieger dem
  // Server Raumcode und Sitzschlüssel vor — geprüft wird dort gegen die Partie.
  // Am Phasenwechsel und nicht am Stand: Der kommt 12-mal je Sekunde.
  useEffect(() => {
    const z = zugang.current;
    if (stand?.phase !== "ende" || !z) return;
    if ((stand.spieler.find((p) => p.id === stand.ich)?.siege ?? 0) < 3) return;
    void api.kalenderArenaSieg(z.code, z.token).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stand?.phase]);
  const ich = stand?.spieler.find((p) => p.id === stand.ich),
    sieger = stand?.spieler.find((p) => p.id === stand.gewinner),
    spiel = !!stand && !["lobby", "ende"].includes(stand.phase);
  const link = stand
    ? `${apiBase || location.origin}/ice-clash?raum=${stand.code}`
    : "";
  if (new URLSearchParams(location.search).get('heim') === '1' && (aktiv || fortsetzen) && (!stand || stand.phase === 'lobby') && !fehler) {
    return <main className="ice-app ice-stube"><p role="status">{t('iceclash.oeffnet')}</p><a href="/">{t('iceclash.startseite')}</a></main>;
  }
  return (
    <main className={"ice-app " + (spiel ? "ice-im-spiel" : "ice-stube")}>
      <header className="ice-kopf">
        <button
          onClick={() => (aktiv ? verlassen() : location.assign("/"))}
          aria-label={t('iceclash.zurueck')}
        >
          ‹
        </button>
        <strong>Bro Ice Clash</strong>
        <span>
          {aktiv
            ? verbunden
              ? `${ping} ms`
              : t('iceclash.verbinde')
            : t('iceclash.eckdaten')}
        </span>
        <button onClick={() => setInfo(!info)} aria-label={t('iceclash.regeln')}>
          ?
        </button>
      </header>
      {fehler && (
        <p role="alert" className="ice-fehler">
          {fehler}
        </p>
      )}
      {info && (
        <aside className="ice-regeln">
          <h2>{t('iceclash.regeln.titel')}</h2>
          <p>{t('iceclash.regeln.zug')}</p>
          <p>{t('iceclash.regeln.sieg')}</p>
          <button onClick={() => setInfo(false)}>
            {t('iceclash.regeln.verstanden')}
          </button>
        </aside>
      )}
      {!aktiv && (
        <section className="ice-start">
          <div className="ice-titelbild">
            <img
              src="/ice-clash/titel.webp"
              alt={t('iceclash.start.bild')}
            />
            <div>
              <span>{t('iceclash.start.spruch')}</span>
              <h1>
                {t('iceclash.start.titel.oben')}
                <br />
                {t('iceclash.start.titel.unten')}
              </h1>
              <p>{t('iceclash.start.motto')}</p>
            </div>
          </div>
          <div className="ice-startwahl">
            {fortsetzen && (
              <button className="ice-gold" onClick={wiederaufnehmen}>
                {t('iceclash.start.fortsetzen')}
              </button>
            )}
            <label>
              {t('iceclash.start.name')}
              <input
                maxLength={20}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <button className="ice-gold" onClick={() => los("online")}>
              {t('iceclash.start.online')}{" "}
              <small>{t('iceclash.start.online.text')}</small>
            </button>
            <button onClick={() => los("privat")}>
              {t('iceclash.start.privat')}
            </button>
            <div className="ice-code">
              <input
                aria-label={t('iceclash.start.code')}
                maxLength={8}
                placeholder={t('iceclash.start.code.feld')}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
              <button
                disabled={code.length !== 8}
                onClick={() => los("beitreten")}
              >
                {t('iceclash.start.beitreten')}
              </button>
            </div>
            <button onClick={() => los("ueben")}>
              {t('iceclash.start.ueben')}
            </button>
            <p>{t('iceclash.start.merkmale')}</p>
          </div>
        </section>
      )}
      {aktiv && !stand && (
        <section className="ice-warten">
          <img src="/ice-clash/pinguin.webp" alt="" />
          <h2>{t('iceclash.warten')}</h2>
          <button onClick={verlassen}>{t('iceclash.warten.abbrechen')}</button>
        </section>
      )}
      {stand?.phase === "lobby" && (
        <section className="ice-lobby">
          <div className="ice-lobbytitel">
            <span>{t('iceclash.lobby.kopf')}</span>
            <h1>
              {stand.offen ? t('iceclash.lobby.suche') : t('iceclash.lobby.privat')}
            </h1>
            <p>
              {stand.offen
                ? tn('iceclash.lobby.frist', stand.warte)
                : tf('iceclash.lobby.raum', { code: stand.code })}
            </p>
          </div>
          <div className="ice-sitze">
            {Array.from({ length: 4 }, (_, i) => {
              const p = stand.spieler[i];
              return (
                <article key={i} style={{ borderColor: farben[i] }}>
                  <div
                    className="ice-lobbyfigur"
                    style={{ opacity: p ? 1 : 0.25 }}
                  >
                    {p?.id === stand.ich ? (
                      <Pinguin
                        getragen={avatar}
                        groesse={5}
                        titel={t('iceclash.lobby.deinPinguin')}
                      />
                    ) : (
                      <Pinguin getragen={{}} groesse={5} />
                    )}
                  </div>
                  <h3>{p?.name ?? t('iceclash.lobby.frei')}</h3>
                  <p>
                    {p
                      ? p.bot
                        ? t('iceclash.lobby.computer')
                        : !p.verbunden
                          ? t('iceclash.lobby.getrennt')
                          : p.bereit
                            ? t('iceclash.lobby.bereit')
                            : t('iceclash.lobby.nichtBereit')
                      : t('iceclash.lobby.wartet')}
                  </p>
                </article>
              );
            })}
          </div>
          <div className="ice-lobbyaktionen">
            {!stand.offen && (
              <>
                <button
                  onClick={async () => {
                    try {
                      if (navigator.share)
                        await navigator.share({
                          title: "Bro Ice Clash",
                          url: link,
                        });
                      else {
                        await navigator.clipboard.writeText(link);
                        setFehler(t('iceclash.lobby.linkKopiert'));
                      }
                    } catch {
                      setFehler(tf('iceclash.lobby.link', { link }));
                    }
                  }}
                >
                  {t('iceclash.lobby.einladen')}
                </button>
                <button
                  className="ice-gold"
                  onClick={() =>
                    senden({ art: "bereit", bereit: !ich?.bereit })
                  }
                >
                  {ich?.bereit ? t('iceclash.lobby.bereit') : t('iceclash.lobby.ichBereit')}
                </button>
                {stand.host === stand.ich && (
                  <>
                    <button onClick={() => senden({ art: "bots" })}>
                      {t('iceclash.lobby.bots')}
                    </button>
                    <button
                      disabled={
                        stand.spieler.length < 2 ||
                        stand.spieler.some((p) => !p.bereit)
                      }
                      onClick={() => senden({ art: "start" })}
                    >
                      {t('iceclash.lobby.starten')}
                    </button>
                  </>
                )}
              </>
            )}
            <button onClick={verlassen}>{t('iceclash.lobby.verlassen')}</button>
          </div>
        </section>
      )}
      {spiel && stand && (
        <EisArena stand={stand} verbunden={verbunden} senden={senden} />
      )}
      {stand?.phase === "ende" && (
        <section className="ice-ende">
          <span>{t('iceclash.ende.kopf')}</span>
          <div className="ice-siegerfigur">
            <Pinguin
              getragen={sieger?.id === stand.ich ? avatar : {}}
              groesse={7}
              titel={t('iceclash.ende.figur')}
            />
          </div>
          <h1>
            {tf('iceclash.ende.gewinnt', {
              name:
                sieger?.name ??
                stand.spieler.find((p) => p.siege >= 3)?.name ??
                "",
            })}
          </h1>
          <p>{t('iceclash.ende.text')}</p>
          <div className="ice-ergebnis">
            {[...stand.spieler]
              .sort((a, b) => b.siege - a.siege)
              .map((p) => (
                <p key={p.id}>
                  {p.name}
                  <b>{p.siege} ♛</b>
                </p>
              ))}
          </div>
          <button className="ice-gold" onClick={verlassen}>
            {t('iceclash.ende.spielseite')}
          </button>
        </section>
      )}
    </main>
  );
}
