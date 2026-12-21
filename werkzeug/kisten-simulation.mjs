#!/usr/bin/env node
// Kisten-Simulator: rechnet das Sammeln über 90 Tage nach, mit GENAU dem Wurf
// des Servers (packages/server/src/kisten.ts, aus dem gebauten dist/).
//
// WARUM ein Simulator: Die Zahlen im Artefakt „Kisten-Rework Weihnachten"
// (Tempo je Skin, Münzen pro Tag, Edelsteine im Monat) sind Schätzungen von
// Hand. Ob sie mit der Tabelle in kisten.ts zusammenpassen, sieht man erst,
// wenn man sie viele Male würfelt. Passt eine Zahl nicht, wird zuerst Robin
// gefragt und dann geändert, nicht umgekehrt.
//
// Aufruf (nach `npm run build` im Wurzelverzeichnis):
//   node werkzeug/kisten-simulation.mjs                 heutiger Katalog
//   node werkzeug/kisten-simulation.mjs --skins 3,2,1   gedachter Katalog (selten,episch,legendär)
//   node werkzeug/kisten-simulation.mjs --bots          alle Siege gegen Bots
//   node werkzeug/kisten-simulation.mjs --tage 90 --laeufe 500 --siege 4 --oeffnen 3
//
// Das Modell eines „täglich aktiven" Spielers (wie im Artefakt): alle 8
// Aufgaben (65 Münzen), Tageskiste, etwa 4 Siege, davon 3 Kisten geöffnet,
// weil immer nur eine aufschließt. Nicht drin: Stufen- und Weg-Kisten (hängen
// an XP und Trophäen), Pro-Subway, Kauf-Kisten. Joker werden sofort auf das
// Stück ihrer Stufe gesetzt, dem am wenigsten fehlt.

import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'

const wurzel = resolve(import.meta.dirname, '..')
const dist = resolve(wurzel, 'packages/server/dist/src')
if (!existsSync(resolve(dist, 'kisten.js'))) {
  console.error('kisten-simulation: packages/server/dist fehlt — erst `npm run build` im Wurzelverzeichnis.')
  process.exit(1)
}
const K = await import(pathToFileURL(resolve(dist, 'kisten.js')).href)
const { KATALOG } = await import(pathToFileURL(resolve(dist, 'kosmetik.js')).href)
const { WAREN, istFrei } = await import(pathToFileURL(resolve(dist, 'tischware.js')).href)

function arg(name, vorgabe) {
  const i = process.argv.indexOf(`--${name}`)
  if (i < 0) return vorgabe
  const wert = process.argv[i + 1]
  return wert === undefined || wert.startsWith('--') ? true : wert
}

const TAGE = Number(arg('tage', 90))
const LAEUFE = Number(arg('laeufe', 500))
const SIEGE = Number(arg('siege', 4))
const OEFFNEN = Number(arg('oeffnen', 3))
const BOTS = arg('bots', false) === true
const AUFGABEN_MUENZEN = 65

function katalogSkins() {
  const gedacht = arg('skins', null)
  if (typeof gedacht === 'string') {
    const [s, e, l] = gedacht.split(',').map(Number)
    const liste = []
    for (let i = 0; i < s; i++) liste.push({ id: `selten-${i}`, stufe: 'selten', preis: 250 })
    for (let i = 0; i < e; i++) liste.push({ id: `episch-${i}`, stufe: 'episch', preis: 450 })
    for (let i = 0; i < l; i++) liste.push({ id: `legendaer-${i}`, stufe: 'legendaer', preis: 600 })
    return liste
  }
  return KATALOG.filter((st) => st.slot === 'skin' && st.herkunft === 'shop' && st.preis.gems > 0).map((st) => ({
    id: st.id,
    stufe: K.teilStufe(st.seltenheit),
    preis: st.preis.gems,
  }))
}

const SKINS = katalogSkins()
const EMOTES = WAREN.filter((w) => w.art === 'emote' && !istFrei(w)).map((w) => ({ id: w.id, stufe: K.teilStufe(w.seltenheit) }))
const TISCHWARE = WAREN.filter((w) => ['szene', 'blatt', 'ruecken', 'wappen', 'klang', 'musik'].includes(w.art) && !istFrei(w) && !w.nurErspielt).map((w) => w.id)

