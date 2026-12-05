package de.brauweg.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Welche Links die App oeffnet. Nur der Einladungslink (#203) — und genau in
 * der Form, die der Client selbst liest (einladungslink.ts: 4 bis 24 Zeichen
 * aus Buchstaben, Ziffern und Bindestrich).
 */
class HuelleTest {
    @Test
    fun einladungWirdZumPfadDerHuelle() {
        assertEquals("/beitritt/K7X9MQ", Huelle.pfadFuerPfad("/beitritt/K7X9MQ"))
        assertEquals("/beitritt/k7x-9mq", Huelle.pfadFuerPfad("/beitritt/k7x-9mq/"))
    }

    @Test
    fun allesAndereBleibtAussen() {
        for (pfad in listOf(null, "/", "/beitritt/", "/beitritt/ab", "/beitritt/K7X9MQ/mehr", "/verify", "/beitritt/<x>")) {
            assertNull(pfad, Huelle.pfadFuerPfad(pfad))
        }
    }

    /*
     * Die Namen der Ereignisse sind eine Absprache mit dem Client und mit der
     * iOS-Huelle. Wer sie hier aendert, bricht beide, ohne dass es knallt —
     * deshalb stehen sie woertlich in der Probe.
     */
    @Test
    fun pushTokenGehtAlsEreignisUndBleibtLiegen() {
        val skript = Huelle.pushTokenSkript("abc:DEF_123")
        assertTrue(skript.contains("new CustomEvent('brauweg:push-token'"))
        assertTrue(skript.contains("plattform: 'android'"))
        assertTrue(skript.contains("""token: "abc:DEF_123""""))
        assertTrue(skript.contains("window.BRAUWEG_APP.pushToken = d"))
    }

    @Test
    fun einFremdesTokenBrichtNichtAusDerZeichenkette() {
        val skript = Huelle.pushTokenSkript("a\"; alert(1); \"\n")
        assertTrue(skript.contains("""token: "a\"; alert(1); \"\n""""))
    }

    @Test
    fun zurueckFragtErstDenClient() {
        assertTrue(Huelle.ZURUECK_SKRIPT.contains("new CustomEvent('brauweg:zurueck', { cancelable: true })"))
        assertTrue(Huelle.ZURUECK_SKRIPT.contains("return e.defaultPrevented"))
    }

    @Test
    fun derVorspannSagtObEsPushGibt() {
        assertTrue(vorspann(push = false).contains("plattform: 'android', push: false"))
        assertTrue(vorspann(push = true).contains("push: true"))
        assertFalse(vorspann(push = false).contains("pushToken"))
    }

    // ---- Links wie unter iOS (Huelle.pfadFuerLink in apps/ios) -------------

    private val www = "www.brauweg-spielen.de"
    private val staging = "staging.brauweg-spielen.de"

    private fun link(pfad: String, host: String = www, server: String = www, spiel: String? = null,
                     raum: String? = null, fragment: String? = null, schema: String = "https") =
        Huelle.pfadFuer(schema, host, pfad, spiel, raum, fragment, server)

    @Test
    fun linksNurFuerDenEigenenServer() {
        assertEquals("/beitritt/K7X9MQ", link("/beitritt/K7X9MQ"))
        assertEquals("/beitritt/K7X9MQ", link("/beitritt/K7X9MQ", host = staging, server = staging))
        // Ein Staging-Code hat auf der Produktion keinen Tisch — und umgekehrt.
        assertNull(link("/beitritt/K7X9MQ", host = staging, server = www))
        assertNull(link("/beitritt/K7X9MQ", host = www, server = staging))
        assertNull(link("/beitritt/K7X9MQ", host = "boese.example"))
        assertNull(link("/beitritt/K7X9MQ", schema = "http"))
        assertEquals("/beitritt/K7X9MQ", link("/beitritt/K7X9MQ", host = "WWW.Brauweg-Spielen.de"))
    }

    @Test
    fun broremoteMitSpielUndFragment() {
        assertEquals("/broremote", link("/broremote"))
        assertEquals("/broremote?spiel=kegeln", link("/broremote", spiel = "kegeln"))
        assertEquals("/broremote?spiel=building#raum=AB", link("/broremote", spiel = "building", fragment = "raum=AB"))
        // Ein unbekanntes Spiel faellt weg, statt in die Adresse zu wandern.
        assertEquals("/broremote", link("/broremote", spiel = "<script>"))
        assertEquals("/broremote", Huelle.pfadFuerPfad("/broremote"))
    }

    @Test
    fun raumcodesNurInDerErwartetenForm() {
        assertEquals("/ice-clash?raum=ABCDEF12", link("/ice-clash", raum = "abcdef12"))
        assertEquals("/tanks-online?raum=0123ABCD", link("/tanks-online", raum = "0123ABCD"))
        assertEquals("/tanks-online", link("/tanks-online", raum = "zu-kurz"))
        assertEquals("/ice-clash", link("/ice-clash"))
    }

    @Test
    fun querNurAufDerBuehne() {
        assertTrue(Huelle.querErlaubt("/broremote"))
        assertTrue(Huelle.querErlaubt("/tanks-online"))
        assertFalse(Huelle.querErlaubt("/"))
        assertFalse(Huelle.querErlaubt("/ice-clash"))
        assertFalse(Huelle.querErlaubt(null))
    }

    @Test
    fun hostAusDerServeradresse() {
        assertEquals(www, Huelle.hostVon("https://www.brauweg-spielen.de"))
        assertEquals(staging, Huelle.hostVon("https://Staging.brauweg-spielen.de/"))
        assertEquals("", Huelle.hostVon("kaputt ::"))
    }

    // ---- Vorspann: Faehigkeiten, BroRemote, Wach-Halten ---------------------

    private fun vorspann(push: Boolean = false, lan: Boolean = true) =
        Huelle.vorspann(push = push, lan = lan, api = "https://www.brauweg-spielen.de")

    @Test
    fun derVorspannNenntSeineFaehigkeiten() {
        assertTrue(vorspann(push = true, lan = true).contains("faehigkeiten: ['teilen', 'wachHalten', 'summen', 'pushErlauben', 'broremote', 'pflichtUpdate']"))
        assertTrue(vorspann(push = false, lan = false).contains("faehigkeiten: ['teilen', 'wachHalten', 'summen', 'pflichtUpdate']"))
    }

    @Test
    fun broremoteNurWennDieHuelleEsKann() {
        // Der Client fragt `typeof BroRemoteNativ` (broremote/transport.ts).
        assertTrue(vorspann(lan = true).contains("window.BroRemoteNativ = function (d) { b.broremote(JSON.stringify(d || {})); }"))
        assertFalse(vorspann(lan = false).contains("BroRemoteNativ"))
    }

    @Test
    fun wachHaltenZaehltDieSperren() {
        // Zwei Sperren, eine frei: Der Schirm bleibt an (useTischwache).
        val v = vorspann()
        assertTrue(v.contains("offen += 1; if (offen === 1) b.wachHalten(true);"))
        assertTrue(v.contains("if (offen === 0) b.wachHalten(false);"))
    }

    @Test
    fun einAngetippterTischGehtAlsEreignisUndBleibtLiegen() {
        val skript = Huelle.tischSkript("t-1", "skat")
        assertTrue(skript.contains("new CustomEvent('brauweg:push-tisch'"))
        assertTrue(skript.contains("""tableId: "t-1", gameId: "skat""""))
        assertTrue(skript.contains("window.BRAUWEG_APP.pushTisch = d"))
    }

    @Test
    fun broremoteAntwortenGehenAlsEreignis() {
        val skript = Huelle.broremoteSkript("""{"art":"offen","id":"x"}""")
        assertTrue(skript.startsWith("window.dispatchEvent(new CustomEvent('brauweg:broremote'"))
        assertTrue(skript.contains("""JSON.parse("{\"art\":\"offen\",\"id\":\"x\"}")"""))
    }

    @Test
    fun zeilentrennerBrechenNichtAusDemText() {
        assertEquals("\"a\\u2028b\\u2029c\"", Huelle.jsText("a b c"))
    }
}

/** Die Adresspruefung des lokalen BroRemote-Netzes — wie `lokaleAdresse` unter iOS. */
class BroRemoteNetzTest {
    @Test
    fun nurPrivateAdressenMitBroremotePfad() {
        for (gut in listOf("ws://192.168.1.20:4711/broremote", "ws://10.0.0.5:1/broremote",
            "ws://172.16.3.4:65535/broremote", "ws://169.254.1.1:8080/broremote")) {
            assertEquals(gut, gut, BroRemoteNetz.lokaleAdresse(gut)?.toString())
        }
        for (schlecht in listOf("wss://192.168.1.20:4711/broremote", "ws://8.8.8.8:4711/broremote",
            "ws://192.168.1.20/broremote", "ws://192.168.1.20:4711/anders", "ws://172.32.0.1:4711/broremote",
            "ws://beispiel.de:4711/broremote", "ws://192.168.1.20:4711/broremote?x=1",
            "ws://a@192.168.1.20:4711/broremote", "ws://192.168.1.256:4711/broremote", "kaputt")) {
            assertNull(schlecht, BroRemoteNetz.lokaleAdresse(schlecht))
        }
    }
}
