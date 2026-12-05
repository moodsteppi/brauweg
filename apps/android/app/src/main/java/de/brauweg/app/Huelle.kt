package de.brauweg.app

import android.net.Uri
import java.net.URI

/**
 * Was die Huelle ueber sich weiss — an einer Stelle, wie `Huelle.swift` in
 * der iOS-Huelle.
 *
 * Der Client liegt im App-Paket (assets/web, siehe werkzeug/web-uebernehmen.mjs)
 * und wird unter [HERKUNFT] ausgeliefert. Dass es genau diese Adresse ist,
 * hat einen Grund, der im Server steht (`APP_ORIGIN_ANDROID` in
 * packages/server/src/http/app.ts): Nur an diese Herkunft und an
 * `brauweg://app` gibt der Server das Sitzungstoken heraus.
 */
object Huelle {
    const val HERKUNFT = "https://appassets.androidplatform.net"
    const val HOST = "appassets.androidplatform.net"

    /** Wo der Server steht. Debug: Staging, Release: Produktion (app/build.gradle.kts). */
    val apiBasis: String = BuildConfig.API_BASE.trimEnd('/')

    /**
     * Die Hosts, deren Links die App oeffnet — dieselben wie `linkHosts` in
     * `Huelle.swift`. Geoeffnet wird ein Link aber nur, wenn er zum Server
     * gehoert, mit dem diese App spricht ([serverHost]): Ein Staging-Code hat
     * auf der Produktion keinen Tisch.
     */
    val LINK_HOSTS: Set<String> = setOf("www.brauweg-spielen.de", "staging.brauweg-spielen.de")

    /** Der Host von [apiBasis], klein geschrieben. */
    val serverHost: String get() = hostVon(apiBasis)

    /** Ohne `android.net.Uri`, damit es auch im Unit-Test laeuft. */
    fun hostVon(adresse: String): String =
        runCatching { URI(adresse).host?.lowercase() }.getOrNull() ?: ""

    private val BEITRITT = Regex("^/beitritt/([A-Za-z0-9-]{4,24})/?$")

    /** BroRemote-Spiele, die ein Link direkt waehlen darf (wie in `Huelle.swift`). */
    private val BROREMOTE_SPIELE = setOf("building", "brotanks", "kegeln")
    private val RAUM = Regex("^[A-Fa-f0-9]{8}$")

    /**
     * Welcher Pfad der Huelle zu einem geoeffneten Link gehoert, oder null.
     *
     * Die Pfade sind dieselben wie unter iOS (`Huelle.pfadFuerLink`) und wie
     * `APP_LINK_PFADE` im Server (app-verknuepfung.ts): `/beitritt/<CODE>`,
     * `/broremote` (mit `?spiel=`), `/ice-clash` und `/tanks-online` (mit
     * `?raum=`). Der Client liest sie beim Start selbst — hier wird nur die
     * Webadresse in die der Huelle umgesetzt. Alles andere oeffnet die App
     * ganz normal bzw. den Browser.
     */
    fun pfadFuerLink(link: Uri?, server: String = serverHost): String? {
        if (link == null) return null
        return pfadFuer(
            schema = link.scheme, host = link.host, pfad = link.path,
            spiel = link.getQueryParameter("spiel"), raum = link.getQueryParameter("raum"),
            fragment = link.encodedFragment, server = server,
        )
    }

    /** Der Kern von [pfadFuerLink] — ohne Android, also pruefbar. */
    fun pfadFuer(
        schema: String?,
        host: String?,
        pfad: String?,
        spiel: String? = null,
        raum: String? = null,
        fragment: String? = null,
        server: String = serverHost,
    ): String? {
        val h = host?.lowercase() ?: return null
        if (schema?.lowercase() != "https" || h !in LINK_HOSTS || h != server.lowercase()) return null
        if (pfad == "/broremote") {
            val auswahl = if (spiel in BROREMOTE_SPIELE) "?spiel=$spiel" else ""
            return "/broremote" + auswahl + (fragment?.let { "#$it" } ?: "")
        }
        if (pfad == "/ice-clash" || pfad == "/tanks-online") {
            val code = raum ?: ""
            return if (RAUM.matches(code)) "$pfad?raum=${code.uppercase()}" else pfad
        }
        return pfadFuerPfad(pfad)
    }

