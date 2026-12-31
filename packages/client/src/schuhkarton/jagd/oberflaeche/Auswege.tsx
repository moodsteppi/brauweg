/**
 * Zu jedem Ausgang ein kleiner Pfeil in seiner Farbe: Steht der Ausgang im Bild, hängt sein Schild darüber, sonst klebt es ganz am Rand und zeigt
 * dorthin. Das Alien sieht immer alle drei, es muss ja wissen, was es bewacht; Menschen nur, was sie schon gefunden haben. Solange Schlüssel oder
 * Werkzeug fehlen, sind sie klein und ruhig. Ein rundes in derselben Farbe führt zu dem Werkzeug, das zu diesem Ausgang gehört.
 *
 * Im Schuhkarton sind es zwei große Schilder: EASY hängt über der Leiter, HARD über dem Weg, zu dem man hinaufspringt.
 *
 * Trägt das Alien jemanden, zeigt stattdessen nur ein großes auf den Schuhkarton.
 *
 * Ist einer offen, liegt irgendwo die Waffe, die ihn wieder zumacht: Zu ihr führt ein großes in derselben Farbe, und trägt das Alien sie, ist das des Ausgangs so groß.
 *
 * Genauso, nur größer und rot, für alles, was beim Alien kaputt ist: Es muss hinlaufen und dort reparieren.
 *
 * Steht dort ein Mensch, den man sehen soll, macht das Zeichen Platz (platzmachen.ts): Über seinem Ausgang rückt es zur Seite und zeigt von dort hin, am Rand
 * rutscht es ein Stück weiter, und wo gar kein Platz ist, wird es klein und blass.
 *
 * Ist jemand im Garten, zeigen sie auf die Tore. Bewegt werden sie mit jedem Bild an React vorbei, wie der Wegpunkt. Vorgelesen wird nur
 * der Wegpunkt; mehrere Richtungen auf dem Bildschirm sagen ohne Bild nichts.
 */
import { useEffect, useRef, type CSSProperties, type MutableRefObject, type ReactNode } from 'react';

