/**
 * Sabotagen: An acht Stellen im Haus können die Menschen selbst etwas anstellen. Am Riesenlaser des Alien abdrücken, bis er das Rohr trifft, das Aufziehauto
 * loslassen, bis es im Lichtschalter steckt, auf die Fernsehbank klettern und den Fernseher anmachen oder in der Garage den Motor vom Raumschiff anwerfen. Das stört das Alien wie jede Panne, und heil wird es auch
 * nur, wenn es hinläuft und repariert. Dafür weiß es, wo eben jemand war.
 *
 * Die Dominosteine locken es nur weg: Wer gleich neben dem Schuhkarton den kleinsten Dominostein anstößt, hat sieben Sekunden, um in die andere Richtung zu laufen. So lange
 * kippelt einer nach dem anderen, dann kracht der große um, und das Alien hört dort einen Lärm wie von einem Krachmacher (krach.ts). Kaputt ist nichts. Das geht
 * vom Anpfiff an und auch, während etwas anderes kaputt ist; nach STREICH.domino stehen die Steine wieder, und es geht von vorn.
 *
 * Die sechste dreht im Bad den Hahn der Badewanne auf, und die läuft über, bis das Alien ihn zudreht (wanne.ts). Die siebte dreht im Heizraum am Kessel, bis es in allen Rohren klopft; dann
 * langt das Alien durch seine große Tür hinein und gleicht den Druck wieder aus (heizung.ts). Die achte zieht am kleinen Planeten den Hebel: Eine zweite Erde erscheint, beide beschießen sich und stoßen zusammen, bis das Alien die Zeit zurückdreht
 * (spiele/planet.ts, inkursion.ts). Alle drei gehen mehrmals (STREICH.wanne, STREICH.heizung, STREICH.planet).
 *
 * Aktionen: { art: 'tun' } vor einer solchen Stelle, wenn sie bereit ist. Ab da ist die Figur `sabotiert`: Sie wird an die Maschine geführt und ist gebunden, bis die
 *   losgeht (STREICH.ablauf, los). Wird sie vorher gepackt oder umgeworfen, war nichts, und die Stelle ist wieder bereit. Danach läuft alles von allein, sie ist frei,
 *   und erst mit dem Einschlag (`trifft`) ist etwas kaputt.
 * Schreibt: welt.streiche, welt.pannen, von dieser Figur Ort, Blick, Zustand und lautBis. Meldet: streich beim Ansetzen, panne beim Einschlag, laerm beim großen Stein.
 * Von den sechsen, die etwas kaputt machen, ist keine bereit, solange etwas kaputt ist, eine andere läuft oder ein Alien repariert, und danach noch PANNE.ruhe Sekunden.
 * Auto und Laser gehen einmal je Runde: Sonst käme das Alien aus den Minispielen nicht mehr heraus. Das steht in der Sicht der Menschen (zusatz.streich.bereit, und vorbei, wo in
 * dieser Runde keiner mehr geht, und wieder: ab wann, damit der Knopf herunterzählen kann), das Alien erfährt es nicht. Der Fernseher zählt für sich (STREICH.fernseher): Hat ihn das Alien ausgemacht, ist nichts mehr zu sehen, und
 * er lässt sich wieder anmachen. Genauso der Motor (STREICH.motor), die Wanne und die Heizung. Was gerade läuft, steht in Sicht.streiche. Wo sie sind: STREICHE und MASCHINEN in arena.ts.
 */
import { FERNSEHER, HEIZREGLER, LAERMORT, MOTOR, PLANET, STREICHE, WASSERHAHN } from './arena.js';
import { laermt } from './krach.js';
import { bereiteStreiche, streichLaeuft, streichpause, vorbeieStreiche, vorStreich, wiederStreiche } from './tun.js';
import type { Aktion, Kontext, Mensch, RegelteilFabrik, StreichStand, Teilsicht } from './typen.js';
import { bisEnde } from './uhr.js';
import { menschAnSitz, menschVon } from './welt.js';
import { PANNE, STREICH } from './werte.js';

/** Zeiten laufen in Takten auf; ohne den Spielraum käme mancher Wechsel einen Takt zu spät. */
const EPS = 1e-6;
/** Diese lassen sich nach dem Ausmachen wieder anmachen, so oft je Runde. */
const WIEDER: ReadonlyMap<number, number> = new Map([[FERNSEHER, STREICH.fernseher], [MOTOR, STREICH.motor], [WASSERHAHN, STREICH.wanne], [HEIZREGLER, STREICH.heizung], [PLANET, STREICH.planet]]);
/** Dieser macht nichts kaputt, er ist nur laut (Dominosteine): Er geht immer, sobald er selbst wieder bereit ist. */
const lautNur = (nr: number): boolean => LAERMORT[nr] !== undefined;

/** Führt ihn an die Maschine: in der Zeit, die dafür noch bleibt, den Rest des Wegs. */
function fuehre(f: Mensch, s: StreichStand, seit: number, dt: number): void {
  const ziel = STREICHE[s.nr]!, rest = Math.max(0, STREICH.hin - seit), anteil = Math.min(1, dt / (rest + dt)), dreh = ziel.winkel - f.winkel;
  f.x += (ziel.x - f.x) * anteil;
  f.y += (ziel.y - f.y) * anteil;
  f.z += (ziel.z - f.z) * anteil;
  // Auf dem kürzeren Weg herum.
  f.winkel += Math.atan2(Math.sin(dreh), Math.cos(dreh)) * anteil;
  f.absprungY = f.kanteBis = f.y;
}