    /** Nur der Pfadteil: `/beitritt/<CODE>` und `/broremote`. */
    fun pfadFuerPfad(pfad: String?): String? {
        if (pfad == null) return null
        if (pfad == "/broremote") return pfad
        val code = BEITRITT.find(pfad)?.groupValues?.get(1) ?: return null
        return "/beitritt/$code"
    }

    /**
     * Pfade, auf denen die App auch quer stehen darf — dieselben wie
     * `spielQuer` im `HauptController` der iOS-Huelle (BroRemote-Buehne,
     * BroTanks Online). Sonst bleibt es hochkant.
     */
    fun querErlaubt(pfad: String?): Boolean = pfad == "/broremote" || pfad == "/tanks-online"

    /**
     * Was dem Client vor seiner ersten Zeile eingespritzt wird.
     *
     * `window.BRAUWEG_APP` ist die Absprache mit `laufzeit.ts`: Steht es da,
     * spricht der Client den Server unter `apiBase` an und traegt sein Token
     * selbst. Dazu Nachbauten fuer Web-Schnittstellen, die der
     * Android-WebView nicht kennt — Teilen und Wach-Halten — ueber
     * [Bruecke]. Wo der WebView sie doch kennt, bleibt seine eigene.
     * `navigator.vibrate` kennt der Android-WebView selbst (Erlaubnis
     * VIBRATE im Manifest); das `summen` der iOS-Huelle braucht es hier nicht.
     */
    fun vorspann(
        push: Boolean = BuildConfig.PUSH,
        lan: Boolean = BroRemoteNetz.VERFUEGBAR,
        api: String = apiBasis,
    ): String = listOf(
        "<script>",
        // plattform und push: Der Client soll fragen koennen, ob es hier
        // Push gibt, statt es am User-Agent zu raten. push ist false, solange
        // der Schalter aus ist (app/build.gradle.kts).
        // faehigkeiten: was diese Huelle nativ kann. Der Client des Releases
        // 07.12. liest es noch nicht; die Plattform-Liste (Umbau) fragt es,
        // statt nach der Plattform zu raten.
        "window.BRAUWEG_APP = { apiBase: ${jsText(api)}, plattform: 'android', push: $push, " +
            "faehigkeiten: ${faehigkeiten(push, lan).joinToString(", ", "[", "]") { "'$it'" }} };",
        "(function () {",
        "  var b = window.BrauwegNativ;",
        "  if (!b) return;",
        "  if (typeof navigator.share !== 'function') {",
        "    navigator.share = function (d) { b.teilen(JSON.stringify(d || {})); return Promise.resolve(); };",
        "    navigator.canShare = function () { return true; };",
        "  }",
        // Wie unter iOS: mehrere Sperren gleichzeitig (useTischwache fordert
        // nach jedem Sichtbarwerden neu an). Der Schirm bleibt an, bis die
        // letzte frei ist — sonst schaltete das Freigeben der alten Sperre
        // die neue gleich mit ab.
        "  if (!('wakeLock' in navigator)) {",
        "    var offen = 0;",
        "    navigator.wakeLock = { request: function () {",
        "      offen += 1; if (offen === 1) b.wachHalten(true);",
        "      var s = { released: false, type: 'screen', onrelease: null,",
        "        addEventListener: function () {}, removeEventListener: function () {},",
        "        release: function () {",
        "          if (!s.released) { s.released = true; offen = Math.max(0, offen - 1); if (offen === 0) b.wachHalten(false); }",
        "          return Promise.resolve();",
        "        } };",
        "      return Promise.resolve(s);",
        "    } };",
        "  }",
        // BroRemote im lokalen Netz: dieselbe Gestalt wie unter iOS
        // (`window.BroRemoteNativ(daten)`, Antworten als `brauweg:broremote`).
        // Nur wenn die Huelle es kann — der Client fragt `typeof
        // BroRemoteNativ` (broremote/transport.ts) und nimmt sonst das Relay.
        if (lan) {
            "  if (typeof b.broremote === 'function') window.BroRemoteNativ = function (d) { b.broremote(JSON.stringify(d || {})); };"
        } else {
            ""
        },
        "})();",
        "</script>",
    ).filter { it.isNotEmpty() }.joinToString("\n")

