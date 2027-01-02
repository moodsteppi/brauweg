package de.brauweg.app

import android.app.Activity
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import org.java_websocket.WebSocket
import org.java_websocket.client.WebSocketClient
import org.java_websocket.handshake.ClientHandshake
import org.java_websocket.handshake.ServerHandshake
import org.java_websocket.server.WebSocketServer
import org.json.JSONArray
import org.json.JSONObject
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.URI
import java.nio.ByteBuffer
import java.util.Timer
import java.util.UUID
import kotlin.concurrent.schedule

/**
 * BroRemote im lokalen Netz — das Gegenstueck zu `BroRemoteNetz.swift`.
 *
 * Transport allein: Raeume, Sitzrechte und Eingaben prueft derselbe TS-Kern
 * wie im Relay (packages/broremote-kern, im Client). Die Huelle reicht nur
 * Text zwischen WebSockets und Client hin und her — mit denselben Grenzen wie
 * unter iOS, damit ein Geraet im WLAN die App nicht ueberrennen kann:
 * hoechstens 8 Verbindungen, 8 KB je Nachricht, 100 Nachrichten je Sekunde,
 * 64 KB unterwegs, nur Text.
 *
 * Befehle vom Client (`window.BroRemoteNativ`): `host`, `verbinden`,
 * `senden`, `trennen`, `stop`, `scannen`. Antworten als `brauweg:broremote`:
 * `bereit`, `offen`, `text`, `wartet`, `zu`, `fehler`, `hintergrund`, `scan`.
 * Die Namen sind eine Absprache mit broremote/transport.ts und der
 * iOS-Huelle.
 *
 * `fehler` traegt eine Kennung (`grund`), aus der der Client den Satz in
 * seiner Sprache bildet; der deutsche `text` bleibt fuer aeltere Clients.
 */
class BroRemoteNetz(private val melden: (String) -> Unit) {

    companion object {
        /** Diese Huelle kann BroRemote im lokalen Netz (Vorspann, faehigkeiten). */
        const val VERFUEGBAR = true

        const val HOECHSTENS_VERBINDUNGEN = 8
        const val HOECHSTENS_BYTES = 8192
        const val HOECHSTENS_UNTERWEGS = 65_536
        const val HOECHSTENS_JE_SEKUNDE = 100
        const val ANSCHLUSS_FRIST_MS = 12_000L

        /**
         * Nur `ws://<private IPv4>:<port>/broremote` — wie
         * `BroRemoteNetz.lokaleAdresse` unter iOS. Ein QR-Code oder Link soll
         * die App nie ins Internet oder an eine fremde Adresse schicken.
         */
        fun lokaleAdresse(text: String): URI? {
            val u = runCatching { URI(text) }.getOrNull() ?: return null
            if (u.scheme != "ws" || u.userInfo != null || u.path != "/broremote" ||
                u.rawQuery != null || u.rawFragment != null
            ) return null
            if (u.port !in 1..65535) return null
            return if (privat(u.host ?: return null)) u else null
        }

        /** 10/8, 192.168/16, 172.16/12, 169.254/16 — und nur als Zahlen. */
        fun privat(host: String): Boolean {
            val teile = host.split(".")
            if (teile.size != 4 || teile.any { it.isEmpty() || it.length > 3 || !it.all(Char::isDigit) }) return false
            val p = teile.map { it.toInt() }
            if (p.any { it !in 0..255 }) return false
            return p[0] == 10 || (p[0] == 192 && p[1] == 168) ||
                (p[0] == 172 && p[1] in 16..31) || (p[0] == 169 && p[1] == 254)
        }
    }

    private val verbindungen = HashMap<String, WebSocket>()
    private val unterwegs = HashMap<String, Int>()
    private val raten = HashMap<String, Pair<Long, Int>>()
    private var lauscher: WebSocketServer? = null
    private val uhr = Timer("broremote", true)

    /** Zaehlt Laeufe hoch: Rueckrufe eines gestoppten Laufs verfallen. */
    private var lauf = 0

    private fun melde(art: String, vararg felder: Pair<String, Any?>) {
        val o = JSONObject().put("art", art)
        for ((k, v) in felder) o.put(k, v)
        melden(o.toString())
    }

