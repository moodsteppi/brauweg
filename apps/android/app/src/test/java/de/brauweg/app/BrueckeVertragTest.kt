package de.brauweg.app

import org.json.JSONObject
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File

/**
 * Der Brueckenvertrag (05.12.2026): `packages/client/src/bruecke/vertrag.json`
 * ist die eine Liste, an der Client, iOS und Android geprueft werden. Rot,
 * wenn Android einen Pflichtbefehl nicht ansagt, etwas ansagt, das der
 * Vertrag nicht kennt, oder wenn der Weg in [Bruecke] bzw. im Vorspann fehlt.
 */
class BrueckeVertragTest {

    private data class Befehl(val name: String, val weg: String?, val pflicht: Boolean, val plattformen: List<String>?)

    /** Gradle startet die Proben im Modulordner (apps/android/app). */
    private fun vertrag(): List<Befehl> {
        val datei = File("../../../packages/client/src/bruecke/vertrag.json")
        assertTrue("vertrag.json nicht gefunden unter ${datei.absolutePath}", datei.isFile)
        val liste = JSONObject(datei.readText()).getJSONArray("befehle")
        return (0 until liste.length()).map { i ->
            val b = liste.getJSONObject(i)
            Befehl(
                name = b.getString("name"),
                weg = if (b.isNull("weg")) null else b.getString("weg"),
                pflicht = b.getBoolean("pflicht"),
                plattformen = b.optJSONArray("plattformen")?.let { p -> (0 until p.length()).map { p.getString(it) } },
            )
        }
    }

    @Test
    fun jederPflichtbefehlIstAngesagt() {
        val angesagt = Huelle.faehigkeiten(push = false, lan = false)
        for (b in vertrag().filter { it.pflicht }) {
            assertTrue("Pflichtbefehl ${b.name} fehlt in Huelle.faehigkeiten", b.name in angesagt)
        }
    }

    @Test
    fun nichtsAngesagtWasDerVertragNichtKennt() {
        val bekannt = vertrag().filter { it.plattformen?.contains("android") ?: true }.map { it.name }.toSet()
        for (f in Huelle.faehigkeiten(push = true, lan = true)) {
            assertTrue("$f steht nicht in vertrag.json (oder nicht fuer Android)", f in bekannt)
        }
    }

    @Test
    fun appleGibtEsHierNicht() {
        assertFalse("appleAnmelden" in Huelle.faehigkeiten(push = true, lan = true))
    }

    /** Jeder Weg, den Android ansagt, ist auch verdrahtet. */
    @Test
    fun derWegIstDa() {
        val methoden = Bruecke::class.java.declaredMethods.map { it.name }.toSet()
        val js = Huelle.vorspann(push = true, lan = true)
        val angesagt = Huelle.faehigkeiten(push = true, lan = true)
        for (b in vertrag().filter { it.name in angesagt }) {
            when (val weg = b.weg) {
                null -> Unit
                "navigator.vibrate" -> Unit // hat der WebView selbst (Erlaubnis VIBRATE im Manifest)
                "BroRemoteNativ" -> {
                    assertTrue("broremote" in methoden)
                    assertTrue(js.contains("window.BroRemoteNativ = function"))
                }
                else -> {
                    if (!weg.startsWith("BrauwegNativ.")) fail("unbekannter Weg $weg")
                    val name = weg.removePrefix("BrauwegNativ.")
                    assertTrue("Bruecke.$name fehlt", name in methoden)
                }
            }
        }
    }
}