import { FLIEGERWEG } from '@brauweg/schuhkarton-kern/jagd/arena';
import { AUTOTOR } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import type { Pannenart, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import { TIERFARBE } from '../../farben';
import { Autobild, Fluchtbild, Kartonbild, Pannenbild, TatBild, Waffenbild, Werkzeugbild } from './Bilder';
import { farbstil } from './farbstil';
import { KARTONORT, pannenort, richtung, type Ausweg, type Spielquelle } from './lage';
import { DAHEIM, imWeg, inPunkten, machePlatz, Platzmacher, verschoben, type Kasten, type Versatz } from './platzmachen';
import { platzAmSchirm, type Platz, type Raender, type Rahmen } from './Wegpunkt';

/** Hat ein Ausgang keine eigene Farbe, trägt sein Zeichen die der Kreatur, auf der man gerade sitzt. */
const TIERSTIL = { '--ausgang': TIERFARBE } as CSSProperties;
/** So weit vom Rand (px), so weit von einem anderen Zeichen, und so hoch über dem Boden hängt das Schild (Meter). */
const RAND = 27, ABSTAND = 36, VOM_WEGPUNKT = 48, VOM_GESICHT = 62, HOCH = 2.4;
/** Dasselbe für das Zeichen zu etwas Kaputtem: Es ist größer. */
const PANNE_RAND = 36, PANNE_ABSTAND = 54;
/** Und so viel tiefer beginnt es oben: Mit seiner Spitze läge es sonst auf dem Hinweis, der gerade dazu auffordert. */
const PANNE_OBEN = { hoch: 42, quer: 58 } as const;
/** Und für die beiden Schilder im Schuhkarton (px), halb so breit und so hoch, wie sie mit ihrer Spitze sind. */
const SCHILD = { breit: 100, hoch: 66, abstand: 150 } as const;
const istSchild = (art: Ausweg['art']): art is 'easy' | 'hard' => art === 'easy' || art === 'hard';
/** Die Schranke am Ende der Autostrecke: gelb und mit dem Flitzer darauf, zu Fuß kommt man dort nicht hinaus. */
const istAutotor = (a: Ausweg): boolean => a.art === 'tor' && a.nr === AUTOTOR.nr;
type Stelle = { x: number; y: number };

/** So viel Bild verdeckt ein Zeichen um seine Mitte (px), die Spitze unten mitgezählt: das kleine, das zu etwas Kaputtem, das Schild im Schuhkarton. */
const KLEIN: Kasten = { x0: -17, x1: 17, y0: -17, y1: 25 }, GROSS: Kasten = { x0: -28, x1: 28, y0: -28, y1: 44 }, BREIT: Kasten = { x0: -64, x1: 64, y0: -28, y1: 62 };
/** So weit geht es dafür höchstens zur Seite (px). Weiter weg gehörte es zu nichts mehr. */
const ZUR_SEITE = 150, SCHILD_ZUR_SEITE = 210;
/** Am Rand bleibt es, wo es ausgewichen ist, solange das nicht weiter ab liegt als so viel (px). Sonst spränge es um jemanden herum, der genau darunter steht. */
const TREU = 190;

/** `knoepfe`: Dort fangen sie an und reichen bis in die rechte untere Ecke. */
export const auswegRaender = ({ b, h }: Rahmen, rolle: 'mensch' | 'alien'): Raender =>
  ({ links: RAND, rechts: b - RAND, oben: rolle === 'mensch' ? (h > b ? Math.min(196, h * 0.4) : 122) : h > b ? 112 : 74, unten: h - RAND });

/** In solchen Schritten (px) wird am Rand entlang gesucht. */
const SCHRITT = 3;
/**
 * Schiebt ein Zeichen am Rand entlang zur nächsten Stelle, an der es weder auf den Knöpfen noch auf einem anderen liegt. Was über seinem
 * Ausgang schwebt, bleibt dort, außer die Knöpfe verdecken es: Dann steht es links daneben und zeigt hin. `frei` sagt, wo am Rand niemand steht.
 */
export function ausweichen(p: Platz, { links, rechts, oben, unten }: Raender, knoepfe: Stelle | null, andere: readonly (Stelle & { weg: number })[], rx = RAND, ry = RAND, frei: (o: Stelle) => boolean = () => true): Platz {
  const verdeckt = knoepfe !== null && p.x > knoepfe.x - rx && p.y > knoepfe.y - ry;
  if (!p.rand) return verdeckt ? { x: knoepfe.x - rx, y: p.y, rand: true, dreh: 90 } : p;
  // Der freie Rand als ein Weg: rechts von den Knöpfen hinauf, oben hinüber, links hinunter und unten wieder bis an die Knöpfe.
  // Auf einem flachen Schirm reichen die Knöpfe bis dorthin hinauf, wo er anfängt: Dann beginnt er oben links von ihnen.
  const flach = knoepfe !== null && knoepfe.y - ry < oben, halt = knoepfe ? knoepfe.x - rx : rechts;
  const ecken: Stelle[] = [...(flach ? [{ x: halt, y: oben }] : [{ x: rechts, y: knoepfe ? knoepfe.y - ry : unten }, { x: rechts, y: oben }]), { x: links, y: oben }, { x: links, y: unten }, { x: halt, y: unten }];
  const stuecke = ecken.slice(1).map((e, i) => { const von = ecken[i]!; return { von, bis: e, lang: Math.hypot(e.x - von.x, e.y - von.y) }; });
  const bei = (weg: number): Stelle | null => {
    if (weg < 0) return null;
    for (const { von, bis, lang } of stuecke) { if (weg <= lang) return { x: von.x + ((bis.x - von.x) * weg) / (lang || 1), y: von.y + ((bis.y - von.y) * weg) / (lang || 1) }; weg -= lang; }
    return null;
  };
  let hier = 0, naechste = Infinity, vorher = 0;
  for (const { von, bis, lang } of stuecke) {
    const t = Math.min(1, Math.max(0, ((p.x - von.x) * (bis.x - von.x) + (p.y - von.y) * (bis.y - von.y)) / (lang ** 2 || 1))), weit = Math.hypot(von.x + (bis.x - von.x) * t - p.x, von.y + (bis.y - von.y) * t - p.y);
    if (weit < naechste) { naechste = weit; hier = vorher + t * lang; }
    vorher += lang;
  }
  for (let d = 0; d < vorher; d += SCHRITT) for (const s of d ? [d, -d] : [0]) {
    const o = bei(hier + s);
    if (o && andere.every((a) => Math.hypot(a.x - o.x, a.y - o.y) >= a.weg) && frei(o)) return { ...p, ...o };
  }
  return p;
}

const um = (o: Stelle, k: Kasten): Kasten => verschoben(k, o.x, o.y);
/** Wie weit ein Zeichen von `p` weg muss, damit es niemanden verdeckt. `suche` findet am Rand die nächste Stelle, für die `frei` gilt. */
export function platzVor(p: Platz, form: Kasten, leute: readonly Kasten[], war: Versatz, hoechstens: number, erlaubt: (o: Stelle) => boolean, suche: (frei: (o: Stelle) => boolean) => Platz): Versatz {
  if (!p.rand) return machePlatz(um(p, form), leute, war, { hoechstens, wege: ['hoch', 'links', 'rechts', 'runter'], erlaubt: (k) => erlaubt({ x: k.x0 - form.x0, y: k.y0 - form.y0 }) });
  // Ob es hier überhaupt fortmuss und wann es zurückdarf, ist dieselbe Frage wie über dem Ausgang.
  if (machePlatz(um(p, form), leute, war, { hoechstens: 0, wege: [] }) === DAHEIM) return DAHEIM;
  const da = { x: p.x + war.dx, y: p.y + war.dy };
  if ((war.dx || war.dy) && Math.hypot(war.dx, war.dy) < TREU && !imWeg(um(da, form), leute) && erlaubt(da)) return war;
  const o = suche((e) => !imWeg(um(e, form), leute, 8));
  return imWeg(um(o, form), leute) ? { ...DAHEIM, blass: true } : { dx: o.x - p.x, dy: o.y - p.y, blass: false };
}

/** Wohin es von einem selbst aus geht. Das Alien schaut immer nach −z. */
function gradZu(quelle: Spielquelle, ort: Stelle & { z: number }): number {
  const s = quelle.sicht()!, ich = s.menschen.find((m) => m.id === s.ich.mensch);
  return ich && s.ich.rolle === 'mensch' ? richtung(ich, ort, quelle.blick().gier) : richtung(s.alien.hand, ort, Math.PI);
}

const KEINE: readonly never[] = [];
/** Wegpunkt und Gesichter (Horchpfeile) sagen mehr als ein Ausgang: Vor ihnen weicht er aus. */
export function Auswege({ quelle, rolle, auswege, pannen = KEINE, karton = false, davor = null, wegpunkt, gesichter }: { quelle: Spielquelle; rolle: 'mensch' | 'alien'; auswege: readonly Ausweg[]; pannen?: readonly Pannenart[]; /** Dorthin mit dem Gefangenen. */ karton?: boolean; davor?: Pannenart | null; wegpunkt?: MutableRefObject<Stelle | null>; gesichter?: MutableRefObject<readonly Stelle[]> }): ReactNode {
  const halter = useRef<HTMLDivElement>(null), jetzt = useRef({ auswege, pannen, karton });
  jetzt.current = { auswege, pannen, karton };
  useEffect(() => {
    const el = halter.current!, rahmen: Rahmen = { b: 0, h: 0 };
    let bild = 0, knoepfe: Stelle | null = null, gemessen = 0, zuletzt = performance.now();
    /** Je Zeichen, wie weit es gerade zur Seite gerückt ist. */
    const macher = new WeakMap<Element, Platzmacher>();
    const miss = (um: number): void => {
      // Knöpfe kommen und gehen; jedes Bild nachzumessen, zwänge den Browser jedes Mal zum Umbruch.
      if (um < gemessen + 300) return;
      gemessen = um;
      rahmen.b = el.clientWidth; rahmen.h = el.clientHeight;
      const a = el.getBoundingClientRect(), k = el.parentElement?.querySelector('.skj-knoepfe')?.getBoundingClientRect(), zoom = a.width / Math.max(1, rahmen.b);
      knoepfe = k && k.width > 0 ? { x: (k.left - a.left) / zoom, y: (k.top - a.top) / zoom } : null;
    };
    const male = (um: number): void => {
      bild = requestAnimationFrame(male);
      if (!quelle.sicht()) return;
      miss(um);
      const dt = Math.min(0.1, Math.max(0, (um - zuletzt) / 1000)), leute = inPunkten(quelle.leute?.() ?? [], rahmen.b, rahmen.h);
      zuletzt = um;
      const raender = auswegRaender(rahmen, rolle), w = wegpunkt?.current;
      const belegt = [...(w ? [{ x: w.x, y: w.y, weg: VOM_WEGPUNKT }] : []), ...(gesichter?.current ?? []).map(({ x, y }) => ({ x, y, weg: VOM_GESICHT }))];
      const mehr = PANNE_RAND - RAND, weiter: Raender = { links: raender.links + mehr, rechts: raender.rechts - mehr, oben: raender.oben + (rahmen.h > rahmen.b ? PANNE_OBEN.hoch : PANNE_OBEN.quer), unten: raender.unten - mehr };
      const schilder: Raender = { links: SCHILD.breit, rechts: rahmen.b - SCHILD.breit, oben: raender.oben + SCHILD.hoch - RAND, unten: rahmen.h - SCHILD.hoch };
      // Wohin mit dem Gefangenen, kommt zuerst, dann was kaputt ist: Davor rücken die Ausgänge zur Seite.
      const zeichen: { ort: Punkt3; r: Raender; weg: number; schild?: boolean }[] = [...(jetzt.current.karton ? [{ ort: KARTONORT, r: weiter, weg: PANNE_ABSTAND }] : []), ...jetzt.current.pannen.map((spiel) => ({ ort: pannenort(spiel), r: weiter, weg: PANNE_ABSTAND })), ...jetzt.current.auswege.map(({ art, ort, ruft }) => ({ ort: { ...ort, y: ort.y + HOCH }, ...(istSchild(art) ? { r: schilder, weg: SCHILD.abstand, schild: true } : art === 'waffe' || ruft ? { r: weiter, weg: PANNE_ABSTAND } : { r: raender, weg: ABSTAND }) }))];
      zeichen.forEach(({ ort, r, weg, schild }, i) => {
        const kind = el.children[i] as HTMLElement | undefined;
        if (!kind) return;
        const [rx, ry] = schild ? [SCHILD.breit, SCHILD.hoch] : [RAND, RAND], dort = platzAmSchirm(quelle.imBild(ort), gradZu(quelle, ort), rahmen, r, 0), p = ausweichen(dort, r, knoepfe, belegt, rx, ry);
        let m = macher.get(kind);
        const neu = !m;
        if (!m) macher.set(kind, (m = new Platzmacher()));
        const erlaubt = (o: Stelle): boolean => o.x >= r.links - 1 && o.x <= r.rechts + 1 && o.y >= r.oben - 1 && o.y <= r.unten + 1 && !(knoepfe && o.x > knoepfe.x - rx && o.y > knoepfe.y - ry) && belegt.every((a) => Math.hypot(a.x - o.x, a.y - o.y) >= a.weg);
        m.stelle(platzVor(p, schild ? BREIT : weg === PANNE_ABSTAND ? GROSS : KLEIN, leute, m.versatz, schild ? SCHILD_ZUR_SEITE : ZUR_SEITE, erlaubt, (frei) => ausweichen(dort, r, knoepfe, belegt, rx, ry, frei)), neu ? 0 : dt);
        const x = p.x + m.x, y = p.y + m.y;
        belegt.push({ x: p.x + m.versatz.dx, y: p.y + m.versatz.dy, weg });
        kind.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        kind.toggleAttribute('data-blass', m.versatz.blass);
        // Zur Seite gerückt zeigt die Spitze dorthin, wo es eigentlich hinge.
        const dreh = !p.rand && Math.hypot(m.x, m.y) > 4 ? (Math.atan2(-m.x, m.y - ry) * 180) / Math.PI : p.dreh;
        kind.style.setProperty('--dreh', `${dreh.toFixed(0)}deg`);
        // Um das breite Schild läuft die Spitze in einem Oval.
        if (schild) { const w = (dreh * Math.PI) / 180; kind.style.setProperty('--quer', Math.sin(w).toFixed(2)); kind.style.setProperty('--hoch', (-Math.cos(w)).toFixed(2)); }
      });
    };
    male(performance.now());
    return () => cancelAnimationFrame(bild);
  }, [quelle, rolle, wegpunkt, gesichter]);
  return (
    <div ref={halter} className="skj-auswege" aria-hidden="true">
      {karton && <span data-art="karton"><i /><b><Kartonbild /></b></span>}
      {pannen.map((spiel) => <span key={spiel} data-art="panne" data-davor={spiel === davor || undefined}><i /><b><Pannenbild spiel={spiel} /></b></span>)}
      {auswege.map((a) => (
        <span key={`${a.art}${a.nr}`} data-art={a.art} data-offen={a.offen || undefined} data-zu={a.zu || undefined} data-ruft={a.ruft} data-auto={istAutotor(a) || undefined} style={farbstil(a.farbe) ?? (a.tier && TIERSTIL)}><i /><b>{istSchild(a.art) ? t(`schuhkarton.jagd.${a.art}`) : a.werkzeug ? <Werkzeugbild art={a.werkzeug} /> : a.art === 'waffe' || a.ruft ? <Waffenbild /> : a.art === 'ausgang' && a.nr === FLIEGERWEG.nr ? <TatBild art="abheben" /> : istAutotor(a) ? <Autobild /> : <Fluchtbild />}</b></span>
      ))}
    </div>
  );
}