    @Synchronized
    fun befehl(json: String, activity: Activity) {
        val d = runCatching { JSONObject(json) }.getOrNull() ?: return
        when (d.optString("art")) {
            "host" -> starten()
            "verbinden" -> verbinden(d.optString("id"), d.optString("adresse"))
            "senden" -> senden(d.optString("id"), d.optString("text"))
            "trennen" -> trennen(d.optString("id"))
            "stop" -> stoppen()
            "scannen" -> scannen(activity)
        }
    }

    // ---- Gastgeber ---------------------------------------------------------

    @Synchronized
    private fun starten() {
        stoppen()
        val dieser = lauf
        val server = object : WebSocketServer(InetSocketAddress(0)) {
            override fun onStart() {
                synchronized(this@BroRemoteNetz) {
                    if (lauf != dieser) return
                    val adressen = adressen().map { "ws://$it:$port/broremote" }
                    if (adressen.isEmpty()) {
                        melde("fehler", "grund" to "keinWlan", "text" to "Verbinde dieses Gerät mit einem WLAN oder aktiviere deinen Hotspot.")
                        stoppen()
                        return
                    }
                    melde("bereit", "adressen" to JSONArray(adressen))
                }
            }

            override fun onOpen(conn: WebSocket, handshake: ClientHandshake) {
                synchronized(this@BroRemoteNetz) {
                    if (lauf != dieser || verbindungen.size >= HOECHSTENS_VERBINDUNGEN) {
                        conn.close()
                        return
                    }
                    val id = UUID.randomUUID().toString()
                    conn.setAttachment(id)
                    verbindungen[id] = conn
                    melde("offen", "id" to id)
                }
            }

            override fun onMessage(conn: WebSocket, message: String) {
                val id = conn.getAttachment<String>() ?: return
                empfangen(id, message)
            }

            override fun onMessage(conn: WebSocket, message: ByteBuffer) {
                // Nur Text — wie unter iOS.
                conn.getAttachment<String>()?.let { trennen(it) }
            }

            override fun onClose(conn: WebSocket, code: Int, reason: String?, remote: Boolean) {
                conn.getAttachment<String>()?.let { trennen(it) }
            }

            override fun onError(conn: WebSocket?, ex: Exception) {
                if (conn == null) {
                    synchronized(this@BroRemoteNetz) {
                        if (lauf != dieser) return
                        melde("fehler", "grund" to "startGescheitert", "text" to "Die lokale Lobby konnte nicht gestartet werden.")
                        stoppen()
                    }
                }
            }
        }
        server.isReuseAddr = true
        server.connectionLostTimeout = 30
        lauscher = server
        runCatching { server.start() }.onFailure {
            melde("fehler", "grund" to "startGescheitert", "text" to "Die lokale Lobby konnte nicht gestartet werden.")
            lauscher = null
        }
    }

    // ---- Spieler -----------------------------------------------------------

    @Synchronized
    private fun verbinden(id: String, adresse: String) {
        val ziel = lokaleAdresse(adresse)
        if (id.isEmpty() || id.length > 80 || ziel == null || verbindungen.size >= HOECHSTENS_VERBINDUNGEN) {
            melde("fehler", "grund" to "adresseUngueltig", "text" to "Ungültige lokale Verbindung.")
            return
        }
        trennen(id)
        val dieser = lauf
        val client = object : WebSocketClient(ziel) {
            override fun onOpen(handshakedata: ServerHandshake) {
                synchronized(this@BroRemoteNetz) {
                    if (lauf != dieser || verbindungen[id] !== this) return
                    melde("offen", "id" to id)
                }
            }

            override fun onMessage(message: String) = empfangen(id, message)

            override fun onMessage(bytes: ByteBuffer) = trennenWenn(id, this)

            override fun onClose(code: Int, reason: String?, remote: Boolean) = trennenWenn(id, this)

            override fun onError(ex: Exception) = trennenWenn(id, this)
        }
        client.setAttachment(id)
        client.connectionLostTimeout = 30
        verbindungen[id] = client
        client.connect()
        // Auch ein Geraet ohne vollstaendigen Handschlag darf keinen Platz
        // ewig belegen.
        uhr.schedule(ANSCHLUSS_FRIST_MS) {
            synchronized(this@BroRemoteNetz) {
                if (verbindungen[id] === client && !client.isOpen) trennen(id)
            }
        }
    }

