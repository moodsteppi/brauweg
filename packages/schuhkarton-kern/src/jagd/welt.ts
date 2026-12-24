/**
 * Eine neue Welt anlegen und die Handgriffe, die mehrere Regelteile brauchen. Was hier steht, soll kein Regelteil noch einmal
 * selbst schreiben.
 */
import { GLAESER, HANDSTART, KLAPPEN, STARTPLAETZE, istVerdeckt } from './arena.js';
import { fallenLassen, neueLauffigur, umfeldFuer } from './bewegung.js';
import type { Flaeche, Kontext, Mensch, MenschId, NachschubWeg, Punkt3, Sitz, Teil, TeilArt, Welt } from './typen.js';
import { KLAPPE, RUNDE, TEIL, ZUG } from './werte.js';

export function neueWelt(sitze: readonly Sitz[]): Welt {
  return {
    takt: 0,
    zeit: 0,
    uhr: { phase: 'spiel', rest: RUNDE.dauer, dauer: RUNDE.dauer, frisch: false },
    menschen: sitze.flatMap((s): Mensch[] => (s.mensch === null ? [] : [{
      ...neueLauffigur(STARTPLAETZE[s.mensch]!),
      id: s.mensch, sitz: s.nr, ort: 'arena', tut: false, tutAn: null, fortschritt: 0, tasche: [], knoepfe: 0,
      faenge: 0, endgueltig: false, imGlas: null, imGlasSeit: 0, zappeln: 0, unangreifbarBis: 0, verdeckt: true, zeichen: null,
    }])),
    alien: {
      sitz: sitze.find((s) => s.rolle === 'alien')!.nr,
      hand: { ...HANDSTART }, handZiel: { x: HANDSTART.x, z: HANDSTART.z }, greift: false, anlauf: null, traegt: null, reisst: null,
      klopft: null, schuettelt: null, griffPause: 0, klopfPause: 0, schuettelPause: 0, fehlgriffBis: 0, geblendetBis: 0, tasche: [], pflicht: null,
    },
    teile: [],
    baustellen: [],
    bauwerke: [],
    glaeser: GLAESER.map((g) => ({ nr: g.nr, x: g.x, z: g.z, insassen: [], befreier: [], fortschritt: 0 })),
    nachschub: {
      lager: { zuletzt: {}, gekommenUm: {} },
      klappen: KLAPPEN.map((k) => ({ nr: k.nr, zustand: 'zu', seit: 0, teile: [], fortschritt: 0 })),
      klappeUm: KLAPPE.alle - KLAPPE.ankuendigung,
      zug: { strecke: 0, vorher: 0, zustand: 'haelt', bis: ZUG.haltDauer, wagen: Array.from({ length: ZUG.wagen }, () => ({ teil: null, gehoben: false })) },
      automat: { angebot: [], arbeitet: null },
    },
    naechsteId: 1,
    ergebnis: null,
  };
}

export const menschVon = (welt: Welt, id: MenschId): Mensch | undefined => welt.menschen.find((f) => f.id === id);
export const menschAnSitz = (welt: Welt, sitz: number): Mensch | undefined => welt.menschen.find((f) => f.sitz === sitz);
export const teilVon = (welt: Welt, id: number | null): Teil | undefined => (id === null ? undefined : welt.teile.find((t) => t.id === id));
export const zahlEntkommen = (welt: Welt): number => welt.menschen.filter((f) => f.ort === 'frei').length;

/** Wagen und Bauwerke, wie sie gerade stehen; das `zusatz` der Hilfen in arena.ts. */
export const beweglicheFlaechen = (welt: Welt): readonly Flaeche[] => umfeldFuer(welt).flaechen;
/** Dasselbe wie istVerdeckt() in arena.ts, mit den Pappdächern dieser Welt. */
export const verdecktIn = (welt: Welt, p: Punkt3, flaechen: readonly Flaeche[] = beweglicheFlaechen(welt)): boolean => istVerdeckt(p.x, p.y, p.z, flaechen);

// ---------------------------------------------------------------- Teile

/** Knöpfe zählen nicht: Sie sind Währung, und der Automat hält ihre Zahl selbst klein. */
export const zaehltAlsLose = (t: Teil): boolean => t.art !== 'knopf';
/**
 * Zu viel auf einmal, etwa wenn jemand mit vollen Taschen gefangen wird: Dann weicht, was am längsten liegt. Gleich beim Hinlegen,
 * denn das tun viele, auch nach dem Lager; räumte erst dieses auf, lägen bis zum nächsten Takt zu viele da.
 */