    /** Was diese Huelle nativ kann — siehe [vorspann]. */
    fun faehigkeiten(push: Boolean, lan: Boolean): List<String> = buildList {
        add("teilen")
        add("wachHalten")
        add("summen")
        if (push) add("pushErlauben")
        if (lan) add("broremote")
        add("pflichtUpdate")
    }

    /*
     * Die Ereignisse zwischen Huelle und Client. Die NAMEN sind eine
     * Absprache mit dem Client und mit der iOS-Huelle (apps/ios), die sie
     * uebernimmt — umbenennen heisst: an allen drei Stellen zugleich.
     */

    /** Ein Push-Token ist da: `detail = {plattform: 'android', token}`. */
    const val PUSH_EREIGNIS = "brauweg:push-token"

    /**
     * Die Zurueck-Taste wurde gedrueckt. `cancelable`: Ruft der Client
     * `preventDefault()`, hat er selbst zurueckgeblaettert (zuruecktaste.ts).
     */
    const val ZURUECK_EREIGNIS = "brauweg:zurueck"

    /** Eine Mitteilung wurde angetippt: `detail = {tableId, gameId}`. */
    const val TISCH_EREIGNIS = "brauweg:push-tisch"

    /** Antworten des lokalen BroRemote-Netzes an den Client (wie unter iOS). */
    const val BROREMOTE_EREIGNIS = "brauweg:broremote"

    /**
     * Meldet dem Client ein Push-Token.
     *
     * Zweimal, weil niemand weiss, wer zuerst da ist: als Ereignis fuer den,
     * der schon horcht, und als `window.BRAUWEG_APP.pushToken` fuer den, der
     * erst spaeter hinsieht. Das Token kommt von Firebase irgendwann nach
     * dem Start — oft bevor React seine Effekte angehaengt hat.
     */
    fun pushTokenSkript(token: String): String =
        "(function () {" +
            " var d = { plattform: 'android', token: ${jsText(token)} };" +
            " if (window.BRAUWEG_APP) window.BRAUWEG_APP.pushToken = d;" +
            " window.dispatchEvent(new CustomEvent('$PUSH_EREIGNIS', { detail: d }));" +
            " })();"

    /**
     * Meldet dem Client den Tisch einer angetippten Mitteilung — wie das
     * Token zweimal: als Ereignis und als `window.BRAUWEG_APP.pushTisch` fuer
     * den, der erst nach der Anmeldung hinsieht
     * (packages/client/src/mitteilung-antippen.ts). Dieselbe Gestalt wie
     * `Huelle.tischSkript` unter iOS.
     */
    fun tischSkript(tableId: String, gameId: String): String =
        "(function () {" +
            " var d = { tableId: ${jsText(tableId)}, gameId: ${jsText(gameId)} };" +
            " if (window.BRAUWEG_APP) window.BRAUWEG_APP.pushTisch = d;" +
            " window.dispatchEvent(new CustomEvent('$TISCH_EREIGNIS', { detail: d }));" +
            " })();"

    /** Eine Antwort des lokalen BroRemote-Netzes (JSON-Text) als Ereignis. */
    fun broremoteSkript(json: String): String =
        "window.dispatchEvent(new CustomEvent('$BROREMOTE_EREIGNIS', { detail: JSON.parse(${jsText(json)}) }));"

    /**
     * Fragt den Client, ob er die Zurueck-Taste selbst verarbeitet. Das
     * Ergebnis des Skripts ist `true`, wenn er `preventDefault()` rief.
     */
    val ZURUECK_SKRIPT: String =
        "(function () {" +
            " var e = new CustomEvent('$ZURUECK_EREIGNIS', { cancelable: true });" +
            " window.dispatchEvent(e);" +
            " return e.defaultPrevented;" +
            " })();"

    /**
     * Eine Zeichenkette als JavaScript-Literal. U+2028 und U+2029 mit, wie
     * unter iOS: In aelteren Engines beenden sie sonst die Zeichenkette.
     */
    fun jsText(s: String): String {
        val aus = StringBuilder("\"")
        for (z in s) {
            when (z) {
                '\\' -> aus.append("\\\\")
                '"' -> aus.append("\\\"")
                '\n' -> aus.append("\\n")
                '\r' -> aus.append("\\r")
                ' ' -> aus.append("\\u2028")
                ' ' -> aus.append("\\u2029")
                else -> aus.append(z)
            }
        }
        return aus.append('"').toString()
    }
}