    @Synchronized
    private fun trennenWenn(id: String, ws: WebSocket) {
        if (verbindungen[id] === ws) trennen(id)
    }

    // ---- Gemeinsam ---------------------------------------------------------

    @Synchronized
    private fun empfangen(id: String, text: String) {
        val ws = verbindungen[id] ?: return
        val jetzt = System.nanoTime() / 1_000_000
        var (anfang, anzahl) = raten[id] ?: (jetzt to 0)
        if (jetzt - anfang >= 1000) {
            anfang = jetzt
            anzahl = 0
        }
        anzahl += 1
        raten[id] = anfang to anzahl
        if (anzahl > HOECHSTENS_JE_SEKUNDE) {
            trennen(id)
            return
        }
        if (text.toByteArray().size > HOECHSTENS_BYTES) return
        if (ws.isOpen) melde("text", "id" to id, "text" to text)
    }

    @Synchronized
    private fun senden(id: String, text: String) {
        val ws = verbindungen[id] ?: return
        val groesse = text.toByteArray().size
        if (groesse > HOECHSTENS_BYTES || !ws.isOpen) return
        // Was der Gegenueber nicht abnimmt, staut sich hier: lieber trennen
        // als den Speicher fuellen.
        val menge = (unterwegs[id] ?: 0) + groesse
        if (ws.hasBufferedData() && menge > HOECHSTENS_UNTERWEGS) {
            trennen(id)
            return
        }
        unterwegs[id] = if (ws.hasBufferedData()) menge else groesse
        runCatching { ws.send(text) }.onFailure { trennen(id) }
    }

    @Synchronized
    private fun trennen(id: String) {
        val ws = verbindungen.remove(id) ?: return
        unterwegs.remove(id)
        raten.remove(id)
        runCatching { ws.close() }
        melde("zu", "id" to id)
    }

    @Synchronized
    fun stoppen() {
        lauf += 1
        for (id in verbindungen.keys.toList()) trennen(id)
        lauscher?.let { l -> Thread { runCatching { l.stop(500) } }.start() }
        lauscher = null
    }

    /** Die App geht in den Hintergrund — wie `hintergrund()` unter iOS. */
    @Synchronized
    fun hintergrund() {
        val warHost = lauscher != null
        if (!warHost && verbindungen.isEmpty()) return
        stoppen()
        melde("hintergrund", "host" to warHost)
    }

    // ---- QR-Code -----------------------------------------------------------

    /**
     * Der QR-Scanner von Google Play: eigene Oberflaeche, die App braucht
     * keine Kameraerlaubnis. Abbruch oder Fehler melden einen leeren Text,
     * wie der Scanner unter iOS — der Client bietet dann das Einfuegen des
     * Links an.
     */
    private fun scannen(activity: Activity) {
        val optionen = GmsBarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
            .build()
        GmsBarcodeScanning.getClient(activity, optionen).startScan()
            .addOnSuccessListener { code ->
                val text = code.rawValue?.takeIf { it.length <= 500 } ?: ""
                melde("scan", "text" to text)
            }
            .addOnCanceledListener { melde("scan", "text" to "") }
            .addOnFailureListener { melde("scan", "text" to "") }
    }

    /**
     * Die eigenen Adressen im lokalen Netz: WLAN und eigener Hotspot, nie
     * Mobilfunk (rmnet, ccmni) — dorthin kommt aus dem WLAN niemand.
     */
    private fun adressen(): List<String> {
        val liste = runCatching { NetworkInterface.getNetworkInterfaces()?.toList() }.getOrNull() ?: return emptyList()
        return liste
            .filter { runCatching { it.isUp && !it.isLoopback }.getOrDefault(false) }
            .filterNot { n -> listOf("rmnet", "ccmni", "dummy", "tun", "p2p").any { n.name.startsWith(it) } }
            .sortedBy { it.name }
            .flatMap { n -> n.inetAddresses.toList().filterIsInstance<Inet4Address>().map { it.hostAddress ?: "" } }
            .filter { privat(it) }
            .distinct()
    }
}