export const streich: RegelteilFabrik = () => {
  /** Seit wann das Alien Ruhe hat. */
  let ruheSeit = 0;
  /** So oft lief jeder davon schon. */
  const lief = new Map<number, number>();
  const war = ({ welt }: Kontext, nr: number): boolean => welt.streiche.some((s) => s.nr === nr && s.stufe !== 'setztAn');
  /** So viele Sekunden Ruhe hat das Alien noch. */
  const ruht = ({ welt }: Kontext): number => Math.max(0, ruheSeit + PANNE.ruhe - welt.zeit);
  // Auch, wenn die Pause erst nach dem letzten Augenblick um wäre: Sonst zählte der Knopf auf etwas herunter, das nicht mehr kommt.
  const vorbei = (k: Kontext, nr: number): boolean =>
    !lautNur(nr) && (bisEnde(k.welt) - ruht(k) <= PANNE.keineVorEnde || (WIEDER.has(nr) ? (lief.get(nr) ?? 0) >= WIEDER.get(nr)! : war(k, nr)));
  const beschaeftigt = ({ welt }: Kontext): boolean => streichLaeuft(welt) || welt.pannen.length > 0 || welt.aliens.some((a) => a.pflicht !== null);
  const bereit = (k: Kontext, nr: number): boolean => lautNur(nr) ? !k.welt.streiche.some((s) => s.nr === nr) : !vorbei(k, nr) && !beschaeftigt(k) && ruht(k) === 0;
  /** Um diese Zeit geht er wieder; null: Er geht, kommt nicht mehr, oder niemand weiß es, weil das Alien noch zu tun hat. */
  function wieder(k: Kontext, nr: number): number | null {
    const liegt = lautNur(nr) ? k.welt.streiche.find((s) => s.nr === nr) : undefined;
    if (lautNur(nr) ? !liegt : bereit(k, nr) || vorbei(k, nr) || beschaeftigt(k)) return null;
    return Math.round(((liegt?.seit ?? ruheSeit) + streichpause(nr)) * 1000) / 1000;
  }

  function weiter(k: Kontext, s: StreichStand, dt: number): void {
    const { welt } = k, seit = welt.zeit - s.seit + EPS, { los, trifft } = STREICH.ablauf[s.nr]!;
    if (s.stufe === 'setztAn') {
      const f = menschVon(welt, s.mensch);
      // In der Hand, umgeworfen oder gar nicht mehr da: Dann hat er losgelassen.
      if (f?.zustand !== 'sabotiert') { welt.streiche = welt.streiche.filter((e) => e !== s); return; }
      if (seit < los) { fuehre(f, s, seit, dt); return; }
      f.zustand = 'steht';
      s.stufe = 'laeuft';
    }
    if (seit < trifft) return;
    s.stufe = 'vorbei';
    if (WIEDER.has(s.nr)) lief.set(s.nr, (lief.get(s.nr) ?? 0) + 1);
    const { spiel } = STREICHE[s.nr]!;
    if (spiel === null) { laermt(k, LAERMORT[s.nr]!); return; }
    welt.pannen.push({ spiel, seit: welt.zeit });
    k.melde({ art: 'panne', spiel });
  }

  return {
    name: 'streich',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt } = k;
      if (welt.pannen.length > 0 || welt.aliens.some((a) => a.pflicht)) ruheSeit = welt.zeit;
      for (const s of welt.streiche) if (s.stufe !== 'vorbei') weiter(k, s, dt);
      welt.streiche = welt.streiche.filter((s) => !lautNur(s.nr) || welt.zeit - s.seit + EPS < streichpause(s.nr));
      // Ist er wieder aus, ist es, als wäre nichts gewesen.
      welt.streiche = welt.streiche.filter((s) => !WIEDER.has(s.nr) || s.stufe !== 'vorbei' || welt.pannen.some((p) => p.spiel === STREICHE[s.nr]!.spiel));
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const { welt } = k, f = menschAnSitz(welt, sitz);
      if (aktion.art !== 'tun' || !f) return false;
      const nr = vorStreich(f);
      if (nr === null || !bereit(k, nr)) return false;
      welt.streiche.push({ nr, stufe: 'setztAn', seit: welt.zeit, mensch: f.id });
      Object.assign(f, { zustand: 'sabotiert', tempo: 0, vx: 0, vz: 0, vy: 0, sprungWunsch: 0 });
      f.lautBis = Math.max(f.lautBis, welt.zeit + STREICH.laut);
      k.melde({ art: 'streich', stelle: nr, mensch: f.id, x: f.x, y: f.y, z: f.z });
      return true;
    },
    sicht: (k: Kontext): Teilsicht | null => ({ nurMenschen: { [bereiteStreiche]: STREICHE.map(({ nr }) => bereit(k, nr)), [vorbeieStreiche]: STREICHE.map(({ nr }) => vorbei(k, nr)), [wiederStreiche]: STREICHE.map(({ nr }) => wieder(k, nr)) } }),
  };
};
