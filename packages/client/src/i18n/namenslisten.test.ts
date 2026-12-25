/**
 * Namen in festen Listen (Szenerien, Rücken, Zurufe, Klänge, Farben, Tasten,
 * Modi) stehen als Getter da und schlagen erst beim Lesen nach.
 *
 * Zwei Dinge gehen dabei still kaputt: Wer den Getter durch `name: t('…')`
 * ersetzt, friert die Sprache beim Laden ein — und ein Schlüssel, der aus
 * einer Kennung zusammengesetzt ist (`push.anlass.${anlass}`), entgeht der
 * Textsuche in `schluessel-im-code.test.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { BREITEN, FARBEN } from '../bemalung';
import { RUECKEN } from '../decks';
import { SPIELE_MIT_TASTEN, padName, tastenName } from '../eingabe/belegung';
import { EMOTES } from '../emotes';
import { MUSIK_NAMEN, PAKET_NAMEN } from '../klang';
import { KURS_DATEN } from '../startseite/golfkurse';
import { STRECKEN } from '../minispiele/kart/strecken';
import { MODI, RAID_TEAMS } from '../startseite/lobby';
import { SZENEN } from '../szenen';
import { TRUHEN_STIL } from '../truhen-ablauf';
import { setzeSprachwahl, t } from '.';

/** Je Liste die Namen, jedes Mal frisch gelesen. */
const LISTEN: Record<string, () => string[]> = {
  szenen: () => SZENEN.flatMap((s) => [s.name, s.hinweis]),
  ruecken: () => RUECKEN.map((r) => r.name),
  zurufe: () => EMOTES.map((e) => e.name),
  klang: () => [...Object.values(PAKET_NAMEN), ...Object.values(MUSIK_NAMEN)],
  bemalung: () => [...FARBEN, ...BREITEN].map((x) => x.name),
  truhen: () => Object.values(TRUHEN_STIL).map((x) => x.name),
  tasten: () => SPIELE_MIT_TASTEN.flatMap((s) => [s.name, ...s.aktionen.map((a) => a.name)]),
  modi: () => [...MODI, ...RAID_TEAMS, ...MODI.flatMap((m) => m.arten ?? []), ...KURS_DATEN].map((x) => x.name),
  push: () =>
    ['dran', 'start', 'einladung', 'tischeinladung', 'anfrage', 'serie', 'browort', 'clanwort', 'kalender'].flatMap(
      (a) => [t(`push.anlass.${a}`), t(`push.anlass.${a}.hinweis`)],
    ),
  melden: () => ['beleidigung', 'unangemessen', 'betrug', 'spam', 'anderes'].map((g) => t(`melden.grund.${g}`)),
  truhenoeffnung: () => ['zu', 'auf', 'fertig'].map((p) => t(`truhenoeffnung.hinweis.${p}`)),
  monate: () => Array.from({ length: 12 }, (_, i) => t(`spielerprofil.monat.${i + 1}`)),
  brobluffMotive: () => ['krone', 'anker', 'diamant', 'joker'].map((m) => t(`sammlung.brobluff.${m}`)),
  partykisteStufen: () => ['anfaenger', 'standard', 'experte', 'genie'].map((s) => t(`partykiste.ui.menue.stufe.${s}`)),
  kartStrecken: () => Object.values(STRECKEN).map((s) => t(`spielart.kart.${s.kennung}.name`)),
};

describe('Namenslisten', () => {
  afterEach(() => setzeSprachwahl('de'));

  it.each(Object.keys(LISTEN))('„%s" folgt der Sprache und zeigt nie einen Schlüssel', (liste) => {
    const lies = LISTEN[liste]!;
    setzeSprachwahl('de');
    const deutsch = lies();
    setzeSprachwahl('en');
    const englisch = lies();
    // Ein fehlender Schlüssel käme als „szene.stube" zurück.
    for (const name of [...deutsch, ...englisch]) expect(name).not.toMatch(/^[a-z]+\.[a-z]/);
    expect(englisch).not.toEqual(deutsch);
  });

  it('Tasten- und Knopfnamen folgen der Sprache, Aufschriften bleiben', () => {
    expect([tastenName('shift'), padName({ knopf: 12 }), padName({ knopf: 40 }), padName({ knopf: 8 })]).toEqual([
      'Umschalt', 'Kreuz ↑', 'Knopf 40', 'Back',
    ]);
    setzeSprachwahl('en');
    expect([tastenName('shift'), padName({ knopf: 12 }), padName({ knopf: 40 }), padName({ knopf: 8 })]).toEqual([
      'Shift', 'D-pad ↑', 'Button 40', 'Back',
    ]);
  });
});

describe('Kart-Strecken', () => {
  // Der Bildschirm nimmt den Namen aus dem Wörterbuch, der Bauplan trägt ihn weiter für Probe und Werkstatt.
  it('heißen auf Deutsch im Wörterbuch wie im Bauplan', () => {
    setzeSprachwahl('de');
    for (const s of Object.values(STRECKEN)) expect(t(`spielart.kart.${s.kennung}.name`)).toBe(s.name);
  });
});

describe('Löschwort für Gäste', () => {
  afterEach(() => setzeSprachwahl('de'));

  it('jede Sprache nennt ein Wort, das der Server annimmt (LOESCH_WOERTER in server/src/auth/loeschen.ts)', () => {
    for (const [sprache, wort] of [['de', 'LÖSCHEN'], ['en', 'DELETE']] as const) {
      setzeSprachwahl(sprache);
      expect(t('profil.loeschen.wort')).toContain(wort);
      expect(t('error.loeschBestaetigungFehlt')).toContain(wort);
    }
  });
});