function lauf() {
  const teile = new Map()
  const besitz = new Set()
  const joker = { selten: 0, episch: 0, legendaer: 0 }
  const ersterSkin = { selten: null, episch: null, legendaer: null }
  let alleSkins = null
  let muenzen = 0
  let edelsteine = 0
  let tischware = 0
  let boosts = 0

  const stand = () => ({
    skins: SKINS.filter((s) => !besitz.has(s.id)).map((s) => ({ id: s.id, art: 'skin', stufe: s.stufe, benoetigt: K.TEILE_JE_SKIN[s.stufe], hat: teile.get(s.id) ?? 0 })),
    emotes: EMOTES.filter((e) => !besitz.has(e.id)).map((e) => ({ id: e.id, art: 'emote', stufe: e.stufe, benoetigt: K.TEILE_JE_EMOTE[e.stufe], hat: teile.get(e.id) ?? 0 })),
    tischware: TISCHWARE.filter((id) => !besitz.has(id)),
  })

  const ablegen = (id, anzahl, tag) => {
    const skin = SKINS.find((s) => s.id === id)
    const bedarf = skin ? K.TEILE_JE_SKIN[skin.stufe] : K.TEILE_JE_EMOTE[EMOTES.find((e) => e.id === id).stufe]
    const neu = (teile.get(id) ?? 0) + anzahl
    teile.set(id, neu)
    if (neu >= bedarf) besitzen(id, tag)
  }
  const besitzen = (id, tag) => {
    besitz.add(id)
    teile.delete(id)
    const skin = SKINS.find((s) => s.id === id)
    if (skin && ersterSkin[skin.stufe] === null) ersterSkin[skin.stufe] = tag
    if (alleSkins === null && SKINS.every((s) => besitz.has(s.id))) alleSkins = tag
  }
  const jokerSetzen = (tag) => {
    for (const stufe of K.TEIL_STUFEN) {
      while (joker[stufe] > 0) {
        const offen = [...SKINS, ...EMOTES.map((e) => ({ ...e, emote: true }))]
          .filter((z) => z.stufe === stufe && !besitz.has(z.id))
          .map((z) => ({ id: z.id, fehlt: (z.emote ? K.TEILE_JE_EMOTE : K.TEILE_JE_SKIN)[stufe] - (teile.get(z.id) ?? 0) }))
          .sort((a, b) => a.fehlt - b.fehlt)
        if (offen.length === 0) break
        joker[stufe] -= 1
        ablegen(offen[0].id, 1, tag)
      }
    }
  }
  const oeffne = (art, tag) => {
    const inhalt = K.inhaltWuerfeln(art, stand(), Math.random)
    muenzen += inhalt.muenzen
    edelsteine += inhalt.edelsteine
    for (const teil of inhalt.teile) ablegen(teil.ziel, teil.anzahl, tag)
    for (const j of inhalt.joker) joker[j.stufe] += j.anzahl
    boosts += inhalt.boosts.length
    if (inhalt.tischware) { besitz.add(inhalt.tischware); tischware += 1 }
    if (inhalt.skin) besitzen(inhalt.skin, tag)
    jokerSetzen(tag)
  }

  for (let tag = 1; tag <= TAGE; tag++) {
    muenzen += AUFGABEN_MUENZEN
    oeffne('tag', tag)
    for (let i = 0; i < Math.min(SIEGE, OEFFNEN); i++) oeffne(K.siegesKisteWuerfeln(BOTS ? 'bots' : 'menschen', Math.random), tag)
  }
  const emotes = EMOTES.filter((e) => besitz.has(e.id)).length
  return { ersterSkin, alleSkins, muenzen, edelsteine, tischware, boosts, emotes }
}

const ergebnisse = Array.from({ length: LAEUFE }, lauf)

function median(werte) {
  const da = werte.filter((w) => w !== null).sort((a, b) => a - b)
  if (da.length === 0) return 'nie'
  const mitte = da[Math.floor(da.length / 2)]
  const anteil = Math.round((da.length / werte.length) * 100)
  return anteil === 100 ? `${mitte}` : `${mitte} (nur ${anteil} % der Läufe)`
}
const mittel = (werte) => werte.reduce((a, b) => a + b, 0) / werte.length

console.log(`Kisten-Simulation: ${LAEUFE} Läufe über ${TAGE} Tage, ${Math.min(SIEGE, OEFFNEN)} Sieges-Kisten am Tag${BOTS ? ' (gegen Bots)' : ''}.`)
console.log(`Skins im Katalog: ${SKINS.map((s) => `${s.id} (${s.stufe})`).join(', ') || 'keine'}`)
console.log(`Emotes zum Sammeln: ${EMOTES.length}, Tisch-Kosmetik: ${TISCHWARE.length}`)
console.log('')
console.log('Tage bis (Median):')
for (const stufe of K.TEIL_STUFEN) {
  if (!SKINS.some((s) => s.stufe === stufe)) { console.log(`  1. ${stufe} Skin: keiner im Katalog`); continue }
  console.log(`  1. ${stufe} Skin: ${median(ergebnisse.map((e) => e.ersterSkin[stufe]))}`)
}
console.log(`  alle Skins: ${median(ergebnisse.map((e) => e.alleSkins))}`)
console.log('')
console.log(`Münzen am Tag (Aufgaben + Kisten): ${mittel(ergebnisse.map((e) => e.muenzen / TAGE)).toFixed(1)}`)
console.log(`  davon aus Kisten: ${mittel(ergebnisse.map((e) => e.muenzen / TAGE - AUFGABEN_MUENZEN)).toFixed(1)}`)
console.log(`Edelsteine im Monat (ohne Stufen): ${mittel(ergebnisse.map((e) => (e.edelsteine / TAGE) * 30)).toFixed(1)}`)
console.log(`Emotes nach ${TAGE} Tagen: ${mittel(ergebnisse.map((e) => e.emotes)).toFixed(1)} von ${EMOTES.length}`)
console.log(`Tisch-Kosmetik nach ${TAGE} Tagen: ${mittel(ergebnisse.map((e) => e.tischware)).toFixed(1)}`)
console.log(`Boost-Karten am Tag: ${mittel(ergebnisse.map((e) => e.boosts / TAGE)).toFixed(2)}`)