function machePlatz(welt: Welt): void {
  const lose = welt.teile.filter(zaehltAlsLose), zuViel = lose.length - TEIL.hoechstensLose;
  if (zuViel <= 0) return;
  // Stabil sortiert: Bei gleichem Alter weicht das mit der kleineren Nummer.
  for (const t of lose.filter((l) => l.wagen === null).sort((a, b) => a.seit - b.seit).slice(0, zuViel)) entferneTeil(welt, t.id);
}

/** Bringt ein loses Teil in die Arena; von seiner Höhe fällt es herunter (lager.ts). Ist sie voll, weicht das älteste. Meldet nichts. */
export function legeTeil(welt: Welt, art: TeilArt, ort: Punkt3, wagen: number | null = null): Teil {
  const teil: Teil = { id: welt.naechsteId++, art, x: ort.x, y: ort.y, z: ort.z, vy: 0, liegt: wagen !== null, seit: welt.zeit, wagen };
  welt.teile.push(teil);
  machePlatz(welt);
  return teil;
}
/** Nimmt ein Teil aus der Arena und vom Wagen, auf dem es fährt. */
export function entferneTeil(welt: Welt, id: number): Teil | undefined {
  const teil = teilVon(welt, id);
  if (!teil) return undefined;
  welt.teile = welt.teile.filter((t) => t !== teil);
  for (const w of welt.nachschub.zug.wagen) if (w.teil === id) w.teil = null;
  return teil;
}
/** Meldet, dass über einen Weg etwas gekommen ist, und merkt es für die Sicherungen des Lagers. */
export function nachschubKam(k: Kontext, weg: NachschubWeg, arten: readonly TeilArt[], ort: Punkt3): void {
  const { lager } = k.welt.nachschub;
  for (const art of arten) { lager.zuletzt[weg] = art; lager.gekommenUm[art] = k.welt.zeit; }
  k.melde({ art: 'nachschubDa', weg, x: ort.x, y: ort.y, z: ort.z });
}

// ---------------------------------------------------------------- Menschen

/** Bricht alles ab, woran die Figur gerade ist: Klettern, Hochziehen, Bauen, Aussteigen. Der Knopf bleibt, wie er ist. */
export function loesen(f: Mensch): void {
  f.tutAn = null;
  f.fortschritt = 0;
  if (f.klettertAn !== null || f.hochzug) fallenLassen(f);
  else if (f.zustand === 'baut' || f.zustand === 'befreit' || f.zustand === 'steigt_aus') f.zustand = 'steht';
}

/** So lange steht die Figur nur da (Klopfen). Wer hängt, fällt. */
export function betaeuben(f: Mensch, dauer: number): void {
  loesen(f);
  f.benommen = Math.max(f.benommen, dauer);
  f.zustand = 'benommen';
}

/** Alles aus Tasche und Händen fällt an Ort und Stelle hin. */
export function verliertAlles(k: Kontext, f: Mensch): void {
  const arten: TeilArt[] = [...f.tasche, ...(f.haende ? [f.haende] : []), ...Array.from({ length: f.knoepfe }, () => 'knopf' as const)];
  f.tasche = [];
  f.haende = null;
  f.knoepfe = 0;
  for (const art of arten) {
    legeTeil(k.welt, art, f);
    k.melde({ art: 'teilAbgelegt', teil: art, x: f.x, y: f.y, z: f.z });
  }
}

/** Setzt eine Figur stehend an einen Ort, zum Beispiel neben das offene Glas. Ob dort Platz ist, prüft der Aufrufer. */
export function versetze(f: Mensch, ort: Punkt3): void {
  loesen(f);
  const { haende, sprungUnten } = f;
  Object.assign(f, neueLauffigur(ort, f.winkel), { haende, sprungUnten });
}

/** Über den Rand. Zählt ab jetzt für den Sieg; den Schluss daraus zieht wertung.ts. */
export function entkommen(k: Kontext, f: Mensch): void {
  if (f.ort === 'frei') return;
  loesen(f);
  f.ort = 'frei';
  f.tut = false;
  f.zustand = 'jubelt';
  k.melde({ art: 'entkommen', mensch: f.id });
}
