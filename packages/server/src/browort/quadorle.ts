import { and, eq, sql } from 'drizzle-orm';
import { quadorleRunde } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { conflict } from '../errors.js';
import { heute } from '../truhen.js';
import { pruefeWort, SALZ } from './dienst.js';
import { farben, quadorleWoerter, QUADORLE_VERSUCHE } from './regeln.js';

function ansicht(tag: string, versuche: string[], woerter: string[]) {
  const geloest = woerter.every(wort => versuche.includes(wort));
  const fertig = geloest || versuche.length >= QUADORLE_VERSUCHE;
  const felder = woerter.map(loesung => {
    const treffer = versuche.indexOf(loesung);
    const geraten = treffer < 0 ? versuche : versuche.slice(0, treffer + 1);
    return {
      geloest: treffer >= 0,
      loesung: treffer >= 0 || fertig ? loesung : null,
      versuche: geraten.map(wort => ({ wort, farben: farben(wort, loesung) })),
    };
  });
  return { tag, versuche, maxVersuche: QUADORLE_VERSUCHE, fertig, geloest, felder };
}

async function lese(db: Db, accountId: string, tag: string) {
  const [runde] = await db.select().from(quadorleRunde)
    .where(and(eq(quadorleRunde.accountId, accountId), eq(quadorleRunde.tag, tag)));
  return runde?.versuche ?? [];
}

export async function quadorleHeute(db: Db, accountId: string, jetzt = new Date()) {
  const tag = heute(jetzt);
  return ansicht(tag, await lese(db, accountId, tag), quadorleWoerter(tag, SALZ));
}

export async function quadorleRaten(db: Db, accountId: string,
  eingabe: { wort: string; tag: string; anzahl: number }, jetzt = new Date()) {
  const tag = heute(jetzt);
  const wort = pruefeWort(eingabe.wort);
  const vorher = await lese(db, accountId, tag);
  const woerter = quadorleWoerter(tag, SALZ);
  if (eingabe.tag !== tag || eingabe.anzahl !== vorher.length) throw conflict('browortDoppelt');
  if (ansicht(tag, vorher, woerter).fertig) throw conflict('browortFertig');
  const versuche = [...vorher, wort];
  // Ein Tipp zählt einmal, auch wenn zwei Geräte dieselbe Zeile gleichzeitig abschicken.
  const gespeichert = await db.insert(quadorleRunde).values({ accountId, tag, versuche })
    .onConflictDoUpdate({ target: [quadorleRunde.accountId, quadorleRunde.tag], set: { versuche },
      setWhere: sql`jsonb_array_length(${quadorleRunde.versuche}) = ${vorher.length}` })
    .returning({ tag: quadorleRunde.tag });
  if (!gespeichert.length) throw conflict('browortDoppelt');
  return ansicht(tag, versuche, woerter);
}
